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

import { chartResizeScript, CHART_FALLBACK_HEIGHT } from '../graph-agent/resize-embed.js';
import { photoCreditHtml } from '../image-generator/commons-photos.js';
import { saveYoastMeta, yoastMetaGroups } from './seo.mjs';

const CATEGORIES = ['Politics', 'Culture', 'Finance', 'Tech', 'Sports'];
const DEFAULT_CATEGORY = 'Finance';

const CATEGORY_FEATURED_MEDIA = {
  Finance: 40,
  Tech: 38,
  Culture: 35,
  Sports: 46,
  Politics: 62
};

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
    `  <iframe src="${safeUrl}" title="${safeTitle}" style="display:block;width:100%;height:${CHART_FALLBACK_HEIGHT}px;border:0;border-radius:14px;overflow:hidden;" loading="lazy"></iframe>`,
    '</div>',
    chartResizeScript(),
    '<!-- /wp:html -->'
  ].join('\n');
}

function formatInlineMarkdown(text = '') {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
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
    if (/^(?:\*\*)?\[CHART\](?:\*\*)?$/i.test(chunk)) {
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
    if (lines.length >= 1 && lines.every((l) => /^[-*•]\s+/.test(l))) {
      const items = lines
        .map((l) => `<li>${formatInlineMarkdown(l.replace(/^[-*•]\s+/, ''))}</li>`)
        .join('\n');
      blocks.push(`<!-- wp:list -->\n<ul>\n${items}\n</ul>\n<!-- /wp:list -->`);
      continue;
    }

    // Standard paragraph (preserve bold **text** and links cleanly)
    const formatted = formatInlineMarkdown(chunk);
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

  const photoCredit = photoCreditHtml(article.featuredPhotoCredit);
  if (photoCredit) {
    blocks.push(`<!-- wp:paragraph -->\n<p><em>${photoCredit}</em></p>\n<!-- /wp:paragraph -->`);
  } else if (article.generatedFeaturedImage) {
    blocks.push('<!-- wp:paragraph -->\n<p><em>Featured image: AI-generated editorial illustration by Public Sentiment.</em></p>\n<!-- /wp:paragraph -->');
  }
  const site = 'https://publicsentiment.news';
  let marketLink = '';
  try {
    const marketUrl = new URL(article.marketSourceUrl);
    if (marketUrl.protocol === 'https:' && ['polymarket.com', 'kalshi.com', 'www.kalshi.com', 'www.polymarket.com'].includes(marketUrl.hostname)) {
      marketLink = `<a href="${escapeHtml(marketUrl.href)}">View the market on ${escapeHtml(article.marketPlatform || marketUrl.hostname)}</a> · `;
    }
  } catch {
    // The guide links are still useful if the story has no exchange URL.
  }
  blocks.push(`<!-- wp:paragraph -->\n<p>${marketLink}<a href="${site}/why-it-works/">How prediction market odds work</a> · <a href="${site}/kalshi-vs-polymarket/">How to compare Kalshi and Polymarket</a></p>\n<!-- /wp:paragraph -->`);

  blocks.push('<!-- wp:paragraph -->\n<p><strong>The Morning Sentiment</strong> — Get balanced reporting, market-implied probabilities, and what to watch next. <a href="https://publicsentiment.news/subscribe/">Subscribe free.</a></p>\n<!-- /wp:paragraph -->');
  return blocks.join('\n\n');
}

export function buildSlug(headline = '') {
  return String(headline)
    .toLowerCase()
    .replace(/[/—–]+/g, ' ')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function seoText(value, limit) {
  const clean = String(value || '')
    .replace(/\[CHART\]/gi, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>|[*#_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= limit) return clean;
  const shortened = clean.slice(0, limit + 1);
  const boundary = shortened.lastIndexOf(' ');
  return shortened.slice(0, boundary >= limit * 0.65 ? boundary : limit).trimEnd();
}

export async function runAgent(input = {}, tools = {}, agent = {}) {
  const verdict = typeof input.verdict === 'string' ? input.verdict.trim().toUpperCase() : '';
  const isApproved = verdict === 'APPROVED';
  const reviewStatus = input.saveAsDraft === true ? 'draft' : 'pending';
  const wpStatus = isApproved ? 'publish' : reviewStatus;

  const category = matchCategory(input);
  const title = input.headline || 'Untitled Story';
  const slug = input.slug || buildSlug(title);
  const metaTitle = seoText(input.metaTitle || title, 60);
  const metaDescription = seoText(input.metaDescription || input.dek || input.body, 155);
  const content = toGutenbergBlocks({ ...input, slug });
  const featuredMediaId = input.featuredMediaId || null;

  const payload = {
    title,
    slug,
    excerpt: metaDescription,
    content,
    status: wpStatus,
    featured_media: featuredMediaId,
    categoryName: category,
    meta: {
      seoTitle: metaTitle,
      seoDescription: metaDescription,
      yoast: yoastMetaGroups({ title: metaTitle, description: metaDescription, newsArticle: true, ...(isApproved ? { noindex: false } : {}) }),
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
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(20000)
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
        body: JSON.stringify({ name: category }),
        signal: AbortSignal.timeout(20000)
      });
      if (createCatRes.ok) {
        const created = await safeJson(createCatRes);
        if (created?.id) categoryId = created.id;
      }
    }
  } catch {
    // Non-fatal: WordPress will use default category
  }

  // 2. Check if a post with this exact slug OR today's same chart story already exists (prevents duplicates on re-runs)
  const matchStatuses = isApproved ? 'publish,draft,pending' : 'draft,pending';
  const canUpdate = (post) => post?.id && (isApproved || post.status === 'draft' || post.status === 'pending');
  let existingPost = null;
  try {
    const dupRes = await fetch(`${siteUrl}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&status=${matchStatuses}`, {
      headers: { Authorization: authHeader },
      signal: AbortSignal.timeout(20000)
    });
    if (dupRes.ok) {
      const existing = await safeJson(dupRes);
      if (Array.isArray(existing)) {
        existingPost = existing.find((post) => canUpdate(post) && post.status === 'publish') || existing.find(canUpdate);
      }
    }

    if (input.chartTitle && (!existingPost || (isApproved && existingPost.status !== 'publish'))) {
      const sinceIso = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString().replace(/\.\d+Z$/, '');
      const recentRes = await fetch(
        `${siteUrl}/wp-json/wp/v2/posts?after=${encodeURIComponent(sinceIso)}&per_page=20&status=${matchStatuses}`,
        {
          headers: { Authorization: authHeader },
          signal: AbortSignal.timeout(20000)
        }
      );
      if (recentRes.ok) {
        const recentPosts = await safeJson(recentRes);
        const expectedTitleAttr = `title="${escapeHtml(input.chartTitle)}"`;
        if (Array.isArray(recentPosts)) {
          const matchingPosts = recentPosts.filter((p) => {
            const html = String(p?.content?.rendered || '');
            return canUpdate(p) && html.includes(expectedTitleAttr);
          });
          existingPost = matchingPosts.find((post) => post.status === 'publish') || existingPost || matchingPosts[0];
        }
      }
    }
  } catch {
    // Proceed with create
  }

  const existingPostId = existingPost?.id;
  const endpoint = existingPostId
    ? `${siteUrl}/wp-json/wp/v2/posts/${existingPostId}`
    : `${siteUrl}/wp-json/wp/v2/posts`;

  const requestBody = JSON.stringify({
    title: payload.title,
    // Keep the permalink of an existing article stable even if its headline changes.
    slug: existingPost?.status === 'publish' && existingPost.slug ? existingPost.slug : payload.slug,
    excerpt: payload.excerpt,
    content: payload.content,
    status: payload.status,
    ...(payload.featured_media ? { featured_media: payload.featured_media } : {}),
    ...(categoryId ? { categories: [categoryId] } : {})
  });

  // 3. Publish (with 1 automatic retry on transient 5xx or timeout errors)
  let postRes;
  let postData;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      postRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json'
        },
        body: requestBody,
        signal: AbortSignal.timeout(30000)
      });
      postData = await safeJson(postRes);
      if (postRes.ok || postRes.status < 500 || attempt === 2) {
        break;
      }
      await sleep(3000);
    } catch (err) {
      if (attempt === 2) {
        return { ok: false, status: 'network_error', error: err.message || String(err), payload };
      }
      await sleep(3000);
    }
  }

  if (!postRes?.ok) {
    return { ok: false, status: postRes?.status || 'error', error: postData, payload };
  }

  // Only apply index settings to articles actually published by the fact-check gate.
  // WordPress drafts/pending posts remain non-public. Use its returned permalink,
  // not the requested slug (WordPress can alter slugs or permalink settings).
  const published = postData.status === 'publish' && isApproved;
  let canonical;
  if (published && postData.link) {
    try {
      const url = new URL(postData.link);
      if (url.protocol === 'https:' && url.origin === new URL(siteUrl).origin) canonical = url.href;
    } catch { /* The post-publish audit will report missing/invalid permalinks. */ }
  }
  const seoMetadata = await saveYoastMeta({
    siteUrl, kind: 'posts', id: postData.id, authHeader,
    title: payload.meta.seoTitle, description: payload.meta.seoDescription,
    newsArticle: true, ...(published ? { noindex: false, canonical } : {})
  });
  if (!seoMetadata.ok) console.warn('Yoast metadata verification:', seoMetadata.issues.join(' '));

  return {
    ok: true,
    seoMetadata,
    updatedExisting: Boolean(existingPostId),
    postId: postData.id,
    link: postData.link,
    postUrl: postData.link,
    status: postData.status,
    category,
    verdict: verdict || 'NEEDS REVIEW'
  };
}
