"use strict";

// ../../scripts/migrate-storage.ts
var import_node_fs = require("node:fs");

// src/config.ts
var import_node_path = require("node:path");

// src/payouts/seal.ts
var PAYOUT_KEY_BYTES = 32;
function payoutKeyOf(text) {
  const value = text?.trim();
  if (!value) return null;
  const key = Buffer.from(value, "base64");
  if (key.length !== PAYOUT_KEY_BYTES) {
    throw new Error(`PAYOUT_KEY must be ${PAYOUT_KEY_BYTES} random bytes written in base64`);
  }
  return key;
}

// src/config.ts
function testerEmails(value) {
  return (value ?? "").split(/[\s,;]+/).map((email) => email.trim().toLowerCase()).filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
}
function mailFrom(value) {
  const from = value?.trim();
  if (!from) return null;
  if (/[\r\n]/.test(from) || !/^([^<>]*<[^<>\s]+@[^<>\s]+>|[^<>\s]+@[^<>\s]+)$/.test(from)) {
    throw new Error(`MAIL_FROM must be an address such as "Petra City <no-reply@siqexperiance.com>", got "${from}"`);
  }
  return from;
}
function hostOf(url) {
  try {
    return url ? new URL(url).hostname : null;
  } catch {
    return null;
  }
}
function readConfig(env = process.env) {
  const { DATABASE_HOST, DATABASE_PORT, DATABASE_SOCKET, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD } = env;
  const database = DATABASE_NAME && DATABASE_USER && DATABASE_PASSWORD ? {
    host: DATABASE_HOST || "localhost",
    port: Number(DATABASE_PORT || 3306),
    ...DATABASE_SOCKET ? { socketPath: DATABASE_SOCKET } : {},
    database: DATABASE_NAME,
    user: DATABASE_USER,
    password: DATABASE_PASSWORD
  } : null;
  const driver = env.STORAGE_DRIVER === "s3" ? "s3" : "local";
  if (env.STORAGE_DRIVER && env.STORAGE_DRIVER !== "local" && env.STORAGE_DRIVER !== "s3") {
    throw new Error(`STORAGE_DRIVER must be "local" or "s3", got "${env.STORAGE_DRIVER}"`);
  }
  const { S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env;
  const s3 = S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY ? {
    endpoint: S3_ENDPOINT,
    bucket: S3_BUCKET,
    region: S3_REGION || "auto",
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY
  } : null;
  const quota = Number(env.STORAGE_QUOTA_BYTES);
  const bcryptCost = Number(env.BCRYPT_COST || 12);
  if (!Number.isInteger(bcryptCost) || bcryptCost < 4 || bcryptCost > 15) {
    throw new Error(`BCRYPT_COST must be a whole number from 4 to 15, got "${env.BCRYPT_COST}"`);
  }
  const home = env.ACCOUNT_HOME || env.HOME || env.USERPROFILE || ".";
  return {
    port: Number(env.PORT || 3e3),
    database,
    storage: {
      driver,
      localRoot: env.STORAGE_LOCAL_ROOT || "storage",
      // Keys start with content/ (the pack, task 1.7), so the base is the site's root: …/content/manifest.json.
      contentBaseUrl: env.CONTENT_BASE_URL || "http://localhost:3000",
      s3,
      quotaBytes: Number.isFinite(quota) && quota > 0 ? quota : null,
      uploadsDir: env.UPLOADS_DIR || (0, import_node_path.join)(env.HOME || env.USERPROFILE || ".", "petra-uploads")
    },
    monitoring: {
      home,
      backupsDir: (0, import_node_path.join)(home, "backups"),
      appLogsDir: (0, import_node_path.join)(home, "petra-api", "logs"),
      rawLogsDir: (0, import_node_path.join)(home, "logs"),
      siteName: hostOf(env.CONTENT_BASE_URL),
      alertEmail: env.ALERT_EMAIL?.trim() || null
    },
    auth: {
      setupCode: env.SETUP_CODE?.trim() || null,
      cookieSecure: env.COOKIE_SECURE !== "false",
      bcryptCost
    },
    mail: { from: mailFrom(env.MAIL_FROM) },
    // BOOKINGS_OPEN waits for the real payment company (Q102): until then only the named accounts book (Q153 A).
    bookings: { open: false, testers: testerEmails(env.BOOKING_TESTERS) },
    payouts: { key: payoutKeyOf(env.PAYOUT_KEY) }
  };
}

// src/storage/local.ts
var import_promises = require("node:fs/promises");
var import_node_path2 = require("node:path");

// src/storage/types.ts
var SAFE_KEY = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
function assertValidKey(key) {
  if (!SAFE_KEY.test(key) || key.split("/").some((segment) => segment === "." || segment === "..")) {
    throw new Error(`Invalid storage key: ${JSON.stringify(key)}`);
  }
}
function joinUrl(baseUrl, key) {
  assertValidKey(key);
  return `${baseUrl.replace(/\/+$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

// src/storage/local.ts
var isMissing = (error) => error?.code === "ENOENT";
function createLocalStorage({ root, baseUrl }) {
  const pathOf = (key) => {
    assertValidKey(key);
    return (0, import_node_path2.join)(root, ...key.split("/"));
  };
  async function walk(dir) {
    let entries;
    try {
      entries = await (0, import_promises.readdir)(dir, { withFileTypes: true });
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    const files = [];
    for (const entry of entries) {
      const full = (0, import_node_path2.join)(dir, entry.name);
      if (entry.isDirectory()) files.push(...await walk(full));
      else if (entry.isFile() && !entry.name.endsWith(".tmp")) {
        files.push({ key: (0, import_node_path2.relative)(root, full).split(import_node_path2.sep).join("/"), size: (await (0, import_promises.stat)(full)).size });
      }
    }
    return files;
  }
  return {
    driver: "local",
    async put(key, body) {
      const path = pathOf(key);
      await (0, import_promises.mkdir)((0, import_node_path2.dirname)(path), { recursive: true });
      const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
      await (0, import_promises.writeFile)(temp, body);
      await (0, import_promises.rename)(temp, path);
    },
    async get(key) {
      try {
        return new Uint8Array(await (0, import_promises.readFile)(pathOf(key)));
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async delete(key) {
      const path = pathOf(key);
      await (0, import_promises.rm)(path, { force: true });
      const top = (0, import_node_path2.resolve)(root);
      for (let dir = (0, import_node_path2.resolve)((0, import_node_path2.dirname)(path)); dir.startsWith(top + import_node_path2.sep); dir = (0, import_node_path2.dirname)(dir)) {
        try {
          await (0, import_promises.rmdir)(dir);
        } catch {
          break;
        }
      }
    },
    url: (key) => joinUrl(baseUrl, key),
    async stat(key) {
      try {
        const info = await (0, import_promises.stat)(pathOf(key));
        return info.isFile() ? { size: info.size } : null;
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async list(prefix = "") {
      const files = await walk(root);
      return files.filter((f) => f.key.startsWith(prefix)).sort((a, b) => a.key.localeCompare(b.key));
    }
  };
}

// ../../node_modules/.pnpm/aws4fetch@1.0.20/node_modules/aws4fetch/dist/aws4fetch.esm.mjs
var encoder = new TextEncoder();
var HOST_SERVICES = {
  appstream2: "appstream",
  cloudhsmv2: "cloudhsm",
  email: "ses",
  marketplace: "aws-marketplace",
  mobile: "AWSMobileHubService",
  pinpoint: "mobiletargeting",
  queue: "sqs",
  "git-codecommit": "codecommit",
  "mturk-requester-sandbox": "mturk-requester",
  "personalize-runtime": "personalize"
};
var UNSIGNABLE_HEADERS = /* @__PURE__ */ new Set([
  "authorization",
  "content-type",
  "content-length",
  "user-agent",
  "presigned-expires",
  "expect",
  "x-amzn-trace-id",
  "range",
  "connection"
]);
var AwsClient = class {
  constructor({ accessKeyId, secretAccessKey, sessionToken, service, region, cache, retries, initRetryMs }) {
    if (accessKeyId == null) throw new TypeError("accessKeyId is a required option");
    if (secretAccessKey == null) throw new TypeError("secretAccessKey is a required option");
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.sessionToken = sessionToken;
    this.service = service;
    this.region = region;
    this.cache = cache || /* @__PURE__ */ new Map();
    this.retries = retries != null ? retries : 10;
    this.initRetryMs = initRetryMs || 50;
  }
  async sign(input, init) {
    if (input instanceof Request) {
      const { method, url, headers, body } = input;
      init = Object.assign({ method, url, headers }, init);
      if (init.body == null && headers.has("Content-Type")) {
        init.body = body != null && headers.has("X-Amz-Content-Sha256") ? body : await input.clone().arrayBuffer();
      }
      input = url;
    }
    const signer = new AwsV4Signer(Object.assign({ url: input.toString() }, init, this, init && init.aws));
    const signed = Object.assign({}, init, await signer.sign());
    delete signed.aws;
    try {
      return new Request(signed.url.toString(), signed);
    } catch (e) {
      if (e instanceof TypeError) {
        return new Request(signed.url.toString(), Object.assign({ duplex: "half" }, signed));
      }
      throw e;
    }
  }
  async fetch(input, init) {
    for (let i = 0; i <= this.retries; i++) {
      const fetched = fetch(await this.sign(input, init));
      if (i === this.retries) {
        return fetched;
      }
      const res = await fetched;
      if (res.status < 500 && res.status !== 429) {
        return res;
      }
      await new Promise((resolve2) => setTimeout(resolve2, Math.random() * this.initRetryMs * Math.pow(2, i)));
    }
    throw new Error("An unknown error occurred, ensure retries is not negative");
  }
};
var AwsV4Signer = class {
  constructor({ method, url, headers, body, accessKeyId, secretAccessKey, sessionToken, service, region, cache, datetime, signQuery, appendSessionToken, allHeaders, singleEncode }) {
    if (url == null) throw new TypeError("url is a required option");
    if (accessKeyId == null) throw new TypeError("accessKeyId is a required option");
    if (secretAccessKey == null) throw new TypeError("secretAccessKey is a required option");
    this.method = method || (body ? "POST" : "GET");
    this.url = new URL(url);
    this.headers = new Headers(headers || {});
    this.body = body;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.sessionToken = sessionToken;
    let guessedService, guessedRegion;
    if (!service || !region) {
      [guessedService, guessedRegion] = guessServiceRegion(this.url, this.headers);
    }
    this.service = service || guessedService || "";
    this.region = region || guessedRegion || "us-east-1";
    this.cache = cache || /* @__PURE__ */ new Map();
    this.datetime = datetime || (/* @__PURE__ */ new Date()).toISOString().replace(/[:-]|\.\d{3}/g, "");
    this.signQuery = signQuery;
    this.appendSessionToken = appendSessionToken || this.service === "iotdevicegateway";
    this.headers.delete("Host");
    if (this.service === "s3" && !this.signQuery && !this.headers.has("X-Amz-Content-Sha256")) {
      this.headers.set("X-Amz-Content-Sha256", "UNSIGNED-PAYLOAD");
    }
    const params = this.signQuery ? this.url.searchParams : this.headers;
    params.set("X-Amz-Date", this.datetime);
    if (this.sessionToken && !this.appendSessionToken) {
      params.set("X-Amz-Security-Token", this.sessionToken);
    }
    this.signableHeaders = ["host", ...this.headers.keys()].filter((header) => allHeaders || !UNSIGNABLE_HEADERS.has(header)).sort();
    this.signedHeaders = this.signableHeaders.join(";");
    this.canonicalHeaders = this.signableHeaders.map((header) => header + ":" + (header === "host" ? this.url.host : (this.headers.get(header) || "").replace(/\s+/g, " "))).join("\n");
    this.credentialString = [this.datetime.slice(0, 8), this.region, this.service, "aws4_request"].join("/");
    if (this.signQuery) {
      if (this.service === "s3" && !params.has("X-Amz-Expires")) {
        params.set("X-Amz-Expires", "86400");
      }
      params.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
      params.set("X-Amz-Credential", this.accessKeyId + "/" + this.credentialString);
      params.set("X-Amz-SignedHeaders", this.signedHeaders);
    }
    if (this.service === "s3") {
      try {
        this.encodedPath = decodeURIComponent(this.url.pathname.replace(/\+/g, " "));
      } catch (e) {
        this.encodedPath = this.url.pathname;
      }
    } else {
      this.encodedPath = this.url.pathname.replace(/\/+/g, "/");
    }
    if (!singleEncode) {
      this.encodedPath = encodeURIComponent(this.encodedPath).replace(/%2F/g, "/");
    }
    this.encodedPath = encodeRfc3986(this.encodedPath);
    const seenKeys = /* @__PURE__ */ new Set();
    this.encodedSearch = [...this.url.searchParams].filter(([k]) => {
      if (!k) return false;
      if (this.service === "s3") {
        if (seenKeys.has(k)) return false;
        seenKeys.add(k);
      }
      return true;
    }).map((pair) => pair.map((p) => encodeRfc3986(encodeURIComponent(p)))).sort(([k1, v1], [k2, v2]) => k1 < k2 ? -1 : k1 > k2 ? 1 : v1 < v2 ? -1 : v1 > v2 ? 1 : 0).map((pair) => pair.join("=")).join("&");
  }
  async sign() {
    if (this.signQuery) {
      this.url.searchParams.set("X-Amz-Signature", await this.signature());
      if (this.sessionToken && this.appendSessionToken) {
        this.url.searchParams.set("X-Amz-Security-Token", this.sessionToken);
      }
    } else {
      this.headers.set("Authorization", await this.authHeader());
    }
    return {
      method: this.method,
      url: this.url,
      headers: this.headers,
      body: this.body
    };
  }
  async authHeader() {
    return [
      "AWS4-HMAC-SHA256 Credential=" + this.accessKeyId + "/" + this.credentialString,
      "SignedHeaders=" + this.signedHeaders,
      "Signature=" + await this.signature()
    ].join(", ");
  }
  async signature() {
    const date = this.datetime.slice(0, 8);
    const cacheKey = [this.secretAccessKey, date, this.region, this.service].join();
    let kCredentials = this.cache.get(cacheKey);
    if (!kCredentials) {
      const kDate = await hmac("AWS4" + this.secretAccessKey, date);
      const kRegion = await hmac(kDate, this.region);
      const kService = await hmac(kRegion, this.service);
      kCredentials = await hmac(kService, "aws4_request");
      this.cache.set(cacheKey, kCredentials);
    }
    return buf2hex(await hmac(kCredentials, await this.stringToSign()));
  }
  async stringToSign() {
    return [
      "AWS4-HMAC-SHA256",
      this.datetime,
      this.credentialString,
      buf2hex(await hash(await this.canonicalString()))
    ].join("\n");
  }
  async canonicalString() {
    return [
      this.method.toUpperCase(),
      this.encodedPath,
      this.encodedSearch,
      this.canonicalHeaders + "\n",
      this.signedHeaders,
      await this.hexBodyHash()
    ].join("\n");
  }
  async hexBodyHash() {
    let hashHeader = this.headers.get("X-Amz-Content-Sha256") || (this.service === "s3" && this.signQuery ? "UNSIGNED-PAYLOAD" : null);
    if (hashHeader == null) {
      if (this.body && typeof this.body !== "string" && !("byteLength" in this.body)) {
        throw new Error("body must be a string, ArrayBuffer or ArrayBufferView, unless you include the X-Amz-Content-Sha256 header");
      }
      hashHeader = buf2hex(await hash(this.body || ""));
    }
    return hashHeader;
  }
};
async function hmac(key, string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    typeof key === "string" ? encoder.encode(key) : key,
    { name: "HMAC", hash: { name: "SHA-256" } },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(string));
}
async function hash(content) {
  return crypto.subtle.digest("SHA-256", typeof content === "string" ? encoder.encode(content) : content);
}
var HEX_CHARS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];
function buf2hex(arrayBuffer) {
  const buffer = new Uint8Array(arrayBuffer);
  let out = "";
  for (let idx = 0; idx < buffer.length; idx++) {
    const n = buffer[idx];
    out += HEX_CHARS[n >>> 4 & 15];
    out += HEX_CHARS[n & 15];
  }
  return out;
}
function encodeRfc3986(urlEncodedStr) {
  return urlEncodedStr.replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
function guessServiceRegion(url, headers) {
  const { hostname, pathname } = url;
  if (hostname.endsWith(".on.aws")) {
    const match2 = hostname.match(/^[^.]{1,63}\.lambda-url\.([^.]{1,63})\.on\.aws$/);
    return match2 != null ? ["lambda", match2[1] || ""] : ["", ""];
  }
  if (hostname.endsWith(".r2.cloudflarestorage.com")) {
    return ["s3", "auto"];
  }
  if (hostname.endsWith(".backblazeb2.com")) {
    const match2 = hostname.match(/^(?:[^.]{1,63}\.)?s3\.([^.]{1,63})\.backblazeb2\.com$/);
    return match2 != null ? ["s3", match2[1] || ""] : ["", ""];
  }
  const match = hostname.replace("dualstack.", "").match(/([^.]{1,63})\.(?:([^.]{0,63})\.)?amazonaws\.com(?:\.cn)?$/);
  let service = match && match[1] || "";
  let region = match && match[2];
  if (region === "us-gov") {
    region = "us-gov-west-1";
  } else if (region === "s3" || region === "s3-accelerate") {
    region = "us-east-1";
    service = "s3";
  } else if (service === "iot") {
    if (hostname.startsWith("iot.")) {
      service = "execute-api";
    } else if (hostname.startsWith("data.jobs.iot.")) {
      service = "iot-jobs-data";
    } else {
      service = pathname === "/mqtt" ? "iotdevicegateway" : "iotdata";
    }
  } else if (service === "autoscaling") {
    const targetPrefix = (headers.get("X-Amz-Target") || "").split(".")[0];
    if (targetPrefix === "AnyScaleFrontendService") {
      service = "application-autoscaling";
    } else if (targetPrefix === "AnyScaleScalingPlannerFrontendService") {
      service = "autoscaling-plans";
    }
  } else if (region == null && service.startsWith("s3-")) {
    region = service.slice(3).replace(/^fips-|^external-1/, "");
    service = "s3";
  } else if (service.endsWith("-fips")) {
    service = service.slice(0, -5);
  } else if (region && /-\d$/.test(service) && !/-\d$/.test(region)) {
    [service, region] = [region, service];
  }
  return [HOST_SERVICES[service] || service, region || ""];
}

// src/storage/s3.ts
var xmlValues = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => decodeXml(m[1] ?? ""));
var decodeXml = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
function createS3Storage(config, fetchImpl = fetch) {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    service: "s3"
  });
  const bucketUrl = `${config.endpoint.replace(/\/+$/, "")}/${encodeURIComponent(config.bucket)}`;
  const objectUrl = (key) => {
    assertValidKey(key);
    return `${bucketUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
  };
  const send = async (url, init = {}) => fetchImpl(await client.sign(url, init));
  const fail = async (action, key, res) => {
    throw new Error(`S3 ${action} ${key} failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  };
  return {
    driver: "s3",
    async put(key, body, contentType) {
      const res = await send(objectUrl(key), { method: "PUT", body, headers: { "content-type": contentType } });
      if (!res.ok) await fail("PUT", key, res);
    },
    async get(key) {
      const res = await send(objectUrl(key));
      if (res.status === 404) return null;
      if (!res.ok) await fail("GET", key, res);
      return new Uint8Array(await res.arrayBuffer());
    },
    async delete(key) {
      const res = await send(objectUrl(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) await fail("DELETE", key, res);
    },
    url: (key) => joinUrl(config.baseUrl, key),
    async stat(key) {
      const res = await send(objectUrl(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) await fail("HEAD", key, res);
      return { size: Number(res.headers.get("content-length") ?? 0) };
    },
    async list(prefix = "") {
      const files = [];
      let token;
      do {
        const url = new URL(bucketUrl);
        url.searchParams.set("list-type", "2");
        if (prefix) url.searchParams.set("prefix", prefix);
        if (token) url.searchParams.set("continuation-token", token);
        const res = await send(url.toString());
        if (!res.ok) await fail("LIST", prefix || "(all)", res);
        const xml = await res.text();
        for (const block of xmlValues(xml, "Contents")) {
          const [key] = xmlValues(block, "Key");
          const [size] = xmlValues(block, "Size");
          if (key !== void 0) files.push({ key, size: Number(size ?? 0) });
        }
        token = xmlValues(xml, "IsTruncated")[0] === "true" ? xmlValues(xml, "NextContinuationToken")[0] : void 0;
      } while (token);
      return files.sort((a, b) => a.key.localeCompare(b.key));
    }
  };
}

// src/storage/migrate.ts
var CONTENT_TYPES = {
  json: "application/json",
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac"
};
var contentTypeFor = (key) => CONTENT_TYPES[key.slice(key.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";
async function migrateStorage(source, target, { dryRun = false } = {}) {
  const files = await source.list();
  let copied = 0;
  let skipped = 0;
  for (const file of files) {
    const existing = await target.stat(file.key);
    if (existing?.size === file.size) {
      skipped += 1;
      continue;
    }
    if (!dryRun) {
      const body = await source.get(file.key);
      if (!body) throw new Error(`${file.key} disappeared during the copy`);
      await target.put(file.key, body, contentTypeFor(file.key));
    }
    copied += 1;
  }
  const bytes = files.reduce((sum, f) => sum + f.size, 0);
  if (dryRun) return { files: files.length, bytes, copied, skipped, problems: [] };
  const remote = new Map((await target.list()).map((f) => [f.key, f.size]));
  const problems = files.filter((f) => remote.get(f.key) !== f.size).map((f) => `${f.key}: source ${f.size}, target ${remote.get(f.key) ?? "missing"}`);
  return { files: files.length, bytes, copied, skipped, problems };
}

// ../../scripts/migrate-storage.ts
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const envIndex = args.indexOf("--env");
  const envFile = envIndex >= 0 ? args[envIndex + 1] : ".env";
  if (envFile && (0, import_node_fs.existsSync)(envFile)) process.loadEnvFile(envFile);
  const { storage } = readConfig();
  if (!storage.s3) {
    console.error("S3 settings are missing (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY).");
    return 1;
  }
  const source = createLocalStorage({ root: storage.localRoot, baseUrl: storage.contentBaseUrl });
  const target = createS3Storage({ ...storage.s3, baseUrl: storage.contentBaseUrl });
  const result = await migrateStorage(source, target, { dryRun });
  const megabytes = (result.bytes / 1024 / 1024).toFixed(1);
  console.log(`${result.files} files, ${megabytes} MB in ${storage.localRoot}${dryRun ? " (dry run)" : ""}`);
  console.log(`${dryRun ? "Would copy" : "Copied"} ${result.copied}, already there ${result.skipped}`);
  if (dryRun) return 0;
  if (result.problems.length > 0) {
    console.error(`Verification FAILED for ${result.problems.length} file(s). Do not switch STORAGE_DRIVER.`);
    for (const problem of result.problems.slice(0, 50)) console.error(`  ${problem}`);
    return 1;
  }
  console.log(`Verified: all ${result.files} files are in s3 with matching sizes. Safe to switch STORAGE_DRIVER=s3.`);
  return 0;
}
main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
//# sourceMappingURL=migrate-storage.cjs.map
