/**
 * WordPress Publisher (wordpress-publisher) — Agent Handler
 * Role: CMS Packaging & Distribution
 * Site: https://publicsentiment.news
 *
 * Expects environment variables (or tools.config):
 *   WP_SITE_URL     (defaults to https://publicsentiment.news)
 *   WP_USERNAME     (e.g. publicsentimentnews@gmail.com)
 *   WP_APP_PASSWORD (WordPress Application Password)
 */

const CATEGORIES = ['Politics', 'Culture', 'Finance', 'Tech', 'Sports'];
const DEFAULT_CATEGORY = 'Finance';

const TOPIC_KEYWORDS = {
  Politics: ['election', 'senate', 'congress', 'white house', 'policy', 'tariff', 'regulation', 'lawmaker', 'bill', 'vote', 'government', 'fed chair', 'president', 'trump', 'biden', 'musk'],
  Culture: ['culture', 'media', 'film', 'music', 'art', 'entertainment', 'streaming', 'festival', 'book', 'social trend', 'movie', 'box office', 'rotten tomatoes', 'avengers', 'album'],
  Finance: ['earnings', 'stock', 'market', 'fed', 'inflation', 'gdp', 'sec', '8-k', '10-q', 'ipo', 'dividend', 'bond', 'yield', 'bank', 'crypto', 'bitcoin', 'recession'],
  Tech: ['ai', 'software', 'chip', 'semiconductor', 'cloud', 'app', 'cyber', 'startup', 'robot', 'tech', 'apple', 'google', 'microsoft', 'nvidia', 'anthropic', 'openai'],
  Sports: ['nfl', 'nba', 'mlb', 'nhl', 'soccer', 'olympics', 'championship', 'playoff', 'coach', 'athlete', 'tournament', 'game', 'super bowl', 'mvp']
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeCategoryInput(cat) {
  if (!cat) return '';
  if (typeof cat === 'object' && cat.label) return String(cat.label).trim();
  return String(cat).trim();
}

export function matchCategory(article = {}) {
  const direct = normalizeCategoryInput(article.category);
  const exactMatch = CATEGORIES.find((c) => c.toLowerCase() === direct.toLowerCase());
  if (exactMatch) return exactMatch;

  const text = `${article.topic || ''} ${article.headline || ''} ${article.body || ''}`.toLowerCase();
  let bestCategory = DEFAULT_CATEGORY;
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(TOPIC_KEYWORDS)) {
    const score = keywords.reduce((sum, kw) => sum + (text.includes(kw) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
    }
  }
  return bestCategory;
}

function buildChartBlock(article = {}) {
  const embedUrl = article.chartEmbedUrl;
  if (!embedUrl) return '';
  const safeUrl = escapeHtml(embedUrl);
  const safeTitle = escapeHtml(article.chartTitle || article.headline || 'Live Market Chart');
  return [
    '<!-- wp:html -->',
    `<div class="pshq-chart-embed" style="margin:24px 0;">`,
    `  <iframe src="${safeUrl}" title="${safeTitle}" style="width:100%;height:560px;border:0;border-radius:14px;overflow:hidden;" loading="lazy"></iframe>`,
    '</div>',
    '<!-- /wp:html -->'
  ].join('\n');
}

export function toGutenbergBlocks(article = {}) {
  const chunks = String(article.body || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chartBlock = buildChartBlock(article);
  let chartInserted = false;
  const blocks = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    // Explicit [CHART] placeholder
    if (/^\[?CHART\]?$/i.test(chunk)) {
      if (chartBlock && !chartInserted) {
        blocks.push(chartBlock);
        chartInserted = true;
      }
      continue;
    }

    // Markdown headings (## or ###)
    const headingMatch = chunk.match(/^(#{2,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = escapeHtml(headingMatch[2].trim());
      blocks.push(`<!-- wp:heading {"level":${level}} -->\n<h${level}>${text}</h${level}>\n<!-- /wp:heading -->`);
      continue;
    }

    // Bullet list block
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every((l) => /^[-*•]\s+/.test(l))) {
      const items = lines
        .map((l) => `<li>${escapeHtml(l.replace(/^[-*•]\s+/, ''))}</li>`)
        .join('\n');
      blocks.push(`<!-- wp:list -->\n<ul>\n${items}\n</ul>\n<!-- /wp:list -->`);
      continue;
    }

    // Standard paragraph (preserve bold **text** cleanly)
    const formatted = escapeHtml(chunk).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    blocks.push(`<!-- wp:paragraph -->\n<p>${formatted}</p>\n<!-- /wp:paragraph -->`);

    // Automatically place live chart right after the opening paragraph if no explicit placeholder was used
    if (i === 0 && chartBlock && !chartInserted) {
      blocks.push(chartBlock);
      chartInserted = true;
    }
  }

  if (chartBlock && !chartInserted) {
    blocks.push(chartBlock);
  }

  return blocks.join('\n\n');
}

export function buildSlug(headline = '') {
  return String(headline)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 70);
}

async function safeJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { rawBody: text.slice(0, 400) };
  }
}

export async function runAgent(input = {}, tools = {}, agent = {}) {
  const verdict = String(input.verdict || '').toUpperCase();
  const isApproved = verdict === 'APPROVED';
  const wpStatus = isApproved ? 'publish' : 'pending';

  const category = matchCategory(input);
  const title = input.headline || 'Untitled Story';
  const slug = input.slug || buildSlug(title);
  const metaTitle = (input.metaTitle || title).slice(0, 60);
  const metaDescription = (input.metaDescription || input.dek || '').slice(0, 155);
  const content = toGutenbergBlocks(input);

  const payload = {
    title,
    slug,
    excerpt: metaDescription,
    content,
    status: wpStatus,
    categoryName: category,
    meta: {
      seoTitle: metaTitle,
      seoDescription: metaDescription,
      tickers: input.tickers || []
    }
  };

  if (input.dryRun) {
    return { ok: true, dryRun: true, verdict: verdict || 'NEEDS REVIEW', payload };
  }

  const siteUrl = (tools.wpSiteUrl || process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/$/, '');
  const username = tools.wpUsername || process.env.WP_USERNAME;
  const appPassword = tools.wpAppPassword || process.env.WP_APP_PASSWORD;

  if (!username || !appPassword) {
    return {
      ok: false,
      error: 'Missing WP_USERNAME or WP_APP_PASSWORD environment variables.',
      payload
    };
  }

  const authHeader = 'Basic ' + Buffer.from(`${username}:${appPassword}`).toString('base64');

  // 1. Resolve (or create) WordPress category ID by name
  let categoryId = null;
  try {
    const catRes = await fetch(`${siteUrl}/wp-json/wp/v2/categories?search=${encodeURIComponent(category)}&per_page=20`, {
      headers: { Authorization: authHeader }
    });
    const categories = catRes.ok ? await safeJson(catRes) : [];
    const matchedCat = Array.isArray(categories)
      ? categories.find((c) => c.name && c.name.toLowerCase() === category.toLowerCase())
      : null;

    if (matchedCat) {
      categoryId = matchedCat.id;
    } else {
      const createCatRes = await fetch(`${siteUrl}/wp-json/wp/v2/categories`, {
        method: 'POST',
        headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: category })
      });
      if (createCatRes.ok) {
        const created = await safeJson(createCatRes);
        if (created?.id) categoryId = created.id;
      }
    }
  } catch {
    // Non-fatal: WordPress will use default category
  }

  // 2. Check if a post with this exact slug already exists (prevents duplicate posts on re-runs)
  let existingPostId = null;
  try {
    const dupRes = await fetch(`${siteUrl}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&status=publish,draft,pending`, {
      headers: { Authorization: authHeader }
    });
    if (dupRes.ok) {
      const existing = await safeJson(dupRes);
      if (Array.isArray(existing) && existing.length > 0 && existing[0]?.id) {
        existingPostId = existing[0].id;
      }
    }
  } catch {
    // Proceed with create
  }

  const endpoint = existingPostId
    ? `${siteUrl}/wp-json/wp/v2/posts/${existingPostId}`
    : `${siteUrl}/wp-json/wp/v2/posts`;

  const postRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: payload.title,
      slug: payload.slug,
      excerpt: payload.excerpt,
      content: payload.content,
      status: payload.status,
      ...(categoryId ? { categories: [categoryId] } : {})
    })
  });

  const postData = await safeJson(postRes);
  if (!postRes.ok) {
    return { ok: false, status: postRes.status, error: postData, payload };
  }

  return {
    ok: true,
    updatedExisting: Boolean(existingPostId),
    postId: postData.id,
    link: postData.link,
    postUrl: postData.link,
    status: postData.status,
    category,
    verdict: verdict || 'NEEDS REVIEW'
  };
}
