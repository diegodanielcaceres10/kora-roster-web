import { createNonce, sha256Hex } from './nonce';

describe('sha256Hex', () => {
  it('hashes text to lowercase hexadecimal', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('hashes the empty text', async () => {
    expect(await sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('createNonce', () => {
  it('makes a raw nonce of 64 hexadecimal characters', async () => {
    expect((await createNonce()).raw).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hashes the raw nonce for Google', async () => {
    const { raw, hashed } = await createNonce();
    expect(hashed).toBe(await sha256Hex(raw));
  });

  it('makes a different nonce each time', async () => {
    const first = await createNonce();
    const second = await createNonce();
    expect(second.raw).not.toBe(first.raw);
  });
});
