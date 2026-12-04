import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlan } from '../src/widgets/agenda/plan.ts';
import { formatAgendaDeadline } from '../src/shared/lib/dates.ts';

test('plan groups deadlines and keeps ready tasks out of the remaining workload', () => {
  const now = new Date(2030, 3, 10, 12).getTime();
  const task = (id, due, extra = {}) => ({ id, name: id, due, minutes: 45, done: false, ...extra });
  const items = [task('tomorrow', new Date(2030, 3, 11, 0).getTime()), task('unscheduled', null),
    task('late', now, { ready: true }), task('today', now + 60_000),
    task('ready today', now + 120_000, { ready: true }), task('closed', now, { done: true })];
  const plan = buildPlan([{ id: 'course', name: 'Физика', tasks: items }], now);
  assert.deepEqual(plan.counts, { all: 5, today: 2, ready: 2, late: 1, unscheduled: 1, defended: 0 });
  assert.equal(plan.todayMinutes, 45);
  assert.deepEqual(plan.tasks.map(({ bucket }) => bucket), ['late', 'today', 'today', 'upcoming', 'unscheduled']);
  assert.match(formatAgendaDeadline(now + 60_000, now), /^Сегодня,/);
  assert.match(formatAgendaDeadline(items[0].due, now), /^Завтра,/);
});

test('only defended work appears in history, newest first, including entries without a date', () => {
  const now = new Date(2030, 3, 10, 12).getTime();
  const task = { name: 'Лабораторная', due: null, minutes: 45 };
  const plan = buildPlan([{ id: 'course', name: 'Физика', tasks: [
    { ...task, id: 'legacy', done: true, ready: true },
    { ...task, id: 'ordinary', done: true },
    { ...task, id: 'waiting', done: false, ready: true },
    { ...task, id: 'new', done: true, ready: true, defendedAt: now - 1000 },
  ] }], now);
  assert.deepEqual(plan.defended.map(({ task }) => task.id), ['new', 'legacy']);
  assert.equal(plan.counts.defended, 2);
  assert.equal(plan.defendedToday, 1);
});
