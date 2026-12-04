import { compareTaskOrder, type Subject } from '../../entities/tracker/model.ts';
import { endOfDay } from '../../shared/lib/dates.ts';

export const deadlineGroups = [
  { key: 'late', label: 'Просрочено' },
  { key: 'today', label: 'До конца дня' },
  { key: 'upcoming', label: 'Позже' },
  { key: 'unscheduled', label: 'Без срока' },
] as const;
export type DeadlineGroup = (typeof deadlineGroups)[number]['key'];
export type AgendaFilter = 'all' | 'today' | 'ready' | 'late' | 'unscheduled' | 'defended';

export function buildPlan(subjects: Subject[], now: number) {
  const midnight = endOfDay(now);
  const closed = subjects.flatMap((subject) => subject.tasks
    .filter(({ done }) => done).map((task) => ({ subject, task })));
  const defended = closed.filter(({ task }) => task.ready)
    .sort((a, b) => (b.task.defendedAt ?? -Infinity) - (a.task.defendedAt ?? -Infinity));
  const todayStart = new Date(now).setHours(0, 0, 0, 0);
  const defendedToday = defended.filter(({ task }) => task.defendedAt !== undefined
    && task.defendedAt >= todayStart && task.defendedAt <= now).length;
  const counts = { all: 0, today: 0, ready: 0, late: 0, unscheduled: 0, defended: defended.length };
  let todayMinutes = 0;
  const tasks = subjects.flatMap((subject) => subject.tasks.filter(({ done }) => !done).map((task) => {
    const bucket: DeadlineGroup = task.due === null ? 'unscheduled'
      : task.due <= now ? 'late' : task.due < midnight ? 'today' : 'upcoming';
    counts.all++;
    if (bucket !== 'upcoming') counts[bucket]++;
    if (task.ready) counts.ready++;
    if (bucket === 'today' && !task.ready) todayMinutes += task.minutes;
    return { subject, task, bucket };
  })).sort((a, b) => compareTaskOrder(a.task, b.task));
  return { tasks, counts, todayMinutes, defended, defendedToday, unclassified: closed.filter(({ task }) => !task.ready) };
}

export type Plan = ReturnType<typeof buildPlan>;

export function formatWorkload(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours && `${hours} ч`, remainder && `${remainder} мин`].filter(Boolean).join(' ');
}
