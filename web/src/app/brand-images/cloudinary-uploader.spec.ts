import { TestBed } from '@angular/core/testing';
import { SupabaseConnection } from '../supabase/supabase-connection';
import { CLOUDINARY_CLOUD_NAME } from './config';
import { CLOUDINARY_FETCH, CloudinaryUploader } from './cloudinary-uploader';

const PARAMS = {
  allowed_formats: 'jpg,png,webp',
  invalidate: 'true',
  overwrite: 'true',
  public_id: 'kora/user-1/logo',
  timestamp: '1315060510',
  transformation: 'c_limit,h_512,w_512',
  upload_preset: 'kora',
};
const SIGNED = {
  cloud_name: 'my-cloud',
  api_key: '1234',
  timestamp: 1315060510,
  signature: 'abc123',
  public_id: 'kora/user-1/logo',
  params: PARAMS,
};
const UPLOADED = { public_id: 'kora/user-1/logo', version: 1700000000 };

interface InvokeAnswer {
  data: unknown;
  error: unknown;
}

const httpError = (status: number, body: unknown = {}) => ({
  name: 'FunctionsHttpError',
  context: new Response(JSON.stringify(body), { status }),
});

function setup(
  options: {
    invoke?: InvokeAnswer;
    cloudinary?: () => Promise<Response>;
    cloudName?: string;
    noClient?: boolean;
  } = {},
) {
  const invoke = vi.fn(async () => options.invoke ?? { data: SIGNED, error: null });
  const cloudinary = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    options.cloudinary ? options.cloudinary() : Promise.resolve(Response.json(UPLOADED)),
  );
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SupabaseConnection,
        useValue: { client: async () => (options.noClient ? null : { functions: { invoke } }) },
      },
      { provide: CLOUDINARY_CLOUD_NAME, useValue: options.cloudName ?? 'my-cloud' },
      { provide: CLOUDINARY_FETCH, useValue: cloudinary },
    ],
  });
  return { uploader: TestBed.inject(CloudinaryUploader), invoke, cloudinary };
}

const image = () => new Blob([new Uint8Array(2048)], { type: 'image/webp' });

describe('CloudinaryUploader', () => {
  describe('upload', () => {
    it('asks the function to sign, sends the file and exactly the signed parameters, and gives where it is', async () => {
      const { uploader, invoke, cloudinary } = setup();
      const result = await uploader.upload('logo', image());

      expect(result).toEqual({ publicId: 'kora/user-1/logo', version: 1700000000 });
      expect(invoke).toHaveBeenCalledWith('cloudinary', { body: { action: 'sign', slot: 'logo' } });

      expect(cloudinary).toHaveBeenCalledTimes(1);
      const [url, init] = cloudinary.mock.calls[0];
      expect(url).toBe('https://api.cloudinary.com/v1_1/my-cloud/image/upload');
      expect(init?.method).toBe('POST');
      const form = init?.body as FormData;
      expect([...form.keys()].sort()).toEqual(
        [...Object.keys(PARAMS), 'api_key', 'file', 'signature'].sort(),
      );
      for (const [name, value] of Object.entries(PARAMS)) expect(form.get(name)).toBe(value);
      expect(form.get('api_key')).toBe('1234');
      expect(form.get('signature')).toBe('abc123');
      expect((form.get('file') as Blob).size).toBe(2048);
    });

    it('does not upload anything when the function signs for another Cloudinary account', async () => {
      const { uploader, cloudinary } = setup({
        invoke: { data: { ...SIGNED, cloud_name: 'another-cloud' }, error: null },
      });
      await expect(uploader.upload('logo', image())).rejects.toMatchObject({
        code: 'config_mismatch',
      });
      expect(cloudinary).not.toHaveBeenCalled();
    });

    it('does not upload anything when the app has no Cloudinary account set', async () => {
      const { uploader, cloudinary } = setup({ cloudName: '' });
      await expect(uploader.upload('logo', image())).rejects.toMatchObject({
        code: 'config_mismatch',
      });
      expect(cloudinary).not.toHaveBeenCalled();
    });

    it('says the account is not Pro when the function refuses for that reason', async () => {
      const { uploader, cloudinary } = setup({
        invoke: { data: null, error: httpError(403, { error: 'pro_required' }) },
      });
      await expect(uploader.upload('logo', image())).rejects.toMatchObject({ code: 'not_pro' });
      expect(cloudinary).not.toHaveBeenCalled();
    });

    it.each([
      [
        'an error of the function',
        { data: null, error: httpError(500, { error: 'server_error' }) },
      ],
      ['a refusal for another reason', { data: null, error: httpError(403, { error: 'other' }) }],
      ['an error with no detail', { data: null, error: new Error('network') }],
      ['no answer', { data: null, error: null }],
      ['an answer without a signature', { data: { ...SIGNED, signature: undefined }, error: null }],
      [
        'an answer whose parameters are not text',
        { data: { ...SIGNED, params: { a: 1 } }, error: null },
      ],
      [
        'an answer whose parameters are missing',
        { data: { ...SIGNED, params: undefined }, error: null },
      ],
    ])('fails with %s', async (_label, invoke) => {
      const { uploader, cloudinary } = setup({ invoke });
      await expect(uploader.upload('logo', image())).rejects.toMatchObject({
        code: 'upload_failed',
      });
      expect(cloudinary).not.toHaveBeenCalled();
    });

    it('fails when there is no client', async () => {
      const { uploader } = setup({ noClient: true });
      await expect(uploader.upload('logo', image())).rejects.toMatchObject({
        code: 'upload_failed',
      });
    });

    it.each([
      [
        'an error of Cloudinary',
        () => Promise.resolve(Response.json({ error: { message: 'bad' } }, { status: 400 })),
      ],
      [
        'another public id than the signed one',
        () => Promise.resolve(Response.json({ ...UPLOADED, public_id: 'kora/other/logo' })),
      ],
      ['no version', () => Promise.resolve(Response.json({ public_id: UPLOADED.public_id }))],
      ['a version of zero', () => Promise.resolve(Response.json({ ...UPLOADED, version: 0 }))],
      [
        'a version that is not a number',
        () => Promise.resolve(Response.json({ ...UPLOADED, version: 'x' })),
      ],
      ['an answer that is not JSON', () => Promise.resolve(new Response('nope', { status: 200 }))],
      ['no connection', () => Promise.reject(new Error('offline'))],
    ])('fails with %s when sending the file', async (_label, cloudinary) => {
      const { uploader } = setup({ cloudinary });
      await expect(uploader.upload('logo', image())).rejects.toMatchObject({
        code: 'upload_failed',
      });
    });
  });

  describe('remove', () => {
    it('asks the function to delete the image of the position', async () => {
      const { uploader, invoke } = setup({ invoke: { data: { result: 'deleted' }, error: null } });
      await expect(uploader.remove('team-3')).resolves.toBeUndefined();
      expect(invoke).toHaveBeenCalledWith('cloudinary', {
        body: { action: 'delete', slot: 'team-3' },
      });
    });

    it.each([
      [
        'an error of the function',
        { data: null, error: httpError(502, { error: 'cloudinary_error' }) },
      ],
      ['an error with no detail', { data: null, error: new Error('network') }],
      ['an answer that does not say it was deleted', { data: { result: 'other' }, error: null }],
      ['no answer', { data: null, error: null }],
    ])('fails with %s', async (_label, invoke) => {
      const { uploader } = setup({ invoke });
      await expect(uploader.remove('logo')).rejects.toMatchObject({ code: 'remove_failed' });
    });

    it('fails when there is no client', async () => {
      const { uploader } = setup({ noClient: true });
      await expect(uploader.remove('logo')).rejects.toMatchObject({ code: 'remove_failed' });
    });
  });
});
