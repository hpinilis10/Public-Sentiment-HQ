import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const WP_SITE_URL = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/+$/, '');
const WP_USERNAME = process.env.WP_USERNAME || '';
const WP_APP_PASSWORD = process.env.WP_APP_PASSWORD || '';

const ORIGINAL_PAGE_IDS = [5, 6, 7, 9, 10, 42, 43, 44, 45, 47];
const BACKUP_DIR = path.join(ROOT, 'backups', 'wordpress-original-2026-12-16');
const PAGES_HTML_DIR = path.join(BACKUP_DIR, 'pages');

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} fetching ${url}: ${body.slice(0, 300)}`);
  }
  return res.json();
}

async function main() {
  fs.mkdirSync(PAGES_HTML_DIR, { recursive: true });

  const pagesJsonPath = path.join(BACKUP_DIR, 'pages.json');
  const postsJsonPath = path.join(BACKUP_DIR, 'posts.json');
  const mediaJsonPath = path.join(BACKUP_DIR, 'media.json');
  const categoriesJsonPath = path.join(BACKUP_DIR, 'categories.json');
  const pagesRawJsonPath = path.join(BACKUP_DIR, 'pages-raw.json');

  if (!fs.existsSync(pagesJsonPath)) {
    console.log('Fetching original WordPress pages snapshot...');
    const pages = await fetchJson(
      `${WP_SITE_URL}/wp-json/wp/v2/pages?include=${ORIGINAL_PAGE_IDS.join(',')}&per_page=20`
    );

    const foundIds = new Set(pages.map((p) => p.id));
    const missing = ORIGINAL_PAGE_IDS.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new Error(`Missing expected original WordPress pages: ${missing.join(', ')}`);
    }

    const alreadyReplaced = pages.filter((p) => String(p?.content?.rendered || '').includes('flow-preview-root'));
    if (alreadyReplaced.length > 0) {
      throw new Error(
        `Refusing to save backup as original: pages already contain flow-preview-root (${alreadyReplaced.map((p) => p.slug).join(', ')})`
      );
    }

    fs.writeFileSync(pagesJsonPath, JSON.stringify(pages, null, 2) + '\n', 'utf8');
    for (const page of pages) {
      const htmlPath = path.join(PAGES_HTML_DIR, `${page.id}-${page.slug}.html`);
      const rendered = page?.content?.rendered || '';
      fs.writeFileSync(htmlPath, rendered + '\n', 'utf8');
    }
    console.log(`Saved ${pages.length} original pages to backups/wordpress-original-2026-12-16/pages.json and pages/*.html`);

    const [posts, media, categories] = await Promise.all([
      fetchJson(`${WP_SITE_URL}/wp-json/wp/v2/posts?per_page=100&_embed=1`),
      fetchJson(`${WP_SITE_URL}/wp-json/wp/v2/media?per_page=100`),
      fetchJson(`${WP_SITE_URL}/wp-json/wp/v2/categories?per_page=100`)
    ]);

    fs.writeFileSync(postsJsonPath, JSON.stringify(posts, null, 2) + '\n', 'utf8');
    fs.writeFileSync(mediaJsonPath, JSON.stringify(media, null, 2) + '\n', 'utf8');
    fs.writeFileSync(categoriesJsonPath, JSON.stringify(categories, null, 2) + '\n', 'utf8');
    console.log(`Saved ${posts.length} posts, ${media.length} media items, ${categories.length} categories.`);
  } else {
    console.log('Original public backup (pages.json) already exists — preserving untouched.');
  }

  if (WP_USERNAME && WP_APP_PASSWORD && !fs.existsSync(pagesRawJsonPath)) {
    console.log('Fetching authenticated raw block markup (?context=edit) for exact 1-click restore...');
    const authHeader = 'Basic ' + Buffer.from(`${WP_USERNAME}:${WP_APP_PASSWORD}`).toString('base64');
    const rawPages = [];

    for (const id of ORIGINAL_PAGE_IDS) {
      const page = await fetchJson(
        `${WP_SITE_URL}/wp-json/wp/v2/pages/${id}?context=edit`,
        { Authorization: authHeader }
      );
      const rawContent = String(page?.content?.raw || page?.content?.rendered || '');
      if (rawContent.includes('flow-preview-root')) {
        console.warn(`Skipping page ${id} (${page.slug}) for raw backup because it already contains flow-preview-root.`);
        continue;
      }
      rawPages.push({
        id: page.id,
        slug: page.slug,
        status: page.status,
        template: page.template || '',
        title: page?.title?.raw || page?.title?.rendered || '',
        content: rawContent,
        excerpt: page?.excerpt?.raw || page?.excerpt?.rendered || '',
        parent: page.parent || 0,
        menu_order: page.menu_order || 0
      });
    }

    if (rawPages.length > 0) {
      fs.writeFileSync(pagesRawJsonPath, JSON.stringify(rawPages, null, 2) + '\n', 'utf8');
      console.log(`Saved ${rawPages.length} raw Gutenberg page backups to pages-raw.json.`);
    } else {
      console.log('No un-migrated raw pages saved (all pages already migrated or empty).');
    }
  } else if (fs.existsSync(pagesRawJsonPath)) {
    console.log('Raw block backup (pages-raw.json) already exists — preserving untouched.');
  } else {
    console.log('WP_USERNAME / WP_APP_PASSWORD not set — skipping authenticated pages-raw.json fetch for now.');
  }
}

main().catch((err) => {
  console.error('Backup failed:', err.message || err);
  process.exit(1);
});
