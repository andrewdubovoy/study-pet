import { isGradeScale, type GradeBand, type Task } from './model.ts';

const bandLine = /^(?:количество\s+баллов?\s+)?(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*[-–—:=]\s*(.+)$/iu;
const pointFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 });

export function formatPoints(points: number) {
  return pointFormat.format(points);
}

export function parseGradeScale(value: string): GradeBand[] {
  const text = value.trim();
  if (!text) throw new Error('Введи хотя бы один диапазон.');
  let bands: unknown;
  if (text.startsWith('[')) {
    try { bands = JSON.parse(text); }
    catch { throw new Error('Не удалось прочитать шкалу в формате JSON.'); }
  } else {
    bands = text.split(/\r?\n/).flatMap((raw, index) => {
      const line = raw.trim();
      if (!line) return [];
      const match = bandLine.exec(line);
      if (!match) throw new Error(`Строка ${index + 1}: нужен формат «90–100 — Отлично».`);
      const [, min, max, label] = match;
      return [{ min: Number(min.replace(',', '.')), max: Number(max.replace(',', '.')),
        label: label.trim().replace(/^["«“]|["»”]$/gu, '').trim() }];
    });
  }
  if (!isGradeScale(bands)) throw new Error('Проверь границы диапазонов. Диапазоны должны иметь названия и не пересекаться.');
  return bands.sort((a, b) => b.min - a.min);
}

export function summarizeRating(tasks: Task[], scale?: GradeBand[]) {
  let maximum = 0;
  let actual = 0;
  let projected = 0;
  let rated = 0;
  let included = 0;
  for (const { points } of tasks) {
    if (!points) continue;
    rated++;
    maximum += points.max;
    actual += points.earned ?? 0;
    const expected = points.earned ?? points.forecast;
    if (expected !== null) {
      included++;
      projected += expected;
    }
  }
  const total = Number.isFinite(projected) ? Number(projected.toFixed(6)) : projected;
  const grade = included ? scale?.find(({ min, max }) => total >= min && total <= max)?.label : undefined;
  return { maximum, actual, projected: total, rated, included, grade };
}
