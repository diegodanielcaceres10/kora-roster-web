import { BrandImageProblem } from './problem';
import {
  MAX_RESULT_BYTES,
  MAX_SIDE,
  MAX_SOURCE_BYTES,
  prepareBrandImage,
  QUALITIES,
} from './prepare-image';

const file = (type: string, bytes = 1000) => new File([new Uint8Array(bytes)], 'image', { type });

function setup(
  options: {
    size?: { width: number; height: number };
    resultBytes?: number[];
    decodeFails?: boolean;
    encodeGivesNothing?: boolean;
  } = {},
) {
  const encoded: { width: number; height: number; quality: number }[] = [];
  const close = vi.fn();
  const decode = vi.fn(async () => {
    if (options.decodeFails) throw new Error('not an image');
    return { ...(options.size ?? { width: 300, height: 200 }), close };
  });
  const encode = vi.fn(async (_bitmap: unknown, width: number, height: number, quality: number) => {
    encoded.push({ width, height, quality });
    if (options.encodeGivesNothing) return null;
    const bytes = options.resultBytes?.[encoded.length - 1] ?? 1000;
    return new Blob([new Uint8Array(bytes)], { type: 'image/webp' });
  });
  return { deps: { decode, encode }, decode, encode, encoded, close };
}

describe('prepareBrandImage', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', async (type) => {
    const { deps } = setup();
    const result = await prepareBrandImage(file(type), deps);
    expect(result).toBeInstanceOf(Blob);
  });

  it.each(['image/gif', 'image/svg+xml', 'application/pdf', 'text/plain', ''])(
    'refuses the type "%s" without reading it',
    async (type) => {
      const { deps, decode } = setup();
      await expect(prepareBrandImage(file(type), deps)).rejects.toMatchObject({
        code: 'unsupported_type',
      });
      expect(decode).not.toHaveBeenCalled();
    },
  );

  it('refuses a file over the size limit without reading it, and accepts one at the limit', async () => {
    const tooBig = setup();
    await expect(
      prepareBrandImage(file('image/png', MAX_SOURCE_BYTES + 1), tooBig.deps),
    ).rejects.toMatchObject({ code: 'source_too_large' });
    expect(tooBig.decode).not.toHaveBeenCalled();

    const atLimit = setup();
    await expect(
      prepareBrandImage(file('image/png', MAX_SOURCE_BYTES), atLimit.deps),
    ).resolves.toBeInstanceOf(Blob);
  });

  it('says so when the image cannot be read', async () => {
    for (const options of [
      { decodeFails: true },
      { size: { width: 0, height: 100 } },
      { size: { width: 100, height: 0 } },
      { encodeGivesNothing: true },
    ]) {
      const { deps } = setup(options);
      await expect(prepareBrandImage(file('image/png'), deps)).rejects.toMatchObject({
        code: 'unreadable',
      });
    }
  });

  it('fails with a BrandImageProblem that carries its code', async () => {
    const { deps } = setup();
    const error = await prepareBrandImage(file('image/gif'), deps).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BrandImageProblem);
    expect((error as BrandImageProblem).code).toBe('unsupported_type');
  });

  it.each([
    [
      { width: 300, height: 200 },
      { width: 300, height: 200 },
    ],
    [
      { width: 512, height: 512 },
      { width: 512, height: 512 },
    ],
    [
      { width: 513, height: 513 },
      { width: 512, height: 512 },
    ],
    [
      { width: 2000, height: 1000 },
      { width: 512, height: 256 },
    ],
    [
      { width: 1000, height: 4000 },
      { width: 128, height: 512 },
    ],
    [
      { width: 1, height: 4000 },
      { width: 1, height: 512 },
    ],
    [
      { width: 4000, height: 1 },
      { width: 512, height: 1 },
    ],
  ])('fits %j in %j without enlarging or cropping it', async (size, expected) => {
    const { deps, encoded } = setup({ size });
    await prepareBrandImage(file('image/png'), deps);
    expect(encoded[0]).toMatchObject(expected);
    expect(Math.max(encoded[0].width, encoded[0].height)).toBeLessThanOrEqual(MAX_SIDE);
  });

  it('starts with the best quality and stops at the first result that fits', async () => {
    const { deps, encoded } = setup({ resultBytes: [MAX_RESULT_BYTES] });
    await prepareBrandImage(file('image/png'), deps);
    expect(encoded.map((e) => e.quality)).toEqual([QUALITIES[0]]);
  });

  it('lowers the quality while the result is too heavy and gives the first that fits', async () => {
    const heavy = MAX_RESULT_BYTES + 1;
    const { deps, encoded } = setup({ resultBytes: [heavy, MAX_RESULT_BYTES - 5, 1] });
    const result = await prepareBrandImage(file('image/png'), deps);
    expect(encoded.map((e) => e.quality)).toEqual([QUALITIES[0], QUALITIES[1]]);
    expect(result.size).toBe(MAX_RESULT_BYTES - 5);
  });

  it('gives up when even the lowest quality is too heavy', async () => {
    const heavy = MAX_RESULT_BYTES + 1;
    const { deps, encoded } = setup({ resultBytes: [heavy, heavy, heavy] });
    await expect(prepareBrandImage(file('image/png'), deps)).rejects.toMatchObject({
      code: 'too_heavy',
    });
    expect(encoded.map((e) => e.quality)).toEqual([...QUALITIES]);
  });

  it('releases the decoded image once it is done, even when it fails', async () => {
    const ok = setup();
    await prepareBrandImage(file('image/png'), ok.deps);
    expect(ok.close).toHaveBeenCalledTimes(1);

    const heavy = MAX_RESULT_BYTES + 1;
    const failing = setup({ resultBytes: [heavy, heavy, heavy] });
    await prepareBrandImage(file('image/png'), failing.deps).catch(() => undefined);
    expect(failing.close).toHaveBeenCalledTimes(1);
  });
});
