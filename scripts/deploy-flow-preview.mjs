/**
 * Public Sentiment HQ — Build & Deploy Google Flow 3-Page WordPress Preview
 *
 * Keeps the user's current live site (/, /markets/, /analysis/, /about/, /why-it-works/,
 * /future/, /faq-1/, theme header/footer, and existing templates) 100% UNTOUCHED, while
 * creating/updating 3 live WordPress pages:
 *   - https://publicsentiment.news/flow-home/
 *   - https://publicsentiment.news/flow-markets/
 *   - https://publicsentiment.news/flow-article/
 *
 * Pre-seeded with live WordPress posts + live Market Scanner + Graph Agent data,
 * AND auto-hydrating via REST API on load so future 6:00 AM runs appear automatically.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'wordpress-flow');
const WP_SITE_URL = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/$/, '');
const WP_USERNAME = process.env.WP_USERNAME || '';
const WP_APP_PASSWORD = process.env.WP_APP_PASSWORD || '';

const ASSETS_BASE = 'https://hpinilis10.github.io/Public-Sentiment-HQ/wordpress-flow/assets';
const REPORTS_BASE = 'https://hpinilis10.github.io/Public-Sentiment-HQ/reports';

const COVER_MAP = {
  hero: `${ASSETS_BASE}/hero-broadsheet.jpg`,
  tech: `${ASSETS_BASE}/tech-lab.jpg`,
  finance: `${ASSETS_BASE}/macro-fed.jpg`,
  politics: `${ASSETS_BASE}/macro-fed.jpg`,
  culture: `${ASSETS_BASE}/culture-marquee.jpg`,
  sports: `${ASSETS_BASE}/sports-stadium.jpg`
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

function formatMoneyCompact(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return '$125K';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

function formatDeltaPts(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '+0 pts';
  const rounded = Math.abs(n) >= 10 ? Math.round(n) : Number(n.toFixed(1));
  return `${n >= 0 ? '+' : ''}${rounded} pts`;
}

function getBeatSlug(catLabel = '') {
  const c = String(catLabel).toLowerCase();
  if (c.includes('tech') || c.includes('ai')) return 'tech';
  if (c.includes('cult')) return 'culture';
  if (c.includes('sport')) return 'sports';
  if (c.includes('polit')) return 'politics';
  return 'finance';
}

function getBeatDisplay(catLabel = '') {
  const s = getBeatSlug(catLabel);
  if (s === 'tech') return 'Tech & AI';
  if (s === 'culture') return 'Culture';
  if (s === 'sports') return 'Sports';
  if (s === 'politics') return 'Politics';
  return 'Finance & Macro';
}

function getCoverForCategory(catLabel = '') {
  return COVER_MAP[getBeatSlug(catLabel)] || COVER_MAP.finance;
}

function stripTags(html = '') {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;/g, '"')
    .replace(/&#8221;/g, '"')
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
    const res = await fetch(`${WP_SITE_URL}/wp-json/wp/v2/posts?per_page=15&_embed=1`, {
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return [];
    const posts = await res.json();
    return posts.map((p) => {
      const terms = p._embedded?.['wp:term']?.[0] || [];
      const cat = terms[0]?.name || 'Markets';
      const featuredMedia = p._embedded?.['wp:featuredmedia']?.[0]?.source_url || '';
      return {
        id: p.id,
        slug: p.slug,
        date: p.date,
        link: p.link,
        title: stripTags(p.title?.rendered || ''),
        excerpt: stripTags(p.excerpt?.rendered || ''),
        content: p.content?.rendered || '',
        category: cat,
        featuredImage: featuredMedia,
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
 * Editorial Knowledge Library pulled directly from the user's current live website
 * (/about/, /why-it-works/, /markets/, /analysis/, /future/, /faq-1/).
 */
const EDITORIAL_KNOWLEDGE = [
  {
    id: 'caracas-case-study',
    tag: 'Case Study · Why Markets Matter',
    accentClass: 'text-light-secondary',
    title: 'A New Way To Read The News: The 4:11 AM Smoke Alarm',
    shortDesc:
      'How a $40,000 prediction market wager ten minutes before a breaking raid revealed why collective capital acts as the world’s fastest early-warning system.',
    highlights: [
      { k: 'Geopolitical', v: 'Leadership shifts, contested elections & conflict escalation' },
      { k: 'Economic', v: 'Rate hikes, inflation surprises, recession odds & energy deals' },
      { k: 'Technological', v: 'AI frontier breakthroughs, safety bills & regulatory crackdowns' }
    ],
    paragraphs: [
      'The world of geopolitical forecasting shifted at 4:11 AM on a Saturday in January 2026. Ten minutes before officials announced the capture of Nicolás Maduro in a surprise Caracas raid, a lone trader on Polymarket committed roughly $40,000 on an outcome that looked improbable on paper — turning a smoke-alarm price signal into a $400,000 payout by sunrise.',
      'Beyond individual outliers, the enduring power of prediction markets comes from aggregating the independent judgment of hundreds of thousands of participants. Unlike pundit panels where commentary carries zero financial consequence, markets force every participant to state a probability backed by real money.',
      'Yet a chart without context is just a line. To interpret why odds move, Public Sentiment pairs quantitative market probabilities with verified primary reporting and historical timelines — filtering out thin-book anomalies so readers focus on genuine catalysts.'
    ],
    sourceLink: 'https://publicsentiment.news/future/'
  },
  {
    id: 'wisdom-of-crowds',
    tag: 'Wisdom of Crowds · Trust The Record',
    accentClass: 'text-market-up',
    title: 'Why Real-Money Crowds Outperform Solo Experts',
    shortDesc:
      'From The Economist and The Wall Street Journal to Forbes and Investopedia, empirical studies show markets rapidly synthesize dispersed information.',
    highlights: [
      { k: 'The Economist', v: '“A large number of rookies better predict the future than any expert.”' },
      { k: 'Wall Street Journal', v: 'How Polymarket odds became an embedded signal in mainstream newsrooms.' },
      { k: 'Forbes & Investopedia', v: 'Polling missed NYC mayoral shifts that real-money odds caught first.' }
    ],
    paragraphs: [
      'Every participant brings different information to the same question. When those judgments remain independent and carry skin in the game, their combined forecast frequently outperforms any individual analyst or pollster.',
      'As covered by The Economist’s The Weekend Intelligence (“When is a suit not a suit?”), The Wall Street Journal, Forbes, Investopedia, and BettorEdge, prediction markets update continuously as breaking news arrives rather than waiting for weekly survey cycles.',
      'At Public Sentiment, we don’t rely on partisan guesswork or hot takes — we connect live probabilities across Polymarket and Kalshi with fact-checked journalism explaining why the crowd is repricing the future.'
    ],
    sourceLink: 'https://publicsentiment.news/why-it-works/'
  },
  {
    id: 'methodology-rules',
    tag: 'Methodology · Markets & Analysis',
    accentClass: 'text-light-secondary',
    title: 'How Public Sentiment Audits Contracts, Liquidity & Resolution Rules',
    shortDesc:
      'Every forecast is read through three lenses — 01 The Question, 02 The Crowd, and 03 The Uncertainty — separating signal from thin-book noise.',
    highlights: [
      { k: '01 / The Question', v: 'Audit exact settlement wording, deadlines, and resolution sources.' },
      { k: '02 / The Crowd', v: 'Measure trading depth and volume rather than thin, illiquid spikes.' },
      { k: '03 / The Uncertainty', v: 'Markets express conditional odds — never absolute guarantees.' }
    ],
    paragraphs: [
      'A signal is only as clear as the contract behind it. Thin trading can make a headline price fragile, correlated participants can share blind spots, and fine-print settlement criteria can differ dramatically from casual news headlines.',
      'That is why every Public Sentiment dispatch audits participation depth, cross-references Kalshi and Polymarket contract language side-by-side, and discloses trading volume right next to every implied percentage.',
      'A collective forecast is never presented as a settled fact or inevitability — read it alongside primary filings, independent reporting, and its structural limitations.'
    ],
    sourceLink: 'https://publicsentiment.news/markets/'
  },
  {
    id: 'about-faq',
    tag: 'Editorial Standards · About & FAQ',
    accentClass: 'text-light-primary',
    title: 'Traditional News Tells You What Happened. We Tell You What Happens Next.',
    shortDesc:
      'Read how Public Sentiment converts real-money contract prices into intuitive odds — and answers every reader question from data latency to participation.',
    highlights: [
      { k: 'What 60¢ Means', v: 'A YES share trading at 60¢ on a $1 payout implies roughly a 60% probability.' },
      { k: 'Data Refresh', v: 'Interactive Polymarket & Kalshi feeds refresh every few minutes automatically.' },
      { k: 'Editorial Ground Truth', v: 'Covering Politics, Finance, Tech & AI, Sports, and Culture daily.' }
    ],
    paragraphs: [
      'Public Sentiment is a news and data platform built on a simple mission: stop guessing, start predicting. Across Politics, Finance, Tech & AI, Sports, and Culture, every story links a real-time market shift directly to the real-world reporting driving the move.',
      'How do prediction markets work? Traders buy and sell outcome contracts that pay $1 if an event happens and $0 if it does not. A contract trading at $0.60 implies an approximate 60% collective probability.',
      'Can readers participate? Public Sentiment is an independent journalistic publication — we analyze the data, build interactive cross-platform charts, and link to underlying Polymarket and Kalshi markets purely for reader context. Any decision to trade happens directly on third-party regulated or on-chain venues.'
    ],
    sourceLink: 'https://publicsentiment.news/faq-1/'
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
        'market-up': '#006A63',
        'market-down': '#B02D25',
        'light-primary': '#000A24',
        'light-on-primary': '#FFFFFF',
        'light-primary-container': '#14213D',
        'light-on-primary-container': '#7C89AA',
        'light-secondary': '#B02D25',
        'light-on-secondary': '#FFFFFF',
        'light-secondary-container': '#FC6455',
        'light-on-secondary-container': '#650003',
        'light-tertiary': '#000E0C',
        'light-on-tertiary': '#FFFFFF',
        'light-tertiary-container': '#002724',
        'light-on-tertiary-container': '#3E978E',
        'light-error': '#BA1A1A',
        'light-on-error': '#FFFFFF',
        'light-error-container': '#FFDAD6',
        'light-on-error-container': '#93000A',
        'light-background': '#FFF8F2',
        'light-on-background': '#1E1B17',
        'light-surface': '#FFF8F2',
        'light-surface-dim': '#E0D9D2',
        'light-surface-bright': '#FFF8F2',
        'light-surface-container-lowest': '#FFFFFF',
        'light-surface-container-low': '#FAF2EB',
        'light-surface-container': '#F4EDE6',
        'light-surface-container-high': '#EEE7E0',
        'light-surface-container-highest': '#E8E1DB',
        'light-on-surface': '#1E1B17',
        'light-surface-variant': '#E2E2EA',
        'light-on-surface-variant': '#45464D',
        'light-outline': '#75777E',
        'light-outline-variant': '#C5C6CE',
        'light-inverse-surface': '#33302C',
        'light-inverse-on-surface': '#F7EFE9',
        'light-inverse-primary': '#B9C6EA',
        'dark-primary': '#B9C6EA',
        'dark-on-primary': '#23304D',
        'dark-primary-container': '#14213D',
        'dark-on-primary-container': '#7C89AA',
        'dark-secondary': '#FFB4AA',
        'dark-on-secondary': '#690003',
        'dark-secondary-container': '#911612',
        'dark-on-secondary-container': '#FF9F93',
        'dark-tertiary': '#80D5CB',
        'dark-on-tertiary': '#003733',
        'dark-tertiary-container': '#002724',
        'dark-on-tertiary-container': '#3E978E',
        'dark-error': '#FFB4AB',
        'dark-on-error': '#690005',
        'dark-error-container': '#93000A',
        'dark-on-error-container': '#FFDAD6',
        'dark-background': '#15130F',
        'dark-on-background': '#E8E1DB',
        'dark-surface': '#15130F',
        'dark-surface-dim': '#15130F',
        'dark-surface-bright': '#3C3934',
        'dark-surface-container-lowest': '#100E0A',
        'dark-surface-container-low': '#1E1B17',
        'dark-surface-container': '#221F1B',
        'dark-surface-container-high': '#2D2A25',
        'dark-surface-container-highest': '#383430',
        'dark-on-surface': '#E8E1DB',
        'dark-surface-variant': '#45464D',
        'dark-on-surface-variant': '#C5C6CE',
        'dark-outline': '#8F9098',
        'dark-outline-variant': '#45464D',
        'dark-inverse-surface': '#E8E1DB',
        'dark-inverse-on-surface': '#33302C',
        'dark-inverse-primary': '#525E7D',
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
  /* Scope full-bleed layout override strictly to /flow-* preview pages */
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
    background-color: #FFF8F2 !important;
  }
  .entry-content > .flow-preview-root,
  .entry-content > .wp-block-html {
    max-width: none !important;
    width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  .flow-preview-root {
    background-color: #FFF8F2;
    color: #1E1B17;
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

  /* Rendered WordPress post body prose aligned to Flow typography */
  .flow-article-prose p {
    font-family: "Lato", system-ui, sans-serif;
    font-size: 18px;
    line-height: 28px;
    color: #1E1B17;
    margin: 0 0 20px 0;
  }
  .flow-article-prose h2 {
    font-family: "Gelasio", Georgia, serif;
    font-size: 24px;
    line-height: 30px;
    font-weight: 600;
    letter-spacing: -0.15px;
    color: #1E1B17;
    margin: 28px 0 12px 0;
  }
  .flow-article-prose h3 {
    font-family: "Gelasio", Georgia, serif;
    font-size: 20px;
    line-height: 26px;
    font-weight: 600;
    color: #1E1B17;
    margin: 22px 0 10px 0;
  }
  .flow-article-prose a {
    color: #000A24;
    text-decoration: underline;
    text-decoration-color: #B02D25;
    text-underline-offset: 3px;
  }
  .flow-article-prose a:hover {
    color: #B02D25;
  }
  .flow-article-prose ul, .flow-article-prose ol {
    font-family: "Lato", system-ui, sans-serif;
    font-size: 18px;
    line-height: 28px;
    color: #1E1B17;
    margin: 0 0 20px 20px;
    list-style: disc;
  }
  .flow-article-prose blockquote {
    border-left: 2px solid #B02D25;
    padding-left: 24px;
    margin: 24px 0;
    font-family: "Gelasio", Georgia, serif;
    font-size: 20px;
    line-height: 28px;
    font-style: italic;
    color: #1E1B17;
  }
  .flow-article-prose .pshq-chart-embed {
    margin: 28px 0 !important;
    border: 1px solid #C5C6CE;
    border-radius: 4px;
    overflow: hidden;
    background: #FAF2EB;
  }
  @media (max-width: 640px) {
    .flow-hero-title { font-size: 32px !important; line-height: 38px !important; }
    .flow-dash-title { font-size: 28px !important; line-height: 34px !important; }
  }
</style>`;
}

function buildTickerHtml(seed) {
  const topMarkets = (seed.markets || []).slice(0, 4);
  const items = topMarkets
    .map((m) => {
      const pct = Math.round((m.yesProb || 0.5) * 100);
      const d = Number(m.delta24hPts || 0);
      const dSign = d >= 0 ? `+${Math.round(d)}` : `${Math.round(d)}`;
      const colorCls = d >= 0 ? 'text-dark-tertiary' : 'text-dark-secondary';
      const label = escapeHtml(m.shortTicker || m.eventTitle || 'Market').slice(0, 26);
      const href = m.postSlug ? `/flow-article/?post=${encodeURIComponent(m.postSlug)}` : '/flow-markets/';
      return `<a href="${href}" class="flex items-center gap-gutter-sm hover:opacity-85 transition-opacity">
        <span class="font-label text-label-md text-light-on-primary uppercase">${label}</span>
        <span class="font-mono text-mono-sm ${colorCls} tabular-nums">${pct}% (${dSign})</span>
      </a>`;
    })
    .join('\n');

  return `
    <!-- Top Live Market Ticker -->
    <div class="bg-light-primary text-light-on-primary border-b border-light-primary-container">
      <div class="max-w-7xl mx-auto px-page-margin py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <span id="flow-ticker-date" class="font-mono text-mono-sm text-light-on-primary-container uppercase tracking-wider">${escapeHtml(seed.dateLabel)} · Live Market Feed</span>
        <div id="flow-ticker-items" class="flex flex-wrap items-center gap-gutter-lg">
          ${items}
        </div>
      </div>
    </div>`;
}

function buildHeaderHtml(activeKey, seed) {
  const linkCls = (key) =>
    key === activeKey
      ? 'font-label text-label-lg text-light-secondary border-b-2 border-light-secondary pb-gutter-xs'
      : 'font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change';

  const nlTarget = activeKey === 'article' ? '#article-newsletter' : '/flow-home/#newsletter';

  return `${buildTickerHtml(seed)}
    <!-- Masthead & Navigation -->
    <header class="bg-light-surface border-b border-light-outline-variant">
      <div class="max-w-7xl mx-auto px-page-margin pt-gutter-lg pb-gutter-md">
        <div class="grid grid-cols-12 items-center gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
          <div class="hidden sm:flex col-span-4 items-center gap-gutter-sm">
            <span class="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">Prediction Market Journalism</span>
          </div>
          <div class="col-span-6 sm:col-span-4 flex sm:justify-center">
            <a href="/flow-home/" class="font-display text-display-md-mobile sm:text-display-md text-light-on-surface tracking-tight sm:text-center">
              Public Sentiment
            </a>
          </div>
          <div class="col-span-6 sm:col-span-4 flex items-center justify-end gap-gutter-sm">
            <button id="flow-open-search-btn" type="button" aria-label="Search markets and stories" class="inline-flex items-center justify-center w-10 h-10 bg-light-surface-container-lowest text-light-on-surface rounded-sm border border-light-outline-variant hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary">
              <span class="material-symbols-outlined text-title-lg" aria-hidden="true">search</span>
            </button>
            <a href="${nlTarget}" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-md sm:px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary whitespace-nowrap">
              <span class="font-label text-label-lg">Subscribe Free</span>
            </a>
          </div>
        </div>

        <nav aria-label="Primary sections" class="pt-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <ul class="flex flex-wrap items-center gap-gutter-md sm:gap-gutter-lg">
            <li><a href="/flow-home/" class="${linkCls('home')}">Front Page</a></li>
            <li><a href="/flow-markets/" class="${linkCls('markets')}">Live Markets</a></li>
            <li><a href="/flow-markets/?beat=finance" class="${linkCls('macro')}">Macro &amp; Policy</a></li>
            <li><a href="/flow-markets/?beat=tech" class="${linkCls('tech')}">Tech &amp; AI</a></li>
            <li><a href="/flow-article/" class="${linkCls('article')}">Dispatches</a></li>
            <li><a href="/flow-home/#research" class="${linkCls('research')}">Research</a></li>
            <li><a href="/flow-home/#methodology-section" class="${linkCls('methodology')}">Methodology</a></li>
          </ul>
          <span id="flow-active-count" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${seed.activeTrackedCount.toLocaleString()} Active Markets Tracked</span>
        </nav>
      </div>
    </header>

    <!-- Live Search Modal -->
    <div id="flow-search-modal" hidden class="fixed inset-0 z-50 bg-light-primary/70 backdrop-blur-sm flex items-start justify-center pt-16 px-4">
      <div class="w-full max-w-2xl bg-light-surface border border-light-outline-variant rounded-sm shadow-2xl overflow-hidden">
        <div class="flex items-center gap-gutter-sm p-gutter-md border-b border-light-outline-variant bg-light-surface-container-lowest">
          <span class="material-symbols-outlined text-title-lg text-light-on-surface-variant" aria-hidden="true">search</span>
          <input id="flow-global-search-input" type="search" placeholder="Search Public Sentiment articles, Polymarket & Kalshi topics..." class="flex-1 bg-transparent border-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0 focus:outline-none">
          <button id="flow-close-search-btn" type="button" class="px-gutter-sm py-gutter-xs rounded-sm border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container">Esc</button>
        </div>
        <div id="flow-search-results" class="max-h-96 overflow-y-auto divide-y divide-light-outline-variant p-gutter-md"></div>
        <div class="px-gutter-md py-gutter-sm bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between">
          <span class="font-mono text-mono-sm text-light-on-surface-variant">Instant Search · Articles &amp; Prediction Contracts</span>
          <a id="flow-wp-search-link" href="/?s=" class="font-label text-label-md text-light-primary hover:underline">Full Site Search ↗</a>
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
          <div class="col-span-12 md:col-span-5 flex flex-col gap-gutter-sm">
            <span class="font-display text-headline-lg text-light-on-primary">Public Sentiment</span>
            <p class="font-body text-body-sm text-light-on-primary-container max-w-prose">
              Traditional news tells you what happened. We tell you what happens next — combining real-time Polymarket and Kalshi signals with verified reporting.
            </p>
            <a href="/" class="font-mono text-mono-sm text-dark-tertiary hover:underline">publicsentiment.news</a>
          </div>
          <div class="col-span-6 md:col-span-2 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">Sections</span>
            <a href="/flow-home/" class="font-body text-body-sm text-light-on-primary hover:underline">Front Page</a>
            <a href="/flow-markets/" class="font-body text-body-sm text-light-on-primary hover:underline">Live Markets</a>
            <a href="/flow-home/#dispatches" class="font-body text-body-sm text-light-on-primary hover:underline">Dispatches</a>
            <a href="/flow-home/#research" class="font-body text-body-sm text-light-on-primary hover:underline">Research</a>
          </div>
          <div class="col-span-6 md:col-span-2 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">Standards</span>
            <a href="/flow-home/#methodology-section" class="font-body text-body-sm text-light-on-primary hover:underline">Methodology</a>
            <a href="/why-it-works/" class="font-body text-body-sm text-light-on-primary hover:underline">Why It Works</a>
            <a href="/faq-1/" class="font-body text-body-sm text-light-on-primary hover:underline">FAQ</a>
            <a href="/flow-home/#newsletter" class="font-body text-body-sm text-light-on-primary hover:underline">Morning Brief</a>
          </div>
          <div class="col-span-12 md:col-span-3 flex flex-col gap-gutter-sm">
            <span class="font-label text-label-md uppercase text-light-on-primary-container">Editorial Desk</span>
            <p class="font-body text-body-sm text-light-on-primary-container">
              Tips, corrections, and market anomalies: <a href="mailto:desk@publicsentiment.news" class="text-dark-tertiary hover:underline">desk@publicsentiment.news</a>
            </p>
            <a href="/" class="mt-2 inline-flex items-center gap-1 font-mono text-mono-sm text-light-on-primary hover:text-dark-tertiary">
              Compare with Original Site ↗
            </a>
          </div>
        </div>
        <div class="pt-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <span class="font-body text-body-sm text-light-on-primary-container">© 2026 Public Sentiment · Predictions bring beliefs together; signals are not guarantees.</span>
          <span class="font-mono text-mono-sm text-light-on-primary-container">Polymarket &amp; Kalshi Feed · Informational only</span>
        </div>
      </div>
    </footer>

    <!-- Floating Side-by-Side Comparison Switcher -->
    <div class="fixed bottom-4 right-4 z-40 flex flex-wrap items-center gap-1.5 bg-light-primary text-light-on-primary px-3 py-2 rounded-full shadow-lg border border-light-primary-container text-xs font-label">
      <span class="px-2 py-0.5 rounded-full bg-market-up text-white uppercase tracking-wider text-[10px]">Flow Preview</span>
      <a href="/flow-home/" class="px-2 py-0.5 rounded-full hover:bg-light-primary-container transition-colors">Home</a>
      <a href="/flow-markets/" class="px-2 py-0.5 rounded-full hover:bg-light-primary-container transition-colors">Markets</a>
      <a href="/flow-article/" class="px-2 py-0.5 rounded-full hover:bg-light-primary-container transition-colors">Article</a>
      <span class="text-light-on-primary-container">|</span>
      <a href="/" class="px-2 py-0.5 rounded-full bg-light-surface text-light-primary hover:bg-light-surface-container-low transition-colors">Current Site ↗</a>
    </div>`;
}

function buildSharedBootScript(pageType, seed) {
  return `
<script>
(function(){
  var SEED = ${safeJsonForScript(seed)};
  var PAGE_TYPE = ${JSON.stringify(pageType)};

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
    if (c.indexOf('cult') !== -1) return 'culture';
    if (c.indexOf('sport') !== -1) return 'sports';
    if (c.indexOf('polit') !== -1) return 'politics';
    return 'finance';
  }
  function beatLabel(cat){
    var s = beatSlug(cat);
    if (s === 'tech') return 'Tech & AI';
    if (s === 'culture') return 'Culture';
    if (s === 'sports') return 'Sports';
    if (s === 'politics') return 'Politics';
    return 'Finance & Macro';
  }
  function fmtDelta(v){
    var n = Number(v || 0);
    var r = Math.abs(n) >= 10 ? Math.round(n) : Number(n.toFixed(1));
    return (n >= 0 ? '+' : '') + r + ' pts';
  }
  function fmtVol(v){
    var n = Number(v || 0);
    if (!n || isNaN(n)) return '$125K';
    if (n >= 1000000) return '$' + (n/1000000).toFixed(1) + 'M';
    if (n >= 1000) return '$' + Math.round(n/1000) + 'K';
    return '$' + Math.round(n);
  }

  // Wire Jetpack Subscriptions hidden WP nonce & action into styled Flow forms
  function wireJetpackForms(){
    var jpSrc = document.getElementById('flow-jp-source');
    var wpForm = jpSrc ? jpSrc.querySelector('form') : null;
    if (!wpForm) return;
    var action = wpForm.getAttribute('action') || 'https://wordpress.com/email-subscriptions';
    var hiddens = Array.prototype.slice.call(wpForm.querySelectorAll('input[type="hidden"]'));
    document.querySelectorAll('.flow-nl-form').forEach(function(form){
      form.setAttribute('action', action);
      form.setAttribute('method', 'post');
      hiddens.forEach(function(inp){
        if (!form.querySelector('input[name="' + inp.name + '"]')) {
          var clone = inp.cloneNode(true);
          clone.removeAttribute('id');
          form.appendChild(clone);
        }
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireJetpackForms);
  else wireJetpackForms();

  // Global Search Modal
  var searchModal = document.getElementById('flow-search-modal');
  var openSearch = document.getElementById('flow-open-search-btn');
  var closeSearch = document.getElementById('flow-close-search-btn');
  var searchInput = document.getElementById('flow-global-search-input');
  var searchResults = document.getElementById('flow-search-results');
  var wpSearchLink = document.getElementById('flow-wp-search-link');

  function renderGlobalSearch(query){
    var q = String(query || '').trim().toLowerCase();
    if (wpSearchLink) wpSearchLink.href = '/?s=' + encodeURIComponent(query || '');
    var posts = (SEED.posts || []).filter(function(p){
      return !q || (p.title + ' ' + p.category + ' ' + p.excerpt).toLowerCase().indexOf(q) !== -1;
    });
    var markets = (SEED.markets || []).filter(function(m){
      return !q || (m.eventTitle + ' ' + m.category + ' ' + m.platform).toLowerCase().indexOf(q) !== -1;
    });
    var html = '';
    if (posts.length === 0 && markets.length === 0) {
      html = '<p class="py-4 text-center font-body text-body-sm text-light-on-surface-variant">No direct matches — press Enter to run Full Site Search.</p>';
    } else {
      posts.slice(0, 5).forEach(function(p){
        html += '<a href="/flow-article/?post=' + encodeURIComponent(p.slug) + '" class="block py-3 hover:bg-light-surface-container-low px-2 rounded-sm">' +
          '<div class="flex items-center justify-between gap-2"><span class="font-label text-label-md uppercase text-light-secondary">' + esc(p.category) + ' Dispatch</span><span class="font-mono text-mono-sm text-light-on-surface-variant">' + esc(p.readTime || '4 min read') + '</span></div>' +
          '<div class="font-headline text-headline-sm text-light-on-surface mt-0.5">' + esc(p.title) + '</div></a>';
      });
      markets.slice(0, 4).forEach(function(m){
        var pct = Math.round((m.yesProb || 0.5) * 100);
        var d = fmtDelta(m.delta24hPts);
        var cls = Number(m.delta24hPts || 0) >= 0 ? 'text-market-up' : 'text-market-down';
        var href = m.postSlug ? '/flow-article/?post=' + encodeURIComponent(m.postSlug) : '/flow-markets/';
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
        window.location.href = '/?s=' + encodeURIComponent(searchInput.value.trim());
      }
    });
  }
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && searchModal && !searchModal.hidden) searchModal.hidden = true;
  });

  window.__FLOW_UTILS__ = { SEED: SEED, esc: esc, stripHtml: stripHtml, beatSlug: beatSlug, beatLabel: beatLabel, fmtDelta: fmtDelta, fmtVol: fmtVol, COVERS: ${safeJsonForScript(COVER_MAP)} };

  // Refresh live Polymarket & Kalshi ticker + stories from GitHub Pages reports
  Promise.all([
    fetch('${REPORTS_BASE}/market-scanner/latest.json').then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; }),
    fetch('${REPORTS_BASE}/newsroom/latest.json').then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; })
  ]).then(function(res){
    var scanner = res[0];
    var newsroom = res[1];
    if (!scanner || !Array.isArray(scanner.topStories) || !scanner.topStories.length) return;
    var nrResults = (newsroom && Array.isArray(newsroom.results)) ? newsroom.results : [];
    SEED.markets = scanner.topStories.map(function(st, idx){
      var nr = nrResults[idx] || nrResults.find(function(x){ return x.topic === st.eventTitle; }) || {};
      var slug = '';
      if (nr.postUrl) {
        var mSlug = nr.postUrl.replace(/\\/+$/, '').split('/').pop();
        if (mSlug) slug = mSlug;
      }
      return {
        storyIndex: idx + 1,
        eventTitle: st.eventTitle,
        shortTicker: String(st.eventTitle || '').replace(/\\b(will|the|announce[sd]?|a|in|by)\\b/gi, '').replace(/\\s+/g, ' ').trim(),
        platform: st.platform || 'Polymarket',
        category: (st.category && st.category.label) || st.category || 'Finance',
        yesProb: st.yesProb !== undefined ? st.yesProb : 0.5,
        delta24hPts: st.delta24hPts !== undefined ? st.delta24hPts : 0,
        delta1hPts: st.delta1hPts !== undefined ? st.delta1hPts : null,
        volume24h: st.volume24h || 0,
        url: st.url || '',
        reasons: st.reasons || [],
        postId: nr.postId || null,
        postSlug: slug,
        postTitle: nr.headline || st.eventTitle,
        chartEmbedUrl: nr.chartEmbedUrl || ''
      };
    });

    var activeCount = Number((scanner.baselines && scanner.baselines.polymarket && scanner.baselines.polymarket.activeMarketsWithVolume) || 0) +
      Number((scanner.baselines && scanner.baselines.kalshi && scanner.baselines.kalshi.activeMarketsWithVolume) || 0);
    if (activeCount > 0) {
      var acEl = document.getElementById('flow-active-count');
      if (acEl) acEl.textContent = activeCount.toLocaleString() + ' Active Markets Tracked';
    }
    if (scanner.dateET) {
      var dObj = new Date(scanner.dateET + 'T12:00:00Z');
      var dEl = document.getElementById('flow-ticker-date');
      if (dEl) dEl.textContent = dObj.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }) + ' · Live Market Feed';
    }
    var tickEl = document.getElementById('flow-ticker-items');
    if (tickEl) {
      tickEl.innerHTML = SEED.markets.slice(0, 4).map(function(m){
        var pct = Math.round((m.yesProb || 0.5) * 100);
        var d = Number(m.delta24hPts || 0);
        var dSign = d >= 0 ? ('+' + Math.round(d)) : String(Math.round(d));
        var cls = d >= 0 ? 'text-dark-tertiary' : 'text-dark-secondary';
        var label = esc(String(m.shortTicker || m.eventTitle).slice(0, 26));
        var href = m.postSlug ? '/flow-article/?post=' + encodeURIComponent(m.postSlug) : '/flow-markets/';
        return '<a href="' + href + '" class="flex items-center gap-gutter-sm hover:opacity-85 transition-opacity"><span class="font-label text-label-md text-light-on-primary uppercase">' + label + '</span><span class="font-mono text-mono-sm ' + cls + ' tabular-nums">' + pct + '% (' + dSign + ')</span></a>';
      }).join('');
    }
    document.dispatchEvent(new CustomEvent('flow:markets-updated', { detail: SEED }));
  });
})();
<\/script>`;
}

function buildHomepage(seed) {
  const posts = seed.posts || [];
  const leadPost = posts[0] || {};
  const leadMarket = (seed.markets || [])[0] || {};
  const knowledge = EDITORIAL_KNOWLEDGE;

  const pulseCardsHtml = (seed.markets || []).slice(0, 4).map((m) => {
    const slug = m.postSlug || leadPost.slug || '';
    const href = slug ? `/flow-article/?post=${encodeURIComponent(slug)}` : '/flow-markets/';
    const pct = Math.max(2, Math.min(99, Math.round((m.yesProb || 0.5) * 100)));
    const delta = Number(m.delta24hPts || 0);
    const deltaCls = delta >= 0 ? 'text-market-up' : 'text-market-down';
    const barCls = delta >= 0 ? 'bg-light-primary' : 'bg-light-secondary';
    const bs = getBeatSlug(m.category);
    const pulseGroup = bs === 'tech' ? 'tech' : (bs === 'culture' || bs === 'sports') ? 'culture-sports' : 'macro';

    return `
      <article data-category="${pulseGroup}" class="market-card flex flex-col justify-between bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg gap-gutter-sm">
        <header class="flex items-start justify-between gap-gutter-md">
          <div class="flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase text-light-on-surface-variant">${escapeHtml(getBeatDisplay(m.category))} · ${escapeHtml(m.platform)}</span>
            <h3 class="font-title text-title-md text-light-on-surface text-balance">${escapeHtml(m.eventTitle)}</h3>
          </div>
          <div class="flex flex-col items-end shrink-0">
            <span class="font-mono text-headline-md text-light-on-surface tabular-nums">${pct}%</span>
            <span class="font-mono text-mono-sm ${deltaCls} tabular-nums">${formatDeltaPts(delta)}</span>
          </div>
        </header>
        <div class="w-full h-2 bg-light-surface-container-high rounded-sm overflow-hidden">
          <div class="h-full ${barCls}" style="width:${pct}%"></div>
        </div>
        <footer class="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant">
          <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(m.volume24h)} 24h Vol</span>
          <a href="${href}" class="inline-flex items-center gap-gutter-xs font-label text-label-lg text-light-primary hover:text-light-secondary transition-colors duration-state-change">
            <span>Read Analysis</span>
            <span class="material-symbols-outlined text-title-sm" aria-hidden="true">arrow_forward</span>
          </a>
        </footer>
      </article>`;
  }).join('\n');

  const dispatchCardsHtml = posts.slice(0, 6).map((p, idx) => {
    const matchedMarket = (seed.markets || []).find((m) => m.postId === p.id || m.postSlug === p.slug) || {};
    const imgUrl = p.featuredImage || getCoverForCategory(p.category);
    const pct = matchedMarket.yesProb ? `${Math.round(matchedMarket.yesProb * 100)}% Implied Yes` : `${p.category} Dispatch`;
    const delta = Number(matchedMarket.delta24hPts || 0);
    const badgeCls = delta >= 0 ? 'text-market-up' : 'text-market-down';
    const dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : seed.dateLabel;

    return `
      <article class="h-full flex flex-col bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">
        <a href="/flow-article/?post=${encodeURIComponent(p.slug)}" class="aspect-video w-full bg-light-surface-container overflow-hidden border-b border-light-outline-variant block">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.title)}" class="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200">
        </a>
        <div class="p-gutter-lg flex flex-col justify-between flex-1 gap-gutter-md">
          <div class="flex flex-col gap-gutter-sm">
            <header class="flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md uppercase tracking-wider text-light-secondary">${escapeHtml(p.category)}</span>
              <h3 class="font-headline text-headline-sm text-light-on-surface text-balance">
                <a href="/flow-article/?post=${encodeURIComponent(p.slug)}" class="text-light-on-surface hover:text-light-secondary transition-colors">${escapeHtml(p.title)}</a>
              </h3>
              <p class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(dStr)} · ${escapeHtml(p.readTime || '4 min read')}</p>
            </header>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty">${escapeHtml(p.excerpt)}</p>
          </div>
          <div class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-2">
            <span class="font-mono text-mono-sm ${badgeCls} tabular-nums">${escapeHtml(pct)}</span>
            <a href="/flow-article/?post=${encodeURIComponent(p.slug)}" class="font-label text-label-lg text-light-primary hover:text-light-secondary transition-colors duration-state-change">Read Dispatch →</a>
          </div>
        </div>
      </article>`;
  }).join('\n');

  const researchCardsHtml = knowledge.map((k, idx) => `
    <button type="button" data-knowledge-idx="${idx}" class="flow-knowledge-card text-left h-full group flex flex-col justify-between bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-lg gap-gutter-sm hover:bg-light-surface-container-lowest hover:border-light-outline transition-colors duration-state-change ease-state-change">
      <header class="flex flex-col gap-gutter-xs w-full">
        <div class="flex items-center justify-between gap-2">
          <span class="font-label text-label-md uppercase ${k.accentClass}">${escapeHtml(k.tag)}</span>
          <span class="material-symbols-outlined text-title-md text-light-on-surface-variant group-hover:text-light-secondary">open_in_new</span>
        </div>
        <h3 class="font-headline text-headline-sm text-light-on-surface group-hover:text-light-secondary transition-colors duration-state-change">${escapeHtml(k.title)}</h3>
      </header>
      <p class="font-body text-body-md text-light-on-surface-variant">${escapeHtml(k.shortDesc)}</p>
      <span class="font-label text-label-md text-light-primary pt-1">Read Full Brief &amp; Citations →</span>
    </button>
  `).join('\n');

  const leadPct = leadMarket.yesProb ? `${Math.round(leadMarket.yesProb * 100)}% YES` : 'Live Odds';
  const leadDelta = leadMarket.delta24hPts ? formatDeltaPts(leadMarket.delta24hPts) : '';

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
        <div class="col-span-12 lg:col-span-7 flex flex-col bg-dark-surface text-dark-on-surface border border-dark-outline-variant rounded-sm overflow-hidden">
          <div class="relative aspect-video w-full overflow-hidden border-b border-dark-outline-variant">
            <img src="${COVER_MAP.hero}" alt="Fanned broadsheet financial newspapers and probability curve under warm studio lighting" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-gradient-to-t from-dark-surface via-dark-surface/45 to-transparent"></div>
            <div class="absolute bottom-0 left-0 right-0 p-gutter-xl flex flex-col gap-gutter-xs">
              <span class="font-label text-label-md uppercase tracking-wider text-dark-tertiary">Lead Edition · ${escapeHtml(seed.dateLabel)}</span>
              <h1 class="flow-hero-title font-display text-display-lg text-dark-on-surface text-balance">Read the news before it happens.</h1>
            </div>
          </div>
          <div class="p-gutter-xl flex flex-col justify-between flex-1 gap-gutter-lg">
            <div class="flex flex-col gap-gutter-md">
              <p class="font-body text-body-lg text-dark-on-surface-variant text-pretty max-w-prose">
                Traditional news tells you what happened. We tell you what happens next. When an earnings report lands or an election takes an unexpected turn, traders put a price on what comes next — Public Sentiment reports the verified story behind the move.
              </p>
              <a id="flow-hero-spotlight" href="/flow-article/?post=${encodeURIComponent(leadPost.slug || '')}" class="block bg-dark-surface-container border border-dark-outline-variant rounded-sm p-gutter-md hover:border-dark-tertiary transition-colors">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span class="font-label text-label-md uppercase text-dark-tertiary">Today's #1 Lead Dispatch · ${escapeHtml(leadPost.category || 'Markets')}</span>
                  <span class="font-mono text-mono-sm text-dark-tertiary tabular-nums">${escapeHtml(leadPct)} (${escapeHtml(leadDelta)})</span>
                </div>
                <div class="font-headline text-headline-sm text-dark-on-surface">${escapeHtml(leadPost.title || "Read today's top moving market story")}</div>
              </a>
            </div>
            <div class="flex flex-wrap items-center gap-gutter-md pt-gutter-md border-t border-dark-outline-variant">
              <a id="flow-hero-cta" href="/flow-article/?post=${encodeURIComponent(leadPost.slug || '')}" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-light-secondary text-light-on-secondary rounded-sm border border-light-secondary hover:opacity-90 transition-opacity duration-state-change ease-state-change">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">trending_up</span>
                <span class="font-label text-label-lg">Read Today's Lead Brief</span>
              </a>
              <a href="/flow-markets/" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-dark-surface-container text-dark-on-surface rounded-sm border border-dark-outline-variant hover:bg-dark-surface-container-high transition-colors duration-state-change ease-state-change">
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
            <div class="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Filter markets by beat">
              <button data-filter="all" aria-pressed="true" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary transition-colors">
                <span class="font-label text-label-md">All Markets</span>
              </button>
              <button data-filter="macro" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Finance &amp; Macro</span>
              </button>
              <button data-filter="tech" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Tech &amp; AI</span>
              </button>
              <button data-filter="culture-sports" aria-pressed="false" type="button" class="market-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
                <span class="font-label text-label-md">Culture &amp; Sports</span>
              </button>
            </div>
          </div>

          <div id="flow-pulse-list" class="flex flex-col gap-gutter-md flex-1 justify-between">
            ${pulseCardsHtml}
          </div>
        </div>

      </div>
    </section>

    <!-- Latest Dispatches: 3-Column Editorial Feature Grid -->
    <section id="dispatches" class="max-w-7xl mx-auto px-page-margin pb-section">
      <div class="flex flex-wrap items-baseline justify-between gap-gutter-md border-t-2 border-light-on-surface pt-gutter-md mb-gutter-lg">
        <h2 class="font-headline text-headline-lg text-light-on-surface">Latest Dispatches</h2>
        <span class="font-body text-body-sm text-light-on-surface-variant">Live published reporting anchored to Polymarket &amp; Kalshi liquidity</span>
      </div>

      <div id="flow-dispatches-grid" class="grid grid-cols-1 md:grid-cols-3 items-stretch gap-gutter-lg">
        ${dispatchCardsHtml}
      </div>
    </section>

    <!-- Daily Newsletter Signup Band -->
    <section id="newsletter" class="bg-light-surface-container-low border-y border-light-outline-variant py-section">
      <div class="max-w-7xl mx-auto px-page-margin">
        <div class="grid grid-cols-12 gap-gutter-xl items-center">
          <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-light-secondary">The Morning Sentiment</span>
            <h2 class="font-headline text-headline-lg text-light-on-surface text-balance">Sign up to read the news before it happens.</h2>
            <p class="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
              Get daily probability swings, catalyst breakdowns, and zero punditry straight in your inbox. We never sell your information.
            </p>
          </div>
          <div class="col-span-12 lg:col-span-5">
            <form id="newsletter-form" class="flow-nl-form flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm" action="https://wordpress.com/email-subscriptions" method="post">
              <label class="flex-1 flex flex-col gap-gutter-xs">
                <span class="font-label text-label-md text-light-on-surface">Email address</span>
                <input id="newsletter-email" name="email" type="email" required placeholder="you@domain.com" inputmode="email" class="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
              </label>
              <button type="submit" name="jetpack_subscriptions_widget" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors shrink-0">
                <span class="font-label text-label-lg">Get Morning Brief</span>
              </button>
            </form>
            <p class="font-body text-body-sm text-light-on-surface-variant mt-gutter-sm">
              We use your email address to send the Public Sentiment newsletter.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Research, Methodology & Wisdom of Crowds (From Existing Site Content) -->
    <section id="research" class="max-w-7xl mx-auto px-page-margin py-section">
      <div id="methodology-section" class="flex flex-wrap items-baseline justify-between gap-gutter-md border-t-2 border-light-on-surface pt-gutter-md mb-gutter-lg">
        <h2 class="font-headline text-headline-lg text-light-on-surface">Research, Methodology &amp; Public Sentiment Guide</h2>
        <span class="font-body text-body-sm text-light-on-surface-variant">Click any card to read the full deep dive, record, or FAQ from our archive</span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 items-stretch gap-gutter-lg">
        ${researchCardsHtml}
      </div>

      <!-- Inline Reader Drawer for selected Research / FAQ / Methodology Card -->
      <div id="flow-knowledge-panel" class="mt-gutter-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-xl">
        <div class="flex flex-wrap items-start justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
          <div>
            <span id="fk-tag" class="font-label text-label-md uppercase tracking-wider text-light-secondary">${escapeHtml(knowledge[0].tag)}</span>
            <h3 id="fk-title" class="font-headline text-headline-lg text-light-on-surface mt-1">${escapeHtml(knowledge[0].title)}</h3>
          </div>
          <a id="fk-source" href="${escapeHtml(knowledge[0].sourceLink)}" target="_blank" rel="noopener" class="font-mono text-mono-sm text-light-primary hover:underline">View Standalone Page ↗</a>
        </div>
        <div id="fk-highlights" class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md my-gutter-lg">
          ${knowledge[0].highlights.map((h) => `
            <div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md">
              <div class="font-label text-label-md uppercase text-light-secondary">${escapeHtml(h.k)}</div>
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
    var pulseContainer = document.getElementById('flow-pulse-list');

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
          marketCards.forEach(function (card) {
            var cat = card.getAttribute('data-category');
            card.hidden = !(filter === 'all' || cat === filter);
          });
        };
      });
    }
    bindPulseFilter();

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
          return '<div class="bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md"><div class="font-label text-label-md uppercase text-light-secondary">' + window.__FLOW_UTILS__.esc(h.k) + '</div><div class="font-body text-body-sm text-light-on-surface mt-1">' + window.__FLOW_UTILS__.esc(h.v) + '</div></div>';
        }).join('');
        document.getElementById('fk-body').innerHTML = item.paragraphs.map(function(p){
          return '<p class="font-body text-body-md text-light-on-surface">' + window.__FLOW_UTILS__.esc(p) + '</p>';
        }).join('');
        document.getElementById('flow-knowledge-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    // Dynamic live refresh of WordPress posts so tomorrow's 6:00 AM stories appear automatically
    fetch('/wp-json/wp/v2/posts?per_page=9&_embed=1')
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(livePosts){
        if (!Array.isArray(livePosts) || !livePosts.length) return;
        var grid = document.getElementById('flow-dispatches-grid');
        var U = window.__FLOW_UTILS__;
        var COVERS = U.COVERS;
        var html = livePosts.slice(0, 6).map(function(p){
          var terms = p._embedded && p._embedded['wp:term'] && p._embedded['wp:term'][0] ? p._embedded['wp:term'][0] : [];
          var cat = terms[0] ? terms[0].name : 'Markets';
          var feat = p._embedded && p._embedded['wp:featuredmedia'] && p._embedded['wp:featuredmedia'][0] ? p._embedded['wp:featuredmedia'][0].source_url : '';
          var bs = U.beatSlug(cat);
          var img = feat || COVERS[bs] || COVERS.finance;
          var title = U.stripHtml(p.title && p.title.rendered);
          var excerpt = U.stripHtml(p.excerpt && p.excerpt.rendered);
          var m = (U.SEED.markets || []).find(function(x){ return x.postId === p.id || x.postSlug === p.slug; });
          var badge = m && m.yesProb ? Math.round(m.yesProb * 100) + '% Implied Yes' : cat + ' Dispatch';
          var badgeCls = m && Number(m.delta24hPts || 0) < 0 ? 'text-market-down' : 'text-market-up';
          var dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
          return '<article class="h-full flex flex-col bg-light-surface-container-lowest border border-light-outline-variant rounded-sm overflow-hidden">' +
            '<a href="/flow-article/?post=' + encodeURIComponent(p.slug) + '" class="aspect-video w-full bg-light-surface-container overflow-hidden border-b border-light-outline-variant block">' +
            '<img src="' + U.esc(img) + '" alt="' + U.esc(title) + '" class="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"></a>' +
            '<div class="p-gutter-lg flex flex-col justify-between flex-1 gap-gutter-md"><div class="flex flex-col gap-gutter-sm">' +
            '<header class="flex flex-col gap-gutter-xs"><span class="font-label text-label-md uppercase tracking-wider text-light-secondary">' + U.esc(cat) + '</span>' +
            '<h3 class="font-headline text-headline-sm text-light-on-surface text-balance"><a href="/flow-article/?post=' + encodeURIComponent(p.slug) + '" class="text-light-on-surface hover:text-light-secondary transition-colors">' + U.esc(title) + '</a></h3>' +
            '<p class="font-body text-body-sm text-light-on-surface-variant">' + U.esc(dStr) + ' · Public Sentiment Desk</p></header>' +
            '<p class="font-body text-body-md text-light-on-surface-variant text-pretty">' + U.esc(excerpt) + '</p></div>' +
            '<div class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-2">' +
            '<span class="font-mono text-mono-sm ' + badgeCls + ' tabular-nums">' + U.esc(badge) + '</span>' +
            '<a href="/flow-article/?post=' + encodeURIComponent(p.slug) + '" class="font-label text-label-lg text-light-primary hover:text-light-secondary transition-colors">Read Dispatch →</a></div></div></article>';
        }).join('');
        if (grid && html) grid.innerHTML = html;
      }).catch(function(){});
  })();
  <\/script>
</div>
<!-- /wp:html -->

<!-- wp:html -->
<div id="flow-jp-source" style="display:none" aria-hidden="true">
<!-- /wp:html -->

<!-- wp:jetpack/subscriptions {"submitButtonText":"Get Morning Brief","subscribePlaceholder":"you@domain.com","showSubscribersTotal":false} /-->

<!-- wp:html -->
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildArticlePage(seed) {
  const posts = seed.posts || [];
  const p = posts[0] || {};
  const m = (seed.markets || []).find((x) => x.postId === p.id || x.postSlug === p.slug) || (seed.markets || [])[0] || {};
  const pct = Math.max(2, Math.min(99, Math.round((m.yesProb || 0.5) * 100)));
  const noPct = 100 - pct;
  const delta = Number(m.delta24hPts || 0);
  const dCls = delta >= 0 ? 'text-market-up' : 'text-market-down';

  const switcherPills = posts.slice(0, 6).map((item, idx) => `
    <button type="button" data-post-slug="${escapeHtml(item.slug)}" class="flow-story-pill px-3 py-1.5 rounded-full border text-xs font-label transition-colors ${idx === 0 ? 'bg-light-primary text-light-on-primary border-light-primary' : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container'}">
      ${idx + 1}. ${escapeHtml(item.category)}: ${escapeHtml(item.title.slice(0, 38))}${item.title.length > 38 ? '…' : ''}
    </button>
  `).join('\n');

  const relatedHtml = (seed.markets || []).slice(1, 5).map((rm) => {
    const rPct = Math.round((rm.yesProb || 0.5) * 100);
    const rDelta = Number(rm.delta24hPts || 0);
    const rCls = rDelta >= 0 ? 'text-market-up' : 'text-market-down';
    const rHref = rm.postSlug ? `/flow-article/?post=${encodeURIComponent(rm.postSlug)}` : '/flow-markets/';
    return `
      <a href="${rHref}" class="group flex items-center justify-between gap-gutter-md bg-light-surface-container-low border border-light-outline-variant rounded-sm p-gutter-md hover:bg-light-surface-container-lowest hover:border-light-outline transition-colors duration-state-change">
        <div class="flex flex-col gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">${escapeHtml(getBeatDisplay(rm.category))}</span>
          <span class="font-title text-title-sm text-light-on-surface group-hover:text-light-secondary transition-colors">${escapeHtml(rm.eventTitle)}</span>
        </div>
        <div class="flex flex-col items-end shrink-0">
          <span class="font-mono text-title-lg text-light-on-surface tabular-nums">${rPct}%</span>
          <span class="font-mono text-mono-sm ${rCls} tabular-nums">${formatDeltaPts(rDelta)}</span>
        </div>
      </a>`;
  }).join('\n');

  const heroCover = p.featuredImage || getCoverForCategory(p.category || m.category);

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Market Dispatch — Public Sentiment')}
  ${buildHeaderHtml('article', seed)}

  <main class="flex-1">
    <!-- Quick Dispatch Switcher to compare all published stories -->
    <div class="bg-light-surface-container-low border-b border-light-outline-variant">
      <div class="max-w-7xl mx-auto px-page-margin py-gutter-sm flex flex-wrap items-center gap-gutter-sm">
        <span class="font-mono text-mono-sm uppercase text-light-on-surface-variant mr-1">Switch Live Story:</span>
        ${switcherPills}
      </div>
    </div>

    <article class="max-w-7xl mx-auto px-page-margin py-section">
      <!-- Breadcrumb Trail -->
      <nav aria-label="Breadcrumb" class="flex items-center justify-between gap-gutter-md pb-gutter-lg border-b border-light-outline-variant mb-gutter-xl">
        <a href="/flow-home/" class="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:text-light-secondary transition-colors">
          <span class="material-symbols-outlined text-title-sm" aria-hidden="true">arrow_back</span>
          <span>Back to Front Page</span>
        </a>
        <div class="flex items-center gap-gutter-sm">
          <a id="fa-orig-link" href="${escapeHtml(p.link || '/')}" target="_blank" rel="noopener" class="font-mono text-mono-sm text-light-on-surface-variant hover:text-light-primary">
            View Same Story on Current Site ↗
          </a>
        </div>
      </nav>

      <!-- 12-Column Editorial + Linked Market Layout -->
      <div class="grid grid-cols-12 gap-gutter-xl items-start">

        <!-- Left 8 Columns: Article Content -->
        <div id="article-body" class="col-span-12 lg:col-span-8 flex flex-col gap-gutter-lg">
          <header class="flex flex-col gap-gutter-md">
            <div class="flex flex-wrap items-center gap-gutter-sm">
              <span id="fa-category" class="font-label text-label-md uppercase tracking-wider text-light-secondary">${escapeHtml(p.category || 'Markets')}</span>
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
              <span class="font-label text-label-md uppercase tracking-wider text-light-secondary">Key Catalyst Signals</span>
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
              <span class="font-label text-label-md uppercase tracking-wider text-light-secondary">The Morning Sentiment</span>
              <h3 class="font-headline text-headline-md text-light-on-surface">Sign up to read the news before it happens</h3>
              <p class="font-body text-body-md text-light-on-surface-variant">
                Daily market-implied probabilities, catalyst timelines, and verified reporting. We never sell your information.
              </p>
            </div>
            <form id="article-newsletter-form" class="flow-nl-form flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm" action="https://wordpress.com/email-subscriptions" method="post">
              <label class="flex-1 flex flex-col gap-gutter-xs">
                <span class="font-label text-label-md text-light-on-surface">Email address</span>
                <input name="email" type="email" required placeholder="you@domain.com" inputmode="email" class="w-full px-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
              </label>
              <button type="submit" name="jetpack_subscriptions_widget" class="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm bg-light-primary text-light-on-primary rounded-sm border border-light-primary hover:bg-light-primary-container transition-colors shrink-0">
                <span class="font-label text-label-lg">Subscribe Free</span>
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
                <span class="font-label text-label-md uppercase tracking-wider text-light-secondary">Linked Contract</span>
                <span id="lm-vol" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(m.volume24h)} Vol</span>
              </div>
              <h2 id="lm-title" class="font-headline text-headline-sm text-light-on-surface text-balance">${escapeHtml(m.eventTitle || p.title)}</h2>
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
                <span id="lm-no-cents" class="font-mono text-mono-sm text-light-secondary tabular-nums">NO ${noPct}¢</span>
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
                  <line x1="0" y1="20" x2="280" y2="20" stroke="#C5C6CE" stroke-dasharray="2 3" stroke-width="1"></line>
                  <line x1="0" y1="50" x2="280" y2="50" stroke="#C5C6CE" stroke-dasharray="2 3" stroke-width="1"></line>
                  <line x1="0" y1="80" x2="280" y2="80" stroke="#C5C6CE" stroke-dasharray="2 3" stroke-width="1"></line>
                  <polyline id="lm-poly" fill="none" stroke="${delta >= 0 ? '#006A63' : '#B02D25'}" stroke-width="2.5" points="0,72 60,64 130,52 210,36 280,22"></polyline>
                  <circle id="lm-dot" cx="280" cy="22" r="4" fill="${delta >= 0 ? '#006A63' : '#B02D25'}"></circle>
                </svg>
                <div class="flex items-center justify-between pt-gutter-xs">
                  <span id="lm-prev-label" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Prior: ${Math.max(1, Math.min(99, Math.round(pct - delta)))}%</span>
                  <span id="lm-now-label" class="font-mono text-mono-sm ${dCls} tabular-nums">Now: ${pct}%</span>
                </div>
              </div>
            </div>

            <footer class="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-2">
              <span id="lm-platform" class="font-body text-body-sm text-light-on-surface-variant">Venue: ${escapeHtml(m.platform || 'Polymarket / Kalshi')}</span>
              <a id="lm-venue-link" href="${escapeHtml(m.url || '/flow-markets/')}" target="_blank" rel="noopener" class="font-label text-label-lg text-light-primary hover:text-light-secondary transition-colors">
                Open Contract ↗
              </a>
            </footer>
          </section>

          <!-- Related Markets Stack -->
          <section class="flex flex-col gap-gutter-sm">
            <h3 class="font-title text-title-md text-light-on-surface border-b border-light-outline-variant pb-gutter-xs">Today's Other Moving Markets</h3>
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
            <a href="/flow-home/#methodology-section" class="font-label text-label-md text-light-primary hover:underline mt-1">Read Resolution Audit Rules →</a>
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
    var markets = (U.SEED.markets || []).slice();
    var currentSlug = new URLSearchParams(window.location.search).get('post') || (posts[0] && posts[0].slug) || '';

    function renderArticle(slug){
      var p = posts.find(function(x){ return x.slug === slug || String(x.id) === String(slug); }) || posts[0];
      if (!p) return;
      var m = markets.find(function(x){ return x.postId === p.id || x.postSlug === p.slug; }) || markets[0] || {};
      var pct = Math.max(2, Math.min(99, Math.round((m.yesProb || 0.5) * 100)));
      var noPct = 100 - pct;
      var d24 = Number(m.delta24hPts || 0);
      var d1 = m.delta1hPts !== null && m.delta1hPts !== undefined ? Number(m.delta1hPts) : null;
      var up = d24 >= 0;

      document.getElementById('fa-category').textContent = p.category || 'Markets';
      var sb = document.getElementById('fa-shift-badge');
      sb.textContent = U.fmtDelta(d24) + ' (24H) · ' + pct + '% IMPLIED YES';
      sb.className = 'font-mono text-mono-sm tabular-nums ' + (up ? 'text-market-up' : 'text-market-down');
      document.getElementById('fa-title').textContent = p.title;
      document.getElementById('fa-excerpt').textContent = p.excerpt;
      var dStr = p.date ? new Date(p.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : U.SEED.dateLabel;
      document.getElementById('fa-meta').textContent = dStr + ' · ' + (p.readTime || '4 min read');
      document.getElementById('fa-orig-link').href = p.link || '/';
      document.getElementById('fa-hero-img').src = p.featuredImage || U.COVERS[U.beatSlug(p.category || m.category)] || U.COVERS.finance;
      document.getElementById('fa-hero-img').alt = p.title;
      document.getElementById('fa-prose').innerHTML = p.content || ('<p>' + U.esc(p.excerpt) + '</p>');

      // Fallback chart if body lacked iframe
      var fb = document.getElementById('fa-chart-fallback');
      if (fb) {
        if ((p.content || '').indexOf('<iframe') === -1 && m.chartEmbedUrl) {
          fb.innerHTML = '<iframe src="' + U.esc(m.chartEmbedUrl) + '" style="width:100%;height:520px;border:0;" loading="lazy"></iframe>';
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
      document.getElementById('lm-vol').textContent = U.fmtVol(m.volume24h) + ' 24h Vol';
      document.getElementById('lm-title').textContent = m.eventTitle || p.title;
      document.getElementById('lm-pct').textContent = pct + '%';
      document.getElementById('lm-bar-yes').style.width = pct + '%';
      document.getElementById('lm-bar-no').style.width = noPct + '%';
      document.getElementById('lm-yes-cents').textContent = 'YES ' + pct + '¢';
      document.getElementById('lm-no-cents').textContent = 'NO ' + noPct + '¢';
      var td = document.getElementById('timeframe-delta');
      td.textContent = U.fmtDelta(d24) + ' (24h)';
      td.className = 'font-mono text-mono-md tabular-nums ' + (up ? 'text-market-up' : 'text-market-down');
      document.getElementById('lm-platform').textContent = 'Venue: ' + (m.platform || 'Polymarket / Kalshi');
      document.getElementById('lm-venue-link').href = m.url || '/flow-markets/';

      // Sparkline direction based on 24h prior -> now
      var prior = Math.max(2, Math.min(98, Math.round(pct - d24)));
      var y1 = Math.round(82 - (prior / 100) * 66);
      var yMid = Math.round((y1 + (82 - (pct / 100) * 66)) / 2);
      var y2 = Math.round(82 - (pct / 100) * 66);
      var stroke = up ? '#006A63' : '#B02D25';
      var poly = document.getElementById('lm-poly');
      var dot = document.getElementById('lm-dot');
      if (poly) {
        poly.setAttribute('points', '0,' + y1 + ' 70,' + Math.round((y1+yMid)/2) + ' 140,' + yMid + ' 210,' + Math.round((yMid+y2)/2) + ' 280,' + y2);
        poly.setAttribute('stroke', stroke);
      }
      if (dot) { dot.setAttribute('cy', y2); dot.setAttribute('fill', stroke); }
      document.getElementById('lm-prev-label').textContent = '24h Ago: ' + prior + '%';
      var nl = document.getElementById('lm-now-label');
      nl.textContent = 'Now: ' + pct + '%';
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
    fetch('/wp-json/wp/v2/posts?per_page=10&_embed=1')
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
        renderArticle(new URLSearchParams(window.location.search).get('post') || posts[0].slug);
      }).catch(function(){});
  })();
  <\/script>
</div>
<!-- /wp:html -->

<!-- wp:html -->
<div id="flow-jp-source" style="display:none" aria-hidden="true">
<!-- /wp:html -->

<!-- wp:jetpack/subscriptions {"submitButtonText":"Subscribe Free","subscribePlaceholder":"you@domain.com","showSubscribersTotal":false} /-->

<!-- wp:html -->
</div>
<!-- /wp:html -->`;

  return html.trim();
}

function buildMarketsDashboard(seed) {
  const rows = seed.dashboardRows || [];
  const totalVol = rows.reduce((s, r) => s + Number(r.volume24h || 0), 0);
  const topMover = rows.reduce((best, r) => (Math.abs(r.delta24hPts || 0) > Math.abs(best.delta24hPts || 0) ? r : best), rows[0] || {});

  const rowsHtml = rows.map((r) => {
    const pct = Math.max(1, Math.min(99, Math.round((r.yesProb || 0.5) * 100)));
    const d = Number(r.delta24hPts || 0);
    const dCls = d >= 0 ? 'text-market-up' : 'text-market-down';
    const bs = getBeatSlug(r.category);
    const readHref = r.postSlug ? `/flow-article/?post=${encodeURIComponent(r.postSlug)}` : (r.url || '/flow-home/');
    const searchStr = `${r.eventTitle} ${r.platform} ${r.category} ${r.subLabel || ''}`.toLowerCase();

    return `
      <tr class="mover-row hover:bg-light-surface-container-low transition-colors duration-state-change" data-beat="${bs}" data-search="${escapeHtml(searchStr)}">
        <td class="px-gutter-lg py-gutter-md">
          <div class="font-title text-title-sm text-light-on-surface">${escapeHtml(r.eventTitle)}</div>
          <div class="font-mono text-mono-sm text-light-on-surface-variant">${escapeHtml(r.platform)}${r.subLabel ? ` · ${escapeHtml(r.subLabel)}` : ''}</div>
        </td>
        <td class="px-gutter-md py-gutter-md">
          <span class="font-label text-label-md text-light-on-surface-variant">${escapeHtml(getBeatDisplay(r.category))}</span>
        </td>
        <td class="px-gutter-md py-gutter-md text-right">
          <span class="font-mono text-mono-md text-light-on-surface tabular-nums">${pct}%</span>
        </td>
        <td class="px-gutter-md py-gutter-md text-right">
          <span class="font-mono text-mono-sm ${dCls} tabular-nums">${formatDeltaPts(d)}</span>
        </td>
        <td class="px-gutter-md py-gutter-md text-right">
          <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(r.volume24h)}</span>
        </td>
        <td class="px-gutter-lg py-gutter-md text-right">
          <a href="${escapeHtml(readHref)}" class="font-label text-label-lg text-light-primary hover:text-light-secondary transition-colors">Read →</a>
        </td>
      </tr>`;
  }).join('\n');

  const breakoutHtml = (seed.markets || []).slice(0, 3).map((m, idx) => {
    const d = Number(m.delta24hPts || 0);
    const dCls = d >= 0 ? 'text-dark-tertiary' : 'text-dark-secondary';
    const href = m.postSlug ? `/flow-article/?post=${encodeURIComponent(m.postSlug)}` : '/flow-article/';
    const borderCls = idx < 2 ? 'pb-gutter-md border-b border-dark-outline-variant' : '';
    return `
      <a href="${href}" class="group flex flex-col gap-gutter-xs ${borderCls}">
        <div class="flex items-center justify-between">
          <span class="font-label text-label-md uppercase ${dCls}">${escapeHtml(getBeatDisplay(m.category))}</span>
          <span class="font-mono text-mono-sm ${dCls} tabular-nums">${formatDeltaPts(d)}</span>
        </div>
        <span class="font-title text-title-sm text-dark-on-surface group-hover:text-dark-tertiary transition-colors">${escapeHtml(m.postTitle || m.eventTitle)}</span>
        <span class="font-body text-body-sm text-dark-on-surface-variant">${escapeHtml(m.reasons?.[0] || `${m.platform} active mover`)}</span>
      </a>`;
  }).join('\n');

  // Volume share by beat across tracked rows
  const beatTotals = { culture: 0, sports: 0, tech: 0, finance: 0, politics: 0 };
  for (const r of rows) {
    const bs = getBeatSlug(r.category);
    beatTotals[bs] = (beatTotals[bs] || 0) + Number(r.volume24h || 0);
  }
  const grandTotal = Math.max(1, Object.values(beatTotals).reduce((a, b) => a + b, 0));
  const beatBars = [
    { label: 'Culture & Film', key: 'culture', color: 'bg-light-primary' },
    { label: 'Sports', key: 'sports', color: 'bg-market-up' },
    { label: 'Tech & AI', key: 'tech', color: 'bg-light-secondary' },
    { label: 'Finance & Macro', key: 'finance', color: 'bg-light-outline' }
  ].map((b) => {
    const pct = Math.max(2, Math.round(((beatTotals[b.key] || 0) / grandTotal) * 100));
    return `
      <div class="flex flex-col gap-gutter-xs">
        <div class="flex items-center justify-between">
          <span class="font-body text-body-sm text-light-on-surface">${escapeHtml(b.label)}</span>
          <span class="font-mono text-mono-sm text-light-on-surface tabular-nums">${pct}%</span>
        </div>
        <div class="w-full h-2 bg-light-surface-container-high rounded-sm overflow-hidden">
          <div class="h-full ${b.color}" style="width:${pct}%"></div>
        </div>
      </div>`;
  }).join('\n');

  const html = `
<!-- wp:html -->
<div class="flow-preview-root alignfull bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
  ${buildSharedHead('Trending Topics Dashboard — Public Sentiment')}
  ${buildHeaderHtml('markets', seed)}

  <main id="dashboard-top" class="flex-1">
    <div class="max-w-7xl mx-auto px-page-margin py-section flex flex-col gap-gutter-xl">

      <!-- Dashboard Header + Search & Beat Filter Bar -->
      <section class="flex flex-col gap-gutter-lg border-b border-light-outline-variant pb-gutter-xl">
        <div class="grid grid-cols-12 gap-gutter-lg items-end">
          <div class="col-span-12 lg:col-span-7 flex flex-col gap-gutter-xs">
            <span class="font-label text-label-md uppercase tracking-wider text-light-secondary">Real-Time Telemetry</span>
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
                <input id="topic-search" type="search" placeholder="e.g. Claude, Avengers, Variational, Jaguars" class="w-full pl-10 pr-gutter-md py-gutter-sm bg-light-surface-container-lowest text-light-on-surface placeholder:text-light-on-surface-variant border border-light-outline-variant rounded-sm font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none">
              </div>
            </label>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-gutter-md">
          <div class="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Filter dashboard by beat">
            <button data-beat="all" aria-pressed="true" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary border border-light-primary transition-colors">
              <span class="font-label text-label-md">All Beats</span>
            </button>
            <button data-beat="finance" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Finance &amp; Macro</span>
            </button>
            <button data-beat="tech" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Tech &amp; AI</span>
            </button>
            <button data-beat="culture" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Culture</span>
            </button>
            <button data-beat="sports" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Sports</span>
            </button>
            <button data-beat="politics" aria-pressed="false" type="button" class="dash-filter-btn inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors">
              <span class="font-label text-label-md">Politics</span>
            </button>
          </div>
          <span id="visible-count" class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">Showing ${rows.length} of ${rows.length} trending contracts</span>
        </div>
      </section>

      <!-- Glanceable Top KPI Strip -->
      <section aria-label="Market summary metrics" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 items-stretch gap-gutter-lg">
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">Top Story 24h Volume</span>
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
          <span class="font-mono text-mono-sm text-light-secondary tabular-nums">${seed.totalScanned.toLocaleString()} total scanned daily</span>
        </div>
        <div class="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-xs">
          <span class="font-label text-label-md uppercase text-light-on-surface-variant">Published Dispatches</span>
          <span class="font-mono text-display-md text-light-on-surface tabular-nums">${(seed.posts || []).length}</span>
          <span class="font-body text-body-sm text-light-on-surface-variant">Fact-checked with live charts</span>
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
            <span class="font-body text-body-sm text-light-on-surface-variant">Try clearing your search query or switching back to All Beats.</span>
          </div>
        </div>

        <!-- Right 4 Columns: Breakout Catalysts & Volume Breakdown -->
        <aside class="col-span-12 lg:col-span-4 flex flex-col gap-gutter-lg">

          <!-- Breakout Narratives (Dark Ink Spotlight) -->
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
              <h2 class="font-title text-title-md text-light-on-surface">Tracked Volume Share by Beat</h2>
              <span class="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">${formatMoneyCompact(grandTotal)}</span>
            </div>
            <div class="flex flex-col gap-gutter-md">
              ${beatBars}
            </div>
          </section>

        </aside>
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
  })();
  <\/script>
</div>
<!-- /wp:html -->`;

  return html.trim();
}

async function upsertWordPressPage({ slug, title, content, authHeader }) {
  const existingRes = await fetch(
    `${WP_SITE_URL}/wp-json/wp/v2/pages?slug=${encodeURIComponent(slug)}&status=publish,draft,pending,private`,
    { headers: { Authorization: authHeader }, signal: AbortSignal.timeout(20000) }
  );
  const existing = existingRes.ok ? await existingRes.json() : [];
  const pageId = Array.isArray(existing) && existing[0]?.id ? existing[0].id : null;

  const endpoint = pageId
    ? `${WP_SITE_URL}/wp-json/wp/v2/pages/${pageId}`
    : `${WP_SITE_URL}/wp-json/wp/v2/pages`;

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
      content
    }),
    signal: AbortSignal.timeout(30000)
  });

  const saved = await saveRes.json();
  if (!saveRes.ok) {
    throw new Error(`Failed saving page /${slug}/ (${saveRes.status}): ${JSON.stringify(saved).slice(0, 300)}`);
  }
  return { id: saved.id, slug: saved.slug, link: saved.link, updated: Boolean(pageId) };
}

async function main() {
  const scanner = readJsonSafe('reports/market-scanner/latest.json') || {};
  const newsroom = readJsonSafe('reports/newsroom/latest.json') || {};
  const graphData = readJsonSafe('reports/graph-agent/latest.json') || {};
  const wpPosts = await fetchLiveWpPosts();

  const stories = scanner.topStories || [];
  const nrResults = newsroom.results || [];
  const charts = graphData.charts || [];

  const markets = stories.map((st, idx) => {
    const nr = nrResults[idx] || nrResults.find((r) => r.topic === st.eventTitle) || {};
    const ch = charts.find((c) => c.storyIndex === idx + 1) || charts[idx] || {};
    const matchedPost = wpPosts.find((p) => p.id === nr.postId || (nr.postUrl && p.link === nr.postUrl)) || wpPosts[idx] || {};
    return {
      storyIndex: idx + 1,
      eventTitle: st.eventTitle,
      shortTicker: String(st.eventTitle || '').replace(/\b(will|the|announce[sd]?|a|in|by)\b/gi, '').replace(/\s+/g, ' ').trim(),
      platform: st.platform || 'Polymarket',
      category: st.category?.label || st.category || 'Finance',
      yesProb: st.yesProb ?? 0.5,
      delta24hPts: st.delta24hPts ?? 0,
      delta1hPts: st.delta1hPts ?? null,
      volume24h: st.volume24h ?? 0,
      url: st.url || ch.poly?.url || ch.kalshi?.url || '',
      reasons: st.reasons || [],
      postId: matchedPost.id || nr.postId || null,
      postSlug: matchedPost.slug || '',
      postTitle: matchedPost.title || nr.headline || st.eventTitle,
      chartEmbedUrl: nr.chartEmbedUrl || ch.urls?.embedUrl || ''
    };
  });

  // Build rich Trending Dashboard rows combining headline markets + key cross-venue options
  const dashboardRows = [...markets];
  for (let i = 0; i < markets.length; i++) {
    const ch = charts.find((c) => c.storyIndex === i + 1);
    const parent = markets[i];
    const extras = [];
    if (ch?.poly?.topOptions?.length) {
      extras.push(...ch.poly.topOptions.slice(0, 2).map((o) => ({
        eventTitle: `${ch.eventTitle}: ${o.label}`,
        platform: 'Polymarket',
        subLabel: 'Option Contract',
        category: parent.category,
        yesProb: o.currentProb,
        delta24hPts: o.delta24hPts,
        volume24h: parent.volume24h * 0.45,
        postSlug: parent.postSlug,
        url: ch.poly.url
      })));
    }
    if (ch?.kalshi?.topOptions?.length && parent.platform !== 'Kalshi') {
      const topK = ch.kalshi.topOptions[0];
      extras.push({
        eventTitle: `${ch.eventTitle}: ${topK.label}`,
        platform: 'Kalshi',
        subLabel: 'Cross-Venue Match',
        category: parent.category,
        yesProb: topK.currentProb,
        delta24hPts: topK.delta24hPts,
        volume24h: parent.volume24h * 0.55,
        postSlug: parent.postSlug,
        url: ch.kalshi.url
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
    dashboardRows
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const homeHtml = buildHomepage(seed);
  const articleHtml = buildArticlePage(seed);
  const marketsHtml = buildMarketsDashboard(seed);

  fs.writeFileSync(path.join(OUT_DIR, 'flow-home.html'), homeHtml + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'flow-article.html'), articleHtml + '\n', 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'flow-markets.html'), marketsHtml + '\n', 'utf8');
  console.log('Generated wordpress-flow/flow-home.html, flow-article.html, flow-markets.html');

  if (!WP_USERNAME || !WP_APP_PASSWORD) {
    console.log('WP_USERNAME / WP_APP_PASSWORD not provided — skipping WordPress REST publish step.');
    return;
  }

  const authHeader = 'Basic ' + Buffer.from(`${WP_USERNAME}:${WP_APP_PASSWORD}`).toString('base64');
  const results = [];
  for (const page of [
    { slug: 'flow-home', title: 'Public Sentiment — Google Flow Homepage', content: homeHtml },
    { slug: 'flow-markets', title: 'Trending Topics & Live Markets — Google Flow', content: marketsHtml },
    { slug: 'flow-article', title: 'Market Dispatch — Google Flow Article View', content: articleHtml }
  ]) {
    const r = await upsertWordPressPage({ ...page, authHeader });
    results.push(r);
    console.log(`${r.updated ? 'Updated' : 'Created'} WordPress page -> ${r.link} (ID ${r.id})`);
  }
}

main().catch((err) => {
  console.error('Failed:', err);
  process.exit(1);
});
