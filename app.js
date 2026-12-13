import {person, holidays, birthdayWish, loadSpecialDays, specialDay} from './content/config.js';
import wishes from './content/wishes.js';
import {dailyContent} from './content/daily.js';
import comments from './content/storm-comments.js';
import {
  dayKey, shiftDay, weekday, printDate, printShort, printMonth, printClock,
  dailyIndex, salutation, HOUR,
} from './time.js';
import {labels, descriptions, level, tone, kpText, forecastForDay, latestObserved, usable, freshWeather} from './weather.js';
import {moonData, moonPath} from './moon.js';

const byId = id => document.getElementById(id);
function put(id, value) {
  const node = byId(id);
  if (node.textContent !== value) node.textContent = value;
}
function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

const types = ['measured', 'predicted', 'outlook'];
const STORAGE_KEY = 'babushkino-utro-weather-v1';
function readWeather() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}
const weather = readWeather();
const live = new Set();
let today = '';
let selected = '';
let lastWeatherHour = -1;
let lastMoonMinute = -1;
let lastRefresh = -Infinity;
let pending = false;
let refreshQueued = false;
let attempted = false;
let activeSection = '';
let specialDays;
let forecasts = new Map();

const sections = ['home', 'storms', 'horoscope'];
const navLinks = document.querySelectorAll('.bottom-nav a');

function navigate(moveFocus) {
  const hash = location.hash.slice(1);
  const target = sections.includes(hash) ? hash : 'home';
  if (target === activeSection) return;
  for (const id of sections) byId(id).hidden = id !== target;
  for (const link of navLinks) {
    if (link.hash === '#' + target) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (activeSection) {
    if (moveFocus) byId(target).querySelector('h1').focus({preventScroll: true});
    window.scrollTo(0, 0);
  }
  activeSection = target;
}

function renderDate() {
  const monthDay = today.slice(5);
  const wish = monthDay === person.birthday
    ? birthdayWish
    : holidays[monthDay] || wishes[monthDay];
  for (const id of ['short-date', 'full-date']) byId(id).dateTime = today;
  put('short-date', printShort(today));
  put('full-date', printDate(today));
  put('wish', wish);
  const {thought, reading} = dailyContent(today);
  const short = reading.general.match(/^.*?[.!?](?=\s|$)/);
  put('horoscope-summary', short ? short[0] : reading.general);
  for (const key of ['general', 'family', 'mood', 'advice']) put('reading-' + key, reading[key]);
  put('thought', thought);
}

function renderMoon(now) {
  if (!globalThis.Astronomy) {
    put('moon-phase', 'Лунный календарь недоступен');
    return;
  }
  const moon = moonData(globalThis.Astronomy, now);
  put('moon-phase', moon.name);
  put('moon-illumination', 'Освещено ' + moon.illumination + '%');
  put('moon-direction', moon.direction);
  put('full-moon', printShort(dayKey(moon.nextFull)) + ', ' + printClock(+moon.nextFull));
  put('new-moon', printShort(dayKey(moon.nextNew)) + ', ' + printClock(+moon.nextNew));
  byId('moon-lit').setAttribute('d', moonPath(moon.angle));
}

function entry(type, now) {
  return usable(weather[type], type, now) ? weather[type].value : null;
}
function careText(key, kp) {
  const choices = comments[level(kp)];
  return choices[dailyIndex(key) % choices.length];
}

function wishNodes(presentation, headingTag = 'h3') {
  return [element(headingTag, presentation.heading), element('p', presentation.message)];
}

function forecastLabel(forecast) {
  const prefix = forecast.source === 'outlook' ? 'Предварительно: ' : '';
  return prefix + 'Kp ' + kpText(forecast.kp) + ' · ' + labels[level(forecast.kp)];
}

const weatherTones = ['calm', 'raised', 'storm', 'missing', 'special-day'];
function setWeatherTone(node, className) {
  node.classList.remove(...weatherTones);
  if (className) node.classList.add(className);
}

function renderNearForecast() {
  const fragment = document.createDocumentFragment();
  ['Сегодня', 'Завтра', 'Послезавтра'].forEach((caption, index) => {
    const key = shiftDay(today, index);
    const presentation = specialDay(key, specialDays);
    const card = element('div', '', 'forecast-day');
    card.append(element('h3', caption + ' · ' + printShort(key)));
    if (presentation) {
      card.classList.add('special-day');
      card.append(...wishNodes(presentation));
    } else {
      const forecast = forecasts.get(key);
      const label = element('p');
      const dot = element('i', '', 'dot ' + tone(forecast && forecast.kp));
      dot.setAttribute('aria-hidden', 'true');
      label.append(dot, forecast ? forecastLabel(forecast) : 'Прогноза нет');
      card.append(label);
      if (forecast && forecast.periods.length) {
        card.append(element('p', 'Повышенная активность: ' + forecast.periods.join(', '), 'muted'));
      }
    }
    fragment.append(card);
  });
  byId('short-forecast').replaceChildren(fragment);
}

function renderCalendarDetail() {
  const presentation = specialDay(selected, specialDays);
  const forecast = forecasts.get(selected);
  const children = [element('h3', printDate(selected))];
  if (presentation) children.push(...wishNodes(presentation));
  else if (!forecast) children.push(element('p', 'На эту дату прогноза пока нет.'));
  else children.push(
    element('p', forecastLabel(forecast), 'weather-label'),
    element('p', descriptions[level(forecast.kp)]),
    element('p', careText(selected, forecast.kp), 'gentle'),
  );
  const detail = byId('calendar-detail');
  setWeatherTone(detail, presentation ? 'special-day' : '');
  detail.replaceChildren(...children);
}

function renderCalendar() {
  const root = byId('calendar');
  const focused = document.activeElement.dataset.date;
  const fragment = document.createDocumentFragment();
  let grid;
  let month = '';
  for (let i = 0; i < 27; i += 1) {
    const key = shiftDay(today, i);
    if (key.slice(0, 7) !== month) {
      month = key.slice(0, 7);
      fragment.append(element('h3', printMonth(key)));
      grid = element('div', '', 'calendar-grid');
      for (const day of ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']) {
        const heading = element('span', day);
        heading.setAttribute('aria-hidden', 'true');
        grid.append(heading);
      }
      for (let j = 0; j < weekday(key); j += 1) {
        const space = element('span');
        space.setAttribute('aria-hidden', 'true');
        grid.append(space);
      }
      fragment.append(grid);
    }
    const presentation = specialDay(key, specialDays);
    const forecast = forecasts.get(key);
    const kp = forecast && forecast.kp;
    const button = element('button', String(Number(key.slice(-2))), presentation ? 'special-day' : tone(kp));
    button.type = 'button';
    button.dataset.date = key;
    const accessibleLabel = presentation ? 'пожелание дня' : forecast ? forecastLabel(forecast) : 'нет данных';
    button.setAttribute('aria-label', printDate(key) + ', ' + accessibleLabel);
    button.setAttribute('aria-pressed', String(key === selected));
    if (key === today) button.setAttribute('aria-current', 'date');
    grid.append(button);
  }
  root.replaceChildren(fragment);
  if (focused) {
    const previous = root.querySelector('[data-date="' + focused + '"]');
    if (previous) previous.focus({preventScroll: true});
  }
  renderCalendarDetail();
}

function renderWeather(now) {
  if (specialDays === undefined) return;
  const predict = entry('predicted', now) || [];
  const observed = latestObserved(entry('measured', now) || [], now);
  const outlook = entry('outlook', now);
  forecasts = new Map();
  if (specialDays) {
    for (let index = 0; index < 27; index += 1) {
      const key = shiftDay(today, index);
      const forecast = forecastForDay(index < 3 ? predict : [], outlook, key, now);
      forecasts.set(key, forecast);
    }
  }
  const forecast = forecasts.get(today);
  const presentation = specialDay(today, specialDays);
  const currentKp = forecast ? forecast.kp : observed && observed.kp;
  const hasData = Boolean(forecast || observed || outlook);
  const usingSaved = (observed && !live.has('measured')) || (outlook && !live.has('outlook')) ||
    Array.from(forecasts.values()).some(item => item && !live.has(item.source));

  let status = '';
  if (!specialDays) status = 'Настройки отображения прогнозов недоступны.';
  else if (!attempted) status = hasData ? 'Показываем сохранённые данные. Проверяем обновление…' : 'Загружаем данные NOAA…';
  else if (!forecast) status = 'Актуального прогноза на сегодня пока нет.';
  else if (forecast.source === 'outlook') status = 'Краткосрочного прогноза на сегодня пока нет.';
  if (attempted && usingSaved) status += (status ? ' ' : '') + 'Часть данных взята из сохранённых.';
  put('weather-status', status);

  put('measured', kpText(observed && observed.kp));
  put('measured-at', observed ? 'С ' + printClock(observed.start) + ', ' + printShort(dayKey(observed.start)) : 'Свежих данных нет');
  byId('storm-numbers').classList.toggle('single', Boolean(presentation));
  byId('storm-prediction').hidden = Boolean(presentation);
  put('predicted-heading', forecast && forecast.source === 'outlook' ? 'Предварительный максимум Kp' : 'Максимум Kp по прогнозу');
  put('predicted', kpText(!presentation && forecast ? forecast.kp : null));

  const specialToday = byId('today-special');
  specialToday.hidden = !presentation;
  specialToday.replaceChildren(...(presentation ? wishNodes(presentation) : []));
  const label = currentKp == null || presentation ? '' :
    (forecast ? (forecast.source === 'outlook' ? 'Предварительно: ' : 'По прогнозу: ') : 'По наблюдениям: ') + labels[level(currentKp)].toLowerCase();
  put('weather-label', label);
  const note = byId('weather-note');
  note.hidden = currentKp == null || Boolean(presentation);
  put('weather-note', note.hidden ? '' : careText(today, currentKp));

  const homeTeaser = byId('storm-teaser');
  setWeatherTone(homeTeaser, presentation ? 'special-day' : tone(forecast && forecast.kp));
  put('storm-summary-heading', presentation ? presentation.heading : 'Магнитные бури');
  put('storm-summary', presentation ? presentation.message :
    forecast ? forecastLabel(forecast) + (attempted && !live.has(forecast.source) ? ' · сохранённый прогноз' : '') :
      attempted || !specialDays ? 'Актуального прогноза пока нет' : 'Загружаем прогноз…');

  const savedAt = observed ? weather.measured.savedAt : null;
  const receivedDate = savedAt === null ? '' : dayKey(savedAt);
  put('weather-times', receivedDate ? 'Наблюдения получены: ' + printShort(receivedDate) + ' ' + receivedDate.slice(0, 4) + ' г. в ' + printClock(savedAt) : '');
  const scale = byId('kp-scale');
  scale.hidden = Boolean(presentation);
  scale.replaceChildren(...(presentation ? [] : Array.from({length: 10}, (_, index) => {
    const mark = currentKp != null && Math.floor(currentKp) === index;
    const node = element('li', String(index), tone(index) + (mark ? ' marked' : ''));
    if (mark) node.setAttribute('aria-label', 'Отмеченный уровень Kp ' + kpText(currentKp));
    return node;
  })));
  renderNearForecast();
  renderCalendar();
}

function renderClock(force = false) {
  const now = new Date();
  const key = dayKey(now);
  if (key !== today) {
    today = key;
    selected = today;
    renderDate();
    force = true;
  }
  put('greeting', salutation(now) + ', ' + person.address + '!');
  const minute = Math.floor(+now / 60000);
  if (force || minute !== lastMoonMinute) {
    lastMoonMinute = minute;
    renderMoon(now);
  }
  const hour = Math.floor(+now / HOUR);
  if (force || hour !== lastWeatherHour) {
    lastWeatherHour = hour;
    renderWeather(+now);
  }
}

async function refresh(foregroundEvent = false) {
  if (document.hidden) return;
  if (pending) {
    if (foregroundEvent) refreshQueued = true;
    return;
  }
  if (!foregroundEvent && Date.now() - lastRefresh < 15 * 60000) return;
  pending = true;
  try {
    live.clear();
    if (navigator.onLine !== false) {
      await Promise.all(types.map(async type => {
        try {
          weather[type] = await freshWeather(type);
          live.add(type);
        } catch {
          // Каждый источник обновляется независимо, сохранённый ответ остаётся доступен.
        }
      }));
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(weather)); } catch {}
    }
  } finally {
    pending = false;
    if (navigator.onLine === false) live.clear();
    attempted = true;
    lastRefresh = Date.now();
    renderClock(true);
    if (refreshQueued) {
      refreshQueued = false;
      refresh(true);
    }
  }
}

byId('calendar').addEventListener('click', event => {
  const button = event.target.closest('button[data-date]');
  if (!button) return;
  const previous = byId('calendar').querySelector('[aria-pressed=true]');
  if (previous) previous.setAttribute('aria-pressed', 'false');
  selected = button.dataset.date;
  button.setAttribute('aria-pressed', 'true');
  renderCalendarDetail();
});
function wake() {
  if (document.hidden) return;
  renderClock(true);
  refresh(true);
}
document.addEventListener('visibilitychange', wake);
window.addEventListener('pageshow', event => { if (event.persisted) wake(); });
window.addEventListener('online', wake);
window.addEventListener('offline', () => {
  live.clear();
  attempted = true;
  renderClock(true);
});
window.addEventListener('hashchange', () => navigate(true));
setInterval(() => {
  if (document.hidden) return;
  renderClock();
  refresh();
}, 1000);

put('signature', 'С любовью, твой внук ' + person.grandson + ' ❤️');
put('wish-heading', 'Пожелание от ' + person.grandsonGenitive);
put('zodiac-card-title', 'Гороскоп для ' + person.zodiacGenitive);
put('zodiac', person.zodiac);
put('zodiac-symbol', person.zodiacSymbol);
navigate(false);
renderClock(true);
refresh(true);
loadSpecialDays().then(config => {
  specialDays = config;
  document.documentElement.style.setProperty('--special', config.presentation.backgroundColor);
}, error => {
  specialDays = null;
  console.warn(error.message);
}).then(() => renderClock(true));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Офлайн-копия пока недоступна:', error.message);
  });
}
