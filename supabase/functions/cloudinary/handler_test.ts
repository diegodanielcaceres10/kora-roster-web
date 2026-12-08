import assert from 'node:assert/strict';
import { createHandler, type Deps, SLOTS } from './handler.ts';
import { signParams } from './sign.ts';

const SECRET = 'test-secret-do-not-leak';
const USER_ID = '11111111-2222-3333-4444-555555555555';
const NOW = 1_315_060_510;

function setup(overrides: Partial<Deps> = {}) {
  const calls = {
    getUser: [] as string[],
    getPlan: [] as string[],
    fetch: [] as { url: string; init?: RequestInit }[],
  };
  const deps: Deps = {
    env: { cloudName: 'demo-cloud', apiKey: '1234', apiSecret: SECRET, uploadPreset: 'kora' },
    now: () => NOW,
    getUser: (authorization) => {
      calls.getUser.push(authorization);
      return Promise.resolve({ id: USER_ID });
    },
    getPlan: (authorization) => {
      calls.getPlan.push(authorization);
      return Promise.resolve('pro');
    },
    fetch: (input, init) => {
      calls.fetch.push({ url: String(input), init });
      return Promise.resolve(Response.json({ result: 'ok' }));
    },
    ...overrides,
  };
  return { handler: createHandler(deps), calls };
}

function post(
  body: unknown,
  headers: Record<string, string> = { authorization: 'Bearer token-1' },
) {
  return new Request('https://example.test/functions/v1/cloudinary', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const EXPECTED_PARAMS = (slot: string) => ({
  allowed_formats: 'jpg,png,webp',
  invalidate: 'true',
  overwrite: 'true',
  public_id: `kora/${USER_ID}/${slot}`,
  timestamp: String(NOW),
  transformation: 'c_limit,h_512,w_512',
  upload_preset: 'kora',
});

Deno.test('answers the preflight request without doing anything else', async () => {
  const { handler, calls } = setup();
  const response = await handler(new Request('https://example.test/', { method: 'OPTIONS' }));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.match(response.headers.get('access-control-allow-headers') ?? '', /authorization/);
  assert.match(response.headers.get('access-control-allow-methods') ?? '', /POST/);
  assert.deepEqual([calls.getUser, calls.getPlan, calls.fetch], [[], [], []]);
});

Deno.test('refuses methods other than POST', async () => {
  const { handler } = setup();
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const response = await handler(new Request('https://example.test/', { method }));
    assert.equal(response.status, 405, method);
    assert.deepEqual(await response.json(), { error: 'method_not_allowed' });
  }
});

Deno.test('refuses a request that is not well formed, before doing any work', async () => {
  const bodies: unknown[] = [
    'not json',
    '[]',
    'null',
    '"text"',
    {},
    { action: 'refund', slot: 'logo' },
    { action: 'sign' },
    { slot: 'logo' },
    { action: 'sign', slot: '../x' },
    { action: 'sign', slot: 'team-7' },
    { action: 'sign', slot: 'team-0' },
    { action: 'sign', slot: 'LOGO' },
    { action: 'sign', slot: 'logo ' },
    { action: 'sign', slot: '' },
    { action: 'sign', slot: 5 },
    { action: 'delete', slot: 'banner' },
  ];
  for (const body of bodies) {
    const { handler, calls } = setup();
    const response = await handler(post(body));
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.deepEqual(await response.json(), { error: 'bad_request' });
    assert.deepEqual([calls.getUser, calls.getPlan, calls.fetch], [[], [], []]);
  }
});

Deno.test('refuses somebody without a valid session and goes no further', async () => {
  const noHeader = setup();
  const response = await noHeader.handler(post({ action: 'sign', slot: 'logo' }, {}));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'unauthorized' });
  assert.deepEqual(
    [noHeader.calls.getUser, noHeader.calls.getPlan, noHeader.calls.fetch],
    [[], [], []],
  );

  for (const getUser of [() => Promise.resolve(null), () => Promise.reject(new Error('boom'))]) {
    const { handler, calls } = setup({ getUser });
    for (const action of ['sign', 'delete']) {
      const refused = await handler(post({ action, slot: 'logo' }));
      assert.equal(refused.status, 401, action);
      assert.deepEqual(await refused.json(), { error: 'unauthorized' });
    }
    assert.deepEqual([calls.getPlan, calls.fetch], [[], []]);
  }
});

Deno.test('signs an upload for a Pro account, for each position', async () => {
  for (const slot of SLOTS) {
    const { handler, calls } = setup();
    const response = await handler(post({ action: 'sign', slot }));
    assert.equal(response.status, 200, slot);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/);
    const body = await response.json();
    const params = EXPECTED_PARAMS(slot);
    assert.deepEqual(body.params, params);
    assert.equal(body.public_id, `kora/${USER_ID}/${slot}`);
    assert.equal(body.cloud_name, 'demo-cloud');
    assert.equal(body.api_key, '1234');
    assert.equal(body.timestamp, NOW);
    assert.equal(body.signature, await signParams(params, SECRET));
    assert.deepEqual(Object.keys(body).sort(), [
      'api_key',
      'cloud_name',
      'params',
      'public_id',
      'signature',
      'timestamp',
    ]);
    // The plan is read with the session of the person, never with another one.
    assert.deepEqual(calls.getUser, ['Bearer token-1']);
    assert.deepEqual(calls.getPlan, ['Bearer token-1']);
    assert.deepEqual(calls.fetch, []);
  }
});

Deno.test('takes the path from the verified account, never from the request', async () => {
  const { handler } = setup();
  const response = await handler(
    post({
      action: 'sign',
      slot: 'logo',
      user_id: 'someone-else',
      public_id: 'kora/someone-else/logo',
      folder: 'elsewhere',
      overwrite: 'false',
    }),
  );
  const body = await response.json();
  assert.equal(body.public_id, `kora/${USER_ID}/logo`);
  assert.deepEqual(body.params, EXPECTED_PARAMS('logo'));
});

Deno.test('does not sign for an account that is not Pro', async () => {
  const { handler, calls } = setup({ getPlan: () => Promise.resolve('free') });
  const response = await handler(post({ action: 'sign', slot: 'logo' }));
  assert.equal(response.status, 403);
  const text = await response.text();
  assert.deepEqual(JSON.parse(text), { error: 'pro_required' });
  assert.ok(!text.includes('signature'));
  assert.deepEqual(calls.fetch, []);
});

Deno.test('does not sign when the plan could not be read', async () => {
  for (const getPlan of [() => Promise.resolve(null), () => Promise.reject(new Error('boom'))]) {
    const { handler } = setup({ getPlan });
    const response = await handler(post({ action: 'sign', slot: 'logo' }));
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'server_error' });
  }
});

Deno.test(
  'lets an account that is not Pro delete its image, without asking for its plan',
  async () => {
    for (const result of ['ok', 'not found']) {
      const { handler, calls } = setup({
        getPlan: () => Promise.reject(new Error('the plan must not be asked')),
        fetch: (input, init) => {
          calls.fetch.push({ url: String(input), init });
          return Promise.resolve(Response.json({ result }));
        },
      });
      const response = await handler(
        post({ action: 'delete', slot: 'team-2', public_id: 'kora/other/x' }),
      );
      assert.equal(response.status, 200, result);
      assert.deepEqual(await response.json(), { result: 'deleted' });
      assert.deepEqual(calls.getPlan, []);
      assert.equal(calls.fetch.length, 1);
      const [{ url, init }] = calls.fetch;
      assert.equal(url, 'https://api.cloudinary.com/v1_1/demo-cloud/image/destroy');
      assert.equal(init?.method, 'POST');
      const sent = new URLSearchParams(String(init?.body));
      const publicId = `kora/${USER_ID}/team-2`;
      assert.deepEqual(Object.fromEntries(sent), {
        api_key: '1234',
        invalidate: 'true',
        public_id: publicId,
        signature: await signParams(
          { invalidate: 'true', public_id: publicId, timestamp: String(NOW) },
          SECRET,
        ),
        timestamp: String(NOW),
      });
    }
  },
);

Deno.test('reports a bad answer or a failure of Cloudinary as a gateway error', async () => {
  const failures: (() => Promise<Response>)[] = [
    () => Promise.resolve(Response.json({ result: 'weird' })),
    () =>
      Promise.resolve(Response.json({ error: { message: 'Invalid signature' } }, { status: 401 })),
    () => Promise.resolve(new Response('not json', { status: 200 })),
    () => Promise.reject(new Error('network down')),
  ];
  for (const failure of failures) {
    const { handler } = setup({ fetch: failure });
    const response = await handler(post({ action: 'delete', slot: 'logo' }));
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: 'cloudinary_error' });
  }
});

Deno.test('never lets the API secret out', async () => {
  const seen: string[] = [];
  const failing = setup({
    fetch: (_input, init) => {
      seen.push(String(init?.body));
      return Promise.reject(new Error(`could not reach with ${SECRET}`));
    },
  });
  const scenarios: [Response, string][] = [
    [await setup().handler(post({ action: 'sign', slot: 'logo' })), 'sign'],
    [
      await setup({ getPlan: () => Promise.resolve('free') }).handler(
        post({ action: 'sign', slot: 'logo' }),
      ),
      'free',
    ],
    [
      await setup({ getPlan: () => Promise.reject(new Error(SECRET)) }).handler(
        post({ action: 'sign', slot: 'logo' }),
      ),
      'plan error',
    ],
    [
      await setup({ getUser: () => Promise.reject(new Error(SECRET)) }).handler(
        post({ action: 'sign', slot: 'logo' }),
      ),
      'user error',
    ],
    [await failing.handler(post({ action: 'delete', slot: 'logo' })), 'delete error'],
  ];
  for (const [response, label] of scenarios) {
    assert.ok(!(await response.text()).includes(SECRET), label);
  }
  assert.ok(seen.length > 0 && seen.every((body) => !body.includes(SECRET)));
});

Deno.test('fails with no details when its own configuration is incomplete', async () => {
  const complete = {
    cloudName: 'demo-cloud',
    apiKey: '1234',
    apiSecret: SECRET,
    uploadPreset: 'kora',
  };
  for (const missing of ['cloudName', 'apiKey', 'apiSecret', 'uploadPreset'] as const) {
    const { handler, calls } = setup({ env: { ...complete, [missing]: '' } });
    const response = await handler(post({ action: 'sign', slot: 'logo' }));
    assert.equal(response.status, 500, missing);
    assert.deepEqual(await response.json(), { error: 'server_error' });
    assert.deepEqual([calls.getUser, calls.getPlan, calls.fetch], [[], [], []]);
  }
});

Deno.test('answers every request with JSON and the headers a browser needs', async () => {
  const requests = [
    () => post('not json'),
    () => post({ action: 'sign', slot: 'logo' }, {}),
    () => post({ action: 'sign', slot: 'logo' }),
    () => post({ action: 'delete', slot: 'logo' }),
    () => new Request('https://example.test/', { method: 'GET' }),
  ];
  for (const make of requests) {
    const response = await setup().handler(make());
    assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
    await response.json();
  }
});
