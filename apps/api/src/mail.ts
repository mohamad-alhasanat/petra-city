// Sending email: the storage alert (task 1.10) and the visitor accounts' codes (step M1.1).
// On the server, mail goes out through the hosting's own mail program (sendmail, cPanel's Exim), so no mail password
// is needed. siqexperiance.com's mail is on the same server, and its SPF and DKIM records cover it (checked
// 2026-11-07), so a From address @siqexperiance.com is signed and authenticated (docs/HOSTING.md → Email).
import { spawn } from 'node:child_process';

export interface MailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

export type Mailer = (message: MailMessage) => Promise<void>;

/** A header value must stay on one line: a line break would let a value add headers of its own. */
function headerValue(value: string): string {
  if (/[\r\n]/.test(value)) throw new Error('A mail header value cannot contain a line break');
  return value;
}

/** The address inside a From value such as `Petra City <no-reply@example.com>`. */
export function addressOf(from: string): string {
  const match = /<([^<>\s]+@[^<>\s]+)>\s*$/.exec(from);
  return (match?.[1] ?? from).trim();
}

/**
 * Sends through the hosting's mail program. `from` (MAIL_FROM) sets the From header and the envelope sender, so
 * bounces come back to that address and the message is signed for its domain.
 */
export function sendmailMailer({
  path = '/usr/sbin/sendmail',
  from = null,
}: { path?: string; from?: string | null } = {}): Mailer {
  return (message) =>
    new Promise((resolve, reject) => {
      const args = ['-t', '-i', ...(from ? ['-f', addressOf(headerValue(from))] : [])];
      const child = spawn(path, args, { stdio: ['pipe', 'ignore', 'pipe'] });
      let errors = '';
      child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()));
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`sendmail exited ${code}: ${errors}`))));
      const headers = [
        ...(from ? [`From: ${headerValue(from)}`] : []),
        `To: ${headerValue(message.to)}`,
        `Subject: ${headerValue(message.subject)}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
        'Content-Transfer-Encoding: 8bit',
      ];
      child.stdin.end(`${headers.join('\n')}\n\n${message.text}\n`);
    });
}

/** Local development: prints each email in the API's terminal instead of sending it (codes included). */
export const consoleMailer: Mailer = async (message) => {
  console.log(`\n── Email to ${message.to} (not sent: local development) ──\n${message.subject}\n\n${message.text}\n`);
};
