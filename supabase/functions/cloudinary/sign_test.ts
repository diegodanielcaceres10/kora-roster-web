import assert from 'node:assert/strict';
import { signParams } from './sign.ts';

// The examples of the Cloudinary documentation (authentication signatures) use SHA-1; the
// SHA-256 values were computed on their own with sha256sum over the same strings.
const MINIMAL = { timestamp: '1315060510' };
const WITH_FIELDS = {
  timestamp: '1315060510',
  public_id: 'sample_image',
  eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
};

Deno.test('builds the string to sign as the documentation does (SHA-1 examples)', async () => {
  assert.equal(
    await signParams(MINIMAL, 'abcd', 'SHA-1'),
    'a21ad0f63beb4de2e5575204b79ab90bffb02c10',
  );
  assert.equal(
    await signParams(WITH_FIELDS, 'abcd', 'SHA-1'),
    'bfd09f95f331f558cbd1320e67aa8d488770583e',
  );
});

Deno.test('uses SHA-256 unless told otherwise', async () => {
  assert.equal(
    await signParams(MINIMAL, 'abcd'),
    '5652e549a70bdc03f73a633a23b7d3f3b067d72fff26dd15b25997f46fdf6439',
  );
  assert.equal(
    await signParams(WITH_FIELDS, 'abcd'),
    'cc927e1290f9e3ae4c1a741eda21a4630b4ce80f9ce0bc0296337d25cf40f91e',
  );
});

Deno.test('does not depend on the order of the parameters', async () => {
  const reversed = Object.fromEntries(Object.entries(WITH_FIELDS).reverse());
  assert.equal(await signParams(reversed, 'abcd'), await signParams(WITH_FIELDS, 'abcd'));
});

Deno.test('leaves out what is never part of the string to sign', async () => {
  const extra = {
    ...WITH_FIELDS,
    file: 'sample.jpg',
    cloud_name: 'demo',
    resource_type: 'image',
    api_key: '1234',
  };
  assert.equal(await signParams(extra, 'abcd'), await signParams(WITH_FIELDS, 'abcd'));
});

Deno.test(
  'gives lowercase hexadecimal of the length of the algorithm, without the secret',
  async () => {
    const secret = 'a-secret-that-must-not-leak';
    const sha256 = await signParams(WITH_FIELDS, secret);
    const sha1 = await signParams(WITH_FIELDS, secret, 'SHA-1');
    assert.match(sha256, /^[0-9a-f]{64}$/);
    assert.match(sha1, /^[0-9a-f]{40}$/);
    assert.ok(!sha256.includes(secret) && !sha1.includes(secret));
  },
);

Deno.test('changes when a value or the secret changes', async () => {
  const base = await signParams(WITH_FIELDS, 'abcd');
  assert.notEqual(await signParams({ ...WITH_FIELDS, public_id: 'other' }, 'abcd'), base);
  assert.notEqual(await signParams({ ...WITH_FIELDS, extra: '1' }, 'abcd'), base);
  assert.notEqual(await signParams(WITH_FIELDS, 'abce'), base);
});
