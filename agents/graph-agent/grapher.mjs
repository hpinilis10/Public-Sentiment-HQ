/**
 * Graph Agent (graph-agent) — Live Polymarket & Kalshi Chart Engine
 *
 * Reads the daily Top 5 markets saved by Market Scanner (`reports/market-scanner/latest.json`),
 * pulls live historical odds from Polymarket and Kalshi (no API keys required), and generates
 * publication-ready visuals for every daily article:
 *   - Crisp vector SVG charts (`reports/graph-agent/charts/story-1.svg` .. `story-5.svg`)
 *   - High-resolution Retina PNG images (`reports/graph-agent/charts/story-1.png` .. `story-5.png`)
 *     ready for WordPress Media Library, newsletters, and social posts
 *   - Interactive embeddable HTML widgets (`reports/graph-agent/charts/story-1-embed.html` .. `story-5-embed.html`)
 *     with hover tooltips and 24H / 7D / 30D timeframe toggles
 *   - Daily preview gallery (`reports/graph-agent/index.html`)
 *   - Shared newsroom outputs (`reports/graph-agent/latest.json` and `reports/graph-agent/latest.md`)
 *
 * Whenever Market Scanner finds a cross-platform match (same market on both Polymarket and Kalshi),
 * Graph Agent pulls BOTH live series and plots them together on one side-by-side comparison chart.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MARKET_SCANNER_LATEST = path.join(REPO_ROOT, 'reports', 'market-scanner', 'latest.json');
const REPORTS_DIR = path.join(REPO_ROOT, 'reports', 'graph-agent');
const CHARTS_DIR = path.join(REPORTS_DIR, 'charts');
const PAGES_BASE_URL = 'https://hpinilis10.github.io/Public-Sentiment-HQ';

const POLYMARKET_GAMMA_BASE = 'https://gamma-api.polymarket.com';
const POLYMARKET_DATA_BASE = 'https://data-api.polymarket.com';
const KALSHI_BASES = [
  'https://api.elections.kalshi.com/trade-api/v2',
  'https://external-api.kalshi.com/trade-api/v2'
];

const PLATFORM_STYLES = {
  Polymarket: {
    color: '#2563EB',
    fillTop: '#2563EB',
    pillBg: '#EFF6FF',
    pillBorder: '#BFDBFE',
    pillText: '#1D4ED8'
  },
  Kalshi: {
    color: '#059669',
    fillTop: '#059669',
    pillBg: '#ECFDF5',
    pillBorder: '#A7F3D0',
    pillText: '#047857'
  }
};

function safeNum(val, fallback = NaN) {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function parseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeHtml(str) {
  return escapeXml(str);
}

function truncateText(text, maxChars) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars - 1).trimEnd()}…`;
}

function formatMoney(n) {
  const v = safeNum(n, 0);
  if (v >= 1_000_000_000) return `$${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${Math.round(v).toLocaleString('en-US')}`;
}

function formatContracts(n) {
  const v = safeNum(n, 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M contracts`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K contracts`;
  return `${Math.round(v).toLocaleString('en-US')} contracts`;
}

function formatVolume(vol, unit) {
  if (!Number.isFinite(vol) || vol <= 0) return 'N/A';
  return unit === 'usd' ? formatMoney(vol) : formatContracts(vol);
}

function formatPct(prob) {
  if (!Number.isFinite(prob)) return 'N/A';
  return `${(prob * 100).toFixed(1)}%`;
}

function formatDelta(pts) {
  if (!Number.isFinite(pts)) return null;
  if (Math.abs(pts) < 0.05) return '0.0 pts';
  const sign = pts > 0 ? '+' : '';
  return `${sign}${pts.toFixed(1)} pts`;
}

function formatETDateTime(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(date);
}

function formatAxisTick(tsSec, spanSec) {
  const d = new Date(tsSec * 1000);
  if (spanSec <= 36 * 3600) {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: '2-digit'
    }).format(d);
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric'
  }).format(d);
}

async function fetchJson(url, timeoutMs = 20000, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Public-Sentiment-HQ-GraphAgent/1.0'
        }
      });
      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = safeNum(res.headers.get('retry-after'), 0);
        await sleep(retryAfter > 0 ? retryAfter * 1000 : 1200 * (attempt + 1));
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Downsample a time series while preserving first point, last point, and local min/max peaks
 * so sharp market swings stay visually accurate without bloating SVG/HTML files.
 */
function downsampleSeries(points, maxPoints = 160) {
  if (!Array.isArray(points) || points.length <= maxPoints) return points || [];
  const bucketCount = Math.max(10, Math.floor((maxPoints - 2) / 2));
  const step = (points.length - 2) / bucketCount;
  const out = [points[0]];

  for (let i = 0; i < bucketCount; i += 1) {
    const start = 1 + Math.floor(i * step);
    const end = Math.min(points.length - 1, 1 + Math.floor((i + 1) * step));
    if (start >= end) continue;
    let minPt = points[start];
    let maxPt = points[start];
    for (let j = start + 1; j < end; j += 1) {
      if (points[j].p < minPt.p) minPt = points[j];
      if (points[j].p > maxPt.p) maxPt = points[j];
    }
    if (minPt === maxPt) {
      out.push(minPt);
    } else if (minPt.t <= maxPt.t) {
      out.push(minPt, maxPt);
    } else {
      out.push(maxPt, minPt);
    }
  }

  out.push(points[points.length - 1]);
  return out;
}

function cleanPoints(rawPoints) {
  const valid = [];
  for (const pt of rawPoints || []) {
    const t = safeNum(pt.t);
    const p = safeNum(pt.p);
    if (!Number.isFinite(t) || !Number.isFinite(p)) continue;
    if (p < 0 || p > 1) continue;
    valid.push({ t: Math.round(t), p: Number(p.toFixed(4)) });
  }
  valid.sort((a, b) => a.t - b.t);
  const deduped = [];
  for (const pt of valid) {
    if (deduped.length && deduped[deduped.length - 1].t === pt.t) {
      deduped[deduped.length - 1] = pt;
    } else {
      deduped.push(pt);
    }
  }
  return deduped;
}

// ---------------------------------------------------------------------------
// Live Data Fetchers — Polymarket & Kalshi
// ---------------------------------------------------------------------------

async function fetchPolymarketHistory(marketId, fallbackProb) {
  const market = await fetchJson(`${POLYMARKET_GAMMA_BASE}/markets/${encodeURIComponent(marketId)}`);
  const tokens = parseJsonArray(market?.clobTokenIds);
  const yesTokenId = tokens[0];
  if (!yesTokenId) {
    throw new Error(`No clobTokenId found for Polymarket market ${marketId}`);
  }

  const timeframes = {};
  const intervals = [
    { key: '24h', param: '1d' },
    { key: '7d', param: '1w' },
    { key: '30d', param: '1m' }
  ];

  for (const { key, param } of intervals) {
    try {
      const data = await fetchJson(
        `${POLYMARKET_DATA_BASE}/v2/prices-history?tokenId=${encodeURIComponent(yesTokenId)}&interval=${param}`
      );
      const pts = cleanPoints((data?.data || []).map(d => ({ t: d.timestamp, p: d.price })));
      timeframes[key] = downsampleSeries(pts, 180);
    } catch {
      timeframes[key] = [];
    }
    await sleep(120);
  }

  const latestPt = timeframes['24h']?.at(-1) || timeframes['7d']?.at(-1) || timeframes['30d']?.at(-1);
  const currentProb = Number.isFinite(latestPt?.p) ? latestPt.p : fallbackProb;

  return {
    platform: 'Polymarket',
    marketId: String(marketId),
    tokenId: String(yesTokenId),
    currentProb,
    timeframes
  };
}

async function fetchKalshiWorkingBase(eventId, marketId) {
  let lastErr = null;
  for (const base of KALSHI_BASES) {
    try {
      const ev = await fetchJson(`${base}/events/${encodeURIComponent(eventId)}`, 15000, 2);
      const seriesTicker = ev?.event?.series_ticker;
      if (seriesTicker) return { base, seriesTicker };
    } catch (err) {
      lastErr = err;
    }
    try {
      const mk = await fetchJson(`${base}/markets/${encodeURIComponent(marketId)}`, 15000, 2);
      const evTicker = mk?.market?.event_ticker || eventId;
      if (evTicker) {
        const ev = await fetchJson(`${base}/events/${encodeURIComponent(evTicker)}`, 15000, 2);
        if (ev?.event?.series_ticker) return { base, seriesTicker: ev.event.series_ticker };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Could not resolve Kalshi series ticker for ${marketId}`);
}

function extractKalshiCandleProb(candle) {
  const closePrice = safeNum(candle?.price?.close_dollars);
  if (Number.isFinite(closePrice) && closePrice > 0 && closePrice <= 1) return closePrice;

  const meanPrice = safeNum(candle?.price?.mean_dollars);
  if (Number.isFinite(meanPrice) && meanPrice > 0 && meanPrice <= 1) return meanPrice;

  const bidClose = safeNum(candle?.yes_bid?.close_dollars);
  const askClose = safeNum(candle?.yes_ask?.close_dollars);
  if (Number.isFinite(bidClose) && Number.isFinite(askClose) && (bidClose > 0 || askClose > 0)) {
    const mid = (bidClose + askClose) / 2;
    if (mid > 0 && mid <= 1) return mid;
  }

  const prevPrice = safeNum(candle?.price?.previous_dollars);
  if (Number.isFinite(prevPrice) && prevPrice > 0 && prevPrice <= 1) return prevPrice;

  return NaN;
}

async function fetchKalshiHistory(eventId, marketId, fallbackProb) {
  const { base, seriesTicker } = await fetchKalshiWorkingBase(eventId, marketId);
  const nowSec = Math.floor(Date.now() / 1000);

  const timeframes = {};
  const specs = [
    { key: '24h', lookbackSec: 24 * 3600, period: 60 },
    { key: '7d', lookbackSec: 7 * 86400, period: 60 },
    { key: '30d', lookbackSec: 30 * 86400, period: 1440 }
  ];

  for (const { key, lookbackSec, period } of specs) {
    try {
      const startTs = nowSec - lookbackSec;
      const url = `${base}/series/${encodeURIComponent(seriesTicker)}/markets/${encodeURIComponent(marketId)}/candlesticks?start_ts=${startTs}&end_ts=${nowSec}&period_interval=${period}`;
      const data = await fetchJson(url, 15000, 2);
      const pts = cleanPoints(
        (data?.candlesticks || []).map(c => ({
          t: c.end_period_ts,
          p: extractKalshiCandleProb(c)
        }))
      );
      timeframes[key] = downsampleSeries(pts, 180);
    } catch {
      timeframes[key] = [];
    }
    await sleep(150);
  }

  const latestPt = timeframes['24h']?.at(-1) || timeframes['7d']?.at(-1) || timeframes['30d']?.at(-1);
  const currentProb = Number.isFinite(latestPt?.p) ? latestPt.p : fallbackProb;

  return {
    platform: 'Kalshi',
    eventId: String(eventId),
    marketId: String(marketId),
    seriesTicker: String(seriesTicker),
    currentProb,
    timeframes
  };
}

async function fetchSeriesForMarket(market) {
  if (market.platform === 'Polymarket') {
    return await fetchPolymarketHistory(market.marketId, market.yesProb);
  }
  if (market.platform === 'Kalshi') {
    return await fetchKalshiHistory(market.eventId, market.marketId, market.yesProb);
  }
  throw new Error(`Unsupported platform: ${market.platform}`);
}

// ---------------------------------------------------------------------------
// Chart Scaling & Editorial SVG Builder
// ---------------------------------------------------------------------------

function chooseDefaultTimeframe(seriesList) {
  const primary = seriesList[0];
  if (!primary) return '7d';
  const pts7d = primary.timeframes['7d'] || [];
  const pts24h = primary.timeframes['24h'] || [];
  const pts30d = primary.timeframes['30d'] || [];

  // If 7d exists and covers at least 2 days with variation, prefer 7d for strong story context.
  if (pts7d.length >= 6) {
    const span = pts7d[pts7d.length - 1].t - pts7d[0].t;
    const minP = Math.min(...pts7d.map(p => p.p));
    const maxP = Math.max(...pts7d.map(p => p.p));
    if (span >= 36 * 3600 && (maxP - minP) >= 0.015) return '7d';
  }
  // If 30d has better context for slower-moving political/policy markets, use 30d.
  if (pts30d.length >= 6) {
    const minP = Math.min(...pts30d.map(p => p.p));
    const maxP = Math.max(...pts30d.map(p => p.p));
    if ((maxP - minP) >= 0.01) return '30d';
  }
  if (pts24h.length >= 2) return '24h';
  if (pts7d.length >= 2) return '7d';
  return '30d';
}

function timeframeLabel(key) {
  if (key === '24h') return '24-Hour Odds Trend';
  if (key === '7d') return '7-Day Odds Trend';
  return '30-Day Odds Trend';
}

function computeYDomain(allPoints) {
  if (!allPoints.length) return { minY: 0, maxY: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
  const minVal = Math.min(...allPoints.map(p => p.p));
  const maxVal = Math.max(...allPoints.map(p => p.p));
  const spread = maxVal - minVal;

  const pad = Math.max(0.04, spread * 0.16);
  const rawMin = Math.max(0, minVal - pad);
  const rawMax = Math.min(1, maxVal + pad);
  const rawSpan = Math.max(0.16, rawMax - rawMin);

  // Pick a clean step size so all 5 gridlines land on crisp whole percentages
  const stepOptions = [0.05, 0.10, 0.15, 0.20, 0.25];
  const step = stepOptions.find(s => s * 4 >= rawSpan) || 0.25;
  const span = step * 4;

  let minY = Math.floor(rawMin / step) * step;
  if (minY <= step * 0.6) minY = 0;
  let maxY = minY + span;

  if (maxY < rawMax) {
    minY = Math.min(1 - span, Math.ceil((rawMax - span) / step) * step);
    maxY = minY + span;
  }
  if (maxY > 1) {
    maxY = 1;
    minY = Math.max(0, Number((1 - span).toFixed(4)));
  }

  minY = Number(minY.toFixed(4));
  maxY = Number(maxY.toFixed(4));

  const ticks = [];
  for (let i = 0; i <= 4; i += 1) {
    ticks.push(Number((minY + step * i).toFixed(4)));
  }
  return { minY, maxY, ticks };
}

function computeSeriesDelta(pts) {
  if (!pts || pts.length < 2) return null;
  return (pts[pts.length - 1].p - pts[0].p) * 100;
}

function buildEditorialSvg({ story, storyIndex, seriesList, timeframeKey, generatedAtET }) {
  const W = 800;
  const H = 460;
  const plot = { left: 66, right: 736, top: 138, bottom: 386 };
  const plotW = plot.right - plot.left;
  const plotH = plot.bottom - plot.top;

  const activeSeries = seriesList
    .map(s => ({
      ...s,
      pts: s.timeframes[timeframeKey]?.length >= 2
        ? s.timeframes[timeframeKey]
        : (s.timeframes['7d']?.length >= 2 ? s.timeframes['7d'] : (s.timeframes['30d'] || s.timeframes['24h'] || []))
    }))
    .filter(s => s.pts.length >= 1);

  const allPts = activeSeries.flatMap(s => s.pts);
  const { minY, maxY, ticks } = computeYDomain(allPts);

  const minT = allPts.length ? Math.min(...allPts.map(p => p.t)) : Math.floor(Date.now() / 1000) - 86400;
  const maxT = allPts.length ? Math.max(...allPts.map(p => p.t)) : Math.floor(Date.now() / 1000);
  const spanT = Math.max(60, maxT - minT);

  const xOf = t => plot.left + ((t - minT) / spanT) * plotW;
  const yOf = p => plot.bottom - ((p - minY) / Math.max(0.001, maxY - minY)) * plotH;

  const primary = activeSeries[0];
  const secondary = activeSeries[1] || null;
  const primaryStyle = PLATFORM_STYLES[primary?.platform] || PLATFORM_STYLES.Polymarket;
  const secondaryStyle = secondary ? (PLATFORM_STYLES[secondary.platform] || PLATFORM_STYLES.Kalshi) : null;

  const categoryLabel = String(story.category?.label || 'Markets').toUpperCase();
  const titleText = truncateText(story.eventTitle || story.question, 54);
  const outcomeSubtitle = story.outcomeLabel && story.outcomeLabel.toLowerCase() !== 'yes'
    ? `Outcome: ${story.outcomeLabel} (Yes odds)`
    : truncateText(story.question || 'Yes contract probability', 70);

  const liveProb = Number.isFinite(primary?.currentProb) ? primary.currentProb : story.yesProb;
  const freshDelta24h = computeSeriesDelta(primary?.timeframes?.['24h']);
  const delta24h = Number.isFinite(freshDelta24h) ? freshDelta24h : story.delta24hPts;
  const deltaLabel = formatDelta(delta24h);
  const deltaPositive = Number.isFinite(delta24h) && delta24h > 0.05;
  const deltaNegative = Number.isFinite(delta24h) && delta24h < -0.05;
  const deltaColor = deltaPositive ? '#059669' : (deltaNegative ? '#DC2626' : '#64748B');
  const deltaArrow = deltaPositive ? '▲ ' : (deltaNegative ? '▼ ' : '• ');

  const volLabel = formatVolume(story.volume24h, story.volume24hUnit);
  const tfText = timeframeLabel(timeframeKey);

  // Horizontal gridlines & Y labels
  const yGridSvg = ticks.map(tick => {
    const y = yOf(tick).toFixed(1);
    const label = `${Math.round(tick * 100)}%`;
    return `
      <line x1="${plot.left}" y1="${y}" x2="${plot.right}" y2="${y}" stroke="#E2E8F0" stroke-width="1" stroke-dasharray="3,4" />
      <text x="${plot.left - 12}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="11.5" font-weight="500" fill="#64748B">${label}</text>
    `;
  }).join('');

  // X-axis labels (5 evenly spaced timestamps)
  const xTickCount = 4;
  const xTicksSvg = [];
  for (let i = 0; i <= xTickCount; i += 1) {
    const ts = Math.round(minT + (spanT * i) / xTickCount);
    const x = xOf(ts).toFixed(1);
    const anchor = i === 0 ? 'start' : (i === xTickCount ? 'end' : 'middle');
    xTicksSvg.push(`
      <line x1="${x}" y1="${plot.bottom}" x2="${x}" y2="${plot.bottom + 5}" stroke="#CBD5E1" stroke-width="1" />
      <text x="${x}" y="${plot.bottom + 20}" text-anchor="${anchor}" font-size="11.5" font-weight="500" fill="#64748B">${escapeXml(formatAxisTick(ts, spanT))}</text>
    `);
  }

  // Compute non-overlapping right-edge pill Y positions (higher odds pill always sits above lower odds pill)
  const pillYs = activeSeries.map(s => {
    const lastPt = s.pts[s.pts.length - 1];
    return Math.max(plot.top + 11, Math.min(plot.bottom - 11, yOf(lastPt.p)));
  });
  if (pillYs.length === 2) {
    const topIdx = pillYs[0] <= pillYs[1] ? 0 : 1;
    const botIdx = 1 - topIdx;
    const minGap = 26;
    if (pillYs[botIdx] - pillYs[topIdx] < minGap) {
      const mid = (pillYs[topIdx] + pillYs[botIdx]) / 2;
      let topY = Math.max(plot.top + 11, mid - minGap / 2);
      let botY = topY + minGap;
      if (botY > plot.bottom - 11) {
        botY = plot.bottom - 11;
        topY = botY - minGap;
      }
      pillYs[topIdx] = topY;
      pillYs[botIdx] = botY;
    }
  }

  // Build paths for each series
  const seriesPathsSvg = activeSeries.map((s, idx) => {
    const st = PLATFORM_STYLES[s.platform] || PLATFORM_STYLES.Polymarket;
    const pts = s.pts;
    if (!pts.length) return '';

    const coords = pts.map(pt => `${xOf(pt.t).toFixed(1)},${yOf(pt.p).toFixed(1)}`);
    const linePath = coords.length === 1
      ? `M ${plot.left},${yOf(pts[0].p).toFixed(1)} L ${plot.right},${yOf(pts[0].p).toFixed(1)}`
      : `M ${coords.join(' L ')}`;

    const areaPath = (idx === 0 && activeSeries.length === 1 && coords.length > 1)
      ? `${linePath} L ${xOf(pts[pts.length - 1].t).toFixed(1)},${plot.bottom} L ${xOf(pts[0].t).toFixed(1)},${plot.bottom} Z`
      : '';

    const lastPt = pts[pts.length - 1];
    const lx = xOf(lastPt.t);
    const ly = yOf(lastPt.p);
    const pillY = pillYs[idx];

    return `
      ${areaPath ? `<path d="${areaPath}" fill="url(#areaGrad-${storyIndex})" />` : ''}
      <path d="${linePath}" fill="none" stroke="${st.color}" stroke-width="${idx === 0 ? 2.8 : 2.4}" stroke-linejoin="round" stroke-linecap="round" ${idx === 1 ? 'stroke-dasharray="6,4"' : ''} />
      <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5" fill="${st.color}" stroke="#FFFFFF" stroke-width="2" />
      <rect x="${(plot.right + 8).toFixed(1)}" y="${(pillY - 11).toFixed(1)}" width="50" height="22" rx="6" fill="${st.color}" />
      <text x="${(plot.right + 33).toFixed(1)}" y="${(pillY + 4).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#FFFFFF">${(lastPt.p * 100).toFixed(0)}%</text>
    `;
  }).join('');

  // Platform badges in eyebrow row
  const badgeXStart = 32;
  const catBadgeW = Math.max(66, categoryLabel.length * 7.6 + 20);
  const plat1X = badgeXStart + catBadgeW + 8;
  const plat1Text = primary ? primary.platform : story.platform;
  const plat1W = plat1Text.length * 7.4 + 28;
  const plat2X = plat1X + plat1W + 8;
  const plat2Text = secondary ? secondary.platform : '';
  const plat2W = secondary ? plat2Text.length * 7.4 + 28 : 0;

  // Legend row if dual-platform comparison
  const legendSvg = secondary
    ? `
      <g transform="translate(${plot.left}, 122)">
        <line x1="0" y1="0" x2="18" y2="0" stroke="${primaryStyle.color}" stroke-width="3" stroke-linecap="round" />
        <text x="24" y="4" font-size="11.5" font-weight="600" fill="#1E293B">${escapeXml(primary.platform)}: ${formatPct(primary.currentProb)}</text>
        <line x1="168" y1="0" x2="186" y2="0" stroke="${secondaryStyle.color}" stroke-width="2.5" stroke-dasharray="5,3" stroke-linecap="round" />
        <text x="192" y="4" font-size="11.5" font-weight="600" fill="#1E293B">${escapeXml(secondary.platform)}: ${formatPct(secondary.currentProb)}</text>
        <text x="348" y="4" font-size="11.5" font-weight="600" fill="#64748B">Spread: ${Math.abs((primary.currentProb - secondary.currentProb) * 100).toFixed(1)} pts</text>
      </g>
    `
    : `
      <text x="${plot.left}" y="124" font-size="11.5" font-weight="600" fill="#64748B">${escapeXml(tfText)}  ·  24h Activity: ${escapeXml(volLabel)}</text>
    `;

  const sourceNames = activeSeries.map(s => s.platform).join(' & ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'DejaVu Sans', Arial, sans-serif">
  <defs>
    <linearGradient id="areaGrad-${storyIndex}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${primaryStyle.fillTop}" stop-opacity="0.20" />
      <stop offset="100%" stop-color="${primaryStyle.fillTop}" stop-opacity="0.01" />
    </linearGradient>
    <clipPath id="cardClip-${storyIndex}">
      <rect x="0" y="0" width="${W}" height="${H}" rx="14" />
    </clipPath>
  </defs>

  <!-- Card Background & Clipped Top Accent Stripe -->
  <g clip-path="url(#cardClip-${storyIndex})">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF" />
    <rect x="0" y="0" width="${W}" height="5" fill="${primaryStyle.color}" />
  </g>
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="13.5" fill="none" stroke="#E2E8F0" stroke-width="1.5" />

  <!-- Eyebrow Pills -->
  <rect x="${badgeXStart}" y="22" width="${catBadgeW}" height="22" rx="11" fill="#F1F5F9" />
  <text x="${badgeXStart + catBadgeW / 2}" y="37" text-anchor="middle" font-size="10.5" font-weight="700" letter-spacing="0.6" fill="#334155">${escapeXml(categoryLabel)}</text>

  <rect x="${plat1X}" y="22" width="${plat1W}" height="22" rx="11" fill="${primaryStyle.pillBg}" stroke="${primaryStyle.pillBorder}" stroke-width="1" />
  <circle cx="${plat1X + 12}" cy="33" r="3.5" fill="${primaryStyle.color}" />
  <text x="${plat1X + 21}" y="37" font-size="11" font-weight="700" fill="${primaryStyle.pillText}">${escapeXml(plat1Text)}</text>

  ${secondary ? `
  <rect x="${plat2X}" y="22" width="${plat2W}" height="22" rx="11" fill="${secondaryStyle.pillBg}" stroke="${secondaryStyle.pillBorder}" stroke-width="1" />
  <circle cx="${plat2X + 12}" cy="33" r="3.5" fill="${secondaryStyle.color}" />
  <text x="${plat2X + 21}" y="37" font-size="11" font-weight="700" fill="${secondaryStyle.pillText}">${escapeXml(plat2Text)}</text>
  ` : ''}

  <text x="${W - 32}" y="37" text-anchor="end" font-size="11" font-weight="700" letter-spacing="0.8" fill="#94A3B8">PUBLIC SENTIMENT HQ</text>

  <!-- Title & Outcome Subtitle -->
  <text x="32" y="75" font-size="21" font-weight="800" fill="#0F172A">${escapeXml(titleText)}</text>
  <text x="32" y="97" font-size="13" font-weight="500" fill="#475569">${escapeXml(outcomeSubtitle)}</text>

  <!-- Live Odds KPI (Top Right) -->
  <text x="${W - 32}" y="77" text-anchor="end" font-size="30" font-weight="800" fill="${primaryStyle.color}">${escapeXml(formatPct(liveProb))}</text>
  ${deltaLabel ? `<text x="${W - 32}" y="97" text-anchor="end" font-size="12.5" font-weight="700" fill="${deltaColor}">${escapeXml(deltaArrow + deltaLabel)} (24h)</text>` : ''}

  <!-- Sub-header / Legend -->
  ${legendSvg}

  <!-- Plot Grid & Axes -->
  ${yGridSvg}
  <line x1="${plot.left}" y1="${plot.bottom}" x2="${plot.right}" y2="${plot.bottom}" stroke="#CBD5E1" stroke-width="1.2" />
  ${xTicksSvg.join('')}

  <!-- Data Series -->
  ${seriesPathsSvg}

  <!-- Footer -->
  <line x1="32" y1="422" x2="${W - 32}" y2="422" stroke="#F1F5F9" stroke-width="1" />
  <text x="32" y="443" font-size="11" font-weight="500" fill="#64748B">Source: ${escapeXml(sourceNames)} live prediction market data  ·  Updated ${escapeXml(generatedAtET)}</text>
  <text x="${W - 32}" y="443" text-anchor="end" font-size="11" font-weight="600" fill="#94A3B8">Story #${storyIndex + 1} of 5</text>
</svg>
`;
}

// ---------------------------------------------------------------------------
// Interactive WordPress Embed Builder (Self-Contained HTML Widget)
// ---------------------------------------------------------------------------

function buildInteractiveEmbedHtml({ story, storyIndex, seriesList, defaultTimeframe, generatedAtET }) {
  const freshDelta24h = computeSeriesDelta(seriesList[0]?.timeframes?.['24h']);
  const liveDelta24h = Number.isFinite(freshDelta24h) ? freshDelta24h : story.delta24hPts;
  const payload = {
    storyIndex: storyIndex + 1,
    title: story.eventTitle || story.question,
    subtitle: story.outcomeLabel && story.outcomeLabel.toLowerCase() !== 'yes'
      ? `Outcome: ${story.outcomeLabel} (Yes odds)`
      : (story.question || 'Yes contract probability'),
    category: story.category?.label || 'Markets',
    delta24hPts: Number.isFinite(liveDelta24h) ? Number(liveDelta24h.toFixed(1)) : null,
    volumeLabel: formatVolume(story.volume24h, story.volume24hUnit),
    defaultTimeframe,
    updatedET: generatedAtET,
    links: [
      { platform: story.platform, url: story.url },
      ...(story.crossPlatformMatch?.found ? [{ platform: story.crossPlatformMatch.platform, url: story.crossPlatformMatch.url }] : [])
    ],
    series: seriesList.map(s => ({
      platform: s.platform,
      color: (PLATFORM_STYLES[s.platform] || PLATFORM_STYLES.Polymarket).color,
      currentProb: s.currentProb,
      timeframes: s.timeframes
    }))
  };

  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(payload.title)} — Live Market Chart | Public Sentiment HQ</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    background: transparent;
    color: #0F172A;
    padding: 4px;
  }
  .pshq-card {
    background: #FFFFFF;
    border: 1.5px solid #E2E8F0;
    border-top: 4px solid ${payload.series[0]?.color || '#2563EB'};
    border-radius: 14px;
    padding: 18px 20px 14px;
    max-width: 820px;
    margin: 0 auto;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  }
  .pshq-eyebrow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }
  .pshq-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pshq-pill {
    font-size: 11px;
    font-weight: 700;
    padding: 3px 10px;
    border-radius: 999px;
    letter-spacing: 0.4px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .pshq-pill-cat { background: #F1F5F9; color: #334155; text-transform: uppercase; }
  .pshq-pill-poly { background: #EFF6FF; color: #1D4ED8; border: 1px solid #BFDBFE; }
  .pshq-pill-kalshi { background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; }
  .pshq-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .pshq-brand { font-size: 11px; font-weight: 700; letter-spacing: 0.8px; color: #94A3B8; }
  .pshq-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .pshq-title { font-size: 20px; font-weight: 800; line-height: 1.25; color: #0F172A; }
  .pshq-sub { font-size: 13px; color: #475569; margin-top: 3px; }
  .pshq-kpi { text-align: right; min-width: 110px; }
  .pshq-prob { font-size: 28px; font-weight: 800; line-height: 1.1; color: ${payload.series[0]?.color || '#2563EB'}; }
  .pshq-delta { font-size: 12.5px; font-weight: 700; margin-top: 3px; }
  .pshq-delta.up { color: #059669; }
  .pshq-delta.down { color: #DC2626; }
  .pshq-delta.flat { color: #64748B; }
  .pshq-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }
  .pshq-meta { font-size: 12px; font-weight: 600; color: #64748B; display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
  .pshq-tabs { display: inline-flex; background: #F1F5F9; padding: 3px; border-radius: 8px; gap: 2px; }
  .pshq-tab {
    border: none;
    background: transparent;
    color: #475569;
    font-size: 11.5px;
    font-weight: 700;
    padding: 4px 11px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .pshq-tab.active { background: #FFFFFF; color: #0F172A; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1); }
  .pshq-chart-wrap { position: relative; width: 100%; }
  .pshq-chart-wrap svg { width: 100%; height: auto; display: block; overflow: visible; }
  .pshq-tooltip {
    position: absolute;
    pointer-events: none;
    background: rgba(15, 23, 42, 0.94);
    color: #FFFFFF;
    padding: 8px 11px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.4;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.25);
    display: none;
    white-space: nowrap;
    z-index: 10;
  }
  .pshq-tooltip-time { font-size: 11px; color: #CBD5E1; margin-bottom: 2px; }
  .pshq-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    border-top: 1px solid #F1F5F9;
    margin-top: 10px;
    padding-top: 10px;
    font-size: 11.5px;
    color: #64748B;
  }
  .pshq-links { display: flex; gap: 12px; flex-wrap: wrap; }
  .pshq-links a { color: #2563EB; text-decoration: none; font-weight: 600; }
  .pshq-links a:hover { text-decoration: underline; }
</style>
</head>
<body>
<div class="pshq-card" id="pshq-widget">
  <div class="pshq-eyebrow">
    <div class="pshq-pills" id="pshq-pills"></div>
    <div class="pshq-brand">PUBLIC SENTIMENT HQ</div>
  </div>
  <div class="pshq-header">
    <div>
      <div class="pshq-title" id="pshq-title"></div>
      <div class="pshq-sub" id="pshq-sub"></div>
    </div>
    <div class="pshq-kpi">
      <div class="pshq-prob" id="pshq-prob"></div>
      <div class="pshq-delta" id="pshq-delta"></div>
    </div>
  </div>
  <div class="pshq-toolbar">
    <div class="pshq-meta" id="pshq-meta"></div>
    <div class="pshq-tabs" id="pshq-tabs">
      <button class="pshq-tab" data-tf="24h">24H</button>
      <button class="pshq-tab" data-tf="7d">7D</button>
      <button class="pshq-tab" data-tf="30d">30D</button>
    </div>
  </div>
  <div class="pshq-chart-wrap" id="pshq-chart-wrap">
    <svg id="pshq-svg" viewBox="0 0 760 270"></svg>
    <div class="pshq-tooltip" id="pshq-tooltip"></div>
  </div>
  <div class="pshq-footer">
    <div id="pshq-source"></div>
    <div class="pshq-links" id="pshq-links"></div>
  </div>
</div>
<script>
(function() {
  const DATA = ${safeJson};
  const svg = document.getElementById('pshq-svg');
  const tooltip = document.getElementById('pshq-tooltip');
  const wrap = document.getElementById('pshq-chart-wrap');

  document.getElementById('pshq-title').textContent = DATA.title;
  document.getElementById('pshq-sub').textContent = DATA.subtitle;

  const pillsEl = document.getElementById('pshq-pills');
  const catSpan = document.createElement('span');
  catSpan.className = 'pshq-pill pshq-pill-cat';
  catSpan.textContent = DATA.category;
  pillsEl.appendChild(catSpan);

  DATA.series.forEach(s => {
    const sp = document.createElement('span');
    sp.className = 'pshq-pill ' + (s.platform === 'Polymarket' ? 'pshq-pill-poly' : 'pshq-pill-kalshi');
    sp.innerHTML = '<span class="pshq-dot" style="background:' + s.color + '"></span>' + s.platform;
    pillsEl.appendChild(sp);
  });

  const primary = DATA.series[0];
  document.getElementById('pshq-prob').textContent = (primary.currentProb * 100).toFixed(1) + '%';
  const deltaEl = document.getElementById('pshq-delta');
  if (DATA.delta24hPts !== null && DATA.delta24hPts !== undefined) {
    const d = DATA.delta24hPts;
    deltaEl.className = 'pshq-delta ' + (d > 0.05 ? 'up' : (d < -0.05 ? 'down' : 'flat'));
    deltaEl.textContent = (d > 0.05 ? '▲ +' : (d < -0.05 ? '▼ ' : '• ')) + d.toFixed(1) + ' pts (24h)';
  }

  const metaEl = document.getElementById('pshq-meta');
  if (DATA.series.length > 1) {
    const spread = Math.abs((DATA.series[0].currentProb - DATA.series[1].currentProb) * 100).toFixed(1);
    metaEl.innerHTML = DATA.series.map(s =>
      '<span style="display:inline-flex;align-items:center;gap:5px"><span class="pshq-dot" style="background:' + s.color + '"></span>' +
      s.platform + ': <strong>' + (s.currentProb * 100).toFixed(1) + '%</strong></span>'
    ).join('') + '<span>Spread: <strong>' + spread + ' pts</strong></span>';
  } else {
    metaEl.textContent = '24h Activity: ' + DATA.volumeLabel;
  }

  document.getElementById('pshq-source').textContent =
    'Source: ' + DATA.series.map(s => s.platform).join(' & ') + ' live data · Updated ' + DATA.updatedET;

  const linksEl = document.getElementById('pshq-links');
  DATA.links.forEach(l => {
    const a = document.createElement('a');
    a.href = l.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'View on ' + l.platform + ' ↗';
    linksEl.appendChild(a);
  });

  function fmtTick(ts, span) {
    const d = new Date(ts * 1000);
    if (span <= 36 * 3600) {
      return d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    }
    return d.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
  }

  function fmtFull(ts) {
    return new Date(ts * 1000).toLocaleString('en-US', {
      timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
    });
  }

  function render(tf) {
    document.querySelectorAll('.pshq-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.tf === tf);
    });

    const active = DATA.series.map(s => ({
      ...s,
      pts: (s.timeframes[tf] && s.timeframes[tf].length >= 2)
        ? s.timeframes[tf]
        : (s.timeframes['7d']?.length ? s.timeframes['7d'] : (s.timeframes['30d'] || s.timeframes['24h'] || []))
    })).filter(s => s.pts.length >= 1);

    const allPts = active.flatMap(s => s.pts);
    const W = 760, H = 270;
    const pad = { left: 48, right: 56, top: 14, bottom: 32 };
    const pw = W - pad.left - pad.right;
    const ph = H - pad.top - pad.bottom;

    const minV = allPts.length ? Math.min(...allPts.map(p => p.p)) : 0;
    const maxV = allPts.length ? Math.max(...allPts.map(p => p.p)) : 1;
    const pPad = Math.max(0.04, (maxV - minV) * 0.16);
    const rawMin = Math.max(0, minV - pPad);
    const rawMax = Math.min(1, maxV + pPad);
    const rawSpan = Math.max(0.16, rawMax - rawMin);
    const step = [0.05, 0.10, 0.15, 0.20, 0.25].find(s => s * 4 >= rawSpan) || 0.25;
    const spanY = step * 4;
    let minY = Math.floor(rawMin / step) * step;
    if (minY <= step * 0.6) minY = 0;
    let maxY = minY + spanY;
    if (maxY < rawMax) {
      minY = Math.min(1 - spanY, Math.ceil((rawMax - spanY) / step) * step);
      maxY = minY + spanY;
    }
    if (maxY > 1) {
      maxY = 1;
      minY = Math.max(0, Number((1 - spanY).toFixed(4)));
    }

    const minT = allPts.length ? Math.min(...allPts.map(p => p.t)) : 0;
    const maxT = allPts.length ? Math.max(...allPts.map(p => p.t)) : 1;
    const spanT = Math.max(60, maxT - minT);

    const xOf = t => pad.left + ((t - minT) / spanT) * pw;
    const yOf = p => pad.top + ph - ((p - minY) / Math.max(0.001, maxY - minY)) * ph;

    let html = '<defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + active[0].color + '" stop-opacity="0.18"/>' +
      '<stop offset="100%" stop-color="' + active[0].color + '" stop-opacity="0.01"/>' +
      '</linearGradient></defs>';

    for (let i = 0; i <= 4; i++) {
      const val = minY + ((maxY - minY) * i) / 4;
      const y = yOf(val).toFixed(1);
      html += '<line x1="' + pad.left + '" y1="' + y + '" x2="' + (W - pad.right) + '" y2="' + y + '" stroke="#E2E8F0" stroke-dasharray="3,4"/>';
      html += '<text x="' + (pad.left - 8) + '" y="' + (Number(y) + 4) + '" text-anchor="end" font-size="11" fill="#64748B">' + Math.round(val * 100) + '%</text>';
    }

    html += '<line x1="' + pad.left + '" y1="' + (pad.top + ph) + '" x2="' + (W - pad.right) + '" y2="' + (pad.top + ph) + '" stroke="#CBD5E1"/>';
    for (let i = 0; i <= 4; i++) {
      const ts = Math.round(minT + (spanT * i) / 4);
      const x = xOf(ts).toFixed(1);
      const anc = i === 0 ? 'start' : (i === 4 ? 'end' : 'middle');
      html += '<text x="' + x + '" y="' + (H - 8) + '" text-anchor="' + anc + '" font-size="11" fill="#64748B">' + fmtTick(ts, spanT) + '</text>';
    }

    const pillYs = active.map(s => {
      const last = s.pts[s.pts.length - 1];
      return Math.max(pad.top + 10, Math.min(pad.top + ph - 10, yOf(last.p)));
    });
    if (pillYs.length === 2) {
      const topIdx = pillYs[0] <= pillYs[1] ? 0 : 1;
      const botIdx = 1 - topIdx;
      const minGap = 24;
      if (pillYs[botIdx] - pillYs[topIdx] < minGap) {
        const mid = (pillYs[topIdx] + pillYs[botIdx]) / 2;
        let topY = Math.max(pad.top + 10, mid - minGap / 2);
        let botY = topY + minGap;
        if (botY > pad.top + ph - 10) {
          botY = pad.top + ph - 10;
          topY = botY - minGap;
        }
        pillYs[topIdx] = topY;
        pillYs[botIdx] = botY;
      }
    }

    active.forEach((s, idx) => {
      const coords = s.pts.map(pt => xOf(pt.t).toFixed(1) + ',' + yOf(pt.p).toFixed(1));
      const d = 'M ' + coords.join(' L ');
      if (idx === 0 && active.length === 1 && coords.length > 1) {
        html += '<path d="' + d + ' L ' + xOf(s.pts[s.pts.length - 1].t).toFixed(1) + ',' + (pad.top + ph) + ' L ' + xOf(s.pts[0].t).toFixed(1) + ',' + (pad.top + ph) + ' Z" fill="url(#gArea)"/>';
      }
      html += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (idx === 0 ? 2.6 : 2.2) + '" stroke-linejoin="round" stroke-linecap="round"' + (idx === 1 ? ' stroke-dasharray="6,4"' : '') + '/>';
      const last = s.pts[s.pts.length - 1];
      const lx = xOf(last.t), ly = yOf(last.p);
      const py = pillYs[idx];
      html += '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="4.5" fill="' + s.color + '" stroke="#fff" stroke-width="2"/>';
      html += '<rect x="' + (W - pad.right + 6) + '" y="' + (py - 10).toFixed(1) + '" width="44" height="20" rx="5" fill="' + s.color + '"/>';
      html += '<text x="' + (W - pad.right + 28) + '" y="' + (py + 4).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">' + (last.p * 100).toFixed(0) + '%</text>';
    });

    html += '<line id="pshq-crosshair" x1="0" y1="' + pad.top + '" x2="0" y2="' + (pad.top + ph) + '" stroke="#94A3B8" stroke-dasharray="3,3" style="display:none"/>';
    html += '<g id="pshq-hover-dots"></g>';
    html += '<rect id="pshq-hit" x="' + pad.left + '" y="' + pad.top + '" width="' + pw + '" height="' + ph + '" fill="transparent" style="cursor:crosshair"/>';

    svg.innerHTML = html;

    const hit = document.getElementById('pshq-hit');
    const cross = document.getElementById('pshq-crosshair');
    const dotsG = document.getElementById('pshq-hover-dots');

    function nearestPoint(pts, targetT) {
      let lo = 0, hi = pts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (pts[mid].t < targetT) lo = mid + 1;
        else hi = mid;
      }
      if (lo > 0 && Math.abs(pts[lo - 1].t - targetT) < Math.abs(pts[lo].t - targetT)) return pts[lo - 1];
      return pts[lo];
    }

    hit.addEventListener('mousemove', e => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * W;
      const clampedX = Math.max(pad.left, Math.min(W - pad.right, svgX));
      const hoverT = minT + ((clampedX - pad.left) / pw) * spanT;

      const matches = active.map(s => ({ s, pt: nearestPoint(s.pts, hoverT) })).filter(m => m.pt);
      if (!matches.length) return;

      const snapX = xOf(matches[0].pt.t);
      cross.setAttribute('x1', snapX.toFixed(1));
      cross.setAttribute('x2', snapX.toFixed(1));
      cross.style.display = 'block';

      dotsG.innerHTML = matches.map(m =>
        '<circle cx="' + xOf(m.pt.t).toFixed(1) + '" cy="' + yOf(m.pt.p).toFixed(1) + '" r="5" fill="' + m.s.color + '" stroke="#fff" stroke-width="2"/>'
      ).join('');

      tooltip.innerHTML = '<div class="pshq-tooltip-time">' + fmtFull(matches[0].pt.t) + '</div>' +
        matches.map(m => '<div><span style="color:' + m.s.color + '">●</span> ' + m.s.platform + ': <strong>' + (m.pt.p * 100).toFixed(1) + '%</strong></div>').join('');
      tooltip.style.display = 'block';

      const wrapRect = wrap.getBoundingClientRect();
      const leftPx = (snapX / W) * wrapRect.width;
      const tipW = tooltip.offsetWidth || 150;
      const posX = leftPx + tipW + 16 > wrapRect.width ? Math.max(4, leftPx - tipW - 12) : leftPx + 12;
      tooltip.style.left = posX + 'px';
      tooltip.style.top = '14px';
    });

    hit.addEventListener('mouseleave', () => {
      cross.style.display = 'none';
      dotsG.innerHTML = '';
      tooltip.style.display = 'none';
    });
  }

  document.querySelectorAll('.pshq-tab').forEach(btn => {
    btn.addEventListener('click', () => render(btn.dataset.tf));
  });

  render(DATA.defaultTimeframe || '7d');
})();
</script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Daily Gallery Page (reports/graph-agent/index.html)
// ---------------------------------------------------------------------------

function buildGalleryHtml(report) {
  const cards = report.charts.map(c => {
    const iframeCode = `<iframe src="${c.urls.embedUrl}" style="width:100%;height:460px;border:0;border-radius:14px;" loading="lazy" title="${escapeHtml(c.eventTitle)} live chart"></iframe>`;
    return `
      <section class="story-card">
        <div class="story-head">
          <div>
            <span class="story-num">Story #${c.storyIndex}</span>
            <span class="story-cat">${escapeHtml(c.category)}</span>
            <span class="story-plat">${escapeHtml(c.platforms.join(' + '))}</span>
          </div>
          <div class="story-actions">
            ${c.files.png ? `<a class="btn" href="./charts/${escapeHtml(path.basename(c.files.png))}" download>Download PNG</a>` : ''}
            <a class="btn" href="./charts/${escapeHtml(path.basename(c.files.svg))}" download>Download SVG</a>
            <button class="btn btn-primary copy-btn" data-code="${escapeHtml(iframeCode)}">Copy WordPress Embed</button>
          </div>
        </div>
        <iframe class="chart-frame" src="./charts/${escapeHtml(path.basename(c.files.embedHtml))}" loading="lazy" title="${escapeHtml(c.eventTitle)}"></iframe>
      </section>
    `;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Public Sentiment HQ — Daily Live Market Charts (${escapeHtml(report.dateET)})</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    background: #F8FAFC;
    color: #0F172A;
    padding: 28px 18px 60px;
  }
  .container { max-width: 900px; margin: 0 auto; }
  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 24px;
    border-bottom: 2px solid #E2E8F0;
    padding-bottom: 16px;
  }
  h1 { margin: 0; font-size: 26px; font-weight: 800; }
  .sub { color: #475569; font-size: 14px; margin-top: 4px; }
  .back-link { color: #2563EB; text-decoration: none; font-weight: 600; font-size: 13.5px; }
  .back-link:hover { text-decoration: underline; }
  .story-card {
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 16px;
    padding: 16px;
    margin-bottom: 22px;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
  }
  .story-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 12px;
  }
  .story-num { font-weight: 800; font-size: 13px; color: #0F172A; margin-right: 8px; }
  .story-cat, .story-plat {
    font-size: 11.5px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 999px;
    background: #F1F5F9;
    color: #334155;
    margin-right: 6px;
  }
  .story-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .btn {
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    color: #1E293B;
    font-size: 12px;
    font-weight: 600;
    padding: 6px 11px;
    border-radius: 8px;
    cursor: pointer;
    text-decoration: none;
  }
  .btn:hover { background: #F1F5F9; }
  .btn-primary { background: #2563EB; color: #FFFFFF; border-color: #2563EB; }
  .btn-primary:hover { background: #1D4ED8; }
  .chart-frame { width: 100%; height: 470px; border: 0; border-radius: 12px; display: block; }
</style>
</head>
<body>
<div class="container">
  <header>
    <div>
      <h1>Daily Live Market Charts</h1>
      <div class="sub">Generated by Graph Agent for ${escapeHtml(report.dateET)} · Updated ${escapeHtml(report.generatedAtET)}</div>
    </div>
    <a class="back-link" href="../../">← Back to Org Chart Dashboard</a>
  </header>
  ${cards}
</div>
<script>
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.code);
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = orig; }, 1600);
      } catch {
        prompt('Copy WordPress embed code:', btn.dataset.code);
      }
    });
  });
</script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// PNG Export via rsvg-convert (if installed)
// ---------------------------------------------------------------------------

async function renderSvgToPng(svgPath, pngPath) {
  try {
    await execFileAsync('rsvg-convert', ['-w', '1600', '-h', '920', '-o', pngPath, svgPath]);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Markdown Report Builder (reports/graph-agent/latest.md)
// ---------------------------------------------------------------------------

function buildMarkdownReport(report) {
  const lines = [];
  lines.push(`# Graph Agent — Daily Article Charts (${report.dateET})`);
  lines.push('');
  lines.push(`- **Generated:** ${report.generatedAtET}`);
  lines.push(`- **Source Brief:** \`reports/market-scanner/latest.json\` (${report.charts.length} stories)`);
  lines.push(`- **Live Interactive Gallery:** [View & Copy All 5 Charts](${PAGES_BASE_URL}/reports/graph-agent/)`);
  lines.push('');
  lines.push('Every chart below is built directly from live Polymarket and Kalshi price-history feeds and is ready to drop straight into WordPress articles (as a PNG image or an interactive hover chart).');
  lines.push('');

  for (const c of report.charts) {
    const platLabel = c.platforms.join(' vs. ');
    const oddsLine = c.seriesSummary
      .map(s => `**${s.platform}:** ${formatPct(s.currentProb)}`)
      .join(' | ');
    const deltaStr = formatDelta(c.delta24hPts);

    lines.push(`---`);
    lines.push('');
    lines.push(`## ${c.storyIndex}. ${c.eventTitle}`);
    lines.push(`- **Category:** ${c.category} | **Platform(s):** ${platLabel}`);
    lines.push(`- **Live Odds:** ${oddsLine}${deltaStr ? ` (${deltaStr} over 24h)` : ''}`);
    lines.push(`- **Default Chart Window:** ${timeframeLabel(c.defaultTimeframe)} (${c.totalDataPoints} live data points fetched across 24H, 7D, and 30D)`);
    lines.push(`- **Article Image (PNG):** \`${c.files.png || 'Not generated'}\``);
    lines.push(`- **Vector Image (SVG):** \`${c.files.svg}\``);
    lines.push(`- **Interactive Chart Link:** [Open Interactive Chart](${c.urls.embedUrl})`);
    lines.push(`- **Suggested Alt Text:** "${c.altText}"`);
    lines.push(`- **WordPress Custom HTML Embed:**`);
    lines.push('```html');
    lines.push(`<iframe src="${c.urls.embedUrl}" style="width:100%;height:460px;border:0;border-radius:14px;" loading="lazy" title="${c.eventTitle.replace(/"/g, '&quot;')} live chart"></iframe>`);
    lines.push('```');
    lines.push('');
    lines.push(`![${c.altText}](./charts/${path.basename(c.files.svg)})`);
    lines.push('');
  }

  if (report.warnings.length) {
    lines.push('---');
    lines.push('## Warnings');
    for (const w of report.warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Main Runner
// ---------------------------------------------------------------------------

export async function runGraphAgent({ writeFiles = true } = {}) {
  const rawScanner = await fs.readFile(MARKET_SCANNER_LATEST, 'utf8');
  const scannerReport = JSON.parse(rawScanner);
  const topStories = Array.isArray(scannerReport.topStories) ? scannerReport.topStories.slice(0, 5) : [];

  if (!topStories.length) {
    throw new Error('No topStories found in reports/market-scanner/latest.json');
  }

  const now = new Date();
  const generatedAtISO = now.toISOString();
  const generatedAtET = formatETDateTime(now);
  const dateET = scannerReport.dateET || generatedAtISO.slice(0, 10);

  if (writeFiles) {
    await fs.mkdir(CHARTS_DIR, { recursive: true });
  }

  const charts = [];
  const warnings = [];

  for (let i = 0; i < topStories.length; i += 1) {
    const story = topStories[i];
    const storyNum = i + 1;
    const seriesList = [];

    // 1. Primary market series
    try {
      const primarySeries = await fetchSeriesForMarket(story);
      seriesList.push(primarySeries);
    } catch (err) {
      warnings.push(`Story #${storyNum} (${story.platform}): failed to pull live chart (${err.message})`);
      seriesList.push({
        platform: story.platform,
        marketId: story.marketId,
        currentProb: story.yesProb,
        timeframes: { '24h': [], '7d': [], '30d': [] }
      });
    }

    // 2. Cross-platform match series (when Market Scanner found the same market on the opposite platform)
    if (story.crossPlatformMatch?.found) {
      try {
        const matchSeries = await fetchSeriesForMarket(story.crossPlatformMatch);
        seriesList.push(matchSeries);
      } catch (err) {
        warnings.push(`Story #${storyNum} cross-platform match (${story.crossPlatformMatch.platform}): ${err.message}`);
      }
    }

    const defaultTimeframe = chooseDefaultTimeframe(seriesList);
    const svgContent = buildEditorialSvg({
      story,
      storyIndex: i,
      seriesList,
      timeframeKey: defaultTimeframe,
      generatedAtET
    });
    const embedHtml = buildInteractiveEmbedHtml({
      story,
      storyIndex: i,
      seriesList,
      defaultTimeframe,
      generatedAtET
    });

    const svgRel = `reports/graph-agent/charts/story-${storyNum}.svg`;
    const pngRel = `reports/graph-agent/charts/story-${storyNum}.png`;
    const embedRel = `reports/graph-agent/charts/story-${storyNum}-embed.html`;

    const svgAbs = path.join(REPO_ROOT, svgRel);
    const pngAbs = path.join(REPO_ROOT, pngRel);
    const embedAbs = path.join(REPO_ROOT, embedRel);

    let pngCreated = false;
    if (writeFiles) {
      await fs.writeFile(svgAbs, svgContent, 'utf8');
      await fs.writeFile(embedAbs, embedHtml, 'utf8');
      pngCreated = await renderSvgToPng(svgAbs, pngAbs);
    }

    const totalDataPoints = seriesList.reduce(
      (sum, s) => sum + (s.timeframes['24h']?.length || 0) + (s.timeframes['7d']?.length || 0) + (s.timeframes['30d']?.length || 0),
      0
    );

    const platforms = seriesList.map(s => s.platform);
    const freshDelta24h = computeSeriesDelta(seriesList[0]?.timeframes?.['24h']);
    const liveDelta24h = Number.isFinite(freshDelta24h) ? Number(freshDelta24h.toFixed(1)) : story.delta24hPts;
    const altText = `${story.eventTitle} — live ${platforms.join(' and ')} odds chart showing ${formatPct(seriesList[0].currentProb)} Yes odds as of ${generatedAtET}`;

    charts.push({
      storyIndex: storyNum,
      eventTitle: story.eventTitle,
      question: story.question,
      outcomeLabel: story.outcomeLabel,
      category: story.category?.label || 'Markets',
      platforms,
      isDualPlatform: platforms.length > 1,
      defaultTimeframe,
      delta24hPts: liveDelta24h,
      volume24h: story.volume24h,
      volume24hUnit: story.volume24hUnit,
      totalDataPoints,
      altText,
      marketUrls: [
        { platform: story.platform, url: story.url },
        ...(story.crossPlatformMatch?.found ? [{ platform: story.crossPlatformMatch.platform, url: story.crossPlatformMatch.url }] : [])
      ],
      seriesSummary: seriesList.map(s => ({
        platform: s.platform,
        marketId: s.marketId,
        currentProb: s.currentProb,
        points24h: s.timeframes['24h']?.length || 0,
        points7d: s.timeframes['7d']?.length || 0,
        points30d: s.timeframes['30d']?.length || 0
      })),
      files: {
        svg: svgRel,
        png: pngCreated ? pngRel : null,
        embedHtml: embedRel
      },
      urls: {
        svgUrl: `${PAGES_BASE_URL}/${svgRel}`,
        pngUrl: pngCreated ? `${PAGES_BASE_URL}/${pngRel}` : null,
        embedUrl: `${PAGES_BASE_URL}/${embedRel}`
      }
    });
  }

  const report = {
    agentId: 'graph-agent',
    agentName: 'Graph Agent',
    dateET,
    generatedAtISO,
    generatedAtET,
    sourceReportDateET: scannerReport.dateET,
    galleryUrl: `${PAGES_BASE_URL}/reports/graph-agent/`,
    warnings,
    charts
  };

  const markdown = buildMarkdownReport(report);
  const galleryHtml = buildGalleryHtml(report);

  if (writeFiles) {
    await fs.writeFile(path.join(REPORTS_DIR, 'latest.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
    await fs.writeFile(path.join(REPORTS_DIR, 'latest.md'), markdown + '\n', 'utf8');
    await fs.writeFile(path.join(REPORTS_DIR, 'index.html'), galleryHtml, 'utf8');
  }

  return { report, markdown };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  runGraphAgent({ writeFiles: true })
    .then(({ report }) => {
      console.log(`Graph Agent completed for ${report.dateET}: ${report.charts.length} live charts generated.`);
      for (const c of report.charts) {
        const pngNote = c.files.png ? 'SVG + PNG + Interactive Embed' : 'SVG + Interactive Embed';
        console.log(`  #${c.storyIndex} [${c.platforms.join(' + ')}] ${c.eventTitle} -> ${pngNote} (${c.totalDataPoints} pts)`);
      }
      if (report.warnings.length) {
        console.warn('Warnings:', report.warnings);
      }
    })
    .catch(err => {
      console.error('Graph Agent failed:', err);
      process.exitCode = 1;
    });
}
