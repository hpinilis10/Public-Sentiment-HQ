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
  Politics: ['election', 'senate', 'congress', 'white house', 'policy', 'tariff', 'regulation', 'lawmaker', 'bill', 'vote', 'government', 'fed chair'],
  Culture: ['culture', 'media', 'film', 'music', 'art', 'entertainment', 'streaming', 'festival', 'book', 'social trend'],
  Finance: ['earnings', 'stock', 'market', 'fed', 'inflation', 'gdp', 'sec', '8-k', '10-q', 'ipo', 'dividend', 'bond', 'yield', 'bank', 'crypto'],
  Tech: ['ai', 'software', 'chip', 'semiconductor', 'cloud', 'app', 'cyber', 'startup', 'robot', 'tech', 'apple', 'google', 'microsoft', 'nvidia'],
  Sports: ['nfl', 'nba', 'mlb', 'nhl', 'soccer', 'olympics', 'championship', 'playoff', 'coach', 'athlete', 'tournament', 'game']
};

export function matchCategory(article = {}) {
  if (article.category && CATEGORIES.includes(article.category)) {
    return article.category;
  }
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

export function toGutenbergBlocks(article = {}) {
  const paragraphs = String(article.body || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs
    .map((p) => `<!-- wp:paragraph -->\n<p>${p}</p>\n<!-- /wp:paragraph -->`)
    .join('\n\n');
}

export function buildSlug(headline = '') {
  return String(headline)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 70);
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

  // Resolve WordPress category ID by name
  const catRes = await fetch(`${siteUrl}/wp-json/wp/v2/categories?search=${encodeURIComponent(category)}`, {
    headers: { Authorization: authHeader }
  });
  const categories = catRes.ok ? await catRes.json() : [];
  const matchedCat = Array.isArray(categories)
    ? categories.find((c) => c.name.toLowerCase() === category.toLowerCase())
    : null;

  const postRes = await fetch(`${siteUrl}/wp-json/wp/v2/posts`, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: payload.title,
      slug: payload.slug,
      content: payload.content,
      status: payload.status,
      categories: matchedCat ? [matchedCat.id] : []
    })
  });

  const postData = await postRes.json();
  if (!postRes.ok) {
    return { ok: false, status: postRes.status, error: postData, payload };
  }

  return {
    ok: true,
    postId: postData.id,
    link: postData.link,
    status: postData.status,
    category,
    verdict: verdict || 'NEEDS REVIEW'
  };
}
