'use strict';
const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const sound = $('.sound');
const period = $('.period');
let audio;
let audible = false;

function tune(notes) {
  if (!audible || !audio) return;
  const base = audio.currentTime;
  notes.forEach((hz, i) => {
    const t = base + .082 * i;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(hz,t);
    volume.gain.setValueAtTime(.0001,t);
    volume.gain.exponentialRampToValueAtTime(.078,t + .014);
    volume.gain.exponentialRampToValueAtTime(.0001,t + .24);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(t);
    oscillator.stop(t + .26);
  });
}
if (!window.AudioContext && !window.webkitAudioContext) sound.hidden = true;
sound.addEventListener('click', async () => {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audible) { await audio.suspend(); } else { await audio.resume(); }
    audible = audio.state === 'running';
    sound.setAttribute('aria-pressed', String(audible));
    sound.title = audible ? 'Silenciar' : 'Activar sonido';
    tune([523,659,784]);
  } catch { sound.hidden = true; }
});
period.addEventListener('click', () => {
  const night = root.classList.toggle('night');
  period.setAttribute('aria-pressed', String(night));
  period.title = night ? 'Ver de día' : 'Ver de noche';
  $('meta[name=theme-color]').content = night ? '#020f52' : '#0879de';
  tune(night ? [740,554,370] : [370,554,740]);
});
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', () => tune([494,659])));

const levels = [
 ['.*_.*','S.*.F','_..._'],
 ['*.._F','._.*.','S.._*'],
 ['..*_F','*_._.','*.S..']
];
const offsets = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-5,ArrowDown:5};
const direction = {ArrowLeft:'izquierda',ArrowRight:'derecha',ArrowUp:'arriba',ArrowDown:'abajo'};
const row = n => Math.floor(n / 5);
const near = (a,b) => Math.abs(row(a)-row(b)) + Math.abs(a%5-b%5) === 1;
const board = $('#board');
const result = $('.result');
const statusLine = $('#status');
let level = 0, pos, moves, finish, goal, tiles, stars, solved;
const starSVG = '<svg aria-hidden="true" viewBox="0 0 60 62"><path d="M25 5Q30 -2 35 5L42 19L57 26Q63 31 56 36L42 44L35 58Q30 65 25 58L17 44L4 36Q-3 31 4 26L17 19Z" fill="#ffae00" stroke="#fff7ba" stroke-width="3"/><path fill="#ffdd2c" d="M30 4L30 31L4 31L18 20ZM30 31H56L41 42L30 59Z"/><path d="M18 20L30 4L30 31L4 31Z" fill="#fff281"/><path fill="#ffcf24" d="M30 4L41 20L30 31L18 42L30 59Z"/></svg>';
const lighthouse = lit => '<svg class="beacon '+ (lit?'lit':'') +'" viewBox="0 0 100 106" aria-hidden="true"><ellipse cx="50" cy="97" rx="32" ry="7" fill="#104c5e55"/><path fill="#fff9e8" stroke="#202d60" stroke-width="2" d="M35 37H65L75 96Q50 104 25 96Z"/><path fill="#f54736" d="M34 48Q50 52 66 48L69 64Q50 68 31 64ZM28 80Q50 85 72 80L74 96Q50 102 26 96Z"/><path fill="#20284e" d="M44 98V89a6 6 0 1 1 12 0v9Z"/><path stroke="#2b4162" stroke-width="4" fill="'+(lit?'#ffec64':'#7799b4')+'" d="M34 16H66V39H34Z"/><path fill="#fd5940" d="M25 20L50 2L75 20ZM26 36H74V43H26Z"/><rect fill="#effbff" x="40" y="23" width="4" height="9" rx="2"/></svg>';

function bestPath(map) {
  const queue = [[map.indexOf('S'),0,0]], seen = new Set();
  const goalBits = [...map].reduce((m,c,i) => c === '*' ? m | (1<<i) : m,0);
  for (const [here,mask,steps] of queue) {
    const key = mask * 16 + here;
    if (seen.has(key)) continue;
    seen.add(key);
    if (map[here] === 'F' && mask === goalBits) return steps;
    for (const d of Object.values(offsets)) {
      const there = here + d;
      if (!near(here,there) || !map[there] || map[there] === '_') continue;
      if (map[there] === 'F' && mask !== goalBits) continue;
      queue.push([there, mask | (map[there] === '*' ? 1<<there : 0), steps+1]);
    }
  }
}
const place = i => 'Fila ' + (row(i)+1) + ', columna ' + (i%5+1);
function draw(previous) {
  $('#level').textContent = 'Nivel ' + (level+1) + ' de ' + levels.length;
  $('#stars').textContent = (3-stars.size) + ' / 3';
  $('#moves').textContent = moves + (moves === 1 ? ' salto' : ' saltos');
  tiles.forEach((tile,i) => {
    if (!tile) return;
    const current = pos === i;
    const close = near(pos,i);
    const locked = i === finish && stars.size > 0;
    tile.tabIndex = current ? 0 : -1;
    tile.dataset.close = String(close && !locked);
    tile.style.zIndex = current ? '3' : '';
    const label = current ? 'Tu posición' : i === finish ? locked ? 'Faro sin luz' : 'Faro encendido' : stars.has(i) ? 'Estrella' : 'Isla';
    tile.setAttribute('aria-label',label+'. '+place(i));
    tile.innerHTML = current ? '<img alt="" src="brote.svg">' : i === finish ? lighthouse(!locked) : stars.has(i) ? starSVG : '';
    tile.style.setProperty('--fromX', (previous%5-pos%5)*150+'%');
    tile.style.setProperty('--fromY', (row(previous)-row(pos))*144+'%');
  });
}
function instructions(message='') {
  const choices = Object.entries(offsets).filter(([,d]) => near(pos,pos+d) && tiles[pos+d] && (pos+d !== finish || !stars.size));
  const hints = choices.map(([key,d]) => direction[key]+(stars.has(pos+d)?' con estrella':pos+d===finish?' al faro':''));
  statusLine.textContent = message || 'Ruta más corta en ' + goal + ' saltos';
  const hint = document.createElement('span');
  hint.className = 'sr';
  hint.textContent = (message ? ' ' : '. ') + place(pos) + '. Opciones de salto, ' + hints.join(', ') + '.';
  statusLine.append(hint);
}
function begin(n,focus=true) {
  level = n;
  const map = levels[level].join('');
  pos = map.indexOf('S');
  finish = map.indexOf('F');
  goal = bestPath(map);
  moves = 0;
  solved = false;
  stars = new Set();
  board.replaceChildren();
  board.inert = false;
  result.hidden = true;
  tiles = [...map].map((cell,i) => {
    if (cell === '_') return null;
    if (cell === '*') stars.add(i);
    const tile = document.createElement('button');
    tile.type='button';
    tile.className='tile';
    tile.style.gridArea = (row(i)+1) + ' / ' + (i%5+1);
    tile.addEventListener('click',() => jump(i));
    board.append(tile);
    return tile;
  });
  draw(pos);
  instructions();
  if (focus) tiles[pos].focus({preventScroll:true});
}
function jump(i) {
  if (solved) return;
  if (!near(pos,i) || !tiles[i] || (i === finish && stars.size)) {
    const note = i === pos ? 'Elige una isla vecina.' : i === finish && stars.size ? 'Recoge las tres estrellas antes de llegar al faro.' : 'Salta a una isla contigua, sin diagonales.';
    instructions(note);
    tune([220,185]);
    tiles[pos].focus({preventScroll:true});
    return;
  }
  const old = pos;
  pos = i;
  moves++;
  const collected = stars.delete(pos);
  draw(old);
  if (pos === finish) {
    solved = true;
    const last = level === levels.length - 1;
    $('#result-title').textContent = last ? '¡Los tres faros brillan!' : '¡Faro encendido!';
    $('#summary').textContent = moves === goal ? '¡Ruta perfecta en ' + moves + ' saltos!' : moves+' saltos. La ruta más corta tiene '+goal+'.';
    $('#next').textContent = last ? 'Volver a jugar' : 'Siguiente nivel';
    result.hidden = false;
    board.inert = true;
    statusLine.textContent = $('#result-title').textContent + ' ' + $('#summary').textContent;
    statusLine.classList.add('silent');
    $('#next').focus({preventScroll:true});
    tune([523,659,784,1047]);
  } else {
    tiles[pos].focus({preventScroll:true});
    instructions(!stars.size ? '¡Ya tienes las tres! Ve al faro.' : collected ? '¡Estrella! Llevas ' + (3-stars.size) + ' de 3.' : '');
    tune(collected ? [784,988,1175] : [349,440]);
  }
}
board.addEventListener('keydown',e => {
  if (!(e.key in offsets) || e.ctrlKey || e.altKey || e.metaKey || solved) return;
  e.preventDefault();
  if (!e.repeat) jump(pos+offsets[e.key]);
});
function restart(n) {
  statusLine.classList.remove('silent');
  begin(n);
  tune([440,523]);
}
$('.reset').addEventListener('click', () => restart(level));
$('#retry').addEventListener('click', () => restart(level));
$('#next').addEventListener('click', () => restart((level+1)%levels.length));
begin(0,false);
root.classList.add('js');
