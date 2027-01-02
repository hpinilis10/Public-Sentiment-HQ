/**
 * Graph Agent (graph-agent) — Interactive Multi-Outcome Polymarket & Kalshi Chart Engine
 *
 * Reads Market Scanner's daily Top 5 markets (`reports/market-scanner/latest.json`),
 * pulls live multi-outcome price histories across 24H, 7D, and 30D from Polymarket and Kalshi
 * (no API keys required), and builds standalone interactive HTML charts ready to embed in WordPress:
 *
 * Each interactive chart includes 3 toggleable views:
 *   1. "Top Mover: Polymarket vs. Kalshi" — compares Polymarket & Kalshi live odds for the
 *      specific option driving the story (e.g., Seattle Seahawks in Pro Football Champion).
 *   2. "Polymarket (All Options)" — shows Polymarket's live odds for the Top Mover AND every
 *      other active team, movie, candidate, or outcome in that market.
 *   3. "Kalshi (All Options)" — shows Kalshi's live odds for the Top Mover AND every other
 *      active team, movie, candidate, or outcome in that market.
 *
 * Outputs (overwritten fresh each morning):
 *   - reports/graph-agent/charts/story-1-embed.html .. story-5-embed.html
 *   - reports/graph-agent/index.html (live interactive preview gallery with 1-click WordPress embed copy)
 *   - reports/graph-agent/latest.json
 *   - reports/graph-agent/latest.md
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createExchangeFetcher, parseJsonArray, safeNum, sleep, hasSameOutcomeWording } from '../market-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MARKET_SCANNER_LATEST = path.join(REPO_ROOT, 'reports', 'market-scanner', 'latest.json');
const REPORTS_DIR = path.join(REPO_ROOT, 'reports', 'graph-agent');
const CHARTS_DIR = path.join(REPORTS_DIR, 'charts');
const PAGES_BASE_URL = 'https://hpinilis10.github.io/Public-Sentiment-HQ';
const LIVE_ODDS_FEED_URL = process.env.LIVE_ODDS_FEED_URL || 'https://pshq-live-odds.publicsentimentnews.workers.dev';

const POLYMARKET_GAMMA_BASE = 'https://gamma-api.polymarket.com';
const POLYMARKET_DATA_BASE = 'https://data-api.polymarket.com';
const KALSHI_BASES = [
  'https://api.elections.kalshi.com/trade-api/v2',
  'https://external-api.kalshi.com/trade-api/v2'
];
const fetchJson = createExchangeFetcher('Public-Sentiment-HQ-GraphAgent/2.0');

const MAX_OUTCOMES_PER_EVENT = 40;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;

  async function runOne() {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runOne());
  await Promise.all(workers);
  return results;
}

/**
 * Downsample a time series while keeping endpoints and local min/max peaks intact.
 */
function downsampleSeries(points, maxPoints = 96) {
  if (!Array.isArray(points) || points.length <= maxPoints) return points || [];
  const bucketCount = Math.max(8, Math.floor((maxPoints - 2) / 2));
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

function computeSeriesDelta(pts) {
  if (!pts || pts.length < 2) return null;
  return Number(((pts[pts.length - 1].p - pts[0].p) * 100).toFixed(1));
}

// ---------------------------------------------------------------------------
// Polymarket Multi-Outcome Event Fetcher
// ---------------------------------------------------------------------------

async function fetchPolymarketTokenTimeframes(tokenId) {
  const timeframes = {};
  const intervals = [
    { key: '24h', param: '1d' },
    { key: '7d', param: '1w' },
    { key: '30d', param: '1m' }
  ];
  for (const { key, param } of intervals) {
    try {
      const data = await fetchJson(
        `${POLYMARKET_DATA_BASE}/v2/prices-history?tokenId=${encodeURIComponent(tokenId)}&interval=${param}`,
        18000,
        3
      );
      const pts = cleanPoints((data?.data || []).map(d => ({ t: d.timestamp, p: d.price })));
      timeframes[key] = downsampleSeries(pts, 96);
    } catch {
      timeframes[key] = [];
    }
    await sleep(60);
  }
  return timeframes;
}

async function fetchPolymarketEventData(marketInfo) {
  const event = await fetchJson(`${POLYMARKET_GAMMA_BASE}/events/${encodeURIComponent(marketInfo.eventId)}`);
  const rawMarkets = Array.isArray(event?.markets) ? event.markets : [];
  const activeMarkets = rawMarkets.filter(m => !m.closed && m.active !== false);
  const eventUrl = event?.slug
    ? `https://polymarket.com/event/${event.slug}`
    : (marketInfo.url || 'https://polymarket.com');

  const driverMarketId = String(marketInfo.marketId);

  // Case A: Single binary market (Yes / No)
  if (activeMarkets.length === 1) {
    const m = activeMarkets[0];
    const outcomes = parseJsonArray(m.outcomes);
    const prices = parseJsonArray(m.outcomePrices).map(p => safeNum(p, NaN));
    const tokens = parseJsonArray(m.clobTokenIds);
    const yesLabel = outcomes[0] || marketInfo.outcomeLabel || 'Yes';
    const noLabel = outcomes[1] || 'No';

    const yesTf = tokens[0] ? await fetchPolymarketTokenTimeframes(tokens[0]) : { '24h': [], '7d': [], '30d': [] };
    const noTf = {};
    for (const k of ['24h', '7d', '30d']) {
      noTf[k] = (yesTf[k] || []).map(pt => ({ t: pt.t, p: Number(Math.max(0, Math.min(1, 1 - pt.p)).toFixed(4)) }));
    }

    const latestYes = yesTf['24h']?.at(-1)?.p ?? yesTf['7d']?.at(-1)?.p ?? prices[0] ?? marketInfo.yesProb;
    const latestNo = Number(Math.max(0, Math.min(1, 1 - latestYes)).toFixed(4));

    return {
      platform: 'Polymarket',
      eventId: String(marketInfo.eventId),
      eventTitle: event?.title || marketInfo.eventTitle,
      url: eventUrl,
      volume24h: safeNum(marketInfo.volume24h, safeNum(event?.volume24hr, 0)),
      volume24hUnit: 'usd',
      driverOutcomeId: String(m.id || driverMarketId),
      outcomes: [
        {
          id: String(m.id || driverMarketId),
          label: yesLabel,
          isDriver: true,
          tokenId: tokens[0],
          currentProb: Number(latestYes.toFixed(4)),
          delta24hPts: computeSeriesDelta(yesTf['24h']) ?? (Number.isFinite(marketInfo.delta24hPts) ? Number(marketInfo.delta24hPts.toFixed(1)) : null),
          volume24h: safeNum(m.volume24hr, 0),
          timeframes: yesTf
        },
        {
          id: `${m.id || driverMarketId}-no`,
          label: noLabel,
          isDriver: false,
          tokenId: tokens[1],
          currentProb: latestNo,
          delta24hPts: computeSeriesDelta(noTf['24h']),
          volume24h: safeNum(m.volume24hr, 0),
          timeframes: noTf
        }
      ]
    };
  }

  // Case B: Multi-outcome event (teams, movies, candidates, rate tiers, valuation tiers, etc.)
  const normalized = [];
  for (const m of activeMarkets) {
    const id = String(m.id || m.conditionId || '');
    const tokens = parseJsonArray(m.clobTokenIds);
    const yesTokenId = tokens[0];
    if (!id || !yesTokenId) continue;

    const outcomes = parseJsonArray(m.outcomes);
    const prices = parseJsonArray(m.outcomePrices).map(p => safeNum(p, NaN));
    let prob = Number.isFinite(prices[0]) ? prices[0] : safeNum(m.lastTradePrice, NaN);
    if (!Number.isFinite(prob)) {
      const bid = safeNum(m.bestBid, NaN);
      const ask = safeNum(m.bestAsk, NaN);
      if (Number.isFinite(bid) && Number.isFinite(ask)) prob = (bid + ask) / 2;
    }
    if (!Number.isFinite(prob)) prob = 0;

    const label = String(m.groupItemTitle || (outcomes[0] && outcomes[0] !== 'Yes' ? outcomes[0] : m.question) || id).trim();
    const isDriver = id === driverMarketId;
    const rawDelta = m.oneDayPriceChange !== undefined && m.oneDayPriceChange !== null
      ? Number((safeNum(m.oneDayPriceChange, NaN) * 100).toFixed(1))
      : null;

    normalized.push({
      id,
      tokenId: String(yesTokenId),
      label,
      isDriver,
      currentProb: Number(prob.toFixed(4)),
      fallbackDelta24hPts: Number.isFinite(rawDelta) ? rawDelta : null,
      volume24h: safeNum(m.volume24hr, 0)
    });
  }

  // Ensure driver is always present even if filtered, and sort by live odds descending
  normalized.sort((a, b) => b.currentProb - a.currentProb);
  const capped = [];
  const driverObj = normalized.find(o => o.isDriver);
  for (const item of normalized) {
    if (capped.length < MAX_OUTCOMES_PER_EVENT) {
      capped.push(item);
    }
  }
  if (driverObj && !capped.some(o => o.id === driverObj.id)) {
    capped[capped.length - 1] = driverObj;
  }

  const enriched = await runWithConcurrency(capped, 5, async item => {
    const timeframes = await fetchPolymarketTokenTimeframes(item.tokenId);
    const latestPt = timeframes['24h']?.at(-1) || timeframes['7d']?.at(-1) || timeframes['30d']?.at(-1);
    const currentProb = Number.isFinite(latestPt?.p) ? latestPt.p : item.currentProb;
    const delta24hPts = computeSeriesDelta(timeframes['24h']) ?? item.fallbackDelta24hPts;
    return {
      id: item.id,
      label: item.label,
      isDriver: item.isDriver,
      currentProb: Number(currentProb.toFixed(4)),
      delta24hPts,
      volume24h: item.volume24h,
      timeframes
    };
  });

  enriched.sort((a, b) => b.currentProb - a.currentProb);

  return {
    platform: 'Polymarket',
    eventId: String(marketInfo.eventId),
    eventTitle: event?.title || marketInfo.eventTitle,
    url: eventUrl,
    volume24h: safeNum(marketInfo.volume24h, safeNum(event?.volume24hr, 0)),
    volume24hUnit: 'usd',
    driverOutcomeId: driverObj ? driverObj.id : (enriched[0]?.id || driverMarketId),
    outcomes: enriched
  };
}

// ---------------------------------------------------------------------------
// Kalshi Multi-Outcome Event Fetcher (Uses Batch Candlesticks Endpoint!)
// ---------------------------------------------------------------------------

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

function extractKalshiMarketProb(m) {
  const last = m.last_price_dollars !== undefined ? safeNum(m.last_price_dollars) : safeNum(m.last_price) / 100;
  if (Number.isFinite(last) && last > 0 && last <= 1) return last;
  const bid = m.yes_bid_dollars !== undefined ? safeNum(m.yes_bid_dollars) : safeNum(m.yes_bid) / 100;
  const ask = m.yes_ask_dollars !== undefined ? safeNum(m.yes_ask_dollars) : safeNum(m.yes_ask) / 100;
  if (Number.isFinite(bid) && Number.isFinite(ask) && (bid > 0 || ask > 0)) return (bid + ask) / 2;
  return 0;
}

function extractKalshiPrevProb(m) {
  const prev = m.previous_price_dollars !== undefined ? safeNum(m.previous_price_dollars) : safeNum(m.previous_price) / 100;
  if (Number.isFinite(prev) && prev > 0 && prev <= 1) return prev;
  const bid = m.previous_yes_bid_dollars !== undefined ? safeNum(m.previous_yes_bid_dollars) : safeNum(m.previous_yes_bid) / 100;
  const ask = m.previous_yes_ask_dollars !== undefined ? safeNum(m.previous_yes_ask_dollars) : safeNum(m.previous_yes_ask) / 100;
  if (Number.isFinite(bid) && Number.isFinite(ask) && (bid > 0 || ask > 0)) return (bid + ask) / 2;
  return NaN;
}

async function fetchKalshiEventWithBase(eventId) {
  let lastErr = null;
  for (const base of KALSHI_BASES) {
    try {
      const data = await fetchJson(
        `${base}/events/${encodeURIComponent(eventId)}?with_nested_markets=true`,
        18000,
        2
      );
      if (data?.event) return { base, event: data.event, markets: data.event.markets || data.markets || [] };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to fetch Kalshi event ${eventId}`);
}

async function fetchKalshiBatchCandlesticks(base, tickers, startTs, endTs, periodInterval) {
  const byTicker = new Map();
  const chunkSize = 15;

  for (let i = 0; i < tickers.length; i += chunkSize) {
    const chunk = tickers.slice(i, i + chunkSize);
    const url = `${base}/markets/candlesticks?market_tickers=${encodeURIComponent(chunk.join(','))}&start_ts=${startTs}&end_ts=${endTs}&period_interval=${periodInterval}`;
    try {
      const data = await fetchJson(url, 20000, 3);
      for (const m of data?.markets || []) {
        const ticker = m.market_ticker || m.ticker;
        if (!ticker) continue;
        const pts = cleanPoints(
          (m.candlesticks || []).map(c => ({
            t: c.end_period_ts,
            p: extractKalshiCandleProb(c)
          }))
        );
        byTicker.set(ticker, downsampleSeries(pts, 96));
      }
    } catch {
      // Fallback: leave missing tickers empty for this window
    }
    if (i + chunkSize < tickers.length) await sleep(120);
  }
  return byTicker;
}

async function fetchKalshiEventData(marketInfo) {
  const { base, event, markets } = await fetchKalshiEventWithBase(marketInfo.eventId);
  const seriesTicker = event?.series_ticker || '';
  const eventUrl = seriesTicker
    ? `https://kalshi.com/markets/${seriesTicker.toLowerCase()}`
    : (marketInfo.url || 'https://kalshi.com');

  const activeMarkets = (markets || []).filter(m => {
    const st = String(m.status || '').toLowerCase();
    return !st || ['active', 'open'].includes(st);
  });

  const driverTicker = String(marketInfo.marketId);
  const normalized = [];

  for (const m of activeMarkets) {
    const ticker = String(m.ticker || '');
    if (!ticker) continue;
    const prob = extractKalshiMarketProb(m);
    const prevProb = extractKalshiPrevProb(m);
    const fallbackDelta = Number.isFinite(prevProb) && prevProb > 0
      ? Number(((prob - prevProb) * 100).toFixed(1))
      : null;

    const label = String(m.yes_sub_title || m.subtitle || m.title || ticker).trim();
    normalized.push({
      id: ticker,
      label,
      isDriver: ticker === driverTicker,
      currentProb: Number(prob.toFixed(4)),
      fallbackDelta24hPts: fallbackDelta,
      volume24h: safeNum(m.volume_24h_fp, safeNum(m.volume_24h, 0))
    });
  }

  normalized.sort((a, b) => b.currentProb - a.currentProb);
  const capped = normalized.slice(0, MAX_OUTCOMES_PER_EVENT);
  const driverObj = normalized.find(o => o.isDriver);
  if (driverObj && !capped.some(o => o.id === driverObj.id)) {
    capped[capped.length - 1] = driverObj;
  }

  const tickers = capped.map(o => o.id);
  const nowSec = Math.floor(Date.now() / 1000);

  const [tf24hMap, tf7dMap, tf30dMap] = await Promise.all([
    fetchKalshiBatchCandlesticks(base, tickers, nowSec - 24 * 3600, nowSec, 60),
    fetchKalshiBatchCandlesticks(base, tickers, nowSec - 7 * 86400, nowSec, 60),
    fetchKalshiBatchCandlesticks(base, tickers, nowSec - 30 * 86400, nowSec, 1440)
  ]);

  let outcomes = capped.map(item => {
    const timeframes = {
      '24h': tf24hMap.get(item.id) || [],
      '7d': tf7dMap.get(item.id) || [],
      '30d': tf30dMap.get(item.id) || []
    };
    const latestPt = timeframes['24h']?.at(-1) || timeframes['7d']?.at(-1) || timeframes['30d']?.at(-1);
    const currentProb = Number.isFinite(latestPt?.p) ? latestPt.p : item.currentProb;
    const delta24hPts = computeSeriesDelta(timeframes['24h']) ?? item.fallbackDelta24hPts;
    return {
      id: item.id,
      label: item.label,
      isDriver: item.isDriver,
      currentProb: Number(currentProb.toFixed(4)),
      delta24hPts,
      volume24h: item.volume24h,
      timeframes
    };
  });

  // If Kalshi event only has 1 binary Yes/No market, also provide the No side so all options are visible
  if (outcomes.length === 1) {
    const yesOut = outcomes[0];
    const noTf = {};
    for (const k of ['24h', '7d', '30d']) {
      noTf[k] = (yesOut.timeframes[k] || []).map(pt => ({ t: pt.t, p: Number(Math.max(0, Math.min(1, 1 - pt.p)).toFixed(4)) }));
    }
    outcomes.push({
      id: `${yesOut.id}-no`,
      label: 'No',
      isDriver: false,
      currentProb: Number(Math.max(0, Math.min(1, 1 - yesOut.currentProb)).toFixed(4)),
      delta24hPts: computeSeriesDelta(noTf['24h']),
      volume24h: yesOut.volume24h,
      timeframes: noTf
    });
  }

  outcomes.sort((a, b) => b.currentProb - a.currentProb);

  return {
    platform: 'Kalshi',
    eventId: String(marketInfo.eventId),
    seriesTicker: String(seriesTicker),
    eventTitle: event?.title || marketInfo.eventTitle,
    url: eventUrl,
    volume24h: safeNum(marketInfo.volume24h, 0),
    volume24hUnit: 'contracts',
    driverOutcomeId: driverObj ? driverObj.id : (outcomes[0]?.id || driverTicker),
    outcomes
  };
}

function chooseDefaultTimeframe(driverOutcome) {
  if (!driverOutcome) return '7d';
  const pts7d = driverOutcome.timeframes?.['7d'] || [];
  const pts30d = driverOutcome.timeframes?.['30d'] || [];
  const pts24h = driverOutcome.timeframes?.['24h'] || [];
  if (pts7d.length >= 6) {
    const span = pts7d[pts7d.length - 1].t - pts7d[0].t;
    if (span >= 36 * 3600) return '7d';
  }
  if (pts30d.length >= 6) return '30d';
  if (pts24h.length >= 2) return '24h';
  return '7d';
}

// ---------------------------------------------------------------------------
// Interactive 3-View Multi-Outcome WordPress Embed Builder
// ---------------------------------------------------------------------------

function formatClearTitle(story) {
  let t = String(story.eventTitle || story.question || 'Market Chart').trim();
  const ticker = String(story.marketId || story.eventId || '').toUpperCase();

  if (/^Pro Football Champion$/i.test(t)) {
    return '2027 Pro Football Champion (Super Bowl)';
  }
  if (/^Fed Decision in January\??$/i.test(t)) {
    return 'Federal Reserve Interest Rate Decision (January 2027)';
  }
  if (/^Highest grossing movie in 2026\??$/i.test(t)) {
    return 'Highest-Grossing Movie of 2026';
  }
  if (/vs\.?/i.test(t) && ticker.includes('NFL') && !/^NFL:/i.test(t)) {
    t = 'NFL: ' + t;
  }
  if (/^Future:\s*Highest daily view count/i.test(t)) {
    t = t.replace(/^Future:\s*Highest daily view count/i, 'Artist Future — Highest Daily View Count');
  }
  return t;
}

function buildInteractiveEmbedHtml({ story, storyIndex, polyData, kalshiData, defaultTimeframe, generatedAtET }) {
  const polyDriver = polyData?.outcomes?.find(o => o.isDriver) || polyData?.outcomes?.[0] || null;
  const kalshiDriver = kalshiData?.outcomes?.find(o => o.isDriver) || kalshiData?.outcomes?.[0] || null;
  const primaryPlatform = story.platform;
  const clearTitle = formatClearTitle(story);

  const payload = {
    storyIndex: storyIndex + 1,
    title: clearTitle,
    driverLabel: story.outcomeLabel && story.outcomeLabel.toLowerCase() !== 'yes'
      ? story.outcomeLabel
      : (story.question || 'Yes'),
    category: story.category?.label || 'Markets',
    primaryPlatform,
    signalType: story.signalType || 'Top Mover',
    defaultTimeframe,
    updatedET: generatedAtET,
    polymarket: polyData ? {
      eventId: polyData.eventId,
      eventTitle: polyData.eventTitle,
      url: polyData.url,
      volumeLabel: formatVolume(polyData.volume24h, 'usd'),
      driverOutcomeId: polyData.driverOutcomeId,
      driverLabel: polyDriver?.label || story.outcomeLabel,
      outcomes: polyData.outcomes
    } : null,
    kalshi: kalshiData ? {
      eventId: kalshiData.eventId,
      eventTitle: kalshiData.eventTitle,
      url: kalshiData.url,
      volumeLabel: formatVolume(kalshiData.volume24h, 'contracts'),
      driverOutcomeId: kalshiData.driverOutcomeId,
      driverLabel: kalshiDriver?.label || story.outcomeLabel,
      outcomes: kalshiData.outcomes
    } : null
  };

  return renderMarketEmbed(payload);
}

export function renderMarketEmbed(payload) {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const accentColor = '#253C36';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(payload.title)} — Interactive Market Chart | Public Sentiment HQ</title>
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
    border-top: 4px solid ${accentColor};
    border-radius: 14px;
    padding: 18px 20px 14px;
    max-width: 860px;
    margin: 0 auto;
    box-shadow: 0 2px 12px rgba(15, 23, 42, 0.05);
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
    letter-spacing: 0.35px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .pshq-pill-cat { background: #F1F5F9; color: #334155; text-transform: uppercase; }
  .pshq-pill-driver { background: #FEF3C7; color: #92400E; border: 1px solid #FDE68A; }
  .pshq-pill-poly { background: #EFF6FF; color: #1D4ED8; border: 1px solid #BFDBFE; }
  .pshq-pill-kalshi { background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; }
  .pshq-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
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
  .pshq-kpis { display: flex; gap: 18px; align-items: flex-start; flex-wrap: wrap; }
  .pshq-kpi { text-align: right; min-width: 96px; }
  .pshq-kpi-label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: #64748B; }
  .pshq-prob { font-size: 26px; font-weight: 800; line-height: 1.1; margin-top: 2px; }
  .pshq-delta { font-size: 12px; font-weight: 700; margin-top: 2px; }
  .pshq-delta.up { color: #059669; }
  .pshq-delta.down { color: #DC2626; }
  .pshq-delta.flat { color: #64748B; }

  .pshq-controls {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid #F1F5F9;
  }
  .pshq-mode-tabs {
    display: inline-flex;
    background: #F1F5F9;
    padding: 3px;
    border-radius: 10px;
    gap: 3px;
    flex-wrap: wrap;
  }
  .pshq-mode-btn {
    border: none;
    background: transparent;
    color: #475569;
    font-size: 12px;
    font-weight: 700;
    padding: 6px 12px;
    border-radius: 7px;
    cursor: pointer;
    transition: all 0.15s ease;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .pshq-mode-btn:hover:not(.disabled) { color: #0F172A; }
  .pshq-mode-btn.active { background: #FFFFFF; color: #0F172A; box-shadow: 0 1px 4px rgba(15, 23, 42, 0.12); }
  .pshq-mode-btn.disabled { opacity: 0.5; }
  .pshq-count {
    font-size: 10.5px;
    font-weight: 700;
    background: #E2E8F0;
    color: #475569;
    padding: 1px 6px;
    border-radius: 999px;
  }
  .pshq-mode-btn.active .pshq-count { background: #EFF6FF; color: #1D4ED8; }

  .pshq-tf-tabs { display: inline-flex; background: #F1F5F9; padding: 3px; border-radius: 8px; gap: 2px; }
  .pshq-tf-btn {
    border: none;
    background: transparent;
    color: #475569;
    font-size: 11.5px;
    font-weight: 700;
    padding: 5px 10px;
    border-radius: 6px;
    cursor: pointer;
  }
  .pshq-tf-btn.active { background: #FFFFFF; color: #0F172A; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1); }

  .pshq-subbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 8px;
    font-size: 12px;
    color: #475569;
  }
  .pshq-legend { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
  .pshq-legend-item { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; color: #1E293B; }

  .pshq-chart-wrap { position: relative; width: 100%; min-height: 245px; }
  .pshq-chart-wrap svg { width: 100%; height: auto; display: block; overflow: visible; }
  .pshq-empty {
    background: #F8FAFC;
    border: 1.5px dashed #CBD5E1;
    border-radius: 12px;
    padding: 46px 20px;
    text-align: center;
    color: #475569;
  }
  .pshq-empty h3 { font-size: 15px; color: #0F172A; margin-bottom: 6px; }
  .pshq-empty p { font-size: 13px; margin-bottom: 14px; }
  .pshq-switch-btn {
    border: none;
    background: #2563EB;
    color: #FFFFFF;
    font-size: 12.5px;
    font-weight: 700;
    padding: 7px 14px;
    border-radius: 8px;
    cursor: pointer;
  }
  .pshq-switch-btn:hover { background: #1D4ED8; }

  .pshq-tooltip {
    position: absolute;
    pointer-events: none;
    background: rgba(15, 23, 42, 0.95);
    color: #FFFFFF;
    padding: 8px 11px;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.45;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.25);
    display: none;
    white-space: nowrap;
    z-index: 20;
  }
  .pshq-tooltip-time { font-size: 11px; color: #CBD5E1; margin-bottom: 3px; border-bottom: 1px solid rgba(255,255,255,0.12); padding-bottom: 3px; }

  .pshq-options-panel {
    margin-top: 12px;
    border-top: 1px solid #E2E8F0;
    padding-top: 10px;
    display: none;
  }
  .pshq-options-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .pshq-options-title { font-size: 12px; font-weight: 700; color: #334155; }
  .pshq-options-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .pshq-search {
    border: 1px solid #CBD5E1;
    border-radius: 7px;
    padding: 4px 9px;
    font-size: 12px;
    color: #0F172A;
    width: 150px;
    outline: none;
  }
  .pshq-search:focus { border-color: #2563EB; }
  .pshq-mini-btn {
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    color: #334155;
    font-size: 11px;
    font-weight: 700;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
  }
  .pshq-mini-btn:hover { background: #F1F5F9; }
  .pshq-mini-btn.active { background: #0F172A; color: #FFFFFF; border-color: #0F172A; }

  .pshq-options-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
    gap: 6px;
    max-height: 148px;
    overflow-y: auto;
    padding-right: 3px;
  }
  .pshq-opt-chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 9px;
    border-radius: 8px;
    border: 1.2px solid #E2E8F0;
    background: #F8FAFC;
    cursor: pointer;
    font-size: 12px;
    text-align: left;
    transition: all 0.12s ease;
    width: 100%;
  }
  .pshq-opt-chip:hover { border-color: #94A3B8; background: #FFFFFF; }
  .pshq-opt-chip.selected { background: #FFFFFF; border-color: #94A3B8; box-shadow: 0 1px 3px rgba(15,23,42,0.06); }
  .pshq-opt-left { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .pshq-opt-swatch {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex-shrink: 0;
    border: 2px solid #CBD5E1;
    background: transparent;
  }
  .pshq-opt-name {
    font-weight: 600;
    color: #1E293B;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pshq-opt-star { color: #D97706; font-size: 11px; margin-right: 2px; }
  .pshq-opt-right { display: flex; flex-direction: column; align-items: flex-end; flex-shrink: 0; }
  .pshq-opt-prob { font-weight: 800; color: #0F172A; font-size: 12px; line-height: 1.1; }
  .pshq-opt-delta { font-size: 10px; font-weight: 700; line-height: 1.2; }
  .pshq-opt-delta.up { color: #059669; }
  .pshq-opt-delta.down { color: #DC2626; }
  .pshq-opt-delta.flat { color: #94A3B8; }

  .pshq-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    border-top: 1px solid #F1F5F9;
    margin-top: 12px;
    padding-top: 10px;
    font-size: 11.5px;
    color: #64748B;
  }
  .pshq-links { display: flex; gap: 12px; flex-wrap: wrap; }
  .pshq-links a { color: #2563EB; text-decoration: none; font-weight: 700; }
  .pshq-links a:hover { text-decoration: underline; }
  .pshq-live-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 700;
    color: #059669;
    background: #ECFDF5;
    border: 1px solid #A7F3D0;
    padding: 2px 8px;
    border-radius: 999px;
  }
  .pshq-live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #10B981;
    animation: pshq-pulse 1.8s infinite;
  }
  @keyframes pshq-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
  .pshq-refresh-btn {
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    color: #334155;
    font-size: 11px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 6px;
    cursor: pointer;
    margin-left: 6px;
  }
  .pshq-refresh-btn:hover { background: #F1F5F9; }
  .pshq-calc {
    margin-top: 12px;
    padding: 12px 14px;
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 10px;
  }
  .pshq-calc-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }
  .pshq-calc-title {
    font-size: 12.5px;
    font-weight: 700;
    color: #0F172A;
  }
  .pshq-calc-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-bottom: 10px;
  }
  .pshq-bet-wrap {
    display: inline-flex;
    align-items: center;
    background: #FFFFFF;
    border: 1px solid #CBD5E1;
    border-radius: 7px;
    padding: 0 8px;
    height: 32px;
  }
  .pshq-bet-wrap span {
    font-size: 12.5px;
    font-weight: 700;
    color: #64748B;
    margin-right: 3px;
  }
  .pshq-bet-input {
    width: 68px;
    border: none;
    outline: none;
    font-size: 13px;
    font-weight: 700;
    color: #0F172A;
    background: transparent;
  }
  .pshq-calc-select {
    flex: 1 1 200px;
    height: 32px;
    border: 1px solid #CBD5E1;
    border-radius: 7px;
    padding: 0 8px;
    font-size: 12.5px;
    font-weight: 600;
    color: #0F172A;
    background: #FFFFFF;
  }
  .pshq-side-toggle {
    display: inline-flex;
    background: #E2E8F0;
    border-radius: 7px;
    padding: 2px;
    gap: 2px;
  }
  .pshq-side-btn {
    border: none;
    background: transparent;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 700;
    color: #475569;
    border-radius: 5px;
    cursor: pointer;
  }
  .pshq-side-btn.active[data-side="yes"] {
    background: #059669;
    color: #FFFFFF;
  }
  .pshq-side-btn.active[data-side="no"] {
    background: #E11D48;
    color: #FFFFFF;
  }
  .pshq-payout-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 8px;
  }
  .pshq-payout-card {
    background: #FFFFFF;
    border: 1px solid #E2E8F0;
    border-radius: 8px;
    padding: 9px 11px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .pshq-payout-card.poly { border-left: 3px solid #2563EB; }
  .pshq-payout-card.kalshi { border-left: 3px solid #059669; }
  .pshq-payout-plat {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: #475569;
  }
  .pshq-payout-odds {
    font-size: 11.5px;
    color: #64748B;
    margin-top: 2px;
  }
  .pshq-payout-win {
    text-align: right;
  }
  .pshq-payout-total {
    font-size: 15px;
    font-weight: 800;
    color: #0F172A;
  }
  .pshq-payout-profit {
    font-size: 11.5px;
    font-weight: 700;
    color: #059669;
  }
  .pshq-payout-na {
    font-size: 12px;
    color: #94A3B8;
    font-style: italic;
  }
  /* Public Sentiment editorial chart system v2. */
  .pshq-card { max-width: none; border: 1px solid #D7DEDA; border-top: 3px solid #253C36; border-radius: 3px; box-shadow: none; padding: 17px 18px 13px; }
  .pshq-brand { color:#253C36; font-size:10px; letter-spacing:1.1px; }
  .pshq-eyebrow { margin-bottom: 12px; }
  .pshq-pill-cat { background:transparent; color:#53625C; padding:0; }
  .pshq-title { font-family:Georgia, 'Times New Roman', serif; font-size:23px; font-weight:600; line-height:1.24; }
  .pshq-header > div:first-child { flex:1 1 240px; min-width:0; }
  .pshq-kpis { gap:16px; flex:1 1 190px; justify-content:flex-end; }
  .pshq-kpi { text-align:left; min-width:0; max-width:100%; }
  .pshq-kpi-label { font-size:11px; text-transform:none; letter-spacing:0; overflow-wrap:anywhere; }
  .pshq-prob { font-size:32px; font-variant-numeric:tabular-nums; }
  .pshq-sub { font-size:12px; color:#52625B; line-height:1.4; }
  .pshq-controls { gap:8px; border-bottom:1px solid #DCE2DE; }
  .pshq-mode-tabs, .pshq-tf-tabs { background: #F3F5F3; border-radius:4px; }
  .pshq-mode-btn, .pshq-tf-btn { border-radius:3px; min-height:32px; }
  .pshq-mode-btn.active, .pshq-tf-btn.active { color:#fff; background:#253C36; box-shadow:none; }
  .pshq-mode-btn.active .pshq-count { background:#F3F5F3; color:#253C36; }
  .pshq-chart-wrap { min-height: 220px; }
  .pshq-note { font-size:11.5px; line-height:1.45; color:#52625B; margin-top:8px; }
  .pshq-calc[hidden] { display:none !important; }
  .pshq-tooltip { max-width: calc(100% - 8px); white-space: normal; overflow-wrap:anywhere; }
  .pshq-live-pill { color:#52625B; background:#F3F5F3; border-color:#D7DEDA; }
  .pshq-live-dot { display:none; }
  .pshq-links a { color:#286455; font-weight:600; }
  button:focus-visible, a:focus-visible { outline:2px solid #286455; outline-offset:2px; }
  @media(max-width:520px) {
    body { padding:2px; }
    .pshq-card { padding:12px 10px 10px; }
    .pshq-title { font-size:20px; }
    .pshq-header { gap:10px; }
    .pshq-kpis { flex:1 1 100%; justify-content:flex-start; }
    .pshq-prob { font-size:28px; }
    .pshq-mode-tabs { width:100%; }
    .pshq-mode-btn { flex:1 1 auto; padding:5px 7px; font-size:11px; }
    .pshq-legend { gap:6px 10px; }
    .pshq-options-grid { grid-template-columns:repeat(auto-fill,minmax(135px,1fr)); }
  }
</style>
</head>
<body>
<div class="pshq-card" id="pshq-widget">
  <div class="pshq-eyebrow">
    <div class="pshq-pills" id="pshq-pills"></div>
    <div class="pshq-brand">PUBLIC SENTIMENT INTELLIGENCE</div>
  </div>

  <div class="pshq-header">
    <div>
      <div class="pshq-title" id="pshq-title"></div>
      <div class="pshq-sub" id="pshq-sub"></div>
    </div>
    <div class="pshq-kpis" id="pshq-kpis"></div>
  </div>

  <div class="pshq-controls">
    <div class="pshq-mode-tabs" id="pshq-mode-tabs">
      <button class="pshq-mode-btn active" data-mode="compare" id="btn-mode-compare">Market outlook</button>
      <button class="pshq-mode-btn" data-mode="polymarket" id="btn-mode-poly">Polymarket <span class="pshq-count" id="count-poly"></span></button>
      <button class="pshq-mode-btn" data-mode="kalshi" id="btn-mode-kalshi">Kalshi <span class="pshq-count" id="count-kalshi"></span></button>
    </div>
    <div class="pshq-tf-tabs" id="pshq-tf-tabs">
      <button class="pshq-tf-btn" data-tf="24h">24H</button>
      <button class="pshq-tf-btn" data-tf="7d">7D</button>
      <button class="pshq-tf-btn" data-tf="30d">30D</button>
    </div>
  </div>

  <div class="pshq-subbar" id="pshq-subbar"></div>

  <div class="pshq-chart-wrap" id="pshq-chart-wrap">
    <svg id="pshq-svg" viewBox="0 0 800 265" role="img" aria-label="Historical market-implied probability, 0 to 100 percent"></svg>
    <div class="pshq-empty" id="pshq-empty" style="display:none"></div>
    <div class="pshq-tooltip" id="pshq-tooltip"></div>
  </div>

  <div class="pshq-options-panel" id="pshq-options-panel">
    <div class="pshq-options-head">
      <div class="pshq-options-title" id="pshq-options-title"></div>
      <div class="pshq-options-tools">
        <input type="text" class="pshq-search" id="pshq-search" placeholder="Filter options..." style="display:none" />
        <button class="pshq-mini-btn active" data-preset="top5">Top 5</button>
        <button class="pshq-mini-btn" data-preset="driver">Top Mover Only</button>
        <button class="pshq-mini-btn" data-preset="all">All</button>
      </div>
    </div>
    <div class="pshq-options-grid" id="pshq-options-grid"></div>
  </div>

  <div class="pshq-calc" id="pshq-calc" hidden>
    <div class="pshq-calc-head">
      <div class="pshq-calc-title">Hypothetical Bet &amp; Payout Calculator</div>
      <div style="display:flex;gap:4px;align-items:center;">
        <button class="pshq-mini-btn pshq-bet-preset" data-amt="10">$10</button>
        <button class="pshq-mini-btn pshq-bet-preset" data-amt="25">$25</button>
        <button class="pshq-mini-btn pshq-bet-preset" data-amt="100">$100</button>
      </div>
    </div>
    <div class="pshq-calc-controls">
      <div class="pshq-bet-wrap">
        <span>$</span>
        <input type="number" id="pshq-bet-amt" class="pshq-bet-input" value="10" min="1" step="1" aria-label="Bet amount in dollars" />
      </div>
      <select id="pshq-bet-outcome" class="pshq-calc-select" aria-label="Select outcome"></select>
      <div class="pshq-side-toggle">
        <button type="button" class="pshq-side-btn active" data-side="yes" id="btn-side-yes">Yes</button>
        <button type="button" class="pshq-side-btn" data-side="no" id="btn-side-no">No</button>
      </div>
    </div>
    <div class="pshq-payout-grid" id="pshq-payout-grid"></div>
  </div>

  <p class="pshq-note">Market-implied probabilities reflect contract prices, not a representative poll or a guarantee. Compare settlement terms before treating exchange quotes as equivalent. Chart times are Eastern Time; history coverage varies.</p>
  <div class="pshq-footer">
    <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
      <span class="pshq-live-pill" id="pshq-live-pill"><span class="pshq-live-dot"></span><span id="pshq-live-text" aria-live="polite">Snapshot</span></span>
      <button type="button" class="pshq-refresh-btn" id="pshq-refresh-btn" title="Fetch latest live odds">↻ Refresh</button>
      <span id="pshq-source"></span>
    </div>
    <div class="pshq-links" id="pshq-links"></div>
  </div>
</div>

<script src="${PAGES_BASE_URL}/wordpress-flow/assets/live-odds.js"></script>
<script src="${PAGES_BASE_URL}/reports/graph-agent/odds-config.js"></script>
<script>
(function() {
  const DATA = ${safeJson};
  const POLY_COLOR = '#397C73';
  const KALSHI_COLOR = '#4979B8';
  const PALETTE = [
    '#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48',
    '#0891B2', '#EA580C', '#4F46E5', '#0D9488', '#DB2777',
    '#65A30D', '#B45309', '#6366F1', '#0284C7', '#BE123C'
  ];

  const svg = document.getElementById('pshq-svg');
  const emptyEl = document.getElementById('pshq-empty');
  const tooltip = document.getElementById('pshq-tooltip');
  const wrap = document.getElementById('pshq-chart-wrap');
  const optionsPanel = document.getElementById('pshq-options-panel');
  const optionsGrid = document.getElementById('pshq-options-grid');
  const optionsTitle = document.getElementById('pshq-options-title');
  const searchInput = document.getElementById('pshq-search');

  const state = {
    mode: 'compare',
    tf: DATA.defaultTimeframe || '7d',
    selectedIds: {
      polymarket: new Set(),
      kalshi: new Set()
    },
    preset: {
      polymarket: 'top5',
      kalshi: 'top5'
    },
    searchQuery: ''
  };

  function initSelection(platformKey) {
    const plat = DATA[platformKey];
    if (!plat || !plat.outcomes.length) return;
    const set = state.selectedIds[platformKey];
    set.clear();
    const driver = plat.outcomes.find(o => o.isDriver) || plat.outcomes[0];
    if (driver) set.add(driver.id);
    for (const o of plat.outcomes) {
      if (set.size >= 5) break;
      set.add(o.id);
    }
  }
  initSelection('polymarket');
  initSelection('kalshi');

  function getOptionColor(platformKey, idx, isDriver) {
    if (isDriver) return platformKey === 'kalshi' ? KALSHI_COLOR : POLY_COLOR;
    const basePalette = platformKey === 'kalshi'
      ? ['#059669', '#2563EB', '#D97706', '#7C3AED', '#E11D48', '#0891B2', '#EA580C', '#4F46E5', '#0D9488', '#DB2777', '#65A30D']
      : PALETTE;
    return basePalette[(idx + 1) % basePalette.length];
  }

  function fmtPct(p) {
    return Number.isFinite(p) ? (p * 100).toFixed(1) + '%' : 'N/A';
  }

  function fmtDelta(d) {
    if (d === null || d === undefined || !Number.isFinite(d)) return '';
    if (Math.abs(d) < 0.05) return '0.0 pts';
    return (d > 0 ? '+' : '') + d.toFixed(1) + ' pts';
  }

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

  function getPts(outcome, tf) {
    if (!outcome || !outcome.timeframes) return [];
    // Never silently substitute a different historical window for the selected range.
    const history = outcome.timeframes[tf] || [];
    const lastHistoryTime = history.at(-1)?.t || 0;
    const livePoints = (outcome.livePoints || []).filter(point => point.t > lastHistoryTime);
    const combined = history.concat(livePoints);
    const last = combined.at(-1)?.t;
    const duration = ({ '24h': 86400, '7d': 604800, '30d': 2592000 })[tf];
    return Number.isFinite(last) && duration ? combined.filter(point => point.t >= last - duration) : combined;
  }

  // Static header elements
  document.getElementById('pshq-title').textContent = DATA.title;
  const pillsEl = document.getElementById('pshq-pills');
  const categoryLabel = document.createElement('span');
  categoryLabel.className = 'pshq-pill pshq-pill-cat';
  categoryLabel.textContent = DATA.category;
  pillsEl.appendChild(categoryLabel);

  document.getElementById('count-poly').textContent = DATA.polymarket ? DATA.polymarket.outcomes.length : 'N/A';
  document.getElementById('count-kalshi').textContent = DATA.kalshi ? DATA.kalshi.outcomes.length : 'N/A';
  if (!DATA.polymarket) document.getElementById('btn-mode-poly').classList.add('disabled');
  if (!DATA.kalshi) document.getElementById('btn-mode-kalshi').classList.add('disabled');

  const linksEl = document.getElementById('pshq-links');
  if (DATA.polymarket) {
    const a = document.createElement('a');
    a.href = DATA.polymarket.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'View on Polymarket ↗';
    linksEl.appendChild(a);
  }
  if (DATA.kalshi) {
    const a = document.createElement('a');
    a.href = DATA.kalshi.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.color = '#047857';
    a.textContent = 'View on Kalshi ↗';
    linksEl.appendChild(a);
  }

  function renderKpis() {
    const kpisEl = document.getElementById('pshq-kpis');
    const polyDriver = DATA.polymarket?.outcomes.find(o => o.isDriver) || DATA.polymarket?.outcomes[0];
    const kalshiDriver = DATA.kalshi?.outcomes.find(o => o.isDriver) || DATA.kalshi?.outcomes[0];
    const items = [];

    if (state.mode === 'compare' || state.mode === 'polymarket') {
      if (polyDriver) {
        const d = polyDriver.delta24hPts;
        const cls = d > 0.05 ? 'up' : (d < -0.05 ? 'down' : 'flat');
        items.push(
          '<div class="pshq-kpi">' +
            '<div class="pshq-kpi-label" style="color:' + POLY_COLOR + '">Polymarket · ' + polyDriver.label + '</div>' +
            '<div class="pshq-prob" style="color:' + POLY_COLOR + '">' + fmtPct(polyDriver.currentProb) + '</div>' +
            (d !== null && d !== undefined ? '<div class="pshq-delta ' + cls + '">' + (d > 0.05 ? '▲ ' : (d < -0.05 ? '▼ ' : '• ')) + fmtDelta(d) + ' (24h)</div>' : '') +
          '</div>'
        );
      }
    }
    if (state.mode === 'compare' || state.mode === 'kalshi') {
      if (kalshiDriver) {
        const d = kalshiDriver.delta24hPts;
        const cls = d > 0.05 ? 'up' : (d < -0.05 ? 'down' : 'flat');
        items.push(
          '<div class="pshq-kpi">' +
            '<div class="pshq-kpi-label" style="color:' + KALSHI_COLOR + '">Kalshi · ' + kalshiDriver.label + '</div>' +
            '<div class="pshq-prob" style="color:' + KALSHI_COLOR + '">' + fmtPct(kalshiDriver.currentProb) + '</div>' +
            (d !== null && d !== undefined ? '<div class="pshq-delta ' + cls + '">' + (d > 0.05 ? '▲ ' : (d < -0.05 ? '▼ ' : '• ')) + fmtDelta(d) + ' (24h)</div>' : '') +
          '</div>'
        );
      }
    }
    kpisEl.innerHTML = items.join('');
  }

  function renderOptionsPanel(platformKey) {
    const plat = DATA[platformKey];
    if (!plat) {
      optionsPanel.style.display = 'none';
      return;
    }
    optionsPanel.style.display = 'block';
    const platName = platformKey === 'polymarket' ? 'Polymarket' : 'Kalshi';
    const selectedSet = state.selectedIds[platformKey];
    optionsTitle.textContent = platName + ' — All ' + plat.outcomes.length + ' Live Options (click any option to plot/hide)';
    searchInput.style.display = plat.outcomes.length > 8 ? 'inline-block' : 'none';

    document.querySelectorAll('.pshq-mini-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === state.preset[platformKey]);
    });

    const q = state.searchQuery.trim().toLowerCase();
    const filtered = plat.outcomes
      .map((o, idx) => ({ o, idx }))
      .filter(({ o }) => !q || o.label.toLowerCase().includes(q));

    optionsGrid.innerHTML = '';
    filtered.forEach(({ o, idx }) => {
      const isSelected = selectedSet.has(o.id);
      const color = getOptionColor(platformKey, idx, o.isDriver);
      const d = o.delta24hPts;
      const dCls = d > 0.05 ? 'up' : (d < -0.05 ? 'down' : 'flat');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pshq-opt-chip' + (isSelected ? ' selected' : '');
      btn.innerHTML =
        '<span class="pshq-opt-left">' +
          '<span class="pshq-opt-swatch" style="' + (isSelected ? 'background:' + color + ';border-color:' + color : 'border-color:' + color) + '"></span>' +
          '<span class="pshq-opt-name" title="' + o.label.replace(/"/g, '&quot;') + '">' +
            (o.isDriver ? '<span class="pshq-opt-star">★</span>' : '') + o.label +
          '</span>' +
        '</span>' +
        '<span class="pshq-opt-right">' +
          '<span class="pshq-opt-prob">' + fmtPct(o.currentProb) + '</span>' +
          (d !== null && d !== undefined ? '<span class="pshq-opt-delta ' + dCls + '">' + fmtDelta(d) + '</span>' : '') +
        '</span>';

      btn.addEventListener('click', () => {
        if (selectedSet.has(o.id)) {
          if (selectedSet.size > 1) selectedSet.delete(o.id);
        } else {
          selectedSet.add(o.id);
        }
        state.preset[platformKey] = 'custom';
        render();
      });
      optionsGrid.appendChild(btn);
    });
  }

  function drawChart(seriesList) {
    const active = seriesList.filter(s => s.pts && s.pts.length >= 2);
    if (!active.length) {
      svg.style.display = 'none';
      emptyEl.style.display = 'block';
      emptyEl.innerHTML = '<h3>No historical chart points available for this window</h3><p>Try switching to another timeframe (24H / 7D / 30D).</p>';
      return;
    }

    svg.style.display = 'block';
    emptyEl.style.display = 'none';

    const allPts = active.flatMap(s => s.pts);
    const W = Math.max(280, Math.round(wrap.clientWidth || 800));
    const H = W < 520 ? 235 : 270;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    const pad = { left: 38, right: 62, top: 14, bottom: 30 };
    const pw = W - pad.left - pad.right;
    const ph = H - pad.top - pad.bottom;

    // Full probability scale avoids visually exaggerating modest changes.
    const minY = 0, maxY = 1, step = 0.25;

    const minT = Math.min(...allPts.map(p => p.t));
    const maxT = Math.max(...allPts.map(p => p.t));
    const spanT = Math.max(60, maxT - minT);

    const xOf = t => pad.left + ((t - minT) / spanT) * pw;
    const yOf = p => pad.top + ph - ((p - minY) / Math.max(0.001, maxY - minY)) * ph;

    let html = '<defs><linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + active[0].color + '" stop-opacity="0.16"/>' +
      '<stop offset="100%" stop-color="' + active[0].color + '" stop-opacity="0.01"/>' +
      '</linearGradient></defs>';

    for (let i = 0; i <= 4; i++) {
      const val = minY + step * i;
      const y = yOf(val).toFixed(1);
      html += '<line x1="' + pad.left + '" y1="' + y + '" x2="' + (W - pad.right) + '" y2="' + y + '" stroke="#E2E8F0" stroke-dasharray="3,4"/>';
      html += '<text x="' + (pad.left - 8) + '" y="' + (Number(y) + 4) + '" text-anchor="end" font-size="11" fill="#64748B">' + Math.round(val * 100) + '%</text>';
    }

    html += '<line x1="' + pad.left + '" y1="' + (pad.top + ph) + '" x2="' + (W - pad.right) + '" y2="' + (pad.top + ph) + '" stroke="#CBD5E1"/>';
    const tickCount = W < 520 ? 2 : 4;
    for (let i = 0; i <= tickCount; i++) {
      const ts = Math.round(minT + (spanT * i) / tickCount);
      const x = xOf(ts).toFixed(1);
      const anc = i === 0 ? 'start' : (i === tickCount ? 'end' : 'middle');
      html += '<text x="' + x + '" y="' + (H - 8) + '" text-anchor="' + anc + '" font-size="11" fill="#64748B">' + fmtTick(ts, spanT) + '</text>';
    }

    // Compute right-edge pills for up to top 6 plotted series so labels never collide
    const pillTargets = active.slice(0, 6).map((s, idx) => {
      const last = s.pts[s.pts.length - 1];
      return { idx, color: s.color, prob: last.p, y: Math.max(pad.top + 10, Math.min(pad.top + ph - 10, yOf(last.p))) };
    });
    pillTargets.sort((a, b) => a.y - b.y);
    const minGap = 21;
    for (let i = 1; i < pillTargets.length; i++) {
      if (pillTargets[i].y - pillTargets[i - 1].y < minGap) {
        pillTargets[i].y = pillTargets[i - 1].y + minGap;
      }
    }
    const maxAllowedY = pad.top + ph - 9;
    if (pillTargets.length && pillTargets[pillTargets.length - 1].y > maxAllowedY) {
      const overflow = pillTargets[pillTargets.length - 1].y - maxAllowedY;
      for (let i = pillTargets.length - 1; i >= 0; i--) {
        pillTargets[i].y = Math.max(pad.top + 9, pillTargets[i].y - overflow);
        if (i < pillTargets.length - 1 && pillTargets[i + 1].y - pillTargets[i].y < minGap) {
          pillTargets[i].y = Math.max(pad.top + 9, pillTargets[i + 1].y - minGap);
        }
      }
    }
    const pillByIdx = new Map(pillTargets.map(p => [p.idx, p]));

    active.forEach((s, idx) => {
      const coords = s.pts.map(pt => xOf(pt.t).toFixed(1) + ',' + yOf(pt.p).toFixed(1));
      const d = coords.length === 1
        ? 'M ' + pad.left + ',' + yOf(s.pts[0].p).toFixed(1) + ' L ' + (W - pad.right) + ',' + yOf(s.pts[0].p).toFixed(1)
        : coords.map((point, i) => (i === 0 || s.pts[i].gap ? 'M ' : 'L ') + point).join(' ');

      if (idx === 0 && active.length === 1 && coords.length > 1 && !s.pts.some(point => point.gap)) {
        html += '<path d="' + d + ' L ' + xOf(s.pts[s.pts.length - 1].t).toFixed(1) + ',' + (pad.top + ph) + ' L ' + xOf(s.pts[0].t).toFixed(1) + ',' + (pad.top + ph) + ' Z" fill="url(#gArea)"/>';
      }

      const strokeW = s.isDriver ? 3 : (active.length > 8 ? 1.5 : 2.1);
      const opacity = (!s.isDriver && active.length > 8) ? 0.72 : 1;
      html += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + strokeW + '" stroke-opacity="' + opacity + '" stroke-linejoin="round" stroke-linecap="round"' + (s.dashed ? ' stroke-dasharray="6,4"' : '') + '/>';

      const last = s.pts[s.pts.length - 1];
      const lx = xOf(last.t), ly = yOf(last.p);
      html += '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="' + (s.isDriver ? 4.5 : 3.2) + '" fill="' + s.color + '" stroke="#fff" stroke-width="1.6"/>';

      const pill = pillByIdx.get(idx);
      if (pill) {
        const pctTxt = (last.p * 100) < 10 ? (last.p * 100).toFixed(1) + '%' : Math.round(last.p * 100) + '%';
        html += '<rect x="' + (W - pad.right + 7) + '" y="' + (pill.y - 9.5).toFixed(1) + '" width="50" height="19" rx="5" fill="' + s.color + '"/>';
        html += '<text x="' + (W - pad.right + 32) + '" y="' + (pill.y + 3.5).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">' + pctTxt + '</text>';
      }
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

    function updateScrub(clientX) {
      const rect = svg.getBoundingClientRect();
      const svgX = ((clientX - rect.left) / rect.width) * W;
      const clampedX = Math.max(pad.left, Math.min(W - pad.right, svgX));
      const hoverT = minT + ((clampedX - pad.left) / pw) * spanT;

      const matches = active
        .map(s => ({ s, pt: nearestPoint(s.pts, hoverT) }))
        .filter(m => m.pt)
        .sort((a, b) => b.pt.p - a.pt.p);

      if (!matches.length) return;
      const snapX = xOf(matches[0].pt.t);
      cross.setAttribute('x1', snapX.toFixed(1));
      cross.setAttribute('x2', snapX.toFixed(1));
      cross.style.display = 'block';

      dotsG.innerHTML = matches.slice(0, 10).map(m =>
        '<circle cx="' + xOf(m.pt.t).toFixed(1) + '" cy="' + yOf(m.pt.p).toFixed(1) + '" r="4.5" fill="' + m.s.color + '" stroke="#fff" stroke-width="1.8"/>'
      ).join('');

      const rows = matches.slice(0, 8).map(m =>
        '<div><span style="color:' + m.s.color + '">●</span> ' +
        (m.s.isDriver ? '★ ' : '') + m.s.name + ': <strong>' + (m.pt.p * 100).toFixed(1) + '%</strong></div>'
      );
      if (matches.length > 8) {
        rows.push('<div style="color:#94A3B8;font-size:11px">+ ' + (matches.length - 8) + ' more plotted</div>');
      }

      tooltip.innerHTML = '<div class="pshq-tooltip-time">' + fmtFull(matches[0].pt.t) + '</div>' + rows.join('');
      tooltip.style.display = 'block';

      const wrapRect = wrap.getBoundingClientRect();
      const leftPx = (snapX / W) * wrapRect.width;
      const tipW = tooltip.offsetWidth || 180;
      const posX = leftPx + tipW + 18 > wrapRect.width ? Math.max(4, leftPx - tipW - 14) : leftPx + 14;
      tooltip.style.left = posX + 'px';
      tooltip.style.top = '12px';
    }

    function hideScrub() {
      cross.style.display = 'none';
      dotsG.innerHTML = '';
      tooltip.style.display = 'none';
    }

    hit.style.touchAction = 'none';
    hit.addEventListener('mousemove', e => updateScrub(e.clientX));
    hit.addEventListener('mouseleave', hideScrub);
    hit.addEventListener('touchstart', e => {
      if (e.touches && e.touches[0]) {
        e.preventDefault();
        updateScrub(e.touches[0].clientX);
      }
    }, { passive: false });
    hit.addEventListener('touchmove', e => {
      if (e.touches && e.touches[0]) {
        e.preventDefault();
        updateScrub(e.touches[0].clientX);
      }
    }, { passive: false });
    hit.addEventListener('touchend', hideScrub);
    hit.addEventListener('touchcancel', hideScrub);
  }

  function render() {
    document.querySelectorAll('.pshq-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
    document.querySelectorAll('.pshq-tf-btn').forEach(b => b.classList.toggle('active', b.dataset.tf === state.tf));

    renderKpis();

    const subEl = document.getElementById('pshq-sub');
    const subbarEl = document.getElementById('pshq-subbar');
    const sourceEl = document.getElementById('pshq-source');

    if (state.mode === 'compare') {
      optionsPanel.style.display = 'none';
      const polyDriver = DATA.polymarket?.outcomes.find(o => o.isDriver) || DATA.polymarket?.outcomes[0];
      const kalshiDriver = DATA.kalshi?.outcomes.find(o => o.isDriver) || DATA.kalshi?.outcomes[0];
      const both = Boolean(polyDriver && kalshiDriver);

      subEl.textContent = both
        ? 'Outcome: ' + DATA.driverLabel + ' · market-implied probability'
        : 'Outcome: ' + DATA.driverLabel + ' · Listed on ' + (DATA.polymarket ? 'Polymarket' : 'Kalshi') + ' today';

      const series = [];
      if (polyDriver) {
        series.push({
          name: 'Polymarket (' + polyDriver.label + ')',
          color: POLY_COLOR,
          isDriver: true,
          dashed: false,
          pts: getPts(polyDriver, state.tf)
        });
      }
      if (kalshiDriver) {
        series.push({
          name: 'Kalshi (' + kalshiDriver.label + ')',
          color: KALSHI_COLOR,
          isDriver: true,
          dashed: Boolean(polyDriver),
          pts: getPts(kalshiDriver, state.tf)
        });
      }

      if (both) {
        const spread = Number.isFinite(polyDriver.currentProb) && Number.isFinite(kalshiDriver.currentProb) ? Math.abs((polyDriver.currentProb - kalshiDriver.currentProb) * 100).toFixed(1) : null;
        subbarEl.innerHTML =
          '<div class="pshq-legend">' +
            '<span class="pshq-legend-item"><span class="pshq-dot" style="background:' + POLY_COLOR + '"></span>Polymarket: ' + fmtPct(polyDriver.currentProb) + '</span>' +
            '<span class="pshq-legend-item"><span class="pshq-dot" style="background:' + KALSHI_COLOR + '"></span>Kalshi: ' + fmtPct(kalshiDriver.currentProb) + '</span>' +
            (spread === null ? '' : '<span style="color:#64748B;font-weight:600">Quoted price difference: ' + spread + ' pts</span>') +
          '</div>' +
          '<div style="font-size:11.5px;color:#64748B">Switch tabs above to explore all options</div>';
      } else {
        const onlyPlat = DATA.polymarket ? DATA.polymarket : DATA.kalshi;
        const onlyName = DATA.polymarket ? 'Polymarket' : 'Kalshi';
        subbarEl.innerHTML =
          '<div class="pshq-legend"><span style="font-weight:600;color:#475569">24h Activity: ' + onlyPlat.volumeLabel + ' · ' + onlyPlat.outcomes.length + ' total options on ' + onlyName + '</span></div>' +
          '<div style="font-size:11.5px;color:#64748B">Click "' + onlyName + '" tab above to view all options</div>';
      }

      sourceEl.textContent = 'Source: ' + [DATA.polymarket ? 'Polymarket' : null, DATA.kalshi ? 'Kalshi' : null].filter(Boolean).join(' & ') + ' live data · Updated ' + DATA.updatedET;
      drawChart(series);
      return;
    }

    // Platform All-Options Mode (Polymarket or Kalshi)
    const platKey = state.mode;
    const plat = DATA[platKey];
    const platName = platKey === 'polymarket' ? 'Polymarket' : 'Kalshi';
    const otherKey = platKey === 'polymarket' ? 'kalshi' : 'polymarket';
    const otherName = platKey === 'polymarket' ? 'Kalshi' : 'Polymarket';

    if (!plat) {
      subEl.textContent = 'No direct ' + platName + ' equivalent found for this market today.';
      subbarEl.innerHTML = '';
      optionsPanel.style.display = 'none';
      svg.style.display = 'none';
      emptyEl.style.display = 'block';
      emptyEl.innerHTML =
        '<h3>Not currently listed on ' + platName + '</h3>' +
        '<p>Today&#39;s Market Scanner found this story on ' + otherName + ' with no direct match on ' + platName + '.</p>' +
        (DATA[otherKey] ? '<button class="pshq-switch-btn" id="pshq-jump-other">View All ' + DATA[otherKey].outcomes.length + ' Options on ' + otherName + '</button>' : '');
      const jumpBtn = document.getElementById('pshq-jump-other');
      if (jumpBtn) jumpBtn.addEventListener('click', () => { state.mode = otherKey; render(); });
      sourceEl.textContent = 'Updated ' + DATA.updatedET;
      return;
    }

    subEl.textContent = platName + ' odds across all ' + plat.outcomes.length + ' options · ★ Top Mover: ' + plat.driverLabel;

    const selectedSet = state.selectedIds[platKey];
    const series = [];
    plat.outcomes.forEach((o, idx) => {
      if (!selectedSet.has(o.id)) return;
      series.push({
        name: o.label,
        color: getOptionColor(platKey, idx, o.isDriver),
        isDriver: o.isDriver,
        dashed: false,
        pts: getPts(o, state.tf)
      });
    });

    // Keep driver drawn last (on top) or first? Draw driver last in SVG so it pops above secondary lines,
    // while keeping legend sorted by highest current probability.
    const legendItems = plat.outcomes
      .map((o, idx) => ({ o, idx }))
      .filter(({ o }) => selectedSet.has(o.id))
      .slice(0, 5)
      .map(({ o, idx }) =>
        '<span class="pshq-legend-item"><span class="pshq-dot" style="background:' + getOptionColor(platKey, idx, o.isDriver) + '"></span>' +
        (o.isDriver ? '★ ' : '') + o.label + ': ' + fmtPct(o.currentProb) + '</span>'
      );
    if (selectedSet.size > 5) {
      legendItems.push('<span style="color:#64748B;font-weight:600">+' + (selectedSet.size - 5) + ' more</span>');
    }

    subbarEl.innerHTML =
      '<div class="pshq-legend">' + legendItems.join('') + '</div>' +
      '<div style="font-size:11.5px;color:#64748B">24h Activity: ' + plat.volumeLabel + '</div>';

    sourceEl.textContent = 'Source: ' + platName + ' live multi-outcome market data · Updated ' + DATA.updatedET;
    drawChart(series);
    renderOptionsPanel(platKey);
  }

  // Bind controls
  document.querySelectorAll('.pshq-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      state.searchQuery = '';
      searchInput.value = '';
      render();
    });
  });

  document.querySelectorAll('.pshq-tf-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.tf = btn.dataset.tf;
      render();
    });
  });

  document.querySelectorAll('.pshq-mini-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const platKey = state.mode;
      const plat = DATA[platKey];
      if (!plat) return;
      const set = state.selectedIds[platKey];
      set.clear();
      const preset = btn.dataset.preset;
      state.preset[platKey] = preset;
      const driver = plat.outcomes.find(o => o.isDriver) || plat.outcomes[0];

      if (preset === 'driver') {
        if (driver) set.add(driver.id);
      } else if (preset === 'all') {
        plat.outcomes.forEach(o => set.add(o.id));
      } else {
        if (driver) set.add(driver.id);
        for (const o of plat.outcomes) {
          if (set.size >= 5) break;
          set.add(o.id);
        }
      }
      render();
    });
  });

  searchInput.addEventListener('input', e => {
    state.searchQuery = e.target.value || '';
    renderOptionsPanel(state.mode);
  });

  const betAmtInput = document.getElementById('pshq-bet-amt');
  const betOutcomeSelect = document.getElementById('pshq-bet-outcome');
  const payoutGrid = document.getElementById('pshq-payout-grid');
  const liveTextEl = document.getElementById('pshq-live-text');
  const refreshBtn = document.getElementById('pshq-refresh-btn');
  let betSide = 'yes';

  function normLabel(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function findMatchingEntry(entries, key, isDriver) {
    if (isDriver) {
      const drv = entries.find(e => e.isDriver);
      if (drv) return drv;
    }
    const exact = entries.find(e => e.key === key);
    if (exact) return exact;
    const words = key.split(' ').filter(Boolean);
    if (!words.length) return null;
    return entries.find(e => {
      const eWords = e.key.split(' ').filter(Boolean);
      if (!eWords.length) return false;
      const shorter = words.length <= eWords.length ? words : eWords;
      const longer = words.length <= eWords.length ? eWords : words;
      return shorter.every((w, i) => i === shorter.length - 1 ? longer[i].startsWith(w) : longer[i] === w) ||
        (shorter.length === 1 && shorter[0].length >= 4 && longer.includes(shorter[0]));
    }) || null;
  }

  function getMergedOutcomes() {
    const entries = [];
    const addList = (platKey, list) => {
      for (const o of (list || [])) {
        const key = normLabel(o.label);
        let entry = findMatchingEntry(entries, key, !!o.isDriver);
        if (!entry) {
          entry = {
            key,
            label: o.label,
            isDriver: !!o.isDriver,
            polyProb: null,
            kalshiProb: null
          };
          entries.push(entry);
        } else if (o.label && o.label.length > entry.label.length && !o.isDriver) {
          entry.label = o.label;
        }
        if (o.isDriver) entry.isDriver = true;
        if (platKey === 'polymarket' && Number.isFinite(o.currentProb)) entry.polyProb = o.currentProb;
        if (platKey === 'kalshi' && Number.isFinite(o.currentProb)) entry.kalshiProb = o.currentProb;
      }
    };
    addList('polymarket', DATA.polymarket?.outcomes);
    addList('kalshi', DATA.kalshi?.outcomes);
    return entries.sort((a, b) => {
      if (a.isDriver !== b.isDriver) return a.isDriver ? -1 : 1;
      const maxA = Math.max(a.polyProb ?? 0, a.kalshiProb ?? 0);
      const maxB = Math.max(b.polyProb ?? 0, b.kalshiProb ?? 0);
      return maxB - maxA;
    });
  }

  function populateBetOutcomes() {
    const prev = betOutcomeSelect.value;
    const items = getMergedOutcomes();
    betOutcomeSelect.innerHTML = '';
    items.forEach((item, idx) => {
      const opt = document.createElement('option');
      opt.value = item.key;
      opt.textContent = (item.isDriver ? '★ ' : '') + item.label + (item.isDriver ? ' (Top Mover)' : '');
      if (prev ? item.key === prev : idx === 0) opt.selected = true;
      betOutcomeSelect.appendChild(opt);
    });
  }

  function formatUsd(n) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function renderPayoutCard(platName, cssClass, yesProb, betAmt, unitName) {
    if (!Number.isFinite(yesProb)) {
      return '<div class="pshq-payout-card ' + cssClass + '">' +
        '<div><div class="pshq-payout-plat">' + platName + '</div>' +
        '<div class="pshq-payout-na">Not listed on ' + platName + '</div></div>' +
        '</div>';
    }
    const price = betSide === 'yes' ? yesProb : (1 - yesProb);
    const clamped = Math.max(0.005, Math.min(0.995, price));
    const shares = betAmt / clamped;
    const payout = shares;
    const profit = payout - betAmt;
    const roi = betAmt > 0 ? (profit / betAmt) * 100 : 0;
    const cents = (clamped * 100).toFixed(1) + '¢';
    return '<div class="pshq-payout-card ' + cssClass + '">' +
      '<div>' +
        '<div class="pshq-payout-plat">' + platName + ' · ' + betSide.toUpperCase() + '</div>' +
        '<div class="pshq-payout-odds">' + cents + ' (' + (clamped * 100).toFixed(1) + '%) · ' + shares.toFixed(2) + ' ' + unitName + '</div>' +
      '</div>' +
      '<div class="pshq-payout-win">' +
        '<div class="pshq-payout-total">' + formatUsd(payout) + '</div>' +
        '<div class="pshq-payout-profit">+' + formatUsd(profit) + ' (+' + roi.toFixed(0) + '%)</div>' +
      '</div>' +
    '</div>';
  }

  function renderPayout() {
    const betAmt = Math.max(0, parseFloat(betAmtInput.value) || 0);
    const items = getMergedOutcomes();
    const selected = items.find(i => i.key === betOutcomeSelect.value) || items[0];
    if (!selected) {
      payoutGrid.innerHTML = '';
      return;
    }
    payoutGrid.innerHTML =
      renderPayoutCard('Polymarket', 'poly', selected.polyProb, betAmt, 'shares') +
      renderPayoutCard('Kalshi', 'kalshi', selected.kalshiProb, betAmt, 'contracts');
  }

  betAmtInput.addEventListener('input', renderPayout);
  betOutcomeSelect.addEventListener('change', renderPayout);
  document.querySelectorAll('.pshq-bet-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      betAmtInput.value = btn.dataset.amt;
      renderPayout();
    });
  });
  document.querySelectorAll('.pshq-side-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      betSide = btn.dataset.side;
      document.querySelectorAll('.pshq-side-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderPayout();
    });
  });

  const odds = window.PublicSentimentOdds;
  const oddsClient = odds?.createClient(window.PublicSentimentOddsFeedUrl || '');
  const chartMarkets = [
    { platform: 'Polymarket', data: DATA.polymarket },
    { platform: 'Kalshi', data: DATA.kalshi }
  ].filter(market => market.data?.eventId);
  let refreshing = false;
  const historyChecks = new Map();

  function recordLivePoint(outcome, time, price) {
    outcome.currentProb = price;
    outcome.livePoints ??= [];
    const previous = outcome.livePoints.at(-1);
    if (previous && previous.t >= time) return;
    outcome.livePoints.push({ t: time, p: price, gap: !previous || time - previous.t > 120 });
    if (outcome.livePoints.length > 96) outcome.livePoints.shift();
  }

  async function refreshPolymarketHistory() {
    const timeframe = state.tf;
    const interval = { '24h': '1d', '7d': '1w', '30d': '1m' }[timeframe];
    const outcomes = (DATA.polymarket?.outcomes || [])
      .filter(outcome => outcome.tokenId && (outcome.isDriver || state.selectedIds.polymarket.has(outcome.id)))
      .slice(0, 6);
    const changed = await Promise.all(outcomes.map(async outcome => {
      const key = outcome.tokenId + ':' + timeframe;
      if (Date.now() - (historyChecks.get(key) || 0) < 300000) return false;
      historyChecks.set(key, Date.now());
      try {
        const url = '${POLYMARKET_DATA_BASE}/v2/prices-history?tokenId=' + encodeURIComponent(outcome.tokenId) + '&interval=' + interval;
        const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) return false;
        const result = await response.json();
        const points = (Array.isArray(result.data) ? result.data : [])
          .map(point => ({ t: Number(point.timestamp), p: Number(point.price) }))
          .filter(point => Number.isFinite(point.t) && Number.isFinite(point.p) && point.p >= 0 && point.p <= 1)
          .sort((a, b) => a.t - b.t);
        if (points.length < 2) return false;
        outcome.timeframes[timeframe] = points;
        return true;
      } catch {
        return false;
      }
    }));
    if (changed.some(Boolean) && state.tf === timeframe) render();
  }

  async function refreshLiveOdds(force = false) {
    if (!oddsClient || refreshing || document.hidden) return;
    refreshing = true;
    try {
      const results = await Promise.all(chartMarkets.map(async ({ platform, data }) => {
        const { checkedAt, quotes, stale } = await oddsClient.getEvent(platform, data.eventId, force);
        let active = 0;
        let closed = 0;
        for (const outcome of data.outcomes) {
          const id = String(outcome.id);
          const direct = quotes.get(id);
          const inverse = !direct && id.endsWith('-no') ? quotes.get(id.slice(0, -3)) : null;
          const quote = direct || inverse;
          if (!quote || stale) continue;
          const token = quote.tokenIds?.[inverse ? 1 : 0];
          if (!outcome.tokenId && typeof token === 'string' && /^\\d{1,100}$/.test(token)) outcome.tokenId = token;
          const price = inverse ? 1 - quote.price : quote.price;
          if (quote.closed) {
            closed++;
            if (!outcome.closed || outcome.currentProb !== price) recordLivePoint(outcome, Math.floor(checkedAt / 1000), price);
            outcome.closed = true;
            continue;
          }
          active++;
          outcome.closed = false;
          recordLivePoint(outcome, Math.floor(checkedAt / 1000), price);
        }
        return { platform, checkedAt, active, closed };
      }));

      const fresh = results.filter(result => result.active > 0);
      const checkedAt = Math.max(0, ...fresh.map(result => result.checkedAt));
      if (liveTextEl) {
        const statuses = results.map(result => result.platform + ' ' +
          (result.active ? 'live' : result.closed ? 'closed' : 'snapshot'));
        liveTextEl.textContent = (statuses.join(' · ') || 'Snapshot') +
          (checkedAt ? ' · Checked ' + odds.formatTime(checkedAt) : '');
      }
      if (results.some(result => result.active || result.closed)) {
        const selected = betOutcomeSelect.value;
        populateBetOutcomes();
        if (Array.from(betOutcomeSelect.options).some(option => option.value === selected)) betOutcomeSelect.value = selected;
        render();
        renderPayout();
      }
      void refreshPolymarketHistory();
    } finally {
      refreshing = false;
    }
  }

  if (window.parent !== window && typeof ResizeObserver === 'function') {
    const widget = document.getElementById('pshq-widget');
    let lastHeight = 0;
    function reportHeight() {
      const height = Math.ceil(document.body.getBoundingClientRect().height);
      if (height !== lastHeight) {
        lastHeight = height;
        window.parent.postMessage({ type: 'public-sentiment-chart-height', height }, 'https://publicsentiment.news');
      }
    }
    new ResizeObserver(reportHeight).observe(widget);
    reportHeight();
  }

  if (refreshBtn) refreshBtn.addEventListener('click', () => refreshLiveOdds(true));

  populateBetOutcomes();
  render();
  renderPayout();
  let lastChartWidth = wrap.clientWidth;
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => {
    if (wrap.clientWidth !== lastChartWidth) { lastChartWidth = wrap.clientWidth; render(); }
  }).observe(wrap);
  if (oddsClient) {
    refreshLiveOdds();
    setInterval(refreshLiveOdds, odds.interval);
    document.addEventListener('visibilitychange', () => refreshLiveOdds());
  }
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
    const iframeCode = `<iframe src="${c.urls.embedUrl}" style="width:100%;height:1040px;border:0;border-radius:14px;" loading="lazy" title="${escapeHtml(c.eventTitle)} interactive chart"></iframe>`;
    const platSummary = c.platforms.join(' + ');
    return `
      <section class="story-card">
        <div class="story-head">
          <div>
            <span class="story-num">Story #${c.storyIndex}</span>
            <span class="story-cat">${escapeHtml(c.category)}</span>
            <span class="story-plat">${escapeHtml(platSummary)}</span>
            <span class="story-driver">★ Top Mover: ${escapeHtml(c.driverLabel)}</span>
          </div>
          <div class="story-actions">
            <a class="btn" href="./charts/${escapeHtml(path.basename(c.files.embedHtml))}" target="_blank" rel="noopener">Open Full Chart ↗</a>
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
<title>Public Sentiment HQ — Interactive Daily Market Charts (${escapeHtml(report.dateET)})</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    background: #F8FAFC;
    color: #0F172A;
    padding: 28px 18px 60px;
  }
  .container { max-width: 940px; margin: 0 auto; }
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
    margin-bottom: 24px;
    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
  }
  .story-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 12px;
  }
  .story-num { font-weight: 800; font-size: 13px; color: #0F172A; margin-right: 6px; }
  .story-cat, .story-plat, .story-driver {
    font-size: 11.5px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 999px;
    background: #F1F5F9;
    color: #334155;
    margin-right: 5px;
    display: inline-block;
  }
  .story-driver { background: #FEF3C7; color: #92400E; }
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
  .chart-frame { width: 100%; height: 650px; border: 0; border-radius: 12px; display: block; }
</style>
</head>
<body>
<div class="container">
  <header>
    <div>
      <h1>Daily Interactive Market Charts</h1>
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
// Markdown Report Builder (reports/graph-agent/latest.md)
// ---------------------------------------------------------------------------

function buildMarkdownReport(report) {
  const lines = [];
  lines.push(`# Graph Agent — Daily Interactive Article Charts (${report.dateET})`);
  lines.push('');
  lines.push(`- **Generated:** ${report.generatedAtET}`);
  lines.push(`- **Source Brief:** \`reports/market-scanner/latest.json\` (${report.charts.length} stories)`);
  lines.push(`- **Live Interactive Gallery:** [Preview & Copy All 5 Interactive Charts](${PAGES_BASE_URL}/reports/graph-agent/)`);
  lines.push('');
  lines.push('Each chart below is an interactive WordPress-ready graph with **3 toggleable views**:');
  lines.push('1. **Top Mover: Polymarket vs. Kalshi** (compares both platforms on the option driving the story)');
  lines.push('2. **Polymarket (All Options)** (live odds for every active team, movie, candidate, or tier on Polymarket)');
  lines.push('3. **Kalshi (All Options)** (live odds for every active team, movie, candidate, or tier on Kalshi)');
  lines.push('');

  for (const c of report.charts) {
    lines.push('---');
    lines.push('');
    lines.push(`## ${c.storyIndex}. ${c.eventTitle}`);
    lines.push(`- **Category:** ${c.category} | **Top Mover (Main Driver):** ${c.driverLabel}`);
    lines.push(`- **Platforms Included:** ${c.platforms.join(' & ')}`);
    if (c.polymarketSummary) {
      const topList = c.polymarketSummary.topOptions
        .map(o => `${o.isDriver ? '★ ' : ''}${o.label} (${formatPct(o.currentProb)})`)
        .join(', ');
      lines.push(`- **Polymarket (${c.polymarketSummary.optionCount} live options):** ${topList} — [View on Polymarket](${c.polymarketSummary.url})`);
    } else {
      lines.push(`- **Polymarket:** No direct matching market listed today`);
    }
    if (c.kalshiSummary) {
      const topList = c.kalshiSummary.topOptions
        .map(o => `${o.isDriver ? '★ ' : ''}${o.label} (${formatPct(o.currentProb)})`)
        .join(', ');
      lines.push(`- **Kalshi (${c.kalshiSummary.optionCount} live options):** ${topList} — [View on Kalshi](${c.kalshiSummary.url})`);
    } else {
      lines.push(`- **Kalshi:** No direct matching market listed today`);
    }
    lines.push(`- **Interactive Chart Link:** [Open Live Interactive Chart](${c.urls.embedUrl})`);
    lines.push(`- **WordPress Custom HTML Embed:**`);
    lines.push('```html');
    lines.push(`<iframe src="${c.urls.embedUrl}" style="width:100%;height:1040px;border:0;border-radius:14px;" loading="lazy" title="${c.eventTitle.replace(/"/g, '&quot;')} interactive chart"></iframe>`);
    lines.push('```');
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
    // Clean up any legacy static SVG/PNG files so only interactive charts remain
    const existing = await fs.readdir(CHARTS_DIR).catch(() => []);
    for (const f of existing) {
      if (f.endsWith('.svg') || f.endsWith('.png')) {
        await fs.unlink(path.join(CHARTS_DIR, f)).catch(() => {});
      }
    }
  }

  const charts = [];
  const warnings = [];

  for (let i = 0; i < topStories.length; i += 1) {
    const story = topStories[i];
    const storyNum = i + 1;

    const comparable = hasSameOutcomeWording(story);
    if (story.crossPlatformMatch?.found && !comparable) warnings.push('Story #' + storyNum + ': candidate on another exchange has different outcome wording; comparison withheld.');
    const polyTarget = story.platform === 'Polymarket'
      ? story
      : (comparable && story.crossPlatformMatch.platform === 'Polymarket' ? story.crossPlatformMatch : null);
    const kalshiTarget = story.platform === 'Kalshi'
      ? story
      : (comparable && story.crossPlatformMatch.platform === 'Kalshi' ? story.crossPlatformMatch : null);

    const [polyResult, kalshiResult] = await Promise.allSettled([
      polyTarget ? fetchPolymarketEventData(polyTarget) : null,
      kalshiTarget ? fetchKalshiEventData(kalshiTarget) : null
    ]);
    if (polyResult.status === 'rejected') {
      warnings.push(`Story #${storyNum} Polymarket (${polyTarget.eventId}): ${polyResult.reason.message}`);
    }
    if (kalshiResult.status === 'rejected') {
      warnings.push(`Story #${storyNum} Kalshi (${kalshiTarget.eventId}): ${kalshiResult.reason.message}`);
    }
    const polyData = polyResult.status === 'fulfilled' ? polyResult.value : null;
    const kalshiData = kalshiResult.status === 'fulfilled' ? kalshiResult.value : null;

    const primaryData = story.platform === 'Polymarket' ? (polyData || kalshiData) : (kalshiData || polyData);
    const primaryDriver = primaryData?.outcomes?.find(o => o.isDriver) || primaryData?.outcomes?.[0] || null;
    const defaultTimeframe = chooseDefaultTimeframe(primaryDriver);

    const embedHtml = buildInteractiveEmbedHtml({
      story,
      storyIndex: i,
      polyData,
      kalshiData,
      defaultTimeframe,
      generatedAtET
    });

    const contract = encodeURIComponent(String(story.marketId || story.eventId || `${dateET}-${storyNum}`));
    const embedRel = `reports/graph-agent/charts/${story.platform.toLowerCase()}-${contract}-embed.html`;
    if (writeFiles) {
      await fs.writeFile(path.join(REPO_ROOT, embedRel), embedHtml, 'utf8');
    }

    const platforms = [polyData ? 'Polymarket' : null, kalshiData ? 'Kalshi' : null].filter(Boolean);
    const driverLabel = story.outcomeLabel && story.outcomeLabel.toLowerCase() !== 'yes'
      ? story.outcomeLabel
      : (primaryDriver?.label || 'Yes');

    const summarizePlatform = (data) => {
      if (!data) return null;
      const driver = data.outcomes.find(o => o.isDriver);
      return {
        eventId: data.eventId,
        url: data.url,
        optionCount: data.outcomes.length,
        driverOption: driver?.label || driverLabel,
        driverProb: driver?.currentProb ?? null,
        topOptions: data.outcomes.slice(0, 6).map(o => ({
          marketId: o.id.endsWith('-no') ? null : o.id,
          label: o.label,
          isDriver: o.isDriver,
          currentProb: o.currentProb,
          delta24hPts: o.delta24hPts
        }))
      };
    };

    charts.push({
      storyIndex: storyNum,
      eventTitle: story.eventTitle,
      question: story.question,
      driverLabel,
      category: story.category?.label || 'Markets',
      platforms,
      isDualPlatform: platforms.length > 1,
      defaultTimeframe,
      views: [
        'Top Mover: Polymarket vs. Kalshi',
        'Polymarket (All Options)',
        'Kalshi (All Options)'
      ],
      polymarketSummary: summarizePlatform(polyData),
      kalshiSummary: summarizePlatform(kalshiData),
      files: {
        embedHtml: embedRel
      },
      urls: {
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
    await fs.writeFile(path.join(REPORTS_DIR, 'odds-config.js'),
      `window.PublicSentimentOddsFeedUrl = ${JSON.stringify(LIVE_ODDS_FEED_URL)};\n`, 'utf8');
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
      console.log(`Graph Agent completed for ${report.dateET}: ${report.charts.length} interactive multi-outcome charts generated.`);
      for (const c of report.charts) {
        const polyCnt = c.polymarketSummary ? `Polymarket: ${c.polymarketSummary.optionCount} options` : 'Polymarket: —';
        const kalshiCnt = c.kalshiSummary ? `Kalshi: ${c.kalshiSummary.optionCount} options` : 'Kalshi: —';
        console.log(`  #${c.storyIndex} ${c.eventTitle} [Driver: ${c.driverLabel}] -> ${polyCnt} | ${kalshiCnt}`);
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
