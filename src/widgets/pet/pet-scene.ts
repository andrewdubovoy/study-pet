export type PetMood = 'awake' | 'nap' | 'pet' | 'play' | 'task' | 'all';

export const screenWidth = 64;
export const screenHeight = 42;

const ink = '#344837';
const fur = '#eff3bd';
const shade = '#9eae71';
const moss = '#6f8c5a';
const pink = '#ad675d';

const cat = [
  '...##...........##...',
  '..#fp#.........#pf#..',
  '..#fpp#########ppf#..',
  '..#fffsssssssfffff#..',
  '.#fffffsfsfsfffffff#.',
  '.#fffffffffffffffff#.',
  '#fffffffffffffffffff#',
  '#fffffffffffffffffff#',
  '#fffffffffffffffffff#',
  '.#fffffffffffffffff#.',
  '..##fffffffffffff##..',
  '....#####fff#####....',
  '.....#fffffffff#.....',
  '....#fffffffffff#....',
  '....#sfffffffffs#....',
  '...#ssfffffffffss#...',
  '...#ssf#fffff#fss#...',
  '...###f#fffff#f###...',
  '......#########......',
];

const sleepingCat = [
  '....##........##.....',
  '...#pf#......#pf#....',
  '...#fff######fff#....',
  '..#ffffsssssfffff#...',
  '.#ffffffffffffffff###',
  '.#fffffffffffffff#ss#',
  '.#ffffffffffffff#ssf#',
  '..#ffffffffffffffff#',
  '...################..',
];

const colors: Record<string, string> = { '#': ink, f: fur, s: shade, p: pink };

function pixels(ctx: CanvasRenderingContext2D, sprite: string[], x: number, y: number) {
  for (const [dy, row] of sprite.entries()) {
    for (let dx = 0; dx < row.length; dx++) {
      const color = colors[row[dx]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
}

function box(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number) {
  box(ctx, pink, x, y, 2, 1);
  box(ctx, pink, x + 3, y, 2, 1);
  box(ctx, pink, x, y + 1, 5, 1);
  box(ctx, pink, x + 1, y + 2, 3, 1);
  box(ctx, pink, x + 2, y + 3, 1, 1);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  box(ctx, color, x + 1, y, 1, 3);
  box(ctx, color, x, y + 1, 3, 1);
}

function room(ctx: CanvasRenderingContext2D, asleep: boolean, completed: number) {
  box(ctx, asleep ? '#b7c18e' : '#dfe8af', 0, 0, screenWidth, screenHeight);
  box(ctx, '#a3b17a', 0, 33, screenWidth, 9);
  box(ctx, '#829568', 0, 32, screenWidth, 1);
  for (let x = 1; x < screenWidth; x += 8) box(ctx, '#8e9f6b', x, 38 + x % 3, 4, 1);

  box(ctx, moss, 5, 5, 15, 15);
  box(ctx, asleep ? '#72896b' : '#b4c993', 6, 6, 13, 13);
  if (asleep) {
    box(ctx, fur, 8, 8, 4, 4);
    box(ctx, '#72896b', 10, 7, 3, 3);
    box(ctx, fur, 15, 9, 1, 1);
  } else {
    box(ctx, fur, 8, 8, 4, 3);
    box(ctx, '#7f9b5b', 6, 16, 13, 3);
    box(ctx, '#7f9b5b', 14, 14, 5, 3);
  }
  box(ctx, moss, 12, 6, 1, 13);
  box(ctx, moss, 6, 12, 13, 1);

  box(ctx, shade, 20, 33, 25, 4);
  box(ctx, moss, 22, 36, 21, 1);
  if (completed >= 3) {
    box(ctx, pink, 49, 27, 8, 1);
    box(ctx, pink, 50, 28, 6, 4);
    box(ctx, moss, 52, 23, 1, 4);
    box(ctx, moss, 49, 22, 3, 2);
    box(ctx, moss, 53, 20, 4, 3);
  }
  if (completed >= 7) {
    box(ctx, moss, 43, 6, 13, 10);
    box(ctx, fur, 44, 7, 11, 8);
    heart(ctx, 47, 9);
  }
}

function yarn(ctx: CanvasRenderingContext2D, x: number, y: number) {
  box(ctx, ink, x + 1, y, 4, 1);
  box(ctx, pink, x, y + 1, 6, 4);
  box(ctx, ink, x + 1, y + 5, 4, 1);
  box(ctx, fur, x + 1, y + 1, 1, 2);
  box(ctx, fur, x + 3, y + 3, 2, 1);
  box(ctx, pink, x + 5, y + 4, 4, 1);
}

export function drawPet(ctx: CanvasRenderingContext2D, mood: PetMood, completed: number, elapsed: number, still: boolean) {
  const asleep = mood === 'nap';
  const playing = mood === 'play';
  const happy = mood === 'pet' || mood === 'task' || mood === 'all';
  const step = still ? 0 : Math.floor(elapsed / 120);
  room(ctx, asleep, completed);
  if (asleep) {
    pixels(ctx, sleepingCat, 22, 26 - (step % 16 === 7 ? 1 : 0));
    box(ctx, ink, 27, 31, 3, 1);
    box(ctx, ink, 34, 31, 3, 1);
    ctx.fillStyle = moss;
    ctx.font = 'bold 7px monospace';
    ctx.fillText('z', 40, 24 - step % 4);
    ctx.fillText('Z', 45, 18 - step % 4);
    if (completed >= 1) yarn(ctx, 47, 31);
    return;
  }

  const jump = [0, 2, 4, 3, 1, 0][step % 6];
  const x = playing ? 22 + [0, 1, 3, 5, 3, 1][step % 6] : 22;
  const y = 16 - ((playing || happy) ? jump : 0);
  const tail = still ? 0 : Math.floor(step / 2) % 3;
  box(ctx, ink, x + 16, y + 15, 6, 3);
  box(ctx, ink, x + 21, y + 10 + tail, 4, 7 - tail);
  box(ctx, shade, x + 22, y + 11 + tail, 2, 5 - tail);
  pixels(ctx, cat, x, y);
  for (const eye of [5, 14]) {
    if (happy) {
      box(ctx, ink, x + eye + 1, y + 6, 1, 1);
      box(ctx, ink, x + eye, y + 7, 1, 1);
      box(ctx, ink, x + eye + 2, y + 7, 1, 1);
    } else {
      const blink = !still && step % 31 === 22;
      box(ctx, ink, x + eye, y + (blink ? 8 : 6), 2, blink ? 1 : 3);
    }
    box(ctx, pink, x + eye - 1, y + 9, 3, 1);
  }
  box(ctx, pink, x + 10, y + 8, 1, 1);
  box(ctx, ink, x + 9, y + 9, 3, 1);
  box(ctx, fur, x + 10, y + 10, 1, 1);

  if (playing) yarn(ctx, 45 + [0, 2, 5, 7, 5, 2][step % 6], 29 - jump);
  else if (completed >= 1) yarn(ctx, 47, 31);
  if (happy) {
    heart(ctx, 41, 12 - (step % 5));
    star(ctx, 21, 13 - (step % 3), pink);
  }
  if (mood === 'all') {
    star(ctx, 31, 5 + step % 5, moss);
    star(ctx, 55, 14 + (step * 2) % 6, pink);
    star(ctx, 11, 24 + step % 6, fur);
  }
}
