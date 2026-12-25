/** The two MurmurHash variants spaCy uses to turn words into rows of its embedding tables. */

const M64 = (1n << 64n) - 1n;
const mul = (a: bigint, b: bigint) => (a * b) & M64;
const rotl = (x: bigint, r: bigint) => ((x << r) | (x >> (64n - r))) & M64;

const encoder = new TextEncoder();

/** MurmurHash64A with seed 1, the id spaCy gives a string. */
export function stringId(text: string): bigint {
  const bytes = encoder.encode(text);
  if (bytes.length === 0) return 0n;
  const m = 0xc6a4a7935bd1e995n;
  let h = 1n ^ mul(BigInt(bytes.length), m);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const whole = bytes.length & ~7;
  for (let i = 0; i < whole; i += 8) {
    let k = mul(view.getBigUint64(i, true), m);
    k ^= k >> 47n;
    h = mul(h ^ mul(k, m), m);
  }
  if (bytes.length > whole) {
    let tail = 0n;
    for (let i = bytes.length - 1; i >= whole; i--) tail = (tail << 8n) | BigInt(bytes[i]);
    h = mul(h ^ tail, m);
  }
  h ^= h >> 47n;
  h = mul(h, m);
  return h ^ (h >> 47n);
}

function mix(k: bigint): bigint {
  k ^= k >> 33n;
  k = mul(k, 0xff51afd7ed558ccdn);
  k ^= k >> 33n;
  k = mul(k, 0xc4ceb9fe1a85ec53n);
  return k ^ (k >> 33n);
}

/** MurmurHash3 x64 128 of one 64 bit id, split in the four 32 bit keys of thinc's HashEmbed. */
export function embedKeys(id: bigint, seed: number): number[] {
  const s = BigInt(seed);
  const k1 = mul(rotl(mul(id, 0x87c37b91114253d5n), 31n), 0x4cf5ad432745937fn);
  let h1 = s ^ k1 ^ 8n;
  let h2 = s ^ 8n;
  h1 = (h1 + h2) & M64;
  h2 = (h2 + h1) & M64;
  h1 = mix(h1);
  h2 = mix(h2);
  h1 = (h1 + h2) & M64;
  h2 = (h2 + h1) & M64;
  return [h1 & 0xffffffffn, h1 >> 32n, h2 & 0xffffffffn, h2 >> 32n].map(Number);
}
