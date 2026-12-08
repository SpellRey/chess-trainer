/* Мінімальний шаховий рушій: легальні ходи, SAN, FEN. Без залежностей. */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const sqName = i => FILES[i & 7] + (8 - (i >> 3));
  const sqIdx = s => (8 - +s[1]) * 8 + FILES.indexOf(s[0]);
  const isW = p => p && p === p.toUpperCase();
  const colorOf = p => (p ? (isW(p) ? 'w' : 'b') : null);
  const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const B_DIR = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const R_DIR = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function load(fen) {
    const [b, turn, cas, ep, hm, fm] = (fen || START).trim().split(/\s+/);
    const board = new Array(64).fill(null);
    let i = 0;
    for (const ch of b) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) i += +ch;
      else board[i++] = ch;
    }
    return {
      board, turn: turn || 'w',
      castling: cas && cas !== '-' ? cas : '',
      ep: ep && ep !== '-' ? sqIdx(ep) : -1,
      half: +(hm || 0), full: +(fm || 1)
    };
  }

  function fen(pos, full) {
    let s = '';
    for (let r = 0; r < 8; r++) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = pos.board[r * 8 + f];
        if (!p) e++;
        else { if (e) { s += e; e = 0; } s += p; }
      }
      if (e) s += e;
      if (r < 7) s += '/';
    }
    s += ' ' + pos.turn + ' ' + (pos.castling || '-') + ' ' + (pos.ep >= 0 ? sqName(pos.ep) : '-');
    return full === false ? s : s + ' ' + pos.half + ' ' + pos.full;
  }

  function attacked(pos, sq, by) {
    const r = sq >> 3, f = sq & 7, B = pos.board;
    const at = (rr, ff) => (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 ? B[rr * 8 + ff] : undefined);
    const own = p => p && colorOf(p) === by;
    // пішаки
    const pr = by === 'w' ? r + 1 : r - 1;
    for (const df of [-1, 1]) {
      const p = at(pr, f + df);
      if (own(p) && p.toLowerCase() === 'p') return true;
    }
    for (const [dr, df] of N_OFF) { const p = at(r + dr, f + df); if (own(p) && p.toLowerCase() === 'n') return true; }
    for (const [dr, df] of K_OFF) { const p = at(r + dr, f + df); if (own(p) && p.toLowerCase() === 'k') return true; }
    const ray = (dirs, kinds) => {
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
          const p = B[rr * 8 + ff];
          if (p) { if (own(p) && kinds.includes(p.toLowerCase())) return true; break; }
          rr += dr; ff += df;
        }
      }
      return false;
    };
    return ray(B_DIR, 'bq') || ray(R_DIR, 'rq');
  }

  function kingSq(pos, c) {
    const k = c === 'w' ? 'K' : 'k';
    return pos.board.indexOf(k);
  }

  function inCheck(pos, c) {
    c = c || pos.turn;
    const k = kingSq(pos, c);
    return k >= 0 && attacked(pos, k, c === 'w' ? 'b' : 'w');
  }

  function pseudo(pos) {
    const out = [], B = pos.board, us = pos.turn, them = us === 'w' ? 'b' : 'w';
    const add = (from, to, extra) => out.push(Object.assign({ from, to, piece: B[from], captured: B[to] || null }, extra));
    for (let i = 0; i < 64; i++) {
      const p = B[i];
      if (!p || colorOf(p) !== us) continue;
      const r = i >> 3, f = i & 7, t = p.toLowerCase();
      if (t === 'p') {
        const dir = us === 'w' ? -1 : 1, startR = us === 'w' ? 6 : 1, lastR = us === 'w' ? 0 : 7;
        const r1 = r + dir;
        const push = (to, extra) => {
          if ((to >> 3) === lastR) for (const pr of 'qrbn') add(i, to, Object.assign({ promo: pr }, extra));
          else add(i, to, extra);
        };
        if (r1 >= 0 && r1 < 8 && !B[r1 * 8 + f]) {
          push(r1 * 8 + f);
          if (r === startR && !B[(r + 2 * dir) * 8 + f]) add(i, (r + 2 * dir) * 8 + f, { flag: 'd' });
        }
        for (const df of [-1, 1]) {
          const ff = f + df;
          if (ff < 0 || ff > 7 || r1 < 0 || r1 > 7) continue;
          const to = r1 * 8 + ff;
          if (B[to] && colorOf(B[to]) === them) push(to);
          else if (to === pos.ep) add(i, to, { flag: 'e', captured: us === 'w' ? 'p' : 'P' });
        }
      } else if (t === 'n' || t === 'k') {
        for (const [dr, df] of (t === 'n' ? N_OFF : K_OFF)) {
          const rr = r + dr, ff = f + df;
          if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
          const to = rr * 8 + ff;
          if (!B[to] || colorOf(B[to]) === them) add(i, to);
        }
        if (t === 'k') {
          const home = us === 'w' ? 60 : 4;
          if (i === home && !attacked(pos, i, them)) {
            const K = us === 'w' ? 'K' : 'k', Q = us === 'w' ? 'Q' : 'q';
            if (pos.castling.includes(K) && !B[i + 1] && !B[i + 2] && B[i + 3] && B[i + 3].toLowerCase() === 'r' &&
                !attacked(pos, i + 1, them) && !attacked(pos, i + 2, them)) add(i, i + 2, { flag: 'k' });
            if (pos.castling.includes(Q) && !B[i - 1] && !B[i - 2] && !B[i - 3] && B[i - 4] && B[i - 4].toLowerCase() === 'r' &&
                !attacked(pos, i - 1, them) && !attacked(pos, i - 2, them)) add(i, i - 2, { flag: 'q' });
          }
        }
      } else {
        const dirs = t === 'b' ? B_DIR : t === 'r' ? R_DIR : B_DIR.concat(R_DIR);
        for (const [dr, df] of dirs) {
          let rr = r + dr, ff = f + df;
          while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
            const to = rr * 8 + ff;
            if (B[to]) { if (colorOf(B[to]) === them) add(i, to); break; }
            add(i, to);
            rr += dr; ff += df;
          }
        }
      }
    }
    return out;
  }

  function play(pos, m) {
    const B = pos.board.slice(), us = pos.turn;
    let cas = pos.castling;
    B[m.to] = m.promo ? (us === 'w' ? m.promo.toUpperCase() : m.promo) : B[m.from];
    B[m.from] = null;
    if (m.flag === 'e') B[m.to + (us === 'w' ? 8 : -8)] = null;
    if (m.flag === 'k') { B[m.to - 1] = B[m.to + 1]; B[m.to + 1] = null; }
    if (m.flag === 'q') { B[m.to + 1] = B[m.to - 2]; B[m.to - 2] = null; }
    const strip = chars => { for (const c of chars) cas = cas.replace(c, ''); };
    if (m.piece === 'K') strip('KQ');
    if (m.piece === 'k') strip('kq');
    for (const s of [m.from, m.to]) {
      if (s === 63) strip('K'); if (s === 56) strip('Q');
      if (s === 7) strip('k'); if (s === 0) strip('q');
    }
    return {
      board: B, turn: us === 'w' ? 'b' : 'w', castling: cas,
      ep: m.flag === 'd' ? (m.from + m.to) / 2 : -1,
      half: m.piece.toLowerCase() === 'p' || m.captured ? 0 : pos.half + 1,
      full: pos.full + (us === 'b' ? 1 : 0)
    };
  }

  function legal(pos) {
    return pseudo(pos).filter(m => !inCheck(play(pos, m), pos.turn));
  }

  function san(pos, m, all) {
    let s;
    if (m.flag === 'k') s = 'O-O';
    else if (m.flag === 'q') s = 'O-O-O';
    else {
      const t = m.piece.toLowerCase();
      const cap = !!m.captured;
      if (t === 'p') {
        s = (cap ? FILES[m.from & 7] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
      } else {
        const others = (all || legal(pos)).filter(o => o !== m && o.to === m.to && o.piece === m.piece && o.from !== m.from);
        let dis = '';
        if (others.length) {
          const sameFile = others.some(o => (o.from & 7) === (m.from & 7));
          const sameRank = others.some(o => (o.from >> 3) === (m.from >> 3));
          if (!sameFile) dis = FILES[m.from & 7];
          else if (!sameRank) dis = String(8 - (m.from >> 3));
          else dis = sqName(m.from);
        }
        s = t.toUpperCase() + dis + (cap ? 'x' : '') + sqName(m.to);
      }
    }
    const next = play(pos, m);
    if (inCheck(next)) s += legal(next).length ? '+' : '#';
    return s;
  }

  const clean = s => String(s).replace(/[+#!?]+$/g, '').replace(/0/g, 'O').replace(/=/g, '').trim();

  function withSan(pos) {
    const all = legal(pos);
    for (const m of all) m.san = san(pos, m, all);
    return all;
  }

  function findSan(pos, text) {
    const want = clean(text);
    const all = withSan(pos);
    const exact = all.find(m => clean(m.san) === want);
    if (exact) return exact;
    // поблажливий розбір: зайві уточнення (Nef6), відсутній знак взяття тощо
    const r = want.replace(/x/g, '').match(/^([KQRBN])?([a-h])?([1-8])?([a-h][1-8])([QRBN])?$/);
    if (!r) return null;
    const P = (r[1] || 'P').toLowerCase();
    const c = all.filter(m => m.piece.toLowerCase() === P && sqName(m.to) === r[4] &&
      (!r[2] || sqName(m.from)[0] === r[2]) && (!r[3] || sqName(m.from)[1] === r[3]) &&
      (m.promo || '') === (r[5] || '').toLowerCase());
    return c.length === 1 ? c[0] : null;
  }

  function stripVariations(s) {
    let out = '', d = 0;
    for (const ch of s) { if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); else if (!d) out += ch; }
    return out;
  }

  /* Розбір PGN-файлу: повертає [{h: заголовки, sans: ходи головної лінії, broken: true якщо запис обірвався}] */
  function parsePGN(text) {
    const raw = [];
    let cur = null, inMoves = false;
    for (const line of String(text).split(/\r?\n/)) {
      const t = line.trim();
      const hm = t.match(/^\[(\w+)\s+"(.*)"\]\s*$/);
      if (hm) {
        if (!cur || inMoves) { cur = { h: {}, mv: '' }; raw.push(cur); inMoves = false; }
        cur.h[hm[1]] = hm[2].replace(/\\"/g, '"');
      } else if (t && !t.startsWith('%')) {
        if (!cur) { cur = { h: {}, mv: '' }; raw.push(cur); }
        cur.mv += ' ' + t.replace(/;.*$/, '');
        inMoves = true;
      }
    }
    return raw.map(g => {
      const body = stripVariations(g.mv.replace(/\{[^}]*\}/g, ' '));
      let pos = load(g.h.FEN && g.h.SetUp === '1' ? g.h.FEN : START);
      const sans = [];
      let broken = false;
      for (const tok of parseMoves(body)) {
        if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) break;
        const m = findSan(pos, tok);
        if (!m) { broken = true; break; }
        sans.push(m.san); pos = play(pos, m);
      }
      return { h: g.h, sans, broken, custom: !!(g.h.FEN && g.h.SetUp === '1') };
    }).filter(g => g.sans.length || Object.keys(g.h).length);
  }

  function parseMoves(text) {
    return String(text)
      .replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\$\d+/g, ' ')
      .replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ')
      .split(/\s+/).filter(Boolean);
  }

  function perft(pos, d) {
    if (d === 0) return 1;
    let n = 0;
    for (const m of legal(pos)) n += d === 1 ? 1 : perft(play(pos, m), d - 1);
    return n;
  }

  const api = { START, load, fen, legal, withSan, play, san, findSan, inCheck, sqName, sqIdx, parseMoves, parsePGN, perft, clean, colorOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
