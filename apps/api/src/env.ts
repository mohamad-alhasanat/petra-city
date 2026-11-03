import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Where to look for .env, first match wins:
 * 1. PETRA_ENV_FILE, if set;
 * 2. next to the running file (the bundled server.cjs in ~/petra-api). Under cPanel's Passenger the
 *    working directory is not the app folder, so process.cwd() alone does not find it;
 * 3. the working directory (local development: apps/api/.env).
 */
function envFileCandidates(): string[] {
  const candidates: (string | undefined)[] = [process.env.PETRA_ENV_FILE];
  if (typeof __dirname !== 'undefined') candidates.push(join(__dirname, '.env'));
  candidates.push(join(process.cwd(), '.env'));
  return candidates.filter((c): c is string => Boolean(c));
}

/** Loads .env into process.env (Node 20.12+ reads it natively). Returns the file used, or null. */
export function loadEnvFile(): string | null {
  // Secrets live in .env on the server (never in the repo).
  const file = envFileCandidates().find((candidate) => existsSync(candidate)) ?? null;
  if (file) process.loadEnvFile(file);
  return file;
}
