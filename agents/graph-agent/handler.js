/**
 * Graph Agent (graph-agent) — Agent Handler
 * Role: Live Market Chart & Visual Data Desk
 *
 * Reads Market Scanner's Top 5 daily markets from reports/market-scanner/latest.json,
 * pulls live historical odds charts from Polymarket and Kalshi, and exports
 * interactive 3-view WordPress HTML embeds (no SVG/PNG) to reports/graph-agent/.
 *
 * Editorial v2 renderer preserves venue-specific URLs and withholds non-identical outcome comparisons.
 * Full automated live chart engine lives in ./grapher.mjs
 */
import { runGraphAgent } from './grapher.mjs';

export async function runAgent(input, tools, agent) {
  const { markdown } = await runGraphAgent({ writeFiles: false });
  return markdown;
}
