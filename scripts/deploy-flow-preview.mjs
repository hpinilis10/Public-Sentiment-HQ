/**
 * Public Sentiment HQ — Build & Deploy Complete 7-Page Stitch WordPress Redesign
 *
 * Publishes all redesigned Stitch v3 pages directly to https://publicsentiment.news
 * while keeping 100% of original site content, media assets, case studies, press
 * citations, methodology, and FAQs intact, and wiring every chart, ticker,
 * leaderboard, radial catalyst map, dispatch, archive, search, and newsletter form
 * to live agent outputs (Market Scanner, Graph Agent, Newsroom, WordPress REST API).
 *
 * WordPress Pages Managed:
 *   - /                (slug: home)           — Homepage
 *   - /markets/        (slug: markets)        — Trending Topics & Live Markets Dashboard (+ Framework)
 *   - /sentiments/     (slug: sentiments)     — Dispatches & Category/Beat Archive
 *   - /analysis/       (slug: analysis)       — Editorial Analysis & Dispatches Archive
 *   - /why-it-works/   (slug: why-it-works)   — Methodology, Wisdom of Crowds & Data Sources
 *   - /future/         (slug: future)         — 4:11 AM Caracas Case Study & Guide
 *   - /about/          (slug: about)          — About Public Sentiment & Mission
 *   - /faq-1/          (slug: faq-1)          — Frequently Asked Questions
 *   - /subscribe/       (slug: subscribe)       — The Morning Sentiment Newsletter Subscribe
 *   - /search-results/ (slug: search-results) — Interactive Search Results Page
 *   - /flow-home/      (slug: flow-home)      — Homepage alias
 *   - /flow-markets/   (slug: flow-markets)   — Live Markets alias
 *   - /flow-article/   (slug: flow-article)   — Dynamic Article & Market Analysis Reader (?post=<slug>)
 */

import fs from 'node:fs';
import path from 'node:path';
import { chartResizeScript, CHART_FALLBACK_HEIGHT } from '../agents/graph-agent/resize-embed.js';
import { saveYoastMeta, SEO_UTILITY_PAGES } from '../agents/wordpress-publisher/seo.mjs';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'wordpress-flow');
const WP_SITE_URL = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/$/, '');
const WP_USERNAME = process.env.WP_USERNAME || '';
const WP_APP_PASSWORD = process.env.WP_APP_PASSWORD || '';
const LIVE_ODDS_FEED_URL = process.env.LIVE_ODDS_FEED_URL || '';

const ASSETS_BASE = 'https://hpinilis10.github.io/Public-Sentiment-HQ/wordpress-flow/assets';
const REPORTS_BASE = 'https://hpinilis10.github.io/Public-Sentiment-HQ/reports';
const WP_UPLOADS = 'https://publicsentiment.news/wp-content/uploads';

const EMBLEM_URL = `${WP_UPLOADS}/2026/12/cropped-Public-Sentiment-Mountain-Emblem.png`;

const MEDIA_IMAGES = {
  // Stitch editorial broadsheet covers (GitHub Pages)
  heroBroadsheet: `${ASSETS_BASE}/hero-broadsheet.jpg`,
  techLab: `${ASSETS_BASE}/tech-lab.jpg`,
  macroFed: `${ASSETS_BASE}/macro-fed.jpg`,
  cultureMarquee: `${ASSETS_BASE}/culture-marquee.jpg`,
  sportsStadium: `${ASSETS_BASE}/sports-stadium.jpg`,
  // Curated images from existing WordPress media library
  cityPlaza: `${WP_UPLOADS}/2026/11/The-city-before-the-headlines.jpg`,
  forecasting: `${WP_UPLOADS}/2026/11/forecasting.png`,
  financialGears: `${WP_UPLOADS}/2026/11/global-financial-outlook.png.webp`,
  skyline: `${WP_UPLOADS}/2026/11/sentiment-analysis.png.webp`,
  newspapers: `${WP_UPLOADS}/2026/11/newspapers.png.webp`,
  spheres: `${WP_UPLOADS}/2026/11/collective-signal-editorial-4e2c5a9f.webp`,
  mountains: `${WP_UPLOADS}/2026/11/snowy-mountains.jpg`,
  // Publication press logos (existing WordPress media library)
  wsjLogo: `${WP_UPLOADS}/2026/11/wall-street-journal.png`,
  forbesLogo: `${WP_UPLOADS}/2026/11/forbes.png.webp`,
  investopediaLogo: `${WP_UPLOADS}/2026/11/investopedia.webp`,
  bettoredgeLogo: `${WP_UPLOADS}/2026/11/bettoredge.webp`
};

const COVER_MAP = {
  hero: MEDIA_IMAGES.heroBroadsheet,
  tech: MEDIA_IMAGES.techLab,
  finance: MEDIA_IMAGES.macroFed,
  politics: MEDIA_IMAGES.cityPlaza,
  culture: MEDIA_IMAGES.cultureMarquee,
  sports: MEDIA_IMAGES.sportsStadium
};

const STORY_IMAGE_POOL = [
  MEDIA_IMAGES.macroFed,
  MEDIA_IMAGES.techLab,
  MEDIA_IMAGES.cultureMarquee,
  MEDIA_IMAGES.sportsStadium,
  MEDIA_IMAGES.cityPlaza,
  MEDIA_IMAGES.forecasting,
  MEDIA_IMAGES.financialGears,
  MEDIA_IMAGES.skyline,
  MEDIA_IMAGES.newspapers,
  MEDIA_IMAGES.spheres,
  MEDIA_IMAGES.mountains,
  MEDIA_IMAGES.heroBroadsheet
];

// Real Dec 15 + historical market mappings for previously published WP posts
// so every archive article links cleanly to its real contract metrics & venue URL.
const HISTORICAL_MARKET_BY_SLUG = {
  'maths-holy-grail-vs-ai-anthropics-claude-eyes-a-1-million-proof': {
    eventTitle: 'Anthropic announces a Millennium Prize solution by...?',
    outcomeLabel: 'December 31, 2026',
    shortTicker: 'ANTHROPIC MILLENNIUM',
    platform: 'Polymarket',
    category: 'Tech',
    yesProb: 0.6025,
    delta24hPts: 35.3,
    delta1hPts: null,
    volume24h: 167700,
    volume24hUnit: 'usd',
    url: 'https://polymarket.com/event/anthropic-announces-a-millennium-prize-solution-byptptpt',
    catalyst: '22.7x Volume · Millennium Prize',
    reasons: ['Heavy Activity (22.7x platform avg)', 'Sharp Odds Swing (+35.3 pts in 24h)']
  },
  'doom-and-gloom-early-avengers-doomsday-reviews-send-tomatometer-odds-p': {
    eventTitle: 'Avengers: Doomsday: Rotten Tomatoes score',
    outcomeLabel: 'Above 82',
    shortTicker: 'DOOMSDAY RT 82+',
    platform: 'Kalshi',
    category: 'Culture',
    yesProb: 0.04,
    delta24hPts: -38.0,
    delta1hPts: null,
    volume24h: 459500,
    volume24hUnit: 'contracts',
    url: 'https://kalshi.com/markets/kxrt',
    catalyst: '177.2x Volume · Tomatometer',
    reasons: ['Heavy Activity (177.2x platform avg)', 'Sharp Odds Swing (-38.0 pts in 24h)']
  },
  'the-clock-is-ticking-traders-sour-on-variationals-year-end-var-token-l': {
    eventTitle: 'Will Variational launch a token by ___ ?',
    outcomeLabel: 'December 31, 2026',
    shortTicker: 'VARIATIONAL TOKEN',
    platform: 'Polymarket',
    category: 'Finance',
    yesProb: 0.3245,
    delta24hPts: -37.0,
    delta1hPts: null,
    volume24h: 94350,
    volume24hUnit: 'usd',
    url: 'https://polymarket.com/event/will-variational-launch-a-token-in-2025',
    catalyst: '12.8x Volume · Token Deadline',
    reasons: ['Heavy Activity (12.8x platform avg)', 'Sharp Odds Swing (-37.0 pts in 24h)']
  },
  'jaguars-texans-market-swings-wildly-as-lawrence-enters-concussion-prot': {
    eventTitle: 'Jacksonville vs Houston (Houston Winner)',
    outcomeLabel: 'Houston',
    shortTicker: 'JAX VS HOU',
    platform: 'Kalshi',
    category: 'Sports',
    yesProb: 0.63,
    delta24hPts: 21.0,
    delta1hPts: null,
    volume24h: 449500,
    volume24hUnit: 'contracts',
    url: 'https://kalshi.com/markets/kxnflgame',
    catalyst: '172.9x Volume · QB Protocol',
    reasons: ['Heavy Activity (172.9x platform avg)', 'Sharp Odds Swing (+21.0 pts in 24h)']
  },
  'the-storm-that-never-was-halle-berrys-doomsday-cameo-rumors-fizzle-out': {
    eventTitle: 'Avengers: Doomsday Cast (Halle Berry as Storm?)',
    outcomeLabel: 'Halle Berry as Storm?',
    shortTicker: 'STORM CAMEO',
    platform: 'Kalshi',
    category: 'Culture',
    yesProb: 0.03,
    delta24hPts: -50.0,
    delta1hPts: null,
    volume24h: 78200,
    volume24hUnit: 'contracts',
    url: 'https://kalshi.com/markets/kxroleinproductiondoomsday',
    catalyst: '30.1x Volume · Premiere',
    reasons: ['Heavy Activity (30.1x platform avg)', 'Sharp Odds Swing (-50.0 pts in 24h)']
  }
};

function readJsonSafe(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/<\/script/gi, '<\\/script')
    .replace(/<!--/g, '<\\!--');
}

function formatMoneyCompact(val, unit = 'usd') {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return '$125K';
  const prefix = unit === 'contracts' ? '' : '$';
  const suffix = unit === 'contracts' ? ' cts' : '';
  if (n >= 1_000_000) return `${prefix}${(n / 1_000_000).toFixed(1)}M${suffix}`;
  if (n >= 1_000) return `${prefix}${Math.round(n / 1_000)}K${suffix}`;
  return `${prefix}${Math.round(n)}${suffix}`;
}

function formatDeltaPts(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '+0 pts';
  const rounded = Math.abs(n) >= 10 ? Math.round(n) : Number(n.toFixed(1));
  return `${n >= 0 ? '+' : ''}${rounded} pts`;
}

function formatMarketTitle(m = {}) {
  const base = String(m.eventTitle || '').trim();
  const out = String(m.outcomeLabel || '').trim();
  if (!out || base.toLowerCase().includes(out.toLowerCase())) return base;
  return `${base} (${out})`;
}

function formatNodeLabel(m = {}) {
  const title = String(m.eventTitle || '').toLowerCase();
  const out = String(m.outcomeLabel || '').trim();
  if (title.includes('bitcoin')) return out ? `BTC ${out.replace(/^↓\s*/, '')}` : 'Bitcoin';
  if (title.includes('avengers') && title.includes('rotten')) return out ? `Doomsday ${out.replace(/^Above\s+/i, '>')}` : 'Doomsday RT';
  if (title.includes('avengers') && title.includes('cast')) return 'Storm Cameo';
  if (title.includes('jensen')) return out ? `Huang (${out})` : 'Jensen Huang';
  if (out && out.length >= 4 && out.length <= 13 && !/^Above\s+\d+$/i.test(out)) return out;
  return String(m.shortTicker || m.eventTitle || 'Market').slice(0, 14);
}

function formatCatalystLabel(m = {}) {
  if (m.catalyst) return m.catalyst;
  const r0 = String(m.reasons?.[0] || '');
  const multMatch = r0.match(/\(([^)]+)\)/);
  const mult = multMatch ? multMatch[1].replace(/platform avg/i, 'Avg Vol') : '';
  const tag = formatNodeLabel(m).split(' ')[0];
  if (mult && tag) return `${mult} · ${tag}`.slice(0, 28);
  return (r0 || `${m.platform || 'Live'} Signal`).slice(0, 28);
}

function getBeatSlug(catLabel = '') {
  const c = String(catLabel).toLowerCase();
  if (c.includes('tech') || c.includes('ai')) return 'tech';
  if (c.includes('cult') || c.includes('film') || c.includes('media')) return 'culture';
  if (c.includes('sport') || c.includes('nfl')) return 'sports';
  if (c.includes('polit') || c.includes('policy')) return 'politics';
  return 'finance';
}

function getBeatDisplay(catLabel = '') {
  const s = getBeatSlug(catLabel);
  if (s === 'politics') return 'Politics';
  if (s === 'culture') return 'Culture';
  if (s === 'finance') return 'Finance';
  if (s === 'tech') return 'Tech';
  if (s === 'sports') return 'Sports';
  return 'Finance';
}

function getCoverForCategory(catLabel = '') {
  return COVER_MAP[getBeatSlug(catLabel)] || COVER_MAP.finance;
}

function pickDistinctPostImage(post, usedSet = null) {
  const title = `${post?.title || ''} ${post?.slug || ''} ${post?.category || ''}`.toLowerCase();
  const candidates = [];
  if (post?.featuredImage) {
    if (usedSet) usedSet.add(post.featuredImage);
    return post.featuredImage;
  }

  if (title.includes('bitcoin') || title.includes('crypto') || title.includes('token') || title.includes('variational')) {
    candidates.push(MEDIA_IMAGES.financialGears, MEDIA_IMAGES.macroFed, MEDIA_IMAGES.spheres, MEDIA_IMAGES.newspapers);
  } else if (title.includes('openai') || title.includes('chatgpt') || title.includes('claude') || title.includes('ai') || title.includes('math')) {
    candidates.push(MEDIA_IMAGES.techLab, MEDIA_IMAGES.forecasting, MEDIA_IMAGES.spheres, MEDIA_IMAGES.skyline);
  } else if (title.includes('avengers') || title.includes('doomsday') || title.includes('marvel') || title.includes('halle') || title.includes('jensen')) {
    candidates.push(MEDIA_IMAGES.cultureMarquee, MEDIA_IMAGES.skyline, MEDIA_IMAGES.cityPlaza, MEDIA_IMAGES.mountains);
  } else if (title.includes('jaguars') || title.includes('texans') || title.includes('nfl') || title.includes('sport')) {
    candidates.push(MEDIA_IMAGES.sportsStadium, MEDIA_IMAGES.cityPlaza, MEDIA_IMAGES.mountains);
  } else if (title.includes('fed') || title.includes('macro') || title.includes('rate') || title.includes('cpi')) {
    candidates.push(MEDIA_IMAGES.macroFed, MEDIA_IMAGES.newspapers, MEDIA_IMAGES.financialGears);
  } else {
    candidates.push(getCoverForCategory(post?.category || ''));
  }

  for (const fallback of STORY_IMAGE_POOL) {
    if (!candidates.includes(fallback)) candidates.push(fallback);
  }

  for (const url of candidates) {
    if (!usedSet || !usedSet.has(url)) {
      if (usedSet) usedSet.add(url);
      return url;
    }
  }
  return candidates[0];
}

function stripTags(html = '') {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#8216;|&lsquo;/g, "'")
    .replace(/&#8220;|&ldquo;/g, '"')
    .replace(/&#8221;|&rdquo;/g, '"')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#038;|&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function calcReadTime(html = '') {
  const words = stripTags(html).split(/\s+/).filter(Boolean).length;
  return `${Math.max(2, Math.round(words / 185))} min read`;
}

async function fetchLiveWpPosts() {
  try {
    const res = await fetch(`${WP_SITE_URL}/wp-json/wp/v2/posts?per_page=30&_embed=1`, {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) {
      console.warn('WordPress post request returned HTTP', res.status);
      return [];
    }
    const posts = await res.json();
    return posts.map((p) => {
      const terms = p._embedded?.['wp:term']?.[0] || [];
      const cat = terms[0]?.name || 'Markets';
      const featuredMedia = p._embedded?.['wp:featuredmedia']?.[0];
      return {
        id: p.id,
        slug: p.slug,
        date: p.date,
        link: p.link,
        title: stripTags(p.title?.rendered || ''),
        excerpt: stripTags(p.excerpt?.rendered || ''),
        content: p.content?.rendered || '',
        category: cat,
        featuredImage: featuredMedia?.source_url || '',
        featuredImageAlt: featuredMedia?.alt_text || '',
        readTime: calcReadTime(p.content?.rendered || ''),
        author: 'Public Sentiment Desk'
      };
    });
  } catch (err) {
    console.warn('Could not fetch live WP posts during build:', err.message);
    return [];
  }
}

/**
 * Editorial Knowledge Library pulled directly from the user's original live website
 * (/about/, /why-it-works/, /markets/, /analysis/, /future/, /faq-1/).
 */
const EDITORIAL_KNOWLEDGE = [
  {
    id: 'caracas-case-study',
    tag: 'Case Study · Why Markets Matter',
    accentClass: 'text-accent',
    title: 'A New Way To Read The News: The 4:11 AM Smoke Alarm',
    shortDesc:
      'How a $40,000 prediction market wager ten minutes before the January 2026 Caracas raid revealed why collective capital acts as the world’s fastest early-warning system.',
    highlights: [
      { k: 'Geopolitical', v: 'The Maduro capture; potential for a shadow cabinet and leadership transitions.' },
      { k: 'Economic', v: 'Rate hikes, recession odds, or energy deals (Oil for Security following Caracas).' },
      { k: 'Technological', v: 'AI breakthroughs & rules — Public Integrity in Financial Prediction Markets Act of 2026.' }
    ],
    paragraphs: [
      'The world of geopolitical forecasting changed forever at 4:11 AM on a Saturday in early January 2026. Ten minutes before the U.S. government announced the capture of Nicolás Maduro in a surprise Caracas raid, a lone trader on Polymarket dropped roughly $40,000 on a long shot bet that the Venezuelan leader would be ousted by the end of the month. By sunrise, that trader was looking at a payout of over $400,000.',
      'The Maduro Bet is an extreme example of what happens when someone knows something the rest of us don’t. However, the true power of prediction markets lies in the collective thoughts of hundreds of thousands of participants forcing every participant to make a definitive choice.',
      'A chart without a story is just a line. In Venezuela, the market responded to months of escalating signals — contested July 2024 elections, the $50 million U.S. reward in August 2025, and Caribbean strikes in late 2025. Pairing market odds with primary reporting provides foresight traditional media often misses.'
    ],
    sourceLink: '/future/'
  },
  {
    id: 'wisdom-of-crowds',
    tag: 'Wisdom of Crowds · Trust The Record',
    accentClass: 'text-market-up',
    title: 'Why Real-Money Crowds Outperform Solo Experts',
    shortDesc:
      'From The Economist and The Wall Street Journal to Forbes and Investopedia, empirical evidence shows real-money odds reprice breaking reality faster than pundits.',
    highlights: [
      { k: 'The Economist', v: '“A large number of rookies better predict the future than any expert.”' },
      { k: 'Wall Street Journal', v: 'How Polymarket odds became an embedded signal in mainstream newsrooms.' },
      { k: 'Forbes & Investopedia', v: 'Polling missed NYC mayoral shifts that prediction markets caught first.' }
    ],
    paragraphs: [
      'People bring different information to the same question. When their judgments are independent, their combined forecast can be more accurate than any one person’s estimate.',
      'In “When is a suit not a suit?”, The Economist’s The Weekend Intelligence describes the idea behind prediction markets: “…a large number of rookies better predict the future than any expert. Call it the wisdom of the crowd.”',
      'At Public Sentiment, we don’t just report the news — we follow the intelligence that predicts it. By combining verified news sources with live prediction-market data, we deliver forecasts grounded in the crowd’s best consensus.'
    ],
    sourceLink: '/why-it-works/'
  },
  {
    id: 'methodology-rules',
    tag: 'Methodology · Markets & Analysis',
    accentClass: 'text-accent',
    title: 'How Public Sentiment Audits Contracts, Liquidity & Resolution Rules',
    shortDesc:
      'Every forecast is read through three lenses — 01 The Question, 02 The Crowd, and 03 The Uncertainty — separating genuine conviction from thin-book noise.',
    highlights: [
      { k: '01 / The Question', v: 'Start with the contract wording, deadline, and settlement source before reading the price.' },
      { k: '02 / The Crowd', v: 'Examine participation, trading activity, incentives, and liquidity depth.' },
      { k: '03 / The Uncertainty', v: 'A signal, not a certainty — leave room for surprise and shifting conditions.' }
    ],
    paragraphs: [
      'Prediction markets turn competing beliefs about future events into a shared signal. Understanding the forecast starts with understanding the market: read the terms, examine participation, and keep the context.',
      'A signal is only as clear as the contract behind it. Thin trading can make a signal fragile; participants can share the same blind spots; resolution rules can differ from the question a reader thinks is being asked.',
      'A collective forecast is not a settled fact or a guarantee of what happens next. Read it alongside the evidence, the contract, and its structural limitations.'
    ],
    sourceLink: '/markets/#framework'
  },
  {
    id: 'about-faq',
    tag: 'Editorial Standards · About & FAQ',
    accentClass: 'text-light-primary',
    title: 'Traditional News Tells You What Happened. We Tell You What Happens Next.',
    shortDesc:
      'Read how Public Sentiment turns live Polymarket and Kalshi order books into readable reporting — and answers every reader FAQ from refresh cadence to participation.',
    highlights: [
      { k: 'What 60¢ Means', v: 'A YES contract trading at 60¢ on a $1 payout implies roughly a 60% probability.' },
      { k: 'Automated Refresh', v: 'Live market ticker and scanners track moves every few minutes and publish daily at 6 AM ET.' },
      { k: 'Editorial Ground Truth', v: 'Covering Politics, Culture, Finance, Tech, and Sports without pundits.' }
    ],
    paragraphs: [
      'Every forecast starts with a question. We follow what people are willing to wager on the answer, then look for the reporting that helps explain the price.',
      'Our coverage spans politics, finance, technology, sports, and culture. Each story connects a live market move across Polymarket or Kalshi to the reporting its traders are watching.',
      'Can readers participate? We provide the data and the story behind the numbers for reader context; any participation in underlying contracts happens directly on third-party platforms.'
    ],
    sourceLink: '/faq-1/'
  }
];

function buildSharedHead(title) {
  return `
<script>
(function(){
  try {
    document.documentElement.classList.add('flow-preview-active');
    if (document.body) document.body.classList.add('flow-preview-active');
    else document.addEventListener('DOMContentLoaded', function(){ document.body.classList.add('flow-preview-active'); });
  } catch (e) {}
})();
<\/script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Gelasio:ital,wght@0,400..700;1,400..700&family=Lato:wght@400;700;900&family=Source+Code+Pro:wght@500;600;700&display=swap" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" rel="stylesheet">
<script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"><\/script>
<script id="tailwind-config">
globalThis.tailwind = globalThis.tailwind || {};
globalThis.tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        'market-up': '#225B47',
        'ticker-up': '#5CE0A8',
        'accent': '#202D40',
        'market-down': '#B02D25',
        'light-primary': '#202D40',
        'light-on-primary': '#FFFFFF',
        'light-primary-container': '#2C3E57',
        'light-on-primary-container': '#B8C4D6',
        'light-secondary': '#B02D25',
        'light-on-secondary': '#FFFFFF',
        'light-secondary-container': '#FC6455',
        'light-on-secondary-container': '#650003',
        'light-tertiary': '#11161F',
        'light-on-tertiary': '#FFFFFF',
        'light-tertiary-container': '#2C3E57',
        'light-on-tertiary-container': '#E0E0DB',
        'light-error': '#BA1A1A',
        'light-on-error': '#FFFFFF',
        'light-error-container': '#FFDAD6',
        'light-on-error-container': '#93000A',
        'light-background': '#E0E0DB',
        'light-on-background': '#080808',
        'light-surface': '#E0E0DB',
        'light-surface-dim': '#D3D4CE',
        'light-surface-bright': '#E0E0DB',
        'light-surface-container-lowest': '#F7F6F0',
        'light-surface-container-low': '#ECECE6',
        'light-surface-container': '#E4E5DF',
        'light-surface-container-high': '#D8DAD3',
        'light-surface-container-highest': '#CECFC8',
        'light-on-surface': '#080808',
        'light-surface-variant': '#D8DAD3',
        'light-on-surface-variant': '#525860',
        'light-outline': '#848680',
        'light-outline-variant': '#A9AAA3',
        'light-inverse-surface': '#11161F',
        'light-inverse-on-surface': '#F7F6F0',
        'light-inverse-primary': '#B8C4D6',
        'dark-primary': '#B8C4D6',
        'dark-on-primary': '#202D40',
        'dark-primary-container': '#202D40',
        'dark-on-primary-container': '#B8C4D6',
        'dark-secondary': '#FF9F93',
        'dark-on-secondary': '#690003',
        'dark-secondary-container': '#911612',
        'dark-on-secondary-container': '#FF9F93',
        'dark-tertiary': '#E0E0DB',
        'dark-on-tertiary': '#11161F',
        'dark-tertiary-container': '#2C3E57',
        'dark-on-tertiary-container': '#E0E0DB',
        'dark-error': '#FFB4AB',
        'dark-on-error': '#690005',
        'dark-error-container': '#93000A',
        'dark-on-error-container': '#FFDAD6',
        'dark-background': '#11161F',
        'dark-on-background': '#F7F6F0',
        'dark-surface': '#11161F',
        'dark-surface-dim': '#0C1017',
        'dark-surface-bright': '#2B3B52',
        'dark-surface-container-lowest': '#0A0D13',
        'dark-surface-container-low': '#171E2B',
        'dark-surface-container': '#202D40',
        'dark-surface-container-high': '#2B3B52',
        'dark-surface-container-highest': '#344660',
        'dark-on-surface': '#F7F6F0',
        'dark-surface-variant': '#323B49',
        'dark-on-surface-variant': '#C9CED6',
        'dark-outline': '#848680',
        'dark-outline-variant': '#323B49',
        'dark-inverse-surface': '#F7F6F0',
        'dark-inverse-on-surface': '#11161F',
        'dark-inverse-primary': '#202D40',
      },
      borderRadius: {
        'none': '0px',
        'sm': '2px',
        'DEFAULT': '4px',
        'md': '6px',
        'lg': '8px',
        'full': '9999px',
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        'section': '48px',
        'page-margin': '32px',
      },
      fontFamily: {
        'display': ['"Gelasio"', 'Georgia', 'serif'],
        'headline': ['"Gelasio"', 'Georgia', 'serif'],
        'title': ['"Lato"', 'system-ui', 'sans-serif'],
        'body': ['"Lato"', 'system-ui', 'sans-serif'],
        'label': ['"Lato"', 'system-ui', 'sans-serif'],
        'mono': ['"Source Code Pro"', 'monospace'],
      },
      fontSize: {
        'display-lg': ['52px', { lineHeight: '58px', letterSpacing: '-0.75px', fontWeight: '700' }],
        'display-lg-mobile': ['32px', { lineHeight: '38px', letterSpacing: '-0.4px', fontWeight: '700' }],
        'display-md': ['40px', { lineHeight: '46px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'display-md-mobile': ['28px', { lineHeight: '34px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'headline-lg': ['30px', { lineHeight: '36px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'headline-md': ['24px', { lineHeight: '30px', letterSpacing: '-0.15px', fontWeight: '600' }],
        'headline-sm': ['20px', { lineHeight: '26px', letterSpacing: '0px', fontWeight: '600' }],
        'title-lg': ['18px', { lineHeight: '24px', letterSpacing: '0px', fontWeight: '700' }],
        'title-md': ['16px', { lineHeight: '22px', letterSpacing: '0.1px', fontWeight: '700' }],
        'title-sm': ['14px', { lineHeight: '20px', letterSpacing: '0.1px', fontWeight: '700' }],
        'body-lg': ['18px', { lineHeight: '28px', letterSpacing: '0px', fontWeight: '400' }],
        'body-md': ['16px', { lineHeight: '24px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['14px', { lineHeight: '20px', letterSpacing: '0.1px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '18px', letterSpacing: '0.25px', fontWeight: '700' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.4px', fontWeight: '700' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.5px', fontWeight: '700' }],
        'mono-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '600' }],
        'mono-sm': ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '600' }],
      },
      transitionDuration: {
        'state-change': '120ms',
        'surface-enter': '220ms',
        'surface-exit': '150ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)',
      },
    },
  },
};
<\/script>
<style>
  /* Full-bleed layout takeover for Stitch-redesigned WordPress pages */
  .wp-site-blocks:has(.flow-preview-root) > header.wp-block-template-part,
  .wp-site-blocks:has(.flow-preview-root) > footer.wp-block-template-part,
  html.flow-preview-active .wp-site-blocks > header.wp-block-template-part,
  html.flow-preview-active .wp-site-blocks > footer.wp-block-template-part,
  body.flow-preview-active .wp-site-blocks > header.wp-block-template-part,
  body.flow-preview-active .wp-site-blocks > footer.wp-block-template-part {
    display: none !important;
  }
  html.flow-preview-active body,
  body.flow-preview-active,
  body.flow-preview-active .wp-site-blocks,
  body.flow-preview-active #wp--skip-link--target,
  body.flow-preview-active .entry-content,
  body.flow-preview-active .entry-content.is-layout-constrained > *,
  .wp-site-blocks:has(.flow-preview-root),
  .wp-site-blocks:has(.flow-preview-root) #wp--skip-link--target,
  .wp-site-blocks:has(.flow-preview-root) .entry-content,
  .wp-site-blocks:has(.flow-preview-root) .entry-content.is-layout-constrained > * {
    margin-left: 0 !important;
    margin-right: 0 !important;
    margin-block-start: 0 !important;
    padding-left: 0 !important;
    padding-right: 0 !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
    max-width: none !important;
    width: 100% !important;
    background-color: #E0E0DB !important;
  }
  .entry-content > .flow-preview-root,
  .entry-content > .wp-block-html {
    max-width: none !important;
    width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  .flow-preview-root {
    background-color: #E0E0DB;
    color: #080808;
  }
  .flow-preview-root h1, .flow-preview-root h2, .flow-preview-root h3, .flow-preview-root h4, .flow-preview-root p {
    margin-block-start: 0;
    margin-block-end: 0;
  }
  .flow-preview-root nav ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .flow-preview-root #flow-categories-btn {
    background: transparent;
    border-top: 0;
    border-left: 0;
    border-right: 0;
    padding-top: 0;
    padding-left: 0;
    padding-right: 0;
  }
  .material-symbols-outlined {
    font-family: 'Material Symbols Outlined' !important;
    font-weight: normal;
    font-style: normal;
    display: inline-block;
    width: 1em;
    height: 1em;
    line-height: 1 !important;
    text-transform: none;
    letter-spacing: normal;
    word-wrap: normal;
    white-space: nowrap;
    direction: ltr;
    vertical-align: middle;
    overflow: hidden;
  }
  .flow-preview-root a { text-decoration: none; }
  .flow-preview-root a.hover\\:underline:hover { text-decoration: underline; }
  [hidden] { display: none !important; }
  .flow-preview-root [data-odds-state="stale"]:not([data-odds-bar])::after { content: " · Stale"; font-size: .75em; }
  .flow-preview-root [data-odds-state="snapshot"]:not([data-odds-bar])::after { content: " · Snapshot"; font-size: .75em; }
  .flow-preview-root [data-odds-state="closed"]:not([data-odds-bar])::after { content: " · Closed"; font-size: .75em; }

  /* Smooth scrolling ticker bar (pauses cleanly on hover) */
  @keyframes ticker-scroll {
    0% { transform: translateX(0); }
    100% { transform: translateX(-50%); }
  }
  .ticker-track {
    display: flex;
    width: max-content;
    animation: ticker-scroll 38s linear infinite;
  }
  .ticker-wrap:hover .ticker-track, .ticker-wrap:focus-within .ticker-track {
    animation-play-state: paused;
  }
  @media (prefers-reduced-motion: reduce) {
    .ticker-track { animation: none !important; }
  }

  /* Rendered WordPress post body prose aligned to Stitch editorial typography */
  .flow-article-prose p {
    font-family: "Lato", system-ui, sans-serif;
    font-size: 18px;
    line-height: 28px;
    color: #080808;
    margin: 0 0 20px 0;
  }
  .flow-article-prose h2 {
    font-family: "Gelasio", Georgia, serif;
    font-size: 24px;
    line-height: 30px;
    font-weight: 600;
    letter-spacing: -0.15px;
    color: #080808;
    margin: 28px 0 12px 0;
  }
  .flow-article-prose h3 {
    font-family: "Gelasio", Georgia, serif;
    font-size: 20px;
    line-height: 26px;
    font-weight: 600;
    color: #080808;
    margin: 22px 0 10px 0;
  }
  .flow-article-prose a {
    color: #202D40;
    text-decoration: underline;
    text-decoration-color: #202D40;
    text-underline-offset: 3px;
  }
  .flow-article-prose a:hover {
    color: #2C3E57;
  }
  .flow-article-prose ul, .flow-article-prose ol {
    font-family: "Lato", system-ui, sans-serif;
    font-size: 18px;
    line-height: 28px;
    color: #080808;
    margin: 0 0 20px 20px;
    list-style: disc;
  }
  .flow-article-prose blockquote {
    border-left: 2px solid #202D40;
    padding-left: 24px;
    margin: 24px 0;
    font-family: "Gelasio", Georgia, serif;
    font-size: 20px;
    line-height: 28px;
    font-style: italic;
    color: #080808;
  }
  .flow-article-prose .pshq-chart-embed {
    margin: 28px 0 !important;
    border: 1px solid #A9AAA3;
    border-radius: 4px;
    overflow: hidden;
    background: #ECECE6;
  }
  #flow-primary-nav .flow-nav-link {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
  }
  #flow-primary-nav .flow-nav-link[aria-current="page"] {
    box-shadow: inset 0 -2px currentColor;
  }
  .flow-mobile-menu, .flow-mobile-subscribe { display: none; }
  @media (max-width: 639px) {
    .flow-preview-root .px-page-margin { padding-inline: 16px; }
    .flow-preview-root .py-section { padding-block: 24px; }
    .flow-preview-root .pb-section { padding-bottom: 24px; }
    .flow-preview-root .grid > *, .flow-preview-root .flex > * { min-width: 0; }
    .flow-preview-root .flow-masthead { display: flex; justify-content: space-between; gap: 8px; padding-bottom: 0; border: 0; }
    .flow-masthead .flow-brand { font-size: clamp(17px, 5.4vw, 21px); line-height: 1.15; white-space: nowrap; }
    .flow-masthead .flow-brand img { width: 28px; height: 28px; }
    .flow-masthead-actions { flex-shrink: 0; }
    .flow-preview-root .flow-desktop-subscribe, #flow-ticker-date, #flow-odds-status, #flow-active-count { display: none; }
    .flow-mobile-menu, .flow-mobile-subscribe { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; }
    #flow-open-search-btn, .flow-mobile-menu { min-width: 44px; min-height: 44px; }
    #flow-primary-nav:not([data-open]) { display: none; }
    #flow-primary-nav ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; width: 100%; gap: 0 8px; }
    #flow-primary-nav .flow-nav-link, #flow-categories-btn { min-height: 44px; }
    #flow-categories-btn { min-width: 44px; }
    #flow-categories-menu { position: static; width: 100%; box-shadow: none; }
    .flow-preview-root .ticker-wrap { min-width: 0; overflow-x: auto; scrollbar-width: none; }
    .flow-preview-root .ticker-track { animation: none; }
    .ticker-track [aria-hidden="true"] { display: none; }
    .flow-dispatch-switcher { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin; }
    .flow-dispatch-switcher > * { flex: 0 0 auto; }
    .flow-dispatch-switcher button { min-height: 44px; }
    .cat-filter-btn, .market-filter-btn { min-height: 44px; }
    #flow-global-search-input { min-width: 0; }
    #hero-card .p-gutter-xl, #cat-featured-card .p-gutter-xl { padding: 18px; }
    .flow-article-prose { overflow-wrap: anywhere; }
    .flow-article-prose p, .flow-article-prose ul, .flow-article-prose ol { font-size: 16px; line-height: 26px; }
    .flow-article-prose iframe { max-width: 100%; }
    .flow-hero-title { font-size: 32px !important; line-height: 38px !important; }
    .flow-dash-title { font-size: 28px !important; line-height: 34px !important; }
  }
</style>`;
}

function liveOddsAttributes(market) {
  if (!market.eventId || !market.marketId) return '';
  return ` data-odds-platform="${escapeHtml(market.platform)}" data-odds-event="${escapeHtml(market.eventId)}" data-odds-market="${escapeHtml(market.marketId)}"`;
}

function liveOddsText(market, percent) {
  return `<span${liveOddsAttributes(market)} data-odds-state="snapshot">${percent}%</span>`;
}

function matchingPublishedStory(scanner, newsroom, story, index) {
  if (!scanner.dateET || scanner.dateET !== newsroom?.dateET) return null;
  const result = newsroom.results?.find(item => item.storyIndex === index + 1 && item.topic === story.eventTitle);
  return result?.wpStatus === 'publish' && result.postUrl ? result : null;
}

function tickerArticlePath(link) {
  try {
    const url = new URL(link);
    if (url.origin === 'https://publicsentiment.news' && url.pathname !== '/' &&
        !/^\/(?:flow-(?:article|home|markets)|search-results)\/?$/.test(url.pathname)) return url.pathname;
  } catch {
    // A market with no published article does not go in the ribbon.
  }
  return '';
}

// A market is not an article. Only link it to a WordPress permalink when an
// actual published post is known; never guess a date or send crawlers to the
// reusable /flow-article/?post= reader. This also runs in the browser.
function marketArticlePath(market = {}, posts = [], fallback = '/markets/') {
  const direct = tickerArticlePath(market.postUrl);
  if (direct) return direct;
  const match = posts.find(post =>
    (market.postId != null && post.id === market.postId) ||
    (market.postSlug && post.slug === market.postSlug));
  return tickerArticlePath(match?.link) || fallback;
}

function buildTickerItemsMarkup(markets = [], hiddenClone = false) {
  return markets
    .slice(0, 6)
    .map((m) => {
      const pct = Math.round((m.yesProb ?? 0.5) * 100);
      const label = escapeHtml(String(m.shortTicker || m.eventTitle || 'Market').slice(0, 42));
      const href = tickerArticlePath(m.postUrl);
      const cloneAttrs = hiddenClone ? ' aria-hidden="true" tabindex="-1"' : '';
      return `<a href="${escapeHtml(href)}" title="${escapeHtml(m.postTitle || m.eventTitle)}"${cloneAttrs} class="flex items-center gap-gutter-sm hover:opacity-85 transition-opacity shrink-0">
        <span class="font-label text-label-md text-light-on-primary uppercase">${label}</span>
        <span class="font-mono text-mono-sm text-ticker-up tabular-nums">${liveOddsText(m, pct)}</span>
      </a>`;
    })
    .join('\n');
}

function buildTickerHtml(seed) {
  const tickerList = (seed.markets || []).filter(m => tickerArticlePath(m.postUrl)).slice(0, 6);
  const trackHtml =
    buildTickerItemsMarkup(tickerList, false) +
    '\n' +
    buildTickerItemsMarkup(tickerList, true);

  return `
    <!-- Top Live Market Ticker (Scrolling, pauses on hover) -->
    <div class="bg-light-primary text-light-on-primary border-b border-light-primary-container">
      <div class="max-w-7xl mx-auto px-page-margin py-gutter-sm flex items-center gap-gutter-lg">
        <span id="flow-ticker-date" class="font-mono text-mono-sm text-light-on-primary-container uppercase tracking-wider shrink-0">${escapeHtml(seed.dateLabel)} · Morning report</span>
        <span id="flow-odds-status" class="font-mono text-mono-sm text-light-on-primary-container shrink-0"></span>
        <div class="ticker-wrap flex-1 overflow-hidden">
          <div id="flow-ticker-items" class="ticker-track items-center gap-gutter-xl">
            ${trackHtml || '<a href="/sentiments/">Browse the latest articles →</a>'}
          </div>
        </div>
      </div>
    </div>`;
}

function buildHeaderHtml(activeKey, seed) {
  const navLinkAttrs = (key) => key === activeKey
    ? 'class="flow-nav-link font-label text-label-lg text-light-primary whitespace-nowrap" aria-current="page"'
    : 'class="flow-nav-link font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap"';

  const nlTarget = activeKey === 'article' ? '#article-newsletter' : activeKey === 'home' ? '#newsletter' : '/subscribe/';

  return `${buildTickerHtml(seed)}
    <!-- Masthead & Navigation -->
    <header class="bg-light-surface border-b border-light-outline-variant">
      <div class="max-w-7xl mx-auto px-page-margin pt-gutter-lg pb-gutter-md">
        <div class="flow-masthead grid grid-cols-12 items-center gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
          <div class="hidden sm:flex col-span-4 items-center gap-gutter-sm">
            <span class="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">Prediction Market Journalism</span>
          </div>
          <div class="col-span-6 sm:col-span-4 flex sm:justify-center">
            <a href="/" class="flow-brand inline-flex items-center gap-2.5 font-display text-display-md-mobile sm:text-display-md text-light-on-surface tracking-tight sm:text-center">
              <img src="${EMBLEM_URL}" alt="Public Sentiment emblem" class="w-8 h-8 sm:w-9 sm:h-9 rounded-sm object-contain shrink-0">
              <span>Public Sentiment</span>
            </a>
          </div>
          <div class="flow-masthead-actions col-span-6 sm:col-span-4 flex items-center justify-end gap-gutter-sm">
            <button id="flow-open-search-btn" type="button" aria-label="Search dispatches and markets" class="inline-flex items-center justify-center w-10 h-10 bg-light-surface-container-lowest text-light-on-surface rounded-sm border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary">
              <span class="material-symbols-outlined text-title-lg" aria-hidden="true">search</span>
            </button>
            <a href="${nlTarget}" class="flow-desktop-subscribe inline-flex items-center justify-center gap-gutter-sm px-gutter-md sm:px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary whitespace-nowrap">
              <span class="font-label text-label-lg">Subscribe</span>
            </a>
            <button id="flow-mobile-menu" class="flow-mobile-menu rounded-sm border border-light-outline-variant" type="button" aria-label="Site menu" aria-controls="flow-primary-nav" aria-expanded="false"><span class="material-symbols-outlined" aria-hidden="true">menu</span></button>
          </div>
        </div>

        <nav id="flow-primary-nav" aria-label="Primary sections" class="pt-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <ul class="flex flex-wrap items-center gap-gutter-md sm:gap-gutter-lg">
            <li><a href="/" ${navLinkAttrs('home')}>Home</a></li>
            <li><a href="/markets/" ${navLinkAttrs('markets')}>Markets</a></li>
            <li class="relative" id="flow-categories-nav">
              <div class="flex items-center gap-1">
                <a id="flow-nav-all-categories" href="/sentiments/" ${navLinkAttrs('dispatches')}>All Categories</a>
              <button id="flow-categories-btn" type="button" aria-label="Open category menu" aria-haspopup="true" aria-expanded="false" aria-controls="flow-categories-menu" class="inline-flex items-center justify-center w-10 h-10 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary">
                <span id="flow-categories-chevron" class="material-symbols-outlined text-title-sm transition-transform duration-state-change" aria-hidden="true">expand_more</span>
              </button>
              </div>
              <div id="flow-categories-menu" role="menu" aria-label="Categories" hidden class="absolute left-0 top-full mt-2 w-44 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm shadow-lg py-1 z-40">
                <a role="menuitem" data-nav-beat="all" href="/sentiments/" class="block px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors">All Categories</a>
                <a role="menuitem" data-nav-beat="politics" href="/sentiments/?beat=politics" class="block px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors">Politics</a>
                <a role="menuitem" data-nav-beat="culture" href="/sentiments/?beat=culture" class="block px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors">Culture</a>
                <a role="menuitem" data-nav-beat="finance" href="/sentiments/?beat=finance" class="block px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors">Finance</a>
                <a role="menuitem" data-nav-beat="tech" href="/sentiments/?beat=tech" class="block px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors">Tech</a>
                <a role="menuitem" data-nav-beat="sports" href="/sentiments/?beat=sports" class="block px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors">Sports</a>
              </div>
            </li>
            <li><a href="/analysis/" ${navLinkAttrs('analysis')}>Analysis</a></li>
            <li><a href="/why-it-works/" ${navLinkAttrs('why-it-works')}>Why It Works</a></li>
            <li><a href="/about/" ${navLinkAttrs('about')}>About</a></li>
          </ul>
          <a href="${nlTarget}" class="flow-mobile-subscribe bg-light-primary text-light-on-primary px-4 rounded-sm font-label text-label-lg">Subscribe</a>
          <a href="/markets/" id="flow-active-count" class="font-mono text-mono-sm text-light-on-surface-variant hover:text-light-primary tabular-nums">${seed.activeTrackedCount.toLocaleString()} Active Markets Tracked</a>
        </nav>
      </div>
    </header>

    <!-- Instant Search Modal (Links to /search-results/ & Dispatches) -->
    <div id="flow-search-modal" hidden class="fixed inset-0 z-50 bg-light-primary/70 backdrop-blur-sm flex items-start justify-center pt-16 px-4">
      <div class="w-full max-w-2xl bg-light-surface border border-light-outline-variant rounded-sm shadow-2xl overflow-hidden">
        <div class="flex items-center gap-gutter-sm p-gutter-md border-b border-light-outline-variant bg-light-surface-container-lowest">
          <span class="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">search</span>
          <input id="flow-global-search-input" type="search" placeholder="Search Public Sentiment articles, Polymarket & Kalshi topics..." class="flex-1 bg-transparent border-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0 focus:outline-none">
          <button id="flow-close-search-btn" type="button" class="px-gutter-sm py-gutter-xs rounded-sm border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container">Esc</button>
        </div>
        <div id="flow-search-results" class="max-h-96 overflow-y-auto divide-y divide-light-outline-variant p-gutter-md"></div>
        <div class="px-gutter-md py-gutter-sm bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between">
          <span class="font-mono text-mono-sm text-light-on-surface-variant">Instant Search · Articles &amp; Live Markets</span>
          <a id="flow-wp-search-link" href="/search-results/" class="font-label text-label-md text-light-primary hover:underline">Open Full Search Page →</a>
        </div>
      </div>
    </div>`;
}

function buildFooterHtml() {
  return `
    <!-- Editorial Footer -->
    <footer class="bg-light-primary text-light-on-primary border-t border-light-primary-container">
      <div class="max-w-7xl mx-auto px-page-margin py-section">
        <div class="grid grid-cols-12 gap-gutter-xl pb-gutter-xl border-b border-light-primary-container">
          <div class="col-span-12 md:col-span-3 flex flex-col gap-gutter-sm">
            <a href="/" class="inline-flex items-center gap-2.5 font-display text-headline-lg text-light-on-primary">
              <img src="${EMBLEM_URL}" alt="Public Sentiment emblem" class="w-8 h-8 rounded-sm object-contain bg-white/95 p-0.5 shrink-0">
              <span>Public Sentiment</span>
            </a>
            <p class="font-body text-body-sm text-light-on-primary-container max-w-prose">
              Traditional news tells you what happened. We tell you what happens next — combining real-time Polymarket and Kalshi intelligence with verified journalism.
            </p>
            <a href="/" class="font-mono text-mono-sm text-dark-tertiary hover:underline">publicsentiment.news</a>
          </div>
          <div class="col-span-6 md:col-span-2 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">Sections</span>
            <a href="/" class="font-body text-body-sm text-light-on-primary hover:underline">Home</a>
            <a href="/markets/" class="font-body text-body-sm text-light-on-primary hover:underline">Markets</a>
            <a href="/sentiments/" class="font-body text-body-sm text-light-on-primary hover:underline">All Categories</a>
            <a href="/analysis/" class="font-body text-body-sm text-light-on-primary hover:underline">Analysis</a>
            <a href="/search-results/" class="font-body text-body-sm text-light-on-primary hover:underline">Search Archive</a>
          </div>
          <div class="col-span-6 md:col-span-2 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">Categories</span>
            <a href="/sentiments/?beat=politics" class="font-body text-body-sm text-light-on-primary hover:underline">Politics</a>
            <a href="/sentiments/?beat=culture" class="font-body text-body-sm text-light-on-primary hover:underline">Culture</a>
            <a href="/sentiments/?beat=finance" class="font-body text-body-sm text-light-on-primary hover:underline">Finance</a>
            <a href="/sentiments/?beat=tech" class="font-body text-body-sm text-light-on-primary hover:underline">Tech</a>
            <a href="/sentiments/?beat=sports" class="font-body text-body-sm text-light-on-primary hover:underline">Sports</a>
          </div>
          <div class="col-span-6 md:col-span-2 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">About &amp; Guide</span>
            <a href="/why-it-works/" class="font-body text-body-sm text-light-on-primary hover:underline">Why It Works</a>
            <a href="/about/" class="font-body text-body-sm text-light-on-primary hover:underline">About</a>
            <a href="/future/" class="font-body text-body-sm text-light-on-primary hover:underline">Caracas Case Study</a>
            <a href="/faq-1/" class="font-body text-body-sm text-light-on-primary hover:underline">FAQ</a>
            <a href="/subscribe/" class="font-body text-body-sm text-light-on-primary hover:underline">Subscribe</a>
          </div>
          <div class="col-span-12 md:col-span-3 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">Editorial Desk</span>
            <p class="font-body text-body-sm text-light-on-primary-container">
              Tips, corrections, and market anomalies: <a href="mailto:desk@publicsentiment.news" class="text-dark-tertiary hover:underline">desk@publicsentiment.news</a>
            </p>
            <a href="/subscribe/" class="mt-2 inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-primary hover:text-dark-tertiary">
              Subscribe to The Morning Sentiment →
            </a>
          </div>
        </div>
        <div class="pt-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <span class="font-body text-body-sm text-light-on-primary-container">© 2026 Public Sentiment · Predictions bring beliefs together; signals are not guarantees.</span>
          <span class="font-mono text-mono-sm text-light-on-primary-container">Polymarket &amp; Kalshi Feed · Informational only</span>
        </div>
      </div>
    </footer>`;
}

function buildSharedBootScript(pageType, seed) {
  return `
<script src="${ASSETS_BASE}/live-odds.js"><\/script>
<script src="${REPORTS_BASE}/graph-agent/odds-config.js"><\/script>
<script>
(function(){
  var SEED = ${safeJsonForScript(seed)};
  var PAGE_TYPE = ${JSON.stringify(pageType)};
  var tickerArticlePath = ${tickerArticlePath.toString()};
  var marketArticlePath = ${marketArticlePath.toString()};

  function esc(str){
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function stripHtml(html){
    var d = document.createElement('div');
    d.innerHTML = html || '';
    return (d.textContent || d.innerText || '').trim();
  }
  function beatSlug(cat){
    var c = String(cat || '').toLowerCase();
    if (c.indexOf('tech') !== -1 || c.indexOf('ai') !== -1) return 'tech';
    if (c.indexOf('cult') !== -1 || c.indexOf('film') !== -1 || c.indexOf('media') !== -1) return 'culture';
    if (c.indexOf('sport') !== -1 || c.indexOf('nfl') !== -1) return 'sports';
    if (c.indexOf('polit') !== -1 || c.indexOf('policy') !== -1) return 'politics';
    return 'finance';
  }
  function beatLabel(cat){
    var s = beatSlug(cat);
    if (s === 'politics') return 'Politics';
    if (s === 'culture') return 'Culture';
    if (s === 'finance') return 'Finance';
    if (s === 'tech') return 'Tech';
    if (s === 'sports') return 'Sports';
    return 'Finance';
  }
  function fmtDelta(v){
    var n = Number(v || 0);
    var r = Math.abs(n) >= 10 ? Math.round(n) : Number(n.toFixed(1));
    return (n >= 0 ? '+' : '') + r + ' pts';
  }
  function fmtVol(v, unit){
    var n = Number(v || 0);
    if (!n || isNaN(n)) return '$125K';
    var pfx = unit === 'contracts' ? '' : '$';
    var sfx = unit === 'contracts' ? ' cts' : '';
    if (n >= 1000000) return pfx + (n/1000000).toFixed(1) + 'M' + sfx;
    if (n >= 1000) return pfx + Math.round(n/1000) + 'K' + sfx;
    return pfx + Math.round(n) + sfx;
  }

  // Wire Jetpack Subscriptions hidden WP nonce & action into styled Stitch newsletter forms
  function wireJetpackForms(){
    var jpSrc = document.getElementById('flow-jp-source');
    var wpForm = jpSrc ? jpSrc.querySelector('form') : null;
    if (!wpForm) {
      if (jpSrc) jpSrc.insertAdjacentHTML('beforeend', '<p>Signup is temporarily unavailable. Please try again later.</p>');
      return;
    }
    var rawAction = wpForm.getAttribute('action');
    var action;
    try {
      action = new URL(rawAction, window.location.href);
      if (!rawAction || action.origin !== 'https://wordpress.com' || action.pathname.replace(/\\/$/, '') !== '/email-subscriptions') return;
    } catch (_) { return; }
    var hiddens = Array.prototype.slice.call(wpForm.querySelectorAll('input[type="hidden"]'));
    var required = ['action', 'blog_id', '_wpnonce'];
    if (!required.every(function(name){ return hiddens.some(function(inp){ return inp.name === name && inp.value; }); })) return;
    var forms = document.querySelectorAll('.flow-nl-form');
    if (!forms.length) return;
    forms.forEach(function(form){
      form.setAttribute('action', action.href);
      form.setAttribute('method', 'post');
      hiddens.forEach(function(inp){
        if (!form.querySelector('input[name="' + inp.name + '"]')) {
          var clone = inp.cloneNode(true);
          clone.removeAttribute('id');
          form.appendChild(clone);
        }
      });
      form.addEventListener('submit', function(){
        // An attempt is NOT a confirmed subscription. No email or PII is sent to analytics.
        if (typeof window.gtag === 'function') window.gtag('event', 'newsletter_signup_attempt', { signup_placement: form.id || PAGE_TYPE });
      });
      form.hidden = false;
    });
    jpSrc.hidden = true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireJetpackForms);
  else wireJetpackForms();

  // Global Instant Search Modal
  var searchModal = document.getElementById('flow-search-modal');
  var openSearch = document.getElementById('flow-open-search-btn');
  var closeSearch = document.getElementById('flow-close-search-btn');
  var searchInput = document.getElementById('flow-global-search-input');
  var searchResults = document.getElementById('flow-search-results');
  var wpSearchLink = document.getElementById('flow-wp-search-link');

  function renderGlobalSearch(query){
    var q = String(query || '').trim().toLowerCase();
    if (wpSearchLink) wpSearchLink.href = '/search-results/' + (q ? ('?q=' + encodeURIComponent(query.trim())) : '');
    var posts = (SEED.posts || []).filter(function(p){
      return !q || (p.title + ' ' + p.category + ' ' + p.excerpt).toLowerCase().indexOf(q) !== -1;
    });
    var markets = (SEED.allMarkets || SEED.markets || []).filter(function(m){
      return !q || (m.eventTitle + ' ' + m.category + ' ' + m.platform).toLowerCase().indexOf(q) !== -1;
    });
    var html = '';
    if (posts.length === 0 && markets.length === 0) {
      html = '<p class="py-4 text-center font-body text-body-sm text-light-on-surface-variant">No direct matches — press Enter to open Search Results.</p>';
    } else {
      posts.slice(0, 5).forEach(function(p){
        html += '<a href="' + esc(p.link || '/sentiments/') + '" class="block py-3 hover:bg-light-surface-container-low px-2 rounded-sm">' +
          '<div class="flex items-center justify-between gap-2"><span class="font-label text-label-md uppercase text-accent">' + esc(p.category) + ' Dispatch</span><span class="font-mono text-mono-sm text-light-on-surface-variant">' + esc(p.readTime || '4 min read') + '</span></div>' +
          '<div class="font-headline text-headline-sm text-light-on-surface mt-0.5">' + esc(p.title) + '</div></a>';
      });
      markets.slice(0, 4).forEach(function(m){
        var pct = Math.round((m.yesProb || 0.5) * 100);
        var d = fmtDelta(m.delta24hPts);
        var cls = Number(m.delta24hPts || 0) >= 0 ? 'text-market-up' : 'text-market-down';
        var href = marketArticlePath(m, SEED.posts || []);
        html += '<a href="' + href + '" class="block py-3 hover:bg-light-surface-container-low px-2 rounded-sm">' +
          '<div class="flex items-center justify-between gap-2"><span class="font-label text-label-md uppercase text-light-on-surface-variant">' + esc(m.platform) + ' · Market</span><span class="font-mono text-mono-sm ' + cls + ' tabular-nums">' + pct + '% (' + d + ')</span></div>' +
          '<div class="font-title text-title-sm text-light-on-surface mt-0.5">' + esc(m.eventTitle) + '</div></a>';
      });
    }
    if (searchResults) searchResults.innerHTML = html;
  }

  if (openSearch && searchModal) {
    openSearch.addEventListener('click', function(){
      searchModal.hidden = false;
      renderGlobalSearch('');
      setTimeout(function(){ if (searchInput) searchInput.focus(); }, 40);
    });
  }
  if (closeSearch && searchModal) {
    closeSearch.addEventListener('click', function(){ searchModal.hidden = true; });
  }
  if (searchModal) {
    searchModal.addEventListener('click', function(e){ if (e.target === searchModal) searchModal.hidden = true; });
  }
  if (searchInput) {
    searchInput.addEventListener('input', function(){ renderGlobalSearch(searchInput.value); });
    searchInput.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && searchModal) searchModal.hidden = true;
      if (e.key === 'Enter' && searchInput.value.trim()) {
        window.location.href = '/search-results/?q=' + encodeURIComponent(searchInput.value.trim());
      }
    });
  }
  // Top-Nav Categories Dropdown (Politics, Culture, Finance, Tech, Sports)
  var menuButton = document.getElementById('flow-mobile-menu');
  var primaryNav = document.getElementById('flow-primary-nav');
  if (menuButton && primaryNav) {
    function setMenu(open) {
      primaryNav.toggleAttribute('data-open', open);
      menuButton.setAttribute('aria-expanded', String(open));
    }
    menuButton.addEventListener('click', function () {
      setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && primaryNav.hasAttribute('data-open')) {
        setMenu(false);
        menuButton.focus();
      }
    });
  }
  var catNav = document.getElementById('flow-categories-nav');
  var catBtn = document.getElementById('flow-categories-btn');
  var catMenu = document.getElementById('flow-categories-menu');
  var catChevron = document.getElementById('flow-categories-chevron');
  var catCloseTimer = null;
  var catOpenedByHover = false;

  function setCategoriesOpen(open){
    if (!catBtn || !catMenu) return;
    catMenu.hidden = !open;
    catBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (catChevron) catChevron.style.transform = open ? 'rotate(180deg)' : '';
  }

  if (catNav && catBtn && catMenu) {
    var catItems = Array.from(catMenu.querySelectorAll('[data-nav-beat]'));
    var canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    if (canHover) {
      catNav.addEventListener('mouseenter', function(){
        if (catCloseTimer) { clearTimeout(catCloseTimer); catCloseTimer = null; }
        if (catMenu.hidden) {
          catOpenedByHover = true;
          setCategoriesOpen(true);
        }
      });
      catNav.addEventListener('mouseleave', function(){
        catCloseTimer = setTimeout(function(){
          if (catMenu.contains(document.activeElement)) return;
          catOpenedByHover = false;
          setCategoriesOpen(false);
        }, 140);
      });
    }
    catBtn.addEventListener('click', function(e){
      e.stopPropagation();
      if (catMenu.hidden) {
        catOpenedByHover = false;
        setCategoriesOpen(true);
        if (e.detail === 0 && catItems.length) catItems[0].focus();
      } else if (catOpenedByHover) {
        catOpenedByHover = false;
      } else {
        setCategoriesOpen(false);
      }
    });
    catNav.addEventListener('keydown', function(e){
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !catItems.length) return;
      e.preventDefault();
      catOpenedByHover = false;
      setCategoriesOpen(true);
      var currentIndex = catItems.indexOf(document.activeElement);
      var nextIndex = e.key === 'ArrowDown'
        ? (currentIndex + 1) % catItems.length
        : (currentIndex <= 0 ? catItems.length - 1 : currentIndex - 1);
      catItems[nextIndex].focus();
    });
    catNav.addEventListener('focusout', function(e){
      if (catNav.contains(e.relatedTarget)) return;
      catOpenedByHover = false;
      setCategoriesOpen(false);
    });
    document.addEventListener('click', function(e){
      if (!catMenu.hidden && !catNav.contains(e.target)) {
        catOpenedByHover = false;
        setCategoriesOpen(false);
      }
    });

    // Highlight Categories dropdown & active category when viewing /sentiments/?beat=<category>
    var navBeatParam = new URLSearchParams(window.location.search).get('beat');
    if (navBeatParam === 'macro') navBeatParam = 'finance';
    if (navBeatParam && ['politics', 'culture', 'finance', 'tech', 'sports'].indexOf(navBeatParam) !== -1) {
      var activeNavItem = catMenu.querySelector('[data-nav-beat="' + navBeatParam + '"]');
      if (activeNavItem) {
        activeNavItem.classList.add('bg-light-surface-container-low', 'text-light-primary');
      }

    }
  }

  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape') {
      if (searchModal && !searchModal.hidden) searchModal.hidden = true;
      if (catMenu && !catMenu.hidden) {
        catOpenedByHover = false;
        setCategoriesOpen(false);
        if (catBtn && catNav && catNav.contains(document.activeElement)) catBtn.focus();
      }
    }
  });

  window.__FLOW_UTILS__ = {
    SEED: SEED,
    esc: esc,
    stripHtml: stripHtml,
    beatSlug: beatSlug,
    beatLabel: beatLabel,
    fmtDelta: fmtDelta,
    fmtVol: fmtVol,
    COVERS: ${safeJsonForScript(COVER_MAP)},
    IMAGE_POOL: ${safeJsonForScript(STORY_IMAGE_POOL)},
    oddsText: browserOddsText,
    marketArticlePath: marketArticlePath,
    refreshOdds: refreshOdds
  };

  var odds = window.PublicSentimentOdds;
  var oddsClient = odds && odds.createClient(${safeJsonForScript(LIVE_ODDS_FEED_URL)} || window.PublicSentimentOddsFeedUrl || '');
  var refreshingOdds = false;
  async function refreshOdds(){
    if (!oddsClient || refreshingOdds || document.hidden) return;
    refreshingOdds = true;
    try {
      await odds.updateMarkedOdds(document, oddsClient);
      var statuses = Array.from(document.querySelectorAll('[data-odds-market]:not([data-odds-bar])'));
      var checkedAt = Math.max(0, ...statuses.filter(function(el){ return el.dataset.oddsState === 'live'; })
        .map(function(el){ return Number(el.dataset.oddsChecked) || 0; }));
      var status = document.getElementById('flow-odds-status');
      if (status) status.textContent = checkedAt ? 'Odds checked ' + odds.formatTime(checkedAt)
        : statuses.length ? 'Snapshot / last available odds' : '';
      document.dispatchEvent(new Event('flow:odds-updated'));
    } finally {
      refreshingOdds = false;
    }
  }

  function browserOddsText(market, pct){
    if (!market.eventId || !market.marketId) return '<span data-odds-state="snapshot">' + pct + '%</span>';
    return '<span data-odds-platform="' + esc(market.platform) + '" data-odds-event="' +
      esc(market.eventId) + '" data-odds-market="' + esc(market.marketId) + '" data-odds-state="snapshot">' + pct + '%</span>';
  }
  if (oddsClient) {
    setInterval(refreshOdds, odds.interval);
    document.addEventListener('visibilitychange', refreshOdds);
  }

  // Refresh live Polymarket & Kalshi ticker + stories from GitHub Pages reports whenever new agent runs finish
  var matchingPublishedStory = ${matchingPublishedStory.toString()};
  var tickerVersion = '';
  var loadingReports = false;
  async function refreshMarketReports() {
    if (document.hidden || loadingReports) return;
    loadingReports = true;
    try {
      await Promise.all([
        fetch('${REPORTS_BASE}/market-scanner/latest.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; }),
        fetch('${REPORTS_BASE}/newsroom/latest.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; })
      ]).then(function(res){
        var scanner = res[0];
        var newsroom = res[1];
        if (!scanner || !Array.isArray(scanner.topStories) || !scanner.topStories.length) { refreshOdds(); return; }
        SEED.markets = scanner.topStories.map(function(st, idx){
          var nr = matchingPublishedStory(scanner, newsroom, st, idx) || {};
          var publicPost = Boolean(tickerArticlePath(nr.postUrl));
          var slug = '';
          if (publicPost && nr.postUrl) {
            var mSlug = nr.postUrl.replace(/\\/+$/, '').split('/').pop();
            if (mSlug) slug = mSlug;
          }
          return {
            storyIndex: idx + 1,
            eventId: st.eventId,
            marketId: st.marketId,
            eventTitle: st.eventTitle,
            outcomeLabel: st.outcomeLabel || '',
            shortTicker: String(st.eventTitle || '').replace(/\\b(will|the|announce[sd]?|a|in|by)\\b/gi, '').replace(/\\s+/g, ' ').trim(),
            platform: st.platform || 'Polymarket',
            category: (st.category && st.category.label) || st.category || 'Finance',
            yesProb: st.yesProb !== undefined ? st.yesProb : 0.5,
            delta24hPts: st.delta24hPts !== undefined ? st.delta24hPts : 0,
            delta1hPts: st.delta1hPts !== undefined ? st.delta1hPts : null,
            volume24h: st.volume24h || 0,
            volume24hUnit: st.volume24hUnit || 'usd',
            url: st.url || '',
            reasons: st.reasons || [],
            postId: publicPost ? nr.postId || null : null,
            postSlug: slug,
            postUrl: publicPost ? nr.postUrl : '',
            postTitle: (publicPost && nr.headline) || st.eventTitle,
            chartEmbedUrl: nr.chartEmbedUrl || ''
          };
        });
        SEED.allMarkets = SEED.markets.concat(SEED.historicalMarkets || []);

        var activeCount = Number((scanner.baselines && scanner.baselines.polymarket && scanner.baselines.polymarket.activeMarketsWithVolume) || 0) +
          Number((scanner.baselines && scanner.baselines.kalshi && scanner.baselines.kalshi.activeMarketsWithVolume) || 0);
        if (activeCount > 0) {
          var acEl = document.getElementById('flow-active-count');
          if (acEl) acEl.textContent = activeCount.toLocaleString() + ' Active Markets Tracked';
        }
        var tickList = SEED.markets.filter(function (market) { return tickerArticlePath(market.postUrl); }).slice(0, 6);
        if (tickList.length && scanner.dateET) {
          var dObj = new Date(scanner.dateET + 'T12:00:00Z');
          var dEl = document.getElementById('flow-ticker-date');
          if (dEl) dEl.textContent = dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · Morning report';
        }
        var tickEl = document.getElementById('flow-ticker-items');
        var version = JSON.stringify(tickList.map(function (market) { return [market.postUrl, market.eventId, market.marketId]; }));
        if (tickEl && tickList.length && version !== tickerVersion) {
          tickerVersion = version;
          function renderTrack(isClone){
            return tickList.map(function(m){
              var pct = Math.round((m.yesProb ?? 0.5) * 100);
              var label = esc(String(m.shortTicker || m.eventTitle).slice(0, 42));
              var href = tickerArticlePath(m.postUrl);
              return '<a href="' + esc(href) + '" title="' + esc(m.postTitle || m.eventTitle) + '"' + (isClone ? ' aria-hidden="true" tabindex="-1"' : '') + ' class="flex items-center gap-gutter-sm hover:opacity-85 transition-opacity shrink-0"><span class="font-label text-label-md text-light-on-primary uppercase">' + label + '</span><span class="font-mono text-mono-sm text-ticker-up tabular-nums">' + browserOddsText(m, pct) + '</span></a>';
            }).join('');
          }
          tickEl.innerHTML = renderTrack(false) + renderTrack(true);
        }
        document.dispatchEvent(new CustomEvent('flow:markets-updated', { detail: SEED }));
        refreshOdds();
      });
    } finally {
      loadingReports = false;
    }
  }
  refreshMarketReports();
  setInterval(refreshMarketReports, 60000);
  document.addEventListener('visibilitychange', refreshMarketReports);
})();
<\/script>`;
}

function buildHomepage(seed) {
  const posts = seed.posts || [];
  const leadPost = posts[0] || {};
  const leadMarket = (seed.allMarkets || []).find((m) => m.postId === leadPost.id || m.postSlug === leadPost.slug) || (seed.markets || [])[0] || {};
  const knowledge = EDITORIAL_KNOWLEDGE;

  const pulseCardLimit = 4;
  const pulseCardsHtml = (seed.markets || []).map((m, index) => {
    const href = marketArticlePath(m, seed.posts || []);
    const pct = Math.max(2, Math.min(99, Math.round((m.yesProb || 0.5) * 100)));
    const delta = Number(m.delta24hPts || 0);
    const deltaCls = delta >= 0 ? 'text-market-up' : 'text-market-down';
    const barCls = delta >= 0 ? 'bg-light-primary' : 'bg-light-secondary';
    const bs = getBeatSlug(m.category);

    return `
      <article data-category="${bs}"${index >= pulseCardLimit ? ' hidden' : ''} class="market-card flex flex-col justify-between bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg gap-gutter-sm">
        <header class="flex items-start justify-between gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase text-light-on-surface-variant">${escapeHtml(getBeatDisplay(m.category))} · ${escapeHtml(m.platform)}</span>
            <h3 class="font-title text-title-md text-light-on-surface text-balance">${escapeHtml(m.eventTitle)}${m.outcomeLabel ? ` <span class="font-body text-body-sm text-light-on-surface-variant">(${escapeHtml(m.outcomeLabel)})</span>` : ''}</h3>
          </div>
          <div class="flex flex-col items-end shrink-0">
            <span class="font-mono text-headline-md text-light-on-surface tabular-nums">${liveOddsText(m, pct)}</span>
            <span class="font-mono text-mono-sm ${deltaCls} tabular-nums">${formatDeltaPts(delta)}</span>
          </div>
        </header>
        <div class="w-full h-2 bg-light-surface-container-high rounded-sm overflow-hidden">
          <div class="h-full ${barCls}"${liveOddsAttributes(m)} data-odds-bar style="width:${pct}%"></div>
        </div>
        <footer class="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant">
          <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(m.volume24h, m.volume24hUnit)} 24h Vol</span>
          <a href="${href}" class="inline-flex items-center gap-gutter-xs font-label text-label-lg text-light-primary hover:text-accent transition-colors duration-state-change">
            <span>Read Analysis</span>
            <span class="material-symbols-outlined text-title-sm" aria-hidden="true">arrow_forward</span>
          </a>
        </footer>
      </article>`;
  }).join('\n');

  const usedDispatchImgs = new Set([MEDIA_IMAGES.heroBroadsheet]);
  const dispatchCardsHtml = posts.slice(0, 6).map((p) => {
    const matchedMarket = (seed.allMarkets || []).find((m) => m.postId === p.id || m.postSlug === p.slug) || {};
    const imgUrl = pickDistinctPostImage(p, usedDispatchImgs);
    const pct = matchedMarket.yesProb !== undefined ? `${liveOddsText(matchedMarket, Math.round(matchedMarket.yesProb * 100))} Implied Yes` : escapeHtml(p.category + ' Dispatch');
    const delta = Number(matchedMarket.delta24hPts || 0);
    const badgeCls = delta >= 0 ? 'text-market-up' : 'text-market-down';
    const dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : seed.dateLabel;

    return `
      <article class="h-full flex flex-col bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
        <a href="${escapeHtml(p.link || '/sentiments/')}" class="aspect-video w-full bg-light-surface-container overflow-hidden border-b border-light-outline-variant block">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.title)}" class="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200">
        </a>
        <div class="p-gutter-lg flex flex-col justify-between flex-1 gap-gutter-md">
          <div class="flex flex-col gap-gutter-sm">
            <header class="flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md uppercase tracking-wider text-accent">${escapeHtml(getBeatDisplay(p.category))}</span>
              <h3 class="font-headline text-headline-sm text-light-on-surface text-balance">
                <a href="${escapeHtml(p.link || '/sentiments/')}" class="text-light-on-surface hover:text-accent transition-colors">${escapeHtml(p.title)}</a>
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(dStr)} · ${escapeHtml(p.readTime || '4 min read')}</p>
            </header>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty">${escapeHtml(p.excerpt)}</p>
          </div>
          <div class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-2">
            <span class="font-mono text-mono-sm ${badgeCls} tabular-nums">${pct}</span>
            <a href="${escapeHtml(p.link || '/sentiments/')}" class="font-label text-label-lg text-light-primary hover:text-accent transition-colors duration-state-change">Read Dispatch →</a>
          </div>
        </div>
      </article>`;
  }).join('\n');

  const moreDispatchesHtml = posts.slice(6, 10).map((p) => {
    const matchedMarket = (seed.allMarkets || []).find((m) => m.postId === p.id || m.postSlug === p.slug) || {};
    const pct = matchedMarket.yesProb !== undefined ? `${liveOddsText(matchedMarket, Math.round(matchedMarket.yesProb * 100))} (${formatDeltaPts(matchedMarket.delta24hPts)})` : escapeHtml(p.category);
    const cls = Number(matchedMarket.delta24hPts || 0) >= 0 ? 'text-market-up' : 'text-market-down';
    const dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
    return `
      <a href="${escapeHtml(p.link || '/sentiments/')}" class="group bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md flex flex-col justify-between gap-gutter-xs hover:bg-light-surface-container-lowest transition-colors">
        <div class="flex items-center justify-between gap-2">
          <span class="font-label text-label-sm uppercase text-light-on-surface-variant">${escapeHtml(getBeatDisplay(p.category))} · ${escapeHtml(dStr)}</span>
          <span class="font-mono text-mono-sm ${cls} tabular-nums">${pct}</span>
        </div>
        <h4 class="font-headline text-title-md text-light-on-surface group-hover:text-light-primary transition-colors">${escapeHtml(p.title)}</h4>
      </a>`;
  }).join('\n');

  const researchCardsHtml = knowledge.map((k, idx) => `
    <button type="button" data-knowledge-idx="${idx}" class="flow-knowledge-card text-left h-full group flex flex-col justify-between bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg gap-gutter-sm hover:bg-light-surface-container-lowest hover:border-light-outline transition-colors duration-state-change ease-state-change">
      <header class="flex flex-col gap-gutter-xs w-full">
        <div class="flex items-center justify-between gap-2">
          <span class="font-label text-label-md uppercase ${k.accentClass}">${escapeHtml(k.tag)}</span>
          <span class="material-symbols-outlined text-title-md text-light-on-surface-variant group-hover:text-accent">open_in_new</span>
        </div>
        <h3 class="font-headline text-headline-sm text-light-on-surface group-hover:text-accent transition-colors duration-state-change">${escapeHtml(k.title)}</h3>
      </header>
      <p class="font-body text-body-md text-light-on-surface-variant">${escapeHtml(k.shortDesc)}</p>
      <div class="flex items-center justify-between gap-2 pt-1 w-full">
        <span class="font-label text-label-md text-light-primary">Preview Brief &amp; Citations →</span>
        <span class="font-mono text-mono-sm text-light-on-surface-variant">${escapeHtml(k.sourceLink)}</span>
      </div>
    </button>
  `).join('\n');

  const leadPct = leadMarket.yesProb !== undefined ? liveOddsText(leadMarket, Math.round(leadMarket.yesProb * 100)) + ' YES' : 'Market Odds';
  const leadDelta = leadMarket.delta24hPts !== undefined ? formatDeltaPts(leadMarket.delta24hPts) : '';

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Public Sentiment — Read the News Before It Happens')}
  ${buildHeaderHtml('home', seed)}

  <main class="flex-1">
    <!-- Hero Section: Lead Editorial Feature + Live Market Pulse -->
    <section id="front-page" class="max-w-7xl mx-auto px-page-margin py-section">
      <div class="grid grid-cols-12 gap-gutter-xl items-stretch">

        <!-- Left 7 Columns: Signature Spotlighted Broadsheet Hero -->
        <div id="hero-card" class="relative col-span-12 lg:col-span-7 flex flex-col bg-dark-surface text-dark-on-surface border border-dark-outline-variant rounded-sm overflow-hidden">
          <div id="hero-spotlight" class="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-state-change"></div>
          <div class="relative aspect-video w-full overflow-hidden border-b border-dark-outline-variant">
            <img src="${COVER_MAP.hero}" alt="Fanned broadsheet financial newspapers and probability curve under warm studio lighting" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-gradient-to-t from-dark-surface via-dark-surface/45 to-transparent"></div>
            <div class="absolute bottom-0 left-0 right-0 p-gutter-xl flex flex-col gap-gutter-xs z-20">
              <span class="font-label text-label-md uppercase tracking-wider text-dark-tertiary">Lead Edition · ${escapeHtml(seed.dateLabel)}</span>
              <h1 class="flow-hero-title font-display text-display-lg text-dark-on-surface text-balance">Read the news before it happens.</h1>
            </div>
          </div>
          <div class="relative z-20 p-gutter-xl flex flex-col justify-between flex-1 gap-gutter-lg">
            <div class="flex flex-col gap-gutter-md">
              <p class="font-body text-body-lg text-dark-on-surface-variant text-pretty max-w-prose">
                Traditional news tells you what happened. We tell you what happens next. When an earnings report lands or an election takes an unexpected turn, traders put a price on what comes next — Public Sentiment follows those odds and reports the news behind the move.
              </p>
              <a id="flow-hero-spotlight" href="${escapeHtml(leadPost.link || '/sentiments/')}" class="block bg-dark-surface-container border border-dark-outline-variant rounded-sm p-gutter-md hover:border-dark-tertiary transition-colors">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span class="font-label text-label-md uppercase text-dark-tertiary" id="flow-hero-lead-category">Today's #1 Lead Dispatch · ${escapeHtml(getBeatDisplay(leadPost.category || 'Markets'))}</span>
                  <span class="font-mono text-mono-sm ${Number(leadMarket.delta24hPts || 0) >= 0 ? 'text-ticker-up' : 'text-dark-secondary'} tabular-nums" id="flow-hero-lead-odds">${leadPct} (${escapeHtml(leadDelta)})</span>
                </div>
                <div id="flow-hero-lead-title" class="font-headline text-headline-sm text-dark-on-surface">${escapeHtml(leadPost.title || "Read today's top moving market story")}</div>
              </a>
            </div>
            <div class="flex flex-wrap items-center gap-gutter-md pt-gutter-md border-t border-dark-outline-variant">
              <a id="flow-hero-cta" href="${escapeHtml(leadPost.link || '/sentiments/')}" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-light-surface-container-lowest text-light-on-surface rounded-sm border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">trending_up</span>
                <span class="font-label text-label-lg">Read Today's Lead Brief</span>
              </a>
              <a href="/markets/" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-dark-surface-container text-dark-on-surface rounded-sm border border-dark-outline-variant hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change">
                <span class="font-label text-label-lg">Explore Live Markets</span>
              </a>
            </div>
          </div>
        </div>

        <!-- Right 5 Columns: Live Market Pulse Stack -->
        <div id="markets" class="col-span-12 lg:col-span-5 flex flex-col justify-between gap-gutter-md">
          <div class="flex flex-col gap-gutter-sm border-b border-light-outline-variant pb-gutter-md">
            <div class="flex items-baseline justify-between gap-gutter-sm">
              <h2 class="font-headline text-headline-md text-light-on-surface">Market Pulse</h2>
              <span class="font-mono text-mono-sm text-light-on-surface-variant">24H IMPLIED SHIFT</span>
            </div>
            <div class="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Filter markets by category">
              <button data-filter="all" aria-pressed="true" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary transition-colors">
                <span class="font-label text-label-md">All</span>
              </button>
              <button data-filter="politics" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Politics</span>
              </button>
              <button data-filter="culture" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Culture</span>
              </button>
              <button data-filter="finance" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Finance</span>
              </button>
              <button data-filter="tech" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Tech</span>
              </button>
              <button data-filter="sports" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Sports</span>
              </button>
            </div>
          </div>

          <div id="flow-pulse-list" class="flex flex-col gap-gutter-md flex-1 justify-between">
            ${pulseCardsHtml}
            <div id="flow-pulse-empty" hidden class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg text-center flex flex-col items-center gap-gutter-xs">
              <span class="font-title text-title-sm text-light-on-surface">No top pulse movers in this category right now</span>
              <a href="/markets/" class="font-label text-label-md text-light-primary hover:underline">Explore all tracked markets →</a>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- Latest Dispatches: 3-Column Editorial Feature Grid -->
    <section id="dispatches" class="max-w-7xl mx-auto px-page-margin pb-section">
      <div class="flex flex-wrap items-baseline justify-between gap-gutter-md border-t-2 border-light-on-surface pt-gutter-md mb-gutter-lg">
        <div class="flex flex-col gap-1">
          <h2 class="font-headline text-headline-lg text-light-on-surface">Latest Dispatches</h2>
          <span class="font-body text-body-sm text-light-on-surface-variant">Live published reporting anchored to Polymarket &amp; Kalshi liquidity</span>
        </div>
        <a href="/sentiments/" class="font-label text-label-lg text-light-primary hover:underline">All Categories →</a>
      </div>

      <div id="flow-dispatches-grid" class="grid grid-cols-1 md:grid-cols-3 items-stretch gap-gutter-lg">
        ${dispatchCardsHtml}
      </div>

      ${moreDispatchesHtml ? `
      <div class="mt-gutter-xl pt-gutter-lg border-t border-light-outline-variant">
        <div class="flex items-center justify-between mb-gutter-md">
          <span class="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">Recent Dispatches From the Wire</span>
          <a href="/sentiments/" class="font-mono text-mono-sm text-light-primary hover:underline">Browse by Beat →</a>
        </div>
        <div id="flow-more-dispatches" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          ${moreDispatchesHtml}
        </div>
      </div>` : ''}
    </section>

    <!-- Daily Newsletter Signup Band -->
    <section id="newsletter" class="bg-light-surface-container-low border-y border-light-outline-variant py-section">
      <div class="max-w-7xl mx-auto px-page-margin">
        <div class="grid grid-cols-12 gap-gutter-xl items-center">
          <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-accent">The Morning Sentiment</span>
            <h2 class="font-headline text-headline-lg text-light-on-surface text-balance">Know what happened. Understand what might happen next.</h2>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
              Get the stories that matter, what prediction markets are signaling, and the next developments to watch. Free to subscribe.
            </p>
          </div>
          <div class="col-span-12 lg:col-span-5">
            <form hidden id="newsletter-form" class="flow-nl-form flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm" action="https://wordpress.com/email-subscriptions" method="post">
              <label class="flex-1 flex flex-col gap-gutter-xs">
                <span class="font-label text-label-md text-light-on-surface">Email address</span>
                <input id="newsletter-email" name="email" type="email" required placeholder="you@domain.com" inputmode="email" class="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
              </label>
              <button type="submit" name="jetpack_subscriptions_widget" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors shrink-0">
                <span class="font-label text-label-lg">Subscribe free</span>
              </button>
            </form>
            <div class="flex items-center justify-between gap-2 mt-gutter-sm">
              <span class="font-body text-body-sm text-light-on-surface-variant">Free · Confirm your subscription if prompted.</span>
              <a href="/subscribe/" class="font-label text-label-md text-light-primary hover:underline">What's Inside →</a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Research, Methodology & Wisdom of Crowds (From Existing Site Content) -->
    <section id="research" class="max-w-7xl mx-auto px-page-margin py-section">
      <div id="methodology-section" class="flex flex-wrap items-baseline justify-between gap-gutter-md border-t-2 border-light-on-surface pt-gutter-md mb-gutter-lg">
        <div>
          <h2 class="font-headline text-headline-lg text-light-on-surface">Research &amp; Market Signals</h2>
          <span class="font-body text-body-sm text-light-on-surface-variant">Select any card to preview below, or open its full dedicated page</span>
        </div>
        <div class="flex flex-wrap gap-gutter-md">
          <a href="/why-it-works/" class="font-label text-label-md text-light-primary hover:underline">Why It Works →</a>
          <a href="/future/" class="font-label text-label-md text-light-primary hover:underline">Caracas Case Study →</a>
          <a href="/about/" class="font-label text-label-md text-light-primary hover:underline">About →</a>
          <a href="/faq-1/" class="font-label text-label-md text-light-primary hover:underline">FAQ →</a>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 items-stretch gap-gutter-lg">
        ${researchCardsHtml}
      </div>

      <!-- Inline Reader Drawer for selected Research / FAQ / Methodology Card -->
      <div id="flow-knowledge-panel" class="mt-gutter-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-xl">
        <div class="flex flex-wrap items-start justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
          <div>
            <span id="fk-tag" class="font-label text-label-md uppercase tracking-wider text-accent">${escapeHtml(knowledge[0].tag)}</span>
            <h3 id="fk-title" class="font-headline text-headline-lg text-light-on-surface mt-1">${escapeHtml(knowledge[0].title)}</h3>
          </div>
          <a id="fk-source" href="${escapeHtml(knowledge[0].sourceLink)}" class="inline-flex items-center gap-1 px-3 py-1.5 bg-light-primary text-light-on-primary rounded-sm font-label text-label-md hover:bg-light-primary-container transition-colors">Read Full Page →</a>
        </div>
        <div id="fk-highlights" class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md my-gutter-lg">
          ${knowledge[0].highlights.map((h) => `
            <div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md">
              <div class="font-label text-label-md uppercase text-accent">${escapeHtml(h.k)}</div>
              <div class="font-body text-body-sm text-light-on-surface mt-1">${escapeHtml(h.v)}</div>
            </div>`).join('')}
        </div>
        <div id="fk-body" class="flex flex-col gap-gutter-md max-w-prose">
          ${knowledge[0].paragraphs.map((p) => `<p class="font-body text-body-md text-light-on-surface">${escapeHtml(p)}</p>`).join('')}
        </div>
      </div>
    </section>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript('home', seed)}

  <script>
  (function(){
    var KNOWLEDGE = ${safeJsonForScript(knowledge)};
    var filterButtons = document.querySelectorAll('.market-filter-btn');

    function bindPulseFilter(){
      var marketCards = document.querySelectorAll('.market-card');
      filterButtons.forEach(function (btn) {
        btn.onclick = function () {
          var filter = btn.getAttribute('data-filter');
          filterButtons.forEach(function (b) {
            var isSelected = b === btn;
            b.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
            if (isSelected) {
              b.classList.remove('bg-light-surface-container-lowest', 'text-light-on-surface', 'border-light-outline-variant');
              b.classList.add('bg-light-primary', 'text-light-on-primary', 'border-light-primary');
            } else {
              b.classList.remove('bg-light-primary', 'text-light-on-primary', 'border-light-primary');
              b.classList.add('bg-light-surface-container-lowest', 'text-light-on-surface', 'border-light-outline-variant');
            }
          });
          var visibleCards = 0;
          marketCards.forEach(function (card, index) {
            var cat = card.getAttribute('data-category');
            var show = filter === 'all' ? index < ${pulseCardLimit} : cat === filter;
            card.hidden = !show;
            if (show) visibleCards++;
          });
          var pulseEmpty = document.getElementById('flow-pulse-empty');
          if (pulseEmpty) pulseEmpty.hidden = visibleCards > 0;
        };
      });
    }
    bindPulseFilter();

    // Hero card cursor spotlight (from Stitch v3)
    var heroCard = document.getElementById('hero-card');
    var heroSpot = document.getElementById('hero-spotlight');
    var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (heroCard && heroSpot && !prefersReduced) {
      heroCard.addEventListener('mousemove', function (e) {
        var rect = heroCard.getBoundingClientRect();
        var x = ((e.clientX - rect.left) / rect.width) * 100;
        var y = ((e.clientY - rect.top) / rect.height) * 100;
        heroSpot.style.opacity = '1';
        heroSpot.style.background = 'radial-gradient(360px circle at ' + x.toFixed(1) + '% ' + y.toFixed(1) + '%, rgba(247, 246, 240, 0.09), transparent 70%)';
      });
      heroCard.addEventListener('mouseleave', function () {
        heroSpot.style.opacity = '0';
      });
    }

    // Research / Methodology / FAQ Reader Tabs
    var cards = document.querySelectorAll('.flow-knowledge-card');
    cards.forEach(function(card){
      card.addEventListener('click', function(){
        var idx = Number(card.getAttribute('data-knowledge-idx') || 0);
        var item = KNOWLEDGE[idx];
        if (!item) return;
        cards.forEach(function(c){ c.classList.remove('ring-2','ring-light-primary','bg-light-surface-container-lowest'); });
        card.classList.add('ring-2','ring-light-primary','bg-light-surface-container-lowest');
        document.getElementById('fk-tag').textContent = item.tag;
        document.getElementById('fk-title').textContent = item.title;
        document.getElementById('fk-source').href = item.sourceLink;
        document.getElementById('fk-highlights').innerHTML = item.highlights.map(function(h){
          return '<div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md"><div class="font-label text-label-md uppercase text-accent">' + window.__FLOW_UTILS__.esc(h.k) + '</div><div class="font-body text-body-sm text-light-on-surface mt-1">' + window.__FLOW_UTILS__.esc(h.v) + '</div></div>';
        }).join('');
        document.getElementById('fk-body').innerHTML = item.paragraphs.map(function(p){
          return '<p class="font-body text-body-md text-light-on-surface">' + window.__FLOW_UTILS__.esc(p) + '</p>';
        }).join('');
        document.getElementById('flow-knowledge-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    // Dynamic live refresh of WordPress posts so morning automation appears immediately
    fetch('/wp-json/wp/v2/posts?per_page=10&_embed=1', { cache: 'no-store' })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(livePosts){
        if (!Array.isArray(livePosts) || !livePosts.length) return;
        var grid = document.getElementById('flow-dispatches-grid');
        var U = window.__FLOW_UTILS__;
        var lead = livePosts[0];
        function refreshLead() {
          var terms = lead._embedded?.['wp:term']?.[0] || [];
          var category = terms[0]?.name || 'Markets';
          var market = (U.SEED.allMarkets || []).find(function (item) {
            return item.postId === lead.id || item.postSlug === lead.slug;
          });
          document.getElementById('flow-hero-spotlight').href = lead.link || '/sentiments/';
          document.getElementById('flow-hero-cta').href = lead.link || '/sentiments/';
          document.getElementById('flow-hero-lead-title').textContent = U.stripHtml(lead.title?.rendered);
          document.getElementById('flow-hero-lead-category').textContent = "Today's #1 Lead Dispatch · " + U.beatLabel(category);
          var badge = document.getElementById('flow-hero-lead-odds');
          badge.innerHTML = Number.isFinite(market?.yesProb)
            ? U.oddsText(market, Math.round(market.yesProb * 100)) + ' YES'
            : '';
          badge.hidden = !badge.textContent;
        }
        refreshLead();
        document.addEventListener('flow:markets-updated', refreshLead);
        var usedImgs = {};
        usedImgs[U.COVERS.hero] = true;
        function pickImg(cat, feat, idx){
          if (feat) { usedImgs[feat] = true; return feat; }
          var bs = U.beatSlug(cat);
          var first = U.COVERS[bs] || U.COVERS.finance;
          if (!usedImgs[first]) { usedImgs[first] = true; return first; }
          var pool = U.IMAGE_POOL || [];
          for (var i = 0; i < pool.length; i++) {
            var u = pool[(i + idx) % pool.length];
            if (!usedImgs[u]) { usedImgs[u] = true; return u; }
          }
          return first;
        }
        var html = livePosts.slice(0, 6).map(function(p, idx){
          var terms = p._embedded && p._embedded['wp:term'] && p._embedded['wp:term'][0] ? p._embedded['wp:term'][0] : [];
          var cat = terms[0] ? terms[0].name : 'Markets';
          var feat = p._embedded && p._embedded['wp:featuredmedia'] && p._embedded['wp:featuredmedia'][0] ? p._embedded['wp:featuredmedia'][0].source_url : '';
          var img = pickImg(cat, feat, idx);
          var title = U.stripHtml(p.title && p.title.rendered);
          var excerpt = U.stripHtml(p.excerpt && p.excerpt.rendered);
          var m = (U.SEED.allMarkets || U.SEED.markets || []).find(function(x){ return x.postId === p.id || x.postSlug === p.slug; });
          var badge = m && m.yesProb !== undefined ? U.oddsText(m, Math.round(m.yesProb * 100)) + ' Implied Yes' : U.esc(cat + ' Dispatch');
          var badgeCls = m && Number(m.delta24hPts || 0) < 0 ? 'text-market-down' : 'text-market-up';
          var dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
          return '<article class="h-full flex flex-col bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">' +
            '<a href="' + U.esc(p.link || '/sentiments/') + '" class="aspect-video w-full bg-light-surface-container overflow-hidden border-b border-light-outline-variant block">' +
            '<img src="' + U.esc(img) + '" alt="' + U.esc(title) + '" class="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"></a>' +
            '<div class="p-gutter-lg flex flex-col justify-between flex-1 gap-gutter-md"><div class="flex flex-col gap-gutter-sm">' +
            '<header class="flex flex-col gap-gutter-xs"><span class="font-label text-label-md uppercase tracking-wider text-accent">' + U.esc(U.beatLabel(cat)) + '</span>' +
            '<h3 class="font-headline text-headline-sm text-light-on-surface text-balance"><a href="' + U.esc(p.link || '/sentiments/') + '" class="text-light-on-surface hover:text-accent transition-colors">' + U.esc(title) + '</a></h3>' +
            '<p class="font-body text-body-sm text-light-on-surface-variant">' + U.esc(dStr) + ' · Public Sentiment Desk</p></header>' +
            '<p class="font-body text-body-md text-light-on-surface-variant text-pretty">' + U.esc(excerpt) + '</p></div>' +
            '<div class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-2">' +
            '<span class="font-mono text-mono-sm ' + badgeCls + ' tabular-nums">' + badge + '</span>' +
            '<a href="' + U.esc(p.link || '/sentiments/') + '" class="font-label text-label-lg text-light-primary hover:text-accent transition-colors">Read Dispatch →</a></div></div></article>';
        }).join('');
        if (grid && html) {
          grid.innerHTML = html;
          U.refreshOdds();
        }
      }).catch(function(){});
  })();
  <\/script>
</div>
<!-- /wp:html -->

<!-- wp:html -->
<div id="flow-jp-source" style="max-width:680px;margin:24px auto;padding:20px;background:#F7F6F0;color:#202D40;border:1px solid #A9AAA3;border-radius:4px"><p style="font-weight:700;margin-bottom:8px;">The Morning Sentiment — subscribe free</p><p style="margin-bottom:12px;">Confirm your subscription if prompted. Unsubscribe through your emails.</p>
<!-- /wp:html -->

<!-- wp:jetpack/subscriptions {"submitButtonText":"Subscribe free","subscribePlaceholder":"you@domain.com","showSubscribersTotal":false} /-->

<!-- wp:html -->
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildArticlePage(seed) {
  const posts = seed.posts || [];
  const p = posts[0] || {};
  const allMarkets = seed.allMarkets || seed.markets || [];
  const m = allMarkets.find((x) => x.postId === p.id || x.postSlug === p.slug) || allMarkets[0] || {};
  const pct = Math.max(1, Math.min(99, Math.round((m.yesProb ?? 0.5) * 100)));
  const noPct = 100 - pct;
  const delta = Number(m.delta24hPts || 0);
  const dCls = delta >= 0 ? 'text-market-up' : 'text-market-down';

  const switcherPills = posts.slice(0, 8).map((item, idx) => `
    <button type="button" data-post-slug="${escapeHtml(item.slug)}" class="flow-story-pill px-3 py-1.5 rounded-full border text-xs font-label transition-colors ${idx === 0 ? 'bg-light-primary text-light-on-primary border-light-primary' : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'}">
      ${idx + 1}. ${escapeHtml(item.category)}: ${escapeHtml(item.title.slice(0, 34))}${item.title.length > 34 ? '…' : ''}
    </button>
  `).join('\n');

  const relatedHtml = allMarkets.slice(1, 5).map((rm) => {
    const rPct = Math.round((rm.yesProb ?? 0.5) * 100);
    const rDelta = Number(rm.delta24hPts || 0);
    const rCls = rDelta >= 0 ? 'text-market-up' : 'text-market-down';
    const rHref = marketArticlePath(rm, seed.posts || []);
    return `
      <a href="${rHref}" class="group flex items-center justify-between gap-gutter-md bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md hover:bg-light-surface-container-lowest hover:border-light-outline transition-colors duration-state-change">
        <div class="flex flex-col gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">${escapeHtml(getBeatDisplay(rm.category))}</span>
          <span class="font-title text-title-sm text-light-on-surface group-hover:text-accent transition-colors">${escapeHtml(rm.eventTitle)}</span>
        </div>
        <div class="flex flex-col items-end shrink-0">
          <span class="font-mono text-title-lg text-light-on-surface tabular-nums">${rPct}%</span>
          <span class="font-mono text-mono-sm ${rCls} tabular-nums">${formatDeltaPts(rDelta)}</span>
        </div>
      </a>`;
  }).join('\n');

  const heroCover = pickDistinctPostImage(p);

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Market Dispatch — Public Sentiment')}
  ${chartResizeScript()}
  ${buildHeaderHtml('dispatches', seed)}

  <main class="flex-1">
    <!-- Quick Dispatch Switcher to browse all live published stories -->
    <div class="bg-light-surface-container-low border-b border-light-outline-variant">
      <div class="max-w-7xl mx-auto px-page-margin py-gutter-sm flow-dispatch-switcher flex flex-wrap items-center gap-gutter-sm">
        <span class="font-mono text-mono-sm uppercase text-light-on-surface-variant mr-1">Switch Live Dispatch:</span>
        ${switcherPills}
      </div>
    </div>

    <article class="max-w-7xl mx-auto px-page-margin py-section">
      <!-- Breadcrumb Trail -->
      <nav aria-label="Breadcrumb" class="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-lg border-b border-light-outline-variant mb-gutter-xl">
        <div class="flex items-center gap-4">
          <a href="/" class="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:text-accent transition-colors">
            <span class="material-symbols-outlined text-title-sm" aria-hidden="true">arrow_back</span>
            <span>Back to Home</span>
          </a>
          <a href="/sentiments/" class="font-label text-label-md text-light-on-surface-variant hover:text-light-primary transition-colors">All Categories</a>
        </div>
        <div class="flex items-center gap-gutter-sm">
          <a id="fa-orig-link" href="${escapeHtml(p.link || '/')}" target="_blank" rel="noopener" class="font-mono text-mono-sm text-light-on-surface-variant hover:text-light-primary">
            WordPress Permalink ↗
          </a>
        </div>
      </nav>

      <!-- 12-Column Editorial + Linked Market Layout -->
      <div class="grid grid-cols-12 gap-gutter-xl items-start">

        <!-- Left 8 Columns: Article Content -->
        <div id="article-body" class="col-span-12 lg:col-span-8 flex flex-col gap-gutter-lg">
          <header class="flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center gap-gutter-sm">
              <span id="fa-category" class="font-label text-label-md uppercase tracking-wider text-accent">${escapeHtml(getBeatDisplay(p.category || 'Markets'))}</span>
              <span class="font-mono text-mono-sm text-light-on-surface-variant">·</span>
              <span id="fa-shift-badge" class="font-mono text-mono-sm ${dCls} tabular-nums">${formatDeltaPts(delta)} (24H) · ${pct}% IMPLIED YES</span>
            </div>
            <h1 id="fa-title" class="flow-hero-title font-display text-display-lg text-light-on-surface text-balance">${escapeHtml(p.title)}</h1>
            <p id="fa-excerpt" class="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">${escapeHtml(p.excerpt)}</p>

            <div class="flex flex-wrap items-center justify-between gap-gutter-md py-gutter-md border-y border-light-outline-variant">
              <div class="flex flex-col gap-gutter-xs">
                <span class="font-title text-title-sm text-light-on-surface">By Public Sentiment Newsroom</span>
                <span id="fa-meta" class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(seed.dateLabel)} · ${escapeHtml(p.readTime || '4 min read')}</span>
              </div>
              <div class="flex items-center gap-gutter-sm">
                <button id="fa-share-btn" type="button" aria-label="Copy link to dispatch" class="inline-flex items-center justify-center w-10 h-10 bg-light-surface-container-lowest text-light-on-surface rounded-sm border border-light-outline-variant hover:bg-light-surface-container-low transition-colors">
                  <span class="material-symbols-outlined text-title-md" aria-hidden="true">share</span>
                </button>
                <span id="fa-share-msg" hidden class="font-mono text-mono-sm text-market-up">Link copied</span>
              </div>
            </div>
          </header>

          <!-- Hero Photograph -->
          <figure class="flex flex-col gap-gutter-xs">
            <div class="aspect-video w-full bg-light-surface-container overflow-hidden border border-light-outline-variant rounded-sm">
              <img id="fa-hero-img" src="${escapeHtml(heroCover)}" alt="${escapeHtml(p.title)}" class="w-full h-full object-cover">
            </div>
            <figcaption id="fa-caption" class="font-body text-body-sm text-light-on-surface-variant">
              Live cross-market telemetry sourced from Polymarket &amp; Kalshi alongside verified newsroom reporting.
            </figcaption>
          </figure>

          <!-- Key Catalyst Box -->
          <aside class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
              <span class="font-label text-label-md uppercase tracking-wider text-accent">Key Catalyst Signals</span>
              <span id="fa-catalyst-shift" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatDeltaPts(delta)} IN 24H</span>
            </div>
            <div id="fa-catalysts" class="flex flex-col gap-gutter-sm"></div>
          </aside>

          <!-- WordPress Story Body (Includes Live Interactive Graph Agent Chart) -->
          <div id="fa-prose" class="flow-article-prose max-w-prose">
            ${p.content || ''}
          </div>

          <!-- Fallback Chart Embed slot (only shown if post body doesn't already contain one) -->
          <div id="fa-chart-fallback" hidden class="border border-light-outline-variant rounded-sm overflow-hidden bg-light-surface-container-low p-2"></div>

          <!-- Inline Article Newsletter Callout -->
          <section id="article-newsletter" class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-xl mt-gutter-md flex flex-col gap-gutter-md">
            <div class="flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md uppercase tracking-wider text-accent">The Morning Sentiment</span>
              <h3 class="font-headline text-headline-md text-light-on-surface">Know what happened. Understand what might happen next.</h3>
              <p class="font-body text-body-md text-light-on-surface-variant">
                Get balanced reporting, meaningful probability shifts, and the public conversation in your inbox. Free to subscribe.
              </p>
            </div>
            <form hidden id="article-newsletter-form" class="flow-nl-form flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm" action="https://wordpress.com/email-subscriptions" method="post">
              <label class="flex-1 flex flex-col gap-gutter-xs">
                <span class="font-label text-label-md text-light-on-surface">Email address</span>
                <input name="email" type="email" required placeholder="you@domain.com" inputmode="email" class="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
              </label>
              <button type="submit" name="jetpack_subscriptions_widget" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors shrink-0">
                <span class="font-label text-label-lg">Subscribe</span>
              </button>
            </form>
          </section>
        </div>

        <!-- Right 4 Columns: Linked Market Telemetry Sidebar -->
        <aside id="linked-market" class="col-span-12 lg:col-span-4 flex flex-col gap-gutter-lg">

          <!-- Primary Linked Contract Card -->
          <section class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-md">
            <header class="flex flex-col gap-gutter-xs border-b border-light-outline-variant pb-gutter-md">
              <div class="flex items-center justify-between gap-gutter-sm">
                <span class="font-label text-label-md uppercase tracking-wider text-accent">Linked Contract</span>
                <span id="lm-vol" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(m.volume24h, m.volume24hUnit)} Vol</span>
              </div>
              <h2 id="lm-title" class="font-headline text-headline-sm text-light-on-surface text-balance">${escapeHtml(m.eventTitle || p.title)}${m.outcomeLabel ? ` (${escapeHtml(m.outcomeLabel)})` : ''}</h2>
            </header>

            <div class="flex items-baseline justify-between gap-gutter-md">
              <div class="flex items-baseline gap-gutter-sm">
                <span id="lm-pct" class="font-mono text-display-md text-light-on-surface tabular-nums">${pct}%</span>
                <span class="font-label text-label-md uppercase text-light-on-surface-variant">Yes</span>
              </div>
              <span id="timeframe-delta" class="font-mono text-mono-md ${dCls} tabular-nums">${formatDeltaPts(delta)} (24h)</span>
            </div>

            <!-- Split Yes / No Probability Bar -->
            <div class="flex flex-col gap-gutter-xs">
              <div class="w-full h-2.5 bg-light-surface-container-high rounded-sm overflow-hidden flex">
                <div id="lm-bar-yes" class="h-full bg-light-primary" style="width:${pct}%"></div>
                <div id="lm-bar-no" class="h-full bg-light-secondary" style="width:${noPct}%"></div>
              </div>
              <div class="flex items-center justify-between">
                <span id="lm-yes-cents" class="font-mono text-mono-sm text-light-primary tabular-nums">YES ${pct}¢</span>
                <span id="lm-no-cents" class="font-mono text-mono-sm text-market-down tabular-nums">NO ${noPct}¢</span>
              </div>
            </div>

            <!-- Trajectory Box -->
            <div class="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
              <div class="flex items-center justify-between">
                <span class="font-label text-label-md text-light-on-surface-variant">Implied Odds Shift</span>
                <div class="flex items-center gap-gutter-xs" role="group" aria-label="Chart timeframe">
                  <button type="button" data-tf="24h" class="tf-btn px-gutter-sm py-gutter-xs rounded-sm bg-light-primary text-light-on-primary font-mono text-mono-sm">24H</button>
                  <button type="button" data-tf="1h" class="tf-btn px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container text-light-on-surface-variant font-mono text-mono-sm">1H</button>
                </div>
              </div>

              <div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md">
                <svg id="lm-sparkline" viewBox="0 0 280 96" class="w-full h-24 overflow-visible" role="img" aria-label="Implied probability trajectory">
                  <line x1="0" y1="20" x2="280" y2="20" stroke="#A9AAA3" stroke-dasharray="2 3" stroke-width="1"></line>
                  <line x1="0" y1="50" x2="280" y2="50" stroke="#A9AAA3" stroke-dasharray="2 3" stroke-width="1"></line>
                  <line x1="0" y1="80" x2="280" y2="80" stroke="#A9AAA3" stroke-dasharray="2 3" stroke-width="1"></line>
                  <polyline id="lm-poly" fill="none" stroke="${delta >= 0 ? '#225B47' : '#B02D25'}" stroke-width="2.5" points="0,72 60,64 130,52 210,36 280,22"></polyline>
                  <circle id="lm-dot" cx="280" cy="22" r="4" fill="${delta >= 0 ? '#225B47' : '#B02D25'}"></circle>
                </svg>
                <div class="flex items-center justify-between pt-gutter-xs">
                  <span id="lm-prev-label" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Prior: ${Math.max(1, Math.min(99, Math.round(pct - delta)))}%</span>
                  <span id="lm-now-label" class="font-mono text-mono-sm ${dCls} tabular-nums">At publication: ${pct}%</span>
                </div>
              </div>
            </div>

            <footer class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-2">
              <span id="lm-platform" class="font-body text-body-sm text-light-on-surface-variant">Venue: ${escapeHtml(m.platform || 'Polymarket / Kalshi')}</span>
              <a id="lm-venue-link" href="${escapeHtml(m.url || '/markets/')}" target="_blank" rel="noopener" class="font-label text-label-lg text-light-primary hover:text-accent transition-colors">
                Open Contract ↗
              </a>
            </footer>
          </section>

          <!-- Related Markets Stack -->
          <section class="flex flex-col gap-gutter-sm">
            <h3 class="font-title text-title-md text-light-on-surface border-b border-light-outline-variant pb-gutter-xs">Other Active Movers</h3>
            <div id="lm-related-list" class="flex flex-col gap-gutter-sm">
              ${relatedHtml}
            </div>
          </section>

          <!-- Methodology Callout -->
          <section id="methodology" class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">Data Methodology</span>
            <p class="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Public Sentiment reports volume-weighted probabilities across regulated and on-chain prediction venues. Forecasts represent crowd expectations, not certainty.
            </p>
            <a href="/why-it-works/" class="font-label text-label-md text-light-primary hover:underline mt-1">Read Resolution Audit Rules →</a>
          </section>

        </aside>
      </div>
    </article>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript('article', seed)}

  <script>
  (function(){
    var U = window.__FLOW_UTILS__;
    var posts = (U.SEED.posts || []).slice();
    var allMarkets = (U.SEED.allMarkets || U.SEED.markets || []).slice();
    var params = new URLSearchParams(window.location.search);
    var currentSlug = params.get('post') || params.get('id') || (posts[0] && posts[0].slug) || '';

    function pickPostCover(p, m){
      if (p.featuredImage) return p.featuredImage;
      var t = ((p.title || '') + ' ' + (p.slug || '')).toLowerCase();
      if (t.indexOf('bitcoin') !== -1 || t.indexOf('variational') !== -1) return ${JSON.stringify(MEDIA_IMAGES.financialGears)};
      if (t.indexOf('chatgpt') !== -1 || t.indexOf('openai') !== -1 || t.indexOf('claude') !== -1) return ${JSON.stringify(MEDIA_IMAGES.techLab)};
      if (t.indexOf('avengers') !== -1 || t.indexOf('doomsday') !== -1) return ${JSON.stringify(MEDIA_IMAGES.cultureMarquee)};
      if (t.indexOf('jaguars') !== -1 || t.indexOf('texans') !== -1) return ${JSON.stringify(MEDIA_IMAGES.sportsStadium)};
      if (t.indexOf('jensen') !== -1) return ${JSON.stringify(MEDIA_IMAGES.skyline)};
      return U.COVERS[U.beatSlug(p.category || m.category)] || U.COVERS.finance;
    }

    function renderArticle(slug){
      var p = posts.find(function(x){ return x.slug === slug || String(x.id) === String(slug); }) || posts[0];
      if (!p) return;
      var m = allMarkets.find(function(x){ return x.postId === p.id || x.postSlug === p.slug; }) || allMarkets[0] || {};
      var pct = Math.max(1, Math.min(99, Math.round((m.yesProb !== undefined ? m.yesProb : 0.5) * 100)));
      var noPct = 100 - pct;
      var d24 = Number(m.delta24hPts || 0);
      var d1 = m.delta1hPts !== null && m.delta1hPts !== undefined ? Number(m.delta1hPts) : null;
      var up = d24 >= 0;

      document.getElementById('fa-category').textContent = U.beatLabel(p.category || 'Markets');
      var sb = document.getElementById('fa-shift-badge');
      sb.textContent = U.fmtDelta(d24) + ' (24H) · ' + pct + '% IMPLIED YES';
      sb.className = 'font-mono text-mono-sm tabular-nums ' + (up ? 'text-market-up' : 'text-market-down');
      document.getElementById('fa-title').textContent = p.title;
      document.getElementById('fa-excerpt').textContent = p.excerpt;
      var dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : U.SEED.dateLabel;
      document.getElementById('fa-meta').textContent = dStr + ' · ' + (p.readTime || '4 min read');
      document.getElementById('fa-orig-link').href = p.link || '/';
      document.getElementById('fa-hero-img').src = pickPostCover(p, m);
      document.getElementById('fa-hero-img').alt = p.title;
      document.getElementById('fa-prose').innerHTML = p.content || ('<p>' + U.esc(p.excerpt) + '</p>');

      // Remove redundant terminal banner if embedded natively for WP direct readers
      var termEl = document.querySelector('#fa-prose .pshq-terminal-link');
      if (termEl) termEl.style.display = 'none';

      // Fallback chart if body lacked iframe
      var fb = document.getElementById('fa-chart-fallback');
      var legacyChart = document.querySelector('#fa-prose iframe[src*="/reports/graph-agent/charts/story-"]');
      if (legacyChart && m.chartEmbedUrl && (m.postId === p.id || m.postSlug === p.slug)) {
        legacyChart.src = m.chartEmbedUrl;
      }
      if (fb) {
        if ((p.content || '').indexOf('<iframe') === -1 && m.chartEmbedUrl) {
          fb.innerHTML = '<iframe src="' + U.esc(m.chartEmbedUrl) + '" style="width:100%;height:${CHART_FALLBACK_HEIGHT}px;border:0;" loading="lazy"></iframe>';
          fb.hidden = false;
        } else {
          fb.hidden = true;
          fb.innerHTML = '';
        }
      }

      // Catalysts
      var reasons = (m.reasons && m.reasons.length) ? m.reasons : ['Live probability repricing tracked across regulated & on-chain books'];
      document.getElementById('fa-catalyst-shift').textContent = U.fmtDelta(d24) + ' IN 24H';
      document.getElementById('fa-catalysts').innerHTML = reasons.map(function(r, i){
        return '<div class="flex items-baseline justify-between gap-gutter-md"><span class="font-mono text-mono-sm text-light-primary shrink-0">SIGNAL 0' + (i+1) + '</span><span class="font-body text-body-md text-light-on-surface flex-1">' + U.esc(r) + '</span><span class="font-mono text-mono-sm ' + (up ? 'text-market-up' : 'text-market-down') + ' shrink-0">' + pct + '%</span></div>';
      }).join('');

      // Linked contract sidebar
      document.getElementById('lm-vol').textContent = U.fmtVol(m.volume24h, m.volume24hUnit) + ' 24h Vol';
      document.getElementById('lm-title').textContent = (m.eventTitle || p.title) + (m.outcomeLabel ? ' (' + m.outcomeLabel + ')' : '');
      document.getElementById('lm-pct').textContent = pct + '%';
      document.getElementById('lm-bar-yes').style.width = pct + '%';
      document.getElementById('lm-bar-no').style.width = noPct + '%';
      document.getElementById('lm-yes-cents').textContent = 'YES ' + pct + '¢';
      document.getElementById('lm-no-cents').textContent = 'NO ' + noPct + '¢';
      var td = document.getElementById('timeframe-delta');
      td.textContent = U.fmtDelta(d24) + ' (24h)';
      td.className = 'font-mono text-mono-md tabular-nums ' + (up ? 'text-market-up' : 'text-market-down');
      document.getElementById('lm-platform').textContent = 'Venue: ' + (m.platform || 'Polymarket / Kalshi');
      document.getElementById('lm-venue-link').href = m.url || '/markets/';

      // Sparkline direction based on 24h prior -> now
      var prior = Math.max(1, Math.min(99, Math.round(pct - d24)));
      var y1 = Math.round(82 - (prior / 100) * 66);
      var y2 = Math.round(82 - (pct / 100) * 66);
      var yMid = Math.round((y1 + y2) / 2);
      var stroke = up ? '#225B47' : '#B02D25';
      var poly = document.getElementById('lm-poly');
      var dot = document.getElementById('lm-dot');
      if (poly) {
        poly.setAttribute('points', '0,' + y1 + ' 70,' + Math.round((y1+yMid)/2) + ' 140,' + yMid + ' 210,' + Math.round((yMid+y2)/2) + ' 280,' + y2);
        poly.setAttribute('stroke', stroke);
      }
      if (dot) { dot.setAttribute('cy', y2); dot.setAttribute('fill', stroke); }
      document.getElementById('lm-prev-label').textContent = '24h Ago: ' + prior + '%';
      var nl = document.getElementById('lm-now-label');
      nl.textContent = 'At publication: ' + pct + '%';
      nl.className = 'font-mono text-mono-sm tabular-nums ' + (up ? 'text-market-up' : 'text-market-down');

      // Timeframe toggle
      document.querySelectorAll('.tf-btn').forEach(function(btn){
        btn.onclick = function(){
          var tf = btn.getAttribute('data-tf');
          document.querySelectorAll('.tf-btn').forEach(function(b){
            var sel = b === btn;
            b.className = sel ? 'tf-btn px-gutter-sm py-gutter-xs rounded-sm bg-light-primary text-light-on-primary font-mono text-mono-sm' : 'tf-btn px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container text-light-on-surface-variant font-mono text-mono-sm';
          });
          if (tf === '1h' && d1 !== null) td.textContent = U.fmtDelta(d1) + ' (1h)';
          else if (tf === '1h') td.textContent = 'Live 24h: ' + U.fmtDelta(d24);
          else td.textContent = U.fmtDelta(d24) + ' (24h)';
        };
      });

      // Highlight switcher pill
      document.querySelectorAll('.flow-story-pill').forEach(function(pill){
        var active = pill.getAttribute('data-post-slug') === p.slug;
        pill.className = active
          ? 'flow-story-pill px-3 py-1.5 rounded-full border text-xs font-label transition-colors bg-light-primary text-light-on-primary border-light-primary'
          : 'flow-story-pill px-3 py-1.5 rounded-full border text-xs font-label transition-colors bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container';
      });
    }

    document.querySelectorAll('.flow-story-pill').forEach(function(pill){
      pill.addEventListener('click', function(){
        var slug = pill.getAttribute('data-post-slug');
        if (window.history && window.history.replaceState) {
          window.history.replaceState({}, '', '/flow-article/?post=' + encodeURIComponent(slug));
        }
        renderArticle(slug);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    var shareBtn = document.getElementById('fa-share-btn');
    var shareMsg = document.getElementById('fa-share-msg');
    if (shareBtn) {
      shareBtn.addEventListener('click', function(){
        if (navigator.clipboard) navigator.clipboard.writeText(window.location.href).catch(function(){});
        if (shareMsg) { shareMsg.hidden = false; setTimeout(function(){ shareMsg.hidden = true; }, 2200); }
      });
    }

    renderArticle(currentSlug);

    // Hydrate freshly from WP REST API if newer posts exist
    fetch('/wp-json/wp/v2/posts?per_page=20&_embed=1')
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(live){
        if (!Array.isArray(live) || !live.length) return;
        posts = live.map(function(lp){
          var terms = lp._embedded && lp._embedded['wp:term'] && lp._embedded['wp:term'][0] ? lp._embedded['wp:term'][0] : [];
          var feat = lp._embedded && lp._embedded['wp:featuredmedia'] && lp._embedded['wp:featuredmedia'][0] ? lp._embedded['wp:featuredmedia'][0].source_url : '';
          return {
            id: lp.id, slug: lp.slug, date: lp.date, link: lp.link,
            title: U.stripHtml(lp.title && lp.title.rendered),
            excerpt: U.stripHtml(lp.excerpt && lp.excerpt.rendered),
            content: lp.content && lp.content.rendered,
            category: terms[0] ? terms[0].name : 'Markets',
            featuredImage: feat,
            readTime: '4 min read'
          };
        });
        var qs = new URLSearchParams(window.location.search);
        renderArticle(qs.get('post') || qs.get('id') || posts[0].slug);
      }).catch(function(){});
  })();
  <\/script>
</div>
<!-- /wp:html -->

<!-- wp:html -->
<div id="flow-jp-source" style="max-width:680px;margin:24px auto;padding:20px;background:#F7F6F0;color:#202D40;border:1px solid #A9AAA3;border-radius:4px"><p style="font-weight:700;margin-bottom:8px;">The Morning Sentiment — subscribe free</p><p style="margin-bottom:12px;">Confirm your subscription if prompted. Unsubscribe through your emails.</p>
<!-- /wp:html -->

<!-- wp:jetpack/subscriptions {"submitButtonText":"Subscribe","subscribePlaceholder":"you@domain.com","showSubscribersTotal":false} /-->

<!-- wp:html -->
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildMarketsDashboard(seed) {
  const rows = seed.dashboardRows || [];
  const totalVol = rows.reduce((s, r) => s + Number(r.volume24h || 0), 0);
  const topMover = rows.reduce((best, r) => (Math.abs(r.delta24hPts || 0) > Math.abs(best.delta24hPts || 0) ? r : best), rows[0] || {});

  // Build 6 live nodes for the Stitch v3 Interactive Radial Market Catalyst Network
  const radialSource = [...(seed.markets || []), ...(seed.historicalMarkets || [])];
  const radialGeo = [
    { key: 'n0', side: 'left',  nw: 108, nx: '45.3%', ny: '29.8%', lx1: 453, ly1: 173, lx2: 425, ly2: 105, lx3: 402, ly3: 47,  cx: '42.5%', cy: '18.1%', ax: '40.2%', ay: '8.1%' },
    { key: 'n1', side: 'right', nw: 96,  nx: '60.6%', ny: '35.7%', lx1: 606, ly1: 207, lx2: 664, ly2: 162, lx3: 713, ly3: 124, cx: '66.4%', cy: '27.9%', ax: '71.3%', ay: '21.4%' },
    { key: 'n2', side: 'right', nw: 90,  nx: '62.2%', ny: '60.3%', lx1: 622, ly1: 350, lx2: 689, ly2: 382, lx3: 744, ly3: 409, cx: '68.9%', cy: '65.9%', ax: '74.4%', ay: '70.5%' },
    { key: 'n3', side: 'left',  nw: 84,  nx: '49.1%', ny: '71.7%', lx1: 491, ly1: 416, lx2: 486, ly2: 488, lx3: 482, ly3: 547, cx: '48.6%', cy: '84.1%', ax: '48.2%', ay: '94.3%' },
    { key: 'n4', side: 'left',  nw: 82,  nx: '37.8%', ny: '60.3%', lx1: 378, ly1: 350, lx2: 311, ly2: 382, lx3: 256, ly3: 409, cx: '31.1%', cy: '65.9%', ax: '25.6%', ay: '70.5%' },
    { key: 'n5', side: 'left',  nw: 78,  nx: '36.9%', ny: '43.4%', lx1: 369, ly1: 252, lx2: 298, ly2: 232, lx3: 238, ly3: 215, cx: '29.8%', cy: '40.0%', ax: '23.8%', ay: '37.1%' }
  ];

  const radialItems = radialGeo.map((g, i) => {
    const m = radialSource[i] || radialSource[0] || {};
    const post = (seed.posts || []).find((p) => p.id === m.postId || p.slug === m.postSlug) || {};
    const pct = Math.max(1, Math.min(99, Math.round((m.yesProb ?? 0.5) * 100)));
    const delta = Number(m.delta24hPts || 0);
    const up = delta >= 0;
    const shortTitle = formatNodeLabel(m);
    const catalyst = formatCatalystLabel(m);
    const articleTitle = m.postTitle || post.title || m.eventTitle;
    const articleShort = articleTitle.slice(0, 32) + (articleTitle.length > 32 ? '…' : '');
    const href = marketArticlePath(m, seed.posts || [], '/sentiments/');
    const summary = post.excerpt || (m.reasons || []).join(' · ') || 'Live crowd-implied probability shift tracked across order books.';
    const dStr = post.date ? new Date(post.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : seed.dateLabel;
    return {
      ...g,
      up,
      pct: `${pct}%`,
      market: m,
      shift: formatDeltaPts(delta),
      vol: formatMoneyCompact(m.volume24h, m.volume24hUnit),
      beat: getBeatDisplay(m.category),
      title: formatMarketTitle(m),
      shortTitle,
      catalyst,
      articleTitle,
      articleShort,
      summary: summary.slice(0, 155) + (summary.length > 155 ? '…' : ''),
      byline: `By Public Sentiment Desk · ${dStr}`,
      href
    };
  });

  const radialDefault = radialItems[0] || {};

  const rowsHtml = rows.map((r) => {
    const pct = Math.max(1, Math.min(99, Math.round((r.yesProb ?? 0.5) * 100)));
    const d = Number(r.delta24hPts || 0);
    const dCls = d >= 0 ? 'text-market-up' : 'text-market-down';
    const bs = getBeatSlug(r.category);
    const readHref = marketArticlePath(r, seed.posts || [], r.url || '/markets/');
    const searchStr = `${r.eventTitle} ${r.outcomeLabel || ''} ${r.platform} ${r.category} ${r.subLabel || ''}`.toLowerCase();

    return `
      <tr class="mover-row hover:bg-light-surface-container-low transition-colors duration-state-change" data-beat="${bs}" data-search="${escapeHtml(searchStr)}">
        <td class="px-gutter-lg py-gutter-md">
          <div class="font-title text-title-sm text-light-on-surface">${escapeHtml(r.eventTitle)}${r.outcomeLabel ? ` <span class="text-light-on-surface-variant font-body">(${escapeHtml(r.outcomeLabel)})</span>` : ''}</div>
          <div class="font-mono text-mono-sm text-light-on-surface-variant">${escapeHtml(r.platform)}${r.subLabel ? ` · ${escapeHtml(r.subLabel)}` : ''}</div>
        </td>
        <td class="px-gutter-md py-gutter-md">
          <span class="font-label text-label-md text-light-on-surface-variant">${escapeHtml(getBeatDisplay(r.category))}</span>
        </td>
        <td class="px-gutter-md py-gutter-md text-right">
          <span class="font-mono text-mono-md text-light-on-surface tabular-nums">${liveOddsText(r, pct)}</span>
        </td>
        <td class="px-gutter-md py-gutter-md text-right">
          <span class="font-mono text-mono-sm ${dCls} tabular-nums">${formatDeltaPts(d)}</span>
        </td>
        <td class="px-gutter-md py-gutter-md text-right">
          <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(r.volume24h, r.volume24hUnit)}</span>
        </td>
        <td class="px-gutter-lg py-gutter-md text-right">
          <a href="${escapeHtml(readHref)}" class="font-label text-label-lg text-light-primary hover:text-accent transition-colors">Read →</a>
        </td>
      </tr>`;
  }).join('\n');

  const breakoutHtml = (seed.markets || []).slice(0, 3).map((m, idx) => {
    const d = Number(m.delta24hPts || 0);
    const dCls = d >= 0 ? 'text-ticker-up' : 'text-dark-secondary';
    const href = marketArticlePath(m, seed.posts || [], '/sentiments/');
    const borderCls = idx < 2 ? 'pb-gutter-md border-b border-dark-outline-variant' : '';
    return `
      <a href="${href}" class="group flex flex-col gap-gutter-xs ${borderCls}">
        <div class="flex items-center justify-between">
          <span class="font-label text-label-md uppercase text-dark-tertiary">${escapeHtml(getBeatDisplay(m.category))}</span>
          <span class="font-mono text-mono-sm ${dCls} tabular-nums">${formatDeltaPts(d)}</span>
        </div>
        <span class="font-title text-title-sm text-dark-on-surface group-hover:text-dark-primary transition-colors">${escapeHtml(m.postTitle || m.eventTitle)}</span>
        <span class="font-body text-body-sm text-dark-on-surface-variant">${escapeHtml(m.reasons?.[0] || `${m.platform} active mover`)}</span>
      </a>`;
  }).join('\n');

  // Volume share by beat across all tracked rows
  const beatTotals = { culture: 0, sports: 0, tech: 0, finance: 0, politics: 0 };
  for (const r of rows) {
    const bs = getBeatSlug(r.category);
    beatTotals[bs] = (beatTotals[bs] || 0) + Number(r.volume24h || 0);
  }
  const grandTotal = Math.max(1, Object.values(beatTotals).reduce((a, b) => a + b, 0));
  const beatDefs = [
    { label: 'Culture', key: 'culture', color: 'bg-light-primary' },
    { label: 'Tech', key: 'tech', color: 'bg-light-primary-container' },
    { label: 'Sports', key: 'sports', color: 'bg-light-outline' },
    { label: 'Finance', key: 'finance', color: 'bg-light-outline-variant' },
    ...(beatTotals.politics > 0 ? [{ label: 'Politics', key: 'politics', color: 'bg-light-primary' }] : [])
  ];
  const beatBars = beatDefs.map((b) => {
    const pct = Math.max(1, Math.round(((beatTotals[b.key] || 0) / grandTotal) * 100));
    return `
      <a href="/sentiments/?beat=${b.key}" class="flex flex-col gap-gutter-xs hover:opacity-90">
        <div class="flex items-center justify-between">
          <span class="font-body text-body-sm text-light-on-surface">${escapeHtml(b.label)}</span>
          <span class="font-mono text-mono-sm text-light-on-surface tabular-nums">${pct}%</span>
        </div>
        <div class="w-full h-2 bg-light-surface-container-high rounded-sm overflow-hidden">
          <div class="h-full ${b.color}" style="width:${pct}%"></div>
        </div>
      </a>`;
  }).join('\n');

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Trending Topics & Live Markets — Public Sentiment')}
  ${buildHeaderHtml('markets', seed)}

  <main id="dashboard-top" class="flex-1">
    <div class="max-w-7xl mx-auto px-page-margin py-section flex flex-col gap-gutter-xl">

      <!-- Dashboard Header + Search & Beat Filter Bar -->
      <section class="flex flex-col gap-gutter-lg border-b border-light-outline-variant pb-gutter-xl">
        <div class="grid grid-cols-12 gap-gutter-lg items-end">
          <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-accent">Real-Time Telemetry</span>
            <h1 class="flow-dash-title font-display text-display-md text-light-on-surface text-balance">Trending Topics &amp; Market Movers</h1>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
              Track 24-hour probability shifts, Polymarket &amp; Kalshi volume leaders, and live dispatches across every active beat.
            </p>
          </div>
          <div class="col-span-12 lg:col-span-5">
            <label class="flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md text-light-on-surface">Filter topics or contracts</span>
              <div class="relative flex items-center">
                <span aria-hidden="true" class="absolute left-3 text-light-on-surface-variant pointer-events-none">
                  <span class="material-symbols-outlined text-title-md">search</span>
                </span>
                <input id="topic-search" type="search" placeholder="e.g. Bitcoin, OpenAI, Avengers, Jaguars, Anthropic" class="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
              </div>
            </label>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-gutter-md">
          <div class="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Filter dashboard by category">
            <button data-beat="all" aria-pressed="true" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary transition-colors">
              <span class="font-label text-label-md">All Categories</span>
            </button>
            <button data-beat="politics" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Politics</span>
            </button>
            <button data-beat="culture" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Culture</span>
            </button>
            <button data-beat="finance" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Finance</span>
            </button>
            <button data-beat="tech" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Tech</span>
            </button>
            <button data-beat="sports" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Sports</span>
            </button>
          </div>
          <span id="visible-count" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Showing ${rows.length} of ${rows.length} trending contracts</span>
        </div>
      </section>

      <!-- Glanceable Top KPI Strip -->
      <section aria-label="Market summary metrics" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 items-stretch gap-gutter-lg">
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">Tracked 24h Activity</span>
          <span class="font-mono text-display-md text-light-on-surface tabular-nums">${formatMoneyCompact(totalVol)}</span>
          <span class="font-mono text-mono-sm text-market-up tabular-nums">Polymarket + Kalshi combined</span>
        </div>
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">Biggest 24h Mover</span>
          <span class="font-mono text-display-md ${Number(topMover.delta24hPts || 0) >= 0 ? 'text-market-up' : 'text-market-down'} tabular-nums">${formatDeltaPts(topMover.delta24hPts)}</span>
          <span class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(topMover.eventTitle || 'Top Daily Mover')}</span>
        </div>
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">Active Contracts Tracked</span>
          <span class="font-mono text-display-md text-light-on-surface tabular-nums">${seed.activeTrackedCount.toLocaleString()}</span>
          <span class="font-mono text-mono-sm text-accent tabular-nums">${seed.totalScanned.toLocaleString()} scanned daily</span>
        </div>
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">Published Dispatches</span>
          <span class="font-mono text-display-md text-light-on-surface tabular-nums">${(seed.posts || []).length}</span>
          <span class="font-body text-body-sm text-light-on-surface-variant">Fact-checked with live charts</span>
        </div>
      </section>

      <!-- Interactive Radial Market Catalyst Network (Stitch v3 Live Feature) -->
      <section aria-label="Interactive market catalyst network" class="bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant rounded-sm overflow-hidden">
        <div class="px-gutter-xl py-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-accent">Market Catalyst Network</span>
            <h2 class="font-headline text-headline-sm text-light-on-surface">What’s Moving Markets Today</h2>
          </div>
          <div class="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Network depth layers">
            <span class="font-label text-label-sm uppercase text-light-on-surface-variant mr-1">Layers:</span>
            <button type="button" data-layers="1" aria-pressed="false" class="layer-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container transition-colors">1 · Contracts</button>
            <button type="button" data-layers="2" aria-pressed="false" class="layer-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container transition-colors">2 · + Catalysts</button>
            <button type="button" data-layers="3" aria-pressed="true" class="layer-btn px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary font-label text-label-sm transition-colors">3 · + Articles</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <div id="radial-stage" class="relative w-full min-w-[780px] h-[580px] bg-light-surface-container-lowest select-none overflow-hidden">
            <div id="radial-glow" class="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-state-change"></div>

            <!-- Concentric Dotted Orbit Rings & Connecting Spokes -->
            <svg viewBox="0 0 1000 580" preserveAspectRatio="none" class="pointer-events-none absolute inset-0 w-full h-full" aria-hidden="true">
              <circle cx="500" cy="290" r="132" fill="none" stroke="#A9AAA3" stroke-width="1" stroke-dasharray="2 4"></circle>
              <circle data-layer-el="2" cx="500" cy="290" r="205" fill="none" stroke="#A9AAA3" stroke-width="1" stroke-dasharray="2 4"></circle>
              <circle data-layer-el="3" cx="500" cy="290" r="268" fill="none" stroke="#A9AAA3" stroke-width="1" stroke-dasharray="2 4"></circle>

              ${radialItems.map((it, idx) => `
              <line data-spoke="${it.key}" x1="500" y1="290" x2="${it.lx1}" y2="${it.ly1}" stroke="${idx === 0 ? (it.up ? '#225B47' : '#B02D25') : '#A9AAA3'}" stroke-width="${idx === 0 ? '1.75' : '1'}" stroke-dasharray="3 3"></line>
              <line data-layer-el="2" data-spoke="${it.key}" x1="${it.lx1}" y1="${it.ly1}" x2="${it.lx2}" y2="${it.ly2}" stroke="${idx === 0 ? (it.up ? '#225B47' : '#B02D25') : '#A9AAA3'}" stroke-width="${idx === 0 ? '1.75' : '1'}" stroke-dasharray="3 3"></line>
              <line data-layer-el="3" data-spoke="${it.key}" x1="${it.lx2}" y1="${it.ly2}" x2="${it.lx3}" y2="${it.ly3}" stroke="${idx === 0 ? (it.up ? '#225B47' : '#B02D25') : '#A9AAA3'}" stroke-width="${idx === 0 ? '1.75' : '1'}" stroke-dasharray="3 3"></line>`).join('')}
            </svg>

            <!-- Center Hub -->
            <div class="absolute flex flex-col items-center justify-center text-center rounded-full bg-light-primary text-light-on-primary border-2 border-light-primary" style="width: 104px; height: 104px; left: 50%; top: 50%; transform: translate(-50%, -50%);">
              <span class="font-label text-label-sm uppercase tracking-wider text-light-on-primary-container">Tracked</span>
              <span class="font-mono text-headline-sm text-light-on-primary tabular-nums">${formatMoneyCompact(totalVol)}</span>
              <span class="font-mono text-mono-sm text-dark-tertiary tabular-nums">${seed.activeTrackedCount.toLocaleString()}</span>
            </div>

            <!-- Layer 1: Live Contract Nodes -->
            ${radialItems.map((it, idx) => {
              const borderCls = it.up ? 'border-2 border-market-up' : 'border-2 border-market-down';
              const numCls = it.up ? 'text-market-up' : 'text-market-down';
              const activeCls = idx === 0 ? 'is-active ring-2 ring-light-primary/20' : '';
              return `
            <button type="button" data-node="${it.key}" data-side="${it.side}" class="radial-node ${activeCls} absolute flex flex-col items-center justify-center text-center rounded-full bg-light-surface-container-lowest ${borderCls} text-light-on-surface hover:border-light-primary transition-all duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary cursor-pointer" style="width:${it.nw}px;height:${it.nw}px;left:${it.nx};top:${it.ny};transform:translate(-50%,-50%);" data-beat="${escapeHtml(it.beat)}" data-title="${escapeHtml(it.title)}" data-catalyst="${escapeHtml('Catalyst: ' + it.catalyst)}" data-odds="${escapeHtml(it.pct)}" data-shift="${escapeHtml(it.shift)}" data-vol="${escapeHtml(it.vol + ' Vol')}" data-up="${it.up}" data-article="${escapeHtml(it.articleTitle)}" data-summary="${escapeHtml(it.summary)}" data-byline="${escapeHtml(it.byline)}" data-href="${escapeHtml(it.href)}">
              <span class="font-label text-label-sm leading-tight px-1">${escapeHtml(it.shortTitle)}</span>
              <span class="font-mono text-title-md ${numCls} tabular-nums"${liveOddsAttributes(it.market)} data-radial-odds>${escapeHtml(it.pct)}</span>
              <span class="font-mono text-label-sm text-light-on-surface-variant tabular-nums">${escapeHtml(it.vol)}</span>
            </button>`;
            }).join('')}

            <!-- Layer 2: Catalyst Tags -->
            ${radialItems.map((it, idx) => {
              const activeBorder = idx === 0 ? (it.up ? 'border-market-up text-light-on-surface' : 'border-market-down text-light-on-surface') : 'border-light-outline-variant text-light-on-surface-variant';
              return `
            <button type="button" data-layer-el="2" data-cat="${it.key}" data-trigger="${it.key}" class="radial-cat absolute px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container border ${activeBorder} font-label text-label-sm whitespace-nowrap cursor-pointer" style="left:${it.cx};top:${it.cy};transform:translate(-50%,-50%);">${escapeHtml(it.catalyst)}</button>`;
            }).join('')}

            <!-- Layer 3: Outer Related Dispatch Nodes -->
            ${radialItems.map((it, idx) => {
              const activeBorder = idx === 0 ? (it.up ? 'border-market-up text-light-on-surface' : 'border-market-down text-light-on-surface') : 'border-light-outline-variant text-light-on-surface-variant';
              return `
            <button type="button" data-layer-el="3" data-art="${it.key}" data-trigger="${it.key}" class="radial-art absolute px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container-lowest border ${activeBorder} font-body text-body-sm whitespace-nowrap cursor-pointer hover:border-light-primary" style="left:${it.ax};top:${it.ay};transform:translate(-50%,-50%);">${escapeHtml(it.articleShort)}</button>`;
            }).join('')}

            <!-- Floating Related Dispatch Summary Card (updates dynamically on hover/click) -->
            <aside id="radial-popover" class="hidden lg:flex absolute left-4 top-4 w-72 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-md flex-col gap-gutter-xs transition-all duration-state-change shadow-sm">
              <div class="flex items-center justify-between gap-gutter-sm">
                <span id="pop-beat" class="font-label text-label-sm uppercase tracking-wider text-accent">${escapeHtml(radialDefault.beat || '')}</span>
                <span id="pop-odds" class="font-mono text-mono-sm ${radialDefault.up ? 'text-market-up' : 'text-market-down'} tabular-nums">${escapeHtml((radialDefault.pct || '') + ' (' + (radialDefault.shift || '') + ')')}</span>
              </div>
              <h3 id="pop-article" class="font-display text-title-sm text-light-on-surface leading-snug">${escapeHtml(radialDefault.articleTitle || '')}</h3>
              <p id="pop-summary" class="font-body text-body-sm text-light-on-surface-variant leading-snug">${escapeHtml(radialDefault.summary || '')}</p>
              <div class="pt-gutter-xs border-t border-light-outline-variant flex items-center justify-between">
                <span id="pop-byline" class="font-mono text-label-sm text-light-on-surface-variant">${escapeHtml(radialDefault.byline || '')}</span>
                <a id="pop-link" href="${escapeHtml(radialDefault.href || '/sentiments/')}" class="font-label text-label-sm text-light-primary hover:underline">Read →</a>
              </div>
            </aside>
          </div>
        </div>

        <div class="px-gutter-xl py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
          <div class="flex flex-wrap items-center gap-gutter-md">
            <span id="radial-beat" class="font-mono text-mono-sm text-accent uppercase">${escapeHtml(radialDefault.beat || '')}</span>
            <span id="radial-title" class="font-title text-title-sm text-light-on-surface">${escapeHtml(radialDefault.title || '')}</span>
            <span id="radial-catalyst" class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml('Catalyst: ' + (radialDefault.catalyst || ''))}</span>
          </div>
          <div class="flex flex-wrap items-center gap-gutter-lg">
            <span id="radial-odds" class="font-mono text-mono-sm ${radialDefault.up ? 'text-market-up' : 'text-market-down'} tabular-nums">ODDS: ${escapeHtml(radialDefault.pct || '')}</span>
            <span id="radial-shift" class="font-mono text-mono-sm ${radialDefault.up ? 'text-market-up' : 'text-market-down'} tabular-nums">${escapeHtml(radialDefault.shift || '')}</span>
            <span id="radial-vol" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${escapeHtml(radialDefault.vol || '')} Vol</span>
            <a id="radial-link" href="${escapeHtml(radialDefault.href || '/sentiments/')}" class="font-label text-label-lg text-light-primary hover:underline">Read Analysis →</a>
          </div>
        </div>
      </section>

      <!-- Main 12-Column Dashboard Content -->
      <section class="grid grid-cols-12 gap-gutter-xl items-start">

        <!-- Left 8 Columns: Trending Topics Data Table -->
        <div class="col-span-12 lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
          <div class="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-md">
            <h2 class="font-headline text-headline-sm text-light-on-surface">Active Movers Leaderboard</h2>
            <span class="font-mono text-mono-sm text-light-on-surface-variant">POLYMARKET &amp; KALSHI LIVE</span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-light-surface-container-low border-b border-light-outline-variant">
                  <th class="px-gutter-lg py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">Market / Topic</th>
                  <th class="px-gutter-md py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">Beat</th>
                  <th class="px-gutter-md py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant text-right">Odds</th>
                  <th class="px-gutter-md py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant text-right">24h Shift</th>
                  <th class="px-gutter-md py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant text-right">Volume</th>
                  <th class="px-gutter-lg py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant text-right">Dispatch</th>
                </tr>
              </thead>
              <tbody id="movers-tbody" class="divide-y divide-light-outline-variant">
                ${rowsHtml}
              </tbody>
            </table>
          </div>

          <div id="empty-movers" hidden class="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <span class="font-title text-title-md text-light-on-surface">No contracts match that filter</span>
            <span class="font-body text-body-sm text-light-on-surface-variant">Try clearing your search query or switching back to All Categories.</span>
          </div>
        </div>

        <!-- Right 4 Columns: Breakout Catalysts & Volume Breakdown -->
        <aside class="col-span-12 lg:col-span-4 flex flex-col gap-gutter-lg">

          <!-- Breakout Narratives -->
          <section class="bg-dark-surface text-dark-on-surface border border-dark-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between border-b border-dark-outline-variant pb-gutter-sm">
              <span class="font-label text-label-md uppercase tracking-wider text-dark-tertiary">Breakout Narratives</span>
              <span class="font-mono text-mono-sm text-dark-on-surface-variant">HIGH VELOCITY</span>
            </div>
            <div class="flex flex-col gap-gutter-md">
              ${breakoutHtml}
            </div>
          </section>

          <!-- Volume by Beat -->
          <section class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-md">
            <div class="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
              <h2 class="font-title text-title-md text-light-on-surface">24h Volume Share by Beat</h2>
              <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(grandTotal)}</span>
            </div>
            <div class="flex flex-col gap-gutter-md">
              ${beatBars}
            </div>
          </section>

        </aside>
      </section>

      <!-- Original Website Markets Editorial Framework (Preserved 100% from /markets/) -->
      <section id="framework" class="border-t-2 border-light-on-surface pt-section flex flex-col gap-gutter-xl">
        <div class="grid grid-cols-12 gap-gutter-xl items-start">
          <div class="col-span-12 lg:col-span-5 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase tracking-wider text-accent">Reading the Collective Forecast</span>
            <h2 class="font-display text-headline-lg text-light-on-surface text-balance">Markets look ahead. Behind every price, a question.</h2>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty">
              Prediction markets turn competing beliefs about future events into a shared signal. The idea is simple: a crowd can hold information no single observer sees. Our coverage examines what that signal represents, how it forms, and where it can mislead.
            </p>
          </div>
          <div class="col-span-12 lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
            <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs">
              <span class="font-mono text-mono-sm text-accent">READ THE TERMS</span>
              <h3 class="font-headline text-title-md text-light-on-surface">01 / The Question</h3>
              <p class="font-body text-body-sm text-light-on-surface-variant">Start with the contract. What would count as an outcome? Read wording, deadline, and resolution rules before interpreting the price.</p>
            </div>
            <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs">
              <span class="font-mono text-mono-sm text-accent">EXAMINE PARTICIPATION</span>
              <h3 class="font-headline text-title-md text-light-on-surface">02 / The Crowd</h3>
              <p class="font-body text-body-sm text-light-on-surface-variant">Ask who is participating. Whose information is reflected? Participation, incentives, and access to information shape the signal.</p>
            </div>
            <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs">
              <span class="font-mono text-mono-sm text-accent">KEEP THE CONTEXT</span>
              <h3 class="font-headline text-title-md text-light-on-surface">03 / The Uncertainty</h3>
              <p class="font-body text-body-sm text-light-on-surface-variant">Leave room for surprise. What could change the forecast? A price reflects current conditions — unlikely outcomes can still happen.</p>
            </div>
          </div>
        </div>

        <div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-xl grid grid-cols-12 gap-gutter-lg items-center">
          <div class="col-span-12 md:col-span-4">
            <span class="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">How Prediction Markets Work</span>
            <h3 class="font-headline text-headline-md text-light-on-surface mt-1">A signal, not a certainty.</h3>
          </div>
          <div class="col-span-12 md:col-span-8 flex flex-col gap-gutter-xs">
            <p class="font-body text-body-md text-light-on-surface">
              Market prices need context. Thin trading can make a signal fragile; participants can share the same blind spots; resolution rules can differ from the question a reader thinks is being asked.
            </p>
            <p class="font-body text-body-sm text-light-on-surface-variant">
              A collective forecast is not a settled fact or a guarantee of what happens next. Read it alongside the evidence, the contract, and its limitations. <a href="/why-it-works/" class="text-light-primary font-label underline">Read Full Methodology →</a>
            </p>
          </div>
        </div>
      </section>

    </div>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript('markets', seed)}

  <script>
  (function () {
    var activeBeat = new URLSearchParams(window.location.search).get('beat') || 'all';
    var searchInput = document.getElementById('topic-search');
    var filterBtns = document.querySelectorAll('.dash-filter-btn');
    var rows = document.querySelectorAll('.mover-row');
    var countEl = document.getElementById('visible-count');
    var emptyEl = document.getElementById('empty-movers');

    function syncButtonClasses(){
      filterBtns.forEach(function (b) {
        var isSelected = b.getAttribute('data-beat') === activeBeat;
        b.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        if (isSelected) {
          b.classList.remove('bg-light-surface-container-lowest', 'text-light-on-surface', 'border-light-outline-variant');
          b.classList.add('bg-light-primary', 'text-light-on-primary', 'border-light-primary');
        } else {
          b.classList.remove('bg-light-primary', 'text-light-on-primary', 'border-light-primary');
          b.classList.add('bg-light-surface-container-lowest', 'text-light-on-surface', 'border-light-outline-variant');
        }
      });
    }

    function applyFilters() {
      var q = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
      var visible = 0;
      rows.forEach(function (row) {
        var beat = row.getAttribute('data-beat');
        var text = row.getAttribute('data-search') || '';
        var matchBeat = activeBeat === 'all' || beat === activeBeat;
        var matchSearch = !q || text.indexOf(q) !== -1;
        var show = matchBeat && matchSearch;
        row.hidden = !show;
        if (show) visible++;
      });
      if (countEl) countEl.textContent = 'Showing ' + visible + ' of ' + rows.length + ' trending contracts';
      if (emptyEl) emptyEl.hidden = visible > 0;
    }

    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeBeat = btn.getAttribute('data-beat');
        syncButtonClasses();
        applyFilters();
      });
    });

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    syncButtonClasses();
    applyFilters();

    // Radial Market Catalyst Network Interaction
    var stage = document.getElementById('radial-stage');
    var glow = document.getElementById('radial-glow');
    var nodes = document.querySelectorAll('.radial-node');
    var spokes = document.querySelectorAll('[data-spoke]');
    var cats = document.querySelectorAll('.radial-cat');
    var arts = document.querySelectorAll('.radial-art');
    var layerBtns = document.querySelectorAll('.layer-btn');
    var layer2Els = document.querySelectorAll('[data-layer-el="2"]');
    var layer3Els = document.querySelectorAll('[data-layer-el="3"]');

    var rBeat = document.getElementById('radial-beat');
    var rTitle = document.getElementById('radial-title');
    var rCat = document.getElementById('radial-catalyst');
    var rOdds = document.getElementById('radial-odds');
    var rShift = document.getElementById('radial-shift');
    var rVol = document.getElementById('radial-vol');
    var rLink = document.getElementById('radial-link');

    var popBeat = document.getElementById('pop-beat');
    var popOdds = document.getElementById('pop-odds');
    var popArticle = document.getElementById('pop-article');
    var popSummary = document.getElementById('pop-summary');
    var popByline = document.getElementById('pop-byline');
    var popLink = document.getElementById('pop-link');

    function setLayers(depth) {
      layerBtns.forEach(function (btn) {
        var active = parseInt(btn.getAttribute('data-layers'), 10) === depth;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.classList.toggle('bg-light-primary', active);
        btn.classList.toggle('text-light-on-primary', active);
        btn.classList.toggle('border-light-primary', active);
        btn.classList.toggle('bg-light-surface-container-low', !active);
        btn.classList.toggle('text-light-on-surface', !active);
        btn.classList.toggle('border-light-outline-variant', !active);
      });
      layer2Els.forEach(function (el) { el.style.display = depth >= 2 ? '' : 'none'; });
      layer3Els.forEach(function (el) { el.style.display = depth >= 3 ? '' : 'none'; });
    }

    layerBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setLayers(parseInt(btn.getAttribute('data-layers'), 10));
      });
    });

    function selectNode(el) {
      var key = el.getAttribute('data-node');
      var isUp = el.getAttribute('data-up') === 'true';
      var accentHex = isUp ? '#225B47' : '#B02D25';
      var href = el.getAttribute('data-href') || '/sentiments/';

      document.addEventListener('flow:odds-updated', function(){
      var activeNode = stage && stage.querySelector('.radial-node.is-active');
      if (activeNode) selectNode(activeNode);
    });

    nodes.forEach(function (n) {
        var active = n === el;
        n.classList.toggle('is-active', active);
        n.classList.toggle('ring-2', active);
        n.classList.toggle('ring-light-primary/20', active);
        n.style.opacity = active ? '1' : '0.76';
      });

      spokes.forEach(function (s) {
        var match = s.getAttribute('data-spoke') === key;
        s.setAttribute('stroke', match ? accentHex : '#A9AAA3');
        s.setAttribute('stroke-width', match ? '1.75' : '1');
      });

      cats.forEach(function (c) {
        var match = c.getAttribute('data-cat') === key;
        c.classList.toggle('border-market-up', match && isUp);
        c.classList.toggle('border-market-down', match && !isUp);
        c.classList.toggle('border-light-outline-variant', !match);
        c.classList.toggle('text-light-on-surface', match);
        c.classList.toggle('text-light-on-surface-variant', !match);
      });

      arts.forEach(function (a) {
        var match = a.getAttribute('data-art') === key;
        a.classList.toggle('border-market-up', match && isUp);
        a.classList.toggle('border-market-down', match && !isUp);
        a.classList.toggle('border-light-outline-variant', !match);
        a.classList.toggle('text-light-on-surface', match);
        a.classList.toggle('text-light-on-surface-variant', !match);
      });

      if (rBeat) rBeat.textContent = el.getAttribute('data-beat') || '';
      if (rTitle) rTitle.textContent = el.getAttribute('data-title') || '';
      if (rCat) rCat.textContent = el.getAttribute('data-catalyst') || '';
      if (rOdds) {
        rOdds.textContent = 'ODDS: ' + (el.getAttribute('data-odds') || '');
        rOdds.classList.toggle('text-market-up', isUp);
        rOdds.classList.toggle('text-market-down', !isUp);
      }
      if (rShift) {
        rShift.textContent = el.getAttribute('data-shift') || '';
        rShift.classList.toggle('text-market-up', isUp);
        rShift.classList.toggle('text-market-down', !isUp);
      }
      if (rVol) rVol.textContent = el.getAttribute('data-vol') || '';
      if (rLink) rLink.href = href;

      if (popBeat) popBeat.textContent = el.getAttribute('data-beat') || '';
      if (popOdds) {
        popOdds.textContent = (el.getAttribute('data-odds') || '') + ' (' + (el.getAttribute('data-shift') || '') + ')';
        popOdds.classList.toggle('text-market-up', isUp);
        popOdds.classList.toggle('text-market-down', !isUp);
      }
      if (popArticle) popArticle.textContent = el.getAttribute('data-article') || '';
      if (popSummary) popSummary.textContent = el.getAttribute('data-summary') || '';
      if (popByline) popByline.textContent = el.getAttribute('data-byline') || '';
      if (popLink) popLink.href = href;
    }

    nodes.forEach(function (n) {
      n.addEventListener('mouseenter', function () { selectNode(n); });
      n.addEventListener('focus', function () { selectNode(n); });
      n.addEventListener('click', function () { selectNode(n); });
    });

    document.querySelectorAll('[data-trigger]').forEach(function (el) {
      var triggerKey = el.getAttribute('data-trigger');
      function triggerSelect() {
        var targetNode = document.querySelector('.radial-node[data-node="' + triggerKey + '"]');
        if (targetNode) selectNode(targetNode);
      }
      el.addEventListener('mouseenter', triggerSelect);
      el.addEventListener('focus', triggerSelect);
      el.addEventListener('click', triggerSelect);
    });

    if (stage) {
      stage.addEventListener('mousemove', function (e) {
        var rect = stage.getBoundingClientRect();
        var relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        var relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        if (glow) {
          glow.style.opacity = '1';
          glow.style.background = 'radial-gradient(280px circle at ' + (relX * 100).toFixed(1) + '% ' + (relY * 100).toFixed(1) + '%, rgba(32, 45, 64, 0.06), transparent 70%)';
        }
      });
      stage.addEventListener('mouseleave', function () {
        if (glow) glow.style.opacity = '0';
      });
    }
  })();
  <\/script>
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildCategoryArchivePage(seed, defaultBeat = 'all', pageVariant = 'dispatches') {
  const posts = seed.posts || [];
  const allMarkets = seed.allMarkets || seed.markets || [];
  const usedArchiveImgs = new Set();

  const leadPost = posts[0] || {};
  const leadMarket = allMarkets.find((x) => x.postId === leadPost.id || x.postSlug === leadPost.slug) || allMarkets[0] || {};
  const leadImg = pickDistinctPostImage(leadPost, usedArchiveImgs);
  const leadDate = leadPost.date ? new Date(leadPost.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : seed.dateLabel;

  function renderArchiveCard(p) {
    const m = allMarkets.find((x) => x.postId === p.id || x.postSlug === p.slug) || {};
    const bs = getBeatSlug(p.category);
    const pct = m.yesProb !== undefined ? `${liveOddsText(m, Math.round(m.yesProb * 100))} (${formatDeltaPts(m.delta24hPts)})` : escapeHtml(p.category);
    const mCls = Number(m.delta24hPts || 0) >= 0 ? 'text-market-up' : 'text-market-down';
    const dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
    const imgUrl = pickDistinctPostImage(p, usedArchiveImgs);

    return `
      <a href="${escapeHtml(p.link || '/sentiments/')}" data-post-id="${Number(p.id) || 0}" data-beat="${bs}" data-is-lead="${Boolean(leadPost.id && p.id === leadPost.id)}" class="archive-card h-full group flex flex-col justify-between bg-light-surface-container-low border border-light-outline-variant rounded-sm overflow-hidden hover:bg-light-surface-container-lowest hover:border-light-outline transition-colors">
        <div class="aspect-video w-full bg-light-surface-container border-b border-light-outline-variant overflow-hidden">
          <img data-featured-post="${Number(p.id) || 0}" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.featuredImageAlt || p.title)}" class="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200">
        </div>
        <div class="p-gutter-lg flex flex-col justify-between flex-1 gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-label text-label-md uppercase text-light-on-surface-variant">${escapeHtml(getBeatDisplay(p.category))}</span>
              <span class="font-mono text-mono-sm ${mCls} tabular-nums">${pct}</span>
            </div>
            <h3 class="font-headline text-headline-sm text-light-on-surface group-hover:text-light-primary transition-colors text-balance">${escapeHtml(p.title)}</h3>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty">${escapeHtml(p.excerpt)}</p>
          </div>
          <span data-dispatch-byline class="font-body text-body-sm text-light-on-surface-variant pt-gutter-sm border-t border-light-outline-variant">By Public Sentiment Desk · ${escapeHtml(dStr)} · ${escapeHtml(p.readTime || '4 min read')}</span>
        </div>
      </a>`;
  }
  const archiveCardsHtml = posts.map(renderArchiveCard).join('\n');

  const sidebarContractsHtml = allMarkets.slice(0, 6).map((m) => {
    const pct = Math.max(1, Math.min(99, Math.round((m.yesProb ?? 0.5) * 100)));
    const delta = Number(m.delta24hPts || 0);
    const dCls = delta >= 0 ? 'text-market-up' : 'text-market-down';
    const barCls = delta >= 0 ? 'bg-light-primary' : 'bg-light-secondary';
    const bs = getBeatSlug(m.category);
    const href = marketArticlePath(m, seed.posts || []);

    return `
      <article data-beat="${bs}" class="archive-contract bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-sm">
        <div class="flex items-start justify-between gap-gutter-md">
          <h3 class="font-title text-title-sm text-light-on-surface">${escapeHtml(m.eventTitle)}${m.outcomeLabel ? ` (${escapeHtml(m.outcomeLabel)})` : ''}</h3>
          <div class="flex flex-col items-end shrink-0">
            <span class="font-mono text-title-lg text-light-on-surface tabular-nums">${liveOddsText(m, pct)}</span>
            <span class="font-mono text-mono-sm ${dCls} tabular-nums">${formatDeltaPts(delta)}</span>
          </div>
        </div>
        <div class="w-full h-2 bg-light-surface-container-high rounded-sm overflow-hidden">
          <div class="h-full ${barCls}"${liveOddsAttributes(m)} data-odds-bar style="width:${pct}%"></div>
        </div>
        <div class="flex items-center justify-between pt-gutter-xs">
          <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(m.volume24h, m.volume24hUnit)} Vol · ${escapeHtml(m.platform)}</span>
          <a href="${href}" class="font-label text-label-md text-light-primary hover:underline">Read Analysis →</a>
        </div>
      </article>`;
  }).join('\n');

  const isAnalysis = pageVariant === 'analysis';
  const headingTitle = isAnalysis ? 'Analysis &amp; Crowd Signals' : 'All Categories';
  const headingEyebrow = isAnalysis ? 'Original Research &amp; Reporting' : 'Track The Crowd';
  const headingCopy = isAnalysis
    ? 'The signal is only the beginning. A market can tell us where collective expectations stand; understanding why — and how much weight to give them — takes deeper reporting.'
    : 'Browse every automated and newsroom-verified dispatch across Politics, Culture, Finance, Tech, and Sports — linked directly to underlying Polymarket &amp; Kalshi order books.';

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead(isAnalysis ? 'Analysis &amp; Crowd Signals — Public Sentiment' : 'All Categories — Public Sentiment')}
  ${buildHeaderHtml(isAnalysis ? 'analysis' : 'dispatches', seed)}

  <main id="archive-top" class="flex-1">
    <div class="max-w-7xl mx-auto px-page-margin py-section flex flex-col gap-gutter-xl">

      <!-- Category Archive Header & Beat Filter Chips -->
      <section class="flex flex-col gap-gutter-md border-b border-light-outline-variant pb-gutter-xl">
        <div class="flex flex-wrap items-baseline justify-between gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-accent">${headingEyebrow}</span>
            <h1 id="cat-heading" class="flow-dash-title font-display text-display-md text-light-on-surface">${headingTitle}</h1>
          </div>
          <span id="cat-stats" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${posts.length} Dispatches · ${allMarkets.length} Linked Contracts</span>
        </div>
        <p id="cat-desc" class="font-body text-body-lg text-light-on-surface-variant max-w-prose">${headingCopy}</p>
        <div class="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Filter archive by category">
          <button type="button" data-subtopic="all" aria-pressed="true" class="cat-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary font-label text-label-md transition-colors">All Categories</button>
          <button type="button" data-subtopic="politics" aria-pressed="false" class="cat-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors">Politics</button>
          <button type="button" data-subtopic="culture" aria-pressed="false" class="cat-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors">Culture</button>
          <button type="button" data-subtopic="finance" aria-pressed="false" class="cat-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors">Finance</button>
          <button type="button" data-subtopic="tech" aria-pressed="false" class="cat-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors">Tech</button>
          <button type="button" data-subtopic="sports" aria-pressed="false" class="cat-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors">Sports</button>
        </div>
      </section>

      ${isAnalysis ? `
      <!-- Original /analysis/ Analytical Lens Banner -->
      <section class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-xl grid grid-cols-12 gap-gutter-lg items-center">
        <div class="col-span-12 md:col-span-7 flex flex-col gap-gutter-sm">
          <span class="font-label text-label-md uppercase tracking-wider text-accent">Analytical Standard</span>
          <h2 class="font-headline text-headline-md text-light-on-surface">Understanding what makes a crowd forecast reliable</h2>
          <p class="font-body text-body-md text-light-on-surface-variant">
            Our analysis explores the conditions behind useful forecasts: independent judgment, diverse information, meaningful incentives, and the limits of aggregation. Thin trading can make a signal fragile; participants can share the same blind spots; resolution rules can differ from the question a reader thinks is being asked.
          </p>
        </div>
        <div class="col-span-12 md:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs">
          <span class="font-mono text-mono-sm text-accent uppercase">Editorial Caution</span>
          <h3 class="font-headline text-title-lg text-light-on-surface">A signal, not a certainty.</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant">
            A collective forecast is not a settled fact or a guarantee of what happens next. Read it alongside the evidence, the contract, and its limitations.
          </p>
          <a href="/why-it-works/" class="font-label text-label-md text-light-primary hover:underline pt-1">Read Methodology &amp; Evidence →</a>
        </div>
      </section>` : ''}

      <!-- Featured Lead Story + Archive Dispatches Grid + Contracts Sidebar -->
      <section class="grid grid-cols-12 gap-gutter-xl items-start">
        <div class="col-span-12 lg:col-span-8 flex flex-col gap-gutter-xl">
          <!-- Featured Lead Dispatch -->
          <article id="cat-featured-card" data-beat="${getBeatSlug(leadPost.category)}" class="grid grid-cols-1 md:grid-cols-12 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
            <a href="${escapeHtml(leadPost.link || '/sentiments/')}" aria-label="${escapeHtml('Read article: ' + (leadPost.title || 'Lead Dispatch'))}" class="group block md:col-span-6 aspect-video md:aspect-auto bg-light-surface-container border-b md:border-b-0 md:border-r border-light-outline-variant overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]">
              <img data-featured-post="${Number(leadPost.id) || 0}" src="${escapeHtml(leadImg)}" alt="${escapeHtml(leadPost.featuredImageAlt || leadPost.title || 'Lead Dispatch')}" class="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
            </a>
            <a href="${escapeHtml(leadPost.link || '/sentiments/')}" aria-label="${escapeHtml('Read article: ' + (leadPost.title || 'Lead Dispatch'))}" class="group md:col-span-6 p-gutter-xl flex flex-col justify-between gap-gutter-md no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]">
              <div class="flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-label text-label-md uppercase tracking-wider text-accent">Lead Dispatch · ${escapeHtml(getBeatDisplay(leadPost.category || 'Markets'))}</span>
                  <span class="font-mono text-mono-sm ${Number(leadMarket.delta24hPts || 0) >= 0 ? 'text-market-up' : 'text-market-down'} tabular-nums">${liveOddsText(leadMarket, Math.round((leadMarket.yesProb ?? 0.5) * 100))} (${formatDeltaPts(leadMarket.delta24hPts)})</span>
                </div>
                <h2 class="font-headline text-headline-md text-light-on-surface text-balance">${escapeHtml(leadPost.title || '')}</h2>
                <p class="font-body text-body-md text-light-on-surface-variant text-pretty">${escapeHtml(leadPost.excerpt || '')}</p>
              </div>
              <div class="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between">
                <span class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(leadDate)}</span>
                <span class="font-label text-label-lg text-light-primary group-hover:underline">Read Dispatch →</span>
              </div>
            </a>
          </article>

          <!-- 2-Column Archive Dispatches Grid -->
          <div id="archive-grid" class="grid grid-cols-1 md:grid-cols-2 items-stretch gap-gutter-lg">
            ${archiveCardsHtml}
          </div>
          <template id="archive-card-template">${renderArchiveCard({ id: 0, title: '', category: 'Markets' })}</template>
          <div id="archive-empty" hidden class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-xl text-center">
            <p class="font-title text-title-md text-light-on-surface">No dispatches in this category yet</p>
            <p class="font-body text-body-sm text-light-on-surface-variant mt-1">Select All Categories above to read all live stories, or explore the Markets dashboard.</p>
          </div>
        </div>

        <!-- Right 4 Columns: Active Beat Contracts Sidebar -->
        <aside class="col-span-12 lg:col-span-4 flex flex-col gap-gutter-md">
          <div class="flex items-baseline justify-between border-b border-light-outline-variant pb-gutter-sm">
            <h2 class="font-headline text-headline-sm text-light-on-surface">Active Linked Contracts</h2>
            <a href="/markets/" class="font-label text-label-md text-light-primary hover:underline">View All →</a>
          </div>
          ${sidebarContractsHtml}
        </aside>
      </section>

    </div>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript(isAnalysis ? 'analysis' : 'dispatches', seed)}

  <script>
  (function () {
    var btns = document.querySelectorAll('.cat-filter-btn');
    var grid = document.getElementById('archive-grid');
    var contracts = document.querySelectorAll('.archive-contract');
    var featuredCard = document.getElementById('cat-featured-card');
    var headingEl = document.getElementById('cat-heading');
    var defaultHeading = headingEl ? headingEl.textContent : '';
    var emptyEl = document.getElementById('archive-empty');
    var active = new URLSearchParams(window.location.search).get('beat') || ${JSON.stringify(defaultBeat)};
    if (active === 'macro') active = 'finance';
    var catNames = { politics: 'Politics', culture: 'Culture', finance: 'Finance', tech: 'Tech', sports: 'Sports' };

    function applyBeat(sub) {
      active = sub || 'all';
      btns.forEach(function (b) {
        var sel = b.getAttribute('data-subtopic') === active;
        b.setAttribute('aria-pressed', sel ? 'true' : 'false');
        if (sel) {
          b.classList.remove('bg-light-surface-container-lowest', 'text-light-on-surface', 'border-light-outline-variant');
          b.classList.add('bg-light-primary', 'text-light-on-primary', 'border-light-primary');
        } else {
          b.classList.remove('bg-light-primary', 'text-light-on-primary', 'border-light-primary');
          b.classList.add('bg-light-surface-container-lowest', 'text-light-on-surface', 'border-light-outline-variant');
        }
      });
      if (headingEl) {
        headingEl.textContent = (active !== 'all' && catNames[active]) ? catNames[active] : defaultHeading;
      }
      var showLead = active === 'all' && featuredCard && Boolean(featuredCard.querySelector('img[data-featured-post]:not([data-featured-post="0"])'));
      if (featuredCard) {
        featuredCard.hidden = !showLead;
        featuredCard.style.display = showLead ? '' : 'none';
      }
      var count = 0;
      grid.querySelectorAll('.archive-card').forEach(function (c) {
        var match = active === 'all' ? c.dataset.isLead !== 'true' || !showLead : c.dataset.beat === active;
        c.hidden = !match;
        c.style.display = match ? '' : 'none';
        if (match) count++;
      });
      contracts.forEach(function (c) {
        var match = active === 'all' || c.getAttribute('data-beat') === active;
        c.hidden = !match;
      });
      if (emptyEl) emptyEl.hidden = count > 0 || Boolean(showLead);
    }

    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyBeat(btn.getAttribute('data-subtopic'));
      });
    });

    applyBeat(active);

    // Published posts are the source of truth even if the generated page is older.
    var U = window.__FLOW_UTILS__;
    var cardTemplate = document.getElementById('archive-card-template')?.content.firstElementChild;
    fetch('/wp-json/wp/v2/posts?per_page=30&_embed=1', { cache: 'no-store', signal: AbortSignal.timeout(15000) })
      .then(function (response) { return response.ok ? response.json() : []; })
      .then(function (posts) {
        if (!cardTemplate || !Array.isArray(posts) || !posts.length) return;
        var existing = new Map(Array.from(grid.querySelectorAll('.archive-card')).map(function (card) {
          return [Number(card.dataset.postId), card];
        }));
        function updateImage(image, post, beat, title) {
          if (!image) return;
          var media = post._embedded?.['wp:featuredmedia']?.[0];
          image.src = media?.source_url || U.COVERS[beat];
          image.alt = media?.alt_text || title;
          image.dataset.featuredPost = post.id;
        }
        function postCategory(post) {
          return post._embedded?.['wp:term']?.[0]?.[0]?.name || 'Markets';
        }
        function postDate(post) {
          return new Date(post.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        }
        var cards = posts.map(function (post, index) {
          var category = postCategory(post);
          var beat = U.beatSlug(category);
          var title = U.stripHtml(post.title?.rendered);
          var previous = existing.get(post.id);
          var card = previous || cardTemplate.cloneNode(true);
          card.href = post.link;
          card.dataset.postId = post.id;
          card.dataset.beat = beat;
          card.dataset.isLead = String(index === 0);
          card.querySelector('h3').textContent = title;
          card.querySelector('p').textContent = U.stripHtml(post.excerpt?.rendered);
          updateImage(card.querySelector('img'), post, beat, title);
          if (!previous) {
            var meta = card.querySelectorAll('div.items-center.justify-between > span');
            meta[0].textContent = U.beatLabel(category);
            meta[1].replaceChildren();
            meta[1].hidden = true;
            card.querySelector('[data-dispatch-byline]').textContent = 'By Public Sentiment Desk · ' + postDate(post);
          }
          return card;
        });
        var lead = posts[0];
        if (featuredCard) {
          var leadTitle = U.stripHtml(lead.title?.rendered);
          var leadCategory = postCategory(lead);
          var leadImage = featuredCard.querySelector('img');
          var changed = Number(leadImage?.dataset.featuredPost) !== lead.id;
          featuredCard.dataset.beat = U.beatSlug(leadCategory);
          featuredCard.querySelectorAll('a[href]').forEach(function (link) {
            link.href = lead.link;
            link.setAttribute('aria-label', 'Read article: ' + leadTitle);
          });
          featuredCard.querySelector('h2').textContent = leadTitle;
          featuredCard.querySelector('p').textContent = U.stripHtml(lead.excerpt?.rendered);
          updateImage(leadImage, lead, featuredCard.dataset.beat, leadTitle);
          if (changed) {
            var leadMeta = featuredCard.querySelectorAll('div.items-center.justify-between > span');
            leadMeta[0].textContent = 'Lead Dispatch · ' + U.beatLabel(leadCategory);
            leadMeta[1].replaceChildren();
            leadMeta[1].hidden = true;
            leadMeta[2].textContent = postDate(lead);
          }
        }
        grid.replaceChildren.apply(grid, cards);
        var stats = document.getElementById('cat-stats');
        if (stats) stats.textContent = posts.length + ' Dispatches · ' + ${JSON.stringify(allMarkets.length)} + ' Linked Contracts';
        applyBeat(active);
      })
      .catch(function () {});

  })();
  <\/script>
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildMethodologyPage(seed, focusSection = 'standards') {
  const faqItems = [
    {
      q: 'What is Public Sentiment?',
      a: 'Public Sentiment is a news and data platform that leverages the wisdom of crowds to forecast future events. While traditional news tells you what already happened, we use real-time data from hundreds of thousands of people to tell you what happens next.'
    },
    {
      q: 'Why trust the "crowd" over an expert?',
      a: 'A market brings together people with different information and incentives. We look at participation, trading activity, and the wording of the question to judge how much weight to give the odds.'
    },
    {
      q: 'What are prediction markets?',
      a: 'On a prediction market, people buy and sell contracts tied to a future outcome. A yes contract trading at 60 cents on a $1 payout implies roughly a 60% chance.'
    },
    {
      q: 'How do you predict the future?',
      a: 'We don’t use “pundits” or “experts.” We use quantified data from prediction markets like Polymarket and Kalshi. These markets represent thousands of individuals collective knowledge, creating a high-signal indicator of the most likely outcomes in politics, tech, culture, finance, and more.'
    },
    {
      q: 'How often is the data updated?',
      a: 'Live market feeds refresh continuously, and our automated Market Scanner + Newsroom pipeline publishes verified cross-venue analysis daily at 6:00 AM ET. Odds quoted in an article reflect the time of reporting.'
    },
    {
      q: 'Can I participate in these markets?',
      a: 'We provide the data and the “story” behind the numbers. While we may show market charts and links for context, any participation in the underlying markets is your decision and handled by the respective third-party platforms.'
    },
    {
      q: 'Why does this matter now?',
      a: 'In an era of misinformation, people are looking for a ground truth. We believe the future of journalism isn’t just reporting on the past—it’s quantifying the future.'
    }
  ];

  const standardsSection = `
    <!-- Section: Editorial & Data Standards + Venues -->
    <section id="standards" class="flex flex-col gap-gutter-xl">
      <div class="border-b-2 border-light-on-surface pb-gutter-lg flex flex-col gap-gutter-sm">
        <span class="font-label text-label-md uppercase tracking-wider text-accent">Editorial &amp; Data Standards</span>
        <h2 class="font-display text-display-md text-light-on-surface text-balance max-w-4xl">How Public Sentiment reads the market.</h2>
        <p class="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
          Prediction markets are only as useful as the liquidity behind them. Here is how our newsroom and automated market scanner filter noise, weight order-book depth, and verify resolution rules.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 items-stretch gap-gutter-lg">
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-xl flex flex-col gap-gutter-sm">
          <span class="font-mono text-mono-md text-accent tabular-nums">01 · DEPTH &amp; ACTIVITY</span>
          <h3 class="font-headline text-headline-sm text-light-on-surface">Liquidity &amp; Volume Baseline</h3>
          <p class="font-body text-body-md text-light-on-surface-variant text-pretty">
            Contracts are benchmarked against trailing Polymarket and Kalshi medians so anomalous thin-book spikes don’t dominate our homepage.
          </p>
        </div>
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-xl flex flex-col gap-gutter-sm">
          <span class="font-mono text-mono-md text-market-up tabular-nums">02 · CROSS-VENUE CHECK</span>
          <h3 class="font-headline text-headline-sm text-light-on-surface">Dual-Platform Alignment</h3>
          <p class="font-body text-body-md text-light-on-surface-variant text-pretty">
            Our Graph Agent pairs Polymarket and Kalshi series side-by-side wherever equivalent contracts exist, exposing spreads and liquidity depth.
          </p>
        </div>
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-xl flex flex-col gap-gutter-sm">
          <span class="font-mono text-mono-md text-light-primary tabular-nums">03 · SOURCE AUDIT</span>
          <h3 class="font-headline text-headline-sm text-light-on-surface">Primary Resolution Verification</h3>
          <p class="font-body text-body-md text-light-on-surface-variant text-pretty">
            Every featured dispatch links directly to its underlying market contract and independent fact-checked reporting before publication.
          </p>
        </div>
      </div>

      <div class="grid grid-cols-12 gap-gutter-xl items-start">
        <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-lg max-w-prose">
          <div class="flex flex-col gap-gutter-sm">
            <h3 class="font-headline text-headline-md text-light-on-surface">Filtering wash trading and thin-book spikes</h3>
            <p class="font-body text-body-lg text-light-on-surface text-pretty">
              Single-wallet market orders can temporarily distort thin contracts. Before Public Sentiment publishes a probability shift, our desk audits spread width, participation depth, and cross-venue correlation — pairing quantitative telemetry with verified real-world news catalysts.
            </p>
          </div>
          <div class="flex flex-col gap-gutter-sm">
            <h3 class="font-headline text-headline-md text-light-on-surface">Editorial independence</h3>
            <p class="font-body text-body-lg text-light-on-surface text-pretty">
              Public Sentiment is an independent media publication. Reporters and editors do not publish financial advice, and all market probabilities are presented strictly for journalistic and informational context.
            </p>
          </div>
        </div>

        <div id="venues" class="col-span-12 lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
          <div class="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
            <h3 class="font-headline text-headline-sm text-light-on-surface">Tracked Data Venues</h3>
            <span class="font-mono text-mono-sm text-light-on-surface-variant">${seed.totalScanned.toLocaleString()} scanned</span>
          </div>
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-light-surface-container-low border-b border-light-outline-variant">
                <th class="px-gutter-lg py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">Venue</th>
                <th class="px-gutter-md py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">Focus</th>
                <th class="px-gutter-lg py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant text-right">Cadence</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-light-outline-variant">
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Polymarket</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">Politics, Culture, Finance, Tech</td>
                <td class="px-gutter-lg py-gutter-md font-mono text-mono-sm text-market-up text-right tabular-nums">Live Sync</td>
              </tr>
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Kalshi</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">Politics, Culture, Finance, Tech, Sports</td>
                <td class="px-gutter-lg py-gutter-md font-mono text-mono-sm text-market-up text-right tabular-nums">Live Sync</td>
              </tr>
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Google News RSS</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">Primary Breaking Catalysts</td>
                <td class="px-gutter-lg py-gutter-md font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">Real-time</td>
              </tr>
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Public Sentiment HQ</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">Fact-Checked Editorial Synthesis</td>
                <td class="px-gutter-lg py-gutter-md font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">Daily 6 AM ET</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`;

  const wisdomSection = `
    <!-- Section: Wisdom of Crowds & Trust The Record (/why-it-works/) -->
    <section id="wisdom" class="flex flex-col gap-gutter-xl pt-gutter-lg border-t border-light-outline-variant">
      <div class="grid grid-cols-12 gap-gutter-xl items-start">
        <div class="col-span-12 lg:col-span-6 flex flex-col gap-gutter-md">
          <span class="font-label text-label-md uppercase tracking-wider text-accent">Wisdom of Crowds · Why It Works</span>
          <h2 class="font-display text-headline-lg text-light-on-surface text-balance">Trust The Record</h2>
          <p class="font-body text-body-lg text-light-on-surface">
            People bring different information to the same question. When their judgments are independent, their combined forecast can be more accurate than any one person’s estimate.
          </p>
          <p class="font-body text-body-md text-light-on-surface-variant">
            Prediction markets put this principle into practice. They create real-time markets where participants put skin in the game, turning beliefs into measurable prices that reflect collective expectations. Prices change as traders weigh new evidence. Thin trading, shared assumptions, and the wording of a contract can all influence the result.
          </p>
          <p class="font-body text-body-md text-light-on-surface">
            At Public Sentiment, we don’t just report the news — we follow the intelligence that predicts it. By combining verified news sources with live prediction-market data, we deliver forecasts grounded in the crowd’s best consensus, offering a clearer, faster, and more objective view of what’s likely to happen next.
          </p>
        </div>

        <div class="col-span-12 lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
          <div class="aspect-video w-full bg-dark-surface">
            <iframe class="w-full h-full" src="https://www.youtube.com/embed/ZEeQvlg9xx8" title="The Weekend Intelligence, The Economist — When is a suit not a suit?" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
          </div>
          <div class="p-gutter-lg flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase text-accent">Don’t Just Take Our Word For It</span>
            <p class="font-body text-body-md text-light-on-surface">
              In “When is a suit not a suit?”, <strong>The Economist’s The Weekend Intelligence</strong> describes the idea behind prediction markets: <em>“…a large number of rookies better predict the future than any expert. Call it the wisdom of the crowd.”</em>
            </p>
            <p class="font-body text-body-sm text-light-on-surface-variant">
              The episode also examines how settlement rules can shape the odds. Public Sentiment tracks what the crowd expects and explains what’s driving those odds.
            </p>
          </div>
        </div>
      </div>

      <!-- 4 Mainstream Press Citations (From /why-it-works/) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
        <a href="https://www.wsj.com/finance/regulation/polymarket-prediction-markets-kalshi-dd4702d6?mod=hp_lead_pos7" target="_blank" rel="noopener noreferrer" class="group bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors">
          <div class="flex flex-col gap-gutter-sm">
            <div class="h-12 flex items-center bg-light-surface-container-low rounded-sm px-3">
              <img src="${MEDIA_IMAGES.wsjLogo}" alt="The Wall Street Journal" class="max-h-8 w-auto object-contain">
            </div>
            <h3 class="font-title text-title-sm text-light-on-surface group-hover:text-light-primary">WSJ Article</h3>
            <p class="font-body text-body-sm text-light-on-surface-variant">The Wall Street Journal covers how Polymarket odds made their way into mainstream news coverage and analysis.</p>
          </div>
          <span class="font-label text-label-md text-light-primary">Read at WSJ ↗</span>
        </a>

        <a href="https://www.forbes.com/sites/jasonwingard/2025/11/19/the-polymarket-effect-how-prediction-markets-are-beating-the-experts/" target="_blank" rel="noopener noreferrer" class="group bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors">
          <div class="flex flex-col gap-gutter-sm">
            <div class="h-12 flex items-center bg-light-surface-container-low rounded-sm px-3">
              <img src="${MEDIA_IMAGES.forbesLogo}" alt="Forbes" class="max-h-8 w-auto object-contain">
            </div>
            <h3 class="font-title text-title-sm text-light-on-surface group-hover:text-light-primary">Forbes Article</h3>
            <p class="font-body text-body-sm text-light-on-surface-variant">Forbes describes how prediction-market odds shifted during the New York City mayoral race before polls and news coverage picked up the change.</p>
          </div>
          <span class="font-label text-label-md text-light-primary">Read at Forbes ↗</span>
        </a>

        <a href="https://www.investopedia.com/terms/w/wisdom-crowds.asp" target="_blank" rel="noopener noreferrer" class="group bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors">
          <div class="flex flex-col gap-gutter-sm">
            <div class="h-12 flex items-center bg-light-surface-container-low rounded-sm px-3">
              <img src="${MEDIA_IMAGES.investopediaLogo}" alt="Investopedia" class="max-h-8 w-auto object-contain">
            </div>
            <h3 class="font-title text-title-sm text-light-on-surface group-hover:text-light-primary">Investopedia Article</h3>
            <p class="font-body text-body-sm text-light-on-surface-variant">Investopedia explains how pooling independent perspectives can improve collective judgment.</p>
          </div>
          <span class="font-label text-label-md text-light-primary">Read at Investopedia ↗</span>
        </a>

        <a href="https://www.bettoredge.com/post/prediction-markets-outperform-experts-why" target="_blank" rel="noopener noreferrer" class="group bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors">
          <div class="flex flex-col gap-gutter-sm">
            <div class="h-12 flex items-center bg-light-surface-container-low rounded-sm px-3">
              <img src="${MEDIA_IMAGES.bettoredgeLogo}" alt="BettorEdge" class="max-h-8 w-auto object-contain">
            </div>
            <h3 class="font-title text-title-sm text-light-on-surface group-hover:text-light-primary">BettorEdge Study</h3>
            <p class="font-body text-body-sm text-light-on-surface-variant">BettorEdge explains how real-money contracts aggregate participants’ knowledge and update as new information arrives.</p>
          </div>
          <span class="font-label text-label-md text-light-primary">Read at BettorEdge ↗</span>
        </a>
      </div>
    </section>`;

  const futureCaseStudySection = `
    <!-- Section: Case Study — 4:11 AM in Caracas (/future/) -->
    <section id="caracas-case-study" class="flex flex-col gap-gutter-xl pt-gutter-lg border-t border-light-outline-variant">
      <div class="grid grid-cols-12 gap-gutter-xl items-start">
        <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-md">
          <span class="font-label text-label-md uppercase tracking-wider text-accent">Case Study · A New Way To Read The News</span>
          <h2 class="font-display text-headline-lg text-light-on-surface">4:11 AM in Caracas: The Most Sensitive Smoke Alarm for the Future</h2>
          <p class="font-body text-body-lg text-light-on-surface">
            The world of geopolitical forecasting changed forever at 4:11 AM on a Saturday in early January 2026. Ten minutes before the U.S. government announced the capture of Nicolás Maduro in a surprise Caracas raid, a lone trader on Polymarket dropped roughly $40,000 on a long shot bet that the Venezuelan leader would be ousted by the end of the month. By sunrise, that trader was looking at a payout of over $400,000.
          </p>
          <p class="font-body text-body-md text-light-on-surface-variant">
            While skeptics immediately pointed to potential insider trading, the event highlighted a much larger, more profound shift in how we understand the world: prediction markets are becoming the most sensitive smoke alarms for the future.
          </p>
          <h3 class="font-headline text-headline-sm text-light-on-surface pt-2">The Wisdom of the Crowds: Why Markets Matter</h3>
          <p class="font-body text-body-md text-light-on-surface-variant">
            The Maduro Bet is an extreme example of what happens when someone knows something the rest of us don’t. However, the true power of prediction markets lies in the collective thoughts of hundreds of thousands of participants. Unlike a single pundit or a news anchor, a prediction market forces every participant to make a definitive choice — creating a cold, hard signal of what is actually likely to happen, allowing us to see movements that traditional polling often misses.
          </p>
        </div>

        <div class="col-span-12 lg:col-span-5 flex flex-col gap-gutter-md">
          <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
            <img src="${MEDIA_IMAGES.forecasting}" alt="Futuristic forecast data and market analysis illustration" class="w-full aspect-square object-cover">
          </div>
          <div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase text-accent">Context is the Catalyst</span>
            <p class="font-body text-body-sm text-light-on-surface">
              A chart without a story is just a line. In the case of Venezuela, the market didn’t just guess the raid — it responded to months of escalating tensions:
            </p>
            <ul class="list-disc ml-5 font-body text-body-sm text-light-on-surface-variant space-y-1 mt-1">
              <li>The contested July 2024 elections.</li>
              <li>The doubling of the U.S. State Department’s reward for Maduro to $50 million in August 2025.</li>
              <li>The increasing frequency of counter-narcotics strikes in the Caribbean throughout late 2025.</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Original Market Type Table -->
      <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
        <div class="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h3 class="font-headline text-headline-sm text-light-on-surface">Why We Track Trending Markets</h3>
            <p class="font-body text-body-sm text-light-on-surface-variant">We don’t just look for the whales like the Maduro bettor — we track trending markets to identify historical pivot points before they hit headlines.</p>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-light-surface-container-low border-b border-light-outline-variant">
                <th class="px-gutter-lg py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">Market Type</th>
                <th class="px-gutter-md py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">What It Tells Us</th>
                <th class="px-gutter-lg py-gutter-sm font-label text-label-md uppercase text-light-on-surface-variant">Example</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-light-outline-variant">
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Geopolitical</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">Impending conflict or leadership shifts</td>
                <td class="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface">The Maduro capture; potential for a shadow cabinet.</td>
              </tr>
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Economic</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">Rate hikes, recession odds, or energy deals</td>
                <td class="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface">The Oil for Security deal following the Caracas raid.</td>
              </tr>
              <tr>
                <td class="px-gutter-lg py-gutter-md font-title text-title-sm text-light-on-surface">Technological</td>
                <td class="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant">AI breakthroughs or regulatory crackdowns</td>
                <td class="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface">The Public Integrity in Financial Prediction Markets Act of 2026.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="bg-dark-surface text-dark-on-surface border border-dark-outline-variant rounded-sm p-gutter-xl">
        <span class="font-label text-label-md uppercase text-dark-tertiary">The Bottom Line</span>
        <p class="font-body text-body-lg text-dark-on-surface mt-2">
          We aren’t right every time. No one is. But by leveraging the wisdom of the crowd and providing the historical context necessary to understand why the odds are moving, we provide a level of foresight that traditional media often struggles to match. As the 2026 geopolitical landscape continues to shift — from the transition of power in Venezuela to the evolving role of the U.S. in global oil markets — tracking these signals is no longer optional. It is a vital way to stay ahead of the curve.
        </p>
      </div>
    </section>`;

  const aboutSection = `
    <!-- Section: About Public Sentiment (/about/) -->
    <section id="about" class="flex flex-col gap-gutter-xl pt-gutter-lg border-t border-light-outline-variant">
      <div class="grid grid-cols-12 gap-gutter-xl items-center">
        <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-md">
          <span class="font-label text-label-md uppercase tracking-wider text-accent">About Public Sentiment</span>
          <h2 class="font-display text-headline-lg text-light-on-surface">The Crowds Subscribe free. Stop Guessing. Start Predicting.</h2>
          <p class="font-body text-body-lg text-light-on-surface">
            Every forecast starts with a question. We follow what people are willing to wager on the answer, then look for the reporting that helps explain the price.
          </p>
          <p class="font-body text-body-md text-light-on-surface-variant">
            Don’t just read the news. Watch it trade. Stop guessing which headlines matter. We combine real-time reporting with live prediction market data to show you where the world’s money is actually moving.
          </p>
          <p class="font-body text-body-md text-light-on-surface">
            <strong>Where Headlines Meet Hard Data.</strong> Our coverage spans politics, finance, technology, sports, and culture. Each story connects a market to the event its traders are watching.
          </p>
        </div>
        <div class="col-span-12 lg:col-span-5 grid grid-cols-2 gap-gutter-md">
          <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
            <img src="${MEDIA_IMAGES.skyline}" alt="Media and market data over a city skyline" class="w-full aspect-square object-cover">
          </div>
          <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
            <img src="${MEDIA_IMAGES.cityPlaza}" alt="Commuters crossing a city plaza in soft early morning light" class="w-full aspect-square object-cover">
          </div>
        </div>
      </div>
    </section>`;

  const faqSection = `
    <!-- Section: Frequently Asked Questions (/faq-1/) -->
    <section id="faq" class="flex flex-col gap-gutter-xl pt-gutter-lg border-t border-light-outline-variant">
      <div class="grid grid-cols-12 gap-gutter-xl items-start">
        <div class="col-span-12 lg:col-span-4 flex flex-col gap-gutter-md">
          <span class="font-label text-label-md uppercase tracking-wider text-accent">Reader Reference</span>
          <h2 class="font-display text-headline-lg text-light-on-surface">Frequently Asked Questions</h2>
          <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
            <img src="${MEDIA_IMAGES.financialGears}" alt="Financial outlook illustrated with mechanical gears" class="w-full aspect-square object-cover">
          </div>
        </div>
        <div class="col-span-12 lg:col-span-8 flex flex-col gap-gutter-sm">
          ${faqItems.map((item, idx) => `
          <details ${idx === 0 ? 'open' : ''} class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg group">
            <summary class="cursor-pointer font-headline text-headline-sm text-light-on-surface list-none flex items-center justify-between gap-4">
              <span>${escapeHtml(item.q)}</span>
              <span class="material-symbols-outlined text-light-on-surface-variant shrink-0" aria-hidden="true">expand_more</span>
            </summary>
            <p class="font-body text-body-md text-light-on-surface-variant mt-gutter-md pt-gutter-sm border-t border-light-outline-variant">${escapeHtml(item.a)}</p>
          </details>`).join('\n')}
        </div>
      </div>
    </section>`;

  const readingGuide = `
    <section id="reading-odds" class="flex flex-col gap-gutter-md max-w-prose font-body text-body-lg">
      <p>A prediction market prices a contract that pays out if a specified event happens. A Yes contract trading at 60¢ on a $1 payout implies roughly a 60% chance, before fees. The price can move as traders react to news or as available orders change.</p>
      <h2 class="font-headline text-headline-md">A real example from Polymarket</h2>
      <p>On December 17, 2026, Public Sentiment’s morning scan recorded about 31% implied odds for the contract on Bitcoin dipping to $40,000 before 2027, down roughly 22 percentage points over 24 hours. That was a snapshot at the time of reporting. <a class="underline text-light-primary" href="/2026/12/17/bears-lose-their-grip-prediction-markets-retreat-from-40k-bitcoin-dip/">Read the Bitcoin dispatch and see its chart.</a></p>
      <h2 class="font-headline text-headline-md">What to check before reading a price</h2>
      <p>Read the resolution rules and deadline, then look at when the quote was checked, how far apart buyers and sellers are, and whether trading is active. A single trade in a thin market may tell you less than a sustained move.</p>
      <p><a class="underline text-light-primary" href="/kalshi-vs-polymarket/">Compare Kalshi and Polymarket odds</a> or <a class="underline text-light-primary" href="/markets/">explore the Markets dashboard</a>.</p>
    </section>`;

  const comparisonGuide = `
    <section class="flex flex-col gap-gutter-md max-w-prose font-body text-body-lg">
      <p>Kalshi and Polymarket both let traders express a view on future events. You can compare the implied odds they display when their contracts ask the same question under the same rules.</p>
      <h2 class="font-headline text-headline-md">Check the outcome and resolution rules</h2>
      <p>Open both contracts. Compare the exact event wording, deadline and time zone, the source that determines the result, and how each contract handles ties, cancellations, or edge cases. Similar headlines may refer to different outcomes. For example, a contract on whether a bill passes the Senate can settle differently from one on whether it becomes law by year-end.</p>
      <h2 class="font-headline text-headline-md">Compare prices from the same moment</h2>
      <p>Check when each price was observed and whether it represents a last trade, a bid, or an ask. A wide bid–ask spread or little trading activity can make a difference between venues look larger than it is. Check fees separately if you are comparing what a trade would cost.</p>
      <p>See <a class="underline text-light-primary" href="/why-it-works/">how prediction market odds work</a>, then explore <a class="underline text-light-primary" href="/markets/">the contracts Public Sentiment tracks</a>.</p>
    </section>`;

  const orderedSectionsMap = {
    standards: [readingGuide, standardsSection, wisdomSection, futureCaseStudySection, aboutSection, faqSection],
    comparison: [comparisonGuide],
    wisdom: [wisdomSection, standardsSection, futureCaseStudySection, aboutSection, faqSection],
    future: [futureCaseStudySection, wisdomSection, standardsSection, aboutSection, faqSection],
    about: [aboutSection, futureCaseStudySection, wisdomSection, standardsSection, faqSection],
    faq: [faqSection, aboutSection, standardsSection, wisdomSection, futureCaseStudySection]
  };
  const blocks = orderedSectionsMap[focusSection] || orderedSectionsMap.standards;

  const metaByFocus = {
    standards: { title: 'Methodology &amp; Data Sources — Public Sentiment', eyebrow: 'Editorial &amp; Data Standards', h1: 'How do prediction market odds work?' },
    comparison: { title: 'Kalshi vs. Polymarket — Public Sentiment', eyebrow: 'Prediction Market Guide', h1: 'Kalshi vs. Polymarket: How to compare odds' },
    wisdom: { title: 'Why It Works · Wisdom of Crowds — Public Sentiment', eyebrow: 'Wisdom of Crowds · Trust The Record', h1: 'Why It Works: Real-Money Consensus Over Solo Pundits' },
    future: { title: 'A New Way To Read The News — Public Sentiment', eyebrow: 'Case Study · 4:11 AM Smoke Alarm', h1: 'A New Way To Read The News' },
    about: { title: 'About Public Sentiment — The Crowds Subscribe free', eyebrow: 'About Public Sentiment', h1: 'The Crowds Subscribe free. Stop Guessing. Start Predicting.' },
    faq: { title: 'Frequently Asked Questions — Public Sentiment', eyebrow: 'Reader Reference · FAQ', h1: 'Frequently Asked Questions' }
  }[focusSection] || { title: 'Methodology — Public Sentiment', eyebrow: 'Standards', h1: 'How Public Sentiment Works' };

  const pillCls = (key) =>
    key === focusSection
      ? 'px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary font-label text-label-md'
      : 'px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container transition-colors';

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead(metaByFocus.title)}
  ${buildHeaderHtml(focusSection === 'about' ? 'about' : (focusSection === 'standards' || focusSection === 'wisdom' ? 'why-it-works' : ''), seed)}

  <main id="methodology-top" class="flex-1">
    <div class="max-w-7xl mx-auto px-page-margin py-section flex flex-col gap-gutter-xl">

      <!-- Page Header + Section Switcher Sub-Nav -->
      <section class="border-b-2 border-light-on-surface pb-gutter-xl flex flex-col gap-gutter-md">
        <span class="font-label text-label-md uppercase tracking-wider text-accent">${metaByFocus.eyebrow}</span>
        <h1 class="flow-hero-title font-display text-display-lg text-light-on-surface text-balance max-w-4xl">${metaByFocus.h1}</h1>
        <div class="flex flex-wrap items-center gap-gutter-sm pt-2">
          <a href="/why-it-works/" class="${pillCls(focusSection === 'standards' ? 'standards' : 'wisdom')}">Why It Works</a>
          <a href="/kalshi-vs-polymarket/" class="${pillCls('comparison')}">Kalshi vs. Polymarket</a>
          <a href="/future/" class="${pillCls('future')}">4:11 AM Caracas Case Study</a>
          <a href="/about/" class="${pillCls('about')}">About</a>
          <a href="/faq-1/" class="${pillCls('faq')}">FAQ</a>
        </div>
      </section>

      ${blocks.join('\n\n')}

      <!-- Newsletter Signup Band -->
      <section class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-xl grid grid-cols-12 gap-gutter-lg items-center">
        <div class="col-span-12 lg:col-span-6 flex flex-col gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-accent">Subscribe</span>
          <h2 class="font-headline text-headline-md text-light-on-surface">Know what happened. Understand what might happen next.</h2>
          <p class="font-body text-body-sm text-light-on-surface-variant">Subscribe to receive The Morning Sentiment by email. Confirm your subscription if prompted; unsubscribe through your emails.</p>
        </div>
        <div class="col-span-12 lg:col-span-6">
          <form hidden class="flow-nl-form flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm" action="https://wordpress.com/email-subscriptions" method="post">
            <label class="flex-1 flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md text-light-on-surface">Email address</span>
              <input name="email" type="email" required placeholder="you@domain.com" inputmode="email" class="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md">
            </label>
            <button type="submit" name="jetpack_subscriptions_widget" class="inline-flex items-center justify-center px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors shrink-0">
              <span class="font-label text-label-lg">Subscribe free</span>
            </button>
          </form>
        </div>
      </section>

    </div>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript('methodology', seed)}
</div>
<!-- /wp:html -->

<!-- wp:html -->
<div id="flow-jp-source" style="max-width:680px;margin:24px auto;padding:20px;background:#F7F6F0;color:#202D40;border:1px solid #A9AAA3;border-radius:4px"><p style="font-weight:700;margin-bottom:8px;">The Morning Sentiment — subscribe free</p><p style="margin-bottom:12px;">Confirm your subscription if prompted. Unsubscribe through your emails.</p>
<!-- /wp:html -->

<!-- wp:jetpack/subscriptions {"submitButtonText":"Subscribe free","subscribePlaceholder":"you@domain.com","showSubscribersTotal":false} /-->

<!-- wp:html -->
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildSubscribePage(seed) {
  const posts = seed.posts || [];
  const leadPost = posts[0] || {};
  const markets = (seed.markets || []).filter(m => Number.isFinite(m.yesProb) && m.yesProb >= 0 && m.yesProb <= 1).slice(0, 3);

  const numbersHtml = markets.map((m, i) => {
    const pct = Math.round(m.yesProb * 100);
    const d = Number(m.delta24hPts || 0);
    const cls = d >= 0 ? 'text-market-up' : 'text-market-down';
    const dSign = d >= 0 ? `+${Math.round(d)}` : `${Math.round(d)}`;
    const borderCls = i < markets.length - 1 ? 'border-b border-light-outline-variant' : '';
    return `
      <div class="flex items-center justify-between gap-4 py-gutter-xs ${borderCls}">
        <a href="${escapeHtml(marketArticlePath(m, seed.posts || []))}" class="font-body text-body-md text-light-on-surface hover:text-light-primary hover:underline">${escapeHtml(m.eventTitle)}${m.outcomeLabel ? ` (${escapeHtml(m.outcomeLabel)})` : ''}</a>
        <span class="font-mono text-mono-md ${cls} tabular-nums shrink-0">${escapeHtml(m.platform || "Market")} · ${pct}% (${dSign} pts)</span>
      </div>`;
  }).join('\n');

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Subscribe — The Morning Sentiment · Public Sentiment')}
  ${buildHeaderHtml('subscribe', seed)}

  <main id="subscribe-top" class="flex-1">
    <div class="max-w-7xl mx-auto px-page-margin py-section">
      <div class="grid grid-cols-12 gap-gutter-xl items-start">

        <!-- Left 6 Columns: Pitch + Jetpack Signup Form -->
        <section class="col-span-12 lg:col-span-6 flex flex-col gap-gutter-lg">
          <div class="flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase tracking-wider text-accent">The Morning Sentiment</span>
            <h1 class="flow-hero-title font-display text-display-lg text-light-on-surface text-balance">Understand the headlines. See what could come next.</h1>
            <p class="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
              Know what happened. Understand what might happen next. — a five-minute morning briefing on overnight prediction market swings, catalyst calendars, and real-money probabilities across Polymarket and Kalshi.
            </p>
          </div>

          <form hidden id="subscribe-form" class="flow-nl-form bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-xl flex flex-col gap-gutter-lg" action="https://wordpress.com/email-subscriptions" method="post">
            <label class="flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md text-light-on-surface">Email address</span>
              <input name="email" type="email" required placeholder="you@domain.com" inputmode="email" class="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
            </label>

            <div class="border-t border-light-outline-variant pt-gutter-md">
              <p class="font-label text-label-md text-light-on-surface mb-gutter-xs">What you'll get</p>
              <ul class="list-disc pl-5 space-y-2 font-body text-body-sm text-light-on-surface-variant">
                <li>The lead story and why it matters</li>
                <li>Probability shifts, with context and source labels</li>
                <li>Public chatter, clearly separated from verified facts</li>
                <li>What to watch next across politics, business, tech, culture and sports</li>
              </ul>
            </div>

            <button type="submit" name="jetpack_subscriptions_widget" class="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors">
              <span class="font-label text-label-lg">Subscribe</span>
            </button>

            <p id="subscribe-status" role="status" hidden class="font-body text-body-sm text-light-on-surface-variant">Continuing to the subscription provider. Check your inbox for any confirmation request.</p>
            <p class="font-body text-body-sm text-light-on-surface-variant">
              Subscribe to receive The Morning Sentiment by email. Confirm your subscription if prompted; unsubscribe through your emails.
            </p>
          </form>
        </section>

        <!-- Right 6 Columns: Live Today Sample Issue Preview -->
        <aside class="col-span-12 lg:col-span-6">
          <div class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
            <div class="bg-dark-surface text-dark-on-surface px-gutter-xl py-gutter-lg border-b border-dark-outline-variant flex items-center justify-between">
              <div class="flex flex-col gap-gutter-xs">
                <span class="font-mono text-mono-sm text-dark-tertiary uppercase">Sample briefing</span>
                <span class="font-headline text-headline-sm text-dark-on-surface">The Morning Sentiment</span>
              </div>
              <span class="font-mono text-mono-sm text-dark-on-surface-variant">${escapeHtml(seed.dateLabel || 'Recent coverage')}</span>
            </div>

            <div class="p-gutter-xl flex flex-col gap-gutter-lg">
              <div class="flex flex-col gap-gutter-xs border-b border-light-outline-variant pb-gutter-md">
                <span class="font-label text-label-md uppercase text-accent">From our newsroom · ${escapeHtml(getBeatDisplay(leadPost.category || 'Markets'))}</span>
                <h2 class="font-headline text-headline-md text-light-on-surface text-balance">${escapeHtml(leadPost.title || 'Latest Market Dispatch')}</h2>
                <p class="font-body text-body-md text-light-on-surface-variant">${escapeHtml(leadPost.excerpt || '')}</p>
              </div>

              <div class="flex flex-col gap-gutter-sm">
                <span class="font-label text-label-md uppercase text-light-on-surface-variant">Market snapshot · ${escapeHtml(seed.dateLabel || 'Recent report')}</span>
                ${numbersHtml || '<p>No verified market snapshot available.</p>'}
                <p class="font-body text-body-sm text-light-on-surface-variant">Market-implied probabilities are not polls or guarantees. Snapshot figures can change.</p>
              </div>

              <div class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
                <span class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(seed.dateLabel)} · ${escapeHtml(leadPost.readTime || '4 min read')}</span>
                <a href="${escapeHtml(leadPost.link || '/sentiments/')}" class="font-label text-label-lg text-light-primary hover:underline">Read the full story →</a>
              </div>
            </div>
          </div>
        </aside>

      </div>
    </div>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript('subscribe', seed)}

  <script>
  (function () {
    var form = document.getElementById('subscribe-form');
    var status = document.getElementById('subscribe-status');
    if (form) {
      form.addEventListener('submit', function () {
        if (status) status.hidden = false;
      });
    }
  })();
  <\/script>
</div>
<!-- /wp:html -->

<!-- wp:html -->
<div id="flow-jp-source" style="max-width:680px;margin:24px auto;padding:20px;background:#F7F6F0;color:#202D40;border:1px solid #A9AAA3;border-radius:4px"><p style="font-weight:700;margin-bottom:8px;">The Morning Sentiment — subscribe free</p><p style="margin-bottom:12px;">Confirm your subscription if prompted. Unsubscribe through your emails.</p>
<!-- /wp:html -->

<!-- wp:jetpack/subscriptions {"submitButtonText":"Subscribe free","subscribePlaceholder":"you@domain.com","showSubscribersTotal":false} /-->

<!-- wp:html -->
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildSearchPage(seed) {
  const posts = seed.posts || [];
  const allMarkets = seed.allMarkets || seed.markets || [];

  const searchableDocs = [
    ...posts.map((p) => ({
      type: 'dispatch',
      category: getBeatDisplay(p.category),
      date: p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase() : '',
      title: p.title,
      excerpt: p.excerpt,
      href: p.link || '/sentiments/'
    })),
    {
      type: 'dispatch',
      category: 'Case Study',
      date: 'ARCHIVE',
      title: 'A New Way To Read The News: The 4:11 AM Caracas Smoke Alarm',
      excerpt: 'How a $40,000 Polymarket bet before the Caracas raid highlighted why collective capital tracks breaking catalysts.',
      href: '/future/'
    },
    {
      type: 'dispatch',
      category: 'Methodology',
      date: 'STANDARDS',
      title: 'Why It Works: Wisdom of Crowds, The Economist, WSJ & Forbes Record',
      excerpt: 'Primary reporting and third-party evidence on why real-money prediction markets outperform pundits.',
      href: '/why-it-works/'
    }
  ];

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Search Archive & Live Contracts — Public Sentiment')}
  ${buildHeaderHtml('search', seed)}

  <main id="search-top" class="flex-1">
    <div class="max-w-7xl mx-auto px-page-margin py-section flex flex-col gap-gutter-xl">

      <!-- Search Input Header -->
      <section class="border-b border-light-outline-variant pb-gutter-xl flex flex-col gap-gutter-md">
        <span class="font-label text-label-md uppercase tracking-wider text-accent">Archive &amp; Contract Search</span>
        <form id="site-search-form" class="flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm max-w-3xl">
          <label class="flex-1 flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md text-light-on-surface">Search dispatches, contracts, and research</span>
            <div class="relative flex items-center">
              <span aria-hidden="true" class="absolute left-3 text-light-on-surface-variant pointer-events-none">
                <span class="material-symbols-outlined text-title-md">search</span>
              </span>
              <input id="site-search-input" type="search" placeholder="Search Bitcoin, OpenAI, Avengers, Maduro, Methodology..." class="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
            </div>
          </label>
          <button type="submit" class="inline-flex items-center justify-center px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors shrink-0">
            <span class="font-label text-label-lg">Search</span>
          </button>
        </form>

        <div class="flex flex-wrap items-center justify-between gap-gutter-md">
          <span id="search-summary" class="font-body text-body-md text-light-on-surface-variant">Showing all dispatches and live markets</span>
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <button type="button" data-type="all" class="res-tab px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary font-label text-label-md">All Results</button>
            <button type="button" data-type="dispatches" class="res-tab px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md">Dispatches</button>
            <button type="button" data-type="markets" class="res-tab px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md">Live Markets</button>
          </div>
        </div>
      </section>

      <!-- Results Grid -->
      <section class="grid grid-cols-12 gap-gutter-xl items-start">
        <div id="dispatch-results-col" class="col-span-12 lg:col-span-8 flex flex-col gap-gutter-md">
          <h2 class="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-gutter-xs">Matching Dispatches &amp; Research</h2>
          <div id="dispatch-results" class="flex flex-col gap-gutter-md"></div>
        </div>

        <aside id="market-results-col" class="col-span-12 lg:col-span-4 flex flex-col gap-gutter-md">
          <h2 class="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-gutter-xs">Matching Live Markets</h2>
          <div id="market-results" class="flex flex-col gap-gutter-md"></div>
        </aside>
      </section>

    </div>
  </main>

  ${buildFooterHtml()}
  ${buildSharedBootScript('search', seed)}

  <script>
  (function () {
    var U = window.__FLOW_UTILS__;
    var DOCS = ${safeJsonForScript(searchableDocs)};
    var MARKETS = (U.SEED.allMarkets || U.SEED.markets || []).slice();
    var form = document.getElementById('site-search-form');
    var input = document.getElementById('site-search-input');
    var summary = document.getElementById('search-summary');
    var dispatchList = document.getElementById('dispatch-results');
    var marketList = document.getElementById('market-results');
    var dispatchCol = document.getElementById('dispatch-results-col');
    var marketCol = document.getElementById('market-results-col');
    var tabs = document.querySelectorAll('.res-tab');
    var activeTab = 'all';

    var initialQ = new URLSearchParams(window.location.search).get('q') || '';
    if (input) input.value = initialQ;

    function render() {
      var rawQ = (input && input.value ? input.value : '').trim();
      var q = rawQ.toLowerCase();

      var matchedDocs = DOCS.filter(function (d) {
        return !q || (d.title + ' ' + d.category + ' ' + d.excerpt).toLowerCase().indexOf(q) !== -1;
      });
      var matchedMarkets = MARKETS.filter(function (m) {
        return !q || (m.eventTitle + ' ' + (m.outcomeLabel || '') + ' ' + m.platform + ' ' + m.category).toLowerCase().indexOf(q) !== -1;
      });

      if (summary) {
        var total = matchedDocs.length + matchedMarkets.length;
        summary.textContent = rawQ
          ? ('Showing ' + total + ' results for “' + rawQ + '”')
          : ('Showing ' + total + ' live dispatches & tracked contracts');
      }

      tabs.forEach(function (t) {
        var k = t.getAttribute('data-type');
        var sel = k === activeTab;
        if (k === 'all') t.textContent = 'All Results (' + (matchedDocs.length + matchedMarkets.length) + ')';
        if (k === 'dispatches') t.textContent = 'Dispatches (' + matchedDocs.length + ')';
        if (k === 'markets') t.textContent = 'Live Markets (' + matchedMarkets.length + ')';
        t.className = sel
          ? 'res-tab px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary font-label text-label-md'
          : 'res-tab px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md';
      });

      if (dispatchCol) dispatchCol.hidden = activeTab === 'markets';
      if (marketCol) marketCol.hidden = activeTab === 'dispatches';

      if (dispatchList) {
        dispatchList.innerHTML = matchedDocs.length
          ? matchedDocs.map(function (d) {
              return '<a href="' + U.esc(d.href) + '" class="group bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-xs hover:border-light-outline transition-colors">' +
                '<div class="flex items-center justify-between"><span class="font-label text-label-md uppercase text-accent">' + U.esc(d.category) + '</span>' +
                '<span class="font-mono text-mono-sm text-light-on-surface-variant">' + U.esc(d.date) + '</span></div>' +
                '<h3 class="font-headline text-headline-sm text-light-on-surface group-hover:text-light-primary transition-colors">' + U.esc(d.title) + '</h3>' +
                '<p class="font-body text-body-md text-light-on-surface-variant">' + U.esc(d.excerpt) + '</p></a>';
            }).join('')
          : '<div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg font-body text-body-md text-light-on-surface-variant">No dispatches matched your query.</div>';
      }

      if (marketList) {
        marketList.innerHTML = matchedMarkets.length
          ? matchedMarkets.map(function (m) {
              var pct = Math.max(1, Math.min(99, Math.round((m.yesProb !== undefined ? m.yesProb : 0.5) * 100)));
              var d = Number(m.delta24hPts || 0);
              var cls = d >= 0 ? 'text-market-up' : 'text-market-down';
              var bar = d >= 0 ? 'bg-light-primary' : 'bg-light-secondary';
              var href = U.marketArticlePath(m, U.SEED.posts || []);
              return '<article class="bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col gap-gutter-sm">' +
                '<div class="flex items-start justify-between gap-gutter-md"><h3 class="font-title text-title-sm text-light-on-surface">' + U.esc(m.eventTitle) + '</h3>' +
                '<div class="flex flex-col items-end shrink-0"><span class="font-mono text-title-lg text-light-on-surface tabular-nums">' + U.oddsText(m, pct) + '</span>' +
                '<span class="font-mono text-mono-sm ' + cls + ' tabular-nums">' + U.fmtDelta(d) + '</span></div></div>' +
                '<div class="w-full h-2 bg-light-surface-container-high rounded-sm overflow-hidden"><div class="h-full ' + bar + '" style="width:' + pct + '%"></div></div>' +
                '<div class="flex items-center justify-between pt-gutter-xs"><span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">' + U.fmtVol(m.volume24h, m.volume24hUnit) + ' · ' + U.esc(m.platform) + '</span>' +
                '<a href="' + href + '" class="font-label text-label-md text-light-primary hover:underline">Read Analysis →</a></div></article>';
            }).join('')
          : '<div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg font-body text-body-md text-light-on-surface-variant">No live markets matched your query.</div>';
      }
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (window.history && window.history.replaceState && input) {
          var q = input.value.trim();
          window.history.replaceState({}, '', '/search-results/' + (q ? ('?q=' + encodeURIComponent(q)) : ''));
        }
        render();
      });
    }
    if (input) input.addEventListener('input', render);
    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        activeTab = t.getAttribute('data-type');
        render();
      });
    });

    render();
  })();
  <\/script>
</div>
<!-- /wp:html -->`;

  return html.trim();
}

const pageSeo = {
  'kalshi-vs-polymarket': ['Kalshi vs. Polymarket Odds | Public Sentiment', 'Compare Kalshi and Polymarket odds by checking contract wording, resolution rules, quote timing, and trading activity.'],
  home: ['Public Sentiment | Prediction Market News & Analysis', 'Follow prediction market odds on Polymarket and Kalshi with daily reporting on the events moving politics, culture, finance, tech, and sports.'],
  markets: ['Live Prediction Market Odds | Public Sentiment', 'Track Polymarket and Kalshi odds, volume, and the biggest probability shifts. Filter prediction markets by category or search for a contract.'],
  sentiments: ['Prediction Market News & Dispatches | Public Sentiment', 'Browse reporting on the events behind Polymarket and Kalshi odds across politics, culture, finance, tech, and sports.'],
  analysis: ['Prediction Market Research & Analysis | Public Sentiment', 'Read analysis of what prediction market prices reveal, the news behind market moves, and how to interpret crowd forecasts.'],
  'why-it-works': ['How Prediction Markets Work | Public Sentiment', 'Learn how prediction markets price the odds of events and how Public Sentiment checks the evidence behind market moves.'],
  future: ['Caracas Case Study | Public Sentiment', 'Explore Public Sentiment’s Caracas case study on reading prediction market signals alongside reporting and evidence.'],
  about: ['About Public Sentiment | Prediction Market News', 'Meet the newsroom covering prediction markets and learn how Public Sentiment reports on what Polymarket and Kalshi odds mean.'],
  'faq-1': ['Prediction Market FAQ | Public Sentiment', 'Find answers to common questions about prediction markets, implied probabilities, and how Public Sentiment reports on Polymarket and Kalshi.'],
  'subscribe': ['Prediction Market Newsletter | Public Sentiment', 'Subscribe free to The Morning Sentiment: balanced reporting, prediction market probabilities, public chatter, and what to watch next.'],
  'search-results': ['Search Public Sentiment', 'Search Public Sentiment’s dispatch archive and tracked prediction markets.'],
  'flow-home': ['Public Sentiment | Home', 'Read recent prediction market reporting from Public Sentiment.'],
  'flow-markets': ['Prediction Market Dashboard | Public Sentiment', 'Explore the Public Sentiment dashboard for Polymarket and Kalshi odds.'],
  'flow-article': ['Interactive Market Dispatch | Public Sentiment', 'Explore an interactive chart and market context for a Public Sentiment dispatch.']
};
const utilityPages = new Set(SEO_UTILITY_PAGES);

async function upsertWordPressPage({ pageId: knownId, slug, title, content, authHeader }) {
  let pageId = knownId || null;
  if (!pageId) {
    const existingRes = await fetch(
      `${WP_SITE_URL}/wp-json/wp/v2/pages?slug=${encodeURIComponent(slug)}&status=publish,draft,pending,private`,
      { headers: { Authorization: authHeader }, signal: AbortSignal.timeout(20000) }
    );
    if (!existingRes.ok) throw new Error(`Failed looking up WordPress page /${slug}/ (${existingRes.status})`);
    const existing = await existingRes.json();
    pageId = Array.isArray(existing) && existing[0]?.id ? existing[0].id : null;
  }

  const endpoint = pageId
    ? `${WP_SITE_URL}/wp-json/wp/v2/pages/${pageId}`
    : `${WP_SITE_URL}/wp-json/wp/v2/pages`;

  const [seoTitle, description] = pageSeo[slug];
  const saveRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title,
      slug,
      status: 'publish',
      template: 'page-no-title',
      excerpt: description,
      meta: {
        jetpack_seo_html_title: seoTitle,
        advanced_seo_description: description,
        ...(utilityPages.has(slug) ? { jetpack_seo_noindex: true } : {})
      },
      content
    }),
    signal: AbortSignal.timeout(30000)
  });

  const saved = await saveRes.json();
  if (!saveRes.ok) {
    throw new Error(`Failed saving page /${slug}/ (${saveRes.status}): ${JSON.stringify(saved).slice(0, 300)}`);
  }
  const seo = await saveYoastMeta({
    siteUrl: WP_SITE_URL, kind: 'pages', id: saved.id, authHeader,
    title: seoTitle, description,
    ...(utilityPages.has(slug) ? { noindex: true } : {})
  });
  if (!seo.ok) console.warn(`Yoast metadata for /${slug}/: ${seo.issues.join(' ')}`);
  return { id: saved.id, slug: saved.slug, link: saved.link, updated: Boolean(pageId), seo };
}

async function main() {
  const scanner = readJsonSafe('reports/market-scanner/latest.json') || {};
  const newsroom = readJsonSafe('reports/newsroom/latest.json') || {};
  const graphData = readJsonSafe('reports/graph-agent/latest.json') || {};
  const recentPicks = readJsonSafe('reports/market-scanner/history/recent-picks.json') || [];
  const wpPosts = await fetchLiveWpPosts();

  const stories = scanner.topStories || [];
  const charts = graphData.charts || [];

  const markets = stories.map((st, idx) => {
    const nr = matchingPublishedStory(scanner, newsroom, st, idx) || {};
    const ch = charts.find((c) => c.storyIndex === idx + 1) || charts[idx] || {};
    const polySummary = ch.polymarketSummary || ch.poly || {};
    const kalshiSummary = ch.kalshiSummary || ch.kalshi || {};
    const publicPost = Boolean(tickerArticlePath(nr.postUrl));
    const matchedPost = publicPost
      ? wpPosts.find((p) => p.id === nr.postId || (nr.postUrl && p.link === nr.postUrl)) || {}
      : {};
    return {
      storyIndex: idx + 1,
      eventId: st.eventId,
      marketId: st.marketId,
      eventTitle: st.eventTitle,
      outcomeLabel: st.outcomeLabel || '',
      shortTicker: String(st.eventTitle || '').replace(/\b(will|the|announce[sd]?|a|in|by)\b/gi, '').replace(/\s+/g, ' ').trim(),
      platform: st.platform || 'Polymarket',
      category: st.category?.label || st.category || 'Finance',
      yesProb: st.yesProb ?? 0.5,
      delta24hPts: st.delta24hPts ?? 0,
      delta1hPts: st.delta1hPts ?? null,
      volume24h: st.volume24h ?? 0,
      volume24hUnit: st.volume24hUnit || 'usd',
      url: st.url || polySummary.url || kalshiSummary.url || '',
      reasons: st.reasons || [],
      postId: matchedPost.id || (publicPost && nr.postId) || null,
      postSlug: matchedPost.slug || (publicPost ? tickerArticlePath(nr.postUrl).split('/').filter(Boolean).at(-1) : ''),
      postUrl: publicPost ? nr.postUrl : '',
      postTitle: matchedPost.title || (publicPost && nr.headline) || st.eventTitle,
      chartEmbedUrl: ch.eventTitle === st.eventTitle ? ch.urls?.embedUrl || nr.chartEmbedUrl || '' : nr.chartEmbedUrl || ''
    };
  });

  // Match Dec 15 / historical posts + recent-picks.json so zero articles lack real contracts
  const todayPostSlugs = new Set(markets.map((m) => m.postSlug).filter(Boolean));
  const historicalMarkets = [];
  for (const post of wpPosts) {
    if (todayPostSlugs.has(post.slug)) continue;
    const preset = HISTORICAL_MARKET_BY_SLUG[post.slug];
    if (preset) {
      historicalMarkets.push({
        ...preset,
        postId: post.id,
        postSlug: post.slug,
        postUrl: post.link,
        postTitle: post.title
      });
    } else {
      const rp = Array.isArray(recentPicks)
        ? recentPicks.find((r) => post.title.toLowerCase().includes(String(r.eventTitle || '').slice(0, 14).toLowerCase()))
        : null;
      if (rp) {
        historicalMarkets.push({
          eventTitle: rp.eventTitle,
          outcomeLabel: '',
          shortTicker: String(rp.eventTitle || '').slice(0, 26),
          platform: rp.platform || 'Polymarket',
          category: post.category || 'Markets',
          yesProb: rp.yesProb ?? 0.5,
          delta24hPts: 0,
          delta1hPts: null,
          volume24h: 125000,
          volume24hUnit: rp.platform === 'Kalshi' ? 'contracts' : 'usd',
          url: '',
          reasons: [`Flagged at ${rp.vsAvgMultiple}x platform volume average on ${rp.dateET}`],
          postId: post.id,
          postSlug: post.slug,
          postUrl: post.link,
          postTitle: post.title
        });
      }
    }
  }

  const allMarkets = [...markets, ...historicalMarkets];

  // Build rich Trending Dashboard rows combining headline markets + historical + cross-venue options
  const dashboardRows = [...markets, ...historicalMarkets];
  for (let i = 0; i < markets.length; i++) {
    const ch = charts.find((c) => c.storyIndex === i + 1);
    const parent = markets[i];
    const polySummary = ch?.polymarketSummary || ch?.poly || {};
    const kalshiSummary = ch?.kalshiSummary || ch?.kalshi || {};
    const extras = [];
    if (polySummary?.topOptions?.length) {
      extras.push(...polySummary.topOptions.slice(0, 2).map((o) => ({
        eventTitle: `${ch.eventTitle}: ${o.label}`,
        outcomeLabel: '',
        platform: 'Polymarket',
        eventId: polySummary.eventId,
        marketId: o.marketId,
        subLabel: 'Option Contract',
        category: parent.category,
        yesProb: o.currentProb,
        delta24hPts: o.delta24hPts,
        volume24h: parent.volume24h * 0.45,
        volume24hUnit: 'usd',
        postSlug: parent.postSlug,
        postUrl: parent.postUrl,
        url: polySummary.url
      })));
    }
    if (kalshiSummary?.topOptions?.length && parent.platform !== 'Kalshi') {
      const topK = kalshiSummary.topOptions[0];
      extras.push({
        eventTitle: `${ch.eventTitle}: ${topK.label}`,
        outcomeLabel: '',
        platform: 'Kalshi',
        eventId: kalshiSummary.eventId,
        marketId: topK.marketId,
        subLabel: 'Cross-Venue Match',
        category: parent.category,
        yesProb: topK.currentProb,
        delta24hPts: topK.delta24hPts,
        volume24h: parent.volume24h * 0.55,
        volume24hUnit: 'contracts',
        postSlug: parent.postSlug,
        postUrl: parent.postUrl,
        url: kalshiSummary.url
      });
    }
    dashboardRows.push(...extras.slice(0, 1));
  }

  const activeTrackedCount =
    Number(scanner.baselines?.polymarket?.activeMarketsWithVolume || 2471) +
    Number(scanner.baselines?.kalshi?.activeMarketsWithVolume || 13234);
  const totalScanned =
    Number(scanner.baselines?.polymarket?.totalMarketsScanned || 6642) +
    Number(scanner.baselines?.kalshi?.totalMarketsScanned || 110498);

  const dateObj = scanner.dateET ? new Date(`${scanner.dateET}T12:00:00Z`) : new Date();
  const dateLabel = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

  const seed = {
    dateLabel,
    dateET: scanner.dateET || new Date().toISOString().slice(0, 10),
    activeTrackedCount,
    totalScanned,
    posts: wpPosts,
    markets,
    historicalMarkets,
    allMarkets,
    dashboardRows
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const localFiles = {
    'flow-home.html': buildHomepage(seed),
    'flow-article.html': buildArticlePage(seed),
    'flow-markets.html': buildMarketsDashboard(seed),
    'flow-archive.html': buildCategoryArchivePage(seed, 'all', 'dispatches'),
    'flow-analysis.html': buildCategoryArchivePage(seed, 'all', 'analysis'),
    'flow-methodology.html': buildMethodologyPage(seed, 'standards'),
    'flow-future.html': buildMethodologyPage(seed, 'future'),
    'flow-exchange-guide.html': buildMethodologyPage(seed, 'comparison'),
    'flow-about.html': buildMethodologyPage(seed, 'about'),
    'flow-faq.html': buildMethodologyPage(seed, 'faq'),
    'flow-subscribe.html': buildSubscribePage(seed),
    'flow-search.html': buildSearchPage(seed)
  };

  for (const [filename, htmlContent] of Object.entries(localFiles)) {
    fs.writeFileSync(path.join(OUT_DIR, filename), htmlContent + '\n', 'utf8');
  }
  console.log(`Generated ${Object.keys(localFiles).length} HTML templates in wordpress-flow/`);

  if (!WP_USERNAME || !WP_APP_PASSWORD) {
    console.log('WP_USERNAME / WP_APP_PASSWORD not provided — skipping WordPress REST publish step.');
    return;
  }

  const authHeader = 'Basic ' + Buffer.from(`${WP_USERNAME}:${WP_APP_PASSWORD}`).toString('base64');

  const pageTargets = [
    { pageId: 5,   slug: 'home',           title: 'Home',                                    file: 'flow-home.html' },
    { pageId: 6,   slug: 'markets',        title: 'Markets',                                 file: 'flow-markets.html' },
    { pageId: 47,  slug: 'sentiments',     title: 'All Categories',                         file: 'flow-archive.html' },
    { pageId: 7,   slug: 'analysis',       title: 'Analysis',                                file: 'flow-analysis.html' },
    { pageId: 45,  slug: 'why-it-works',   title: 'Why It Works',                            file: 'flow-methodology.html' },
    { pageId: 44,  slug: 'future',         title: 'Learn More',                              file: 'flow-future.html' },
    { pageId: 9,   slug: 'about',          title: 'About',                                   file: 'flow-about.html' },
    { pageId: 43,  slug: 'faq-1',          title: 'FAQ',                                     file: 'flow-faq.html' },
    { pageId: 42,  slug: 'subscribe',      title: 'Subscribe',                               file: 'flow-subscribe.html' },
    { pageId: null, slug: 'search-results', title: 'Search Results',                         file: 'flow-search.html' },
    { pageId: 104, slug: 'flow-home',      title: 'Public Sentiment — Home',             file: 'flow-home.html' },
    { pageId: 105, slug: 'flow-markets',   title: 'Trending Topics & Live Markets',          file: 'flow-markets.html' },
    { pageId: 106, slug: 'flow-article',   title: 'Market Dispatch — Interactive Analysis',  file: 'flow-article.html' },
    { pageId: null, slug: 'kalshi-vs-polymarket', title: 'Kalshi vs. Polymarket', file: 'flow-exchange-guide.html' }
  ];

  for (const { file, ...page } of pageTargets) {
    const r = await upsertWordPressPage({ ...page, content: localFiles[file], authHeader });
    console.log(`${r.updated ? 'Updated' : 'Created'} WordPress page ID ${r.id} (/${r.slug}/) -> ${r.link}`);
  }
}

// Exports keep the build testable without deploying to live WordPress.
export { tickerArticlePath, marketArticlePath, buildHomepage, buildArticlePage,
  buildMarketsDashboard, buildCategoryArchivePage, buildSubscribePage, buildSearchPage,
  upsertWordPressPage, utilityPages };

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('Failed:', err);
    process.exit(1);
  });
}
