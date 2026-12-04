import { useLayoutEffect, useRef } from 'react';
import type { Subject, Task } from '@/entities/tracker';
import { formatAgendaDeadline } from '@/shared/lib/dates';
import { deadlineGroups, type AgendaFilter, type Plan } from './plan';
import { PastDefenses } from './past-defenses';

const filters = [
  { key: 'all', label: 'Все' },
  { key: 'today', label: 'Сегодня' },
  { key: 'ready', label: 'Ждут защиты' },
  { key: 'late', label: 'Просрочено' },
  { key: 'unscheduled', label: 'Без срока' },
  { key: 'defended', label: 'Защищено' },
] as const;
function normalize(value: string) {
  return value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

export function Agenda({ hasSubjects, plan, filter, onFilter, query, onSearch, now, onReveal, onComplete, onAddTask, addedTask, onRecordPastDefenses }: {
  hasSubjects: boolean;
  plan: Plan;
  filter: AgendaFilter;
  onFilter: (filter: AgendaFilter) => void;
  query: string;
  onSearch: (query: string) => void;
  now: number;
  onReveal: (subjectId: string, taskId: string) => void;
  onComplete: (subject: Subject, task: Task) => boolean;
  onAddTask: () => void;
  addedTask?: string;
  onRecordPastDefenses: (selected: { subjectId: string; taskId: string }[]) => boolean;
}) {
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<number | null>(null);
  const needle = normalize(query);
  const isHistory = filter === 'defended';
  const matches = ({ subject, task }: { subject: Subject; task: Task }) =>
    !needle || normalize(`${task.name} ${subject.name}`).includes(needle);
  const history = isHistory ? plan.defended.filter(matches) : [];
  const results = plan.tasks.filter(({ subject, task, bucket }) =>
    (filter === 'all' || filter === bucket || (filter === 'ready' && task.ready))
    && matches({ subject, task }),
  ).map((entry, index) => ({ ...entry, index }));

  useLayoutEffect(() => {
    const index = nextFocus.current;
    if (index === null) return;
    nextFocus.current = null;
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>('.agenda-complete');
    const next = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : search.current;
    next?.focus();
  });

  let emptyMessage = 'Открытых задач нет.';
  if (!hasSubjects) emptyMessage = 'Добавь предмет, чтобы собрать здесь задачи по всем курсам.';
  else if (needle) emptyMessage = 'По этому запросу задач нет.';
  else if (isHistory) emptyMessage = 'Как только защитишь первую работу, она появится здесь.';
  else if (plan.counts.all) emptyMessage = 'В этом списке пока пусто.';

  return <section id="agenda" className="agenda" aria-labelledby="agenda-title">
    <header className="agenda-heading">
      <h2 id="agenda-title" tabIndex={-1}>{isHistory ? 'Защищённые работы' : 'План задач'}</h2>
      {hasSubjects && <button id="quick-add-task" type="button" className="primary" onClick={onAddTask}>+ Задача</button>}
    </header>
    {hasSubjects && <>
      <label className="agenda-search">
        <span className="search-icon" aria-hidden="true" />
        <input ref={search} type="search" aria-label="Поиск по задачам и предметам"
          placeholder="Найти задачу или предмет" value={query} onChange={(event) => onSearch(event.currentTarget.value)} />
      </label>
      <p className="agenda-feedback" role="status">{addedTask && `Добавлена задача «${addedTask}»`}</p>
      <label className="agenda-filter-picker">Показать
        <select value={filter} onChange={(event) => {
          const option = filters.find(({ key }) => key === event.currentTarget.value);
          if (option) onFilter(option.key);
        }}>
          {filters.map(({ key, label }) => <option key={key} value={key}>{label} ({plan.counts[key]})</option>)}
        </select>
      </label>
      <div className="agenda-filters" role="group" aria-label="Фильтры задач">
        {filters.map(({ key, label }) => <button key={key} type="button" className={`agenda-chip chip-${key}`}
          aria-pressed={filter === key} onClick={() => onFilter(key)}>{label} <span>{plan.counts[key]}</span></button>)}
      </div>
    </>}
    {isHistory && <PastDefenses entries={plan.unclassified.filter(matches)} onSave={onRecordPastDefenses} />}
    {history.length ? <div className="agenda-results">
      <ul className="agenda-list">{history.map(({ subject, task }) => (
        <li className="agenda-row is-defended" key={JSON.stringify([subject.id, task.id])}>
          <span className="defended-check" aria-hidden="true">✓</span>
          <button type="button" className="agenda-item" onClick={() => onReveal(subject.id, task.id)}>
            <strong>{task.name}</strong>
            <span className="agenda-caption">
              <span className="agenda-subject">{subject.name}</span>
              {task.defendedAt !== undefined && <time className="agenda-meta" dateTime={new Date(task.defendedAt).toISOString()}>
                {formatAgendaDeadline(task.defendedAt, now)}
              </time>}
            </span>
          </button>
        </li>
      ))}</ul>
    </div> : results.length ? <div className="agenda-results" ref={list}>{deadlineGroups.map(({ key, label }) => {
      const entries = results.filter(({ bucket }) => bucket === key);
      if (!entries.length) return null;
      return <section className={`agenda-group group-${key}`} key={key} aria-label={label}>
        <h3>{label}</h3>
        <ul className="agenda-list">{entries.map(({ subject, task, bucket, index }) => (
          <li className={`agenda-row${task.ready ? ' is-ready' : ''}`} key={JSON.stringify([subject.id, task.id])}>
            <button type="button" className="agenda-complete" aria-label={`${task.ready ? 'Отметить защиту' : 'Закрыть задачу'} «${task.name}»`}
              onClick={() => { if (onComplete(subject, task)) nextFocus.current = index; }}><span aria-hidden="true">✓</span></button>
            <button type="button" className="agenda-item" onClick={() => onReveal(subject.id, task.id)}>
              <strong>{task.name}</strong>
              <span className="agenda-caption">
                <span className="agenda-subject">{subject.name}</span>
                <span className={`agenda-meta bucket-${bucket}`}>
                  {task.due === null ? `${task.minutes} мин` : <>
                    <time dateTime={new Date(task.due).toISOString()}>{formatAgendaDeadline(task.due, now)}</time> · {task.minutes} мин
                  </>}
                </span>
                {task.ready && <span className="agenda-ready">Ждёт защиты</span>}
              </span>
            </button>
          </li>
        ))}</ul>
      </section>;
    })}</div> : <div className="agenda-empty">
      <p role="status">{emptyMessage}</p>
      {needle && <button type="button" onClick={() => { onSearch(''); search.current?.focus(); }}>Очистить поиск</button>}
      {!hasSubjects && <a href="#subjects-title">Перейти к предметам</a>}
    </div>}
  </section>;
}
