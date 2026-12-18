const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'PublicSentimentNewsroom/1.0 (+https://publicsentiment.news/)';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function metadataText(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#39);/g, (_, entity) =>
      ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', '#39': "'" })[entity])
    .replace(/\s+/g, ' ').trim();
}

function hasHttpsHost(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function licenseUrlFor(name) {
  if (name === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
  const cc = /^CC BY(-SA)? (2\.0|2\.5|3\.0|4\.0)$/.exec(name);
  return cc ? 'https://creativecommons.org/licenses/by' + (cc[1] ? '-sa' : '') + '/' + cc[2] + '/' : '';
}

function isPhotoCredit(credit) {
  return credit && typeof credit.title === 'string' && credit.title &&
    typeof credit.author === 'string' && credit.author &&
    hasHttpsHost(credit.sourceUrl, ['commons.wikimedia.org']) &&
    /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/i.test(credit.sourceUrl) &&
    licenseUrlFor(credit.license) && credit.licenseUrl === licenseUrlFor(credit.license);
}

export function readPhotoCredit(description) {
  try {
    const credit = JSON.parse(description);
    return isPhotoCredit(credit) ? credit : null;
  } catch {
    return null;
  }
}

export function photoCreditHtml(credit) {
  if (!isPhotoCredit(credit)) return '';
  const escape = text => String(text).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(credit.date) ? ' (' + credit.date + ')' : '';
  const label = credit.medium === 'screenshot' ? 'Featured image (product screenshot)' : 'Featured photo (file photo)';
  return label + ': <a href="' + escape(credit.sourceUrl) + '">' +
    escape(credit.title) + '</a> by ' + escape(credit.author) + date +
    ', via Wikimedia Commons, <a href="' + escape(credit.licenseUrl) + '">' + escape(credit.license) + '</a>.';
}

export async function searchCommonsPhotos(term) {
  const searchUrl = new URL('/w/rest.php/v1/search/page', COMMONS_API);
  searchUrl.search = new URLSearchParams({ q: term + ' filetype:bitmap', limit: '12' });
  const headers = { 'User-Agent': USER_AGENT };
  const request = () => fetch(searchUrl, { headers, signal: AbortSignal.timeout(8000) });
  let search = await request();
  if (search.status >= 500) {
    await search.body?.cancel();
    search = await request();
  }
  if (!search.ok) throw new Error('Wikimedia Commons search returned HTTP ' + search.status);
  const results = (await search.json()).pages || [];
  const ranks = new Map(results.filter(page => page.key?.startsWith('File:') && Number.isInteger(page.id))
    .map((page, index) => [page.id, index]));
  if (!ranks.size) return [];

  const url = new URL(COMMONS_API);
  url.search = new URLSearchParams({
    action: 'query', pageids: [...ranks.keys()].join('|'), prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1600', format: 'json', formatversion: '2',
    iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Attribution|Artist|Restrictions|ImageDescription|ObjectName|DateTimeOriginal'
  });
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Wikimedia Commons photo metadata returned HTTP ' + response.status);
  const result = await response.json();
  if (result.error) throw new Error('Wikimedia Commons photo metadata returned API error ' + String(result.error.code || 'unknown').slice(0, 80));
  const matches = [];
  for (const page of result.query?.pages || []) {
    const info = page.imageinfo?.[0];
    if (!info || !['image/jpeg', 'image/png'].includes(info.mime)) continue;
    const mediaUrl = info.thumburl || info.url;
    const width = info.thumburl ? info.thumbwidth : info.width;
    const height = info.thumburl ? info.thumbheight : info.height;
    if (!Number.isFinite(width) || !Number.isFinite(height) ||
        width < 1200 || height < 650 || width / height < 1.25 || width / height > 2.6 ||
        !hasHttpsHost(mediaUrl, ['upload.wikimedia.org', 'thumb.wikimedia.org'])) continue;

    const field = key => metadataText(info.extmetadata?.[key]?.value);
    const license = field('LicenseShortName');
    const licenseUrl = licenseUrlFor(license);
    const recordedLicense = field('LicenseUrl').replace(/^\/\//, 'https://').replace(/^http:/, 'https:');
    const credit = {
      title: (field('ObjectName') || metadataText(page.title).replace(/^File:/, '')).slice(0, 220),
      author: field('Attribution') || field('Artist'),
      sourceUrl: info.descriptionurl,
      license,
      licenseUrl,
      date: field('DateTimeOriginal').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || ''
    };
    if (field('Restrictions') || !isPhotoCredit(credit) || credit.author.length > 400 ||
        recordedLicense.replace(/\/$/, '') !== licenseUrl.slice(0, -1)) continue;
    matches.push({ mediaUrl, credit, description: field('ImageDescription').slice(0, 700), rank: ranks.get(page.pageid) });
  }
  return matches.sort((a, b) => a.rank - b.rank).slice(0, 3);
}

export async function downloadCommonsPhoto(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000)
  });
  if (!response.ok || !hasHttpsHost(response.url, ['upload.wikimedia.org', 'thumb.wikimedia.org']) ||
      Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES || !response.body) return null;

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_IMAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const signature = Buffer.concat(chunks, size).subarray(0, 8).toString('hex');
  const type = signature.startsWith('ffd8ff') ? 'image/jpeg' : signature === '89504e470d0a1a0a' ? 'image/png' : '';
  return type ? new Blob(chunks, { type }) : null;
}
