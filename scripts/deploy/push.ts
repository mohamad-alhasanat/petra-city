// Sends the current deploy build (.deploy/, made by prepare.ts) to the server over SSH and runs deploy.sh there.
// Only the built files travel: api/, admin/, deploy.sh, DEPLOY.md. No passwords: it uses the SSH key
// ~/.ssh/petra_city_ed25519, which must be authorised in cPanel → SSH Access.
//
// Usage: node scripts/deploy/push.ts   (settings: DEPLOY_SSH_HOST, DEPLOY_SSH_USER, DEPLOY_SSH_PORT, DEPLOY_SSH_KEY)

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const worktree = join(root, '.deploy');
const host = process.env.DEPLOY_SSH_HOST ?? 'server106.orangehost.com';
const user = process.env.DEPLOY_SSH_USER ?? 'siqexper';
const port = process.env.DEPLOY_SSH_PORT ?? '22';
const key = process.env.DEPLOY_SSH_KEY ?? join(homedir(), '.ssh', 'petra_city_ed25519');

if (!existsSync(join(worktree, 'deploy.sh'))) {
  console.error('No deploy build found. Run: node scripts/deploy/prepare.ts');
  process.exit(1);
}

const remote =
  'rm -rf ~/.petra-deploy && mkdir -p ~/.petra-deploy && tar -xzf - -C ~/.petra-deploy && sh ~/.petra-deploy/deploy.sh';
const tar = spawn('tar', ['-czf', '-', '-C', worktree, 'api', 'admin', 'deploy.sh', 'DEPLOY.md'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
const ssh = spawn(
  'ssh',
  ['-i', key, '-p', port, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new', `${user}@${host}`, remote],
  { stdio: ['pipe', 'inherit', 'inherit'] },
);
tar.stdout.pipe(ssh.stdin);

const exitCode = (child: ReturnType<typeof spawn>): Promise<number> =>
  new Promise((resolve) => child.on('close', (code) => resolve(code ?? 1)));
const [tarCode, sshCode] = await Promise.all([exitCode(tar), exitCode(ssh)]);
if (tarCode !== 0 || sshCode !== 0) {
  console.error(`Deploy failed (tar ${tarCode}, ssh ${sshCode}). Is the key authorised in cPanel → SSH Access?`);
  process.exit(1);
}
console.log(`Deployed to ${user}@${host}. Check https://petracity.siqexperiance.com/api/health`);
