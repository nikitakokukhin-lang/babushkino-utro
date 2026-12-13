export const person = {
  address: 'бабулечка',
  grandson: 'Никита',
  grandsonGenitive: 'Никиты',
  zodiac: 'Близнецы',
  zodiacGenitive: 'Близнецов',
  zodiacSymbol: '♊',
  birthday: '06-07', // Месяц-день. Пустая строка отключает поздравление.
};

export const holidays = {
  '01-01': 'С Новым годом, бабулечка! Пусть в новом году будет побольше душевных встреч, хороших новостей и тихих вечеров за любимым чаем. Крепко тебя обнимаю!',
  '03-08': 'С 8 Марта, бабулечка! Пусть весна приносит тебе много света, свежих цветов и радостных минут. Обнимаю тебя с любовью!',
};

export const birthdayWish = `С днём рождения, дорогая ${person.address}! Желаю тебе здоровья, радости и много тёплых минут рядом с близкими. Пусть в твоём доме всегда будет уютно и светло. Крепко обнимаю!`;

const SPECIAL_DAYS_STORAGE = 'babushkino-utro-special-days-v1';

function validDates(dates, annual) {
  const pattern = annual ? /^\d{2}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/;
  return Array.isArray(dates) && dates.every(value => {
    if (typeof value !== 'string' || !pattern.test(value)) return false;
    // Високосный эталонный год позволяет указать ежегодное 29 февраля.
    const key = annual ? '2000-' + value : value;
    const date = new Date(key + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key;
  });
}

export function validateSpecialDays(config) {
  if (!config || typeof config !== 'object') throw new Error('Проверь формат special-days.json');
  const {presentation} = config;
  if (!validDates(config.hiddenForecastDates, false) ||
      !validDates(config.annualHiddenForecastDates, true) ||
      !presentation || typeof presentation.backgroundColor !== 'string' ||
      !/^#[0-9a-f]{6}$/i.test(presentation.backgroundColor) ||
      !['heading', 'message'].every(key => typeof presentation[key] === 'string' && presentation[key].trim())) {
    throw new Error('Проверь даты и поля оформления в special-days.json');
  }
  return config;
}

async function fetchSpecialDays(url, cache) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url, {cache, signal: controller.signal});
    if (!response.ok) throw new Error('Не удалось загрузить special-days.json');
    return validateSpecialDays(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadSpecialDays() {
  const bundled = new URL('./special-days.json', import.meta.url);
  // Отдельный адрес обходит автономную копию файла при обычной перезагрузке.
  try {
    const config = await fetchSpecialDays(new URL('?latest=1', bundled), 'no-store');
    try { localStorage.setItem(SPECIAL_DAYS_STORAGE, JSON.stringify(config)); } catch {}
    return config;
  } catch (error) {
    if (error instanceof SyntaxError || error.message.startsWith('Проверь')) {
      console.warn('special-days.json: показана сохранённая конфигурация, если она доступна.', error.message);
    }
    try {
      return validateSpecialDays(JSON.parse(localStorage.getItem(SPECIAL_DAYS_STORAGE)));
    } catch {
      return fetchSpecialDays(bundled, 'default');
    }
  }
}

export function specialDay(key, config) {
  if (config && (config.hiddenForecastDates.includes(key) ||
      config.annualHiddenForecastDates.includes(key.slice(5)))) return config.presentation;
  return null;
}
