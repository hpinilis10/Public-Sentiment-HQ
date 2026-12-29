import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { runAgent } from '../agents/wordpress-publisher/handler.js';
import { saveYoastMeta, yoastMetaGroups, SEO_UTILITY_PAGES } from '../agents/wordpress-publisher/seo.mjs';
import { marketArticlePath, tickerArticlePath, buildHomepage, buildMarketsDashboard,
  buildCategoryArchivePage, buildArticlePage, buildSubscribePage, buildSearchPage,
  upsertWordPressPage, utilityPages } from '../scripts/deploy-flow-preview.mjs';
import { inspectHead, robotsAllows, sitemapEntries, collectSitemap, auditReport, appendAuditMarkdown } from '../scripts/check-published-seo.mjs';
import { MODEL_CANDIDATES, THINKING_LEVEL, buildGeminiPayload, callGeminiSingle } from '../scripts/run-morning-newsroom.mjs';

const domain = 'https://publicsentiment.news';
const permalink = domain + '/2026/12/28/example-market/';
const post = { id: 123, slug: 'example-market', link: permalink, title: 'Example market',
  date: '2026-12-28T00:00:00', category: 'Finance', excerpt: 'An example story',
  content: '<p>A verified and original article.</p>', author: 'Public Sentiment Desk', readTime: '2 min read' };
const story = { eventTitle: 'Example market', platform: 'Kalshi', category: 'Finance', postId: 123,
  postSlug: 'example-market', postUrl: permalink, postTitle: post.title, yesProb: 0.5, delta24hPts: 2 };
const seed = { dateLabel: 'Monday, December 28, 2026', dateET: '2026-12-28',
  activeTrackedCount: 1, totalScanned: 1, posts: [post], markets: [story], allMarkets: [story],
  historicalMarkets: [], dashboardRows: [story] };

test('Yoast uses official REST meta keys, string robot values, and NewsArticle schema', () => {
  const groups = yoastMetaGroups({ title: 'Example title', description: 'Example description',
    noindex: false, canonical: permalink, newsArticle: true });
  assert.deepEqual(groups[0].meta, { _yoast_wpseo_title: 'Example title', _yoast_wpseo_metadesc: 'Example description' });
  assert.equal(groups[1].meta['_yoast_wpseo_meta-robots-noindex'], '2');
  assert.equal(groups[1].meta._yoast_wpseo_schema_article_type, 'NewsArticle');
  assert.equal(groups[1].meta._yoast_wpseo_canonical, permalink);
  assert.equal(yoastMetaGroups({ noindex: true })[0].meta['_yoast_wpseo_meta-robots-noindex'], '1');
  assert.equal(yoastMetaGroups({ newsArticle: true })[0].meta['_yoast_wpseo_meta-robots-noindex'], undefined);
});

test('metadata writes are separate, confirmed and nonfatal when a field or permission fails', async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    const { meta } = JSON.parse(opts.body); calls.push({ url, meta });
    if (meta._yoast_wpseo_schema_article_type) return new Response('', { status: 403 });
    return Response.json({ meta });
  };
  const result = await saveYoastMeta({ siteUrl: domain, kind: 'posts', id: 123, authHeader: 'test',
    title: 'Title', description: 'Description', newsArticle: true, fetchImpl });
  assert.equal(result.ok, false);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /\/posts\/123\?context=edit$/);
  assert.match(result.issues.join(' '), /HTTP 403/);
  const ignored = await saveYoastMeta({ siteUrl: domain, kind: 'posts', id: 123, authHeader: 'test',
    title: 'Title', fetchImpl: async () => Response.json({ meta: {} }) });
  assert.equal(ignored.ok, false);
});

test('publisher keeps fact-check gate, SEO metadata, and dry runs local', async () => {
  const approved = await runAgent({ dryRun: true, verdict: 'APPROVED', headline: 'Title',
    dek: 'Description', body: 'Body', featuredMediaId: 42 });
  const draft = await runAgent({ dryRun: true, verdict: 'NEEDS REVIEW', saveAsDraft: true, headline: 'Title', body: 'Body' });
  assert.equal(approved.payload.status, 'publish');
  assert.equal(approved.payload.excerpt, 'Description');
  assert.equal(approved.payload.featured_media, 42);
  assert.equal(approved.payload.meta.yoast[1].meta['_yoast_wpseo_meta-robots-noindex'], '2');
  assert.equal(draft.payload.status, 'draft');
  assert.equal(draft.payload.meta.yoast[1].meta['_yoast_wpseo_meta-robots-noindex'], undefined);
});

test('publisher updates an existing published article without changing its permanent slug', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (url, opts = {}) => {
      if (url.includes('/categories?')) return Response.json([{ id: 1, name: 'Finance' }]);
      if (url.includes('/posts?slug=')) return Response.json([{ id: 123, slug: 'example-market', status: 'publish' }]);
      if (opts.method === 'POST') {
        const body = JSON.parse(opts.body); calls.push({ url, body });
        if (body.meta) return Response.json({ meta: body.meta });
        return Response.json({ id: 123, status: 'publish', link: permalink });
      }
      throw new Error('Unexpected mock fetch');
    };
    const result = await runAgent({ verdict: 'APPROVED', headline: 'New headline', body: 'Body' },
      { wpSiteUrl: domain, wpUsername: 'test', wpAppPassword: 'test' });
    assert.equal(result.ok, true);
    assert.equal(result.seoMetadata.ok, true);
    assert.equal(calls[0].body.slug, 'example-market');
    assert.equal(calls[0].body.status, 'publish');
    assert.equal(calls[2].body.meta._yoast_wpseo_canonical, permalink);
    assert.equal(calls[2].body.meta._yoast_wpseo_schema_article_type, 'NewsArticle');
  } finally { globalThis.fetch = originalFetch; }
});

test('utility pages receive noindex through Yoast, while public homepage does not', async () => {
  const originalFetch = globalThis.fetch, calls = [];
  try {
    globalThis.fetch = async (url, opts) => {
      const body = JSON.parse(opts.body); calls.push(body);
      return Response.json(body.content ? { id: 106, slug: body.slug, link: domain + '/' + body.slug + '/' } : { meta: body.meta });
    };
    assert.deepEqual([...utilityPages], SEO_UTILITY_PAGES);
    const utility = await upsertWordPressPage({ pageId: 106, slug: 'flow-article', title: 'Reader', content: 'test', authHeader: 'test' });
    assert.equal(utility.seo.ok, true);
    assert.equal(calls[2].meta['_yoast_wpseo_meta-robots-noindex'], '1');
    calls.length = 0;
    const home = await upsertWordPressPage({ pageId: 5, slug: 'home', title: 'Home', content: 'test', authHeader: 'test' });
    assert.equal(home.seo.ok, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[1].meta['_yoast_wpseo_meta-robots-noindex'], undefined);
  } finally { globalThis.fetch = originalFetch; }
});

test('market links use actual WordPress permalinks, not a guessed slug or duplicate reader', () => {
  const expected = '/2026/12/28/example-market/';
  assert.equal(marketArticlePath(story, [post]), expected);
  assert.equal(marketArticlePath({ postSlug: post.slug }, [post]), expected);
  assert.equal(marketArticlePath({ postId: 123 }, [post]), expected);
  assert.equal(marketArticlePath({}, [post]), '/markets/');
  assert.equal(marketArticlePath({ postSlug: 'unknown' }, [post]), '/markets/');
  assert.equal(marketArticlePath({ postUrl: domain + '/flow-article/?post=example' }, [post]), '/markets/');
  assert.equal(tickerArticlePath('https://example.org/a'), '');
});

test('generated homepage, article reader, markets, archive, subscription and search keep canonical links and valid JS', () => {
  for (const build of [buildHomepage, buildArticlePage, buildMarketsDashboard,
    buildCategoryArchivePage, buildSubscribePage, buildSearchPage]) {
    const html = build(seed);
    assert.doesNotMatch(html, /href=["']\/flow-article\/\?post=/i, build.name);
    assert.match(html, /\/2026\/12\/28\/example-market\//, build.name);
    for (const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc\s*=/.test(script[1]) || /type=["']application\/ld\+json/.test(script[1])) continue;
      assert.doesNotThrow(() => new vm.Script(script[2]), build.name);
    }
  }
});

const articleHead = (canonical = permalink, robots = 'index, follow', description = 'A description', type = 'NewsArticle') =>
  `<html><head><title>Example title &amp; story</title><meta name='description' content='${description}'>
  <meta name="robots" content="${robots}"><link href="${canonical}" rel="canonical">
  <meta property="og:title" content="Example"><meta content="Summary" property="og:description">
  <script type="application/ld+json">${JSON.stringify({ '@graph': [
    { '@type': type, headline: 'Example', datePublished: '2026-12-28T00:00:00Z', dateModified: '2026-12-28T00:00:00Z',
      author: { '@id': 'person' }, image: { '@id': 'image' } },
    { '@type': 'Person', '@id': 'person', name: 'Editorial Desk' },
    { '@type': 'ImageObject', '@id': 'image', contentUrl: domain + '/image.jpg' }
  ] })}</script></head><body>Article</body></html>`;

test('head audit verifies canonical, robots, metadata and structured data (including references)', () => {
  const h = inspectHead(articleHead());
  assert.equal(h.title, 'Example title & story');
  assert.deepEqual(h.canonical, [permalink]);
  assert.equal(h.description, 'A description');
  assert.equal(h.articleType, 'NewsArticle');
  assert.equal(h.hasImage, true); assert.equal(h.hasAuthor, true);
  assert.equal(h.hasPublishedDate, true); assert.equal(h.hasModifiedDate, true);
  assert.equal(h.indexBlocked, false);
  assert.equal(inspectHead(articleHead(permalink, 'noindex, follow')).indexBlocked, true);
  assert.equal(inspectHead(articleHead(), 'googlebot: noindex').indexBlocked, true);
});

test('robots file applies Googlebot rules and honors longer Allow rules', () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nAllow: /2026/', permalink), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /2026/', permalink), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow:', permalink), true);
  assert.equal(robotsAllows('User-agent: Googlebot\nDisallow: /*market/$', permalink), false);
});

test('XML sitemap parser does not count image URLs as article URLs', async () => {
  const child = domain + '/post-sitemap.xml';
  const root = domain + '/sitemap_index.xml';
  const index = `<sitemapindex><sitemap><loc>${child}</loc></sitemap></sitemapindex>`;
  const xml = `<urlset><url><loc>${permalink}</loc><image:image><image:loc>${domain}/bad.jpg</image:loc></image:image></url></urlset>`;
  assert.deepEqual(sitemapEntries(xml).entries, [permalink]);
  const map = await collectSitemap(root, async url => new Response(url === root ? index : xml));
  assert.deepEqual([...map.urls], [permalink.slice(0, -1)]);
  assert.deepEqual(map.issues, []);
});

test('daily audit reports genuine public article failures and utility exclusions, ignores drafts, and is idempotent', async () => {
  const warningUrl = domain + '/another/';
  const report = { results: [
    { wpStatus: 'publish', postId: 123, postUrl: permalink },
    { wpStatus: 'publish', postId: 124, postUrl: warningUrl },
    { wpStatus: 'draft', postId: 125, postUrl: domain + '/draft/' }
  ] };
  const fetchImpl = async url => {
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow:');
    if (url.endsWith('/sitemap.xml') || url.endsWith('/sitemap_index.xml')) {
      return new Response(`<urlset><url><loc>${permalink}</loc></url></urlset>`);
    }
    if (url === permalink) return new Response(articleHead());
    if (url === warningUrl) return new Response(articleHead(permalink, 'noindex', '', 'Article'));
    if (SEO_UTILITY_PAGES.some(slug => url.endsWith('/' + slug + '/'))) return new Response(articleHead(url, 'noindex'));
    throw new Error('Unexpected URL');
  };
  const audit = await auditReport(report, { siteUrl: domain, fetchImpl });
  assert.equal(audit.articlesChecked, 2);
  assert.equal(audit.articlesPassed, 1);
  assert.equal(audit.utilityPagesWithWarnings, 0);
  assert.match(audit.articles[1].issues.join(' '), /blocks indexing/);
  assert.match(audit.articles[1].issues.join(' '), /meta description/);
  assert.match(audit.articles[1].issues.join(' '), /canonical/);
  assert.match(audit.articles[1].issues.join(' '), /sitemap: missing/);
  const md = appendAuditMarkdown('# Report', audit);
  assert.equal(appendAuditMarkdown(md, audit), md);
});

test('morning newsroom defaults to gemini-4-neon at medium thinking effort with header auth', async () => {
  assert.equal(MODEL_CANDIDATES[0], 'gemini-4-neon');
  assert.equal(THINKING_LEVEL, 'MEDIUM');

  const payload = buildGeminiPayload('sys', 'user');
  assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel, 'MEDIUM');
  assert.equal(payload.generationConfig.maxOutputTokens, 32768);
  assert.equal(payload.generationConfig.responseMimeType, 'application/json');
  assert.equal(payload.generationConfig.temperature, undefined);

  let capturedUrl = '';
  let capturedInit = null;
  const fetchImpl = async (url, init) => {
    capturedUrl = url;
    capturedInit = init;
    return Response.json({
      candidates: [{
        content: {
          parts: [
            { thought: true, text: 'internal reasoning' },
            { text: '{"headline":"Test headline"}' }
          ]
        }
      }]
    });
  };

  const result = await callGeminiSingle('gemini-4-neon', 'sys', 'user', { apiKey: 'test-key', fetchImpl });
  assert.equal(capturedUrl, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent');
  assert.equal(capturedUrl.includes('test-key'), false);
  assert.equal(capturedInit.headers['x-goog-api-key'], 'test-key');
  const sentBody = JSON.parse(capturedInit.body);
  assert.equal(sentBody.generationConfig.thinkingConfig.thinkingLevel, 'MEDIUM');
  assert.deepEqual(result, { headline: 'Test headline' });
});
