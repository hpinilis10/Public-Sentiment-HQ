/**
 * Market Scanner (market-scanner) — Live Polymarket & Kalshi Daily 5-Story Engine
 *
 * Every morning at 6:00 AM ET:
 *   1. Scans both Polymarket and Kalshi public market data feeds (no API keys required).
 *   2. Compares each market against its platform's 24h average & median activity and detects
 *      sharp short-term odds swings across our focus categories (editable in ./categories.json).
 *   3. Picks the Top 5 distinct stories for the newsroom's 5 daily articles.
 *   4. Searches the opposite platform (Polymarket <-> Kalshi) for the equivalent market on all 5 picks
 *      and reports side-by-side odds & spread when a real match exists.
 *
 * Outputs (overwritten fresh each morning so every newsroom agent reads from one fixed spot):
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

const MONTHS = new Set([
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec'
]);

const STOPWORDS = new Set([
  'will', 'the', 'and', 'for', 'from', 'with', 'before', 'after', 'when', 'what', 'who',
  'where', 'how', 'which', 'this', 'that', 'these', 'those', 'into', 'over', 'under',
  'more', 'less', 'than', 'have', 'has', 'had', 'been', 'does', 'did', 'are', 'was',
  'were', 'not', 'out', 'any', 'all', 'end', 'year', 'next', 'first', 'last', 'new',
  'hit', 'reach', 'market', 'markets', 'yes', 'no', 'win', 'winner', 'lose',
  'by', 'in', 'on', 'of', 'to', 'at', 'as', 'is', 'be', 'or', 'an', 'a', 'it', 'its',
  'their', 'his', 'her', 'our', 'your', 'about', 'above', 'below', 'between', 'during',
  'day', 'month', 'week', 'total', 'number', 'make', 'get', 'go', 'going', 'become',
  'remain', 'stay', 'take', 'come', 'set', 'run', 'open', 'close',
  'highest', 'lowest', 'daily', 'weekly', 'monthly', 'count', 'future', 'most', 'best',
  'fc', 'bc', 'cfc', 'fk', 'jk', 'sc', 'cf', 'ac', 'afc', 'club'
]);

const SYNONYMS = {
  btc: 'bitcoin',
  eth: 'ethereum',
  sol: 'solana',
  fomc: 'fed',
  federal: 'fed',
  basis: 'bps',
  increase: 'hike',
  increases: 'hike',
  raise: 'hike',
  raises: 'hike',
  raising: 'hike',
  hikes: 'hike',
  decrease: 'cut',
  decreases: 'cut',
  lower: 'cut',
  lowers: 'cut',
  cuts: 'cut',
  hold: 'maintain',
  unchanged: 'maintain',
  maintains: 'maintain',
  nyj: 'jets',
  was: 'wizards',
  bos: 'celtics',
  lal: 'lakers',
  gsw: 'warriors',
  nyc: 'newyork',
  uk: 'britain',
  us: 'usa',
  gop: 'republican',
  dem: 'democrat',
  dems: 'democrat',
  ai: 'artificial'
};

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

function formatVolumeLabel(item) {
  return item.volume24hUnit === 'usd'
    ? formatMoney(item.volume24h)
    : formatContracts(item.volume24h);
}

/**
 * Classify a market into one of the configured categories (Politics, Culture, Finance, Tech, Sports).
 */
export function classifyCategory({ platform, rawTags = [], rawCategory = '', title = '', question = '' }, categories) {
  const tagSet = new Set(
    rawTags
      .map(t => String(typeof t === 'string' ? t : (t?.slug || t?.label || '')).toLowerCase().trim())
      .filter(Boolean)
  );
  const rawCatLower = String(rawCategory || '').toLowerCase().trim();
  const text = ` ${String(title || '').toLowerCase()} ${String(question || '').toLowerCase()} `;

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

function normalizePolymarketEvents(events, categories, { allowSettledNearEdge = false } = {}) {
  const allMarkets = [];
  const seen = new Set();

  for (const ev of events || []) {
    const nested = Array.isArray(ev.markets) ? ev.markets : [];
    const evTags = Array.isArray(ev.tags) ? ev.tags : [];
    const evSlug = ev.slug || '';
    const evTitle = ev.title || ev.question || 'Untitled Polymarket Event';

    for (const m of nested) {
      if (m.closed === true || m.active === false) continue;
      const marketId = String(m.id || m.conditionId || m.slug || '');
      if (!marketId || seen.has(marketId)) continue;
      seen.add(marketId);

      const outcomes = parseJsonArray(m.outcomes);
      const prices = parseJsonArray(m.outcomePrices).map(p => safeNum(p, NaN));
      let yesProb = Number.isFinite(prices[0]) ? prices[0] : safeNum(m.lastTradePrice, NaN);
      if (!Number.isFinite(yesProb)) {
        const bid = safeNum(m.bestBid, NaN);
        const ask = safeNum(m.bestAsk, NaN);
        if (Number.isFinite(bid) && Number.isFinite(ask)) yesProb = (bid + ask) / 2;
      }
      if (!Number.isFinite(yesProb)) continue;
      if (!allowSettledNearEdge && (yesProb <= 0.005 || yesProb >= 0.995)) continue;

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
        categories
      );

      allMarkets.push({
        platform: 'Polymarket',
        eventId: String(ev.id || evSlug || marketId),
        marketId,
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
        gameStartTime: m.gameStartTime || ev.eventStartTime || m.eventStartTime || ev.startTime || null,
        endDate: m.endDate || ev.endDate || null,
        isLiveFlag: Boolean(ev.live || m.live),
        isEndedFlag: Boolean(ev.ended || m.ended),
        sportsMarketType: m.sportsMarketType || null,
        url: evSlug ? `https://polymarket.com/event/${evSlug}` : 'https://polymarket.com'
      });
    }
  }

  return allMarkets;
}

function normalizeKalshiEvents(events, categories, { allowSettledNearEdge = false } = {}) {
  const allMarkets = [];
  const seenTickers = new Set();

  for (const ev of events || []) {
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
      if (!Number.isFinite(yesProb)) continue;
      if (!allowSettledNearEdge && (yesProb <= 0.005 || yesProb >= 0.995)) continue;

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
        categories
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
        gameStartTime: ev.strike_date || null,
        endDate: m.expected_expiration_time || m.close_time || null,
        isLiveFlag: false,
        isEndedFlag: false,
        sportsMarketType: /game|match|btts|spread|total/i.test(ev.series_ticker || '') ? 'game' : null,
        url: seriesSlug ? `https://kalshi.com/markets/${seriesSlug}` : 'https://kalshi.com'
      });
    }
  }

  return allMarkets;
}

/**
 * Fetch active Polymarket events sorted by 24h volume.
 */
async function fetchPolymarketMarkets(config) {
  const events = [];
  const pageLimit = 100;
  const maxPages = 4;

  for (let page = 0; page < maxPages; page += 1) {
    const offset = page * pageLimit;
    const url = `${POLYMARKET_BASE}/events?active=true&closed=false&order=volume24hr&ascending=false&limit=${pageLimit}&offset=${offset}`;
    const batch = await fetchJson(url);
    if (!Array.isArray(batch) || batch.length === 0) break;
    events.push(...batch);
    if (batch.length < pageLimit) break;
  }

  return normalizePolymarketEvents(events, config.categories);
}

/**
 * Fetch open Kalshi events with nested markets and return both markets and working API base URL.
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
  const maxExtraPages = 75; // Kalshi /events has no server-side volume sort, so scan broadly across open events

  for (let page = 0; page < maxExtraPages && cursor; page += 1) {
    await sleep(200);
    const url = `${workingBase}/events?status=open&with_nested_markets=true&limit=200&cursor=${encodeURIComponent(cursor)}`;
    let batch;
    try {
      batch = await fetchJson(url);
    } catch {
      break;
    }
    if (Array.isArray(batch.events) && batch.events.length > 0) {
      events.push(...batch.events);
    }
    cursor = batch.cursor || '';
    if (!batch.events || batch.events.length < 200) break;
  }

  return {
    markets: normalizeKalshiEvents(events, config.categories),
    workingBase
  };
}

/**
 * Skip ephemeral micro-bets (15m/1h crypto up/down slots and esports map prop lines)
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
 * Skip live, in-progress sporting events (games currently being played) so Sports picks
 * focus on durable newsroom storylines (championships, futures, coaching moves, upcoming matchups)
 * rather than mid-game score swings that will be over before the article publishes.
 */
function isLiveInProgressSportsEvent(m, nowMs = Date.now()) {
  const isSports = m.category?.id === 'sports' || Boolean(m.sportsMarketType);
  if (!isSports) return false;

  // 1. Platform explicitly marks the match as live or ended
  if (m.isLiveFlag || m.isEndedFlag) return true;

  const isSingleGameMatch = Boolean(m.sportsMarketType)
    || /\bvs\.?\b|\bat\b/i.test(m.eventTitle || '')
    || /\bwin on 20\d{2}-\d{2}-\d{2}\b/i.test(m.question || '')
    || /-20\d{2}-\d{2}-\d{2}$/.test(m.url || '');

  if (!isSingleGameMatch) return false;

  // 2. Single-game match whose scheduled start time has already passed (currently in play)
  if (m.gameStartTime) {
    const startMs = Date.parse(m.gameStartTime);
    if (Number.isFinite(startMs) && startMs <= nowMs) return true;
  }

  // 3. Single-game match wrapping up within the next 4 hours (in progress / halftime / final period)
  if (m.endDate) {
    const endMs = Date.parse(m.endDate);
    if (Number.isFinite(endMs) && endMs - nowMs <= 4 * 60 * 60 * 1000) return true;
  }

  // 4. Same-day match showing an unmistakable live in-game 1-hour score swing (>= 12 pts in 1h)
  if (m.delta1hPts !== null && Math.abs(m.delta1hPts) >= 12) {
    return true;
  }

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
  const skipLiveSports = limits.skipLiveInProgressSports !== false;
  const nowMs = Date.now();

  const scored = [];
  for (const m of markets) {
    if (!m.category) continue;
    if (m.volume24h < minVol) continue;
    if (isShortLivedMicroNoise(m)) continue;
    if (skipLiveSports && isLiveInProgressSportsEvent(m, nowMs)) continue;

    const vsAvgMultiple = avgVol24h > 0 ? m.volume24h / avgVol24h : 0;
    const vsMedianMultiple = medianVol24h > 0 ? m.volume24h / medianVol24h : 0;
    const abs24hSwing = m.delta24hPts !== null ? Math.abs(m.delta24hPts) : 0;
    const abs1hSwing = m.delta1hPts !== null ? Math.abs(m.delta1hPts) : 0;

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

// ---------------------------------------------------------------------------
// Cross-Platform Matching Engine (Polymarket <-> Kalshi)
// ---------------------------------------------------------------------------

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/p\s*vs\.?\s*np/g, 'pvsnp')
    .replace(/new york j\b/g, 'new york jets')
    .replace(/s&p\s*500/g, 'sp500')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MONTH_CANON = {
  january: 'jan', jan: 'jan', february: 'feb', feb: 'feb', march: 'mar', mar: 'mar',
  april: 'apr', apr: 'apr', may: 'may', june: 'jun', jun: 'jun', july: 'jul', jul: 'jul',
  august: 'aug', aug: 'aug', september: 'sep', sep: 'sep', sept: 'sep',
  october: 'oct', oct: 'oct', november: 'nov', nov: 'nov', december: 'dec', dec: 'dec'
};

function extractTokens(text) {
  const norm = normalizeText(text);
  const raw = norm ? norm.split(' ') : [];
  const years = new Set();
  const months = new Set();
  const tokens = new Set();

  for (const w of raw) {
    if (/^20\d{2}$/.test(w)) {
      years.add(w);
      continue;
    }
    if (MONTHS.has(w)) {
      months.add(MONTH_CANON[w] || w);
      continue;
    }
    const mapped = SYNONYMS[w] || w;
    if (mapped.length < 3) continue;
    if (STOPWORDS.has(mapped)) continue;
    tokens.add(mapped);
  }
  return { tokens, years, months, norm };
}

function areCategoriesCompatible(catA, catB) {
  if (!catA || !catB) return false;
  if (catA.id === catB.id) return true;
  const pair = [catA.id, catB.id].sort().join(':');
  return pair === 'finance:politics' || pair === 'finance:tech';
}

function extractSportsTeams(title) {
  const m = String(title || '').match(/^(.+?)\s+(?:vs\.?|at)\s+(.+?)(?:\s*[-–|:(].*)?$/i);
  if (!m) return null;
  const sideA = [...extractTokens(m[1]).tokens];
  const sideB = [...extractTokens(m[2]).tokens];
  if (sideA.length === 0 || sideB.length === 0) return null;
  return { sideA, sideB };
}

function tokenWeight(tok) {
  if (tok.length >= 8) return 2.4;
  if (tok.length >= 6) return 1.8;
  return 1.2;
}

function computeMarketSimilarity(source, candidate) {
  // Never match across completely unrelated categories (e.g., Culture vs Weather/unmatched)
  if (!areCategoriesCompatible(source.category, candidate.category)) {
    return { score: 0, sharedCount: 0 };
  }

  const srcEvent = extractTokens(source.eventTitle);
  const srcFull = extractTokens(`${source.eventTitle} ${source.outcomeLabel !== 'Yes' ? source.outcomeLabel : ''}`);
  const candEvent = extractTokens(candidate.eventTitle);
  const candFull = extractTokens(`${candidate.eventTitle} ${candidate.outcomeLabel !== 'Yes' ? candidate.outcomeLabel : ''} ${candidate.question}`);

  // If the source is a head-to-head sports game (Team A vs Team B), require BOTH teams to appear in candidate!
  const matchup = extractSportsTeams(source.eventTitle);
  if (matchup) {
    const hasA = matchup.sideA.some(t => candFull.tokens.has(t));
    const hasB = matchup.sideB.some(t => candFull.tokens.has(t));
    if (!hasA || !hasB) return { score: 0, sharedCount: 0 };
  }

  // Event-level similarity (weighted Dice coefficient on distinctive topic tokens)
  let sharedEventWeight = 0;
  let sharedEventCount = 0;
  let maxRareLen = 0;
  for (const t of srcEvent.tokens) {
    if (candEvent.tokens.has(t) || candFull.tokens.has(t)) {
      sharedEventWeight += tokenWeight(t);
      sharedEventCount += 1;
      if (t.length > maxRareLen) maxRareLen = t.length;
    }
  }

  if (sharedEventCount === 0) return { score: 0, sharedCount: 0 };

  let srcWeight = 0;
  for (const t of srcEvent.tokens) srcWeight += tokenWeight(t);
  let candWeight = 0;
  for (const t of candEvent.tokens) candWeight += tokenWeight(t);

  const eventDice = (srcWeight + candWeight) > 0
    ? (2 * sharedEventWeight) / (srcWeight + candWeight)
    : 0;
  const srcCoverage = srcWeight > 0 ? sharedEventWeight / srcWeight : 0;

  // Outcome-level alignment (strongly prefer matching the exact same sub-outcome like Team A, Movie X, or Hike 25bps)
  let outcomeBonus = 0;
  if (source.outcomeLabel && source.outcomeLabel !== 'Yes') {
    const srcOut = extractTokens(source.outcomeLabel);
    const candLabelOnly = extractTokens(candidate.outcomeLabel !== 'Yes' ? candidate.outcomeLabel : '');
    const candQuestion = extractTokens(candidate.question);

    // Opposite polarity guard (e.g., "25 bps increase/hike" MUST NOT match "Cut >25bps" or "maintain")
    const srcDir = srcOut.tokens.has('hike') ? 'hike' : (srcOut.tokens.has('cut') ? 'cut' : (srcOut.tokens.has('maintain') ? 'maintain' : null));
    const candDirText = new Set([...candLabelOnly.tokens, ...candQuestion.tokens]);
    const candDir = candDirText.has('hike') ? 'hike' : (candDirText.has('cut') ? 'cut' : (candDirText.has('maintain') ? 'maintain' : null));
    if (srcDir && candDir && srcDir !== candDir) {
      return { score: 0, sharedCount: 0 };
    }

    let directHits = 0;
    let questionHits = 0;
    for (const t of srcOut.tokens) {
      if (candLabelOnly.tokens.has(t)) directHits += 1;
      else if (candQuestion.tokens.has(t)) questionHits += 1;
    }
    if (srcOut.tokens.size > 0) {
      if (directHits > 0) {
        outcomeBonus += 0.30 * (directHits / srcOut.tokens.size);
      } else if (questionHits > 0) {
        outcomeBonus += 0.08 * (questionHits / srcOut.tokens.size);
      }
    }
    const srcNums = (String(source.outcomeLabel).match(/\d+(?:\.\d+)?/g) || []);
    const candNums = new Set(String(`${candidate.outcomeLabel} ${candidate.question}`).match(/\d+(?:\.\d+)?/g) || []);
    if (srcNums.length > 0 && srcNums.every(n => candNums.has(n))) {
      outcomeBonus += 0.14;
    }
  }

  // Month consistency check
  let dateAdj = 0;
  if (srcFull.months.size > 0 && candFull.months.size > 0) {
    const overlapMonth = [...srcFull.months].some(mo => candFull.months.has(mo));
    dateAdj += overlapMonth ? 0.08 : -0.25;
  }

  // Year consistency check + prefer nearest upcoming year when source omits an explicit year (e.g. "Fed Decision in January?")
  const currentYear = new Date().getUTCFullYear();
  if (srcFull.years.size > 0 && candFull.years.size > 0) {
    const overlapYear = [...srcFull.years].some(y => candFull.years.has(y));
    dateAdj += overlapYear ? 0.08 : -0.22;
  } else if (srcFull.years.size === 0 && candFull.years.size > 0) {
    const minCandYear = Math.min(...[...candFull.years].map(Number));
    if (minCandYear <= currentYear + 1) dateAdj += 0.06;
    else dateAdj -= 0.14;
  }

  // Prefer actively traded contracts over zero-volume dormant contracts on ties
  const activityAdj = candidate.volume24h > 0 ? 0.04 : -0.05;

  // Require strong core topic overlap so we never produce bogus matches
  const hasRareAnchor = maxRareLen >= 7 || srcEvent.tokens.has('pvsnp');
  if (sharedEventCount < 2 && !(hasRareAnchor && srcCoverage >= 0.5)) {
    return { score: 0, sharedCount: sharedEventCount };
  }

  const baseScore = (eventDice * 0.65) + (srcCoverage * 0.35) + outcomeBonus + dateAdj + activityAdj;
  return {
    score: Number(baseScore.toFixed(3)),
    sharedCount: sharedEventCount
  };
}

function buildSearchQuery(market) {
  const { tokens } = extractTokens(market.eventTitle);
  const topWords = [...tokens]
    .sort((a, b) => b.length - a.length)
    .slice(0, 4);
  if (topWords.length === 0) return market.eventTitle.slice(0, 40);
  return topWords.join(' ').replace(/\bpvsnp\b/g, 'P vs NP');
}

async function searchPolymarketPublic(query, categories) {
  try {
    const url = `${POLYMARKET_BASE}/public-search?q=${encodeURIComponent(query)}&limit_per_type=10`;
    const data = await fetchJson(url, 12000, 2);
    const events = Array.isArray(data?.events) ? data.events : (Array.isArray(data) ? data : []);
    return normalizePolymarketEvents(events, categories, { allowSettledNearEdge: true });
  } catch {
    return [];
  }
}

async function fetchKalshiSeriesCatalog(workingBase) {
  try {
    const data = await fetchJson(`${workingBase}/series`, 15000, 2);
    return Array.isArray(data?.series) ? data.series : [];
  } catch {
    return [];
  }
}

async function searchKalshiViaSeries(sourceMarket, kalshiSeriesCatalog, workingBase, categories) {
  if (!Array.isArray(kalshiSeriesCatalog) || kalshiSeriesCatalog.length === 0) return [];
  const srcTokens = extractTokens(`${sourceMarket.eventTitle} ${sourceMarket.outcomeLabel !== 'Yes' ? sourceMarket.outcomeLabel : ''}`).tokens;
  if (srcTokens.size === 0) return [];

  const scoredSeries = [];
  for (const s of kalshiSeriesCatalog) {
    const titleTokens = extractTokens(`${s.title || ''} ${(s.tags || []).join(' ')}`).tokens;
    let hits = 0;
    let weight = 0;
    for (const t of srcTokens) {
      if (titleTokens.has(t)) {
        hits += 1;
        weight += tokenWeight(t);
      }
    }
    if (hits >= 1 && (hits >= 2 || weight >= 2.2)) {
      scoredSeries.push({ ticker: s.ticker, weight, hits });
    }
  }

  scoredSeries.sort((a, b) => b.weight - a.weight);
  const topSeries = scoredSeries.slice(0, 3);
  const extraMarkets = [];

  for (const s of topSeries) {
    await sleep(250);
    try {
      const data = await fetchJson(
        `${workingBase}/events?series_ticker=${encodeURIComponent(s.ticker)}&status=open&with_nested_markets=true&limit=50`,
        12000,
        2
      );
      if (Array.isArray(data?.events)) {
        extraMarkets.push(...normalizeKalshiEvents(data.events, categories, { allowSettledNearEdge: true }));
      }
    } catch {
      // Ignore individual series lookup failures
    }
  }
  return extraMarkets;
}

async function findCrossPlatformMatch(sourceMarket, { polyMarkets, kalshiMarkets, kalshiSeriesCatalog, kalshiWorkingBase, categories }) {
  const targetPlatform = sourceMarket.platform === 'Polymarket' ? 'Kalshi' : 'Polymarket';
  let candidates = targetPlatform === 'Polymarket' ? [...polyMarkets] : [...kalshiMarkets];

  // Live full-exchange search on the opposite platform so we never miss a match outside initial pages
  if (targetPlatform === 'Polymarket') {
    const query = buildSearchQuery(sourceMarket);
    const livePoly = await searchPolymarketPublic(query, categories);
    const existingIds = new Set(candidates.map(m => m.marketId));
    for (const m of livePoly) {
      if (!existingIds.has(m.marketId)) {
        candidates.push(m);
        existingIds.add(m.marketId);
      }
    }
  } else {
    const extraKalshi = await searchKalshiViaSeries(sourceMarket, kalshiSeriesCatalog, kalshiWorkingBase, categories);
    const existingIds = new Set(candidates.map(m => m.marketId));
    for (const m of extraKalshi) {
      if (!existingIds.has(m.marketId)) {
        candidates.push(m);
        existingIds.add(m.marketId);
      }
    }
  }

  // Require at least 2 shared core topic tokens and a High similarity score (>= 0.65)
  // so only genuinely equivalent markets are shown as cross-platform matches.
  let best = null;
  let bestScore = 0;

  for (const cand of candidates) {
    const { score, sharedCount } = computeMarketSimilarity(sourceMarket, cand);
    if (sharedCount < 2) continue;
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  const minScore = 0.65;
  if (!best || bestScore < minScore) {
    return {
      found: false,
      searchedPlatform: targetPlatform,
      note: `No direct equivalent market found on ${targetPlatform} today.`
    };
  }

  const oddsSpreadPts = Number(((sourceMarket.yesProb - best.yesProb) * 100).toFixed(1));
  return {
    found: true,
    platform: best.platform,
    eventId: best.eventId,
    marketId: best.marketId,
    eventTitle: best.eventTitle,
    question: best.question,
    outcomeLabel: best.outcomeLabel,
    yesProb: best.yesProb,
    delta24hPts: best.delta24hPts,
    volume24h: best.volume24h,
    volume24hUnit: best.volume24hUnit,
    url: best.url,
    oddsSpreadPts,
    absSpreadPts: Number(Math.abs(oddsSpreadPts).toFixed(1)),
    similarityScore: bestScore,
    matchConfidence: 'High'
  };
}

function isSameStory(a, b) {
  if (a.platform === b.platform && a.eventId === b.eventId) return true;
  const { score, sharedCount } = computeMarketSimilarity(a, b);
  return sharedCount >= 2 && score >= 0.65;
}

/**
 * Load recent picks from reports/market-scanner/history/recent-picks.json (rolling N-day window).
 */
async function loadRecentPicks(cooldownDays = 7, todayKey) {
  const recentPath = path.join(HISTORY_DIR, 'recent-picks.json');
  const cutoffMs = Date.parse(`${todayKey}T00:00:00Z`) - cooldownDays * 24 * 60 * 60 * 1000;
  let entries = [];
  try {
    const raw = await fs.readFile(recentPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) entries = parsed;
  } catch {
    // Seed from latest.json if recent-picks.json doesn't exist yet
    try {
      const latestRaw = await fs.readFile(path.join(REPORTS_DIR, 'latest.json'), 'utf8');
      const latest = JSON.parse(latestRaw);
      if (latest && Array.isArray(latest.topStories) && latest.dateET) {
        entries = latest.topStories.map(s => ({
          dateET: latest.dateET,
          platform: s.platform,
          eventId: s.eventId,
          marketId: s.marketId,
          eventTitle: s.eventTitle,
          yesProb: s.yesProb,
          vsAvgMultiple: s.vsAvgMultiple
        }));
      }
    } catch {
      // No prior history yet
    }
  }
  return entries.filter(e => {
    const ms = Date.parse(`${e.dateET}T00:00:00Z`);
    return Number.isFinite(ms) && ms >= cutoffMs && e.dateET !== todayKey;
  });
}

async function saveRecentPicks(existingEntries, todayStories, todayKey, cooldownDays = 7) {
  const cutoffMs = Date.parse(`${todayKey}T00:00:00Z`) - cooldownDays * 24 * 60 * 60 * 1000;
  const kept = existingEntries.filter(e => {
    const ms = Date.parse(`${e.dateET}T00:00:00Z`);
    return Number.isFinite(ms) && ms >= cutoffMs && e.dateET !== todayKey;
  });
  for (const s of todayStories) {
    kept.push({
      dateET: todayKey,
      platform: s.platform,
      eventId: s.eventId,
      marketId: s.marketId,
      eventTitle: s.eventTitle,
      yesProb: s.yesProb,
      vsAvgMultiple: s.vsAvgMultiple
    });
  }
  await fs.writeFile(path.join(HISTORY_DIR, 'recent-picks.json'), JSON.stringify(kept, null, 2) + '\n', 'utf8');
}

/**
 * Pick exactly 5 unique, high-interest stories across Polymarket & Kalshi with category diversity,
 * skipping markets already covered in the last 7 days unless they remain a top market or materially changed.
 */
function selectTopDailyStories(polyRanked, kalshiRanked, {
  count = 5,
  maxPerCategory = 2,
  recentPicks = [],
  materialChangePts = 10,
  sustainedTopMultiple = 15
} = {}) {
  const recentByKey = new Map();
  for (const r of recentPicks) {
    const key = `${r.platform}:${r.eventId}`;
    const prev = recentByKey.get(key);
    if (!prev || r.dateET > prev.dateET) {
      recentByKey.set(key, r);
    }
  }

  const top3PolyIds = new Set(polyRanked.slice(0, 3).map(m => m.eventId));
  const top3KalshiIds = new Set(kalshiRanked.slice(0, 3).map(m => m.eventId));

  function evaluateRepeatStatus(candidate) {
    const key = `${candidate.platform}:${candidate.eventId}`;
    const prev = recentByKey.get(key);
    if (!prev) return { allowed: true, note: null };

    const oddsShiftSinceLast = Math.abs(candidate.yesProb - prev.yesProb) * 100;
    const isMaterialChange = oddsShiftSinceLast >= materialChangePts || (candidate.abs24hSwing || 0) >= materialChangePts;
    const isTop3OnPlatform = candidate.platform === 'Polymarket'
      ? top3PolyIds.has(candidate.eventId)
      : top3KalshiIds.has(candidate.eventId);
    const isSustainedTop = (candidate.vsAvgMultiple || 0) >= sustainedTopMultiple || isTop3OnPlatform;

    const isSingleGameMatch = Boolean(candidate.sportsMarketType)
      || /\bvs\.?\b|\bat\b/i.test(candidate.eventTitle || '')
      || /\bwin on 20\d{2}-\d{2}-\d{2}\b/i.test(candidate.question || '')
      || /-20\d{2}-\d{2}-\d{2}$/.test(candidate.url || '');

    if (isMaterialChange) {
      return {
        allowed: true,
        note: `Material Update (${oddsShiftSinceLast.toFixed(1)} pt shift since ${prev.dateET})`
      };
    }
    if (!isSingleGameMatch && isSustainedTop) {
      return {
        allowed: true,
        note: `Sustained Top Market (${candidate.vsAvgMultiple.toFixed(1)}x avg since ${prev.dateET})`
      };
    }
    return { allowed: false, note: null };
  }

  // Interleave Polymarket & Kalshi top candidates so both exchanges are fairly represented
  const interleaved = [];
  const maxLen = Math.max(polyRanked.length, kalshiRanked.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (polyRanked[i]) interleaved.push(polyRanked[i]);
    if (kalshiRanked[i]) interleaved.push(kalshiRanked[i]);
  }

  const picked = [];
  const catCounts = new Map();

  for (const candidate of interleaved) {
    if (picked.length >= count) break;
    const catId = candidate.category?.id || 'other';
    if ((catCounts.get(catId) || 0) >= maxPerCategory) continue;
    if (picked.some(existing => isSameStory(existing, candidate))) continue;

    const repeatCheck = evaluateRepeatStatus(candidate);
    if (!repeatCheck.allowed) continue;

    const enriched = repeatCheck.note
      ? { ...candidate, reasons: [...candidate.reasons, repeatCheck.note] }
      : candidate;
    picked.push(enriched);
    catCounts.set(catId, (catCounts.get(catId) || 0) + 1);
  }

  // Fallback fill if strict category cap yielded fewer than `count`
  if (picked.length < count) {
    for (const candidate of interleaved) {
      if (picked.length >= count) break;
      if (picked.some(existing => isSameStory(existing, candidate))) continue;
      const repeatCheck = evaluateRepeatStatus(candidate);
      if (!repeatCheck.allowed) continue;
      const enriched = repeatCheck.note
        ? { ...candidate, reasons: [...candidate.reasons, repeatCheck.note] }
        : candidate;
      picked.push(enriched);
    }
  }

  return picked;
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
    dateKey: dateFmt.format(now),
    prettyTime: prettyFmt.format(now)
  };
}

/**
 * Fetch EVERY active option/outcome for a selected event (so multi-option markets like
 * Super Bowl teams, movie races, award nominees, or Fed rate tiers include the full field
 * alongside the option driving the move).
 */
async function fetchAllOptionsForEvent(target, { polyMarkets, kalshiMarkets, kalshiWorkingBase, categories }) {
  let rawOptions = [];

  if (target.platform === 'Polymarket') {
    // Try direct event lookup first so even low-odds contenders (<0.5%) are included
    try {
      const slugMatch = String(target.url || '').match(/\/event\/([^/?#]+)/);
      const url = slugMatch
        ? `${POLYMARKET_BASE}/events/slug/${encodeURIComponent(slugMatch[1])}`
        : `${POLYMARKET_BASE}/events/${encodeURIComponent(target.eventId)}`;
      const evData = await fetchJson(url, 12000, 2);
      const evArr = Array.isArray(evData) ? evData : (evData ? [evData] : []);
      rawOptions = normalizePolymarketEvents(evArr, categories, { allowSettledNearEdge: true });
    } catch {
      rawOptions = polyMarkets.filter(m => m.eventId === target.eventId);
    }
    if (rawOptions.length === 0) {
      rawOptions = polyMarkets.filter(m => m.eventId === target.eventId);
    }
  } else {
    // Kalshi direct event lookup with nested markets
    try {
      await sleep(200);
      const evData = await fetchJson(
        `${kalshiWorkingBase}/events/${encodeURIComponent(target.eventId)}?with_nested_markets=true`,
        12000,
        2
      );
      if (evData && evData.event) {
        const eventObj = {
          ...evData.event,
          markets: Array.isArray(evData.event.markets) && evData.event.markets.length > 0
            ? evData.event.markets
            : (Array.isArray(evData.markets) ? evData.markets : [])
        };
        rawOptions = normalizeKalshiEvents([eventObj], categories, { allowSettledNearEdge: true });
      }
    } catch {
      rawOptions = kalshiMarkets.filter(m => m.eventId === target.eventId);
    }
    if (rawOptions.length === 0) {
      rawOptions = kalshiMarkets.filter(m => m.eventId === target.eventId);
    }
  }

  // Deduplicate by marketId, drop completely dead 0% placeholder rows with zero volume, and sort by odds descending
  const byId = new Map();
  for (const opt of rawOptions) {
    if (!opt.marketId || byId.has(opt.marketId)) continue;
    const isDriver = opt.marketId === target.marketId;
    if (!isDriver && opt.yesProb <= 0.0005 && opt.volume24h <= 0 && opt.totalVolume <= 0) continue;
    byId.set(opt.marketId, {
      outcomeLabel: opt.outcomeLabel && opt.outcomeLabel !== 'Yes' ? opt.outcomeLabel : opt.question,
      question: opt.question,
      marketId: opt.marketId,
      yesProb: opt.yesProb,
      delta24hPts: opt.delta24hPts,
      volume24h: opt.volume24h,
      volume24hUnit: opt.volume24hUnit,
      totalVolume: opt.totalVolume,
      isTopMover: isDriver
    });
  }

  return [...byId.values()].sort((a, b) => b.yesProb - a.yesProb);
}

function buildMarkdownReport(report) {
  const lines = [];
  lines.push(`# Market Scanner — Morning 5-Article Brief (${report.dateET})`);
  lines.push('');
  lines.push(`- **Generated:** ${report.generatedAtET}`);
  lines.push(`- **Daily Target:** Top ${report.topStories.length} moving markets (1 brief per morning article) + full option breakdown + cross-platform High-match check`);
  lines.push(`- **Focus Categories:** ${report.categories.join(', ')}`);
  lines.push(`- **Polymarket Baseline (24h):** Avg ${formatMoney(report.baselines.polymarket.avgVolume24h)} | Median ${formatMoney(report.baselines.polymarket.medianVolume24h)} (${report.baselines.polymarket.totalMarketsScanned.toLocaleString('en-US')} active markets scanned)`);
  lines.push(`- **Kalshi Baseline (24h):** Avg ${formatContracts(report.baselines.kalshi.avgVolume24h)} | Median ${formatContracts(report.baselines.kalshi.medianVolume24h)} (${report.baselines.kalshi.totalMarketsScanned.toLocaleString('en-US')} active markets scanned)`);
  if (report.warnings.length > 0) {
    lines.push(`- **Warnings:** ${report.warnings.join(' | ')}`);
  }
  lines.push('');

  // Quick Newsroom Summary Table
  lines.push('## At-a-Glance: Today\'s 5 Stories');
  lines.push('');
  lines.push('| # | Category | Story (Top-Moving Option) | Primary Platform Odds | Options Tracked | Other Platform Equivalent | Odds Spread |');
  lines.push('| ---: | --- | --- | --- | ---: | --- | ---: |');
  report.topStories.forEach((m, idx) => {
    const label = m.outcomeLabel && m.outcomeLabel !== 'Yes'
      ? `${m.eventTitle} (${m.outcomeLabel})`
      : m.eventTitle;
    const safeTitle = label.replace(/\|/g, '/').slice(0, 68);
    const primaryCell = `${m.platform}: **${formatPct(m.yesProb)}** (${formatDeltaPts(m.delta24hPts)})`;
    const optCount = Array.isArray(m.allOptions) && m.allOptions.length > 0 ? m.allOptions.length : 1;
    const match = m.crossPlatformMatch;
    const otherCell = match && match.found
      ? `[${match.platform}: **${formatPct(match.yesProb)}**](${match.url})`
      : `_None on ${match?.searchedPlatform || 'other platform'}_`;
    const spreadCell = match && match.found
      ? `${match.absSpreadPts.toFixed(1)} pts`
      : '—';
    lines.push(`| ${idx + 1} | ${m.category.label} | [${safeTitle}](${m.url}) | ${primaryCell} | ${optCount} | ${otherCell} | ${spreadCell} |`);
  });
  lines.push('');

  // Detailed Story Cards
  lines.push('## Detailed Story Briefs (Articles 1–5)');
  lines.push('');
  report.topStories.forEach((m, idx) => {
    const outcomeNote = m.outcomeLabel && m.outcomeLabel !== 'Yes' ? ` — _Top Mover: ${m.outcomeLabel}_` : '';
    lines.push(`### ${idx + 1}. [${m.category.label}] ${m.eventTitle}${outcomeNote}`);
    lines.push(`- **Primary Source:** ${m.platform} | **Signal:** ${m.signalType}`);
    lines.push(`- **Top-Moving Option:** ${m.outcomeLabel} — **${formatPct(m.yesProb)}** (**24h Move:** ${formatDeltaPts(m.delta24hPts)})`);
    lines.push(`- **24h Activity (Top Mover):** ${formatVolumeLabel(m)} (**${m.vsAvgMultiple.toFixed(1)}x** platform average)`);
    lines.push(`- **Why It Flagged:** ${m.reasons.join(' • ')}`);
    lines.push(`- **Primary Link:** ${m.url}`);

    const match = m.crossPlatformMatch;
    if (match && match.found) {
      const matchOutcome = match.outcomeLabel && match.outcomeLabel !== 'Yes' ? ` — _${match.outcomeLabel}_` : '';
      lines.push(`- **Equivalent on ${match.platform}:** ${match.eventTitle}${matchOutcome} (${match.matchConfidence} match)`);
      lines.push(`  - **${match.platform} Odds:** ${formatPct(match.yesProb)} (**24h Move:** ${formatDeltaPts(match.delta24hPts)}) | **24h Activity:** ${formatVolumeLabel(match)}`);
      lines.push(`  - **Cross-Platform Spread:** ${m.platform} ${formatPct(m.yesProb)} vs. ${match.platform} ${formatPct(match.yesProb)} (**${match.absSpreadPts.toFixed(1)} pt difference**)`);
      lines.push(`  - **${match.platform} Link:** ${match.url}`);
    } else {
      lines.push(`- **Equivalent on ${match?.searchedPlatform || 'Other Platform'}:** _${match?.note || 'No direct equivalent market found today.'}_`);
    }

    // Full Option Breakdown for Primary Platform
    if (Array.isArray(m.allOptions) && m.allOptions.length > 1) {
      lines.push('');
      lines.push(`#### All Options on ${m.platform} (${m.allOptions.length} active options)`);
      lines.push('| Option | Current Odds | 24h Move | 24h Activity |');
      lines.push('| --- | ---: | ---: | ---: |');
      for (const opt of m.allOptions) {
        const safeOpt = String(opt.outcomeLabel || '').replace(/\|/g, '/');
        const nameCell = opt.isTopMover ? `**${safeOpt} ⭐ Top Mover**` : safeOpt;
        lines.push(`| ${nameCell} | ${formatPct(opt.yesProb)} | ${formatDeltaPts(opt.delta24hPts)} | ${formatVolumeLabel(opt)} |`);
      }
    }

    // Full Option Breakdown for Equivalent Platform (when High match has multiple options)
    if (match && match.found && Array.isArray(match.allOptions) && match.allOptions.length > 1) {
      lines.push('');
      lines.push(`#### All Options on ${match.platform} Equivalent (${match.allOptions.length} active options)`);
      lines.push('| Option | Current Odds | 24h Move | 24h Activity |');
      lines.push('| --- | ---: | ---: | ---: |');
      for (const opt of match.allOptions) {
        const safeOpt = String(opt.outcomeLabel || '').replace(/\|/g, '/');
        const nameCell = opt.isTopMover ? `**${safeOpt} ⭐ Matched Option**` : safeOpt;
        lines.push(`| ${nameCell} | ${formatPct(opt.yesProb)} | ${formatDeltaPts(opt.delta24hPts)} | ${formatVolumeLabel(opt)} |`);
      }
    }

    lines.push('');
  });

  lines.push('---');
  lines.push('_Automated by **Market Scanner** (`agents/market-scanner/`) for Public Sentiment HQ. News Researcher, Graph Agent, Lead Journalist, Fact-Checker & WordPress Publisher read structured JSON (including full option arrays `allOptions`) at `reports/market-scanner/latest.json`._');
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
  let kalshiWorkingBase = KALSHI_BASES[0];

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
    kalshiMarkets = kalshiResult.value.markets;
    kalshiWorkingBase = kalshiResult.value.workingBase;
  } else {
    warnings.push(`Kalshi fetch issue: ${kalshiResult.reason?.message || kalshiResult.reason}`);
  }

  if (polyMarkets.length === 0 && kalshiMarkets.length === 0) {
    throw new Error(`Both Polymarket and Kalshi scans failed: ${warnings.join('; ')}`);
  }

  const polyScored = scorePlatformMarkets(polyMarkets, 'Polymarket', limits);
  const kalshiScored = scorePlatformMarkets(kalshiMarkets, 'Kalshi', limits);

  const now = new Date();
  const { dateKey, prettyTime } = getEasternDateStrings(now);

  const cooldownDays = limits.repeatCooldownDays ?? 7;
  const materialChangePts = limits.repeatMaterialOddsChangePts ?? 10;
  const sustainedTopMultiple = limits.repeatSustainedTopAvgMultiple ?? 15;
  const recentPicks = await loadRecentPicks(cooldownDays, dateKey);

  const storyCount = limits.topDailyStories ?? 5;
  const maxPerCategory = limits.maxStoriesPerCategory ?? 2;
  const selectedStories = selectTopDailyStories(polyScored.ranked, kalshiScored.ranked, {
    count: storyCount,
    maxPerCategory,
    recentPicks,
    materialChangePts,
    sustainedTopMultiple
  });

  // Load Kalshi's full series catalog once if any of our 5 stories came from Polymarket
  let kalshiSeriesCatalog = [];
  if (limits.crossPlatformMatch !== false && selectedStories.some(s => s.platform === 'Polymarket')) {
    kalshiSeriesCatalog = await fetchKalshiSeriesCatalog(kalshiWorkingBase);
  }

  // Enrich all 5 stories with:
  //   1. All active options/outcomes in the primary event (for charts & full context)
  //   2. High-confidence equivalent market on the opposite platform + all its options
  const topStories = [];
  for (const story of selectedStories) {
    const allOptions = await fetchAllOptionsForEvent(story, {
      polyMarkets,
      kalshiMarkets,
      kalshiWorkingBase,
      categories: config.categories
    });

    const crossPlatformMatch = limits.crossPlatformMatch !== false
      ? await findCrossPlatformMatch(story, {
          polyMarkets,
          kalshiMarkets,
          kalshiSeriesCatalog,
          kalshiWorkingBase,
          categories: config.categories
        })
      : { found: false, searchedPlatform: story.platform === 'Polymarket' ? 'Kalshi' : 'Polymarket', note: 'Cross-platform matching disabled.' };

    if (crossPlatformMatch.found) {
      crossPlatformMatch.allOptions = await fetchAllOptionsForEvent(crossPlatformMatch, {
        polyMarkets,
        kalshiMarkets,
        kalshiWorkingBase,
        categories: config.categories
      });
    }

    topStories.push({
      ...story,
      allOptions,
      crossPlatformMatch
    });
  }

  const report = {
    agentId: 'market-scanner',
    agentName: 'Market Scanner',
    dateET: dateKey,
    generatedAtISO: now.toISOString(),
    generatedAtET: prettyTime,
    dailyArticleTarget: storyCount,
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
    topStories,
    // Keep topOverall alias for backward compatibility with downstream readers
    topOverall: topStories
  };

  const markdown = buildMarkdownReport(report);

  if (writeFiles) {
    await fs.mkdir(HISTORY_DIR, { recursive: true });
    await fs.writeFile(path.join(REPORTS_DIR, 'latest.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
    await fs.writeFile(path.join(REPORTS_DIR, 'latest.md'), markdown, 'utf8');
    await fs.writeFile(path.join(HISTORY_DIR, `${dateKey}.md`), markdown, 'utf8');
    await saveRecentPicks(recentPicks, topStories, dateKey, cooldownDays);
    await pruneOldHistory(limits.historyRetentionDays ?? 30);
  }

  return { report, markdown };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMarketScan({ writeFiles: true })
    .then(({ report }) => {
      const matchedCount = report.topStories.filter(s => s.crossPlatformMatch?.found).length;
      console.log(`Market Scanner complete for ${report.dateET} (${report.generatedAtET})`);
      console.log(`- Polymarket: ${report.baselines.polymarket.totalMarketsScanned} markets scanned`);
      console.log(`- Kalshi: ${report.baselines.kalshi.totalMarketsScanned} markets scanned`);
      console.log(`- Selected ${report.topStories.length} morning article leads (${matchedCount}/${report.topStories.length} matched on the opposite platform)`);
      if (report.warnings.length) {
        console.warn('Warnings:', report.warnings.join(' | '));
      }
    })
    .catch(err => {
      console.error('Market Scanner failed:', err);
      process.exit(1);
    });
}
