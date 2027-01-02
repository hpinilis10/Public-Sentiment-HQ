/**
 * Read-only post-publish SEO audit. Uses only public WordPress pages, robots.txt
 * and the two existing sitemap systems. No additional API key, paid service or
 * unsupported Google Indexing API requests.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SEO_UTILITY_PAGES } from '../agents/wordpress-publisher/seo.mjs';

const USER_AGENT = 'PublicSentimentHQ/1.0 (+https://publicsentiment.news)';
const MAX_SITEMAPS = 30;

function decode(value = '') {
  return String(value).replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, entity => {
    const key = entity.toLowerCase();
    const named = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>' };
    if (named[key]) return named[key];
    const number = key.startsWith('&#x') ? parseInt(key.slice(3, -1), 16) : parseInt(key.slice(2, -1), 10);
    try { return String.fromCodePoint(number); } catch { return entity; }
  });
}

function attrs(tag) {
  return Object.fromEntries(Array.from(tag.matchAll(/([^\s=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
    match => [match[1].toLowerCase(), decode(match[2] ?? match[3] ?? match[4])]));
}

function urlKey(value, base) {
  try {
    const url = new URL(value, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    url.hash = '';
    if (url.pathname !== '/') url.pathname = url.pathname.replace(/\/+$/, '');
    return url.href;
  } catch { return ''; }
}

function noindex(value = '') {
  return /(?:^|[\s,;:])(?:noindex|none)(?:$|[\s,;])/i.test(value);
}

export function inspectHead(html = '', header = '') {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1] || '';
  const meta = Array.from(head.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi), match => attrs(match[0]));
  const links = Array.from(head.matchAll(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi), match => attrs(match[0]));
  const firstMeta = (name) => meta.find(m => (m.name || m.property || '').toLowerCase() === name)?.content || '';
  const graph = [];
  function add(node) {
    if (Array.isArray(node)) return node.forEach(add);
    if (!node || typeof node !== 'object') return;
    if (node['@graph']) add(node['@graph']);
    if (node['@type']) graph.push(node);
  }
  for (const match of head.matchAll(/<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attrs(match[1]).type?.toLowerCase() !== 'application/ld+json') continue;
    try { add(JSON.parse(match[2])); } catch { /* malformed schema is not counted */ }
  }
  const types = node => [node?.['@type']].flat().map(value => String(value || '').split('/').pop());
  const article = graph.find(node => types(node).includes('NewsArticle')) ||
    graph.find(node => types(node).some(type => ['Article', 'BlogPosting'].includes(type)));
  const resolve = value => value?.['@id'] ? graph.find(node => node['@id'] === value['@id']) || value : value;
  const hasAuthor = [article?.author].flat().some(author => {
    const node = resolve(author);
    return Boolean(typeof node === 'string' ? node : node?.name);
  });
  const hasImage = [article?.image].flat().some(image => {
    const node = resolve(image);
    return Boolean(urlKey(typeof node === 'string' ? node : node?.url || node?.contentUrl));
  });
  return {
    title: decode(head.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] || '').trim(),
    description: firstMeta('description').trim(),
    canonical: links.filter(link => (link.rel || '').toLowerCase().split(/\s+/).includes('canonical')).map(link => link.href).filter(Boolean),
    indexBlocked: noindex(header) || meta.some(m => ['robots', 'googlebot', 'googlebot-news'].includes((m.name || '').toLowerCase()) && noindex(m.content)),
    ogTitle: firstMeta('og:title'),
    ogDescription: firstMeta('og:description'),
    articleType: article ? types(article).find(type => ['NewsArticle', 'Article', 'BlogPosting'].includes(type)) : null,
    hasHeadline: Boolean(article?.headline),
    hasAuthor,
    hasImage,
    hasPublishedDate: Boolean(article?.datePublished && Number.isFinite(Date.parse(article.datePublished))),
    hasModifiedDate: Boolean(article?.dateModified && Number.isFinite(Date.parse(article.dateModified)))
  };
}

// Evaluate the applicable robots.txt group for the Googlebot user agent.
// Longest matching rule wins; an Allow wins a tie. Empty Disallow is no rule.
export function robotsAllows(text, targetUrl) {
  const groups = [];
  let group = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([^:]+):\s*(.*)$/);
    if (!m) continue;
    const key = m[1].trim().toLowerCase(), value = m[2].trim();
    if (key === 'user-agent') {
      if (!group || group.rules.length) { group = { agents: [], rules: [] }; groups.push(group); }
      group.agents.push(value.toLowerCase());
    } else if (group && ['allow', 'disallow'].includes(key)) {
      group.rules.push({ allow: key === 'allow', value });
    }
  }
  const exact = groups.filter(g => g.agents.includes('googlebot'));
  const relevant = exact.length ? exact : groups.filter(g => g.agents.includes('*'));
  const url = new URL(targetUrl);
  const target = url.pathname + url.search;
  const matches = relevant.flatMap(g => g.rules).filter(rule => rule.value).filter(rule => {
    const end = rule.value.endsWith('$');
    const pattern = (end ? rule.value.slice(0, -1) : rule.value)
      .split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp('^' + pattern + (end ? '$' : '')).test(target);
  });
  matches.sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow));
  return matches[0]?.allow ?? true;
}

export function sitemapEntries(xml = '') {
  const index = /<sitemapindex\b/i.test(xml);
  const urlset = /<urlset\b/i.test(xml);
  if (!index && !urlset) throw new Error('not an XML sitemap');
  const tag = index ? 'sitemap' : 'url';
  const entries = Array.from(xml.matchAll(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + tag + '\\s*>', 'gi')),
    match => decode(match[1].match(/<loc\b[^>]*>([\s\S]*?)<\/loc\s*>/i)?.[1] || '').trim()).filter(Boolean);
  return { index, entries };
}

async function readPublic(url, fetchImpl, timeout = 10000) {
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': USER_AGENT, 'Cache-Control': 'no-cache' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout)
  });
  return { status: res.status, ok: res.ok, url: res.url || url, headers: res.headers, text: await res.text() };
}

export async function collectSitemap(root, fetchImpl = fetch) {
  const origin = new URL(root).origin;
  const urls = new Set(), seen = new Set(), issues = [];
  async function visit(url) {
    const key = urlKey(url);
    if (!key || new URL(key).origin !== origin || seen.has(key)) return;
    if (seen.size >= MAX_SITEMAPS) { issues.push('Sitemap limit reached.'); return; }
    seen.add(key);
    try {
      const res = await readPublic(url, fetchImpl);
      if (!res.ok || new URL(res.url).origin !== origin) throw new Error(`HTTP ${res.status} or unexpected redirect`);
      const parsed = sitemapEntries(res.text);
      if (parsed.index) {
        for (const child of parsed.entries) await visit(child);
      } else {
        for (const entry of parsed.entries) if (urlKey(entry)) urls.add(urlKey(entry));
      }
    } catch {
      issues.push(`Could not read ${new URL(url).pathname}.`);
    }
  }
  await visit(root);
  return { root, urls, issues };
}

function sitemapStatus(sitemap, key) {
  return sitemap.urls.has(key) ? 'present' : sitemap.issues.length ? 'unverified' : 'missing';
}
function membership(sitemaps, key) {
  return Object.fromEntries(Object.entries(sitemaps).map(([name, map]) => [name, sitemapStatus(map, key)]));
}

export async function auditReport(report, { siteUrl = 'https://publicsentiment.news', fetchImpl = fetch } = {}) {
  const base = siteUrl.replace(/\/$/, '');
  const origin = new URL(base).origin;
  const jetpack = await collectSitemap(base + '/sitemap.xml', fetchImpl);
  const yoast = await collectSitemap(base + '/sitemap_index.xml', fetchImpl);
  const robots = await readPublic(base + '/robots.txt', fetchImpl).catch(() => null);
  const sitemaps = { jetpack, yoast };
  const published = (report.results || []).filter(row => row.wpStatus === 'publish');
  async function checkArticle(row) {
    const url = row.postUrl;
    const key = urlKey(url);
    const issues = [...(row.seoMetadata?.issues || [])];
    if (!key || new URL(key).origin !== origin) {
      return { postId: row.postId, url: url || null, status: 'warning', issues: [...issues, 'Missing or invalid public article URL.'] };
    }
    let details = {};
    try {
      const res = await readPublic(url, fetchImpl);
      if (res.status !== 200) {
        issues.push(`Public page returned HTTP ${res.status}; on-page SEO could not be verified.`);
      } else {
      details = inspectHead(res.text, res.headers?.get('x-robots-tag') || '');
      if (urlKey(res.url) !== key) issues.push('Article redirects away from the recorded permalink.');
      if (details.indexBlocked) issues.push('A robots meta tag or HTTP header blocks indexing.');
      if (!details.title) issues.push('Missing SEO title.');
      if (!details.description) issues.push('Missing meta description.');
      if (details.canonical.length !== 1 || urlKey(details.canonical[0], url) !== key) issues.push('Missing, duplicate or mismatched canonical URL.');
      if (!details.ogTitle || !details.ogDescription) issues.push('Missing social share title or description.');
      if (details.articleType !== 'NewsArticle') issues.push(details.articleType ? 'Article schema is not NewsArticle.' : 'No article structured data.');
      // Fresh posts need not declare a separate modified date. Flag it only for an updated article.
      if (!details.hasHeadline || !details.hasAuthor || !details.hasImage || !details.hasPublishedDate || (row.updatedExisting && !details.hasModifiedDate)) {
        const missing = [['headline', details.hasHeadline], ['author', details.hasAuthor], ['image', details.hasImage],
          ['publication date', details.hasPublishedDate], ['modified date for an updated article', !row.updatedExisting || details.hasModifiedDate]].filter(([, ok]) => !ok).map(([name]) => name);
        issues.push(`Missing article structured-data fields: ${missing.join(', ')}.`);
      }
      }
    } catch {
      issues.push('Could not fetch or inspect the public article.');
    }
    if (!robots || (!robots.ok && robots.status !== 404)) issues.push('Could not confirm robots.txt crawl permission.');
    else if (robots.ok && !robotsAllows(robots.text, url)) issues.push('robots.txt disallows Googlebot from crawling the article.');
    const sitemap = membership(sitemaps, key);
    if (sitemap.yoast !== 'present') issues.push(`Yoast sitemap: ${sitemap.yoast}; sitemap updates may lag publication.`);
    if (sitemap.jetpack !== 'present') issues.push(`Jetpack sitemap: ${sitemap.jetpack}; sitemap updates may lag publication.`);
    return { postId: row.postId, url, status: issues.length ? 'warning' : 'pass', issues, sitemap, details };
  }
  async function checkUtility(slug) {
    const url = base + '/' + slug + '/';
    const key = urlKey(url);
    const issues = [];
    try {
      const res = await readPublic(url, fetchImpl);
      if (!res.ok) issues.push(`Utility page returned HTTP ${res.status}; indexability could not be verified.`);
      else {
        if (urlKey(res.url) !== key) issues.push('Utility page redirects away from its expected URL.');
        if (!inspectHead(res.text, res.headers?.get('x-robots-tag') || '').indexBlocked) issues.push('Utility page is still indexable.');
      }
    } catch { issues.push('Could not inspect utility page.'); }
    const sitemap = membership(sitemaps, key);
    for (const [name, status] of Object.entries(sitemap)) {
      if (status === 'present') issues.push(`Utility page is still listed in the ${name} sitemap.`);
      if (status === 'unverified') issues.push(`Could not confirm exclusion from the ${name} sitemap.`);
    }
    return { slug, url, status: issues.length ? 'warning' : 'pass', issues, sitemap };
  }
  // Sequential requests reduce load on the site's existing rate limiter. Never retry a denied page.
  const articles = [], utilityPages = [];
  for (const row of published) articles.push(await checkArticle(row));
  for (const slug of SEO_UTILITY_PAGES) utilityPages.push(await checkUtility(slug));
  return {
    checkedAt: new Date().toISOString(),
    articlesChecked: articles.length,
    articlesPassed: articles.filter(row => row.status === 'pass').length,
    articlesWithWarnings: articles.filter(row => row.status === 'warning').length,
    utilityPagesWithWarnings: utilityPages.filter(row => row.status === 'warning').length,
    sitemaps: Object.fromEntries(Object.entries(sitemaps).map(([name, map]) => [name, { root: map.root, urls: map.urls.size, issues: map.issues }])),
    articles,
    utilityPages
  };
}

const START = '<!-- SEO AUDIT START -->', END = '<!-- SEO AUDIT END -->';
export function appendAuditMarkdown(markdown, audit) {
  const lines = [START, '## SEO checks after publication', '',
    `- Checked: ${audit.checkedAt}`,
    `- Published articles: ${audit.articlesPassed}/${audit.articlesChecked} passed; ${audit.articlesWithWarnings} with warnings.`,
    `- Utility pages: ${audit.utilityPagesWithWarnings} with warnings.`,
    '- These are technical eligibility checks, not proof that Google has indexed a page.', ''];
  for (const row of [...audit.articles, ...audit.utilityPages]) {
    const label = row.url || `Post ${row.postId || '(unknown)'}`;
    lines.push(`- **${row.status === 'pass' ? 'PASS' : 'WARNING'}** ${label}${row.issues.length ? ' — ' + row.issues.join(' ') : ''}`);
  }
  lines.push('', END);
  const previousStart = markdown.indexOf(START);
  const previousEnd = markdown.indexOf(END, previousStart);
  if (previousStart >= 0 && previousEnd >= previousStart) markdown = markdown.slice(0, previousStart) + markdown.slice(previousEnd + END.length);
  return markdown.trimEnd() + '\n\n' + lines.join('\n') + '\n';
}

async function main() {
  const dir = path.resolve('reports/newsroom');
  const file = path.join(dir, 'latest.json');
  const report = JSON.parse(await fs.readFile(file, 'utf8'));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  if (report.dateET !== today && !process.argv.includes('--check-only')) {
    console.warn('SEO audit skipped: the newsroom report is not from today; leaving it unchanged.');
    return;
  }
  const audit = await auditReport(report, { siteUrl: process.env.WP_SITE_URL || 'https://publicsentiment.news' });
  const summary = appendAuditMarkdown('', audit).trim();
  console.log(summary);
  if (process.argv.includes('--check-only')) return;
  for (const row of [...audit.articles, ...audit.utilityPages].filter(row => row.status === 'warning')) {
    console.log('::warning title=SEO audit::' + (row.url || 'Article') + ' - ' + row.issues.join(' '));
  }
  const mdFile = path.join(dir, 'latest.md');
  await fs.writeFile(mdFile, appendAuditMarkdown(await fs.readFile(mdFile, 'utf8'), audit));
  await fs.writeFile(file, JSON.stringify({ ...report, seoAudit: audit }, null, 2) + '\n');
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, '\n' + summary + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error('SEO audit could not complete:', error.message); process.exitCode = 1; });
}
