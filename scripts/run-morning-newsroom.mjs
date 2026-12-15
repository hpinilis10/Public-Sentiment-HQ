/**
 * Public Sentiment HQ — End-to-End Morning Newsroom Orchestrator
 *
 * Flow:
 *   1. Reads Market Scanner output (reports/market-scanner/latest.json)
 *      and Graph Agent output (reports/graph-agent/latest.json)
 *   2. News Researcher (Gemini) -> builds verified dossiers for top stories
 *   3. Article Writer (Gemini) -> writes articles + embeds Graph Agent charts
 *   4. Fact-Checker (Gemini) -> audits & fixes minor issues, sets verdict
 *   5. WordPress Publisher (agents/wordpress-publisher/handler.js) -> publishes to publicsentiment.news
 */

import fs from 'node:fs';
import path from 'node:path';
import { runAgent as publishToWordPress } from '../agents/wordpress-publisher/handler.js';

const ROOT = process.cwd();
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MAX_STORIES = Number(process.env.MAX_STORIES || 3);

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

async function callGemini(systemPrompt, userPrompt) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set. Add it in GitHub Repo Settings -> Secrets and variables -> Actions.');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json'
    }
  });

  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) throw new Error('Gemini returned an empty response.');
      return JSON.parse(text);
    }

    lastErr = new Error(`Gemini API error (${res.status}): ${data?.error?.message || JSON.stringify(data)}`);
    if ((res.status === 503 || res.status === 429 || res.status === 500) && attempt < 4) {
      const waitMs = 3000 * attempt;
      console.log(`Gemini busy (${res.status}), retrying in ${waitMs / 1000}s (attempt ${attempt}/4)...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    throw lastErr;
  }
  throw lastErr;
}

async function main() {
  console.log('=== Public Sentiment HQ: Morning Newsroom Pipeline ===');

  const scannerData = readJson('reports/market-scanner/latest.json');
  if (!scannerData) {
    throw new Error('Missing reports/market-scanner/latest.json. Run Market Scanner first.');
  }
  const graphData = readJson('reports/graph-agent/latest.json') || { charts: [] };

  // Pick top stories from Market Scanner
  const rawStories = Array.isArray(scannerData.topStories)
    ? scannerData.topStories
    : Array.isArray(scannerData.topOverall)
      ? scannerData.topOverall
      : Array.isArray(scannerData.topMovers)
        ? scannerData.topMovers
        : Array.isArray(scannerData.markets)
          ? scannerData.markets
          : Array.isArray(scannerData.stories)
            ? scannerData.stories
            : [];

  const stories = rawStories.slice(0, MAX_STORIES);
  if (stories.length === 0) {
    console.log('No market stories found in latest.json. Exiting cleanly.');
    return;
  }

  const researcherPrompt = readAgentPrompt('news-researcher');
  const writerPrompt = readAgentPrompt('article-writer');
  const checkerPrompt = readAgentPrompt('fact-checker');

  const results = [];

  for (let i = 0; i < stories.length; i++) {
    const story = stories[i];
    const chart = (graphData.charts || [])[i] || null;
    const title = story.question || story.title || story.topic || `Market Story ${i + 1}`;
    console.log(`\n--- Story ${i + 1}/${stories.length}: ${title} ---`);

    // 1. News Researcher
    console.log('[1/4] News Researcher building dossier...');
    const dossier = await callGemini(
      researcherPrompt,
      `Research this market mover and return JSON with keys: { "topic": string, "summary": string, "keyNumbers": string[], "sources": string[], "context": string }.\n\nMarket Data:\n${JSON.stringify(story, null, 2)}`
    );

    // 2. Article Writer
    console.log('[2/4] Article Writer drafting article...');
    const chartNote = chart
      ? `Embed chart reference: ${chart.embedPath || chart.title || 'Live Market Chart'} (${chart.url || ''})`
      : 'No chart available.';
    const draft = await callGemini(
      writerPrompt,
      `Write a publication-ready article from this dossier and chart info. Return JSON with keys: { "headline": string, "dek": string, "body": string, "category": "Politics"|"Culture"|"Finance"|"Tech"|"Sports", "tags": string[] }.\n\nDossier:\n${JSON.stringify(dossier, null, 2)}\n\nChart:\n${chartNote}`
    );

    // 3. Fact-Checker
    console.log('[3/4] Fact-Checker auditing draft...');
    const checked = await callGemini(
      checkerPrompt,
      `Audit this draft against the source market data and dossier. Fix any minor issues directly in the text. Return JSON with keys: { "verdict": "APPROVED"|"NEEDS REVIEW", "notes": string[], "headline": string, "dek": string, "body": string, "category": string, "tags": string[] }.\n\nMarket Data:\n${JSON.stringify(story, null, 2)}\n\nDossier:\n${JSON.stringify(dossier, null, 2)}\n\nDraft:\n${JSON.stringify(draft, null, 2)}`
    );

    // 4. WordPress Publisher
    console.log(`[4/4] WordPress Publisher (${checked.verdict})...`);
    const wpResult = await publishToWordPress({
      verdict: checked.verdict || 'APPROVED',
      headline: checked.headline || draft.headline,
      dek: checked.dek || draft.dek,
      body: checked.body || draft.body,
      category: checked.category || draft.category,
      tags: checked.tags || draft.tags || []
    });

    console.log(`WordPress result: ${wpResult.status} -> ${wpResult.postUrl || wpResult.message || 'Done'}`);
    results.push({
      topic: title,
      verdict: checked.verdict,
      wpStatus: wpResult.status,
      postUrl: wpResult.postUrl || null
    });
  }

  // Save run report
  const outDir = path.join(ROOT, 'reports', 'newsroom');
  fs.mkdirSync(outDir, { recursive: true });
  const summary = {
    ranAt: new Date().toISOString(),
    model: GEMINI_MODEL,
    storiesProcessed: results.length,
    results
  };
  fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  fs.writeFileSync(
    path.join(outDir, 'latest.md'),
    `# Morning Newsroom Run (${summary.ranAt})\n\n` +
      results.map((r, idx) => `${idx + 1}. **${r.topic}** — Verdict: \`${r.verdict}\` · WordPress: \`${r.wpStatus}\`${r.postUrl ? ` ([View](${r.postUrl}))` : ''}`).join('\n') +
      '\n',
    'utf8'
  );
  console.log('\n=== Morning Newsroom Pipeline Complete ===');
}

main().catch((err) => {
  console.error('Pipeline failed:', err.message || err);
  process.exit(1);
});
