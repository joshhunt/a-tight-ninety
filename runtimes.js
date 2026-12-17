import baseline from './data/runtimes.json' with { type: 'json' };
import votes from './data/runtime-bands.json' with { type: 'json' };
import grosses from './data/box-office.json' with { type: 'json' };

const range = p => `${p.start}–${String(p.start + 4).slice(-2)}`;
const labels = ['160+', '150–159', '140–149', '130–139', '120–129', '110–119', '100–109', '90–99', '80–89', '60–79'];
const key = `<div class="key"><span class="short">Under 100 min</span><span class="middle">100–119 min</span><span class="long">120+ min</span></div>`;

function breakdown(byYear, start) {
  let short = 0, long = 0;
  for (let year = start; year < start + 5; year++) {
    const counts = byYear[year];
    short += counts[0] + counts[1] + counts[2];
    for (let i = 5; i < counts.length; i++) long += counts[i];
  }
  return { short, long };
}

// Keep the same axis and DOM nodes when the ranking changes.
const periods = baseline.map(p => {
  const entry = source => {
    const index = Object.keys(source[100].byYear).indexOf(String(p.start));
    if (index < 0) return null;
    return {
      ...p, ...breakdown(source[100].byYear, p.start),
      topMedian: source[100].medians[index / 5],
      tenMedian: source[10].medians[index / 5],
      ten: { start: p.start, ...breakdown(source[10].byYear, p.start) },
    };
  };
  return { votes: entry(votes), grosses: entry(grosses) };
});
const first = periods[0].votes;
const domesticFirst = periods.find(p => p.grosses).grosses;
const last = periods.at(-1);
const total = baseline.reduce((sum, p) => sum + p.films, 0).toLocaleString('en-US');

function text(a, b) {
  if (a === b) return a;
  return `<span class="votes">${a}</span><span class="grosses">${b ?? '—'}</span>`;
}

function proseNumber(a, b) {
  const values = [Math.floor(a), Math.floor(b)];
  const pad = values.some(n => n < 10) && values.some(n => n >= 10);
  return `<span class="number${pad ? ' padded' : ''}">${text(...values)}</span>`;
}

function heatmap(size) {
  const max = size === 100 ? 40 : 6;
  const heat = n => `${100 * n / max}%`;
  const steps = size === 100 ? [0, 10, 20, 30, 40] : [0, 2, 4, 6];
  const years = Object.entries(votes[size].byYear);
  return `<div class="scale">Films per cell ${steps.map(n => `<span style="--heat:${heat(n)}">${n}</span>`).join('')}</div>
  <table class="heatmap" style="--years:${years.length}" aria-label="Number of films by release year and runtime in minutes">
    <thead><tr><th scope="col">Year</th>${labels.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${years.map(([year, counts]) => `<tr>
      <th scope="row">${year}</th>${labels.map((label, i) => {
        const a = counts.at(-1 - i);
        const b = grosses[size].byYear[year]?.at(-1 - i);
        return `<td title="${year} · ${label} min" style="--a:${heat(a)};--b:${heat(b ?? 0)}">${text(a,b)}</td>`;
      }).join('')}
    </tr>`).join('')}</tbody>
  </table>`;
}

function trend() {
  const y = value => (140 - value) * 2;
  const x = i => i * 100 / (periods.length - 1);
  function line(key) {
    const a = periods.map(p => p.votes[key]);
    const b = periods.map(p => key === 'median' ? p.votes.median : p.grosses?.[key]);
    // Both adjoining strokes and the dot read the same interpolated coordinate.
    const coords = a.map((value, i) => {
      const start = y(value);
      const delta = y(b[i] ?? value) - start;
      return `--y${i}:calc(${start} + ${delta} * var(--ranking-progress))`;
    });
    const position = i => `left:${x(i)}%;--y:var(--y${i})`;
    return `<div class="line ${key}" style="--run:${x(1)}cqw;${coords.join(';')}">
      ${a.slice(1).map((_,i) => `<div class="stroke${b[i] == null || b[i+1] == null ? ' unavailable' : ''}" style="${position(i)};--next:var(--y${i+1})"></div>`).join('')}
      ${a.map((value,i) => `<i class="${b[i] == null ? 'unavailable' : ''}" style="${position(i)}"><span>${range(periods[i].votes)}: ${text(value,b[i])} min</span></i>`).join('')}
      <b style="--y:var(--y${a.length-1})">${text(a.at(-1), b.at(-1))} min</b>
    </div>`;
  }
  return `<div class="plot" aria-hidden="true">
    ${[140,130,120,110,100,90].map(n => `<div class="rule" style="top:${y(n)}%"><span>${n}</span></div>`).join('')}
    ${line('median')}${line('topMedian')}${line('tenMedian')}
    ${periods.map((p,i) => `<span class="tick${i % 3 === 0 ? ' major' : ''}" style="left:${x(i)}%">${range(p.votes)}</span>`).join('')}
  </div>`;
}

function bars() {
  function segment(band, { votes: a, grosses: b }) {
    const hundred = p => p[band] / 5;
    const ten = p => p.ten[band] * 2;
    const label = fn => text(`${Math.round(fn(a))}%`, b && `${Math.round(fn(b))}%`);
    return `<span class="${band}" style="--a:${hundred(a)}%;--b:${b ? hundred(b) : 0}%;--a-ten:${ten(a)}%;--b-ten:${b ? ten(b) : 0}%">
      <span class="for-hundred">${label(hundred)}</span><span class="for-ten">${label(ten)}</span>
    </span>`;
  }
  return periods.map(p => `<div class="period${p.grosses ? '' : ' missing'}"><b>${range(p.votes)}</b>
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
    const counts = p => size === 10 ? p?.ten : p;
    const median = size === 10 ? 'tenMedian' : 'topMedian';
    const count = fn => text(fn(counts(a)), b && fn(counts(b)));
    return `<tr><th>Top ${size}</th><td>${text(size*5,b && size*5)}</td><td>${text(a[median],b?.[median])}</td>
      <td>${count(p=>p.short)}</td><td>${count(p=>size*5-p.short-p.long)}</td><td>${count(p=>p.long)}</td></tr>`;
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
    <figcaption>Median runtime in minutes <span>1976–2025, grouped in five-year periods</span></figcaption>
    <div class="key"><span class="ten">Top 10</span><span class="short">Top 100</span><span class="all">All ${total} films worldwide</span></div>
    ${trend()}
    <p>In 2021–25, the median was ${last.votes.median} minutes worldwide, ${proseNumber(last.votes.topMedian,last.grosses.topMedian)} minutes in the top 100 and ${proseNumber(last.votes.tenMedian,last.grosses.tenMedian)} minutes in the top 10.</p>
    <p>Domestic grosses cover the US and Canada. Rankings start in 1981. Dashes indicate missing data.</p>
  </figure>
  <section>
    <h2>Where did the short ones go?</h2>
    <p>In <span class="number">${text(range(first),range(domesticFirst))}</span>, ${proseNumber(first.short/5,domesticFirst.short/5)}% of the top 100 ran under 100 minutes. By 2021–25, that share was ${proseNumber(last.votes.short/5,last.grosses.short/5)}%. In the top 10, it was just ${proseNumber(last.votes.ten.short*2,last.grosses.ten.short*2)}%.</p>
    <figure class="shares">
      <figcaption>Share of films by runtime <span><span class="for-hundred">500</span><span class="for-ten">50</span> films per five-year period</span></figcaption>
      ${toggle('sample', 'Films per year for runtime shares', [[100, 'Top 100'], [10, 'Top 10']])}
      ${key}
      ${bars()}
    </figure>
    <figure>
      <figcaption>Year by year <span>Top 100 by ${text('IMDb votes','domestic box office')}. Brighter cells mean more films in that minute range.</span></figcaption>
      ${heatmap(100)}
    </figure>
    <details><summary>Show the top 10 heatmap</summary>${heatmap(10)}</details>
  </section>
  <section>
    <h2>${text('One film','Six films')} out of 50.</h2>
    <p class="grosses">Six of the 50 top-ten domestic releases in 2021–25 came in under 100 minutes. Four were animated, including <em>Inside Out 2</em> and <em>Despicable Me 4</em>.</p>
    <p class="votes">Of the ten most-voted films of each year from 2021 to 2025, only <em>The Super Mario Bros. Movie</em> made it under 100 minutes. It took 92.</p>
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
    <p class="grosses">We used <a href="https://www.boxofficemojo.com/year/2025/?grossesOption=totalGrosses">Box Office Mojo’s annual domestic release charts</a> (US and Canada), starting in 1981 when we could fill a top 100. We ranked qualifying releases by their full domestic gross, including earnings after December. Reissues count in their domestic release year, once per film per year. We matched titles to IMDb by name and year or title ID. The worldwide baseline uses IMDb’s original release years.</p>
    <p class="votes">We ranked films within each IMDb release year by total votes, not average score. Votes measure attention from IMDb users, not what everyone watched. Older films have had longer to collect votes.</p>
    <p>Each heatmap cell counts films in one year. For the bars and medians we pooled five years at a time. Bar labels are rounded. Coverage of less familiar films varies over time.</p>
    <details><summary>See the figures for each period</summary>
      <div class="scroll"><table>
        <caption>Median minutes and film counts by ${text('IMDb votes','domestic box office')}, grouped in five-year periods.</caption>
        <thead><tr><th>Years</th><th>Group</th><th>Films</th><th>Median</th><th>Under 100</th><th>100–119</th><th>120+</th></tr></thead>
        <tbody>${figures()}</tbody>
      </table></div>
    </details>
  </section>
</main>
<footer>Analysis based on <a href="https://data.imdb.com/non-commercial-datasets/">IMDb non-commercial datasets</a> and <a href="https://www.boxofficemojo.com/year/">Box Office Mojo</a>, December 2026.</footer>
</body>
</html>`;
