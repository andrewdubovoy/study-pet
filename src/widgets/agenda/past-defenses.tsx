import { useState } from 'react';
import type { Plan } from './plan';

type Props = {
  entries: Plan['unclassified'];
  onSave: (selected: { subjectId: string; taskId: string }[]) => boolean;
};

function entryKey(subjectId: string, taskId: string) {
  return JSON.stringify([subjectId, taskId]);
}

export function PastDefenses({ entries, onSave }: Props) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const selected = entries.filter(({ subject, task }) => picked.has(entryKey(subject.id, task.id)));
  if (!entries.length) return null;

  return <details className="past-defenses">
    <summary>
      <span>Отметить старые защиты <small>({entries.length})</small></span>
      <span className="chevron" aria-hidden="true" />
    </summary>
    <div className="past-defenses-body">
      <p>Выбери уже защищённые работы из закрытых задач.</p>
      <ul className="past-defenses-list">{entries.map(({ subject, task }) => {
        const key = entryKey(subject.id, task.id);
        return <li key={key}>
          <label>
            <input type="checkbox" checked={picked.has(key)} onChange={(event) => {
              const checked = event.currentTarget.checked;
              setPicked((previous) => {
                const next = new Set(previous);
                if (checked) next.add(key);
                else next.delete(key);
                return next;
              });
            }} />
            <span>{task.name}<small>{subject.name}</small></span>
          </label>
        </li>;
      })}</ul>
      <div className="actions">
        <button type="button" onClick={() => setPicked(selected.length === entries.length
          ? new Set() : new Set(entries.map(({ subject, task }) => entryKey(subject.id, task.id))))}>
          {selected.length === entries.length ? 'Снять выбор' : 'Выбрать все из списка'}
        </button>
        <button type="button" className="primary" disabled={!selected.length} onClick={() => {
          if (onSave(selected.map(({ subject, task }) => ({ subjectId: subject.id, taskId: task.id })))) {
            setPicked(new Set());
            document.getElementById('agenda-title')?.focus({ preventScroll: true });
          }
        }}>Засчитать защиты{selected.length > 0 && ` (${selected.length})`}</button>
      </div>
    </div>
  </details>;
}
