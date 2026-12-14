/**
 * Market Scanner (market-scanner) — Live Polymarket & Kalshi Daily Mover Engine
 *
 * Scans both Polymarket and Kalshi public market data feeds (no API keys required),
 * compares each market against its platform's baseline trading volume and detects
 * sharp short-term odds swings across our focus categories:
 *   Politics, Culture, Finance, Tech, and Sports (editable in ./categories.json).
 *
 * Outputs (overwritten cleanly every morning so every newsroom agent reads the same spot):
 *   - reports/market-scanner/latest.json
 *   - reports/market-scanner/latest.md
 *   - reports/market-scanner/history/YYYY-MM-DD.md (rolling 30-day archive)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const CATEGORIES_PATH = path.join(__dirname, 'categories.json');
const REPORTS_DIR = path.join(REPO_ROOT, 'reports', 'market-scanner');
const HISTORY_DIR = path.join(REPORTS_DIR, 'history');

const POLYMARKET_BASE = 'https://gamma-api.polymarket.com';
const KALSHI_BASES = [
  'https://external-api.kalshi.com/trade-api/v2',
  'https://api.elections.kalshi.com/trade-api/v2'
];

function safeNum(val, fallback = 0) {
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

async function fetchJson(url, timeoutMs = 20000, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Public-Sentiment-HQ-MarketScanner/1.0'
        }
      });
      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = safeNum(res.headers.get('retry-after'), 0);
        const waitMs = retryAfter > 0 ? retryAfter * 1000 : 1200 * (attempt + 1);
        await sleep(waitMs);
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

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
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

function formatPct(prob) {
  if (prob === null || prob === undefined || !Number.isFinite(prob)) return 'N/A';
  return `${(prob * 100).toFixed(1)}%`;
}

function formatDeltaPts(pts) {
  if (pts === null || pts === undefined || !Number.isFinite(pts)) return '—';
  const sign = pts > 0 ? '+' : '';
  return `${sign}${pts.toFixed(1)} pts`;
}

/**
 * Classify a market into one of the configured categories (Politics, Culture, Finance, Tech, Sports).
 * Returns { id, label } or null if outside current focus categories.
 */
export function classifyCategory({ platform, rawTags = [], rawCategory = '', title = '', question = '' }, categories) {
  const tagSet = new Set(
    rawTags
      .map(t => String(typeof t === 'string' ? t : (t?.slug || t?.label || '')).toLowerCase().trim())
      .filter(Boolean)
  );
  const rawCatLower = String(rawCategory || '').toLowerCase().trim();
  const text = ` ${String(title || '').toLowerCase()} ${String(question || '').toLowerCase()} `;

  // 1. Direct platform tag / category match first (highest precision)
  for (const cat of categories) {
    if (platform === 'Polymarket') {
      const polyTags = (cat.polymarketTags || []).map(t => t.toLowerCase());
      if (polyTags.some(t => tagSet.has(t))) {
        return { id: cat.id, label: cat.label };
      }
    } else if (platform === 'Kalshi') {
      const kalshiCats = (cat.kalshiCategories || []).map(t => t.toLowerCase());
      if (rawCatLower && kalshiCats.some(c => rawCatLower === c || rawCatLower.includes(c))) {
        return { id: cat.id, label: cat.label };
      }
    }
  }

  // 2. Keyword fallback across event title + market question
  let best = null;
  let bestHits = 0;
  for (const cat of categories) {
    let hits = 0;
    for (const kw of cat.keywords || []) {
      const needle = kw.toLowerCase();
      if (needle.length <= 4 && !needle.includes(' ') && !needle.includes('.')) {
        const re = new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(text)) hits += 1;
      } else if (text.includes(needle)) {
        hits += 1;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = { id: cat.id, label: cat.label };
    }
  }

  return best;
}

/**
 * Fetch active Polymarket events (with nested markets & category tags) sorted by 24h volume.
 */
async function fetchPolymarketMarkets(config) {
  const events = [];
  const pageLimit = 100;
  const maxPages = 4; // up to 400 highest-activity open events

  for (let page = 0; page < maxPages; page += 1) {
    const offset = page * pageLimit;
    const url = `${POLYMARKET_BASE}/events?active=true&closed=false&order=volume24hr&ascending=false&limit=${pageLimit}&offset=${offset}`;
    const batch = await fetchJson(url);
    if (!Array.isArray(batch) || batch.length === 0) break;
    events.push(...batch);
    if (batch.length < pageLimit) break;
  }

  const allMarkets = [];
  for (const ev of events) {
    const nested = Array.isArray(ev.markets) ? ev.markets : [];
    const evTags = Array.isArray(ev.tags) ? ev.tags : [];
    const evSlug = ev.slug || '';
    const evTitle = ev.title || ev.question || 'Untitled Polymarket Event';

    for (const m of nested) {
      if (m.closed === true || m.active === false) continue;
      const outcomes = parseJsonArray(m.outcomes);
      const prices = parseJsonArray(m.outcomePrices).map(p => safeNum(p, NaN));
      let yesProb = Number.isFinite(prices[0]) ? prices[0] : safeNum(m.lastTradePrice, NaN);
      if (!Number.isFinite(yesProb)) {
        const bid = safeNum(m.bestBid, NaN);
        const ask = safeNum(m.bestAsk, NaN);
        if (Number.isFinite(bid) && Number.isFinite(ask)) yesProb = (bid + ask) / 2;
      }
      if (!Number.isFinite(yesProb)) continue;
      // Skip already-decided markets sitting at 0% or 100%
      if (yesProb <= 0.005 || yesProb >= 0.995) continue;

      const vol24h = safeNum(m.volume24hr, safeNum(m.volume24hrClob, 0));
      const totalVol = safeNum(m.volumeNum, safeNum(m.volume, safeNum(ev.volume, 0)));
      const delta24hRaw = m.oneDayPriceChange !== undefined && m.oneDayPriceChange !== null
        ? safeNum(m.oneDayPriceChange, NaN)
        : NaN;
      const delta1hRaw = m.oneHourPriceChange !== undefined && m.oneHourPriceChange !== null
        ? safeNum(m.oneHourPriceChange, NaN)
        : NaN;

      const delta24hPts = Number.isFinite(delta24hRaw) ? delta24hRaw * 100 : null;
      const delta1hPts = Number.isFinite(delta1hRaw) ? delta1hRaw * 100 : null;

      const category = classifyCategory(
        {
          platform: 'Polymarket',
          rawTags: evTags,
          title: evTitle,
          question: m.question || m.groupItemTitle || ''
        },
        config.categories
      );

      allMarkets.push({
        platform: 'Polymarket',
        eventId: String(ev.id || evSlug || m.id),
        marketId: String(m.id || m.conditionId || m.slug),
        eventTitle: evTitle,
        question: m.question || evTitle,
        outcomeLabel: m.groupItemTitle || (outcomes[0] && outcomes[0] !== 'Yes' ? outcomes[0] : 'Yes'),
        category,
        yesProb,
        delta24hPts,
        delta1hPts,
        volume24h: vol24h,
        volume24hUnit: 'usd',
        totalVolume: totalVol,
        liquidity: safeNum(m.liquidityNum, safeNum(m.liquidity, 0)),
        url: evSlug ? `https://polymarket.com/event/${evSlug}` : 'https://polymarket.com'
      });
    }
  }

  return allMarkets;
}

/**
 * Fetch open Kalshi events with nested markets and compute 24h activity & odds swings.
 */
async function fetchKalshiMarkets(config) {
  let workingBase = KALSHI_BASES[0];
  let firstBatch = null;
  let lastErr = null;

  for (const base of KALSHI_BASES) {
    try {
      firstBatch = await fetchJson(`${base}/events?status=open&with_nested_markets=true&limit=200`);
      workingBase = base;
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!firstBatch) {
    throw lastErr || new Error('Could not reach Kalshi public API');
  }

  const events = [...(firstBatch.events || [])];
  let cursor = firstBatch.cursor || '';
  const maxExtraPages = 14; // up to ~3,000 open events while staying politely under Kalshi rate limits

  for (let page = 0; page < maxExtraPages && cursor; page += 1) {
    await sleep(250);
    const url = `${workingBase}/events?status=open&with_nested_markets=true&limit=200&cursor=${encodeURIComponent(cursor)}`;
    let batch;
    try {
      batch = await fetchJson(url);
    } catch (err) {
      // Keep all events we already collected rather than discarding them
      break;
    }
    if (Array.isArray(batch.events) && batch.events.length > 0) {
      events.push(...batch.events);
    }
    cursor = batch.cursor || '';
    if (!batch.events || batch.events.length < 200) break;
  }

  const allMarkets = [];
  const seenTickers = new Set();

  for (const ev of events) {
    const nested = Array.isArray(ev.markets) ? ev.markets : [];
    const evTitle = ev.title || ev.sub_title || ev.event_ticker || 'Untitled Kalshi Event';
    const rawCategory = ev.category || '';
    const seriesSlug = String(ev.series_ticker || ev.event_ticker || '').toLowerCase();

    for (const m of nested) {
      const ticker = m.ticker || '';
      if (!ticker || seenTickers.has(ticker)) continue;
      seenTickers.add(ticker);

      const status = String(m.status || '').toLowerCase();
      if (status && !['active', 'open'].includes(status)) continue;

      // Support both fixed-point dollar strings (_dollars / _fp) and legacy cent fields
      const lastDollars = m.last_price_dollars !== undefined ? safeNum(m.last_price_dollars, NaN)
        : (m.last_price !== undefined ? safeNum(m.last_price, NaN) / 100 : NaN);
      const yesBid = m.yes_bid_dollars !== undefined ? safeNum(m.yes_bid_dollars, NaN)
        : (m.yes_bid !== undefined ? safeNum(m.yes_bid, NaN) / 100 : NaN);
      const yesAsk = m.yes_ask_dollars !== undefined ? safeNum(m.yes_ask_dollars, NaN)
        : (m.yes_ask !== undefined ? safeNum(m.yes_ask, NaN) / 100 : NaN);

      let yesProb = Number.isFinite(lastDollars) && lastDollars > 0 ? lastDollars : NaN;
      if (!Number.isFinite(yesProb) && Number.isFinite(yesBid) && Number.isFinite(yesAsk) && (yesBid > 0 || yesAsk > 0)) {
        yesProb = (yesBid + yesAsk) / 2;
      }
      if (!Number.isFinite(yesProb) || yesProb <= 0.005 || yesProb >= 0.995) continue;

      const prevDollars = m.previous_price_dollars !== undefined ? safeNum(m.previous_price_dollars, NaN)
        : (m.previous_price !== undefined ? safeNum(m.previous_price, NaN) / 100 : NaN);
      const prevBid = m.previous_yes_bid_dollars !== undefined ? safeNum(m.previous_yes_bid_dollars, NaN)
        : (m.previous_yes_bid !== undefined ? safeNum(m.previous_yes_bid, NaN) / 100 : NaN);
      const prevAsk = m.previous_yes_ask_dollars !== undefined ? safeNum(m.previous_yes_ask_dollars, NaN)
        : (m.previous_yes_ask !== undefined ? safeNum(m.previous_yes_ask, NaN) / 100 : NaN);

      let prevProb = Number.isFinite(prevDollars) && prevDollars > 0 ? prevDollars : NaN;
      if (!Number.isFinite(prevProb) && Number.isFinite(prevBid) && Number.isFinite(prevAsk) && (prevBid > 0 || prevAsk > 0)) {
        prevProb = (prevBid + prevAsk) / 2;
      }

      const delta24hPts = Number.isFinite(prevProb) && prevProb > 0 ? (yesProb - prevProb) * 100 : null;

      const vol24h = m.volume_24h_fp !== undefined
        ? safeNum(m.volume_24h_fp, 0)
        : safeNum(m.volume_24h, 0);
      const totalVol = m.volume_fp !== undefined
        ? safeNum(m.volume_fp, 0)
        : safeNum(m.volume, 0);
      const openInterest = m.open_interest_fp !== undefined
        ? safeNum(m.open_interest_fp, 0)
        : safeNum(m.open_interest, 0);

      const category = classifyCategory(
        {
          platform: 'Kalshi',
          rawCategory,
          title: evTitle,
          question: `${m.title || ''} ${m.yes_sub_title || ''} ${m.subtitle || ''}`
        },
        config.categories
      );

      allMarkets.push({
        platform: 'Kalshi',
        eventId: String(ev.event_ticker || ticker),
        marketId: ticker,
        eventTitle: evTitle,
        question: m.title || evTitle,
        outcomeLabel: m.yes_sub_title || m.subtitle || 'Yes',
        category,
        yesProb,
        delta24hPts,
        delta1hPts: null,
        volume24h: vol24h,
        volume24hUnit: 'contracts',
        totalVolume: totalVol,
        openInterest,
        url: seriesSlug ? `https://kalshi.com/markets/${seriesSlug}` : 'https://kalshi.com'
      });
    }
  }

  return allMarkets;
}

/**
 * Skip ephemeral micro-bets (e.g., 15m/1h crypto up/down slots and esports map prop lines)
 * so real newsroom-worthy stories surface at the top.
 */
function isShortLivedMicroNoise(m) {
  const text = `${m.eventTitle || ''} ${m.question || ''} ${m.outcomeLabel || ''}`;
  if (/up or down\s*-.*\d{1,2}:\d{2}\s*(am|pm)/i.test(text)) return true;
  if (/\b(dota\s*2|counter-strike|cs2|valorant|league of legends|esports|map\s*\d+\s*winner|bo3|bo5)\b/i.test(text)) return true;
  if (/-\s*more markets\b/i.test(text)) return true;
  return false;
}

/**
 * Score markets against their own platform's average & median 24h volume + sharp odds swings.
 */
function scorePlatformMarkets(markets, platform, limits) {
  const activeVolumes = markets.map(m => m.volume24h).filter(v => v > 0);
  const avgVol24h = average(activeVolumes);
  const medianVol24h = median(activeVolumes);
  const minVol = platform === 'Polymarket'
    ? (limits.minPolymarketVolume24hUsd ?? 5000)
    : (limits.minKalshiVolume24hContracts ?? 250);
  const sharpThreshold = limits.sharpSwingPtsThreshold ?? 7;

  const scored = [];
  for (const m of markets) {
    if (!m.category) continue; // Only include our active focus categories
    if (m.volume24h < minVol) continue; // Filter out tiny illiquid noise
    if (isShortLivedMicroNoise(m)) continue;

    const vsAvgMultiple = avgVol24h > 0 ? m.volume24h / avgVol24h : 0;
    const vsMedianMultiple = medianVol24h > 0 ? m.volume24h / medianVol24h : 0;
    const abs24hSwing = m.delta24hPts !== null ? Math.abs(m.delta24hPts) : 0;
    const abs1hSwing = m.delta1hPts !== null ? Math.abs(m.delta1hPts) : 0;

    // Balanced interest & momentum score:
    //   - High trading activity relative to platform average (rewards big public money/bets)
    //   - Sharp 24h & 1h odds swings (capped so a thin live-game swing doesn't drown out major stories)
    const volumeScore = Math.log10(Math.max(1, vsAvgMultiple) + 1) * 55 + Math.min(45, vsAvgMultiple * 2.2);
    const swingScore = Math.min(60, abs24hSwing * 1.8) + Math.min(25, abs1hSwing * 2.5);
    const combinedScore = Number((volumeScore + swingScore).toFixed(2));

    const isHeavyMoney = vsAvgMultiple >= 2.0;
    const isSharp24h = abs24hSwing >= sharpThreshold;
    const isSharp1h = abs1hSwing >= 4;
    const isSharpSwing = isSharp24h || isSharp1h;

    const reasons = [];
    if (isHeavyMoney) reasons.push(`Heavy Activity (${vsAvgMultiple.toFixed(1)}x platform avg)`);
    if (isSharp24h) {
      reasons.push(`Sharp Odds Swing (${formatDeltaPts(m.delta24hPts)} in 24h)`);
    } else if (isSharp1h) {
      reasons.push(`Sudden Short-Term Swing (${formatDeltaPts(m.delta1hPts)} in 1h)`);
    }
    if (reasons.length === 0) reasons.push('High Category Interest');

    const signalType = isHeavyMoney && isSharpSwing
      ? 'Breakout (Heavy Money + Sharp Swing)'
      : isSharpSwing
        ? 'Sharp Odds Swing'
        : isHeavyMoney
          ? 'Heavy Betting Activity'
          : 'Notable Mover';

    scored.push({
      ...m,
      vsAvgMultiple: Number(vsAvgMultiple.toFixed(2)),
      vsMedianMultiple: Number(vsMedianMultiple.toFixed(1)),
      abs24hSwing: Number(abs24hSwing.toFixed(1)),
      score: combinedScore,
      signalType,
      reasons
    });
  }

  // Deduplicate by eventId (keep the top-scoring outcome per event so one event doesn't repeat 5x)
  const bestByEvent = new Map();
  for (const item of scored) {
    const existing = bestByEvent.get(item.eventId);
    if (!existing || item.score > existing.score) {
      bestByEvent.set(item.eventId, item);
    }
  }

  const ranked = [...bestByEvent.values()].sort((a, b) => b.score - a.score);
  return {
    platform,
    totalMarketsScanned: markets.length,
    activeMarketsWithVolume: activeVolumes.length,
    avgVolume24h: Number(avgVol24h.toFixed(2)),
    medianVolume24h: Number(medianVol24h.toFixed(2)),
    ranked
  };
}

function getEasternDateStrings(now = new Date()) {
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const prettyFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  });
  return {
    dateKey: dateFmt.format(now), // YYYY-MM-DD in ET
    prettyTime: prettyFmt.format(now)
  };
}

function formatVolumeLabel(item) {
  return item.volume24hUnit === 'usd'
    ? formatMoney(item.volume24h)
    : formatContracts(item.volume24h);
}

function buildMarkdownReport(report) {
  const lines = [];
  lines.push(`# Market Scanner — Morning Brief (${report.dateET})`);
  lines.push('');
  lines.push(`- **Generated:** ${report.generatedAtET}`);
  lines.push(`- **Platforms Scanned:** Polymarket & Kalshi`);
  lines.push(`- **Focus Categories:** ${report.categories.join(', ')}`);
  lines.push(`- **Polymarket Baseline (24h):** Avg ${formatMoney(report.baselines.polymarket.avgVolume24h)} | Median ${formatMoney(report.baselines.polymarket.medianVolume24h)} (${report.baselines.polymarket.totalMarketsScanned.toLocaleString('en-US')} active markets scanned)`);
  lines.push(`- **Kalshi Baseline (24h):** Avg ${formatContracts(report.baselines.kalshi.avgVolume24h)} | Median ${formatContracts(report.baselines.kalshi.medianVolume24h)} (${report.baselines.kalshi.totalMarketsScanned.toLocaleString('en-US')} active markets scanned)`);
  if (report.warnings.length > 0) {
    lines.push(`- **Warnings:** ${report.warnings.join(' | ')}`);
  }
  lines.push('');

  lines.push('## Top Moving Markets — Headline Picks');
  lines.push('');
  if (report.topOverall.length === 0) {
    lines.push('_No markets met the alert thresholds during this scan._');
    lines.push('');
  } else {
    report.topOverall.forEach((m, idx) => {
      const outcomeNote = m.outcomeLabel && m.outcomeLabel !== 'Yes' ? ` — _${m.outcomeLabel}_` : '';
      lines.push(`### ${idx + 1}. [${m.category.label}] ${m.eventTitle}${outcomeNote}`);
      lines.push(`- **Platform:** ${m.platform} | **Signal:** ${m.signalType}`);
      lines.push(`- **Current Odds:** ${formatPct(m.yesProb)} (**24h Move:** ${formatDeltaPts(m.delta24hPts)})`);
      lines.push(`- **24h Activity:** ${formatVolumeLabel(m)} (**${m.vsAvgMultiple.toFixed(1)}x** platform average)`);
      lines.push(`- **Why It Flagged:** ${m.reasons.join(' • ')}`);
      lines.push(`- **Link:** ${m.url}`);
      lines.push('');
    });
  }

  lines.push('## Breakdown by Category');
  lines.push('');
  for (const catLabel of report.categories) {
    const items = report.byCategory[catLabel] || [];
    lines.push(`### ${catLabel}`);
    if (items.length === 0) {
      lines.push('_No major movers detected in this category today._');
      lines.push('');
      continue;
    }
    lines.push('| Platform | Market | Current Odds | 24h Move | 24h Activity | vs. Platform Avg | Signal |');
    lines.push('| --- | --- | ---: | ---: | ---: | ---: | --- |');
    for (const m of items) {
      const label = m.outcomeLabel && m.outcomeLabel !== 'Yes'
        ? `${m.eventTitle} (${m.outcomeLabel})`
        : m.eventTitle;
      const safeTitle = label.replace(/\|/g, '/').slice(0, 85);
      lines.push(`| ${m.platform} | [${safeTitle}](${m.url}) | ${formatPct(m.yesProb)} | ${formatDeltaPts(m.delta24hPts)} | ${formatVolumeLabel(m)} | ${m.vsAvgMultiple.toFixed(1)}x | ${m.signalType} |`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('_Automated by **Market Scanner** (`agents/market-scanner/`) for Public Sentiment HQ. News Researcher & Lead Journalist can read structured JSON at `reports/market-scanner/latest.json`._');
  lines.push('');
  return lines.join('\n');
}

async function pruneOldHistory(retentionDays) {
  try {
    const files = await fs.readdir(HISTORY_DIR);
    const mdFiles = files.filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort();
    if (mdFiles.length <= retentionDays) return;
    const toDelete = mdFiles.slice(0, mdFiles.length - retentionDays);
    for (const file of toDelete) {
      await fs.unlink(path.join(HISTORY_DIR, file));
    }
  } catch {
    // History directory may not exist yet on first run
  }
}

export async function runMarketScan({ writeFiles = true } = {}) {
  const config = JSON.parse(await fs.readFile(CATEGORIES_PATH, 'utf8'));
  const limits = config.limits || {};
  const warnings = [];

  let polyMarkets = [];
  let kalshiMarkets = [];

  const [polyResult, kalshiResult] = await Promise.allSettled([
    fetchPolymarketMarkets(config),
    fetchKalshiMarkets(config)
  ]);

  if (polyResult.status === 'fulfilled') {
    polyMarkets = polyResult.value;
  } else {
    warnings.push(`Polymarket fetch issue: ${polyResult.reason?.message || polyResult.reason}`);
  }

  if (kalshiResult.status === 'fulfilled') {
    kalshiMarkets = kalshiResult.value;
  } else {
    warnings.push(`Kalshi fetch issue: ${kalshiResult.reason?.message || kalshiResult.reason}`);
  }

  if (polyMarkets.length === 0 && kalshiMarkets.length === 0) {
    throw new Error(`Both Polymarket and Kalshi scans failed: ${warnings.join('; ')}`);
  }

  const polyScored = scorePlatformMarkets(polyMarkets, 'Polymarket', limits);
  const kalshiScored = scorePlatformMarkets(kalshiMarkets, 'Kalshi', limits);

  const perPlatform = limits.topOverallPerPlatform ?? 5;
  function pickDiverseTop(rankedList, count, maxPerCategory = 2) {
    const picked = [];
    const catCounts = new Map();
    for (const item of rankedList) {
      if (picked.length >= count) break;
      const catId = item.category?.id || 'other';
      const used = catCounts.get(catId) || 0;
      if (used >= maxPerCategory) continue;
      picked.push(item);
      catCounts.set(catId, used + 1);
    }
    if (picked.length < count) {
      const ids = new Set(picked.map(p => p.marketId));
      for (const item of rankedList) {
        if (picked.length >= count) break;
        if (!ids.has(item.marketId)) picked.push(item);
      }
    }
    return picked;
  }

  const topPoly = pickDiverseTop(polyScored.ranked, perPlatform, 2);
  const topKalshi = pickDiverseTop(kalshiScored.ranked, perPlatform, 2);

  // Interleave top Polymarket & Kalshi picks so both platforms shine in the headline list
  const topOverall = [];
  const maxLen = Math.max(topPoly.length, topKalshi.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (topPoly[i]) topOverall.push(topPoly[i]);
    if (topKalshi[i]) topOverall.push(topKalshi[i]);
  }

  const combinedRanked = [...polyScored.ranked, ...kalshiScored.ranked].sort((a, b) => b.score - a.score);
  const topPerCat = limits.topPerCategory ?? 3;
  const byCategory = {};
  for (const cat of config.categories) {
    byCategory[cat.label] = combinedRanked
      .filter(m => m.category && m.category.id === cat.id)
      .slice(0, topPerCat);
  }

  const now = new Date();
  const { dateKey, prettyTime } = getEasternDateStrings(now);

  const report = {
    agentId: 'market-scanner',
    agentName: 'Market Scanner',
    dateET: dateKey,
    generatedAtISO: now.toISOString(),
    generatedAtET: prettyTime,
    categories: config.categories.map(c => c.label),
    warnings,
    baselines: {
      polymarket: {
        totalMarketsScanned: polyScored.totalMarketsScanned,
        activeMarketsWithVolume: polyScored.activeMarketsWithVolume,
        avgVolume24h: polyScored.avgVolume24h,
        medianVolume24h: polyScored.medianVolume24h,
        unit: 'usd'
      },
      kalshi: {
        totalMarketsScanned: kalshiScored.totalMarketsScanned,
        activeMarketsWithVolume: kalshiScored.activeMarketsWithVolume,
        avgVolume24h: kalshiScored.avgVolume24h,
        medianVolume24h: kalshiScored.medianVolume24h,
        unit: 'contracts'
      }
    },
    topOverall,
    topPolymarket: topPoly,
    topKalshi,
    byCategory
  };

  const markdown = buildMarkdownReport(report);

  if (writeFiles) {
    await fs.mkdir(HISTORY_DIR, { recursive: true });
    await fs.writeFile(path.join(REPORTS_DIR, 'latest.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
    await fs.writeFile(path.join(REPORTS_DIR, 'latest.md'), markdown, 'utf8');
    await fs.writeFile(path.join(HISTORY_DIR, `${dateKey}.md`), markdown, 'utf8');
    await pruneOldHistory(limits.historyRetentionDays ?? 30);
  }

  return { report, markdown };
}

// Allow direct CLI execution: `node agents/market-scanner/scanner.mjs`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMarketScan({ writeFiles: true })
    .then(({ report }) => {
      console.log(`Market Scanner complete for ${report.dateET} (${report.generatedAtET})`);
      console.log(`- Polymarket: ${report.baselines.polymarket.totalMarketsScanned} markets scanned, ${report.topPolymarket.length} headline picks`);
      console.log(`- Kalshi: ${report.baselines.kalshi.totalMarketsScanned} markets scanned, ${report.topKalshi.length} headline picks`);
      if (report.warnings.length) {
        console.warn('Warnings:', report.warnings.join(' | '));
      }
    })
    .catch(err => {
      console.error('Market Scanner failed:', err);
      process.exit(1);
    });
}
