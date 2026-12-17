import { load } from 'cheerio';

const mojo = 'https://www.boxofficemojo.com';

// Match by IMDb ID, not title alone: remakes often share a name.
async function resolve(get, release, title, year) {
  const $ = load(await (await get(`${mojo}/release/${release}/`)).text());
  const id = $('a[href^="/title/tt"][href*="ref_=bo_rl_tab"], a[href^="/title/tt"][href*="ref_=bo_rl_ti"]').first().attr('href')?.split('/')[2];
  if (!id) throw new Error(`Missing IMDb ID for ${title}`);
  const slugify = text => text.toLowerCase().normalize('NFD').replace(/\p{Mark}|['’]/gu, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const stem = slugify(title);
  const slugs = new Set([stem, `${stem}-${year}`, `${stem}-${year - 1}`, slugify(title.split(':')[0])]);
  for (const slug of slugs) {
    const response = await fetch(`https://letterboxd.com/film/${slug}/`, { signal: AbortSignal.timeout(20000) });
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`${response.status}: ${title}`);
    const film = load(await response.text());
    if (film(`a[href*="imdb.com/title/${id}/"]`).length) {
      return film('meta[property="og:url"]').attr('content').split('/')[4];
    }
  }
  throw new Error(`No verified Letterboxd match for ${title} (${id})`);
}

export async function domestic(get, year, previous = {}) {
  const $ = load(await (await get(`${mojo}/year/${year}/?grossesOption=totalGrosses`)).text());
  const links = $('.mojo-field-type-release a[href^="/release/"]').slice(0, 10);
  if (!links.length) throw new Error(`No domestic chart for ${year}`);
  const chart = {};
  for (const link of links) {
    const release = $(link).attr('href').split('/')[2];
    try {
      chart[release] = previous[release] ?? await resolve(get, release, $(link).text(), year);
    } catch (error) {
      console.warn(year, release, error.message);
    }
  }
  return chart;
}
