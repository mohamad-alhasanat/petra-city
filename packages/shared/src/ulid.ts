// Record IDs are ULIDs: 26 characters, sortable by creation time, safe in URLs, and safe to create offline
// (e.g. "Record a trail" on a phone) without clashing with IDs made elsewhere. See docs/DATA_MODEL.md.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32
export const ULID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/;

type RandomSource = (length: number) => Uint8Array;

const defaultRandom: RandomSource = (length) => {
  const webCrypto = (globalThis as { crypto?: { getRandomValues(array: Uint8Array): Uint8Array } }).crypto;
  if (!webCrypto) throw new Error('No secure random source (crypto.getRandomValues) is available');
  return webCrypto.getRandomValues(new Uint8Array(length));
};

/** A new ULID: 10 characters of time (milliseconds) followed by 16 random characters (80 bits). */
export function newId(now: number = Date.now(), random: RandomSource = defaultRandom): string {
  let time = '';
  let rest = Math.floor(now);
  for (let i = 0; i < 10; i++) {
    time = ALPHABET.charAt(rest % 32) + time;
    rest = Math.floor(rest / 32);
  }
  let tail = '';
  // 256 is a multiple of 32, so the low five bits of each byte are uniformly random.
  for (const byte of random(16)) tail += ALPHABET.charAt(byte & 31);
  return time + tail;
}

export const isUlid = (value: unknown): value is string => typeof value === 'string' && ULID_PATTERN.test(value);
