{
'use strict';
const E = window.Engine;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'ct.v1';
let onChange = () => {}; // синхронізація підміняє цю функцію, щоб знати про зміни
const INTERVALS = [0, 1, 2, 4, 8, 16, 32];
const MASTER = 4;
const NEW_PER_SESSION = 8;

const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date());
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const dayDiff = s => { const [y, m, d] = s.split('-').map(Number); const a = new Date(y, m - 1, d), t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((a - t) / 864e5); };
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
const whenText = due => { const d = dayDiff(due); return d <= 0 ? 'сьогодні' : d === 1 ? 'завтра' : `через ${d} ${plural(d, 'день', 'дні', 'днів')}`; };
const uid = () => Math.random().toString(36).slice(2, 10);
const groupOf = n => (n.includes(':') ? n.slice(0, n.indexOf(':')).trim() : n.trim());
const tailOf = n => (n.includes(':') ? n.slice(n.indexOf(':') + 1).trim() : '');

function validate(tokens) {
  let pos = E.load();
  const sans = [];
  for (const t of tokens) {
    const m = E.findSan(pos, t);
    if (!m) return { sans, error: `Хід «${t}» неможливий${sans.length ? ' після ' + fmt(sans) : ' з початкової позиції'}.` };
    sans.push(m.san); pos = E.play(pos, m);
  }
  return { sans, pos };
}
function fmt(sans, from = 0) {
  return sans.map((s, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : (i === from ? Math.ceil(i / 2) + '…' : '')) + s).join(' ');
}
function moveLabel(sans, ply) { const n = Math.floor(ply / 2) + 1; return ply % 2 === 0 ? `${n}.${sans[ply]}` : `${n}…${sans[ply]}`; }

function newLine(side, name, sans, note) { return { id: uid(), side, name, moves: sans, box: 0, due: today(), reps: 0, lapses: 0, last: null, note: note || '' }; }
function fresh() {
  return {
    v: 1, errors: {}, stats: { ok: 0, bad: 0 }, puz: {},
    lines: (window.STARTER_REPERTOIRE || []).map(s => newLine(s.side, s.name, validate(E.parseMoves(s.moves)).sans))
  };
}
let data = null;
try { data = JSON.parse(localStorage.getItem(KEY)); } catch (e) { data = null; }
if (!data || !Array.isArray(data.lines)) data = fresh();
data.errors = data.errors || {}; data.stats = data.stats || { ok: 0, bad: 0 };
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* сховище недоступне */ } onChange(); }
save();

const status = l => (l.reps === 0 ? ['new', 'нова'] : l.due <= today() ? ['due', 'до повтору'] : l.box >= MASTER ? ['done', 'вивчено'] : ['learn', 'вчу']);

/* ---------- Дошка ---------- */
function pieceHTML(p, cls) { return `<div class="${cls || 'pc'}">${window.Pieces.svg(p)}</div>`; }

function makeBoard(el, state, onMove) {
  const b = { el, state, onMove, sel: -1, drag: null, flash: null, ghost: null };
  const targets = from => E.legal(b.state().pos).filter(m => m.from === from).map(m => m.to);
  const sqAt = (x, y) => {
    const r = el.getBoundingClientRect();
    if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) return -1;
    const vf = Math.floor((x - r.left) / r.width * 8), vr = Math.floor((y - r.top) / r.height * 8);
    return b.state().orient === 'b' ? (7 - vr) * 8 + (7 - vf) : vr * 8 + vf;
  };
  el.addEventListener('pointerdown', e => {
    const s = b.state();
    if (!s.interactive || e.button > 0) return;
    const i = sqAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    if (b.sel >= 0 && b.sel !== i && targets(b.sel).includes(i)) { const f = b.sel; b.sel = -1; renderBoard(b); b.onMove(f, i); return; }
    const p = s.pos.board[i];
    if (p && E.colorOf(p) === s.pos.turn && (!s.myColor || s.myColor === s.pos.turn)) {
      b.sel = i; b.drag = { from: i, x: e.clientX, y: e.clientY, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      renderBoard(b); return;
    }
    b.sel = -1; renderBoard(b);
  });
  el.addEventListener('pointermove', e => {
    const d = b.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
      d.moved = true;
      const size = el.getBoundingClientRect().width / 8;
      const g = document.createElement('div');
      g.innerHTML = pieceHTML(b.state().pos.board[d.from], 'dragpc');
      b.ghost = g.firstChild; b.ghost.style.width = b.ghost.style.height = size + 'px';
      document.body.appendChild(b.ghost);
      const src = el.querySelector(`[data-i="${d.from}"] .pc`); if (src) src.classList.add('lift');
    }
    if (d.moved) { b.ghost.style.left = e.clientX + 'px'; b.ghost.style.top = e.clientY + 'px'; }
  });
  const end = e => {
    const d = b.drag; if (!d) return;
    b.drag = null;
    if (b.ghost) { b.ghost.remove(); b.ghost = null; }
    if (!d.moved) return;
    const to = e.type === 'pointerup' ? sqAt(e.clientX, e.clientY) : -1;
    if (to >= 0 && to !== d.from && targets(d.from).includes(to)) { b.sel = -1; renderBoard(b); b.onMove(d.from, to); }
    else renderBoard(b);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return b;
}

function renderBoard(b) {
  const s = b.state(), pos = s.pos, flip = s.orient === 'b';
  const tg = b.sel >= 0 ? E.legal(pos).filter(m => m.from === b.sel).map(m => m.to) : [];
  const chk = E.inCheck(pos) ? pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1;
  const last = s.last || [];
  let h = '';
  for (let v = 0; v < 64; v++) {
    const i = flip ? 63 - v : v, r = i >> 3, f = i & 7, vr = v >> 3, vf = v & 7;
    let c = 'sq' + ((r + f) % 2 ? ' d' : '');
    if (last.includes(i)) c += ' last';
    if (i === b.sel) c += ' sel';
    if (i === s.hintSq) c += ' hint';
    if (i === chk) c += ' chk';
    if (b.flash && b.flash.sq === i) c += ' ' + b.flash.cls;
    let inner = '';
    if (vf === 0) inner += `<span class="coord r">${8 - r}</span>`;
    if (vr === 7) inner += `<span class="coord f">${'abcdefgh'[f]}</span>`;
    if (pos.board[i]) inner += pieceHTML(pos.board[i]);
    if (tg.includes(i)) inner += pos.board[i] ? '<i class="ring"></i>' : '<i class="dot"></i>';
    h += `<div class="${c}" data-i="${i}">${inner}</div>`;
  }
  if (s.arrow) {
    const P = q => { const r = q >> 3, f = q & 7; return flip ? [7 - f + .5, 7 - r + .5] : [f + .5, r + .5]; };
    const [x1, y1] = P(s.arrow.from), [x2, y2] = P(s.arrow.to);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const hx = x2 - ux * .42, hy = y2 - uy * .42, w = .27;
    const col = s.arrow.color || 'rgb(21 120 27 / .85)';
    h += `<svg class="arrows" viewBox="0 0 8 8"><line x1="${x1}" y1="${y1}" x2="${hx}" y2="${hy}" stroke="${col}" stroke-width=".2" stroke-linecap="round"/>` +
      `<polygon points="${x2 - ux * .08},${y2 - uy * .08} ${hx - uy * w},${hy + ux * w} ${hx + uy * w},${hy - ux * w}" fill="${col}"/></svg>`;
  }
  b.el.innerHTML = h;
  b.flash = null;
}

/* ---------- Тренування ---------- */
const T = { mode: 'due', queue: [], qi: 0, done: 0, perfect: 0, line: null, sans: [], pos: E.load(), ply: 0, err: 0, wrong: 0, hint: 0, hinted: false, last: null, arrow: null, hintSq: -1, finished: false, timer: 0, errPlies: new Set(), msg: { t: '', c: '' }, started: false, empty: false };

const tb = makeBoard($('#tboard'), () => ({
  pos: T.pos, orient: T.line ? T.line.side : 'w', last: T.last, arrow: T.arrow, hintSq: T.hintSq,
  interactive: !!T.line && !T.finished && T.pos.turn === T.line.side, myColor: T.line ? T.line.side : null
}), onTrainMove);

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function lineErrors(l) { let n = 0; for (const k in data.errors) if (k.startsWith(l.id + ':')) n += data.errors[k]; return n; }

function buildQueue(mode, id) {
  const L = data.lines, t = today();
  if (mode === 'one') return L.filter(l => l.id === id);
  if (mode === 'w' || mode === 'b') return shuffle(L.filter(l => l.side === mode)).sort((a, b) => a.box - b.box);
  if (mode === 'weak') return L.map(l => [l, l.lapses * 2 + lineErrors(l)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  const rev = L.filter(l => l.reps > 0 && l.due <= t).sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);
  const nw = L.filter(l => l.reps === 0).slice(0, NEW_PER_SESSION);
  return rev.concat(nw);
}

function startSession(mode, id) {
  clearTimeout(T.timer);
  T.started = true; T.mode = mode; T.queue = buildQueue(mode, id); T.qi = 0; T.done = 0; T.perfect = 0;
  if (!T.queue.length) return showEmpty();
  T.empty = false;
  loadLine(T.queue[0]);
}

function showEmpty() {
  T.empty = true; T.line = null; T.pos = E.load(); T.last = T.arrow = null; T.hintSq = -1; T.finished = false; T.sans = [];
  const next = data.lines.filter(l => l.reps > 0).map(l => l.due).sort()[0];
  T.msg = T.mode === 'weak'
    ? { t: 'Слабких місць поки немає: помилок ще не було.', c: 'ok' }
    : { t: 'На сьогодні все повторено.' + (next ? ' Наступне повторення ' + whenText(next) + '.' : ''), c: 'ok' };
  renderTrain();
  $('#tres').innerHTML = `<div class="empty"><span class="mute">Можна потренуватися ще:</span><div class="row"><button class="btn" data-go="w">Усі лінії білими</button><button class="btn" data-go="b">Усі лінії чорними</button></div></div>`;
}

function loadLine(l) {
  clearTimeout(T.timer);
  Object.assign(T, { line: l, sans: l.moves.slice(), pos: E.load(), ply: 0, err: 0, wrong: 0, hint: 0, hinted: false, last: null, arrow: null, hintSq: -1, finished: false, errPlies: new Set() });
  T.msg = l.side === 'w' ? { t: 'Ти граєш білими. Твій хід.', c: '' } : { t: 'Ти граєш чорними. Білі ходять…', c: '' };
  tb.sel = -1; $('#tnotew').open = false;
  renderTrain();
  const br = $('#tboard').getBoundingClientRect();
  if (view === 'train' && br.top < 0) $('#tboard').scrollIntoView({ block: 'start', behavior: 'smooth' });
  stepOpp(true);
}

function stepOpp(first) {
  clearTimeout(T.timer);
  if (T.ply >= T.sans.length) return finish();
  if (T.pos.turn !== T.line.side) {
    T.timer = setTimeout(() => {
      const m = E.findSan(T.pos, T.sans[T.ply]);
      T.last = [m.from, m.to]; T.pos = E.play(T.pos, m); T.ply++;
      if (T.ply >= T.sans.length) return finish();
      if (first && T.ply === 1) T.msg = { t: 'Твій хід.', c: '' };
      renderTrain(); stepOpp();
    }, first ? 550 : 380);
  } else renderTrain();
}

function otherLine(line, prefix, san) {
  const n = prefix.length;
  return data.lines.find(o => o !== line && o.side === line.side && o.moves.length > n && E.clean(o.moves[n]) === E.clean(san) && prefix.every((s, i) => o.moves[i] === s));
}

function onTrainMove(from, to) {
  if (!T.line || T.finished || T.pos.turn !== T.line.side) return;
  const exp = T.sans[T.ply];
  const c = E.withSan(T.pos).filter(m => m.from === from && m.to === to);
  if (!c.length) return;
  const m = c.find(x => E.clean(x.san) === E.clean(exp)) || c.find(x => !x.promo || x.promo === 'q');
  if (E.clean(m.san) === E.clean(exp)) {
    data.stats.ok++;
    T.pos = E.play(T.pos, m); T.last = [from, to]; T.ply++;
    T.arrow = null; T.hintSq = -1; T.wrong = 0; T.hint = 0;
    tb.flash = { sq: to, cls: 'goodf' };
    T.msg = { t: 'Правильно: ' + m.san, c: 'ok' };
    save(); renderTrain(); stepOpp();
    return;
  }
  const alt = otherLine(T.line, T.sans.slice(0, T.ply), m.san);
  if (alt) { T.msg = { t: `${m.san} теж є у твоєму репертуарі (лінія «${alt.name}»), але тут тренуємо інше продовження.`, c: 'warn' }; renderTrain(); return; }
  data.stats.bad++; T.err++; T.wrong++; T.errPlies.add(T.ply);
  const k = T.line.id + ':' + T.ply; data.errors[k] = (data.errors[k] || 0) + 1;
  save();
  tb.flash = { sq: to, cls: 'badf' };
  if (T.wrong >= 2) { showMove(); T.msg = { t: `Не так. Правильно: ${exp}. Зіграй цей хід.`, c: 'bad' }; }
  else T.msg = { t: `${m.san} — не за репертуаром. Спробуй ще.`, c: 'bad' };
  renderTrain();
}

function showMove() {
  const mm = E.findSan(T.pos, T.sans[T.ply]);
  T.arrow = { from: mm.from, to: mm.to }; T.hintSq = -1; T.hinted = true;
}

function finish() {
  clearTimeout(T.timer);
  T.finished = true; T.arrow = null; T.hintSq = -1;
  const l = T.line, ok = T.err === 0 && !T.hinted;
  l.reps++; l.last = today();
  if (ok) { l.box = Math.min(l.box + 1, INTERVALS.length - 1); l.due = addDays(INTERVALS[l.box]); T.perfect++; }
  else {
    l.lapses++; l.box = 0; l.due = today();
    if (T.mode === 'due' && !T.queue.slice(T.qi + 1).includes(l)) T.queue.push(l);
  }
  T.done++;
  save();
  T.msg = ok ? { t: 'Лінію пройдено без помилок.', c: 'ok' } : { t: `Лінію пройдено з помилками: ${T.err}${T.hinted ? ', були підказки' : ''}.`, c: 'bad' };
  renderTrain();
  const more = T.qi + 1 < T.queue.length;
  $('#tres').innerHTML = `<div class="result${ok ? '' : ' bad'}">
    <h3>${ok ? 'Чисто' : 'Повторимо'}</h3>
    ${l.note ? `<div class="note">${esc(l.note)}</div>` : ''}
    <div class="small mute">${ok ? 'Наступне повторення цієї лінії ' + whenText(l.due) + '.' : 'Лінія повернеться ' + (T.mode === 'due' ? 'ще раз у цій сесії' : 'в розклад на сьогодні') + '.'}</div>
    ${more ? '' : `<div class="small">Сесію завершено: ${T.done} ${plural(T.done, 'лінія', 'лінії', 'ліній')}, без помилок ${T.perfect}.</div>`}
    <div class="row">${more ? '<button class="btn pri" data-act="next">Далі</button>' : '<button class="btn pri" data-act="restart">Нова сесія</button>'}<button class="btn ghost" data-act="again">Ще раз цю лінію</button><button class="btn ghost" data-act="view">Переглянути з рушієм</button></div>
  </div>`;
}

function next() {
  if (!T.finished && !T.empty) return;
  T.qi++;
  if (T.qi < T.queue.length) loadLine(T.queue[T.qi]);
  else startSession(T.mode === 'one' ? 'due' : T.mode);
}

function renderTrain() {
  $$('#tmodes .chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.mode === T.mode));
  const n = T.queue.length;
  $('#tsession').hidden = T.empty || !n;
  $('#tcount').textContent = n ? `Лінія ${Math.min(T.qi + 1, n)} з ${n}` : '';
  $('#tside').textContent = T.line ? (T.line.side === 'w' ? 'Граєш білими' : 'Граєш чорними') : '';
  $('#tprog').style.width = n ? (T.done / n * 100) + '%' : '0';
  $('#tgroup').textContent = T.line ? groupOf(T.line.name) : '';
  $('#tname').textContent = T.line ? (tailOf(T.line.name) || T.line.name) : (T.empty ? 'Усе зроблено' : '');
  const msg = $('#tmsg'); msg.textContent = T.msg.t; msg.className = 'msg' + (T.msg.c ? ' ' + T.msg.c : '');
  let mv = '';
  for (let i = 0; i < T.ply; i++) {
    if (i % 2 === 0) mv += `<span class="n">${i / 2 + 1}.</span>`;
    mv += `<span class="m${i === T.ply - 1 ? ' cur' : ''}${T.errPlies.has(i) ? ' err' : ''}">${esc(T.sans[i])}</span>`;
  }
  if (T.line && !T.finished && T.ply < T.sans.length && T.pos.turn === T.line.side) mv += (T.ply % 2 === 0 ? `<span class="n">${T.ply / 2 + 1}.</span>` : '') + '<span class="m mute">?</span>';
  $('#tmoves').innerHTML = mv;
  if (!T.finished && !T.empty) $('#tres').innerHTML = '';
  const nw = $('#tnotew'); nw.hidden = !(T.line && T.line.note) || T.finished; if (T.line) $('#tnote').textContent = T.line.note || '';
  const myTurn = !!T.line && !T.finished && T.pos.turn === T.line.side;
  $('#bhint').disabled = !myTurn; $('#bshow').disabled = !myTurn; $('#bskip').disabled = !T.line || T.finished;
  $('#tbtns').hidden = T.empty;
  renderBoard(tb);
}

$('#tmodes').addEventListener('click', e => { const c = e.target.closest('[data-mode]'); if (c) startSession(c.dataset.mode); });
$('#tres').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.go) return startSession(b.dataset.go);
  if (b.dataset.act === 'next') next();
  if (b.dataset.act === 'again') loadLine(T.line);
  if (b.dataset.act === 'view') openAnalysis(T.line.id, false);
  if (b.dataset.act === 'restart') startSession(T.mode === 'one' ? 'due' : T.mode);
});
$('#bhint').addEventListener('click', () => {
  if (!T.line || T.finished || T.pos.turn !== T.line.side) return;
  if (T.hint === 0) { T.hint = 1; T.hinted = true; T.hintSq = E.findSan(T.pos, T.sans[T.ply]).from; T.msg = { t: 'Підказка: ходить фігура з підсвіченого поля.', c: 'warn' }; }
  else { showMove(); T.msg = { t: 'Хід за репертуаром: ' + T.sans[T.ply], c: 'warn' }; }
  renderTrain();
});
$('#bshow').addEventListener('click', () => {
  if (!T.line || T.finished || T.pos.turn !== T.line.side) return;
  showMove(); T.hint = 2; T.msg = { t: 'Хід за репертуаром: ' + T.sans[T.ply], c: 'warn' }; renderTrain();
});
$('#bskip').addEventListener('click', () => { if (!T.line) return; clearTimeout(T.timer); T.finished = true; next(); });
document.addEventListener('keydown', e => {
  if (view !== 'train' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if ((e.key === 'Enter' || e.key === ' ') && (T.finished || T.empty)) { e.preventDefault(); if (T.finished) next(); }
});

/* ---------- Репертуар ---------- */
const RF = { f: 'all', q: '', armed: null };
function renderRep() {
  $$('#rfilter .chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.f === RF.f));
  const q = RF.q.trim().toLowerCase();
  const lines = data.lines.filter(l => (RF.f === 'all' || l.side === RF.f) && (!q || (l.name + ' ' + fmt(l.moves)).toLowerCase().includes(q)));
  const groups = new Map();
  for (const side of ['w', 'b']) for (const l of lines) if (l.side === side) {
    const g = side + '|' + groupOf(l.name);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(l);
  }
  if (!groups.size) { $('#rlist').innerHTML = `<p class="mute">${data.lines.length ? 'Нічого не знайдено.' : 'Репертуар порожній. Додай першу лінію.'}</p>`; return; }
  let h = '';
  for (const [k, ls] of groups) {
    const side = k[0], name = k.slice(2);
    const mast = ls.reduce((a, l) => a + Math.min(l.box, MASTER) / MASTER, 0) / ls.length;
    h += `<div class="grp"><div class="grph"><h2>${esc(name)}</h2><span class="side-tag">${side === 'w' ? 'білими' : 'чорними'} · ${ls.length}</span><div class="mbar" title="Засвоєння ${Math.round(mast * 100)}%"><i style="width:${mast * 100}%"></i></div></div><div class="lines">`;
    for (const l of ls) {
      const [sc, st] = status(l);
      h += `<div class="line"><div class="t">${esc(tailOf(l.name) || l.name)}<span class="pill ${sc}">${st}</span></div>
        <div class="mv" title="${esc(fmt(l.moves))}">${esc(fmt(l.moves))}</div>${l.note ? `<div class="small" style="grid-column:1;color:var(--ok);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Нотатка: ${esc(l.note)}</div>` : ''}
        <div class="act"><button class="btn" data-act="train" data-id="${esc(l.id)}">Тренувати</button><button class="btn ghost" data-act="view" data-id="${esc(l.id)}">Переглянути</button><button class="btn ghost" data-act="edit" data-id="${esc(l.id)}">Змінити</button><button class="btn ghost danger" data-act="del" data-id="${esc(l.id)}">${RF.armed === l.id ? 'Точно видалити?' : 'Видалити'}</button></div></div>`;
    }
    h += '</div></div>';
  }
  $('#rlist').innerHTML = h;
}
$('#rfilter').addEventListener('click', e => { const c = e.target.closest('[data-f]'); if (c) { RF.f = c.dataset.f; renderRep(); } });
$('#rsearch').addEventListener('input', e => { RF.q = e.target.value; renderRep(); });
let armTimer = 0;
$('#rlist').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, l = data.lines.find(x => x.id === id); if (!l) return;
  if (b.dataset.act === 'train') { location.hash = '#train'; startSession('one', id); }
  if (b.dataset.act === 'edit') startEdit(l);
  if (b.dataset.act === 'view') openAnalysis(id, false);
  if (b.dataset.act === 'del') {
    if (RF.armed === id) {
      data.lines = data.lines.filter(x => x !== l);
      for (const k in data.errors) if (k.startsWith(id + ':')) delete data.errors[k];
      RF.armed = null; save(); renderRep();
    } else { RF.armed = id; renderRep(); clearTimeout(armTimer); armTimer = setTimeout(() => { RF.armed = null; renderRep(); }, 3500); }
  }
});

/* ---------- Додати / редагувати ---------- */
const ED = { side: 'w', flip: false, moves: [], editingId: null };
const edPos = () => validate(ED.moves).pos;
const eb = makeBoard($('#eboard'), () => {
  const pos = edPos();
  let last = null;
  if (ED.moves.length) { const prev = validate(ED.moves.slice(0, -1)).pos; const m = E.findSan(prev, ED.moves[ED.moves.length - 1]); last = [m.from, m.to]; }
  return { pos, orient: (ED.side === 'w') !== ED.flip ? 'w' : 'b', last, interactive: true, myColor: null };
}, (from, to) => {
  const c = E.withSan(edPos()).filter(m => m.from === from && m.to === to);
  const m = c.find(x => !x.promo || x.promo === 'q');
  if (!m) return;
  ED.moves.push(m.san); emsg('');
  renderEdit();
});

function conflicts() {
  const out = [];
  for (let i = 0; i < ED.moves.length; i++) {
    if ((i % 2 === 0) !== (ED.side === 'w')) continue;
    const pre = ED.moves.slice(0, i);
    const o = data.lines.find(l => l.id !== ED.editingId && l.side === ED.side && l.moves.length > i && l.moves[i] !== ED.moves[i] && pre.every((s, j) => l.moves[j] === s));
    if (o) out.push(`Після ${i ? fmt(pre) : 'початку'} у тебе вже є хід ${moveLabel(o.moves, i)} (лінія «${o.name}»), а тут ${moveLabel(ED.moves, i)}.`);
  }
  return out;
}
function emsg(t, c) { const m = $('#emsg'); m.hidden = !t; m.textContent = t || ''; m.className = 'msg' + (c ? ' ' + c : ''); }
function renderEdit() {
  $$('.seg [data-side]').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === ED.side));
  $('#etitle').textContent = ED.editingId ? 'Редагування лінії' : 'Нова лінія';
  $('#ecancel').hidden = !ED.editingId;
  $('#emoves').innerHTML = ED.moves.length
    ? ED.moves.map((s, i) => (i % 2 === 0 ? `<span class="n">${i / 2 + 1}.</span>` : '') + `<span class="m${i === ED.moves.length - 1 ? ' cur' : ''}">${esc(s)}</span>`).join('')
    : '<span class="mute small">Поки порожньо: зроби перший хід на дошці.</span>';
  const w = conflicts();
  $('#ewarn').innerHTML = w.length ? `<div class="warnbox">${w.map(esc).join('<br>')}</div>` : '';
  $('#egroups').innerHTML = [...new Set(data.lines.map(l => groupOf(l.name) + ': '))].map(g => `<option value="${esc(g)}">`).join('');
  renderBoard(eb);
}
function resetEdit() { Object.assign(ED, { moves: [], editingId: null, flip: false }); $('#ename').value = ''; $('#enote').value = ''; renderEdit(); }
function startEdit(l) {
  Object.assign(ED, { side: l.side, flip: false, moves: l.moves.slice(), editingId: l.id });
  $('#ename').value = l.name; $('#enote').value = l.note || ''; emsg('');
  location.hash = '#add';
  renderEdit();
}
$$('.seg [data-side]').forEach(b => b.addEventListener('click', () => { ED.side = b.dataset.side; ED.flip = false; renderEdit(); }));
$('#eflip').addEventListener('click', () => { ED.flip = !ED.flip; renderEdit(); });
$('#eundo').addEventListener('click', () => { ED.moves.pop(); eb.sel = -1; renderEdit(); });
$('#eclear').addEventListener('click', () => { ED.moves = []; eb.sel = -1; renderEdit(); });
$('#ecancel').addEventListener('click', () => { resetEdit(); emsg(''); location.hash = '#rep'; });
$('#eload').addEventListener('click', () => {
  const r = validate(E.parseMoves($('#epgn').value));
  if (r.error) return emsg(r.error, 'bad');
  if (!r.sans.length) return emsg('Не знайшов жодного ходу в тексті.', 'bad');
  ED.moves = r.sans; emsg(`Завантажено ходів: ${r.sans.length}.`, 'ok'); renderEdit();
});
$('#esave').addEventListener('click', () => {
  const name = $('#ename').value.trim();
  let mv = ED.moves.slice();
  while (mv.length && ((mv.length - 1) % 2 === 0) !== (ED.side === 'w')) mv.pop();
  if (!mv.length) return emsg(ED.side === 'w' ? 'Зроби хоча б один хід білими.' : 'Додай хоча б один хід чорних.', 'bad');
  if (!name) return emsg('Дай лінії назву.', 'bad');
  const dup = data.lines.find(l => l.id !== ED.editingId && l.side === ED.side && l.moves.join(' ') === mv.join(' '));
  if (dup) return emsg(`Така лінія вже є: «${dup.name}».`, 'bad');
  const trimmed = mv.length < ED.moves.length;
  if (ED.editingId) {
    const l = data.lines.find(x => x.id === ED.editingId);
    if (l) {
      const changed = l.moves.join(' ') !== mv.join(' ') || l.side !== ED.side;
      Object.assign(l, { name, side: ED.side, moves: mv, note: $('#enote').value.trim() });
      if (changed) { l.box = 0; l.due = today(); for (const k in data.errors) if (k.startsWith(l.id + ':')) delete data.errors[k]; }
    }
  } else data.lines.push(newLine(ED.side, name, mv, $('#enote').value.trim()));
  save();
  const was = !!ED.editingId;
  resetEdit();
  emsg((was ? 'Зміни збережено.' : 'Лінію додано, вона з\'явиться в найближчому тренуванні.') + (trimmed ? ' Останній хід суперника прибрано: лінія має закінчуватися твоїм ходом.' : ''), 'ok');
});

/* ---------- Аналіз ---------- */
const A = { lineId: '', base: [], cur: [], idx: 0, flip: false, side: null, game: null, posList: [E.load()], lastList: [null] };
const aSide = () => { const l = aLine(); return l ? l.side : (A.side || 'w'); };
function aRebuild() {
  let pos = E.load(); const P = [pos], L = [null];
  for (const s of A.cur) { const m = E.findSan(pos, s); if (!m) break; pos = E.play(pos, m); P.push(pos); L.push([m.from, m.to]); }
  A.cur = A.cur.slice(0, P.length - 1); A.posList = P; A.lastList = L;
  A.idx = Math.max(0, Math.min(A.idx, A.cur.length));
}
const aPos = () => A.posList[A.idx];
const aLine = () => data.lines.find(l => l.id === A.lineId);
const ab = makeBoard($('#aboard'), () => {
  const side = aSide();
  const best = SF.on && SF.lines[0] && SF.lines[0].pv[0];
  let arrow = null;
  if (best) { const f = E.sqIdx(best.slice(0, 2)), t = E.sqIdx(best.slice(2, 4)); arrow = { from: f, to: t, color: 'rgb(40 110 210 / .8)' }; }
  return { pos: aPos(), orient: (side === 'w') !== A.flip ? 'w' : 'b', last: A.lastList[A.idx], arrow, interactive: true, myColor: null };
}, (from, to) => {
  const c = E.withSan(aPos()).filter(m => m.from === from && m.to === to);
  const m = c.find(x => !x.promo || x.promo === 'q'); if (m) aPlay(m.san);
});
function aPlay(san) {
  if (A.cur[A.idx] === san) A.idx++;
  else { A.cur = A.cur.slice(0, A.idx).concat(san); aRebuild(); A.idx = A.cur.length; }
  renderAn();
}
function openAnalysis(id, atStart) {
  const l = data.lines.find(x => x.id === id);
  A.lineId = l ? l.id : ''; A.base = l ? l.moves.slice() : []; A.cur = A.base.slice(); A.flip = false; A.side = null; A.game = null;
  aRebuild(); A.idx = atStart ? 0 : A.cur.length;
  if (location.hash !== '#an') location.hash = '#an'; else renderAn();
}
function renderAn() {
  const sel = $('#aline');
  const groups = new Map();
  for (const l of data.lines) { const g = (l.side === 'w' ? 'Білими · ' : 'Чорними · ') + groupOf(l.name); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(l); }
  sel.innerHTML = '<option value="">Вільний аналіз (з початкової позиції)</option>' + [...groups].map(([g, ls]) => `<optgroup label="${esc(g)}">${ls.map(l => `<option value="${esc(l.id)}"${l.id === A.lineId ? ' selected' : ''}>${esc(tailOf(l.name) || l.name)}</option>`).join('')}</optgroup>`).join('');
  let dev = -1;
  for (let i = 0; i < A.cur.length; i++) if (A.cur[i] !== A.base[i]) { dev = i; break; }
  let mv = '';
  const gst = A.game && A.game.id && AN[A.game.id] ? gstats(A.game) : null, SYM = ['', '?!', '?', '??'];
  for (let i = 0; i < A.cur.length; i++) {
    if (i % 2 === 0) mv += `<span class="n">${i / 2 + 1}.</span>`;
    const q = gst && (dev < 0 || i < dev) ? gst.moves[i] || 0 : 0;
    mv += `<span class="m${i === A.idx - 1 ? ' cur' : ''}${dev >= 0 && i >= dev ? ' dev' : ''}${q ? ' q' + q : ''}" data-i="${i + 1}">${esc(A.cur[i])}${SYM[q]}</span>`;
  }
  $('#amoves').innerHTML = mv || '<span class="mute small">Початкова позиція. Зроби хід на дошці або обери лінію.</span>';
  $('#adev').hidden = !(dev >= 0 && A.base.length);
  $('#alinewrap').hidden = !!A.game;
  const ln = aLine(), an = $('#anote'); an.hidden = !(ln && ln.note && !A.game); an.textContent = ln && ln.note ? 'Нотатка: ' + ln.note : '';
  const gb = $('#agame');
  gb.hidden = !A.game;
  if (A.game) {
    const g = A.game, dv = repDeviation(g.mv, A.side);
    gb.innerHTML = `<div class="sub">${A.game.title ? esc(A.game.title) : 'Твоя партія'}</div>` +
      (g.id ? `<div style="font-weight:700;font-size:18px">${g.side === 'w' ? 'Ти' : esc(g.w)} — ${g.side === 'b' ? 'ти' : esc(g.b)} <span class="${resCls(g)}">${esc(resTxt(g))}</span></div><div class="small mute">${esc(g.ev || '')}${g.d ? ' · ' + esc(fmtDate(g.d)) : ''}</div>` : '') +
      (gst ? `<div class="small" style="margin-top:6px">Точність ${Math.round(gst.acc)}% · грубих помилок (??): ${gst.q[2]} · помилок (?): ${gst.q[1]} · неточностей (?!): ${gst.q[0]}</div>${evalGraph(g)}` : (g.id ? `<div class="small mute" style="margin-top:6px">Аналізу рушієм для цієї партії ще немає (Партії → Аналіз рушієм).</div>` : '')) +
      (dv ? `<div class="warnbox" style="margin-top:10px">${dv.html}</div>` : '') +
      `<div class="row" style="margin-top:10px">${dv && dv.ply !== undefined ? `<button class="btn" data-goply="${dv.ply}" style="min-height:38px">До цього ходу</button>` : ''}<a class="btn ghost" href="#games" style="display:inline-flex;align-items:center;text-decoration:none;min-height:38px">До партій</a></div>`;
  }
  // що є в репертуарі далі з цієї позиції
  const pre = A.cur.slice(0, A.idx), cnt = new Map();
  for (const l of data.lines) if (l.moves.length > pre.length && pre.every((s, i) => l.moves[i] === s)) {
    const s = l.moves[pre.length], k = s + '|' + l.side;
    cnt.set(k, (cnt.get(k) || 0) + 1);
  }
  const turn = aPos().turn;
  $('#anexts').innerHTML = cnt.size
    ? `<div class="sub">У репертуарі далі</div><div class="nexts">${[...cnt].map(([k, n]) => { const [s, side] = k.split('|'); return `<button data-san="${esc(s)}">${esc(s)}<small>${side === turn ? 'твій хід' : 'суперник'} · ${n} ${plural(n, 'лінія', 'лінії', 'ліній')}</small></button>`; }).join('')}</div>`
    : `<div class="small mute">${pre.length ? 'Далі в репертуарі ходів немає: лінія тут закінчується або ти вийшов за її межі.' : ''}</div>`;
  $('#afirst').disabled = $('#aprev').disabled = A.idx === 0;
  $('#anext').disabled = $('#alast').disabled = A.idx >= A.cur.length;
  renderBoard(ab);
  sfPosition();
  renderEng();
}
$('#aline').addEventListener('change', e => openAnalysis(e.target.value, false));
$('#amoves').addEventListener('click', e => { const m = e.target.closest('[data-i]'); if (m) { A.idx = +m.dataset.i; renderAn(); } });
$('#anexts').addEventListener('click', e => { const b = e.target.closest('[data-san]'); if (b) aPlay(b.dataset.san); });
$('#aback').addEventListener('click', () => {
  let dev = 0; while (dev < A.cur.length && A.cur[dev] === A.base[dev]) dev++;
  A.cur = A.base.slice(); aRebuild(); A.idx = Math.min(dev, A.cur.length); renderAn();
});
$('#afirst').addEventListener('click', () => { A.idx = 0; renderAn(); });
$('#aprev').addEventListener('click', () => { if (A.idx > 0) { A.idx--; renderAn(); } });
$('#anext').addEventListener('click', () => { if (A.idx < A.cur.length) { A.idx++; renderAn(); } });
$('#alast').addEventListener('click', () => { A.idx = A.cur.length; renderAn(); });
$('#aflip').addEventListener('click', () => { A.flip = !A.flip; renderBoard(ab); renderEng(); });
document.addEventListener('keydown', e => {
  if (view !== 'an' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const k = { ArrowLeft: () => A.idx > 0 && A.idx--, ArrowRight: () => A.idx < A.cur.length && A.idx++, Home: () => (A.idx = 0), End: () => (A.idx = A.cur.length) }[e.key];
  if (k) { e.preventDefault(); k(); renderAn(); }
});

/* Рушій: Stockfish 10 (asm.js) у фоновому потоці */
const SF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
const SF_LOCAL = 'engine/stockfish-19-lite-single.js';
const SF = { w: null, ready: false, failed: false, on: false, searching: false, pending: null, fen: null, lines: [], depth: 0, raf: 0, loadTimer: 0, best: null, name: '', tryLocal: true };
function sfFail(why) {
  SF.failed = true; SF.on = false; SF.ready = false;
  try { if (SF.w) SF.w.terminate(); } catch (e) { /* ignore */ }
  SF.w = null; SF.failMsg = why || 'Не вдалося завантажити рушій.';
  renderEng(); renderBoard(ab);
}
// спершу Stockfish 19 з файлів застосунку; якщо браузер його не запустить, то Stockfish 10 з CDN
function sfStart() {
  if (SF.w || SF.failed) return;
  if (SF.tryLocal) {
    try {
      SF.w = new Worker(SF_LOCAL);
      SF.w.onmessage = e => sfMsg(String(e.data));
      SF.w.onerror = () => sfFallback();
      SF.w.postMessage('uci');
      SF.loadTimer = setTimeout(() => { if (!SF.ready) sfFallback(); }, 12000);
      return;
    } catch (e) { SF.tryLocal = false; SF.w = null; }
  }
  try {
    const src = `try{importScripts(${JSON.stringify(SF_URL)})}catch(e){postMessage('__fail '+e.message)}`;
    SF.w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    SF.w.onmessage = e => sfMsg(String(e.data));
    SF.w.onerror = () => sfFail('Рушій не запустився в цьому браузері.');
    SF.w.postMessage('uci');
    SF.loadTimer = setTimeout(() => { if (!SF.ready) sfFail('Рушій не відповів (можливо, немає інтернету).'); }, 30000);
  } catch (e) { sfFail('Цей браузер не дозволяє запустити рушій.'); }
}
function sfFallback() {
  if (!SF.tryLocal) return;
  SF.tryLocal = false; clearTimeout(SF.loadTimer);
  try { SF.w.terminate(); } catch (e) { /* ignore */ }
  SF.w = null; SF.ready = false; SF.searching = false; SF.pending = null;
  if (SF.on) { sfStart(); renderEng(); }
}
function sfMsg(line) {
  if (line.startsWith('__fail')) return sfFail('Не вдалося завантажити рушій з інтернету.');
  if (/^(wasm streaming|failed to asynchronously|Aborted)/.test(line)) { if (SF.tryLocal && !SF.ready) sfFallback(); return; }
  if (line.startsWith('id name ')) { SF.name = line.slice(8).replace(/\s*(Lite\s*)?WASM|\s*64.*$/gi, '').trim(); return; }
  if (line === 'uciok') { SF.w.postMessage('setoption name Hash value 32'); SF.w.postMessage('setoption name MultiPV value 3'); SF.w.postMessage('isready'); return; }
  if (line === 'readyok') { if (!SF.ready) { SF.ready = true; clearTimeout(SF.loadTimer); sfPosition(true); renderEng(); } return; }
  if (line.startsWith('bestmove')) {
    SF.searching = false;
    if (SF.pending) sfGo(SF.pending);
    return;
  }
  if (!line.startsWith('info') || SF.pending || line.indexOf(' pv ') < 0) return;
  const g = re => { const m = line.match(re); return m ? m[1] : null; };
  const depth = +g(/ depth (\d+)/), mpv = +(g(/ multipv (\d+)/) || 1);
  const cp = g(/ score cp (-?\d+)/), mate = g(/ score mate (-?\d+)/);
  const pv = line.slice(line.indexOf(' pv ') + 4).trim().split(/\s+/);
  const sign = SF.fen && SF.fen.split(' ')[1] === 'b' ? -1 : 1; // переводимо оцінку з боку білих
  SF.lines[mpv - 1] = { depth, cp: cp !== null ? sign * +cp : null, mate: mate !== null ? sign * +mate : null, pv };
  SF.depth = Math.max(mpv === 1 ? depth : SF.depth, SF.depth);
  if (!SF.raf) SF.raf = requestAnimationFrame(() => {
    SF.raf = 0;
    const b = SF.lines[0] && SF.lines[0].pv[0];
    if (b !== SF.best) { SF.best = b; if (view === 'an') renderBoard(ab); }
    renderEng();
  });
}
function sfGo(fen) {
  SF.pending = null; SF.fen = fen; SF.lines = []; SF.depth = 0; SF.best = null; SF.searching = true;
  SF.w.postMessage('position fen ' + fen);
  SF.w.postMessage('go depth ' + (SF.tryLocal ? 26 : 22));
}
function sfPosition(force) {
  if (!SF.on || !SF.ready) return;
  const pos = aPos(), fen = E.fen(pos);
  if (!force && fen === SF.fen && !SF.pending) return;
  if (!E.legal(pos).length) { if (SF.searching) { SF.pending = null; SF.w.postMessage('stop'); } SF.fen = fen; SF.lines = []; SF.best = null; return; }
  if (SF.searching) { SF.pending = fen; SF.lines = []; SF.best = null; SF.w.postMessage('stop'); }
  else sfGo(fen);
}
function sfStop() { if (SF.w && SF.searching) { SF.pending = null; SF.w.postMessage('stop'); } }
const fmtEval = l => (l.mate !== null ? (l.mate > 0 ? '#' : '#−') + Math.abs(l.mate) : (l.cp > 0 ? '+' : l.cp < 0 ? '−' : '') + Math.abs(l.cp / 100).toFixed(2));
function pvSan(pos, uci) {
  const out = [];
  let p = pos;
  for (const u of uci.slice(0, 10)) {
    const m = E.withSan(p).find(x => E.sqName(x.from) === u.slice(0, 2) && E.sqName(x.to) === u.slice(2, 4) && (x.promo || '') === (u[4] || ''));
    if (!m) break;
    out.push((p.turn === 'w' ? p.full + '.' : out.length ? '' : p.full + '…') + m.san);
    p = E.play(p, m);
  }
  return out;
}
function renderEng() {
  const btn = $('#aeng'), ev = $('#aev'), dp = $('#adepth'), pvEl = $('#apv'), bar = $('#evbar'), fill = $('#evfill');
  const side = aSide(), flipBar = ((side === 'w') !== A.flip) === false;
  bar.classList.toggle('fl', flipBar);
  if (SF.failed) {
    btn.textContent = 'Рушій недоступний'; btn.disabled = true; ev.hidden = true;
    dp.textContent = ''; pvEl.innerHTML = `<div class="small" style="color:var(--bad)">${esc(SF.failMsg)}</div>`;
    bar.classList.add('off'); fill.style.height = '50%'; return;
  }
  btn.disabled = false;
  btn.textContent = SF.on ? 'Вимкнути рушій' : 'Увімкнути рушій';
  btn.classList.toggle('pri', !SF.on);
  bar.classList.toggle('off', !SF.on);
  if (!SF.on) { ev.hidden = true; dp.textContent = (SF.name || 'Stockfish 19') + ', працює прямо в браузері'; pvEl.innerHTML = ''; fill.style.height = '50%'; return; }
  const pos = aPos();
  if (!SF.ready) { ev.hidden = true; dp.textContent = 'Завантажую рушій…'; pvEl.innerHTML = ''; return; }
  if (!E.legal(pos).length) {
    ev.hidden = false; const mated = E.inCheck(pos);
    ev.textContent = mated ? 'Мат' : 'Пат'; dp.textContent = ''; pvEl.innerHTML = '';
    fill.style.height = mated ? (pos.turn === 'w' ? '0%' : '100%') : '50%'; return;
  }
  const L = SF.lines.filter(Boolean);
  if (!L.length) { ev.hidden = true; dp.textContent = 'Рахую…'; pvEl.innerHTML = ''; return; }
  const top = L[0];
  ev.hidden = false; ev.textContent = fmtEval(top);
  dp.textContent = (SF.name ? SF.name + ' · ' : '') + 'глибина ' + SF.depth;
  const w = top.mate !== null ? (top.mate > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.004 * top.cp)) - 1);
  fill.style.height = w + '%';
  pvEl.innerHTML = '<div class="sub">Найкращі продовження</div>' + L.map(x => {
    const s = pvSan(pos, x.pv);
    return `<div class="pv"><b>${esc(fmtEval(x))}</b><span><em>${esc(s[0] || '')}</em> ${esc(s.slice(1).join(' '))}</span></div>`;
  }).join('');
}
$('#aeng').addEventListener('click', () => {
  if (SF.failed) return;
  SF.on = !SF.on;
  if (SF.on) { sfStart(); sfPosition(true); } else { sfStop(); SF.lines = []; SF.best = null; SF.fen = null; }
  renderEng(); renderBoard(ab);
});

/* ---------- Мої партії ---------- */
const GKEY = 'ct.games.v1';
let GD = { me: '', games: [] };
try { const x = JSON.parse(localStorage.getItem(GKEY)); if (x && Array.isArray(x.games)) GD = x; } catch (e) { /* немає збережених партій */ }
const GS = { tab: 'over', color: 'w', path: [], lq: '', lc: '', lr: '', lim: 60 };

const normName = s => String(s || '').trim().replace(/\s+/g, ' ');
function detectMe(games) {
  const cnt = new Map();
  for (const g of games) for (const n of [g.w, g.b]) if (n && n !== '?') cnt.set(n, (cnt.get(n) || 0) + 1);
  return [...cnt].sort((a, b) => b[1] - a[1]);
}
// для кожної партії: мій колір і очки (з мого боку)
function decorate(g) {
  g.side = g.w === GD.me ? 'w' : g.b === GD.me ? 'b' : null;
  g.pts = g.r === '1/2-1/2' ? 0.5 : g.r === '1-0' ? (g.side === 'w' ? 1 : 0) : g.r === '0-1' ? (g.side === 'b' ? 1 : 0) : null;
  g.mv = g.mv || g.m.split(' ').filter(Boolean);
  return g;
}
const counted = () => GD.games.filter(g => g.side && g.pts !== null);
const resTxt = g => (g.pts === 1 ? 'перемога' : g.pts === 0 ? 'поразка' : g.pts === 0.5 ? 'нічия' : 'не завершена');
const resCls = g => (g.pts === 1 ? 'res1' : g.pts === 0 ? 'res0' : 'resh');
const fmtDate = d => { const m = String(d).match(/^(\d{4})\.(\d\d|\?\?)\.(\d\d|\?\?)/); return m ? (m[3] !== '??' ? m[3] + '.' : '') + (m[2] !== '??' ? m[2] + '.' : '') + m[1] : d; };
const pct = a => (a.length ? Math.round(a.reduce((s, g) => s + g.pts, 0) / a.length * 100) : 0);
function wdl(a) { const w = a.filter(g => g.pts === 1).length, d = a.filter(g => g.pts === 0.5).length; return { w, d, l: a.length - w - d, n: a.length }; }
function wdlBar(a) {
  const x = wdl(a); if (!x.n) return '';
  return `<div class="wdl" title="+${x.w} =${x.d} −${x.l}"><i class="w" style="width:${x.w / x.n * 100}%"></i><i class="d" style="width:${x.d / x.n * 100}%"></i><i class="l" style="width:${x.l / x.n * 100}%"></i></div>`;
}
const wdlTxt = a => { const x = wdl(a); return `+${x.w} =${x.d} −${x.l}`; };
for (const g of GD.games) decorate(g);

function gmsg(t, c) { const m = $('#gmsg'); m.hidden = !t; m.textContent = t || ''; m.className = 'msg' + (c ? ' ' + c : ''); }

async function importFiles(files) {
  let added = 0, dup = 0, unfinished = 0, broken = 0, total = 0;
  const byMoves = new Map();
  for (const g of GD.games) byMoves.set(g.mv.length >= 20 ? g.m : g.m + '|' + g.d + '|' + g.w + '|' + g.b, g);
  for (const f of files) {
    const buf = await f.arrayBuffer();
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('windows-1251').decode(buf); }
    for (const p of E.parsePGN(text)) {
      if (p.custom || !p.sans.length) continue;
      total++;
      if (p.broken) broken++;
      const g = { id: uid(), w: normName(p.h.White), b: normName(p.h.Black), r: p.h.Result || '*', d: p.h.Date || '', ev: normName(p.h.Event), eco: p.h.ECO || '', m: p.sans.join(' ') };
      const key = p.sans.length >= 20 ? g.m : g.m + '|' + g.d + '|' + g.w + '|' + g.b;
      const prev = byMoves.get(key);
      if (prev) {
        if (prev.r === '*' && g.r !== '*') { Object.assign(prev, { r: g.r, w: g.w, b: g.b, d: g.d, ev: g.ev, eco: g.eco }); }
        dup++; continue;
      }
      if (g.r === '*') unfinished++;
      byMoves.set(key, g); GD.games.push(g); added++;
    }
  }
  if (!total) return gmsg('У файлі не знайшлося жодної партії.', 'bad');
  if (!GD.me || !GD.games.some(g => g.w === GD.me || g.b === GD.me)) GD.me = (detectMe(GD.games)[0] || [''])[0];
  for (const g of GD.games) decorate(g);
  const ok = gsaveClean();
  gmsg(`Додано партій: ${added}.` + (dup ? ` Дублікатів пропущено: ${dup}.` : '') + (unfinished ? ` Незавершених (без результату): ${unfinished}, у статистику вони не входять.` : '') +
    (broken ? ` У ${broken} партіях запис обірвався на помилковому ході, взято частину до нього.` : '') +
    (ok ? '' : ' Увага: браузер не дав зберегти партії, після перезавантаження їх доведеться завантажити знову.'), ok ? 'ok' : 'warn');
  renderGames();
}
// перед збереженням прибираємо обчислені поля
function gsaveClean() { const keep = GD.games.map(g => ({ id: g.id, w: g.w, b: g.b, r: g.r, d: g.d, ev: g.ev, eco: g.eco, m: g.m })); try { localStorage.setItem(GKEY, JSON.stringify({ me: GD.me, games: keep })); onChange(); return true; } catch (e) { return false; } }

$('#gpick').addEventListener('click', () => $('#gfile').click());
$('#gadd').addEventListener('click', () => $('#gfile').click());
$('#gfile').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importFiles(fs); });
const drop = $('#gempty');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const fs = [...(e.dataTransfer.files || [])]; if (fs.length) importFiles(fs); });
$('#gclear').addEventListener('click', e => armed(e.currentTarget, 'Видалити всі партії', () => {
  GD = { me: '', games: [] }; try { localStorage.removeItem(GKEY); } catch (er) { /* ignore */ }
  gmsg('', ''); renderGames();
}));
$$('.gtabs [data-gt]').forEach(b => b.addEventListener('click', () => { GS.tab = b.dataset.gt; GS.tourKey = GS.oppName = null; renderGames(); }));

function renderGames() {
  const has = GD.games.length > 0;
  $('#gempty').hidden = has; $('#gmain').hidden = !has;
  if (!has) return;
  const names = detectMe(GD.games).slice(0, 6);
  $('#gme').innerHTML = `Партій у базі: ${GD.games.length}. Ти в базі під іменем <select id="gmesel" style="min-height:36px;padding:4px 8px;width:auto">${names.map(([n, c]) => `<option${n === GD.me ? ' selected' : ''} value="${esc(n)}">${esc(n)} (${c})</option>`).join('')}</select>`;
  $$('.gtabs [data-gt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.gt === GS.tab));
  for (const t of ['over', 'tour', 'opp', 'tree', 'weak', 'eng', 'puz', 'list']) $('#gt-' + t).hidden = t !== GS.tab;
  if (GS.tab === 'eng') renderEngTab();
  if (GS.tab === 'puz') { if (!P.built || (!P.cur && P.idx >= P.list.length && !P.list.length)) buildPuzzles(); else renderPuz(); }
  if (GS.tab === 'over') renderOver();
  if (GS.tab === 'tour') renderTours();
  if (GS.tab === 'opp') renderOpps();
  if (GS.tab === 'tree') renderTree();
  if (GS.tab === 'weak') renderWeak();
  if (GS.tab === 'list') renderList();
}
$('#gme').addEventListener('change', e => { if (e.target.id === 'gmesel') { GD.me = e.target.value; for (const g of GD.games) decorate(g); gsaveClean(); renderGames(); } });

function renderOver() {
  const C = counted(), W = C.filter(g => g.side === 'w'), B = C.filter(g => g.side === 'b');
  const ds = C.map(g => g.d).filter(d => /^\d{4}/.test(d)).sort();
  const kp = [[C.length, 'партій зі статистикою'], [pct(W) + '%', `білими · ${W.length} ${plural(W.length, 'партія', 'партії', 'партій')}`], [pct(B) + '%', `чорними · ${B.length} ${plural(B.length, 'партія', 'партії', 'партій')}`], [ds.length ? ds[0].slice(0, 4) + '–' + ds[ds.length - 1].slice(0, 4) : '—', 'період']];
  const years = new Map();
  for (const g of C) { const y = g.d.slice(0, 4); if (!years.has(y)) years.set(y, []); years.get(y).push(g); }
  const evList = buildTours().slice(0, 12);
  $('#gt-over').innerHTML = `<div class="kpis">${kp.map(([v, t]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>
  <div class="cols">
    <div><h2 class="s">По роках</h2><table class="t"><thead><tr><th>Рік</th><th class="num">Партій</th><th class="num hide-s">+ = −</th><th class="num">Очки</th><th style="width:30%"></th></tr></thead><tbody>
      ${[...years].sort((a, b) => b[0].localeCompare(a[0])).map(([y, a]) => `<tr><td>${esc(y)}</td><td class="num">${a.length}</td><td class="num hide-s">${wdlTxt(a)}</td><td class="num score">${pct(a)}%</td><td>${wdlBar(a)}</td></tr>`).join('')}
    </tbody></table></div>
    <div><h2 class="s">Останні турніри</h2><table class="t"><thead><tr><th>Турнір</th><th class="num">Очки</th><th class="num">%</th></tr></thead><tbody>
      ${evList.map(t => `<tr class="click" data-tour="${esc(t.key)}"><td>${esc(t.name)}<div class="small mute">${esc(t.dates)}</div></td><td class="num">${ptsTxt(t.c)}</td><td class="num score">${t.c.length ? pct(t.c) + '%' : '—'}</td></tr>`).join('')}
    </tbody></table><button class="btn ghost" data-gotab="tour" style="margin-top:10px">Усі турніри</button></div>
  </div>`;
}


/* Турніри */
const ptsTxt = a => { const p = a.reduce((s, g) => s + g.pts, 0); return (p % 1 ? (Math.floor(p) || '') + '½' : p) + ' з ' + a.length; };
const dayNum = d => { const m = String(d).match(/^(\d{4})\.(\d\d)\.(\d\d)/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; };
function buildTours() {
  const byEv = new Map();
  for (const g of GD.games.filter(x => x.side)) { const k = g.ev || 'Без назви'; if (!byEv.has(k)) byEv.set(k, []); byEv.get(k).push(g); }
  const tours = [];
  for (const [name, arr] of byEv) {
    arr.sort((a, b) => a.d.localeCompare(b.d));
    let cur = null, prev = null;
    for (const g of arr) {
      const dn = dayNum(g.d);
      if (!cur || (dn !== null && prev !== null && dn - prev > 15)) { cur = { name, games: [] }; tours.push(cur); }
      cur.games.push(g); if (dn !== null) prev = dn;
    }
  }
  for (const t of tours) {
    t.key = t.name + '|' + t.games[0].d;
    t.c = t.games.filter(g => g.pts !== null);
    const a = fmtDate(t.games[0].d), b = fmtDate(t.games[t.games.length - 1].d);
    t.dates = a === b ? a : a + ' – ' + b;
  }
  return tours.sort((x, y) => y.games[0].d.localeCompare(x.games[0].d));
}
function renderTours() {
  const el = $('#gt-tour'), T = buildTours();
  if (GS.tourKey) {
    const t = T.find(x => x.key === GS.tourKey);
    if (t) {
      const W = t.c.filter(g => g.side === 'w'), B = t.c.filter(g => g.side === 'b');
      el.innerHTML = `<button class="btn ghost" data-back="tour" style="margin-bottom:12px">← Усі турніри</button>
      <div class="dhead"><div><h2>${esc(t.name)}</h2><div class="mute">${esc(t.dates)}</div></div>
      <div class="dstats"><div><b>${t.c.length ? ptsTxt(t.c) : '—'}</b><span>очки</span></div><div><b>${t.c.length ? pct(t.c) + '%' : '—'}</b><span>${wdlTxt(t.c)}</span></div>
      <div><b>${W.length ? ptsTxt(W) : '—'}</b><span>білими</span></div><div><b>${B.length ? ptsTxt(B) : '—'}</b><span>чорними</span></div></div></div>
      <div class="scroll"><table class="t"><thead><tr><th class="num">№</th><th class="hide-s">Дата</th><th>Суперник</th><th>Результат</th><th class="hide-s">Дебют</th></tr></thead><tbody>
      ${t.games.map((g, i) => `<tr class="click" data-gid="${esc(g.id)}"><td class="num">${i + 1}</td><td class="num hide-s">${esc(fmtDate(g.d))}</td>
        <td><span class="dot ${g.side}"></span> <button class="lnk" data-opp="${esc(g.side === 'w' ? g.b : g.w)}">${esc(g.side === 'w' ? g.b : g.w)}</button></td>
        <td><span class="${resCls(g)}">${esc(resTxt(g))}</span></td><td class="hide-s small mute">${esc(fmt(g.mv.slice(0, 6)))}</td></tr>`).join('')}
      </tbody></table></div><p class="small mute">Натисни на партію, щоб відкрити її з рушієм, або на суперника, щоб побачити всі ваші партії.</p>`;
      return;
    }
    GS.tourKey = null;
  }
  el.innerHTML = `<p class="mute" style="margin-top:0">Турнірів: ${T.length}. Натисни, щоб побачити тури й суперників.</p><div class="scroll"><table class="t"><thead><tr><th>Турнір</th><th class="num">Партій</th><th class="num">Очки</th><th class="num">%</th><th class="hide-s" style="width:22%"></th></tr></thead><tbody>
    ${T.map(t => `<tr class="click" data-tour="${esc(t.key)}"><td>${esc(t.name)}<div class="small mute">${esc(t.dates)}</div></td><td class="num">${t.games.length}</td><td class="num">${t.c.length ? ptsTxt(t.c) : '—'}</td><td class="num score">${t.c.length ? pct(t.c) + '%' : '—'}</td><td class="hide-s">${wdlBar(t.c)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

/* Суперники */
function oppMap() {
  const m = new Map();
  for (const g of GD.games) {
    if (!g.side) continue;
    const n = g.side === 'w' ? g.b : g.w;
    if (!n || n === '?') continue;
    if (!m.has(n)) m.set(n, []);
    m.get(n).push(g);
  }
  return m;
}
function openingsOf(arr, hisColor) {
  // перші ходи суперника: якщо він білими — його 1-й і 2-й хід, якщо чорними — відповідь на мій перший хід
  const m = new Map();
  for (const g of arr) {
    const k = hisColor === 'w' ? fmt(g.mv.slice(0, 3)) : fmt(g.mv.slice(0, 4));
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(g);
  }
  return [...m].sort((a, b) => b[1].length - a[1].length);
}
function renderOpps() {
  const el = $('#gt-opp'), M = oppMap();
  if (GS.oppName && M.has(GS.oppName)) {
    const arr = M.get(GS.oppName).slice().sort((a, b) => b.d.localeCompare(a.d)), c = arr.filter(g => g.pts !== null);
    const asW = arr.filter(g => g.side === 'b'), asB = arr.filter(g => g.side === 'w'); // його колір
    const op = (list, col) => list.length ? `<h2 class="s" style="margin-top:22px">${col === 'w' ? 'Він білими (ти чорними)' : 'Він чорними (ти білими)'}</h2>
      <table class="t"><thead><tr><th>Початок партії</th><th class="num">Партій</th><th class="num">Твої очки</th></tr></thead><tbody>
      ${openingsOf(list, col).map(([k, a]) => { const cc = a.filter(g => g.pts !== null); return `<tr><td class="mvb">${esc(k)}</td><td class="num">${a.length}</td><td class="num">${cc.length ? pct(cc) + '% · ' + wdlTxt(cc) : '—'}</td></tr>`; }).join('')}
      </tbody></table>` : '';
    el.innerHTML = `<button class="btn ghost" data-back="opp" style="margin-bottom:12px">← Усі суперники</button>
      <div class="dhead"><div><h2>${esc(GS.oppName)}</h2><div class="mute">${arr.length} ${plural(arr.length, 'партія', 'партії', 'партій')} · остання ${esc(fmtDate(arr[0].d))}</div></div>
      <div class="dstats"><div><b>${c.length ? ptsTxt(c) : '—'}</b><span>твої очки</span></div><div><b>${c.length ? pct(c) + '%' : '—'}</b><span>${wdlTxt(c)}</span></div></div></div>
      <div class="cols"><div>${op(asW, 'w')}${op(asB, 'b')}</div><div><h2 class="s" style="margin-top:22px">Партії</h2>${gameTableCompact(arr)}</div></div>`;
    return;
  }
  GS.oppName = null;
  const q = (GS.oq || '').trim().toLowerCase();
  const rows = [...M].filter(([n]) => !q || n.toLowerCase().includes(q)).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  el.innerHTML = `<div class="filters"><input type="search" id="oq" placeholder="Пошук суперника" value="${esc(GS.oq || '')}"></div>
    <div class="small mute" style="margin-bottom:8px">Суперників: ${rows.length}</div>
    <div class="scroll"><table class="t"><thead><tr><th>Суперник</th><th class="num">Партій</th><th class="num">Твої очки</th><th class="num hide-s">+ = −</th><th class="num hide-s">Остання</th></tr></thead><tbody>
    ${rows.slice(0, GS.olim || 80).map(([n, a]) => { const c = a.filter(g => g.pts !== null); const last = a.map(g => g.d).sort().pop(); return `<tr class="click" data-opp="${esc(n)}"><td>${esc(n)}</td><td class="num">${a.length}</td><td class="num score">${c.length ? pct(c) + '%' : '—'}</td><td class="num hide-s">${wdlTxt(c)}</td><td class="num hide-s">${esc(fmtDate(last))}</td></tr>`; }).join('')}
    </tbody></table></div>${rows.length > (GS.olim || 80) ? '<button class="btn" id="omore" style="margin-top:12px">Показати ще</button>' : ''}`;
}
$('#gt-opp').addEventListener('input', e => {
  if (e.target.id !== 'oq') return;
  GS.oq = e.target.value; const pos = e.target.selectionStart;
  renderOpps(); const i = $('#oq'); i.focus(); try { i.setSelectionRange(pos, pos); } catch (er) { /* ignore */ }
});
$('#gt-opp').addEventListener('click', e => { if (e.target.id === 'omore') { GS.olim = (GS.olim || 80) + 80; renderOpps(); } });

/* Дебютне дерево */
const gb = makeBoard($('#gboard'), () => {
  let pos = E.load(), last = null;
  for (const s of GS.path) { const m = E.findSan(pos, s); last = [m.from, m.to]; pos = E.play(pos, m); }
  return { pos, orient: GS.color, last, interactive: true, myColor: null };
}, (from, to) => {
  let pos = E.load(); for (const s of GS.path) pos = E.play(pos, E.findSan(pos, s));
  const m = E.withSan(pos).find(x => x.from === from && x.to === to && (!x.promo || x.promo === 'q'));
  if (!m) return;
  GS.path.push(m.san); renderTree();
});
function nodeGames(color, path) { return counted().filter(g => g.side === color && g.mv.length >= path.length && path.every((s, i) => g.mv[i] === s)); }
function repNext(color, path) {
  const s = new Set();
  for (const l of data.lines) if (l.side === color && l.moves.length > path.length && path.every((x, i) => l.moves[i] === x)) s.add(l.moves[path.length]);
  return s;
}
function renderTree() {
  $$('#gcolor [data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === GS.color));
  const P = GS.path, here = nodeGames(GS.color, P);
  let ph = `<button data-p="0"${P.length ? '' : ' class="cur"'}>Початок</button>`;
  P.forEach((s, i) => { ph += (i % 2 === 0 ? `<span class="mute">${i / 2 + 1}.</span>` : '') + `<button data-p="${i + 1}"${i === P.length - 1 ? ' class="cur"' : ''}>${esc(s)}</button>`; });
  $('#gpath').innerHTML = ph;
  const groups = new Map();
  for (const g of here) if (g.mv.length > P.length) { const s = g.mv[P.length]; if (!groups.has(s)) groups.set(s, []); groups.get(s).push(g); }
  const rep = repNext(GS.color, P);
  const rows = [...groups].sort((a, b) => b[1].length - a[1].length);
  const myMove = (P.length % 2 === 0) === (GS.color === 'w');
  $('#gnext').innerHTML = rows.length
    ? `<div class="sub">${myMove ? 'Твої ходи в цій позиції' : 'Що тут грали суперники'}</div><table class="t"><thead><tr><th>Хід</th><th class="num">Партій</th><th class="num">Очки</th><th style="width:38%">+ = −</th></tr></thead><tbody>
      ${rows.map(([s, a]) => `<tr class="click" data-san="${esc(s)}"><td><span class="mvb">${esc(moveLabel(P.concat(s), P.length))}</span>${rep.has(s) ? '<span class="rp">у репертуарі</span>' : ''}</td><td class="num">${a.length}</td><td class="num score">${pct(a)}%</td><td>${wdlBar(a)}<div class="small mute">${wdlTxt(a)}</div></td></tr>`).join('')}
      </tbody></table>` +
      ([...rep].filter(s => !groups.has(s)).length ? `<div class="small mute" style="margin-top:8px">У репертуарі є ще: ${[...rep].filter(s => !groups.has(s)).map(esc).join(', ')}, але в партіях цього не було.</div>` : '')
    : `<div class="mute">${here.length ? 'Далі партій немає.' : 'У цій позиції партій немає.'}</div>`;
  const list = here.slice().sort((a, b) => b.d.localeCompare(a.d));
  $('#ggames').innerHTML = here.length ? `<div class="sub">Партії з цієї позиції: ${here.length} · ${pct(here)}% · ${wdlTxt(here)}</div>${gameTableCompact(list.slice(0, 20))}${list.length > 20 ? `<div class="small mute" style="margin-top:6px">Показано 20 останніх. Усі — на вкладці «Усі партії».</div>` : ''}` : '';
  $('#gback').disabled = !P.length;
  renderBoard(gb);
}
$('#gcolor').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { GS.color = b.dataset.c; GS.path = []; renderTree(); } });
$('#gpath').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { GS.path = GS.path.slice(0, +b.dataset.p); renderTree(); } });
$('#gnext').addEventListener('click', e => { const r = e.target.closest('[data-san]'); if (r) { GS.path.push(r.dataset.san); renderTree(); } });
$('#gback').addEventListener('click', () => { GS.path.pop(); renderTree(); });
$('#gan').addEventListener('click', () => openPosition(GS.path.slice(), GS.color, 'Позиція з дебютного дерева'));

function gameTableCompact(list) {
  return `<table class="t"><tbody>${list.map(g =>
    `<tr class="click" data-gid="${esc(g.id)}"><td><span class="dot ${g.side}"></span> ${esc(g.side === 'w' ? g.b : g.w)}<div class="small mute">${esc(g.ev)} · ${esc(fmtDate(g.d))}</div></td><td class="num"><span class="${resCls(g)}">${esc(resTxt(g))}</span></td></tr>`).join('')}</tbody></table>`;
}
function gameTable(list) {
  return `<table class="t"><thead><tr><th class="hide-s">Дата</th><th>Суперник</th><th>Результат</th><th class="hide-s">Турнір</th></tr></thead><tbody>${list.map(g =>
    `<tr class="click" data-gid="${esc(g.id)}"><td class="num hide-s">${esc(fmtDate(g.d))}</td><td><span class="dot ${g.side}"></span> ${esc(g.side === 'w' ? g.b : g.w)}<div class="small mute">${esc(g.mv.slice(0, 6).map((s, i) => (i % 2 ? '' : i / 2 + 1 + '.') + s).join(' '))}</div></td><td><span class="${resCls(g)}">${esc(resTxt(g))}</span></td><td class="hide-s small">${esc(g.ev)}</td></tr>`).join('')}</tbody></table>`;
}
document.addEventListener('click', e => {
  if (!$('#v-games').contains(e.target)) return;
  const op = e.target.closest('[data-opp]');
  if (op) { GS.tab = 'opp'; GS.oppName = op.dataset.opp; renderGames(); window.scrollTo(0, 0); return; }
  const tr = e.target.closest('[data-tour]');
  if (tr) { GS.tab = 'tour'; GS.tourKey = tr.dataset.tour; renderGames(); window.scrollTo(0, 0); return; }
  const bk = e.target.closest('[data-back]');
  if (bk) { if (bk.dataset.back === 'tour') GS.tourKey = null; else GS.oppName = null; renderGames(); return; }
  const gt = e.target.closest('[data-gotab]');
  if (gt) { GS.tab = gt.dataset.gotab; renderGames(); window.scrollTo(0, 0); return; }
  const r = e.target.closest('[data-gid]');
  if (r) openGame(r.dataset.gid);
});

/* Слабкі місця: позиції, де набрано менше 50% (мінімум 3 партії) */
function renderWeak() {
  const out = [];
  for (const color of ['w', 'b']) {
    const G = counted().filter(g => g.side === color), nodes = new Map();
    for (const g of G) for (let k = 1; k <= Math.min(14, g.mv.length); k++) {
      const key = g.mv.slice(0, k).join(' ');
      if (!nodes.has(key)) nodes.set(key, []);
      nodes.get(key).push(g);
    }
    for (const [key, a] of nodes) {
      if (a.length < 3) continue;
      const sc = a.reduce((s, g) => s + g.pts, 0) / a.length;
      if (sc >= 0.5) continue;
      const mv = key.split(' ');
      const parent = nodes.get(mv.slice(0, -1).join(' '));
      if (parent && parent.length === a.length) continue; // ті самі партії, вже показано вище
      out.push({ color, mv, a, sc, def: a.length * (0.5 - sc) });
    }
  }
  out.sort((x, y) => y.def - x.def);
  // не дублюємо ту саму гілку: дочірню позицію показуємо, лише якщо вона суттєво гірша
  const top = [];
  const related = (a, b) => a.color === b.color && (a.mv.length <= b.mv.length ? a.mv.every((s, i) => b.mv[i] === s) : b.mv.every((s, i) => a.mv[i] === s));
  for (const x of out) {
    if (top.length >= 12) break;
    if (top.some(t => related(t, x) && x.sc > t.sc - 0.15)) continue;
    top.push(x);
  }
  $('#gt-weak').innerHTML = top.length
    ? `<p class="mute" style="margin-top:0">Позиції, де ти набрав менше 50% (щонайменше 3 партії). Угорі ті, де втрачено найбільше очок.</p><div class="weak">${top.map((x, i) =>
      `<div class="wk"><div class="mv"><span class="side-tag" style="margin-right:8px">${x.color === 'w' ? 'білими' : 'чорними'}</span><b>${esc(fmt(x.mv))}</b></div>
       <div class="meta">${x.a.length} ${plural(x.a.length, 'партія', 'партії', 'партій')} · <span class="score" style="color:var(--bad)">${Math.round(x.sc * 100)}%</span> · ${wdlTxt(x.a)}</div>
       <div class="act"><button class="btn" data-wt="${i}">У дереві</button><button class="btn ghost" data-wa="${i}">Аналіз</button></div></div>`).join('')}</div>`
    : '<p class="mute">Позицій з результатом нижче 50% (від 3 партій) не знайдено.</p>';
  GS.weak = top;
}
$('#gt-weak').addEventListener('click', e => {
  const t = e.target.closest('[data-wt]'), a = e.target.closest('[data-wa]');
  if (t) { const x = GS.weak[+t.dataset.wt]; GS.color = x.color; GS.path = x.mv.slice(); GS.tab = 'tree'; renderGames(); window.scrollTo(0, 0); }
  if (a) { const x = GS.weak[+a.dataset.wa]; openPosition(x.mv.slice(), x.color, 'Слабке місце: ' + Math.round(x.sc * 100) + '% у ' + x.a.length + ' ' + plural(x.a.length, 'партії', 'партіях', 'партіях')); }
});

/* Список */
function renderList() {
  const q = GS.lq.trim().toLowerCase();
  const L = GD.games.filter(g => g.side && (!GS.lc || g.side === GS.lc) && (GS.lr === '' || String(g.pts) === GS.lr) &&
    (!q || (g.w + ' ' + g.b + ' ' + g.ev).toLowerCase().includes(q))).sort((a, b) => b.d.localeCompare(a.d));
  $('#lcount').textContent = `Знайдено: ${L.length}` + (L.length ? ` · ${pct(L.filter(g => g.pts !== null))}% · ${wdlTxt(L.filter(g => g.pts !== null))}` : '');
  $('#ltable').innerHTML = gameTable(L.slice(0, GS.lim)).replace(/^<table class="t">|<\/table>$/g, '');
  $('#lmore').hidden = L.length <= GS.lim;
}
$('#lq').addEventListener('input', e => { GS.lq = e.target.value; GS.lim = 60; renderList(); });
$('#lc').addEventListener('change', e => { GS.lc = e.target.value; GS.lim = 60; renderList(); });
$('#lr').addEventListener('change', e => { GS.lr = e.target.value; GS.lim = 60; renderList(); });
$('#lmore').addEventListener('click', () => { GS.lim += 60; renderList(); });

/* Перегляд партії в розділі «Аналіз» */
function openGame(id) {
  const g = GD.games.find(x => x.id === id); if (!g) return;
  A.lineId = ''; A.base = g.mv.slice(); A.cur = g.mv.slice(); A.flip = false; A.side = g.side || 'w'; A.game = g;
  aRebuild(); A.idx = 0;
  location.hash = '#an';
}
function openPosition(mv, side, title) {
  A.lineId = ''; A.base = mv.slice(); A.cur = mv.slice(); A.flip = false; A.side = side; A.game = { title, mv: mv.slice() };
  aRebuild(); A.idx = A.cur.length;
  if (location.hash !== '#an') location.hash = '#an'; else renderAn();
}
// де партія вийшла з мого репертуару
function repDeviation(mv, side) {
  let L = data.lines.filter(l => l.side === side);
  if (!L.length || !mv || !mv.length) return null;
  for (let i = 0; i < mv.length; i++) {
    if (!L.some(l => l.moves.length > i)) return { ply: i, html: `Партія пройшла твою лінію репертуару до кінця (${Math.ceil(i / 2)} ${plural(Math.ceil(i / 2), 'хід', 'ходи', 'ходів')}).` };
    const next = L.filter(l => l.moves[i] === mv[i]);
    if (!next.length) {
      const mine = (i % 2 === 0) === (side === 'w');
      const exp = [...new Set(L.filter(l => l.moves.length > i).map(l => l.moves[i]))];
      return { ply: i, html: mine
        ? `Вихід з репертуару на ходу <b>${esc(moveLabel(mv, i))}</b>: ти зіграв цей хід, а в репертуарі ${exp.map(s => '<b>' + esc(s) + '</b>').join(' або ')}.`
        : (i === 0 ? `Суперник зіграв <b>${esc(moveLabel(mv, i))}</b>, на це в репертуарі немає ліній.` : `Суперник вийшов з репертуару ходом <b>${esc(moveLabel(mv, i))}</b>, на нього підготовки немає.`) };
    }
    L = next;
  }
  return { ply: mv.length, html: 'Уся партія пройшла в межах твого репертуару.' };
}
$('#agame').addEventListener('click', e => { const b = e.target.closest('[data-goply]'); if (b) { A.idx = Math.min(+b.dataset.goply, A.cur.length); renderAn(); } });

/* ---------- Рушій для фонових задач: аналіз партій і перевірка задач ---------- */
const MATE = 3000;
const EV = { w: null, ready: false, failed: false, local: true, q: [], cur: null, name: '', timer: 0 };
function evInit() {
  if (EV.w || EV.failed) return;
  try {
    EV.w = EV.local ? new Worker(SF_LOCAL)
      : new Worker(URL.createObjectURL(new Blob([`try{importScripts(${JSON.stringify(SF_URL)})}catch(e){postMessage('__fail')}`], { type: 'text/javascript' })));
  } catch (e) { return evFail(); }
  EV.w.onmessage = e => evMsg(String(e.data));
  EV.w.onerror = () => evFail();
  EV.w.postMessage('uci');
  EV.timer = setTimeout(() => { if (!EV.ready) evFail(); }, EV.local ? 12000 : 30000);
}
function evFail() {
  clearTimeout(EV.timer);
  try { if (EV.w) EV.w.terminate(); } catch (e) { /* ignore */ }
  EV.w = null; EV.ready = false;
  if (EV.cur) { EV.q.unshift(EV.cur); EV.cur = null; }
  if (EV.local) { EV.local = false; evInit(); return; }
  EV.failed = true;
  for (const j of EV.q.splice(0)) j.reject(new Error('engine'));
}
function evMsg(line) {
  if (line.startsWith('__fail') || /^(wasm streaming|failed to asynchronously|Aborted)/.test(line)) { if (!EV.ready) evFail(); return; }
  if (line.startsWith('id name ')) { EV.name = line.slice(8).replace(/\s*(Lite\s*)?WASM|\s*64.*$/gi, '').trim(); return; }
  if (line === 'uciok') { EV.w.postMessage('setoption name Hash value 16'); EV.w.postMessage('isready'); return; }
  if (line === 'readyok') { if (!EV.ready) { EV.ready = true; clearTimeout(EV.timer); evPump(); } return; }
  const j = EV.cur;
  if (!j) return;
  if (line.startsWith('info') && line.includes(' score ')) {
    const cp = line.match(/ score cp (-?\d+)/), mt = line.match(/ score mate (-?\d+)/), pv = line.match(/ pv (\S+)/);
    if (cp) j.score = +cp[1]; else if (mt) j.score = (+mt[1] > 0 ? 1 : -1) * (MATE - Math.abs(+mt[1]));
    if (pv) j.pv = pv[1];
    return;
  }
  if (line.startsWith('bestmove')) {
    EV.cur = null;
    const b = line.split(/\s+/)[1], sc = j.score === undefined ? 0 : j.score;
    j.resolve({ cp: j.fen.split(' ')[1] === 'w' ? sc : -sc, best: b && b !== '(none)' ? b : (j.pv || '') });
    evPump();
  }
}
function evPump() {
  if (!EV.ready || EV.cur || !EV.q.length) return;
  EV.cur = EV.q.shift();
  EV.w.postMessage('position fen ' + EV.cur.fen);
  EV.w.postMessage('go depth ' + EV.cur.depth);
}
function evAsk(fen, depth, prio) {
  return new Promise((resolve, reject) => {
    if (EV.failed) return reject(new Error('engine'));
    const j = { fen, depth, resolve, reject };
    if (prio) EV.q.unshift(j); else EV.q.push(j);
    evInit(); evPump();
  });
}
// оцінка → шанси на перемогу у % (формула Lichess)
const wp = cp => { const c = Math.max(-1500, Math.min(1500, cp)); return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1); };
const uciOf = m => E.sqName(m.from) + E.sqName(m.to) + (m.promo || '');

/* ---------- Аналіз усіх партій ---------- */
const AKEY = 'ct.an.v1';
let AN = {};
try { AN = JSON.parse(localStorage.getItem(AKEY)) || {}; } catch (e) { AN = {}; }
const anSave = () => { try { localStorage.setItem(AKEY, JSON.stringify(AN)); onChange(); return true; } catch (e) { return false; } };
const BA = { running: false, pos: 0, ms: 0, cur: null, ply: 0, err: '' };
const STC = new Map();
const nonPawn = pos => pos.board.reduce((s, p) => s + (p ? ({ q: 9, r: 5, b: 3, n: 3 }[p.toLowerCase()] || 0) : 0), 0);
const PHN = { o: 'Дебют', m: 'Міттельшпіль', e: 'Ендшпіль' };

async function analyzeGame(g) {
  let pos = E.load();
  const ev = [], bm = [], ph = [];
  for (let i = 0; i <= g.mv.length; i++) {
    if (!BA.running) return false;
    BA.ply = i;
    ph.push(i < 20 ? 'o' : nonPawn(pos) <= 26 ? 'e' : 'm');
    if (!E.legal(pos).length) { ev.push(E.inCheck(pos) ? (pos.turn === 'w' ? -MATE : MATE) : 0); bm.push('-'); }
    else {
      const t = performance.now();
      const r = await evAsk(E.fen(pos), 10);
      BA.pos++; BA.ms += performance.now() - t;
      ev.push(Math.round(r.cp)); bm.push(r.best || '-');
    }
    if (i < g.mv.length) { const m = E.findSan(pos, g.mv[i]); if (!m) break; pos = E.play(pos, m); }
    if (i % 6 === 0) baTick();
  }
  AN[g.id] = { ev, bm: bm.join(' '), ph: ph.join('') };
  return true;
}
const toAnalyze = () => counted().filter(x => !AN[x.id]).sort((a, b) => b.d.localeCompare(a.d));
async function runBatch() {
  if (BA.running) return;
  BA.running = true; BA.err = ''; baTick();
  while (BA.running) {
    const g = toAnalyze()[0];
    if (!g) break;
    BA.cur = g;
    let ok = false;
    try { ok = await analyzeGame(g); } catch (e) { BA.err = 'Рушій не вдалося запустити в цьому браузері.'; break; }
    if (ok) {
      STC.delete(g.id);
      if (!anSave()) { BA.err = 'Браузеру забракло місця, щоб зберегти аналіз.'; break; }
      if (view === 'games' && GS.tab === 'eng') renderEngTab(); else baTick();
    }
  }
  BA.running = false; BA.cur = null;
  if (view === 'games' && GS.tab === 'eng') renderEngTab();
}
function baTick() {
  if (view !== 'games' || GS.tab !== 'eng') return;
  const C = counted(), done = C.filter(g => AN[g.id]).length;
  $('#bstat').textContent = `Проаналізовано ${done} з ${C.length} ${plural(C.length, 'партії', 'партій', 'партій')}`;
  $('#bprog').style.width = (C.length ? done / C.length * 100 : 0) + '%';
  const left = toAnalyze();
  let sub = '';
  if (BA.err) sub = BA.err;
  else if (BA.running && BA.cur) {
    const remPos = left.reduce((s, g) => s + g.mv.length + 1, 0) - BA.ply;
    const per = BA.pos ? BA.ms / BA.pos : 80;
    const min = Math.max(1, Math.round(remPos * per / 60000));
    sub = `Зараз: ${BA.cur.side === 'w' ? BA.cur.b : BA.cur.w}, ${fmtDate(BA.cur.d)} · хід ${Math.ceil((BA.ply + 1) / 2)} з ${Math.ceil(BA.cur.mv.length / 2)} · залишилось приблизно ${min} хв${EV.name ? ' · ' + EV.name : ''}`;
  } else if (!left.length && done) sub = 'Усі партії проаналізовано. Нові партії аналізуватимуться після натискання кнопки.';
  $('#bsub').textContent = sub;
  const b = $('#brun');
  b.textContent = BA.running ? 'Пауза' : done && left.length ? 'Продовжити аналіз' : 'Почати аналіз';
  b.disabled = !BA.running && !left.length;
  b.classList.toggle('pri', !BA.running);
}
$('#brun').addEventListener('click', () => { if (BA.running) { BA.running = false; baTick(); } else runBatch(); });

// статистика партії з аналізу: точність, помилки, втрати по фазах
function gstats(g) {
  if (STC.has(g.id)) return STC.get(g.id);
  const a = AN[g.id];
  if (!a || !g.side) return null;
  const sgn = g.side === 'w' ? 1 : -1;
  const r = { acc: 0, n: 0, q: [0, 0, 0], moves: {}, loss: {}, ph: { o: { loss: 0, n: 0, bad: 0 }, m: { loss: 0, n: 0, bad: 0 }, e: { loss: 0, n: 0, bad: 0 } } };
  let accSum = 0;
  for (let i = 0; i < g.mv.length && i + 1 < a.ev.length; i++) {
    if ((i % 2 === 0) !== (g.side === 'w')) continue;
    const loss = Math.max(0, wp(sgn * a.ev[i]) - wp(sgn * a.ev[i + 1]));
    accSum += Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
    r.n++;
    const q = loss >= 30 ? 3 : loss >= 20 ? 2 : loss >= 10 ? 1 : 0;
    if (q) { r.q[q - 1]++; r.moves[i] = q; r.loss[i] = loss; }
    const p = r.ph[a.ph[i]] || r.ph.m;
    p.loss += loss; p.n++; if (q >= 2) p.bad++;
  }
  r.acc = r.n ? accSum / r.n : 0;
  STC.set(g.id, r);
  return r;
}
const avg = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);

function renderEngTab() {
  baTick();
  const G = counted().filter(g => AN[g.id]).sort((a, b) => b.d.localeCompare(a.d));
  const el = $('#bres');
  if (!G.length) { el.innerHTML = '<p class="mute">Результати з\'являться тут, щойно проаналізується перша партія (зазвичай за пів хвилини).</p>'; return; }
  const S = G.map(g => [g, gstats(g)]);
  const W = S.filter(x => x[0].side === 'w'), B = S.filter(x => x[0].side === 'b');
  const kp = [[Math.round(avg(S, x => x[1].acc)) + '%', 'середня точність'], [Math.round(avg(W, x => x[1].acc)) + '%', 'точність білими'], [Math.round(avg(B, x => x[1].acc)) + '%', 'точність чорними'],
    [avg(S, x => x[1].q[2]).toFixed(1), 'грубих помилок (??) на партію']];
  const ph = {};
  for (const k of ['o', 'm', 'e']) { const t = S.reduce((s, x) => ({ loss: s.loss + x[1].ph[k].loss, n: s.n + x[1].ph[k].n, bad: s.bad + x[1].ph[k].bad }), { loss: 0, n: 0, bad: 0 }); ph[k] = t; }
  const per = k => (ph[k].n ? ph[k].loss / ph[k].n : 0);
  const mx = Math.max(per('o'), per('m'), per('e'), 0.01);
  const worst = ['o', 'm', 'e'].sort((a, b) => per(b) - per(a))[0];
  el.innerHTML = `<div class="kpis">${kp.map(([v, t]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>
  <div class="cols">
    <div><h2 class="s">Де ти втрачаєш</h2>
      <p class="small mute" style="margin-top:-6px">Середня втрата шансів на перемогу за один твій хід і кількість помилок (? та ??) на 100 ходів.</p>
      <div class="ph">${['o', 'm', 'e'].map(k => `<div class="phr"><div class="h"><span>${PHN[k]}${k === worst ? ' <b style="color:var(--bad)">· найслабше</b>' : ''}</span><span>${per(k).toFixed(1)}% за хід · ${ph[k].n ? (ph[k].bad / ph[k].n * 100).toFixed(1) : '0'} помилок на 100 ходів</span></div><div class="t"><i style="width:${per(k) / mx * 100}%"></i></div></div>`).join('')}</div>
      <p class="small mute">Дебют — перші 10 ходів; ендшпіль — коли на дошці лишилося небагато фігур (без пішаків до 26 одиниць матеріалу на двох).</p>
    </div>
    <div><h2 class="s">Партії (${G.length})</h2>
      <div class="scroll" style="max-height:520px;overflow-y:auto"><table class="t"><thead><tr><th>Суперник</th><th class="num">Точність</th><th class="num">??</th><th class="num">?</th><th class="num hide-s">?!</th></tr></thead><tbody>
      ${S.map(([g, st]) => `<tr class="click" data-gid="${esc(g.id)}"><td><span class="dot ${g.side}"></span> ${esc(g.side === 'w' ? g.b : g.w)} <span class="${resCls(g)} small">${esc(resTxt(g))}</span><div class="small mute">${esc(fmtDate(g.d))}</div></td><td class="num score">${Math.round(st.acc)}%</td><td class="num">${st.q[2] || ''}</td><td class="num">${st.q[1] || ''}</td><td class="num hide-s">${st.q[0] || ''}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
  </div>`;
}

// графік оцінки для партії в «Аналізі»
function evalGraph(g) {
  const a = AN[g.id]; if (!a) return '';
  const n = a.ev.length - 1; if (n < 1) return '';
  const pts = a.ev.map((v, i) => `${(i / n * 1000).toFixed(1)},${(100 - wp(v)).toFixed(1)}`).join(' ');
  const st = gstats(g);
  const marks = Object.keys(st.moves).filter(i => st.moves[i] >= 2).map(i => `<circle cx="${((+i + 1) / n * 1000).toFixed(1)}" cy="${(100 - wp(a.ev[+i + 1])).toFixed(1)}" r="9" fill="${st.moves[i] === 3 ? '#e5584d' : '#e0883a'}"/>`).join('');
  const x = (Math.min(A.idx, n) / n * 1000).toFixed(1);
  return `<svg class="evg" id="evg" viewBox="0 0 1000 100" preserveAspectRatio="none" data-n="${n}"><rect width="1000" height="100" fill="#2c2925"/><polygon points="0,100 ${pts} 1000,100" fill="#ece6da"/><line x1="0" y1="50" x2="1000" y2="50" stroke="#888" stroke-width="1" vector-effect="non-scaling-stroke"/>${marks}<line x1="${x}" y1="0" x2="${x}" y2="100" stroke="#5aa0e6" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}
$('#agame').addEventListener('click', e => {
  const s = e.target.closest('#evg'); if (!s) return;
  const r = s.getBoundingClientRect(), n = +s.dataset.n;
  A.idx = Math.max(0, Math.min(A.cur.length, Math.round((e.clientX - r.left) / r.width * n))); renderAn();
});

/* ---------- Задачі з власних помилок ---------- */
const P = { list: [], idx: 0, cur: null, pos: null, solved: false, wrong: 0, hinted: false, arrow: null, hintSq: -1, last: null, busy: false, msg: { t: '', c: '' }, built: false };
data.puz = data.puz || {};
function allPuzzles() {
  const out = [];
  for (const g of counted()) {
    if (!AN[g.id]) continue;
    const st = gstats(g), bm = AN[g.id].bm.split(' ');
    for (const k of Object.keys(st.moves)) {
      const i = +k;
      if (st.moves[i] < 2 || !bm[i] || bm[i] === '-') continue;
      out.push({ id: g.id + ':' + i, g, ply: i, best: bm[i], q: st.moves[i], loss: st.loss[i] });
    }
  }
  return out;
}
function buildPuzzles() {
  data.puz = data.puz || {};
  const all = allPuzzles(), t = today();
  const due = all.filter(p => data.puz[p.id] && data.puz[p.id].due <= t);
  const nw = shuffle(all.filter(p => !data.puz[p.id])).slice(0, 15);
  P.list = shuffle(due).concat(nw); P.idx = 0; P.built = true; P.total = all.length;
  if (P.list.length) loadPuzzle(); else { P.cur = null; renderPuz(); }
}
function loadPuzzle() {
  const p = P.list[P.idx];
  let pos = E.load(), last = null;
  for (let i = 0; i < p.ply; i++) { const m = E.findSan(pos, p.g.mv[i]); last = [m.from, m.to]; pos = E.play(pos, m); }
  const played = E.findSan(pos, p.g.mv[p.ply]);
  const best = E.legal(pos).find(m => uciOf(m) === p.best);
  if (!best || (played && uciOf(played) === p.best)) { data.puz[p.id] = { box: 6, due: addDays(3650), reps: 0 }; return nextPuzzle(); }
  Object.assign(P, { cur: p, pos, last, bestMove: best, played, solved: false, wrong: 0, hinted: false, arrow: null, hintSq: -1, busy: false });
  P.msg = { t: `Знайди найкращий хід за ${p.g.side === 'w' ? 'білих' : 'чорних'}.`, c: '' };
  pb.sel = -1;
  renderPuz();
}
function nextPuzzle() { P.idx++; if (P.idx < P.list.length) loadPuzzle(); else { P.cur = null; renderPuz(); } }
function puzDone(clean) {
  data.puz = data.puz || {};
  const s = data.puz[P.cur.id] || { box: 0, due: today(), reps: 0 };
  s.reps++;
  if (clean) { s.box = Math.min(s.box + 1, INTERVALS.length - 1); s.due = addDays(Math.max(1, INTERVALS[s.box])); } else { s.box = 0; s.due = addDays(1); }
  data.puz[P.cur.id] = s; save();
}
const pb = makeBoard($('#pboard'), () => ({
  pos: P.pos || E.load(), orient: P.cur ? P.cur.g.side : 'w', last: P.last, arrow: P.arrow, hintSq: P.hintSq,
  interactive: !!P.cur && !P.solved && !P.busy, myColor: P.cur ? P.cur.g.side : null
}), async (from, to) => {
  if (!P.cur || P.solved || P.busy) return;
  const c = E.withSan(P.pos).filter(m => m.from === from && m.to === to);
  const m = c.find(x => uciOf(x) === P.cur.best) || c.find(x => !x.promo || x.promo === 'q');
  if (!m) return;
  const sgn = P.cur.g.side === 'w' ? 1 : -1;
  if (uciOf(m) === P.cur.best) return puzSolved(m, true, 0);
  const after = E.play(P.pos, m);
  P.busy = true; P.msg = { t: `Перевіряю ${m.san}…`, c: '' }; renderPuz();
  let cp;
  if (!E.legal(after).length) cp = E.inCheck(after) ? (after.turn === 'w' ? -MATE : MATE) : 0;
  else { try { cp = (await evAsk(E.fen(after), 12, true)).cp; } catch (e) { P.busy = false; P.msg = { t: 'Рушій недоступний, тому інший хід перевірити не вдалося. Правильний: ' + P.bestMove.san, c: 'bad' }; renderPuz(); return; } }
  P.busy = false;
  const bestW = wp(sgn * AN[P.cur.g.id].ev[P.cur.ply]), myW = wp(sgn * cp), loss = bestW - myW;
  if (loss <= 5) return puzSolved(m, false, loss);
  P.wrong++; P.hinted = P.hinted || P.wrong >= 2;
  pb.flash = { sq: to, cls: 'badf' };
  const evTxt = (sgn * cp >= 0 ? '+' : '−') + Math.abs(Math.max(-99, Math.min(99, sgn * cp / 100))).toFixed(1);
  if (P.wrong >= 2) { P.arrow = { from: P.bestMove.from, to: P.bestMove.to }; P.msg = { t: `${m.san} — слабше (оцінка ${evTxt} для тебе). Правильно: ${P.bestMove.san}. Зіграй його.`, c: 'bad' }; }
  else P.msg = { t: `${m.san} — не те: після нього оцінка ${evTxt} для тебе. Спробуй ще.`, c: 'bad' };
  renderPuz();
});
function puzSolved(m, exact, loss) {
  const clean = P.wrong === 0 && !P.hinted;
  P.solved = true; P.arrow = exact ? null : { from: P.bestMove.from, to: P.bestMove.to };
  P.last = [m.from, m.to]; P.pos = E.play(P.pos, m);
  pb.flash = { sq: m.to, cls: 'goodf' };
  puzDone(clean);
  P.msg = exact ? { t: `Правильно: ${m.san}!`, c: 'ok' } : { t: `${m.san} — теж сильний хід. Рушій радить ${P.bestMove.san} (стрілка).`, c: 'ok' };
  renderPuz();
}
function renderPuz() {
  const p = P.cur;
  $('#pcount').textContent = P.list.length && p ? `Задача ${P.idx + 1} з ${P.list.length}` : '';
  $('#pside').textContent = p ? (p.g.side === 'w' ? 'Ти білими' : 'Ти чорними') : '';
  $('#pgroup').textContent = p ? `${p.g.side === 'w' ? p.g.b : p.g.w} · ${p.g.ev} · ${fmtDate(p.g.d)}` : '';
  $('#ptitle').textContent = p ? `Хід ${Math.floor(p.ply / 2) + 1}${p.q === 3 ? ' · груба помилка в партії' : ' · помилка в партії'}` : 'Задачі з твоїх помилок';
  if (!p) {
    const any = counted().some(g => AN[g.id]);
    P.msg = !any ? { t: 'Задачі беруться з аналізу партій. Запусти «Аналіз рушієм», і вони з\'являться тут.', c: 'warn' }
      : { t: P.total ? 'На сьогодні все: нових і запланованих задач немає. Повертайся завтра або проаналізуй більше партій.' : 'У проаналізованих партіях серйозних помилок не знайдено.', c: 'ok' };
  }
  const msg = $('#pmsg'); msg.textContent = P.msg.t; msg.className = 'msg' + (P.msg.c ? ' ' + P.msg.c : '');
  $('#pres').innerHTML = p && P.solved ? `<div class="result"><div class="small">У партії ти зіграв <b>${esc(P.played ? P.played.san : '?')}</b> і втратив приблизно ${Math.round(p.loss)}% шансів на перемогу.</div>
    <div class="row"><button class="btn pri" id="pgo">Наступна</button><button class="btn ghost" id="popen">Відкрити партію</button></div></div>` : '';
  $('#pbtns').hidden = !p || P.solved;
  $('#phint').disabled = $('#pshow').disabled = P.busy;
  renderBoard(pb);
}
$('#pres').addEventListener('click', e => {
  if (e.target.id === 'pgo') nextPuzzle();
  if (e.target.id === 'popen') { const p = P.cur; openGame(p.g.id); A.idx = p.ply; }
});
$('#phint').addEventListener('click', () => { if (!P.cur || P.solved) return; P.hinted = true; P.hintSq = P.bestMove.from; P.msg = { t: 'Підказка: ходить фігура з підсвіченого поля.', c: 'warn' }; renderPuz(); });
$('#pshow').addEventListener('click', () => { if (!P.cur || P.solved) return; P.hinted = true; P.arrow = { from: P.bestMove.from, to: P.bestMove.to }; P.msg = { t: 'Найкращий хід: ' + P.bestMove.san + '. Зіграй його на дошці.', c: 'warn' }; renderPuz(); });
$('#pnext').addEventListener('click', () => { if (!P.cur) return; if (!P.solved) puzDone(false); nextPuzzle(); });

/* ---------- Статистика ---------- */
function renderStats() {
  const L = data.lines, t = today();
  const learned = L.filter(l => l.box >= MASTER).length, due = L.filter(l => l.reps > 0 && l.due <= t).length, nw = L.filter(l => l.reps === 0).length;
  const tot = data.stats.ok + data.stats.bad;
  const kp = [[L.length, plural(L.length, 'лінія', 'лінії', 'ліній') + ' у репертуарі'], [learned, 'вивчено'], [due, 'до повтору сьогодні' + (nw ? ` · ще не вчив: ${nw}` : '')], [tot ? Math.round(data.stats.ok / tot * 100) + '%' : '—', 'точність ходів' + (tot ? ` (${tot})` : '')]];
  $('#skpis').innerHTML = kp.map(([v, s]) => `<div class="kpi"><b>${esc(v)}</b><span>${esc(s)}</span></div>`).join('');
  const g = new Map();
  for (const l of L) { const k = (l.side === 'w' ? 'Білими · ' : 'Чорними · ') + groupOf(l.name); if (!g.has(k)) g.set(k, []); g.get(k).push(l); }
  $('#sbars').innerHTML = [...g].map(([k, ls]) => {
    const m = ls.reduce((a, l) => a + Math.min(l.box, MASTER) / MASTER, 0) / ls.length;
    const lc = ls.filter(l => l.box >= MASTER).length;
    return `<div class="bar"><div class="h"><span>${esc(k)}</span><span>${lc} з ${ls.length} · ${Math.round(m * 100)}%</span></div><div class="t"><i style="width:${m * 100}%"></i></div></div>`;
  }).join('') || '<p class="mute">Репертуар порожній.</p>';
  const errs = Object.entries(data.errors).map(([k, n]) => {
    const i = k.lastIndexOf(':'), l = L.find(x => x.id === k.slice(0, i)), ply = +k.slice(i + 1);
    return l && l.moves[ply] ? { l, ply, n } : null;
  }).filter(Boolean).sort((a, b) => b.n - a.n).slice(0, 8);
  $('#serrs').innerHTML = errs.length ? errs.map(e => `<li><span class="c">${e.n}×</span><span class="d">Хід ${esc(moveLabel(e.l.moves, e.ply))}<small>${esc(e.l.name)}</small></span><button class="btn" data-id="${esc(e.l.id)}">Тренувати</button></li>`).join('')
    : '<li class="mute" style="border:0;background:none;padding:0">Помилок поки немає. Вони з\'являться тут після тренувань.</li>';
}
$('#serrs').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { location.hash = '#train'; startSession('one', b.dataset.id); } });
function dmsg(t, c) { const m = $('#dmsg'); m.hidden = !t; m.textContent = t; m.className = 'msg' + (c ? ' ' + c : ''); }
$('#dcopy').addEventListener('click', async () => {
  const txt = JSON.stringify(data);
  try { await navigator.clipboard.writeText(txt); dmsg('Резервну копію скопійовано. Збережи її в нотатках або надішли собі.', 'ok'); }
  catch (e) { const ta = $('#dimport'); ta.value = txt; ta.select(); dmsg('Не вдалося скопіювати автоматично: копія в полі нижче, скопіюй її вручну.', 'warn'); }
});
function armed(btn, label, fn) {
  if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = label; fn(); return; }
  btn.dataset.armed = '1'; btn.textContent = 'Точно? Натисни ще раз';
  setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = label; } }, 3500);
}
$('#dreset').addEventListener('click', e => armed(e.currentTarget, 'Скинути прогрес', () => {
  for (const l of data.lines) Object.assign(l, { box: 0, due: today(), reps: 0, lapses: 0, last: null });
  data.errors = {}; data.stats = { ok: 0, bad: 0 }; data.puz = {}; P.built = false; save(); T.started = false; renderStats(); dmsg('Прогрес скинуто, лінії залишились.', 'ok');
}));
$('#dstarter').addEventListener('click', e => armed(e.currentTarget, 'Повернути стартовий репертуар', () => {
  data = fresh(); save(); T.started = false; renderStats(); dmsg('Повернуто стартовий репертуар.', 'ok');
}));
$('#dload').addEventListener('click', () => {
  let d;
  try { d = JSON.parse($('#dimport').value); } catch (e) { return dmsg('Це не схоже на резервну копію (не JSON).', 'bad'); }
  if (!d || !Array.isArray(d.lines)) return dmsg('У копії немає списку ліній.', 'bad');
  const lines = [];
  for (const l of d.lines) {
    if (!l || !Array.isArray(l.moves) || !/^[wb]$/.test(l.side)) continue;
    const r = validate(l.moves.map(String));
    if (r.error || !r.sans.length) continue;
    lines.push({ id: String(l.id || uid()), side: l.side, name: String(l.name || 'Без назви'), moves: r.sans, box: Math.max(0, Math.min(6, +l.box || 0)), due: /^\d{4}-\d\d-\d\d$/.test(l.due) ? l.due : today(), reps: +l.reps || 0, lapses: +l.lapses || 0, last: l.last || null, note: String(l.note || '') });
  }
  if (!lines.length) return dmsg('Не знайшов жодної коректної лінії.', 'bad');
  data = { v: 1, puz: d.puz && typeof d.puz === 'object' ? d.puz : {}, lines, errors: d.errors && typeof d.errors === 'object' ? d.errors : {}, stats: d.stats && typeof d.stats === 'object' ? { ok: +d.stats.ok || 0, bad: +d.stats.bad || 0 } : { ok: 0, bad: 0 } };
  save(); T.started = false; renderStats(); $('#dimport').value = '';
  dmsg(`Відновлено ліній: ${lines.length}.`, 'ok');
});


/* ---------- Синхронізація між пристроями ---------- */
const SKEY = 'ct.sync.v1';
const DEFAULT_API = 'https://chess-trainer-api-fh3a.onrender.com'; // адреса сервера на Render
const SY = { url: DEFAULT_API, token: '', user: '', version: 0, dirty: false, last: null };
try { Object.assign(SY, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch (e) { /* ignore */ }
if (!SY.url) SY.url = DEFAULT_API;
const sySave = () => { try { localStorage.setItem(SKEY, JSON.stringify(SY)); } catch (e) { /* ignore */ } };
const inClaude = /claude/.test(location.hostname);
let syTimer = 0, syBusy = false, syApplying = false, syPendingRemote = null;
onChange = () => {
  if (syApplying || !SY.token) return;
  SY.dirty = true; sySave();
  clearTimeout(syTimer);
  syTimer = setTimeout(() => syncNow(), BA.running ? 60000 : 8000);
  syRender();
};
async function api(method, path, body) {
  const base = SY.url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(base)) throw new Error('url');
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
  const slow = setTimeout(() => syMsg('Сервер прокидається після сну, це може зайняти до хвилини…', ''), 5000);
  try {
    const r = await fetch(base + '/api' + path, {
      method, signal: ctl.signal,
      headers: Object.assign({ 'Content-Type': 'application/json' }, SY.token ? { Authorization: 'Bearer ' + SY.token } : {}),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let json = null; try { json = await r.json(); } catch (e) { /* без тіла */ }
    return { ok: r.ok, status: r.status, json };
  } finally { clearTimeout(t); clearTimeout(slow); }
}
const errText = j => { const d = j && j.detail; if (typeof d === 'string') return d; if (Array.isArray(d)) return 'Ім\'я: 3–32 латинські літери, цифри, _ . -; пароль: від 8 символів.'; return d && d.message ? d.message : ''; };
function collectState() {
  return { v: 1, data, games: { me: GD.me, games: GD.games.map(g => ({ id: g.id, w: g.w, b: g.b, r: g.r, d: g.d, ev: g.ev, eco: g.eco, m: g.m })) }, an: AN };
}
function applyState(s) {
  syApplying = true;
  try {
    if (s.data && Array.isArray(s.data.lines)) {
      data = s.data; data.errors = data.errors || {}; data.stats = data.stats || { ok: 0, bad: 0 }; data.puz = data.puz || {};
      save();
    }
    if (s.games && Array.isArray(s.games.games)) { GD = { me: s.games.me || '', games: s.games.games.map(g => Object.assign({}, g)) }; for (const g of GD.games) decorate(g); gsaveClean(); }
    if (s.an && typeof s.an === 'object') { AN = s.an; anSave(); }
    STC.clear(); P.built = false; T.started = false;
  } finally { syApplying = false; }
  route();
}
const gkey = g => (g.m.split(' ').length >= 20 ? g.m : g.m + '|' + g.d + '|' + g.w + '|' + g.b);
function mergeState(L, R) {
  const Ld = L.data || {}, Rd = R.data || {};
  const lines = new Map();
  for (const l of Rd.lines || []) lines.set(l.id, l);
  for (const l of Ld.lines || []) { const r = lines.get(l.id); if (!r || (l.reps || 0) >= (r.reps || 0)) lines.set(l.id, l); }
  const errors = Object.assign({}, Rd.errors);
  for (const k in Ld.errors || {}) errors[k] = Math.max(errors[k] || 0, Ld.errors[k]);
  const puz = Object.assign({}, Rd.puz);
  for (const k in Ld.puz || {}) if (!puz[k] || (Ld.puz[k].reps || 0) >= (puz[k].reps || 0)) puz[k] = Ld.puz[k];
  const st = { ok: Math.max((Ld.stats || {}).ok || 0, (Rd.stats || {}).ok || 0), bad: Math.max((Ld.stats || {}).bad || 0, (Rd.stats || {}).bad || 0) };
  const gm = new Map(), idMap = {};
  for (const g of (R.games || {}).games || []) gm.set(gkey(g), g);
  for (const g of (L.games || {}).games || []) { const k = gkey(g), r = gm.get(k); if (!r) gm.set(k, g); else if (r.id !== g.id) idMap[g.id] = r.id; }
  const an = Object.assign({}, R.an);
  for (const [id, a] of Object.entries(L.an || {})) { const nid = idMap[id] || id; if (!an[nid]) an[nid] = a; }
  return { v: 1, data: Object.assign({}, Rd, Ld, { lines: [...lines.values()], errors, puz, stats: st }), games: { me: (L.games || {}).me || (R.games || {}).me || '', games: [...gm.values()] }, an };
}
const hasLocal = () => data.lines.some(l => l.reps > 0) || GD.games.length > 0 || Object.keys(AN).length > 0;

async function syncNow(attempt = 0) {
  if (!SY.token || syBusy || inClaude) return;
  syBusy = true; clearTimeout(syTimer); syRender('Синхронізую…');
  try {
    const g = await api('GET', '/state');
    if (g.status === 401) { syBusy = false; return syLogout('Сесія завершилась, увійди ще раз.'); }
    if (!g.ok) throw new Error('get');
    const remote = g.json;
    if (remote.version > SY.version && remote.data) {
      if (SY.dirty) applyState(mergeState(collectState(), remote.data));
      else applyState(remote.data);
    }
    SY.version = Math.max(SY.version, remote.version);
    if (SY.dirty || !remote.data) {
      const p = await api('PUT', '/state', { version: remote.version, data: collectState() });
      if (p.status === 409 && attempt < 3) { syBusy = false; return syncNow(attempt + 1); }
      if (p.status === 413) throw new Error('big');
      if (!p.ok) throw new Error('put');
      SY.version = p.json.version; SY.dirty = false;
    }
    SY.last = new Date().toISOString(); sySave();
    syMsg('', '');
  } catch (e) {
    syMsg(e.message === 'big' ? 'Даних забагато для сервера.' : e.message === 'url' ? 'Вкажи адресу сервера.' : 'Не вдалося зв\'язатися з сервером. Зміни збережені на пристрої, спробую пізніше.', 'warn');
  } finally { syBusy = false; syRender(); }
}
async function syAuth(kind) {
  const u = $('#suser').value.trim(), pw = $('#spass').value;
  SY.url = $('#surl').value.trim() || DEFAULT_API;
  if (!u || !pw) return syMsg('Введи ім\'я та пароль.', 'bad');
  syMsg(kind === 'register' ? 'Створюю акаунт…' : 'Входжу…', '');
  try {
    const r = await api('POST', '/auth/' + kind, { username: u, password: pw });
    if (!r.ok) return syMsg(errText(r.json) || 'Помилка ' + r.status, 'bad');
    Object.assign(SY, { token: r.json.token, user: r.json.username, version: 0, dirty: false, last: null });
    sySave(); $('#spass').value = '';
    const g = await api('GET', '/state');
    if (!g.ok) throw new Error('get');
    if (!g.json.data) { SY.dirty = true; sySave(); syMsg('Акаунт готовий. Надсилаю дані з цього пристрою…', 'ok'); await syncNow(); return; }
    if (!hasLocal()) { applyState(g.json.data); SY.version = g.json.version; SY.last = new Date().toISOString(); sySave(); syMsg('Дані з сервера завантажено.', 'ok'); syRender(); return; }
    syPendingRemote = g.json; syRender();
  } catch (e) { syMsg(e.message === 'url' ? 'Вкажи адресу сервера (https://…).' : 'Не вдалося зв\'язатися з сервером. Перевір адресу.', 'bad'); }
}
function syLogout(msg) {
  Object.assign(SY, { token: '', user: '', version: 0, dirty: false, last: null }); sySave();
  syPendingRemote = null; syMsg(msg || 'Ти вийшов. Дані на цьому пристрої залишились.', msg ? 'warn' : 'ok'); syRender();
}
function syMsg(t, c) { const m = $('#smsg'); if (!m) return; m.hidden = !t; m.textContent = t || ''; m.className = 'msg' + (c ? ' ' + c : ''); }
function syRender(busy) {
  const on = !!SY.token;
  $('#sout').hidden = on || inClaude; $('#sin').hidden = !on || inClaude || !!syPendingRemote; $('#schoice').hidden = !syPendingRemote;
  $('#snote').textContent = inClaude ? 'Синхронізація працює у версії застосунку на GitHub Pages (spellrey.github.io/chess-trainer). У цьому вікні браузер не дозволяє звертатися до сервера.' : 'Увійди під одним акаунтом на телефоні й на ноутбуці: репертуар, прогрес, партії та аналіз будуть однакові всюди.';
  if (!$('#surl').value) $('#surl').value = SY.url || '';
  if (on) {
    $('#sname').textContent = SY.user;
    const t = SY.last ? new Date(SY.last) : null;
    $('#sstat').textContent = busy || (SY.dirty ? ' · є незбережені зміни' : t ? ` · синхронізовано ${t.toLocaleDateString('uk-UA')} о ${t.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}` : '');
  }
}
$('#slogin').addEventListener('click', () => syAuth('login'));
$('#sreg').addEventListener('click', () => syAuth('register'));
$('#spass').addEventListener('keydown', e => { if (e.key === 'Enter') syAuth('login'); });
$('#snow').addEventListener('click', () => syncNow());
$('#slogoutb').addEventListener('click', () => syLogout());
$('#smerge').addEventListener('click', async () => { const r = syPendingRemote; syPendingRemote = null; applyState(mergeState(collectState(), r.data)); SY.version = r.version; SY.dirty = true; sySave(); syMsg('Дані об\'єднано, надсилаю на сервер…', 'ok'); await syncNow(); });
$('#stake').addEventListener('click', () => { const r = syPendingRemote; syPendingRemote = null; applyState(r.data); SY.version = r.version; SY.dirty = false; SY.last = new Date().toISOString(); sySave(); syMsg('Дані з сервера завантажено на цей пристрій.', 'ok'); syRender(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && SY.token && (!SY.last || Date.now() - new Date(SY.last) > 60000)) syncNow();
});
syRender();
if (SY.token && !inClaude) setTimeout(() => syncNow(), 800);

/* ---------- Навігація ---------- */
const VIEWS = ['train', 'rep', 'games', 'an', 'add', 'stats'];
let view = 'train';
function route() {
  const h = location.hash.slice(1);
  view = VIEWS.includes(h) ? h : 'train';
  for (const v of VIEWS) $('#v-' + v).hidden = v !== view;
  const navV = view === 'add' ? 'rep' : view;
  $$('.nav a').forEach(a => (a.dataset.v === navV ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (view === 'train') { if (!T.started) startSession('due'); else renderTrain(); }
  if (view === 'rep') renderRep();
  if (view === 'an') { renderAn(); if (SF.on) sfPosition(true); } else sfStop();
  if (view === 'add') renderEdit();
  if (view === 'stats') renderStats();
  if (view === 'games') renderGames();
}
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.hostname)) {
  try {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    // нова версія застосунку взяла керування — перезавантажуємо один раз, щоб показати свіжий код
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  } catch (e) { /* ignore */ }
}
}
