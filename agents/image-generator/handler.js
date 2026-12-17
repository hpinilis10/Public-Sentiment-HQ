import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const DEFAULT_MODEL = 'gemini-3.1-flash-image';
const IMAGE_EXTENSIONS = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp']]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CREDIT = 'AI-generated editorial illustration by Public Sentiment.';

function mediaSlug(date, market) {
  const identity = JSON.stringify([date, market.platform, market.marketId || market.eventTitle, market.outcomeLabel]);
  const digest = createHash('sha256').update(identity).digest('hex').slice(0, 20);
  return 'public-sentiment-illustration-' + digest;
}

async function generateImage(story, article, { apiKey, model }) {
  const instructions = await readFile(new URL('./agent.md', import.meta.url), 'utf8');
  const prompt = instructions + '\n\nStory material:\n' + JSON.stringify({
    platform: story.platform,
    market: story.eventTitle,
    question: story.question,
    outcome: story.outcomeLabel,
    headline: article.headline,
    summary: article.dek,
    article: String(article.body || '').slice(0, 6500)
  });
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(75000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '16:9', imageSize: '2K' } }
      })
    }
  );
  if (!response.ok) throw new Error('Gemini image generation returned HTTP ' + response.status);
  const result = await response.json();
  const parts = result.candidates?.[0]?.content?.parts || [];
  const image = parts.find(part => !part.thought && IMAGE_EXTENSIONS.has(part.inlineData?.mimeType))?.inlineData;
  if (!image?.data || image.data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
    throw new Error('Gemini did not return a supported image within 8 MB');
  }
  const bytes = Buffer.from(image.data, 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('Gemini returned invalid image data');
  const description = parts.find(part => !part.thought && part.text)?.text?.trim()
    .replace(/^alt(?: text)?\s*:\s*/i, '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  return { image: new Blob([bytes], { type: image.mimeType }), description };
}

export async function runAgent({ story, article, date }) {
  const site = (process.env.WP_SITE_URL || 'https://publicsentiment.news').replace(/\/$/, '');
  const { WP_USERNAME: username, WP_APP_PASSWORD: password, GEMINI_API_KEY: apiKey } = process.env;
  const model = process.env.GEMINI_IMAGE_MODEL || DEFAULT_MODEL;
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
  if (!apiKey) throw new Error('Gemini API key is unavailable');

  const { image, description } = await generateImage(story, article, { apiKey, model });
  const title = String(article.headline || story.eventTitle || 'Market dispatch').slice(0, 180);
  const alt = description && description.length <= 180 ? description : 'Editorial illustration for ' + title;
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
  return { mediaId: media.id, status: 'generated', model };
}
