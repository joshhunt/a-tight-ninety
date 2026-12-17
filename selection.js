export const members = [
  'davidehrlich', 'flophousecat', 'dankmccoy',
  'colonelmortimer', 'davidlsims', '_joshhunt', 'tvaziri',
];
export const defaultLimit = 100;
export const maxMinutes = 120;
export const minimumRating = 3.25;
export const minimumVotes = 500;
export const day = 86_400_000;

export function isRecent(film, today) {
  const age = today - Date.parse(film.release);
  return age >= 0 && age < 730 * day;
}

export function eligible(film) {
  return film.minutes >= 60 && film.minutes < maxMinutes &&
    film.rating >= minimumRating && film.votes >= minimumVotes;
}
