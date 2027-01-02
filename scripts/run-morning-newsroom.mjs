/**
 * Public Sentiment HQ — End-to-End Morning Newsroom Orchestrator
 *
 * Flow:
 *   1. Reads Market Scanner output (reports/market-scanner/latest.json)
 *      and Graph Agent output (reports/graph-agent/latest.json)
 *   2. Fetches live breaking headlines from Google News RSS (free, no quota limits)
 *   3. News Researcher (Gemini) -> builds verified dossier + Public Chatter
 *   4. Article Writer (Gemini) -> writes WSJ/Morning Brew style article + embeds live Graph Agent chart
 *   5. Fact-Checker (Gemini) -> audits & auto-fixes minor issues, sets APPROVED or NEEDS REVIEW
 *   6. Researcher and writer revise flagged articles for up to three more fact-checks
 *   7. Image Generator -> sources or creates and uploads a featured image
 *   8. WordPress Publisher -> publishes approved articles and saves the rest as drafts
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAgent as createFeaturedImage } from '../agents/image-generator/handler.js';
import { runAgent as publishToWordPress } from '../agents/wordpress-publisher/handler.js';
import { hasSameOutcomeWording } from '../agents/market-data.mjs';

const ROOT = process.cwd();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const MAX_REVISION_ROUNDS = 3;

// Start with Gemini 4 Neon at medium effort, with automatic failover if unavailable on the API plan or temporarily busy.
export const MODEL_CANDIDATES = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  'gemini-4-neon',
  'gemini-4-hydrogen',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite'
].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

const VALID_THINKING_LEVELS = new Set(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH', 'XHIGH']);
const requestedThinkingLevel = String(process.env.GEMINI_THINKING_LEVEL || 'medium').trim().toUpperCase();
export const THINKING_LEVEL = VALID_THINKING_LEVELS.has(requestedThinkingLevel) ? requestedThinkingLevel : 'MEDIUM';
const REQUEST_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || 180000);

let activeModel = MODEL_CANDIDATES[0];
const noThinkingModels = new Set();

function readJson(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function readAgentPrompt(agentId) {
  const full = path.join(ROOT, 'agents', agentId, 'agent.md');
  if (!fs.existsSync(full)) return `You are the ${agentId} agent.`;
  return fs.readFileSync(full, 'utf8');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeXml(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetches recent live headlines via Google News RSS (free, reliable, no API key required).
 */
async function fetchLiveNewsHeadlines(query) {
  try {
    const cleanQuery = String(query || '')
      .replace(/_+/g, ' ')
      .replace(/[?!:."()]/g, ' ')
      .replace(/\b(by|will|the)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'PublicSentimentHQ/1.0 (+https://publicsentiment.news)' },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;
    while ((match = itemRegex.exec(xml)) !== null && items.length < 8) {
      const block = match[1];
      const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
      const pubDate = decodeXml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
      const source = decodeXml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '');
      const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '');
      if (title) items.push({ title, source, pubDate, link });
    }
    return items;
  } catch {
    return [];
  }
}

function extractJson(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new SyntaxError(`Model did not return valid JSON. Preview: ${cleaned.slice(0, 180)}`);
  }
}

export function buildGeminiPayload(systemPrompt, userPrompt, { useThinking = true } = {}) {
  const generationConfig = {
    maxOutputTokens: 32768,
    responseMimeType: 'application/json',
    ...(useThinking ? { thinkingConfig: { thinkingLevel: THINKING_LEVEL } } : {})
  };
  return {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig
  };
}

export async function callGeminiSingle(model, systemPrompt, userPrompt, { fetchImpl = fetch, apiKey = GEMINI_API_KEY } = {}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const useThinking = !noThinkingModels.has(model);
  const payload = buildGeminiPayload(systemPrompt, userPrompt, { useThinking });

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  const textBody = await res.text();
  let data = {};
  try {
    data = JSON.parse(textBody);
  } catch {
    data = { raw: textBody.slice(0, 300) };
  }

  if (!res.ok) {
    const message = data?.error?.message || JSON.stringify(data);
    // If a model does not accept thinkingConfig, disable it for this model and retry once cleanly.
    if (res.status === 400 && useThinking && !/free.?tier|paid.?tier|billing/i.test(message) && /thinking|unknown name|invalid json payload/i.test(message)) {
      console.log(`${model} does not support thinkingConfig, retrying with standard config...`);
      noThinkingModels.add(model);
      return callGeminiSingle(model, systemPrompt, userPrompt, { fetchImpl, apiKey });
    }
    const err = new Error(`Gemini API error (${res.status}) on ${model}: ${message}`);
    err.status = res.status;
    err.isHardQuotaZero = /limit:\s*0|quota.*billing|exceeded your current quota|free.?tier|paid.?tier|billing/i.test(message);
    throw err;
  }

  const candidate = data?.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') {
    console.warn(`Warning: ${model} hit MAX_TOKENS limit.`);
  }

  const parts = candidate?.content?.parts || [];
  // Exclude internal reasoning/thought parts so JSON parsing reads only the final answer.
  const outputParts = parts.filter((p) => !p.thought && typeof p.text === 'string');
  const text = (outputParts.length > 0 ? outputParts : parts)
    .map((p) => p.text || '')
    .join('\n')
    .trim();

  if (!text) {
    const err = new Error(`Gemini (${model}) returned an empty response.`);
    err.status = 502;
    throw err;
  }

  return extractJson(text);
}

async function callGemini(systemPrompt, userPrompt) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set. Add it in GitHub Repo Settings -> Secrets and variables -> Actions.');
  }

  const orderedModels = [activeModel, ...MODEL_CANDIDATES.filter((model) => model !== activeModel)];
  let lastErr;

  for (const model of orderedModels) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const result = await callGeminiSingle(model, systemPrompt, userPrompt);
        activeModel = model;
        return { data: result, model };
      } catch (err) {
        lastErr = err;
        const status = err.status || 0;
        const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';

        // Model retired or not enabled on this API plan -> move to next model immediately
        if (status === 404 || status === 403 || ((status === 429 || status === 400) && err.isHardQuotaZero)) {
          console.log(`${model} unavailable on this plan (${status}): ${err.message.slice(0, 180)} — trying next Gemini model...`);
          break;
        }

        // Timeout -> retry once, then fail over to next model
        if (isTimeout) {
          if (attempt < 2) {
            console.log(`${model} timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s, retrying once...`);
            await sleep(3000);
            continue;
          }
          console.log(`${model} timed out twice, trying next Gemini model...`);
          break;
        }

        // Temporary 503 high demand or per-minute 429 rate limit -> back off and retry
        if (status === 503 || status === 429 || status === 500 || status === 502) {
          if (attempt < 4) {
            const waitMs = attempt * 5000; // 5s, 10s, 15s
            console.log(`${model} busy (${status}), retrying in ${waitMs / 1000}s (attempt ${attempt}/4)...`);
            await sleep(waitMs);
            continue;
          }
          console.log(`${model} still busy after retries, trying next Gemini model...`);
          break;
        }

        // JSON formatting hiccup -> quick retry once
        if (attempt < 2) {
          console.log(`Retrying ${model} after error: ${err.message}`);
          await sleep(2000);
          continue;
        }
        break;
      }
    }
  }

  throw lastErr || new Error('All Gemini models failed.');
}

function summarizeStoryForPrompt(story) {
  return {
    platform: story.platform,
    eventTitle: story.eventTitle,
    question: story.question,
    outcomeLabel: story.outcomeLabel,
    category: story.category?.label || story.category || 'Finance',
    yesProbabilityPct: typeof story.yesProb === 'number' ? Number((story.yesProb * 100).toFixed(1)) : null,
    change24hPts: typeof story.delta24hPts === 'number' ? Number(story.delta24hPts.toFixed(1)) : null,
    change1hPts: typeof story.delta1hPts === 'number' ? Number(story.delta1hPts.toFixed(1)) : null,
    volume24h: story.volume24h,
    totalVolume: story.totalVolume,
    url: story.url,
    reasons: story.reasons || [],
    crossPlatformMatch: hasSameOutcomeWording(story) ? { ...story.crossPlatformMatch, comparisonNote: 'Similar wording only; settlement rules must be verified before stating equivalence or comparing prices.' } : null
  };
}

function matchChartForStory(story, index, charts) {
  if (!Array.isArray(charts) || charts.length === 0) return null;
  return (
    charts.find((c) => c.storyIndex === index + 1) ||
    charts.find((c) => c.eventTitle && story.eventTitle && c.eventTitle === story.eventTitle) ||
    charts[index] ||
    null
  );
}

async function prepareArticle({ todayET, storyCategory, cleanStory, liveHeadlines, chartContext, prompts }) {
  const marketData = JSON.stringify(cleanStory, null, 2);
  const headlines = JSON.stringify(liveHeadlines, null, 2);
  const chartData = JSON.stringify(chartContext, null, 2);

  let dossier;
  let article;
  let feedback = '';
  let verdict = 'NEEDS REVIEW';
  let revisionRounds = 0;

  for (let round = 0; round <= MAX_REVISION_ROUNDS; round++) {
    revisionRounds = round;
    if (round > 0) {
      console.log(`      Revision round ${round}/${MAX_REVISION_ROUNDS}`);
    }

    const previousDossier = feedback ? JSON.stringify(dossier, null, 2) : '';
    const previousDraft = feedback ? JSON.stringify(article, null, 2) : '';
    const revisionResearch = feedback
      ? `\nRecheck the previous dossier and draft against the source material below. Address each fact-check issue. Flag claims that remain unsupported so the writer can remove them.\n\nFact-Checker feedback:\n${feedback}\n\nPrevious Dossier:\n${previousDossier}\n\nPrevious Draft:\n${previousDraft}`
      : '';
    const revisionWriting = feedback
      ? `\nRevise the previous draft using the updated dossier and the Fact-Checker feedback. Fix supported claims and remove any that still lack evidence.\n\nFact-Checker feedback:\n${feedback}\n\nPrevious Draft:\n${previousDraft}`
      : '';
    const revisionChecking = feedback
      ? `\nVerify that the revised draft addresses this feedback and audit it for any new issues.\n\nPrevious Fact-Checker feedback:\n${feedback}`
      : '';

    try {
      console.log('[1/4] News Researcher building dossier...');
      const researchRes = await callGemini(
        prompts.researcher,
        `Today's date is ${todayET}. Using only supplied market data and retrieved news evidence below, build a source-aware research dossier covering the real-world timeline and background events leading up to the current state, what is at stake next, what may explain the shift only when supported, and attributable Public Chatter. Distinguish headline leads from verified evidence; do not pretend to have searched social platforms or read full source articles if not retrieved. Use only supplied source links. If no attributable commentary is present, explicitly say unavailable in publicChatter. Never invent URLs, quotes, historical figures or causal explanations.${revisionResearch}\nReturn ONLY valid JSON with keys:\n{ "topic": string, "backgroundTimeline": string[], "verifiedFacts": string[], "currentStateAndOutlook": string, "whyOddsMoved": string, "publicChatter": string, "sources": string[], "context": string }\n\nMarket Data:\n${marketData}\n\nLive News Headlines:\n${headlines}`
      );
      dossier = researchRes.data;
      const dossierData = JSON.stringify(dossier, null, 2);
      console.log(`      Research done via ${researchRes.model}`);
      await sleep(2000);

      console.log('[2/4] Article Writer drafting article...');
      const writerRes = await callGemini(
        prompts.writer,
        `Today's date is ${todayET}. Write an original Public Sentiment Editorial Playbook v2 article based on this market data and research dossier, typically 400–700 words, with an intelligent, balanced, conversational voice, restrained personality and flexible story-specific headings. Focus on the real-world story, the events leading up to the current state, and what happens next—NOT a recap of betting volume or odds swings. Frame the headline and opening around the real-world development and forward-looking stakes ("reading the future"), rather than leading with contract names, dollar volume, or percentage-point jumps. Aim for two to four meaningful market references when supported, including a natural probability early and conditional implications later; never repeat numbers to fill a quota. Attribute venue, outcome, Eastern Time snapshot and window. Market-implied prices are not representative polling, guarantees or causal proof; do not assert cross-platform equivalence unless outcome, deadlines and settlement terms are verified; report changes in percentage points and never invent missing historical data. Walk the reader clearly through all necessary context and the sequence of events leading up to the current state so someone with no prior knowledge understands how we got here and what is on the line. Build a smooth narrative transition from the current state of events into a "## Public Chatter" section (when applicable) that includes attributable relevant commentary, expert opinions, public reactions and competing forward-looking arguments, clearly distinguishing fact, opinion and speculation. Omit the section when the dossier lacks substantive attributable discussion; never invent social chatter. Close with a short, grounded final paragraph that ties back to the prediction market as a measure of market expectations, identifying what to watch next without encouraging gambling. Link factual claims to the sources identified in the dossier and clearly qualify any unconfirmed explanations.${revisionWriting}\nPut a standalone line "[CHART]" right after the opening paragraph where the interactive market chart should appear.\nReturn ONLY valid JSON with keys:\n{ "headline": string, "dek": string, "body": string, "category": "Politics"|"Culture"|"Finance"|"Tech"|"Sports", "tags": string[] }\n\nCategory Hint: ${storyCategory}\n\nMarket Data:\n${marketData}\n\nResearch Dossier:\n${dossierData}\n\nLive Chart Info:\n${chartData}`
      );
      const draft = writerRes.data ?? {};
      article = draft;
      console.log(`      Draft done via ${writerRes.model}`);
      await sleep(2000);

      console.log('[3/4] Fact-Checker auditing draft...');
      const checkRes = await callGemini(
        prompts.checker,
        `Today's date is ${todayET}. Audit this draft against the market data and dossier. Verify every factual claim, timeline event, source link, and any market figure mentioned. Confirm meaningful, nonrepetitive market references as supported (target two to four, never a quota); verify venue, exact outcome, percentage-point math, time window and Eastern Time snapshot. Preserve narrative-first balanced voice and flexible headings; markets are not polls or guarantees. Verify that any "## Public Chatter" section is attributable and distinguishes opinion, speculation and verified reporting; remove unsupported claims and omit when evidence is absent. Fix minor factual, math, timestamp, or style issues directly in the returned headline/dek/body. Auto-approve if confident; use "NEEDS REVIEW" if there is a major unresolved error and give specific blocking issues in notes.${revisionChecking}\nKeep the standalone "[CHART]" line in the body so the live chart stays embedded.\nReturn ONLY valid JSON with keys:\n{ "verdict": "APPROVED"|"NEEDS REVIEW", "notes": string[], "headline": string, "dek": string, "body": string, "category": "Politics"|"Culture"|"Finance"|"Tech"|"Sports", "tags": string[] }\n\nMarket Data:\n${marketData}\n\nResearch Dossier:\n${dossierData}\n\nDraft Article:\n${JSON.stringify(draft, null, 2)}`
      ).catch((error) => {
        if (!(error instanceof SyntaxError)) throw error;
        return { data: null, model: activeModel };
      });
      const checked = checkRes.data ?? {};
      const returnedVerdict = typeof checked.verdict === 'string' ? checked.verdict.trim().toUpperCase() : '';
      const notes = Array.isArray(checked.notes) ? checked.notes.filter((note) => typeof note === 'string' && note.trim()) : [];
      article = {
        headline: checked.headline || draft.headline,
        dek: checked.dek || draft.dek,
        body: checked.body || draft.body,
        category: checked.category || draft.category,
        tags: checked.tags || draft.tags
      };

      if (returnedVerdict === 'APPROVED') {
        verdict = 'APPROVED';
        console.log(`      Fact-Check verdict: APPROVED (via ${checkRes.model})`);
        break;
      }

      const reviewReason = returnedVerdict === 'NEEDS REVIEW'
        ? 'The Fact-Checker requested changes. Re-audit the draft where the feedback is incomplete.'
        : 'The Fact-Checker returned a missing or unrecognized verdict. Re-audit the entire draft.';
      feedback = [reviewReason, ...notes].join('\n');
      console.log(`      Fact-Check verdict: NEEDS REVIEW (via ${checkRes.model})`);
    } catch (error) {
      if (round === 0) throw error;
      console.warn(`      Revision round ${round} failed: ${error.message}`);
    }
  }

  return { article, verdict, revisionRounds };
}

async function main() {
  console.log('=== Public Sentiment HQ: Morning Newsroom Pipeline ===');

  const scannerData = readJson('reports/market-scanner/latest.json');
  if (!scannerData) {
    throw new Error('Missing reports/market-scanner/latest.json. Run Market Scanner first.');
  }
  const graphData = readJson('reports/graph-agent/latest.json') || { charts: [] };

  const rawStories = Array.isArray(scannerData.topStories)
    ? scannerData.topStories
    : Array.isArray(scannerData.topOverall)
      ? scannerData.topOverall
      : [];

  const targetCount = Number(process.env.MAX_STORIES || scannerData.dailyArticleTarget || 5);
  const stories = rawStories.slice(0, targetCount);

  if (stories.length === 0) {
    console.log('No market stories found in reports/market-scanner/latest.json. Exiting cleanly.');
    return;
  }

  const todayET = scannerData.dateET || new Date().toISOString().slice(0, 10);
  const prompts = {
    researcher: readAgentPrompt('news-researcher'),
    writer: readAgentPrompt('article-writer'),
    checker: readAgentPrompt('fact-checker')
  };

  const results = [];

  for (let i = 0; i < stories.length; i++) {
    const story = stories[i];
    const cleanStory = { ...summarizeStoryForPrompt(story), scanSnapshotAt: scannerData.generatedAtISO || null };
    const chart = matchChartForStory(story, i, graphData.charts);
    const chartEmbedUrl = chart?.urls?.embedUrl || '';
    const topicTitle = cleanStory.eventTitle || cleanStory.question || `Market Story ${i + 1}`;
    const storyCategory = cleanStory.category || chart?.category || 'Finance';

    console.log(`\n--- Story ${i + 1}/${stories.length}: ${topicTitle} [${storyCategory}] ---`);

    try {
      // 1. Live Google News RSS + News Researcher
      console.log('      Fetching live news headlines...');
      const liveHeadlines = await fetchLiveNewsHeadlines(topicTitle);
      console.log(`      Found ${liveHeadlines.length} live news headlines`);

      const chartContext = chart
        ? {
            title: chart.eventTitle,
            platforms: chart.platforms,
            embedUrl: chartEmbedUrl,
            polymarketUrl: chart.polymarketSummary?.url || null,
            kalshiUrl: chart.kalshiSummary?.url || null
          }
        : null;

      const { article, verdict, revisionRounds } = await prepareArticle({
        todayET,
        storyCategory,
        cleanStory,
        liveHeadlines,
        chartContext,
        prompts
      });

      let image = { status: 'none', mediaId: null };
      const imageReviews = [];
      try {
        image = await createFeaturedImage({ story, article, date: todayET, reviews: imageReviews });
        console.log(`      Featured image: ${image.status} (WordPress media ${image.mediaId || 'none'})`);
      } catch (error) {
        imageReviews.push({ kind: 'none', outcome: 'unavailable', reason: error.message });
        console.warn(`      Featured image unavailable (no category default): ${error.message}`);
      }

      // 4. WordPress Publisher
      console.log(`[4/4] WordPress Publisher (${verdict === 'APPROVED' ? 'APPROVED' : 'save draft'})...`);
      const wpResult = await publishToWordPress({
        verdict,
        saveAsDraft: true,
        featuredMediaId: image.mediaId,
        generatedFeaturedImage: image.kind === 'illustration',
        featuredPhotoCredit: image.credit,
        headline: article.headline || topicTitle,
        dek: article.dek || '',
        metaTitle: article.metaTitle || '',
        metaDescription: article.metaDescription || '',
        body: article.body || '',
        category: article.category || storyCategory,
        tags: article.tags || [],
        chartEmbedUrl,
        marketSourceUrl: cleanStory.url,
        marketPlatform: cleanStory.platform,
        chartTitle: chart?.eventTitle || topicTitle
      });

      if (!wpResult.ok) {
        const errDetail = typeof wpResult.error === 'string'
          ? wpResult.error
          : JSON.stringify(wpResult.error || {}).slice(0, 260);
        throw new Error(`WordPress upload failed (${wpResult.status || 'error'}): ${errDetail}`);
      }

      const isPublished = wpResult.status === 'publish';
      const postUrl = isPublished ? wpResult.link || wpResult.postUrl || null : null;
      console.log(`      Saved (${wpResult.status}${wpResult.updatedExisting ? ', updated existing' : ''})${postUrl ? `: ${postUrl}` : ''}`);

      results.push({
        storyIndex: i + 1,
        topic: topicTitle,
        headline: isPublished ? article.headline || topicTitle : topicTitle,
        category: wpResult.category || storyCategory,
        verdict,
        revisionRounds,
        modelUsed: activeModel,
        thinkingLevel: THINKING_LEVEL.toLowerCase(),
        wpStatus: wpResult.status,
        updatedExisting: wpResult.updatedExisting || false,
        seoMetadata: wpResult.seoMetadata || null,
        featuredImageStatus: image.status,
        featuredImageKind: image.kind || 'category',
        featuredImageSource: image.credit?.sourceUrl || null,
        featuredImageReviews: imageReviews,
        featuredMediaId: image.mediaId || null,
        postId: isPublished ? wpResult.postId || null : null,
        postUrl,
        chartEmbedUrl: chartEmbedUrl || null,
        ok: true
      });
    } catch (storyErr) {
      console.error(`      ERROR on Story ${i + 1}: ${storyErr.message}`);
      results.push({
        storyIndex: i + 1,
        topic: topicTitle,
        category: storyCategory,
        ok: false,
        error: storyErr.message
      });
    }

    if (i < stories.length - 1) {
      await sleep(3000);
    }
  }

  // Save morning run report
  const outDir = path.join(ROOT, 'reports', 'newsroom');
  fs.mkdirSync(outDir, { recursive: true });
  const summary = {
    dateET: todayET,
    ranAt: new Date().toISOString(),
    activeModel,
    thinkingLevel: THINKING_LEVEL.toLowerCase(),
    storiesAttempted: stories.length,
    storiesPublished: results.filter((r) => r.wpStatus === 'publish').length,
    storiesPending: results.filter((r) => r.wpStatus === 'pending').length,
    storiesDrafted: results.filter((r) => r.wpStatus === 'draft').length,
    results
  };
  fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');

  const mdLines = [
    `# Morning Newsroom Run (${todayET})`,
    '',
    `- **Completed:** ${summary.ranAt}`,
    `- **Model Used:** \`${activeModel}\` (thinking effort: \`${THINKING_LEVEL.toLowerCase()}\`)`,
    `- **Published:** ${summary.storiesPublished}/${stories.length} stories`,
    `- **Saved as Drafts:** ${summary.storiesDrafted} stories`,
    '',
    '## Stories',
    ...results.map((r) =>
      r.ok
        ? `${r.storyIndex}. **${r.headline}** (${r.category}) — Verdict: \`${r.verdict}\` · Revision rounds: ${r.revisionRounds} · WordPress: \`${r.wpStatus}\`${r.postUrl ? ` · [Open Post](${r.postUrl})` : ''}`
        : `${r.storyIndex}. **${r.topic}** (${r.category}) — **Failed:** ${r.error}`
    ),
    ''
  ];
  fs.writeFileSync(path.join(outDir, 'latest.md'), mdLines.join('\n'), 'utf8');

  console.log(`\n=== Morning Newsroom Pipeline Complete (${summary.storiesPublished}/${stories.length} published, ${summary.storiesDrafted} saved as drafts) ===`);
  if (!results.some((r) => r.ok)) {
    process.exit(1);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error('Pipeline failed:', err.message || err);
    process.exit(1);
  });
}
