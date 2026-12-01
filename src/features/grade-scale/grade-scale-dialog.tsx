import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { parseGradeScale, type GradeBand } from '@/entities/tracker';

const example = '90–100 — Отлично\n75–89 — Хорошо\n60–74 — Удовлетворительно\n0–59 — Неудовлетворительно';

export function GradeScaleDialog({ subject, current, onSave, onCancel }: {
  subject: string;
  current?: GradeBand[];
  onSave: (scale?: GradeBand[]) => boolean;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => current?.map(({ min, max, label }) => `${min}–${max} — ${label}`).join('\n') ?? '');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    field.current?.focus();
    return () => { element?.close(); };
  }, []);

  function save(event: FormEvent) {
    event.preventDefault();
    try {
      if (!onSave(parseGradeScale(text))) setError('Не удалось сохранить шкалу.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось прочитать шкалу.');
    }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setReading(true);
    setError('');
    try {
      const source = await file.text();
      parseGradeScale(source);
      setText(source);
      field.current?.focus();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось прочитать файл.');
    } finally {
      setReading(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="grade-scale-title"
    onCancel={(event) => { event.preventDefault(); onCancel(); }}>
    <h2 id="grade-scale-title">Шкала оценок</h2>
    <p className="dialog-subtitle">{subject}</p>
    <form className="editor grade-scale-form" onSubmit={save}>
      <label>Диапазон и оценка на каждой строке
        <textarea ref={field} rows={5} value={text} placeholder="90–100 — Отлично"
          onChange={(event) => { setText(event.currentTarget.value); setError(''); }} />
      </label>
      <div className="grade-scale-actions">
        <button type="button" onClick={() => { setText(example); setError(''); }}>Шкала 0–100</button>
        <button type="button" disabled={reading} onClick={() => fileInput.current?.click()}>Загрузить TXT / JSON</button>
        <input ref={fileInput} hidden type="file" accept=".txt,.json,text/plain,application/json" onChange={loadFile} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="grade-scale-actions">
        <button type="submit" className="primary" disabled={reading}>Сохранить</button>
        <button type="button" onClick={onCancel}>Отмена</button>
        {current && <button type="button" className="delete-task"
          onClick={() => { if (!onSave()) setError('Не удалось удалить шкалу.'); }}>Удалить шкалу</button>}
      </div>
    </form>
  </dialog>;
}
