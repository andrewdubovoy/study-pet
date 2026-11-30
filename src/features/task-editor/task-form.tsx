import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TaskFields } from '@/entities/tracker';
import { localDateTime } from '@/shared/lib/dates';

type Props = {
  initial?: TaskFields;
  onSave: (fields: TaskFields) => boolean;
  onCancel: () => void;
};

export function TaskForm({ initial, onSave, onCancel }: Props) {
  const [saveError, setSaveError] = useState(false);
  const dueValue = initial?.due != null ? localDateTime(initial.due) : '';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const nameInput = form.elements.namedItem('name') as HTMLInputElement;
    const dueInput = form.elements.namedItem('due') as HTMLInputElement;
    const minutes = (form.elements.namedItem('minutes') as HTMLInputElement).valueAsNumber;
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.setCustomValidity('Введите название.');
      nameInput.reportValidity();
      return;
    }
    const due = initial && dueInput.value === dueValue ? initial.due
      : dueInput.value ? new Date(dueInput.value).getTime() : null;
    if (due !== null && !Number.isFinite(due)) return;
    if (!Number.isSafeInteger(minutes) || minutes < 1) return;
    setSaveError(!onSave({ name, due, minutes }));
  }

  return (
    <form className="editor task-form" onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !initial) onCancel();
      }}>
      <label className="task-name-field">Название задачи
        <input name="name" required maxLength={160} autoFocus defaultValue={initial?.name}
          placeholder="Что нужно сделать?" onInput={(event) => event.currentTarget.setCustomValidity('')} />
      </label>
      <label>Дата и время сдачи (необязательно)
        <input name="due" type="datetime-local" defaultValue={dueValue} />
      </label>
      <label>Оценка, мин
        <input name="minutes" type="number" inputMode="numeric" min={1} max={Number.MAX_SAFE_INTEGER}
          step={1} required defaultValue={initial?.minutes ?? 60} />
      </label>
      <button className="primary" type="submit">{initial ? 'Сохранить' : 'Добавить задачу'}</button>
      {initial && <button type="button" onClick={onCancel}>Отмена</button>}
      {saveError && <p className="form-error" role="alert">Не удалось сохранить задачу.</p>}
    </form>
  );
}

export function EditTaskDialog(props: Props & { initial: TaskFields }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    if (element) (element.querySelector('input') as HTMLInputElement).focus();
    return () => { element?.close(); };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="edit-task-title"
      onCancel={(event) => { event.preventDefault(); props.onCancel(); }}>
      <h2 id="edit-task-title">Изменить задачу</h2>
      <TaskForm {...props} />
    </dialog>
  );
}
