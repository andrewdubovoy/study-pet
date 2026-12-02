import { useEffect, useRef } from 'react';

const sprite = [
  '..##.......##..',
  '..#p#.....#p#..',
  '..#pp#####pp#..',
  '..#ccccccccc#..',
  '.#ccccccccccc#.',
  '.#ccccccccccc#.',
  '.#pcccccccccp#.',
  '..#ccccccccc#..',
  '...#########...',
  '...#ccccccc#..#',
  '..#ccccccccc##c',
  '..#cc#ccc#cc#c#',
  '...###########.',
];
const colors: Record<string, string> = { '#': '#6a3b56', p: '#dc8ba3', c: '#fff8e5' };

function draw(cat: CanvasRenderingContext2D, pending: boolean, celebrating: boolean) {
  cat.clearRect(0, 0, 32, 22);
  const top = celebrating ? 3 : 6;
  sprite.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    cat.fillStyle = colors[pixel];
    cat.fillRect(x + 8, y + top, 1, 1);
  }));
  cat.fillStyle = colors['#'];
  cat.fillRect(15, top + 6, 1, 1);
  for (const x of [12, 18]) {
    if (celebrating) {
      cat.fillRect(x, top + 4, 1, 1);
      cat.fillRect(x - 1, top + 5, 1, 1);
      cat.fillRect(x + 1, top + 5, 1, 1);
    } else {
      cat.fillRect(x, top + 5, pending ? 1 : 2, pending ? 2 : 1);
    }
  }
  cat.font = 'bold 7px monospace';
  if (celebrating) {
    cat.fillStyle = colors.p;
    cat.fillText('♥', 25, 7);
  } else if (!pending) {
    cat.fillText('z', 24, 8);
    cat.fillText('Z', 27, 5);
  }
}

export function Pet({ date, pending, celebration, cycle }: {
  date: string;
  pending: boolean;
  celebration?: 'task' | 'all';
  cycle?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context) draw(context, pending, Boolean(celebration));
  }, [pending, celebration, cycle]);
  const status = celebration === 'all' ? 'Все задачи закрыты!' : celebration ? 'Котик радуется!'
    : pending ? 'Котик рядом' : 'Котик дремлет';

  return <header className="hero">
    <div>
      <p className="day-stamp">{date}</p>
      <h1>Хвостики</h1>
      <p className="intro">Сроки, лабораторные и защиты в одном месте.</p>
      <p className="pet-status" role="status">{status}</p>
    </div>
    <div className="pet" key={cycle} data-celebration={celebration} aria-hidden="true">
      <div className="pet-screen"><canvas ref={canvas} width="32" height="22" /></div>
      <div className="pet-buttons"><i /><i /><i /></div>
      <span className="spark spark-top">✦</span>
      <span className="spark spark-left">✧</span>
      <span className="spark spark-right">✦</span>
    </div>
  </header>;
}
