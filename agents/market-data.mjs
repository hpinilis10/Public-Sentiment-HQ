export function safeNum(val, fallback = NaN) {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function parseJsonArray(val) {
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

export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function createExchangeFetcher(userAgent) {
  return async function fetchJson(url, timeoutMs = 20000, maxRetries = 3) {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {
            'Accept': 'application/json',
            'User-Agent': userAgent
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
  };
}

// Conservative editorial gate: matching titles or fuzzy scores do not establish the same event.
// Identical wording is only a research candidate, not proof of identical settlement rules.
export function hasSameOutcomeWording(story, candidate = story?.crossPlatformMatch) {
  const norm = value => typeof value === 'string' ? value.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").trim().replace(/\?$/, '').trim().replace(/\s+/g, ' ') : '';
  const q = norm(story?.question), other = norm(candidate?.question);
  const outcome = norm(story?.outcomeLabel), otherOutcome = norm(candidate?.outcomeLabel);
  return Boolean(candidate?.found && q && q === other && outcome && outcome === otherOutcome);
}

// A conservative scanner gate: explicitly similar questions are not enough. Require a matching known end day and validity of both prices. Even a pass is a wording candidate, not verified settlement equivalence.
export function isComparableMarketCandidate(source, candidate) {
  if (!source?.platform || !candidate?.platform || source.platform === candidate.platform) return false;
  if (!hasSameOutcomeWording(source, { ...candidate, found: true })) return false;
  const day = value => { const ts = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(ts) ? new Date(ts).toISOString().slice(0,10) : null; };
  const sourceEnd = day(source.endDate), candidateEnd = day(candidate.endDate);
  const validPrice = n => Number.isFinite(n) && n >= 0 && n <= 1;
  return Boolean(sourceEnd && sourceEnd === candidateEnd && validPrice(source.yesProb) && validPrice(candidate.yesProb));
}
