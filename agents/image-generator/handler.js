import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const MODEL = '@cf/black-forest-labs/flux-1-schnell';
const ART_DIRECTION = {
  Finance: 'Matte cut-paper editorial collage, ink and ivory with one muted accent, one or two objects.',
  Culture: 'Quiet studio still life of one or two objects from film, publishing, or performance, with an unmarked backdrop.',
  Sports: 'Restrained equipment or playing-surface still life, no players or crowd, soft natural light.',
  Politics: 'Spare cut-paper illustration of a civic object or architectural detail, matte ink on paper.',
  Tech: 'One physical component or device detail on a plain desk, muted colors, soft side light.'
};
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
  const category = article.category || story.category?.label || story.category;
  const direction = Object.hasOwn(ART_DIRECTION, category) ? ART_DIRECTION[category] : 'Minimal editorial still life.';
  const context = [
    ['Subject', story.eventTitle || article.headline, 150],
    ['Market question', story.question, 120],
    ['Outcome under discussion', story.outcomeLabel, 60],
    ['Article context', article.dek || article.body, 240]
  ].map(([label, value, limit]) => {
    const plain = String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return plain && label + ': ' + plain.slice(0, limit);
  }).filter(Boolean).join('\n');
  const prompt = [direction, context, instructions].join('\n\n');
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
  form.set('file', image, slug + '.jpg');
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
