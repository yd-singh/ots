import { readFileSync, writeFileSync } from 'node:fs';

const [id, siteKey] = process.argv.slice(2);
if (
  !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id ?? '') ||
  /^0{8}-0000-0000-0000-0{12}$/.test(id) ||
  !/^[a-zA-Z0-9_-]{15,80}$/.test(siteKey ?? '') ||
  /^[123]x0+/.test(siteKey)
) {
  console.error(
    'Usage: npm run configure -- <D1 database UUID> <public Turnstile site key>. Do not enter the secret key.'
  );
  process.exit(1);
}
const config = JSON.parse(readFileSync('wrangler.json', 'utf8'));
config.d1_databases[0].database_id = id;
config.vars = { MODE: 'production', TURNSTILE_SITE_KEY: siteKey };
writeFileSync('wrangler.production.json', JSON.stringify(config, null, 2) + '\n');
console.log('Production config saved locally. No remote changes.');
