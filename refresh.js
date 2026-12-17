import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { load } from 'cheerio';
import sharp from 'sharp';
import { domestic } from './domestic.js';
import { members, day, eligible, isRecent, maxMinutes } from './selection.js';

const base = 'https://letterboxd.com';
const now = Date.now();
const year = new Date(now).getUTCFullYear();
const recent = new RegExp(`\\b(${year}|${year - 1})\\b`);
const discoveries = new Map();
const lists = new Set();

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status}: ${url}`);
  return res;
}

async function feed(member) {
  const xml = await (await get(`${base}/${member}/rss/`)).text();
  const $ = load(xml, { xml: true });
  if (!$('rss channel').length) throw new Error(`Invalid feed: ${member}`);
  for (const item of $('item')) {
    const path = new URL($(item).children('link').text()).pathname;
    const slug = path.match(/^\/[\w-]+\/film\/([\w-]+)\//)?.[1];
    if (slug && Number($(item).find('letterboxd\\:filmYear').text()) >= year - 2) {
      discoveries.set(slug, path);
    } else if (path.startsWith(`/${member}/list/`) && recent.test(path)) {
      lists.add(path);
    }
  }
}

// RSS only includes the first few entries of a ranking. Read its first full page.
async function list(path) {
  const $ = load(await (await get(base + path)).text());
  for (const node of $('[data-item-slug][data-item-name]')) {
    const slug = $(node).attr('data-item-slug');
    const filmYear = $(node).attr('data-item-name').match(/\((\d{4})\)$/)?.[1];
    if (/^[\w-]+$/.test(slug) && Number(filmYear) >= year - 2 && !discoveries.has(slug)) {
      discoveries.set(slug, path);
    }
  }
}

function firstRelease($) {
  let theatrical = Infinity;
  let digital = Infinity;
  for (const group of $('#tab-panel-releases-by-date .release-table-title')) {
    const type = $(group).text().trim();
    if (!['Theatrical', 'Theatrical limited', 'Digital'].includes(type)) continue;
    for (const date of $(group).next().find('h5.date')) {
      const time = Date.parse($(date).text().trim() + ' UTC');
      if (!Number.isFinite(time)) continue;
      if (type === 'Digital') digital = Math.min(digital, time);
      else theatrical = Math.min(theatrical, time);
    }
  }
  const first = theatrical === Infinity ? digital : theatrical;
  if (first !== Infinity) return new Date(first).toISOString().slice(0, 10);
}

async function movie(slug) {
  const $ = load(await (await get(`${base}/film/${slug}/`)).text());
  const json = $('script[type="application/ld+json"]').text();
  const data = JSON.parse(json.slice(json.indexOf('{'), json.lastIndexOf('}') + 1));
  if (data['@type'] !== 'Movie') throw new Error(`Missing movie metadata: ${slug}`);
  const duration = data.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/);
  const minutes = Number(duration?.[1] || 0) * 60 + Number(duration?.[2] || 0);
  if (minutes < 60 || minutes >= maxMinutes) return;
  const release = firstRelease($);
  if (!release || !data.aggregateRating || !data.image || !data.description || !data.genre?.length) return;
  return {
    slug, title: data.name, release, minutes,
    rating: data.aggregateRating.ratingValue, votes: data.aggregateRating.ratingCount,
    genres: data.genre, director: data.director?.map(d => d.name).join(', '),
    synopsis: data.description, image: data.image,
  };
}

await mkdir('data/posters', { recursive: true });
const previous = JSON.parse(await readFile('data/films.json', 'utf8'));
const films = new Map(previous.map(film => [film.slug, film]));
// Only the recheck queue expires. The catalogue is independent of RSS and the queue.
const candidates = new Map(JSON.parse(await readFile('data/candidates.json', 'utf8')));

async function trySource(fn, key) {
  try {
    await fn(key);
  } catch (error) {
    console.warn(key, error.message);
  }
}
for (const user of members) await trySource(feed, user);
if (!discoveries.size && !lists.size) console.warn('No recent Letterboxd entries found');
for (const path of lists) await trySource(list, path);
for (const [slug, source] of discoveries) {
  if (films.get(slug)?.boxOfficeYear) {
    const film = films.get(slug);
    delete film.boxOfficeYear;
    film.source = source;
  }
  if (candidates.get(slug)?.boxOfficeYear || (!candidates.has(slug) && !films.has(slug))) {
    candidates.set(slug, { source, added: now });
  }
}

// December releases can keep climbing in the previous year's chart.
const charts = JSON.parse(await readFile('data/domestic.json', 'utf8'));
const backfill = process.argv.includes('--backfill');
for (let y = backfill ? 2020 : year - 1; y <= year; y++) {
  await trySource(async chartYear => {
    charts[chartYear] = await domestic(get, chartYear, charts[chartYear]);
  }, y);
  for (const slug of Object.values(charts[y] ?? {})) {
    if (!films.has(slug) && !candidates.has(slug)) {
      candidates.set(slug, { boxOfficeYear: y, added: now });
    }
  }
}
await writeFile('data/domestic.json', JSON.stringify(charts, null, 2) + '\n');

for (const [slug, entry] of candidates) {
  const existing = films.get(slug);
  const dropped = entry.boxOfficeYear && !Object.values(charts[entry.boxOfficeYear]).includes(slug);
  if (dropped || (existing ? !isRecent(existing, now) : now - entry.added >= 730 * day)) {
    candidates.delete(slug);
    continue;
  }
  if (entry.next > now) continue;
  await delay(500);
  try {
    const film = await movie(slug);
    const historical = entry.boxOfficeYear < year - 1;
    if (film && eligible(film) && (historical ? film.release >= '2020-01-01' && Date.parse(film.release) <= now : isRecent(film, now))) {
      if (existing?.image !== film.image) {
        if (new URL(film.image).origin !== 'https://a.ltrbxd.com') throw new Error('Unknown poster host');
        const original = await (await get(film.image)).arrayBuffer();
        const poster = await sharp(original).resize(540, 810).webp({ quality: 82 }).toBuffer();
        await writeFile(`data/posters/${slug}.webp`, poster);
      }
      const origin = entry.source ? { source: entry.source } : { boxOfficeYear: entry.boxOfficeYear };
      films.set(slug, { ...film, ...origin });
    }
    if (historical) candidates.delete(slug);
    else entry.next = now + (film ? 7 : 30) * day;
  } catch (error) {
    console.warn(slug, error.message);
  }
}
// A rating change, missing metadata or a failed fetch never removes an accepted film.
await writeFile('data/films.json', JSON.stringify([...films.values()], null, 2) + '\n');
const queue = Array.from(candidates, entry => JSON.stringify(entry));
await writeFile('data/candidates.json', `[\n${queue.join(',\n')}\n]\n`);
console.log(`${films.size - previous.length} new films, ${films.size} in the catalogue`);
