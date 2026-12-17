import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { limit, members, minimumRating, minimumVotes, tmdbRating, tmdbVotes } from './selection.js';

async function listings(path) {
  const catalogue = JSON.parse(await readFile(path, 'utf8'));
  return catalogue.filter(film => !film.genres.includes('Documentary'));
}

const films = await listings('data/films.json');
if (!films.length) throw new Error('No films. Run npm run refresh.');
const discover = await listings('data/tmdb.json');
const tmdb = 'https://www.themoviedb.org';
const credit = `<a href="${tmdb}/"><img src="tmdb.svg" width="100" height="13" alt="TMDB"></a>
  <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>`;
const lb = 'https://letterboxd.com';
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const icons = {
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5.5M12 7.5v.1"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 14 12h2m-4-4 4 4-4 4M3 18h2c2 0 3-1 4.5-3m5-6C16 7 17 6 19 6h2m-4-4 4 4-4 4"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  grid: '<g fill="currentColor" stroke="none"><rect x="2" y="2" width="8.5" height="8.5" rx="1.5"/><rect x="13.5" y="2" width="8.5" height="8.5" rx="1.5"/><rect x="2" y="13.5" width="8.5" height="8.5" rx="1.5"/><rect x="13.5" y="13.5" width="8.5" height="8.5" rx="1.5"/></g>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1" stroke-width="2.5"/>',
  star: '<path fill="currentColor" stroke-width="1.6" d="m12 2 3 6.3 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1Z"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  external: '<path d="M6 18 18 6M7 6h11v11"/>',
};
function icon(key) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#${key}"/></svg>`;
}
function close(id) {
  return `<button class="close" aria-label="Close" popovertarget="${id}" popovertargetaction="hide">${icon('close')}</button>`;
}
function poster(f, lazy) {
  return `<img class="poster" src="posters/${f.slug}.webp" width="540" height="810" alt="" ${lazy ? 'loading="lazy"' : ''}>`;
}
const score = new Intl.NumberFormat('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function stats(f) {
  const scale = f.id ? 'TMDB: ' + f.rating + ' out of 10' : 'Letterboxd: ' + f.rating + ' out of 5';
  return `<span class="stats"><span class="minutes">${icon('clock')}${f.minutes} min</span><span class="dot">·</span>${f.release.slice(0, 4)}<span class="rating" title="${scale}">${icon('star')}${score.format(f.rating)}</span></span>`;
}
function tile(f, lazy) {
  return `<li data-genres="${escape(f.genres.join(','))}" data-minutes="${f.minutes}" data-rating="${f.rating}" data-release="${f.release}">
    <button class="film" popovertarget="film-${f.slug}">
      ${poster(f, lazy)}
      <span class="caption"><strong>${escape(f.title)}</strong>${stats(f)}<span class="summary">${escape(f.synopsis)}</span></span>
    </button>
  </li>`;
}
function details(f) {
  const id = `film-${f.slug}`;
  return `<section popover id="${id}" role="dialog" aria-labelledby="${id}-title">
    ${close(id)}
    <div class="detail">
      ${poster(f, true)}
      <div>
        <h2 id="${id}-title">${escape(f.title)}</h2>
        ${stats(f)}
        <p class="genres">${escape(f.genres.join(' · '))}</p>
        <p>${escape(f.synopsis)}</p>
        ${f.director ? `<p>Directed by ${escape(f.director)}</p>` : ''}
        ${f.id ? `<a class="action" href="${tmdb}/movie/${f.id}">View on TMDB ${icon('external')}</a>
        <p class="source">${score.format(f.rating)}/10 from ${f.votes.toLocaleString('en')} ratings</p>` :
        `<a class="action" href="${lb}/film/${f.slug}/">View on Letterboxd ${icon('external')}</a>
        <p class="source">From <a href="${lb}${escape(f.source)}">@${escape(f.source.split('/')[1])}’s ${f.source.includes('/list/') ? 'list' : 'diary'}</a></p>`}
      </div>
    </div>
  </section>`;
}

function page(films, isTmdb) {
  const years = Object.groupBy(films, film => film.release.slice(0, 4));
  const genres = [...new Set(films.flatMap(f => f.genres))].sort();
  const sections = Object.keys(years).sort().reverse().map((year, index) => {
    const group = years[year].sort((a, b) => b.votes - a.votes);
    return `<section class="year" aria-labelledby="year-${year}">
      <h2 id="year-${year}">${year}</h2>
      <ul>${group.map((film, i) => tile(film, index > 0 || i >= 5)).join('\n')}</ul>
    </section>`;
  });
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Browse well-rated films under ${limit} minutes released in the US, UK or Australia.">
  <title>A Tight Ninety — ${isTmdb ? 'TMDB films' : 'Good films'} under ${limit} minutes</title>
  <link rel="preload" href="anton.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
  <script src="browse.js" defer></script>
</head>
<body>
  <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(icons).map(([key, path]) => `<g id="${key}">${path}</g>`).join('')}</defs></svg>
  <header>
    <div class="brand">
      <h1>A Tight Ninety</h1>
      <p>Good films under ${limit} minutes.</p>
    </div>
    <nav>
      <button popovertarget="about">${icon('info')}<span>About</span></button>
      <button class="action" id="surprise" hidden>${icon('shuffle')}<span>Surprise me</span></button>
    </nav>
  </header>
  <main>
    <nav class="catalogues" aria-label="Film catalogue">
      <a href="./" ${isTmdb ? '' : 'aria-current="page"'}>Letterboxd picks</a>
      <a href="tmdb.html" ${isTmdb ? 'aria-current="page"' : ''}>TMDB</a>
      <small>${films.length} films<span>Ratings out of ${isTmdb ? 10 : 5}</span></small>
    </nav>
    <form class="toolbar" aria-label="Browse films">
      <div class="filters" hidden>
        <label><select name="genre" aria-label="Genre"><option value="">All genres</option>${genres.map(g => `<option>${escape(g)}</option>`).join('')}</select>${icon('chevron')}</label>
        <label><select name="runtime" aria-label="Runtime">${[limit, 95, 90, 85, 80].filter(n => films.some(f => f.minutes < n)).map(n => `<option value="${n}">Under ${n} min</option>`).join('')}</select>${icon('chevron')}</label>
      </div>
      <label class="sorting" hidden><select name="sort" aria-label="Sort by"><option value="popular">Most popular</option><option value="release">Newest first</option><option value="rating">Highest rated</option><option value="minutes">Shortest first</option></select>${icon('chevron')}</label>
      <div class="views" role="group" aria-label="View">
        <label title="Grid view"><input type="radio" name="view" value="grid" aria-label="Grid view" checked>${icon('grid')}</label>
        <label title="List view"><input type="radio" name="view" value="list" aria-label="List view">${icon('list')}</label>
      </div>
    </form>
    <div id="films">${sections.join('\n')}</div>
    <div id="empty" role="status" hidden><p>No films match these filters.</p><button>Clear filters</button></div>
  </main>
  <footer>${isTmdb ? credit : `Ratings and posters from <a href="${lb}/">Letterboxd</a>`}</footer>
  <section id="about" popover role="dialog" aria-labelledby="about-title">
    ${close('about')}
    <h2 id="about-title">About A Tight Ninety</h2>
    <p>Looking for something good that won’t take up the whole evening? Every film here runs at least an hour and less than ${limit} minutes.</p>
    ${isTmdb ? `<p>This catalogue searches TMDB directly, beyond the Letterboxd picks. Films need an average of at least ${tmdbRating} out of 10 from ${tmdbVotes} or more ratings when added.</p>` :
    `<p>We look through the diaries and lists of ${members.length} Letterboxd members. To join the catalogue, a film needs an average of at least ${minimumRating} out of 5 from ${minimumVotes} or more ratings.</p>`}
    <p>Every pick stays in the catalogue, grouped by its first cinema or digital release in the US, UK or Australia. Festival screenings don’t count.</p>
    ${isTmdb ? `<footer>${credit}</footer>` : `<h3>On Letterboxd</h3>
    <div class="members">${members.map(user => `<a href="${lb}/${user}/">@${user}</a>`).join(' ')}</div>`}
  </section>
  ${films.map(details).join('\n')}
</body>
</html>`;
}

await mkdir('dist/posters', { recursive: true });
await cp('public', 'dist', { recursive: true });
await cp('data/posters', 'dist/posters', { recursive: true });
for (const [name, pkg, weight] of [['anton', '@fontsource', '400'], ['dm-sans', '@fontsource-variable', 'wght']]) {
  const dir = `node_modules/${pkg}/${name}`;
  await copyFile(`${dir}/files/${name}-latin-${weight}-normal.woff2`, `dist/${name}.woff2`);
  await copyFile(`${dir}/LICENSE`, `dist/${name}-license.txt`);
}
await writeFile('dist/index.html', page(films, false));
await writeFile('dist/tmdb.html', page(discover, true));
console.log(`Built ${films.length} Letterboxd picks and ${discover.length} TMDB films`);
