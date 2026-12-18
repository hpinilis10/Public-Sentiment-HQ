import { chartResizeScript, CHART_FALLBACK_HEIGHT, isArticleChart } from '../agents/graph-agent/resize-embed.js';

const apply = process.argv.includes('--apply');
const site = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/$/, '');
const username = process.env.WP_USERNAME;
const password = process.env.WP_APP_PASSWORD;
const headers = {};
if (apply) {
  if (!username || !password) throw new Error('WordPress application credentials are required with --apply.');
  headers.Authorization = 'Basic ' + Buffer.from(username + ':' + password).toString('base64');
}

function revise(content) {
  let charts = 0;
  const updated = content.replace(/<div\b[^>]*class="[^"]*\bpshq-chart-embed\b[^"]*"[^>]*>\s*<iframe\b[^>]*>/gi, block => {
    const source = block.match(/<iframe\b[^>]*\bsrc="([^"]+)"/i)?.[1];
    if (!isArticleChart(source)) return block;
    charts++;
    return block.replace(/(<iframe\b[^>]*\bstyle="[^"]*?)\bheight:\s*\d+px/i, '$1height:' + CHART_FALLBACK_HEIGHT + 'px');
  });
  if (!charts || updated.includes('window.publicSentimentChartResize')) return { content: updated, charts };
  return { content: updated + '\n\n<!-- wp:html -->\n' + chartResizeScript() + '\n<!-- /wp:html -->', charts };
}

async function request(path, options = {}) {
  const response = await fetch(site + '/wp-json/wp/v2/posts' + path, {
    ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error('WordPress returned HTTP ' + response.status + ' for ' + path);
  return { data: await response.json(), response };
}

let inspected = 0;
let applicable = 0;
let planned = 0;
const failures = [];
const fields = '_fields=id,modified_gmt,content,link&status=publish' + (apply ? '&context=edit' : '');
for (let page = 1, pages = 1; page <= pages; page++) {
  const { data: posts, response } = await request('?per_page=50&page=' + page + '&' + fields);
  pages = Number(response.headers.get('x-wp-totalpages')) || 1;
  for (const post of posts) {
    inspected++;
    const original = apply ? post.content.raw : post.content.rendered;
    const next = revise(original);
    if (next.charts) applicable++;
    if (next.content === original) continue;
    planned++;
    console.log((apply ? 'Updating ' : 'Would update ') + post.link);
    if (!apply) continue;
    try {
      const { data: latest } = await request('/' + post.id + '?context=edit&_fields=modified_gmt,content');
      if (latest.modified_gmt !== post.modified_gmt || latest.content.raw !== original) {
        throw new Error('Article was edited during the scan');
      }
      const { data: saved } = await request('/' + post.id + '?context=edit&_fields=content', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: next.content })
      });
      if (saved.content.raw !== next.content) throw new Error('Saved markup differs from the expected chart-only change');
    } catch (error) {
      failures.push(post.id);
      console.error('Post ' + post.id + ': ' + error.message);
    }
  }
}
console.log(`${inspected} published articles; ${applicable} with project charts; ${planned - failures.length} ${apply ? 'updated' : 'would change'}; ${failures.length} failed.`);
if (failures.length) process.exitCode = 1;
