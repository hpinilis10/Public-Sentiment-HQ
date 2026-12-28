const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
};

function jsonResponse(body, status = 200, maxAge = 15) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Cache-Control': `public, max-age=${maxAge}`,
    },
  });
}

function parseKalshiPrice(market) {
  const fields = [
    market.last_price_dollars,
    market.yes_bid_dollars,
    market.yes_ask_dollars,
  ];
  for (const val of fields) {
    if (val !== undefined && val !== null && val !== '') {
      const num = Number(val);
      if (Number.isFinite(num) && num >= 0 && num <= 1) return num;
    }
  }
  const centFields = [market.last_price, market.yes_bid, market.yes_ask];
  for (const val of centFields) {
    if (val !== undefined && val !== null && val !== '') {
      const num = Number(val) / 100;
      if (Number.isFinite(num) && num >= 0 && num <= 1) return num;
    }
  }
  return null;
}

async function fetchKalshiEvent(eventTicker) {
  const bases = [
    'https://api.elections.kalshi.com/trade-api/v2',
    'https://external-api.kalshi.com/trade-api/v2',
  ];
  for (const base of bases) {
    const url = `${base}/events/${encodeURIComponent(eventTicker)}?with_nested_markets=true`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) continue;
    const data = await res.json();
    const markets = data?.event?.markets || data?.markets || [];
    const quotes = [];
    for (const m of markets) {
      const price = parseKalshiPrice(m);
      if (price === null || !m.ticker) continue;
      const closed = m.status === 'closed' || m.status === 'settled' || m.status === 'finalized';
      quotes.push({ id: String(m.ticker), price, closed });
    }
    return { checkedAt: Date.now(), quotes };
  }
  throw new Error('Failed to fetch Kalshi event');
}

async function fetchPolymarketEvent(eventId) {
  const url = `https://gamma-api.polymarket.com/events/${encodeURIComponent(eventId)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('Failed to fetch Polymarket event');
  const data = await res.json();
  const quotes = (data.markets || []).flatMap((market) => {
    try {
      const prices = typeof market.outcomePrices === 'string'
        ? JSON.parse(market.outcomePrices)
        : market.outcomePrices;
      const price = prices?.[0];
      if (price === undefined || price === null || price === '') return [];
      let tokenIds;
      try {
        tokenIds = typeof market.clobTokenIds === 'string'
          ? JSON.parse(market.clobTokenIds)
          : market.clobTokenIds;
      } catch {
        tokenIds = undefined;
      }
      return [{ id: String(market.id), price: Number(price), closed: market.closed === true, tokenIds }];
    } catch {
      return [];
    }
  });
  return { checkedAt: Date.now(), quotes };
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, 405, 0);
    }

    const url = new URL(request.url);
    const platform = url.searchParams.get('platform') || '';
    const event = url.searchParams.get('event') || '';

    if (!platform || !event) {
      return jsonResponse({ error: 'Missing platform or event parameter' }, 400, 0);
    }

    try {
      if (platform === 'Kalshi') {
        const result = await fetchKalshiEvent(event);
        return jsonResponse(result, 200, 15);
      }
      if (platform === 'Polymarket') {
        const result = await fetchPolymarketEvent(event);
        return jsonResponse(result, 200, 15);
      }
      return jsonResponse({ error: 'Unsupported platform' }, 400, 0);
    } catch (err) {
      return jsonResponse({ error: err.message || 'Upstream error' }, 502, 0);
    }
  },
};
