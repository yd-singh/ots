import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const cfg = 'wrangler.production.json';
if (!existsSync(cfg)) throw new Error('Run npm run configure first.');
const { d1_databases, vars } = JSON.parse(readFileSync(cfg, 'utf8'));
if (vars.MODE !== 'production' || !vars.TURNSTILE_SITE_KEY || !d1_databases[0].database_id)
  throw Error('Invalid production config.');
const checkOnly = process.argv.includes('--dry-run');
if (!checkOnly && !process.argv.includes('--confirm-free')) {
  console.error(
    'Stopped. Check the active Cloudflare account is on Workers Free, then run npm run deploy -- --confirm-free. This script cannot verify your billing plan.'
  );
  process.exit(1);
}
const run = (tool, ...args) => execFileSync(tool, args, { stdio: 'inherit' });
run('npm', 'test');
run('npm', 'run', 'build');
run('wrangler', 'deploy', '--config', cfg, '--dry-run');
if (!checkOnly) {
  run('wrangler', 'd1', 'migrations', 'apply', 'DB', '--remote', '--config', cfg);
  run('wrangler', 'deploy', '--config', cfg);
  console.log(
    'First deployment: run npm run secret to set the Turnstile secret. The API stays closed without it.'
  );
}
