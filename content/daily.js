import {HOUR} from '../time.js';
import horoscopes, {topics} from './horoscopes.js';
import thoughts from './thoughts.js';

const modulo = (value, length) => ((value % length) + length) % length;

export function dailyContent(key) {
  // Номер реальных календарных суток продолжается через 29 февраля и Новый год.
  const day = Date.parse(key + 'T00:00:00Z') / (24 * HOUR);
  const cycle = Math.floor(day / horoscopes.general.length);
  const general = modulo(day * 7, horoscopes.general.length);
  const used = new Set(topics.general[general].split(','));
  const reading = {general: horoscopes.general[general]};

  for (const [section, step] of [['family', 11], ['mood', 13], ['advice', 17]]) {
    const texts = horoscopes[section];
    const start = modulo(day * step + cycle * (step - 2), texts.length);
    for (let offset = 0; offset < texts.length; offset += 1) {
      const index = (start + offset) % texts.length;
      const tags = topics[section][index].split(',');
      if (tags.some(tag => used.has(tag))) continue;
      reading[section] = texts[index];
      tags.forEach(tag => used.add(tag));
      break;
    }
  }

  return {thought: thoughts[modulo(day, thoughts.length)], reading};
}
