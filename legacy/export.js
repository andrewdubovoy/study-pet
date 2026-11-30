'use strict';

const mount = document.querySelector('#root');
const main = document.createElement('main');
main.innerHTML = '<h1>Хвостики</h1><p>Новая версия запускается на <a href="http://localhost:5173/">localhost:5173</a>.</p>'
  + '<p>Здесь можно скачать данные старой версии. Затем откройте «Резервная копия» в новом трекере и импортируйте JSON.</p>'
  + '<button type="button">Скачать старые данные</button><p role="status"></p>';
mount.replaceChildren(main);
const download = main.querySelector('button');
const status = main.querySelector('[role="status"]');

download.addEventListener('click', () => {
  try {
    const saved = localStorage.getItem('hvostiki-v1');
    const subjects = saved && JSON.parse(saved)?.subjects;
    if (!Array.isArray(subjects) || subjects.length === 0) {
      status.textContent = 'В этом профиле браузера старых данных нет.';
      return;
    }
    const backup = JSON.stringify({ format: 'hvostiki', version: 1, subjects }, null, 2);
    const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
    const link = document.createElement('a');
    link.download = 'hvostiki-backup.json';
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Копия подготовлена.';
  } catch {
    status.textContent = 'Не удалось прочитать старые данные в этом браузере.';
  }
});
