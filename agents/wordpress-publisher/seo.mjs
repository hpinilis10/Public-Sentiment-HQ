/**
 * Direct WordPress REST writes for Yoast SEO >=29.0.
 * https://developer.yoast.com/customization/apis/post-meta-rest-api/
 *
 * Save metadata separately from the post/page itself: an unavailable field or a
 * limited app-password role must not cause an already-published article to be
 * recreated, or interrupt the rest of the morning newsroom.
 */
export const SEO_UTILITY_PAGES = ['search-results', 'flow-home', 'flow-markets', 'flow-article'];

export function yoastMetaGroups({ title, description, noindex, canonical, newsArticle = false }) {
  const general = {};
  const advanced = {};
  if (title) general._yoast_wpseo_title = String(title);
  if (description) general._yoast_wpseo_metadesc = String(description);
  // Yoast stores 1 = noindex, 2 = index, 0 = inherit (all as strings).
  if (typeof noindex === 'boolean') advanced['_yoast_wpseo_meta-robots-noindex'] = noindex ? '1' : '2';
  if (canonical) advanced._yoast_wpseo_canonical = String(canonical);
  if (newsArticle) advanced._yoast_wpseo_schema_article_type = 'NewsArticle';
  return [{ name: 'general', meta: general }, { name: 'advanced', meta: advanced }]
    .filter(({ meta }) => Object.keys(meta).length > 0);
}

export async function saveYoastMeta({
  siteUrl, kind, id, authHeader, fetchImpl = fetch, ...settings
}) {
  if (!['posts', 'pages'].includes(kind) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
    return { ok: false, issues: ['No valid WordPress post/page ID for Yoast metadata.'] };
  }
  const issues = [];
  const groups = yoastMetaGroups(settings);
  for (const { name, meta } of groups) {
    try {
      const res = await fetchImpl(`${siteUrl.replace(/\/$/, '')}/wp-json/wp/v2/${kind}/${id}?context=edit`, {
        method: 'POST',
        headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ meta }),
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) {
        issues.push(`Yoast ${name} metadata returned HTTP ${res.status}; verify REST permissions and plugin version.`);
        continue;
      }
      const saved = await res.json();
      const missing = Object.entries(meta)
        .filter(([key, value]) => String(saved?.meta?.[key] ?? '') !== value)
        .map(([key]) => key);
      if (missing.length) issues.push(`WordPress did not confirm Yoast fields: ${missing.join(', ')}.`);
    } catch {
      issues.push(`Could not confirm Yoast ${name} metadata (network or response error).`);
    }
  }
  return { ok: issues.length === 0, issues };
}
