// Resets a dashboard password from the server, for a forgotten password (the dashboard sends no email, Q53).
//
// On the server (cPanel → Terminal):  ~/nodevenv/petra-api/20/bin/node ~/petra-api/reset-password.cjs [email]
//   (the API's Node 20; the Terminal's plain `node` is version 16)
//   - without an email it resets the owner's password;
//   - it asks for the new password twice; what you type is not shown;
//   - every session of the account ends, so all devices sign in again with the new password.
// Bundled by apps/api/build.mjs. Needs the database settings in ~/petra-api/.env.

import { readConfig } from '../apps/api/src/config.ts';
import { createDatabase } from '../apps/api/src/db.ts';
import { loadEnvFile } from '../apps/api/src/env.ts';
import { ResetError, findAccount, passwordProblem, resetPassword } from '../apps/api/src/auth/reset.ts';

/** Asks for a line without showing what is typed (a terminal), or reads it from piped input. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    process.stdout.write(question);
    if (!input.isTTY) {
      let text = '';
      input.setEncoding('utf8');
      const onData = (chunk: string) => {
        text += chunk;
        const end = text.indexOf('\n');
        if (end >= 0) {
          input.off('data', onData);
          input.pause();
          process.stdout.write('\n');
          resolve(text.slice(0, end).replace(/\r$/, ''));
        }
      };
      input.on('data', onData);
      input.resume();
      return;
    }
    let text = '';
    input.setRawMode(true);
    input.setEncoding('utf8');
    const done = (error?: Error) => {
      input.setRawMode(false);
      input.off('data', onKey);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(text);
    };
    const onKey = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return done();
        if (char === '\u0003') return done(new ResetError('Stopped. Nothing was changed.'));
        if (char === '\u007f' || char === '\b') text = [...text].slice(0, -1).join('');
        else if (char >= ' ') text += char;
      }
    };
    input.on('data', onKey);
    input.resume();
  });
}

async function main(): Promise<number> {
  const email = process.argv[2] ?? null;
  const envFile = loadEnvFile();
  const config = readConfig();
  if (!config.database) {
    console.error(`No database settings found${envFile ? ` in ${envFile}` : ' (.env not found)'}.`);
    return 1;
  }
  const db = createDatabase(config.database);
  try {
    const user = await findAccount(db, email);
    console.log(`Resetting the password of ${user.name} (${user.email}, ${user.role}).`);
    const password = await askHidden('New password (at least 12 characters, not shown): ');
    const problem = passwordProblem(password);
    if (problem) throw new ResetError(`${problem} Nothing was changed.`);
    const again = await askHidden('The same password again: ');
    if (again !== password) throw new ResetError('The two passwords are not the same. Nothing was changed.');
    await resetPassword(db, user, password, { bcryptCost: config.auth.bcryptCost, now: new Date() });
    console.log('Done. Sign in to the dashboard with the new password; every other device is signed out.');
    return 0;
  } catch (error) {
    if (error instanceof ResetError) {
      console.error(error.message);
      return 1;
    }
    throw error;
  } finally {
    await db.destroy();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
