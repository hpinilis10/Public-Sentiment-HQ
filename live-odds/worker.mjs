const KALSHI_BASES = [
  'https://api.elections.kalshi.com/trade-api/v2',
  'https://external-api.kalshi.com/trade-api/v2'
];

function probability(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 1 ? number : null;
}

function polymarketPrice(market) {
  try {
    const prices = typeof market.outcomePrices === 'string'
      ? JSON.parse(market.outcomePrices)
      : market.outcomePrices;
    return probability(prices?.[0]);
  } catch {
    return null;
  }
}

function kalshiPrice(market) {
  const dollars = probability(market.last_price_dollars);
  if (dollars > 0) return dollars;
  const cents = probability(market.last_price === null || market.last_price === '' ? null : Number(market.last_price) / 100);
  if (cents > 0) return cents;
  const bid = probability(market.yes_bid_dollars);
  const ask = probability(market.yes_ask_dollars);
  return bid !== null && ask !== null && ask >= bid && ask > 0 ? (bid + ask) / 2 : dollars ?? cents;
}

async function fetchEvent(platform, event) {
  const id = encodeURIComponent(event);
  const urls = platform === 'Polymarket'
    ? ['https://gamma-api.polymarket.com/events/' + id]
    : KALSHI_BASES.map(base => base + '/events/' + id + '?with_nested_markets=true');
  let lastError;
  for (const url of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Upstream HTTP ' + response.status);
      const payload = await response.json();
      const markets = payload.markets?.length ? payload.markets : payload.event?.markets ?? payload.markets;
      if (!Array.isArray(markets)) throw new Error('Missing exchange markets');
      return markets;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': status === 200 ? 'public, max-age=15, s-maxage=45' : 'no-store'
    }
  });
}

const inFlight = new Map();

async function getQuotes(platform, event) {
  const markets = await fetchEvent(platform, event);
  const quotes = [];
  for (const market of markets) {
    const isPoly = platform === 'Polymarket';
    const id = isPoly ? market.id : market.ticker;
    const price = isPoly ? polymarketPrice(market) : kalshiPrice(market);
    if (!id || price === null) continue;
    const closed = isPoly ? market.closed === true : ['closed', 'determined', 'finalized', 'settled'].includes(market.status);
    let tokenIds;
    if (isPoly) {
      try {
        tokenIds = typeof market.clobTokenIds === 'string' ? JSON.parse(market.clobTokenIds) : market.clobTokenIds;
      } catch {
        tokenIds = undefined;
      }
    }
    quotes.push({ id: String(id), price, closed, ...(Array.isArray(tokenIds) ? { tokenIds } : {}) });
  }
  return { checkedAt: Date.now(), quotes };
}

export default {
  async fetch(request, _environment, context) {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname !== '/quotes') return json({ error: 'Not found' }, 404);
    const platform = url.searchParams.get('platform');
    const event = url.searchParams.get('event') || '';
    const valid = platform === 'Polymarket' ? /^\d{1,24}$/.test(event)
      : platform === 'Kalshi' && /^[A-Z0-9-]{1,100}$/.test(event);
    if (!valid) return json({ error: 'Invalid exchange or event' }, 400);

    const key = platform + ':' + event;
    const cacheUrl = new URL('/quotes', url.origin);
    cacheUrl.searchParams.set('platform', platform);
    cacheUrl.searchParams.set('event', event);
    const cacheKey = new Request(cacheUrl);
    const cache = globalThis.caches?.default;
    try {
      const cached = await cache?.match(cacheKey);
      if (cached) return cached;
      if (!inFlight.has(key)) {
        inFlight.set(key, getQuotes(platform, event).finally(() => inFlight.delete(key)));
      }
      const response = json(await inFlight.get(key));
      if (cache) context.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    } catch {
      return json({ error: 'Exchange temporarily unavailable' }, 502);
    }
  }
};
