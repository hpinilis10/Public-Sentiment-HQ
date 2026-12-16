import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const WP_SITE_URL = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/+$/, '');
const WP_USERNAME = process.env.WP_USERNAME || '';
const WP_APP_PASSWORD = process.env.WP_APP_PASSWORD || '';

const BACKUP_DIR = path.join(ROOT, 'backups', 'wordpress-original-2026-12-16');

async function main() {
  if (!WP_USERNAME || !WP_APP_PASSWORD) {
    throw new Error('WP_USERNAME and WP_APP_PASSWORD are required to restore WordPress pages.');
  }

  const rawPath = path.join(BACKUP_DIR, 'pages-raw.json');
  const publicPath = path.join(BACKUP_DIR, 'pages.json');

  let records = [];
  if (fs.existsSync(rawPath)) {
    records = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
    console.log(`Loaded ${records.length} original pages from pages-raw.json (exact Gutenberg block backup).`);
  } else if (fs.existsSync(publicPath)) {
    const publicPages = JSON.parse(fs.readFileSync(publicPath, 'utf8'));
    records = publicPages.map((p) => ({
      id: p.id,
      slug: p.slug,
      status: p.status || 'publish',
      template: p.template ?? 'page-no-title',
      title: p?.title?.rendered || '',
      content: p?.content?.rendered || ''
    }));
    console.log(`Loaded ${records.length} original pages from pages.json fallback.`);
  } else {
    throw new Error(`No backup found in ${BACKUP_DIR}`);
  }

  const authHeader = 'Basic ' + Buffer.from(`${WP_USERNAME}:${WP_APP_PASSWORD}`).toString('base64');

  for (const page of records) {
    const endpoint = `${WP_SITE_URL}/wp-json/wp/v2/pages/${page.id}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: page.title,
        slug: page.slug,
        status: page.status || 'publish',
        template: page.template ?? 'page-no-title',
        content: page.content
      }),
      signal: AbortSignal.timeout(30000)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Failed restoring page ${page.id} (${page.slug}): HTTP ${res.status} ${JSON.stringify(data).slice(0, 260)}`);
    }
    console.log(`Restored page ID ${data.id} (/${data.slug}/) -> ${data.link}`);
  }

  console.log('Original WordPress pages restored successfully.');
}

main().catch((err) => {
  console.error('Restore failed:', err.message || err);
  process.exit(1);
});
