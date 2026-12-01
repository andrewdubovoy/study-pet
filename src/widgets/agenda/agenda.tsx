import { useLayoutEffect, useRef, useState } from 'react';
import { compareTaskOrder, type Subject, type Task } from '@/entities/tracker';
import { endOfDay, formatDeadline } from '@/shared/lib/dates';

const filters = [
  { key: 'all', label: 'Все' },
  { key: 'today', label: 'Сегодня' },
  { key: 'late', label: 'Просрочено' },
  { key: 'unscheduled', label: 'Без срока' },
] as const;
type Filter = (typeof filters)[number]['key'];
type Bucket = Exclude<Filter, 'all'> | 'upcoming';

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

function formatWorkload(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours && `${hours} ч`, remainder && `${remainder} мин`].filter(Boolean).join(' ');
}

export function Agenda({ subjects, now, onReveal, onComplete, onAddTask, addedTask }: {
  subjects: Subject[];
  now: number;
  onReveal: (subjectId: string, taskId: string) => void;
  onComplete: (subject: Subject, task: Task) => boolean;
  onAddTask: () => void;
  addedTask?: string;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const nextFocus = useRef<number | null>(null);
  const midnight = endOfDay(now);
  const openTasks = subjects.flatMap((subject) => subject.tasks.filter(({ done }) => !done)
    .map((task) => {
      const late = task.due !== null && task.due <= now;
      const bucket: Bucket = task.due === null ? 'unscheduled' : late ? 'late' : task.due < midnight ? 'today' : 'upcoming';
      return { subject, task, bucket };
    }));
  const counts = { all: openTasks.length, today: 0, late: 0, unscheduled: 0 };
  let todayMinutes = 0;
  for (const { bucket, task } of openTasks) {
    if (bucket !== 'upcoming') counts[bucket]++;
    if (bucket === 'today') todayMinutes += task.minutes;
  }
  const needle = normalize(query);
  const results = openTasks.filter(({ subject, task, bucket }) =>
    (filter === 'all' || filter === bucket)
    && (!needle || normalize(`${task.name} ${subject.name}`).includes(needle)),
  ).sort((a, b) => compareTaskOrder(a.task, b.task));

  useLayoutEffect(() => {
    const index = nextFocus.current;
    if (index === null) return;
    nextFocus.current = null;
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>('.agenda-complete');
    const next = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : search.current;
    next?.focus();
  });

  let emptyMessage = 'Открытых задач нет.';
  if (!subjects.length) emptyMessage = 'Добавь предмет, чтобы собрать здесь задачи по всем курсам.';
  else if (needle) emptyMessage = 'По этому запросу задач нет.';
  else if (openTasks.length) emptyMessage = 'В этом списке пока пусто.';

  return <section className="agenda" aria-labelledby="agenda-title">
    <header className="agenda-heading">
      <div>
        <h2 id="agenda-title">План задач</h2>
        {todayMinutes > 0 && <p className="agenda-workload">До конца дня · {formatWorkload(todayMinutes)}</p>}
      </div>
      {subjects.length > 0 && <button id="quick-add-task" type="button" className="primary" onClick={onAddTask}>+ Задача</button>}
    </header>
    <label className="agenda-search">
      <span className="search-icon" aria-hidden="true" />
      <input ref={search} type="search" aria-label="Поиск по задачам и предметам"
        placeholder="Найти задачу" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
    </label>
    <p className="agenda-feedback" role="status">{addedTask && `Добавлена задача «${addedTask}»`}</p>
    <div className="agenda-filters" role="group" aria-label="Сроки задач">
      {filters.map(({ key, label }) => <button key={key} type="button" className={`agenda-chip chip-${key}`}
        aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <span>{counts[key]}</span></button>)}
    </div>
    {results.length ? <ul className="agenda-list" ref={list}>{results.map(({ subject, task, bucket }, index) => (
      <li className="agenda-row" key={JSON.stringify([subject.id, task.id])}>
        <button type="button" className="agenda-complete" aria-label={`Закрыть задачу «${task.name}»`}
          onClick={() => { if (onComplete(subject, task)) nextFocus.current = index; }}><span aria-hidden="true">✓</span></button>
        <button type="button" className="agenda-item" onClick={() => onReveal(subject.id, task.id)}>
          <strong>{task.name}</strong>
          <span className="agenda-subject">{subject.name}</span>
          <span className={`agenda-meta bucket-${bucket}`}>{bucket === 'late' ? 'Просрочено · ' : ''}
            {task.due === null ? 'Без дедлайна' : formatDeadline(task.due)} · {task.minutes} мин</span>
        </button>
      </li>
    ))}</ul> : <p className="agenda-empty" role="status">{emptyMessage}</p>}
  </section>;
}
