const form = document.querySelector('.toolbar');
const { genre, runtime, sort } = form.elements;
const list = document.querySelector('#films');
const groups = Array.from(list.querySelectorAll('ul'), year => ({
  year, popular: [...year.children],
}));
const shuffle = document.querySelector('#surprise');
const empty = document.querySelector('#empty');

function filter() {
  const limit = Number(runtime.value);
  const inclusive = runtime.selectedOptions[0].hasAttribute('data-inclusive');
  const max = inclusive ? limit : limit - 1;
  document.querySelector('#duration').textContent = `${inclusive ? 'up to' : 'under'} ${limit} minutes`;
  let any = false;
  for (const { year, popular } of groups) {
    let matches = false;
    for (const item of popular) {
      item.hidden = Number(item.dataset.minutes) > max ||
        (genre.value !== '' && !item.dataset.genres.split(',').includes(genre.value));
      if (!item.hidden) matches = true;
    }
    year.parentElement.hidden = !matches;
    if (matches) any = true;
  }
  empty.hidden = any;
  shuffle.disabled = !any;
}

function order() {
  const compare = {
    release: (a, b) => b.dataset.release.localeCompare(a.dataset.release),
    rating: (a, b) => b.dataset.rating - a.dataset.rating,
    minutes: (a, b) => a.dataset.minutes - b.dataset.minutes,
  }[sort.value];
  for (const { year, popular } of groups) {
    year.replaceChildren(...(compare ? popular.toSorted(compare) : popular));
  }
}

genre.onchange = runtime.onchange = filter;
sort.onchange = order;
empty.querySelector('button').onclick = () => {
  genre.selectedIndex = 0;
  runtime.value = runtime.querySelector('[selected]').value;
  filter();
  genre.focus();
};
shuffle.onclick = () => {
  const choices = list.querySelectorAll('li:not([hidden]) button');
  choices[Math.floor(Math.random() * choices.length)].click();
};
for (const control of form.querySelectorAll('[hidden]')) control.hidden = false;
shuffle.hidden = false;
window.addEventListener('pageshow', () => {
  if (sort.value !== 'popular') order();
  filter();
});
