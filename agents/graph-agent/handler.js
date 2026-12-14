/**
 * Graph Agent (graph-agent) — Agent Handler
 * Role: Live Market Chart & Visual Data Desk
 *
 * Reads Market Scanner's Top 5 daily markets from reports/market-scanner/latest.json,
 * pulls live historical odds charts from Polymarket and Kalshi, and exports
 * publication-ready SVG, PNG, and interactive WordPress HTML embeds to reports/graph-agent/.
 *
 * Full automated live chart engine lives in ./grapher.mjs
 */
import { runGraphAgent } from './grapher.mjs';

export async function runAgent(input, tools, agent) {
  const { markdown } = await runGraphAgent({ writeFiles: false });
  return markdown;
}
