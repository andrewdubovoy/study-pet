import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGradeScale, summarizeRating } from '../src/entities/tracker/rating.ts';

const scale = parseGradeScale('количество баллов 90-100 — «Отлично»\n75–89 — Хорошо\n0–74 — Допуск');
const task = (max, earned, forecast) => ({ points: { max, earned, forecast } });

test('parses pasted scales and JSON, rejecting overlaps and malformed lines', () => {
  assert.equal(scale[0].label, 'Отлично');
  assert.deepEqual(parseGradeScale(JSON.stringify(scale)), scale);
  assert.throws(() => parseGradeScale('0–90 — A\n90–100 — B'));
  assert.throws(() => parseGradeScale('Вставьте название дисциплины'));
});

test('actual scores including zero take priority, and missing scores stay visible', () => {
  assert.deepEqual(summarizeRating([task(35, 30, 35), task(50, null, 45), task(5, 0, 5), task(10, null, null), {}], scale), {
    maximum: 100, actual: 30, projected: 75, rated: 4, included: 3, grade: 'Хорошо',
  });
  assert.equal(summarizeRating([task(100, null, null)], scale).grade, undefined);
  assert.equal(summarizeRating([task(100, null, 89.5)], scale).grade, undefined);
});
