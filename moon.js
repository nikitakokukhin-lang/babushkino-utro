const phases = [
  'Новолуние', 'Растущий серп', 'Первая четверть', 'Растущая Луна',
  'Полнолуние', 'Убывающая Луна', 'Последняя четверть', 'Убывающий серп',
];

export function moonData(astronomy, date) {
  const angle = astronomy.MoonPhase(date);
  const phaseIndex = Math.round(angle / 45) % 8;
  return {
    angle,
    name: phases[phaseIndex],
    illumination: Math.round(100 * astronomy.Illumination(astronomy.Body.Moon, date).phase_fraction),
    direction: angle < 180 ? 'Луна растёт' : 'Луна убывает',
    nextFull: astronomy.SearchMoonPhase(180, date, 32).date,
    nextNew: astronomy.SearchMoonPhase(0, date, 32).date,
  };
}

export function moonPath(angle) {
  const waxing = angle < 180;
  const innerRadius = Math.max(.001, Math.abs(44 * Math.cos(angle * Math.PI / 180))).toFixed(3);
  const crescent = angle < 90 || angle > 270;
  const rim = waxing ? 1 : 0;
  const terminator = crescent ? 1 - rim : rim;
  if (angle < .02 || angle > 359.98) return '';
  return `M50 6 A44 44 0 0 ${rim} 50 94 A${innerRadius} 44 0 0 ${terminator} 50 6 Z`;
}
