import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';
import { day, isRecent, limit, tmdbRating, tmdbVotes } from './selection.js';

const token = process.env.TMDB_READ_TOKEN?.trim();
if (!token) throw new Error('Set TMDB_READ_TOKEN to your TMDB API Read Access Token');
const now = Date.now();
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const markets = ['US', 'GB', 'AU'];
const types = [2, 3, 4]; // Limited theatrical, theatrical, digital
const file = 'data/tmdb.json';
const saved = JSON.parse(await readFile(file, 'utf8'));
const catalogue = new Map(saved.map(f => [f.id, f]));
const candidates = new Map();

async function api(path, params) {
  await delay(100);
  const response = await fetch(`https://api.themoviedb.org/3/${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`TMDB ${path}: HTTP ${response.status}`);
  return response.json();
}

for (const region of markets) {
  let page = 1;
  let total;
  do {
    const result = await api('discover/movie', {
      region, page, include_adult: false, include_video: false,
      with_release_type: types.join('|'), sort_by: 'vote_count.desc',
      'release_date.gte': iso(now - 730 * day), 'release_date.lte': iso(now),
      'with_runtime.gte': 60, 'with_runtime.lte': limit - 1,
      'vote_average.gte': tmdbRating, 'vote_count.gte': tmdbVotes,
    });
    total = result.total_pages;
    for (const movie of result.results) candidates.set(movie.id, movie);
  } while (++page <= total);
}
if (!candidates.size) throw new Error('TMDB returned no candidates');

await mkdir('data/posters', { recursive: true });
for (const [id, result] of candidates) {
  const prior = catalogue.get(id);
  // Discover omits exact runtimes and full release history. Fetch both once per new title.
  if (prior) {
    prior.votes = result.vote_count;
    prior.rating = result.vote_average;
    continue;
  }
  const movie = await api(`movie/${id}`, { append_to_response: 'release_dates,credits' });
  if (movie.adult || movie.video || !(movie.runtime >= 60 && movie.runtime < limit) ||
      movie.vote_average < tmdbRating || movie.vote_count < tmdbVotes || !movie.poster_path) continue;
  const dates = movie.release_dates.results
    .filter(country => markets.includes(country.iso_3166_1))
    .flatMap(country => country.release_dates)
    .filter(event => types.includes(event.type) && event.release_date)
    .map(event => event.release_date.slice(0, 10));
  const release = dates.sort()[0];
  if (!isRecent({ release }, now)) continue;
  const slug = `tmdb-${id}`;
  const poster = await fetch(`https://image.tmdb.org/t/p/w500${movie.poster_path}`, {
    signal: AbortSignal.timeout(20000),
  });
  if (!poster.ok) throw new Error(`Poster ${id}: HTTP ${poster.status}`);
  await sharp(await poster.arrayBuffer()).resize(500, 750).webp({ quality: 82 })
    .toFile(`data/posters/${slug}.webp`);
  catalogue.set(id, {
    id, slug, title: movie.title, release, minutes: movie.runtime,
    rating: movie.vote_average, votes: movie.vote_count,
    genres: movie.genres.map(g => g.name), synopsis: movie.overview || '',
    director: movie.credits.crew.filter(c => c.job === 'Director').map(c => c.name).join(', '),
  });
}
if (!catalogue.size) throw new Error('No qualifying TMDB films');
await writeFile(file, JSON.stringify([...catalogue.values()], null, 2) + '\n');
console.log(`${candidates.size} TMDB candidates, ${catalogue.size} films, ${catalogue.size - saved.length} new`);
