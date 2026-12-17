export const members = [
  'davidehrlich', 'grifflightning', 'flophousecat', 'dankmccoy',
  'colonelmortimer', 'davidlsims', '_joshhunt',
  'demiadejuyigbe', 'jbouie', 'tvaziri',
];
export const limit = 100;
export const minimumRating = 3.25;
export const minimumVotes = 500;
export const tmdbRating = 6.5;
export const tmdbVotes = 50;
export const regions = ['USA', 'UK', 'Australia'];
export const day = 86_400_000;

export function isRecent(film, today) {
  const age = today - Date.parse(film.release);
  return age >= 0 && age < 730 * day;
}

export function eligible(film, today) {
  return isRecent(film, today) && film.minutes >= 60 && film.minutes < limit &&
    film.rating >= minimumRating && film.votes >= minimumVotes;
}
