(function () {
  'use strict';

  const interval = 45000;
  const maxAge = 90000;
  const eventKey = (platform, event) => platform + ':' + event;

  function createClient(feedUrl) {
    const cached = new Map();
    const pending = new Map();

    async function requestQuotes(platform, event) {
      if (feedUrl) {
        const url = new URL(feedUrl);
        url.searchParams.set('platform', platform);
        url.searchParams.set('event', event);
        const response = await fetch(url, { signal: AbortSignal.timeout(10000), credentials: 'omit' });
        if (!response.ok) throw new Error('Live odds request failed');
        return response.json();
      }
      if (platform !== 'Polymarket') throw new Error('Live odds feed is not configured');
      const response = await fetch('https://gamma-api.polymarket.com/events/' + encodeURIComponent(event), {
        signal: AbortSignal.timeout(8000), credentials: 'omit'
      });
      if (!response.ok) throw new Error('Polymarket request failed');
      const data = await response.json();
      const quotes = (data.markets || []).flatMap(market => {
        try {
          const prices = typeof market.outcomePrices === 'string' ? JSON.parse(market.outcomePrices) : market.outcomePrices;
          const price = prices?.[0];
          if (price === undefined || price === null || price === '') return [];
          let tokenIds;
          try {
            tokenIds = typeof market.clobTokenIds === 'string' ? JSON.parse(market.clobTokenIds) : market.clobTokenIds;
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

    async function getEvent(platform, event, force = false) {
      const key = eventKey(platform, event);
      const previous = cached.get(key);
      if (!force && previous && Date.now() - previous.checkedAt < interval) return previous;
      if (pending.has(key)) return pending.get(key);

      const request = (async () => {
        try {
          const result = await requestQuotes(platform, event);
          if (!Number.isFinite(result.checkedAt) || !Array.isArray(result.quotes)) throw new Error('Invalid live odds');
          const quotes = new Map();
          for (const quote of result.quotes) {
            if (quote.id && Number.isFinite(quote.price) && quote.price >= 0 && quote.price <= 1) {
              quotes.set(String(quote.id), quote);
            }
          }
          const entry = { checkedAt: result.checkedAt, quotes, stale: Date.now() - result.checkedAt > maxAge };
          cached.set(key, entry);
          return entry;
        } catch {
          return { ...previous, quotes: previous?.quotes || new Map(), stale: true };
        }
      })().finally(() => pending.delete(key));
      pending.set(key, request);
      return request;
    }

    return { getEvent };
  }

  function updateMarkedOdds(root, client) {
    const events = new Map();
    for (const element of root.querySelectorAll('[data-odds-market]')) {
      const { oddsPlatform, oddsEvent } = element.dataset;
      const key = eventKey(oddsPlatform, oddsEvent);
      if (!events.has(key)) events.set(key, { platform: oddsPlatform, event: oddsEvent, elements: [] });
      events.get(key).elements.push(element);
    }
    return Promise.all([...events.values()].map(async ({ platform, event, elements }) => {
      const { checkedAt, quotes, stale } = await client.getEvent(platform, event);
      for (const element of elements) {
        const quote = quotes.get(element.dataset.oddsMarket);
        if (!quote) {
          element.dataset.oddsState = element.dataset.oddsState === 'live' ? 'stale' : element.dataset.oddsState || 'snapshot';
          if (element.dataset.oddsState === 'stale') element.title = 'Last available quote';
          continue;
        }
        const percent = Math.round(quote.price * 100) + '%';
        element.dataset.oddsState = quote.closed ? 'closed' : stale ? 'stale' : 'live';
        element.dataset.oddsChecked = checkedAt;
        element.title = (quote.closed ? 'Closed. ' : stale ? 'Last available quote. ' : '') +
          'Checked ' + formatTime(checkedAt);
        if (element.hasAttribute('data-odds-bar')) {
          element.style.width = percent;
        } else {
          element.textContent = percent;
        }
        if (element.hasAttribute('data-radial-odds')) {
          element.closest('[data-node]')?.setAttribute('data-odds', percent);
        }
      }
    }));
  }

  function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  }

  window.PublicSentimentOdds = { createClient, updateMarkedOdds, formatTime, interval };
})();
