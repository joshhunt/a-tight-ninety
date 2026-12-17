import baseline from './data/runtimes.json' with { type: 'json' };
import votes from './data/runtime-bands.json' with { type: 'json' };
import grosses from './data/box-office.json' with { type: 'json' };

const years = 5;
const range = p => `${p.start}–${String(p.start + years - 1).slice(-2)}`;
const labels = ['160+', '150–159', '140–149', '130–139', '120–129', '110–119', '100–109', '90–99', '80–89', '60–79'];
const key = `<div class="key"><span class="short">Under 100 min</span><span class="middle">100–119 min</span><span class="long">120+ min</span></div>`;

function breakdown(byYear, start) {
  let short = 0, long = 0;
  for (let year = start; year < start + years; year++) {
    const counts = byYear[year];
    short += counts[0] + counts[1] + counts[2];
    for (let i = 5; i < counts.length; i++) long += counts[i];
  }
  return { short, long };
}

// Keep the same axis and DOM nodes when the ranking changes.
const periods = baseline.map(p => {
  const entry = source => ({
    ...p, ...breakdown(source[100].byYear, p.start),
    topMedian: source[100].medians[p.start],
    tenMedian: source[10].medians[p.start],
    ten: { start: p.start, ...breakdown(source[10].byYear, p.start) },
  });
  return { votes: entry(votes), grosses: entry(grosses) };
});
const { votes: first, grosses: domesticFirst } = periods[0];
const last = periods.at(-1);
const total = baseline.reduce((sum, p) => sum + p.films, 0).toLocaleString('en-US');

function text(a, b) {
  if (a === b) return a;
  return `<span class="votes">${a}</span><span class="grosses">${b}</span>`;
}

function proseNumber(a, b) {
  const values = [Math.floor(a), Math.floor(b)];
  const pad = values.some(n => n < 10) && values.some(n => n >= 10);
  return `<span class="number${pad ? ' padded' : ''}">${text(...values)}</span>`;
}

function heatmap() {
  const heat = (n, max) => `${100 * n / max}%`;
  const scale = steps => steps.map(n => `<span style="--heat:${heat(n, steps.at(-1))}">${n}</span>`).join('');
  const years = Object.entries(votes[100].byYear);
  return `<div class="scale for-hundred">Films per cell ${scale([0, 10, 20, 30, 40])}</div>
  <div class="scale for-ten">Films per cell ${scale([0, 2, 4, 6])}</div>
  <table class="heatmap" style="--years:${years.length}" aria-label="Number of films by release year and runtime in minutes">
    <thead><tr><th scope="col">Year</th>${labels.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${years.map(([year, counts]) => `<tr>
      <th scope="row">${year}</th>${labels.map((label, i) => {
        const a = counts.at(-1 - i);
        const b = grosses[100].byYear[year].at(-1 - i);
        const aTen = votes[10].byYear[year].at(-1 - i);
        const bTen = grosses[10].byYear[year].at(-1 - i);
        return `<td title="${year} · ${label} min" style="--a:${heat(a,40)};--b:${heat(b,40)};--a-ten:${heat(aTen,6)};--b-ten:${heat(bTen,6)}"><span class="for-hundred">${text(a,b)}</span><span class="for-ten">${text(aTen,bTen)}</span></td>`;
      }).join('')}
    </tr>`).join('')}</tbody>
  </table>`;
}

function trend() {
  const y = value => (140 - value) * 2;
  const x = i => i * 100 / (periods.length - 1);
  function line(key) {
    const a = periods.map(p => p.votes[key]);
    const b = periods.map(p => p.grosses[key]);
    // Both adjoining strokes and the dot read the same interpolated coordinate.
    const coords = a.map((value, i) => {
      const start = y(value);
      const delta = y(b[i]) - start;
      return `--y${i}:calc(${start} + ${delta} * var(--ranking-progress))`;
    });
    const position = i => `left:${x(i)}%;--y:var(--y${i})`;
    return `<div class="line ${key}" style="--run:${x(1)}cqw;${coords.join(';')}">
      ${a.slice(1).map((_,i) => `<div class="stroke" style="${position(i)};--next:var(--y${i+1})"></div>`).join('')}
      ${a.map((value,i) => `<i style="${position(i)}"><span>${range(periods[i].votes)}: ${text(value,b[i])} min</span></i>`).join('')}
      <b style="--y:var(--y${a.length-1})">${text(a.at(-1), b.at(-1))} min</b>
    </div>`;
  }
  return `<div class="plot" aria-hidden="true">
    ${[140,130,120,110,100,90].map(n => `<div class="rule" style="top:${y(n)}%"><span>${n}</span></div>`).join('')}
    ${line('median')}${line('topMedian')}${line('tenMedian')}
    ${periods.map((p,i) => `<span class="tick${i % 4 === 0 ? ' major' : ''}" style="left:${x(i)}%">${range(p.votes)}</span>`).join('')}
  </div>`;
}

function bars() {
  function segment(band, { votes: a, grosses: b }) {
    const hundred = p => p[band] / years;
    const ten = p => p.ten[band] * 10 / years;
    const label = fn => text(`${Math.round(fn(a))}%`, `${Math.round(fn(b))}%`);
    return `<span class="${band}" style="--a:${hundred(a)}%;--b:${hundred(b)}%;--a-ten:${ten(a)}%;--b-ten:${ten(b)}%">
      <span class="for-hundred">${label(hundred)}</span><span class="for-ten">${label(ten)}</span>
    </span>`;
  }
  return periods.map(p => `<div class="period"><b>${range(p.votes)}</b>
    ${segment('short', p)}<span class="middle"></span>${segment('long', p)}
  </div>`).join('');
}

function seats(a, b) {
  const color = (p,i) => i < p.short ? 'var(--gold)' : i >= 50 - p.long ? 'var(--long)' : 'var(--mid)';
  const cells = Array.from({ length: 50 }, (_,i) => `<i style="--a:${color(a,i)};--b:${color(b,i)}"></i>`);
  return `<div><h3>${text(range(a),range(b))}</h3><div class="seats" aria-hidden="true">${cells.join('')}</div>
    <p><strong>${proseNumber(a.short,b.short)}</strong> under 100 min<br>${proseNumber(a.long,b.long)} at least two hours</p></div>`;
}

function figures() {
  function row(size, a, b) {
    const total = size * years;
    const counts = p => size === 10 ? p.ten : p;
    const median = size === 10 ? 'tenMedian' : 'topMedian';
    const count = fn => text(fn(counts(a)), fn(counts(b)));
    return `<tr><th>Top ${size}</th><td>${total}</td><td>${text(a[median],b[median])}</td>
      <td>${count(p=>p.short)}</td><td>${count(p=>total-p.short-p.long)}</td><td>${count(p=>p.long)}</td></tr>`;
  }
  return periods.map(({votes:a, grosses:b}) => `<tr><th rowspan="3">${range(a)}</th><th>All</th><td>${a.films.toLocaleString('en-US')}</td><td>${a.median}</td><td colspan="3">—</td></tr>
    ${row(100,a,b)}${row(10,a,b)}`).join('');
}

function toggle(name, description, options) {
  return `<div class="toggle" role="radiogroup" aria-label="${description}">
    ${options.map(([value, label], i) => `<label><input type="radio" name="${name}" value="${value}"${i === 0 ? ' checked' : ''}>${label}</label>`).join('')}
  </div>`;
}

export default `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Are films getting longer? — A Tight Ninety</title>
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="runtimes.css">
</head>
<body>
<header><a class="wordmark" href="./">A Tight Ninety</a><a href="./">Browse films</a></header>
<main>
  <h1>Are films getting longer?</h1>
  <div class="ranking">${toggle('ranking', 'Rank films by', [['votes', 'IMDb votes'], ['grosses', 'US box office']])}</div>
  <p class="lead">From <span class="number">${text(range(first),range(domesticFirst))}</span> to ${range(last.votes)}, the median runtime rose by <b>${proseNumber(last.votes.median-first.median,last.grosses.median-domesticFirst.median)} minutes</b> worldwide. The increase was <strong>${proseNumber(last.votes.topMedian-first.topMedian,last.grosses.topMedian-domesticFirst.topMedian)} minutes</strong> for the top 100 and <strong class="tenMedian">${proseNumber(last.votes.tenMedian-first.tenMedian,last.grosses.tenMedian-domesticFirst.tenMedian)} minutes</strong> for the top 10.</p>
  <figure>
    <figcaption>Median runtime in minutes <span>1980–2024, grouped in five-year periods</span></figcaption>
    <div class="key"><span class="ten">Top 10</span><span class="short">Top 100</span><span class="all">All ${total} films worldwide</span></div>
    ${trend()}
    <p>In ${range(last.votes)}, the median was ${last.votes.median} minutes worldwide, ${proseNumber(last.votes.topMedian,last.grosses.topMedian)} minutes in the top 100 and ${proseNumber(last.votes.tenMedian,last.grosses.tenMedian)} minutes in the top 10.</p>
  </figure>
  <section>
    <h2>Where did the short ones go?</h2>
    <p>In ${range(first)}, ${proseNumber(first.short/5,domesticFirst.short/5)}% of the top 100 ran under 100 minutes. By ${range(last.votes)}, that share was ${proseNumber(last.votes.short/5,last.grosses.short/5)}%. In the top 10, it was ${proseNumber(last.votes.ten.short*2,last.grosses.ten.short*2)}%.</p>
    <figure class="shares">
      <figcaption>Share of films by runtime <span><span class="for-hundred">100</span><span class="for-ten">10</span> films per year</span></figcaption>
      ${toggle('sample', 'Films per year for runtime shares', [[100, 'Top 100'], [10, 'Top 10']])}
      ${key}
      ${bars()}
    </figure>
    <figure class="shares">
      <figcaption>Year by year <span>Brighter cells mean more films in that minute range.</span></figcaption>
      ${toggle('heatmap', 'Films per year for the heatmap', [[100, 'Top 100'], [10, 'Top 10']])}
      ${heatmap()}
    </figure>
  </section>
  <section>
    <h2>${text(last.votes.ten.short,last.grosses.ten.short)} out of 50.</h2>
    <p class="grosses">Of the top ten domestic releases each year in 2020–24, eight ran under 100 minutes, including <em>Inside Out 2</em> and <em>Despicable Me 4</em>.</p>
    <p class="votes">Only three films in the annual top ten in 2020–24 ran under 100 minutes: <em>A Quiet Place Part II</em>, <em>The Father</em> and <em>The Super Mario Bros. Movie</em>.</p>
    <figure>
      <figcaption>Top ten by ${text('IMDb votes','domestic box office')} each year <span>Each square is one film</span></figcaption>
      ${key}
      <div class="pair">${seats(first.ten,domesticFirst.ten)}${seats(last.votes.ten,last.grosses.ten)}</div>
    </figure>
    <a class="action" href="./">Find a film under 100 minutes</a>
  </section>
  <section class="notes">
    <h2>How we counted</h2>
    <p>We used <a href="https://data.imdb.com/non-commercial-datasets/">IMDb’s title basics and ratings datasets</a> from December 2026, not our runtime-limited catalogue. The worldwide baseline covers movies with known runtimes of at least 60 minutes. We excluded adult titles and documentaries. There’s no upper runtime limit.</p>
    <p class="grosses">We used <a href="https://www.boxofficemojo.com/year/2025/?grossesOption=totalGrosses">Box Office Mojo’s annual domestic release charts</a> (US and Canada). We ranked qualifying releases by their full domestic gross, including earnings after December. Reissues count in their domestic release year, once per film per year. We matched titles to IMDb by name and year or title ID. The worldwide baseline uses IMDb’s original release years.</p>
    <p class="votes">We ranked films within each IMDb release year by total votes, not average score. Votes measure attention from IMDb users, not what everyone watched. Older films have had longer to collect votes.</p>
    <p>The heatmaps show individual years from 1980 through 2025. All other comparisons use complete five-year periods, from 1980–84 through 2020–24. Bar labels are rounded.</p>
    <details><summary>See the figures for each period</summary>
      <div class="scroll"><table>
        <caption>Median minutes and film counts by ${text('IMDb votes','domestic box office')}, 1980–2024.</caption>
        <thead><tr><th>Years</th><th>Group</th><th>Films</th><th>Median</th><th>Under 100</th><th>100–119</th><th>120+</th></tr></thead>
        <tbody>${figures()}</tbody>
      </table></div>
    </details>
  </section>
</main>
<footer>Analysis based on <a href="https://data.imdb.com/non-commercial-datasets/">IMDb non-commercial datasets</a> and <a href="https://www.boxofficemojo.com/year/">Box Office Mojo</a>, December 2026.</footer>
</body>
</html>`;
