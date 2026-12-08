/* Власний векторний набір фігур (viewBox 0 0 45 45). F — заливка, S — контур, D — деталі. */
(function (root) {
  const P = {
    p: `<path d="M17.5 20.5c0 5.5-3.5 8.5-4.5 12.5h19c-1-4-4.5-7-4.5-12.5z" fill="F" stroke="S"/>
        <rect x="16.5" y="17.5" width="12" height="3.2" rx="1.6" fill="F" stroke="S"/>
        <circle cx="22.5" cy="12.5" r="4.8" fill="F" stroke="S"/>
        <rect x="11" y="33" width="23" height="5" rx="2" fill="F" stroke="S"/>`,
    r: `<path d="M14.5 31l.6-14h14.8l.6 14z" fill="F" stroke="S"/>
        <path d="M12 17v-6.5h3.8v2.8h4.5v-2.8h4.4v2.8h4.5v-2.8H33V17z" fill="F" stroke="S"/>
        <path d="M12 35l1.2-4h18.6l1.2 4z" fill="F" stroke="S"/>
        <rect x="9.5" y="35" width="26" height="4" rx="1.6" fill="F" stroke="S"/>
        <path d="M15.2 20h14.6M14.8 28h15.4" stroke="D" fill="none"/>`,
    n: `<path d="M13 36c0-6 2-9.5 5-12.5-2.5 1-5 1.9-7 2.2-2 .2-3.6-1-3.3-2.7.3-1.8 1.8-3.4 3.8-5.6 2.5-3 5-6.1 8-8.1L21 5l3.6 3.6c5.6 2 9.6 7.6 10 15.6.3 5-.6 8.5-.6 11.8z" fill="F" stroke="S"/>
        <path d="M24.6 8.6c3 3.2 5 7.2 5.4 12.5M27.5 9.8c2.6 3 4.3 6.8 4.7 11.5" stroke="D" fill="none"/>
        <circle cx="17.8" cy="13.6" r="1.25" fill="D" stroke="none"/>
        <circle cx="10.6" cy="21.6" r=".75" fill="D" stroke="none"/>
        <path d="M18 23.5c1.6-1.6 2.6-3.2 3-5" stroke="D" fill="none"/>
        <rect x="10.5" y="35.5" width="26" height="3.6" rx="1.6" fill="F" stroke="S"/>`,
    b: `<path d="M18 32l-1 3.2h11L27 32z" fill="F" stroke="S"/>
        <rect x="15.5" y="28.6" width="14" height="3.6" rx="1.6" fill="F" stroke="S"/>
        <path d="M22.5 9.5c-5.5 4.5-8 9.5-7 14.5.6 2.6 2.4 4.6 2.6 4.6h8.8c.2 0 2-2 2.6-4.6 1-5-1.5-10-7-14.5z" fill="F" stroke="S"/>
        <circle cx="22.5" cy="7.6" r="2.4" fill="F" stroke="S"/>
        <path d="M22.5 16.5v7M19 20h7" stroke="D" fill="none"/>
        <rect x="10" y="35.2" width="25" height="3.8" rx="1.6" fill="F" stroke="S"/>`,
    q: `<path d="M11.5 30L9 14.5l6.5 10L16 12l4.6 12.2L22.5 10.5l1.9 13.7L29 12l.5 12.5 6.5-10L33.5 30z" fill="F" stroke="S"/>
        <path d="M11.5 30c0 2 .9 3 .9 4.2h20.2c0-1.2.9-2.2.9-4.2z" fill="F" stroke="S"/>
        <path d="M12.6 32.2h19.8" stroke="D" fill="none"/>
        <g fill="F" stroke="S"><circle cx="9" cy="13.4" r="2.2"/><circle cx="16" cy="10.8" r="2.2"/><circle cx="22.5" cy="9.4" r="2.2"/><circle cx="29" cy="10.8" r="2.2"/><circle cx="36" cy="13.4" r="2.2"/></g>
        <rect x="10" y="34.2" width="25" height="4.6" rx="2" fill="F" stroke="S"/>`,
    k: `<path d="M22.5 3.8v7.4M19 7.2h7" stroke="S" stroke-width="2" fill="none"/>
        <path d="M12.3 33c-2.3-4.8-5.3-8-3.3-12.5 2-4 8-3.5 10.5-.5l3 4 3-4c2.5-3 8.5-3.5 10.5.5 2 4.5-1 7.7-3.3 12.5z" fill="F" stroke="S"/>
        <path d="M22.5 11.6c-2.5 0-3.6 2-3 4 .6 2 3 5.4 3 5.4s2.4-3.4 3-5.4c.6-2-.5-4-3-4z" fill="F" stroke="S"/>
        <path d="M13 29.4c6.4-2.6 12.6-2.6 19 0" stroke="D" fill="none"/>
        <rect x="11" y="33" width="23" height="5" rx="2" fill="F" stroke="S"/>`
  };
  const COLORS = { w: { F: '#fbfaf7', S: '#1d1b19', D: '#1d1b19' }, b: { F: '#2c2925', S: '#0f0e0d', D: '#ece6da' } };
  const cache = {};
  function svg(p) {
    if (cache[p]) return cache[p];
    const c = COLORS[p === p.toUpperCase() ? 'w' : 'b'];
    const body = P[p.toLowerCase()].replace(/="(F|S|D)"/g, (m, k) => `="${c[k]}"`);
    return (cache[p] = `<svg viewBox="0 0 45 45" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><g transform="translate(0 1)">${body}</g></svg>`);
  }
  const api = { svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pieces = api;
})(this);
