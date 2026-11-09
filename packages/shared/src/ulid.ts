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

/**
 * A source of ULIDs that sort in the order they are made, also within one millisecond: the same time part and the
 * random part one higher, as the ULID specification's monotonic mode does (B4: the inbox lists the newest first).
 */
export function monotonicIds(random: RandomSource = defaultRandom): (now?: number) => string {
  let last = '';
  return (now = Date.now()) => {
    const id = newId(now, random);
    if (id.slice(0, 10) > last.slice(0, 10)) return (last = id);
    // The same millisecond (or a clock set back): one more than the last, keeping its time.
    const chars = [...last];
    for (let i = chars.length - 1; i >= 10; i--) {
      const value = ALPHABET.indexOf(chars[i] as string);
      if (value < 31) {
        chars[i] = ALPHABET.charAt(value + 1);
        return (last = chars.join(''));
      }
      chars[i] = ALPHABET.charAt(0);
    }
    // 2^80 ids in one millisecond: start again from a new one.
    return (last = id);
  };
}
