import {dayStart, HOUR, printClock} from './time.js';

export const NOAA = {
  measured: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
  predicted: 'https://services.swpc.noaa.gov/text/3-day-geomag-forecast.txt',
  predictedJson: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json',
  outlook: 'https://services.swpc.noaa.gov/text/27-day-outlook.txt',
};

export const labels = [
  'Спокойная магнитосфера', 'Повышенная геомагнитная активность',
  'Слабая магнитная буря G1', 'Умеренная магнитная буря G2',
  'Сильная магнитная буря G3', 'Очень сильная магнитная буря G4',
  'Экстремальная магнитная буря G5',
];
export const descriptions = [
  'Магнитное поле Земли меняется слабо.',
  'Магнитное поле Земли меняется заметнее обычного. Уровня магнитной бури эти значения ещё не достигают.',
  'По шкале NOAA это первый уровень магнитной бури.',
  'По шкале NOAA это второй уровень магнитной бури.',
  'По шкале NOAA это третий уровень магнитной бури.',
  'По шкале NOAA это четвёртый уровень магнитной бури.',
  'По шкале NOAA это пятый, высший уровень магнитной бури.',
];

export function level(kp) {
  if (kp < 3) return 0;
  if (kp < 5) return 1;
  return Math.floor(kp) - 3;
}
export function tone(kp) {
  if (kp == null) return 'missing';
  return ['calm', 'raised'][level(kp)] || 'storm';
}
const usualKp = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
const preciseKp = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 20});
export function kpText(kp) {
  if (kp == null) return '—';
  const rounded = Number(kp.toFixed(2));
  return (level(rounded) === level(kp) ? usualKp : preciseKp).format(kp);
}

function parseMoment(value) {
  if (typeof value !== 'string') return NaN;
  const raw = value.trim().replace(' ', 'T');
  return Date.parse(/[Zz]$|[+-]\d\d:\d\d$/.test(raw) ? raw : raw + 'Z');
}
function numberKp(raw) {
  if (raw == null || String(raw).trim() === '') return null;
  const kp = Number(raw);
  return Number.isFinite(kp) && kp >= 0 && kp <= 9 ? kp : null;
}

export function parseSeries(rows, prediction) {
  if (!Array.isArray(rows) || !rows.length) return [];
  let records = rows;
  if (Array.isArray(rows[0])) {
    const keys = rows[0];
    records = rows.slice(1).map(row => Object.fromEntries(keys.map((key, index) => [key, row[index]])));
  }
  return records.flatMap(row => {
    if (!row || (prediction && !/^predicted$/i.test(row.observed))) return [];
    const start = parseMoment(row.time_tag);
    const kp = numberKp(row.Kp == null ? row.kp : row.Kp);
    return Number.isFinite(start) && kp !== null ? [{start, kp}] : [];
  }).sort((a, b) => a.start - b.start);
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseIssued(text) {
  const header = /^:Issued:\s+(\d{4})\s+([A-Z][a-z]{2})\s+(\d{2})\s+(\d{2})(\d{2}) UTC/m.exec(text);
  if (!header || !months.includes(header[2])) return null;
  const [, year, month, day, hour, minute] = header;
  return Date.UTC(Number(year), months.indexOf(month), Number(day), Number(hour), Number(minute));
}

export function parseForecast(text) {
  const issue = /^:Issued:\s+(\d{4})\s+([A-Z][a-z]{2})\s+(\d{2})/m.exec(text);
  const lines = text.split(/\r?\n/);
  const table = lines.findIndex(line => /^NOAA Kp index (forecast|breakdown)/i.test(line));
  if (!issue || table < 0) return [];
  const issueMonth = months.indexOf(issue[2]);
  if (issueMonth < 0) return [];
  const columns = lines.slice(table + 1, table + 5).find(line => /(?:[A-Z][a-z]{2}\s+\d{1,2}\s*){3}/.test(line));
  if (!columns) return [];
  const starts = Array.from(columns.matchAll(/([A-Z][a-z]{2})\s+(\d{1,2})/g), ([, name, day]) => {
    const month = months.indexOf(name);
    let year = Number(issue[1]);
    if (issueMonth === 11 && month === 0) year += 1;
    return month < 0 ? NaN : Date.UTC(year, month, Number(day));
  });
  const result = [];
  for (const line of lines.slice(table + 1, table + 14)) {
    const match = /^\s*(\d{2})-\d{2}UT\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const values = match[2].split(/\s+/);
    starts.forEach((start, index) => {
      const kp = numberKp(values[index]);
      if (kp !== null && Number.isFinite(start)) result.push({start: start + Number(match[1]) * HOUR, kp});
    });
  }
  return result.sort((a, b) => a.start - b.start);
}

export function parseOutlook(text) {
  const values = {};
  const dateKey = (y, m, d) => y + '-' + String(months.indexOf(m) + 1).padStart(2, '0') + '-' + d;
  for (const line of text.split(/\r?\n/)) {
    const match = /^(\d{4})\s+([A-Z][a-z]{2})\s+(\d{2})\s+\d+\s+\d+\s+(\d)\s*$/.exec(line.trim());
    if (match && months.includes(match[2])) values[dateKey(match[1], match[2], match[3])] = Number(match[4]);
  }
  return {values, issued: parseIssued(text)};
}

export function dayForecast(rows, key, now) {
  const start = dayStart(key);
  const end = start + 24 * HOUR;
  const relevant = rows.filter(row => row.start < end && row.start + 3 * HOUR > start);
  // Для сегодняшнего максимума учитываем и прогнозы прошедших часов того же выпуска,
  // если из этого выпуска ещё доступен прогноз хотя бы на один предстоящий интервал дня.
  if (!relevant.some(row => row.start + 3 * HOUR > now)) return null;
  const intervals = [];
  for (const row of relevant) {
    if (row.kp < 3) continue;
    const first = Math.max(row.start, start);
    const last = Math.min(row.start + 3 * HOUR, end);
    const previous = intervals[intervals.length - 1];
    if (previous && previous[1] === first) previous[1] = last;
    else intervals.push([first, last]);
  }
  return {
    kp: Math.max(...relevant.map(row => row.kp)),
    periods: intervals.map(([first, last]) => printClock(first) + '–' + (last === end ? '24:00' : printClock(last))),
  };
}

export function forecastForDay(rows, outlook, key, now) {
  const short = dayForecast(rows, key, now);
  if (short) return {...short, source: 'predicted'};
  const kp = outlook && outlook.values[key];
  return kp == null ? null : {kp, periods: [], source: 'outlook'};
}

export function latestObserved(rows, now) {
  // Запись планетарного Kp привязана к началу трёхчасового интервала UTC.
  const row = rows.filter(item => item.start <= now && now - item.start <= 9 * HOUR).pop();
  return row || null;
}

export function usable(snapshot, type, now) {
  if (!snapshot) return false;
  const age = now - snapshot.savedAt;
  const limit = type === 'outlook' ? 8 * 24 * HOUR : 24 * HOUR;
  if (!(age >= -5 * 60000 && age <= limit)) return false;
  return type !== 'outlook' || snapshot.value.issued === null || now - snapshot.value.issued <= limit;
}

async function requestWeather(key, format, fetcher) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetcher(NOAA[key], {cache: 'no-store', signal: controller.signal});
    if (!response.ok) throw new Error('NOAA ' + response.status);
    // Ограничение времени действует и после получения заголовков, пока читается тело ответа.
    return await response[format]();
  } finally {
    clearTimeout(timeout);
  }
}

export async function freshWeather(type, fetcher = fetch) {
  let value;
  let issued = null;
  if (type === 'outlook') {
    value = parseOutlook(await requestWeather(type, 'text', fetcher));
    if (!Object.keys(value.values).length) throw new Error('Пустой ответ NOAA');
  } else if (type === 'predicted') {
    try {
      const text = await requestWeather(type, 'text', fetcher);
      value = parseForecast(text);
      if (value.length) issued = parseIssued(text);
    } catch {
      value = [];
    }
    // У резервного источника собственные девять секунд и отдельный сигнал отмены.
    if (!value.length) value = parseSeries(await requestWeather('predictedJson', 'json', fetcher), true);
  } else {
    value = parseSeries(await requestWeather(type, 'json', fetcher), false);
  }
  if (Array.isArray(value) && !value.length) throw new Error('Пустой ответ NOAA');
  const snapshot = {value, savedAt: Date.now()};
  if (type === 'predicted') snapshot.issued = issued;
  return snapshot;
}
