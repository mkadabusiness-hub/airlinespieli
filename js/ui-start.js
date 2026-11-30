// Airlinespieli – Oberfläche: Start
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Start ----------
  function start(data) {
    S = G.upgrade((data && data.state && (data.state.v === 1 || data.state.v === 2) && data.state) || load() || G.newGame('Alpine Sky'));
    if (data && data.view) view = data.view;
    render();
  }
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ state: S, view }));
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
  else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
