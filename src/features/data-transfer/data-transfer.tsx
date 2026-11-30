import { useRef, useState, type ChangeEvent } from 'react';
import { exportBackup, readBackup, type Subject } from '@/entities/tracker';

export function DataTransfer({ subjects, onImport }: { subjects: Subject[]; onImport: (subjects: Subject[]) => boolean }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState(false);
  const [reading, setReading] = useState(false);

  function download() {
    const url = URL.createObjectURL(new Blob([exportBackup(subjects)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hvostiki-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setReading(true);
    setFeedback('');
    setError(false);
    try {
      const imported = readBackup(await file.text());
      if (!onImport(imported)) throw new Error('Браузер не смог сохранить импортированные данные.');
      setFeedback(imported.length ? 'Копия объединена с текущим списком.' : 'В копии нет предметов.');
    } catch (problem) {
      setError(true);
      setFeedback(problem instanceof Error && !(problem instanceof SyntaxError)
        ? problem.message : 'Не удалось прочитать файл JSON.');
    } finally {
      setReading(false);
    }
  }

  return <details className="backup">
    <summary><span>Резервная копия</span><span className="chevron" aria-hidden="true" /></summary>
    <div className="backup-body">
      <p>Импорт добавляет предметы и задачи из копии. Текущие записи сохраняются.</p>
      <div className="actions">
        <button type="button" onClick={download} disabled={!subjects.length}>Скачать JSON</button>
        <button type="button" onClick={() => fileInput.current?.click()} disabled={reading}>Импортировать JSON</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={upload} />
      </div>
      <p className={error ? 'form-error' : ''} role="status">{feedback}</p>
    </div>
  </details>;
}
