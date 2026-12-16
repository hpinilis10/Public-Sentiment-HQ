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
 *   6. WordPress Publisher (agents/wordpress-publisher/handler.js) -> publishes to publicsentiment.news
 */

import fs from 'node:fs';
import path from 'node:path';
import { runAgent as publishToWordPress } from '../agents/wordpress-publisher/handler.js';

const ROOT = process.cwd();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

// Start with gemini-3.6-flash, with instant failover to fast/high-quota gemini-3.1-flash-lite on 503/429/404.
const MODEL_CANDIDATES = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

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
    throw new Error(`Model did not return valid JSON. Preview: ${cleaned.slice(0, 180)}`);
  }
}

async function callGeminiSingle(model, systemPrompt, userPrompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const useThinking = !noThinkingModels.has(model);
  const generationConfig = {
    temperature: 0.35,
    maxOutputTokens: 8192,
    responseMimeType: 'application/json',
    ...(useThinking ? { thinkingConfig: { thinkingLevel: 'low' } } : {})
  };
  const payload = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(90000)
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
    if (res.status === 400 && useThinking && /thinking|unknown name|invalid json payload/i.test(message)) {
      console.log(`${model} does not support thinkingConfig, retrying with standard config...`);
      noThinkingModels.add(model);
      return callGeminiSingle(model, systemPrompt, userPrompt);
    }
    const err = new Error(`Gemini API error (${res.status}) on ${model}: ${message}`);
    err.status = res.status;
    err.isHardQuotaZero = /limit:\s*0|quota.*billing|exceeded your current quota/i.test(message);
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

  const orderedModels = [activeModel, ...MODEL_CANDIDATES.filter((m) => m !== activeModel)];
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
        if (status === 404 || (status === 429 && err.isHardQuotaZero)) {
          console.log(`${model} unavailable on this plan (${status}), trying next Gemini model...`);
          break;
        }

        // Timeout -> retry once, then fail over to next model
        if (isTimeout) {
          if (attempt < 2) {
            console.log(`${model} timed out after 90s, retrying once...`);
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
    crossPlatformMatch: story.crossPlatformMatch || null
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
  const researcherPrompt = readAgentPrompt('news-researcher');
  const writerPrompt = readAgentPrompt('article-writer');
  const checkerPrompt = readAgentPrompt('fact-checker');

  const results = [];

  for (let i = 0; i < stories.length; i++) {
    const story = stories[i];
    const cleanStory = summarizeStoryForPrompt(story);
    const chart = matchChartForStory(story, i, graphData.charts);
    const chartEmbedUrl = chart?.urls?.embedUrl || '';
    const topicTitle = cleanStory.eventTitle || cleanStory.question || `Market Story ${i + 1}`;
    const storyCategory = cleanStory.category || chart?.category || 'Finance';

    console.log(`\n--- Story ${i + 1}/${stories.length}: ${topicTitle} [${storyCategory}] ---`);

    try {
      // 1. Live Google News RSS + News Researcher
      console.log('[1/4] News Researcher fetching live news & building dossier...');
      const liveHeadlines = await fetchLiveNewsHeadlines(topicTitle);
      console.log(`      Found ${liveHeadlines.length} live news headlines`);

      const researchRes = await callGemini(
        researcherPrompt,
        `Today's date is ${todayET}. Using the market data and live news headlines below, build a verified research dossier explaining why this prediction market is moving or attracting volume. Do not invent facts or quotes not supported by the provided headlines or market data.\nReturn ONLY valid JSON with keys:\n{ "topic": string, "verifiedFacts": string[], "whyOddsMoved": string, "publicChatter": string, "sources": string[], "context": string }\n\nMarket Data:\n${JSON.stringify(cleanStory, null, 2)}\n\nLive News Headlines:\n${JSON.stringify(liveHeadlines, null, 2)}`
      );
      const dossier = researchRes.data;
      console.log(`      Research done via ${researchRes.model}`);
      await sleep(2000);

      // 2. Article Writer
      console.log('[2/4] Article Writer drafting article...');
      const chartContext = chart
        ? {
            title: chart.eventTitle,
            platforms: chart.platforms,
            embedUrl: chartEmbedUrl,
            polymarketUrl: chart.polymarketSummary?.url || null,
            kalshiUrl: chart.kalshiSummary?.url || null
          }
        : null;

      const writerRes = await callGemini(
        writerPrompt,
        `Today's date is ${todayET}. Write a medium-length, engaging WSJ/Morning Brew style article based on this market data and research dossier.\nInclude a "## Public Chatter" section if applicable, and end with a short paragraph referencing the prediction market responsibly.\nPut a standalone line "[CHART]" right after the opening paragraph where the interactive market chart should appear.\nReturn ONLY valid JSON with keys:\n{ "headline": string, "dek": string, "body": string, "category": "Politics"|"Culture"|"Finance"|"Tech"|"Sports", "tags": string[] }\n\nCategory Hint: ${storyCategory}\n\nMarket Data:\n${JSON.stringify(cleanStory, null, 2)}\n\nResearch Dossier:\n${JSON.stringify(dossier, null, 2)}\n\nLive Chart Info:\n${JSON.stringify(chartContext, null, 2)}`
      );
      const draft = writerRes.data;
      console.log(`      Draft done via ${writerRes.model}`);
      await sleep(2000);

      // 3. Fact-Checker
      console.log('[3/4] Fact-Checker auditing draft...');
      const checkRes = await callGemini(
        checkerPrompt,
        `Today's date is ${todayET}. Audit this draft against the market data and dossier. Fix minor factual, math, timestamp, or style issues directly in the returned headline/dek/body. Auto-approve if confident; use "NEEDS REVIEW" only if there is a major unresolved error.\nKeep the standalone "[CHART]" line in the body so the live chart stays embedded.\nReturn ONLY valid JSON with keys:\n{ "verdict": "APPROVED"|"NEEDS REVIEW", "notes": string[], "headline": string, "dek": string, "body": string, "category": "Politics"|"Culture"|"Finance"|"Tech"|"Sports", "tags": string[] }\n\nMarket Data:\n${JSON.stringify(cleanStory, null, 2)}\n\nResearch Dossier:\n${JSON.stringify(dossier, null, 2)}\n\nDraft Article:\n${JSON.stringify(draft, null, 2)}`
      );
      const checked = checkRes.data ?? {};
      const verdict = typeof checked.verdict === 'string' && checked.verdict.trim().toUpperCase() === 'APPROVED'
        ? 'APPROVED'
        : 'NEEDS REVIEW';
      console.log(`      Fact-Check verdict: ${verdict} (via ${checkRes.model})`);

      // 4. WordPress Publisher
      console.log(`[4/4] WordPress Publisher (${verdict})...`);
      const wpResult = await publishToWordPress({
        verdict,
        headline: checked.headline || draft.headline || topicTitle,
        dek: checked.dek || draft.dek || '',
        body: checked.body || draft.body || '',
        category: checked.category || draft.category || storyCategory,
        tags: checked.tags || draft.tags || [],
        chartEmbedUrl,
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
        headline: isPublished ? checked.headline || draft.headline || topicTitle : topicTitle,
        category: wpResult.category || storyCategory,
        verdict,
        modelUsed: activeModel,
        wpStatus: wpResult.status,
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
    storiesAttempted: stories.length,
    storiesPublished: results.filter((r) => r.wpStatus === 'publish').length,
    storiesPending: results.filter((r) => r.wpStatus === 'pending').length,
    results
  };
  fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');

  const mdLines = [
    `# Morning Newsroom Run (${todayET})`,
    '',
    `- **Completed:** ${summary.ranAt}`,
    `- **Model Used:** \`${activeModel}\``,
    `- **Published:** ${summary.storiesPublished}/${stories.length} stories`,
    `- **Pending Review:** ${summary.storiesPending} stories`,
    '',
    '## Stories',
    ...results.map((r) =>
      r.ok
        ? `${r.storyIndex}. **${r.headline}** (${r.category}) — Verdict: \`${r.verdict}\` · WordPress: \`${r.wpStatus}\`${r.postUrl ? ` · [Open Post](${r.postUrl})` : ''}`
        : `${r.storyIndex}. **${r.topic}** (${r.category}) — **Failed:** ${r.error}`
    ),
    ''
  ];
  fs.writeFileSync(path.join(outDir, 'latest.md'), mdLines.join('\n'), 'utf8');

  console.log(`\n=== Morning Newsroom Pipeline Complete (${summary.storiesPublished}/${stories.length} published, ${summary.storiesPending} pending review) ===`);
  if (!results.some((r) => r.ok)) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Pipeline failed:', err.message || err);
  process.exit(1);
});
