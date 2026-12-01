import { useState } from 'react';
import { compareTaskOrder, type Subject, type Task } from '@/entities/tracker';
import { endOfDay, formatDeadline } from '@/shared/lib/dates';

type Filter = 'all' | 'late' | 'today' | 'unscheduled';

export function Agenda({ subjects, now, onReveal }: {
  subjects: Subject[];
  now: number;
  onReveal: (subjectId: string, taskId: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  if (!subjects.length) return null;
  const openTasks = subjects.flatMap((subject) => subject.tasks.filter(({ done }) => !done)
    .map((task) => ({ subject, task, late: task.due !== null && task.due <= now })));
  const midnight = endOfDay(now);
  const filtered = openTasks.filter(({ task, late }) => {
    if (filter === 'late') return late;
    if (filter === 'today') return task.due !== null && !late && task.due < midnight;
    if (filter === 'unscheduled') return task.due === null;
    return true;
  }).sort((a, b) => compareTaskOrder(a.task, b.task));

  function taskMeta(task: Task, late: boolean) {
    const due = task.due === null ? 'Без дедлайна' : formatDeadline(task.due);
    return `${late ? 'Просрочено · ' : ''}${due} · ${task.minutes} мин`;
  }

  return <details className="agenda">
    <summary>
      <span className="agenda-title">Все открытые задачи</span>
      <span className="task-count">{openTasks.length}</span>
      <span className="chevron" aria-hidden="true" />
    </summary>
    <div className="agenda-body">
      <label className="agenda-filter">Срок
        <select value={filter} onChange={(event) => setFilter(event.currentTarget.value as Filter)}>
          <option value="all">Любой</option>
          <option value="late">Просрочено</option>
          <option value="today">До конца дня</option>
          <option value="unscheduled">Без дедлайна</option>
        </select>
      </label>
      {filtered.length ? <ul className="agenda-list">{filtered.map(({ subject, task, late }) => (
        <li key={JSON.stringify([subject.id, task.id])}>
          <button type="button" className="agenda-item" onClick={() => onReveal(subject.id, task.id)}>
            <strong>{task.name}</strong>
            <span className="agenda-subject">{subject.name}</span>
            <span className={`agenda-meta${late ? ' is-late' : ''}`}>{taskMeta(task, late)}</span>
          </button>
        </li>
      ))}</ul> : <p className="no-tasks" role="status">{openTasks.length ? 'По этому сроку задач нет.' : 'Открытых задач нет.'}</p>}
    </div>
  </details>;
}
