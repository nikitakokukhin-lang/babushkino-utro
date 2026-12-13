export const HOUR = 3600000;
const DAY = 24 * HOUR;
const OFFSET = 7 * HOUR;
const LANG = 'ru-RU';
const ZONE = 'Asia/Krasnoyarsk';
const dateTime = new Intl.DateTimeFormat(LANG, {
  timeZone: ZONE, day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const fullDate = new Intl.DateTimeFormat(LANG, {
  timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});
const shortDate = new Intl.DateTimeFormat(LANG, {timeZone: ZONE, day: 'numeric', month: 'long'});
const monthName = new Intl.DateTimeFormat(LANG, {timeZone: ZONE, month: 'long', year: 'numeric'});
const timeOnly = new Intl.DateTimeFormat(LANG, {
  timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const capital = text => text[0].toUpperCase() + text.slice(1);

export function dayKey(date) {
  return new Date(+date + OFFSET).toISOString().slice(0, 10);
}
export function localHour(date) {
  return new Date(+date + OFFSET).getUTCHours();
}
export function dayStart(key) {
  return Date.parse(key + 'T00:00:00Z') - OFFSET;
}
export function shiftDay(key, days) {
  return dayKey(dayStart(key) + days * DAY);
}
export function weekday(key) {
  return (new Date(key + 'T00:00:00Z').getUTCDay() + 6) % 7;
}
export function dailyIndex(key) {
  const part = key.slice(5);
  if (part === '02-29') return 365;
  return (Date.parse('2001-' + part + 'T00:00:00Z') - Date.UTC(2001, 0, 1)) / DAY;
}
export function salutation(date) {
  const hour = localHour(date);
  if (hour < 5 || hour >= 23) return 'Спокойной ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

export const printDate = key => capital(fullDate.format(dayStart(key)));
export const printShort = key => shortDate.format(dayStart(key));
export const printMonth = key => capital(monthName.format(dayStart(key)));
export const printMoment = value => dateTime.format(value);
export const printClock = value => timeOnly.format(value);
