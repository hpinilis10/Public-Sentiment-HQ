import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const MODEL = '@cf/black-forest-labs/flux-1-schnell';
const IMAGE_EXTENSIONS = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp']]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CREDIT = 'AI-generated editorial illustration by Public Sentiment.';

function mediaSlug(date, market) {
  const identity = JSON.stringify([date, market.platform, market.marketId || market.eventTitle, market.outcomeLabel]);
  const digest = createHash('sha256').update(identity).digest('hex').slice(0, 20);
  return 'public-sentiment-illustration-' + digest;
}

export async function generateImage(story, article) {
  const { CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_API_TOKEN: token } = process.env;
  if (!accountId || !token) throw new Error('Cloudflare Workers AI credentials are unavailable');

  const spec = await readFile(new URL('./agent.md', import.meta.url), 'utf8');
  const instructions = spec.split('## Plain-English Instructions')[1].split('## Code & Abilities')[0].trim();
  const context = [
    ['Market', story.eventTitle, 130],
    ['Question', story.question, 120],
    ['Outcome', story.outcomeLabel, 60],
    ['Headline', article.headline, 140],
    ['Summary', article.dek || article.body, 220]
  ].map(([label, value, limit]) =>
    label + ': ' + String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit)
  ).join('\n');
  const prompt = (instructions + '\n\nStory material:\n' + context).slice(0, 2048);
  const response = await fetch(
    'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(accountId) + '/ai/run/' + MODEL,
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(75000),
      body: JSON.stringify({ prompt, steps: 4 })
    }
  );
  if (!response.ok) throw new Error('Cloudflare image generation returned HTTP ' + response.status);
  const result = await response.json();
  const data = result.result?.image;
  if (result.success !== true || typeof data !== 'string' || data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
    throw new Error('Cloudflare did not return an image within 8 MB');
  }
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length < 4 || bytes.length > MAX_IMAGE_BYTES || bytes.subarray(0, 3).toString('hex') !== 'ffd8ff') {
    throw new Error('Cloudflare returned invalid JPEG data');
  }
  return new Blob([bytes], { type: 'image/jpeg' });
}

export async function runAgent({ story, article, date }) {
  const site = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/$/, '');
  const { WP_USERNAME: username, WP_APP_PASSWORD: password } = process.env;
  if (!username || !password) throw new Error('WordPress media credentials are unavailable');

  const slug = mediaSlug(date, story);
  const endpoint = site + '/wp-json/wp/v2/media';
  const headers = { Authorization: 'Basic ' + Buffer.from(username + ':' + password).toString('base64') };
  const lookup = await fetch(endpoint + '?slug=' + encodeURIComponent(slug) + '&_fields=id,slug', {
    headers, signal: AbortSignal.timeout(10000)
  });
  if (!lookup.ok) throw new Error('WordPress media lookup returned HTTP ' + lookup.status);
  const matches = await lookup.json();
  const existing = matches.find(media => media.slug === slug && Number.isInteger(media.id) && media.id > 0);
  if (existing) return { mediaId: existing.id, status: 'reused' };

  const image = await generateImage(story, article);
  const title = String(article.headline || story.eventTitle || 'Market dispatch').slice(0, 180);
  const alt = 'Editorial illustration for ' + title;
  const form = new FormData();
  form.set('file', image, slug + '.' + IMAGE_EXTENSIONS.get(image.type));
  form.set('slug', slug);
  form.set('title', title);
  form.set('alt_text', alt.slice(0, 200));
  form.set('caption', CREDIT);
  const upload = await fetch(endpoint, {
    method: 'POST', headers, body: form, signal: AbortSignal.timeout(20000)
  });
  if (!upload.ok) throw new Error('WordPress media upload returned HTTP ' + upload.status);
  const media = await upload.json();
  if (!Number.isInteger(media.id) || media.id <= 0) throw new Error('WordPress did not return a media ID');
  return { mediaId: media.id, status: 'generated', model: MODEL };
}
