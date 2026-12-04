import { useEffect, useRef, useState } from 'react';
import { drawPet, screenHeight, screenWidth, type PetMood } from './pet-scene';

type Interaction = { mood: 'pet' | 'play' };

const status: Record<PetMood, string> = {
  awake: 'Котик рядом',
  nap: 'Котик дремлет',
  pet: 'Котик мурчит',
  play: 'Котик гоняет клубок',
  task: 'Котик радуется!',
  all: 'Все задачи закрыты!',
};

export function Pet({ date, pending, completed, celebration, cycle }: {
  date: string;
  pending: boolean;
  completed: number;
  celebration?: 'task' | 'all';
  cycle?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [restOverride, setRestOverride] = useState<boolean>();
  const [interaction, setInteraction] = useState<Interaction>();
  const resting = restOverride ?? !pending;
  const mood = celebration ?? interaction?.mood ?? (resting ? 'nap' : 'awake');
  const reward = completed < 1 ? 'Клубок за первую закрытую задачу' : completed < 3
    ? 'Растение за 3 закрытые задачи' : completed < 7 ? 'Картина за 7 закрытых задач' : 'Комната обустроена';

  useEffect(() => {
    if (!interaction) return;
    const timer = setTimeout(() => setInteraction(undefined), interaction.mood === 'play' ? 2200 : 1600);
    return () => clearTimeout(timer);
  }, [interaction]);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const started = performance.now();
    let timer: ReturnType<typeof setTimeout>;

    function update() {
      clearTimeout(timer);
      if (!context || document.hidden) return;
      drawPet(context, mood, completed, performance.now() - started, motion.matches);
      if (!motion.matches) timer = setTimeout(update, 120);
    }

    update();
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [mood, completed, cycle, interaction]);

  function interact(next: Interaction['mood']) {
    setRestOverride(false);
    setInteraction({ mood: next });
  }

  return <header className="hero">
    <div>
      <p className="day-stamp">{date}</p>
      <h1>Хвостики</h1>
      <p className="intro">Сроки, лабораторные и защиты в одном месте.</p>
      <p className="pet-status" role="status">{status[mood]}</p>
      <p className="pet-reward">{reward}</p>
    </div>
    <div className="pet" data-mood={mood}>
      <div className="pet-screen" aria-hidden="true"><canvas ref={canvas} width={screenWidth} height={screenHeight} /></div>
      <div className="pet-buttons" role="group" aria-label="Управление котиком">
        <button type="button" aria-label="Погладить котика" title="Погладить котика" onClick={() => interact('pet')}>♥</button>
        <button type="button" aria-label="Поиграть с котиком" title="Поиграть с котиком" onClick={() => interact('play')}>✦</button>
        <button type="button" aria-label={resting ? 'Разбудить котика' : 'Уложить котика спать'}
          title={resting ? 'Разбудить котика' : 'Уложить котика спать'} onClick={() => {
            setInteraction(undefined);
            setRestOverride(!resting);
          }}>{resting ? '☀' : '☾'}</button>
      </div>
      {celebration && <div className="pet-sparks" key={cycle} data-celebration={celebration} aria-hidden="true">
        <span className="spark spark-top">✦</span>
        <span className="spark spark-left">✧</span>
        <span className="spark spark-right">✦</span>
      </div>}
    </div>
  </header>;
}
