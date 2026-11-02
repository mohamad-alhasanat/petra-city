import { AwsClient } from 'aws4fetch';
import type { Storage } from './types.ts';
import { assertValidKey, joinUrl } from './types.ts';

export interface S3Config {
  /** e.g. https://<account>.r2.cloudflarestorage.com */
  readonly endpoint: string;
  readonly bucket: string;
  /** "auto" for Cloudflare R2. */
  readonly region: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  /** Public base URL of the bucket (CONTENT_BASE_URL). */
  readonly baseUrl: string;
}

const xmlValues = (xml: string, tag: string): string[] =>
  [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => decodeXml(m[1] ?? ''));
const decodeXml = (text: string): string =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/**
 * Any S3-compatible store (Cloudflare R2, AWS S3, MinIO…), with path-style URLs.
 * Requests are signed with aws4fetch (pure JavaScript, no AWS SDK) to keep the server bundle small.
 */
export function createS3Storage(config: S3Config, fetchImpl: typeof fetch = fetch): Storage {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    service: 's3',
  });
  const bucketUrl = `${config.endpoint.replace(/\/+$/, '')}/${encodeURIComponent(config.bucket)}`;
  const objectUrl = (key: string): string => {
    assertValidKey(key);
    return `${bucketUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
  };
  const send = async (url: string, init: RequestInit = {}): Promise<Response> =>
    fetchImpl(await client.sign(url, init));
  const fail = async (action: string, key: string, res: Response): Promise<never> => {
    throw new Error(`S3 ${action} ${key} failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  };

  return {
    driver: 's3',
    async put(key, body, contentType) {
      const res = await send(objectUrl(key), { method: 'PUT', body, headers: { 'content-type': contentType } });
      if (!res.ok) await fail('PUT', key, res);
    },
    async get(key) {
      const res = await send(objectUrl(key));
      if (res.status === 404) return null;
      if (!res.ok) await fail('GET', key, res);
      return new Uint8Array(await res.arrayBuffer());
    },
    async delete(key) {
      const res = await send(objectUrl(key), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) await fail('DELETE', key, res);
    },
    url: (key) => joinUrl(config.baseUrl, key),
    async stat(key) {
      const res = await send(objectUrl(key), { method: 'HEAD' });
      if (res.status === 404) return null;
      if (!res.ok) await fail('HEAD', key, res);
      return { size: Number(res.headers.get('content-length') ?? 0) };
    },
    async list(prefix = '') {
      const files: { key: string; size: number }[] = [];
      let token: string | undefined;
      do {
        const url = new URL(bucketUrl);
        url.searchParams.set('list-type', '2');
        if (prefix) url.searchParams.set('prefix', prefix);
        if (token) url.searchParams.set('continuation-token', token);
        const res = await send(url.toString());
        if (!res.ok) await fail('LIST', prefix || '(all)', res);
        const xml = await res.text();
        for (const block of xmlValues(xml, 'Contents')) {
          const [key] = xmlValues(block, 'Key');
          const [size] = xmlValues(block, 'Size');
          if (key !== undefined) files.push({ key, size: Number(size ?? 0) });
        }
        token = xmlValues(xml, 'IsTruncated')[0] === 'true' ? xmlValues(xml, 'NextContinuationToken')[0] : undefined;
      } while (token);
      return files.sort((a, b) => a.key.localeCompare(b.key));
    },
  };
}
