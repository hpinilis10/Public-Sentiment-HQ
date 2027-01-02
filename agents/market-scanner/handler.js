/**
 * Market Scanner (market-scanner) — Agent Handler
 * Role: Real-Time Signal & Catalyst Desk
 *
 * Scans Polymarket and Kalshi every morning at 6:00 AM ET for top moving markets
 * (heavy betting volume vs. platform average and sharp short-term odds swings)
 * across Politics, Culture, Finance, Tech, and Sports.
 *
 * Cross-exchange candidates must pass exact outcome wording and known end-day screening.
 * Full automated live scanner lives in ./scanner.mjs
 * Focus categories live in ./categories.json
 * Daily output is saved to reports/market-scanner/latest.md and latest.json
 */
import { runMarketScan } from './scanner.mjs';

export async function runAgent(input, tools, agent) {
  const { markdown } = await runMarketScan({ writeFiles: false });
  return markdown;
}
