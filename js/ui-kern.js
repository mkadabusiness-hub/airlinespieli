// Airlinespieli – Oberfläche: Zustand, Speichern, Grundgerüst, Bausteine
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  const G = window.Game; // AP, AC, fmt, money kommen direkt aus der Spiellogik
  const KEY = 'alpenhub-save-v1';
  let S = null;
  let view = 'home';
  let region = 'world';
  let sheetFn = null;      // Funktion, die den Inhalt des offenen Fensters zeichnet
  let draft = {};          // Eingaben im offenen Fenster
  let confirmKey = null;   // zweistufige Bestätigung
  let filterText = '';
  let makerFilter = 'Airbus';
  let marketTab = 'fuel';
  let routeSort = 'profit';
  let destFrom = null;
  let infraQ = '';
  let fleetTab = 'list';
  // Bereiche mit Unterreitern
  const GROUPS = {
    home: { label: 'Start', tabs: [['home', 'Übersicht'], ['map', 'Karte']] },
    konzern: { label: 'Konzern', tabs: [['konzern', 'Cockpit'], ['apops', 'Flughäfen'], ['hotels', 'Hotels'], ['toechter', 'Weitere Töchter'], ['sitz', 'Sitz & Regeln'], ['privat', 'Privat & Führung']] },
    routes: { label: 'Routen', tabs: [['flugplan', 'Flugplan (planen)'], ['routes', 'Strecken'], ['cargo', 'Fracht']] },
    fleet: { label: 'Flotte & Personal', tabs: [['fleet', 'Flotte'], ['staff', 'Personal']] },
    marketing: { label: 'Marketing & Vertrieb', tabs: [['marketing', 'Werbung & Service'], ['vertrieb', 'Vertrieb'], ['portal', 'Reiseportal'], ['tour', 'Reiseveranstalter']] },
    market: { label: 'Markt', tabs: [['market', 'Kerosin & Slots'], ['boerse', 'Börse'], ['depot', 'Depot & Aufträge'], ['hedge', 'Absicherung']] },
    money: { label: 'Finanzen', tabs: [['money', 'Übersicht'], ['berichte', 'Berichte']] },
    basis: { label: 'Basis & Land', tabs: [['hub', 'Drehkreuz & Heimat'], ['infra', 'Ausbau'], ['premium', 'Premium'], ['funds', 'Länderfonds']] },
  };
  const groupOf = v => Object.keys(GROUPS).find(g => GROUPS[g].tabs.some(t => t[0] === v)) || v;
  const lastSub = {};
  let mkCity = null, mkLvl = 'M', mkWeeks = 8;
  let autoOn = false, autoT = null, autoSpeed = 2;
  const SPEEDS = { 1: 3000, 2: 1500, 3: 600 };

  const $ = sel => document.querySelector(sel);
  // «$5 Mio.» am Satzende ergibt sonst «Mio..»
  const tidy = h => String(h).replace(/(Mio|Mrd|Bio)\.\./g, '$1.');
  const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // fmt und money: siehe js/kern.js
  const pct = x => Math.round(x * 100) + ' %';

  // ---------- Speichern ----------
  const clean = (k, v) => k === '_sc' ? undefined : v;
  // Speichern: vorher Standard-Einträge entfernen (spart rund drei Viertel), Fehler einmal pro Sitzung melden
  let saveWarned = false;
  function save() {
    try { G.compact(S); localStorage.setItem(KEY, JSON.stringify(S, clean)); }
    catch (e) {
      if (!saveWarned) { saveWarned = true; setTimeout(() => toast('Speichern im Browser fehlgeschlagen (Speicher voll oder gesperrt). Sichere deinen Spielstand-Code unter Finanzen.', true), 50); }
    }
  }
  function load() {
    let t = null;
    try { t = localStorage.getItem(KEY); if (t) { const s = JSON.parse(t); if (s && (s.v >= 1 && s.v <= G.SAVE_V)) return G.upgrade(s); } }
    catch (e) {
      // Beschädigten Spielstand nicht stillschweigend überschreiben: Kopie aufbewahren
      try { if (t) localStorage.setItem(KEY + '-defekt', t); } catch (x) { }
      setTimeout(() => toast('Der gespeicherte Spielstand war beschädigt. Eine Kopie liegt im Browser unter «alpenhub-save-v1-defekt».', true), 300);
    }
    return null;
  }

  // ---------- Grundgerüst ----------
  function toast(msg, bad) {
    const t = $('#toast');
    t.textContent = tidy(msg); t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, Math.max(2600, Math.min(9000, String(msg).length * 45)));
  }
  function result(r, after) {
    toast(r.msg, !r.ok);
    if (r.ok) { save(); if (after) after(r); render(); }
    return r.ok;
  }

  function renderTop() {
    $('#airline').textContent = S.name;
    $('#week').textContent = G.weekLabel(S);
    $('#cash').textContent = money(S.cash);
    $('#cash').className = 'num' + (S.cash < 0 ? ' neg' : '');
    if ($('#priv')) $('#priv').textContent = money(G.netWorth(S));
    $('#rep').textContent = Math.round(S.rep);
    $('#repbar').style.width = Math.round(S.rep) + '%';
    document.querySelectorAll('.nav button').forEach(b => b.setAttribute('aria-current', b.dataset.view === groupOf(view) ? 'page' : 'false'));
    $('#simbar').hidden = false;
    const ab = $('#autobtn'); if (ab) { ab.textContent = autoOn ? '❚❚ Pause' : '▶ Auto'; ab.classList.toggle('on', autoOn); }
    document.querySelectorAll('[data-a="speed"]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === autoSpeed ? 'true' : 'false'));
  }
  function render() {
    renderTop();
    const v = { berichte: vBerichte, privat: vPrivat, home: vHome, map: vMap, routes: vRoutes, fleet: vFleet, staff: vStaff, infra: vInfra, alliance: vAlliance, market: vMarket, marketing: vMarketing, premium: vPremium, hub: vHub, funds: vFunds, money: vMoney, konzern: vKonzern, boerse: vBoerse, depot: vDepot, hedge: vHedge, vertrieb: vVertrieb, portal: vPortal, tour: vTour, cargo: vCargo, flugplan: vFlugplan, apops: vApops, hotels: vHotels, toechter: vToechter, sitz: vSitz }[view];
    const ae = document.activeElement;
    // Im Auto-Modus nicht neu zeichnen, während du etwas eintippst
    if (!(autoOn && ae && ae.closest && ae.closest('#view') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName))) $('#view').innerHTML = tidy(subNav() + v());
    if (sheetFn) $('#sheetbody').innerHTML = sheetFn();
  }
  function subNav() {
    const g = groupOf(view); if (!GROUPS[g]) return '';
    lastSub[g] = view;
    return `<div class="subnav" role="tablist" aria-label="${esc(GROUPS[g].label)}">${GROUPS[g].tabs.map(([k, l]) => `<button data-a="go" data-v="${k}" role="tab" aria-selected="${k === view}">${l}</button>`).join('')}</div>`;
  }
  function openSheet(fn) { sheetFn = () => tidy(fn()); confirmKey = null; $('#sheet').hidden = false; $('#sheetbody').innerHTML = sheetFn(); $('#sheetbody').scrollTop = 0; }
  function closeSheet() { sheetFn = null; draft = {}; confirmKey = null; $('#sheet').hidden = true; }

  // ---------- Bausteine ----------
  const chipComp = lvl => `<span class="chip c${lvl.lvl}">${esc(lvl.label)}</span>`;
  function chipSlot(code) {
    const l = AP[code].slot;
    const t = ['Slots frei', 'Slots begrenzt', 'Slots knapp', 'Slots sehr knapp'][l];
    return `<span class="chip s${l}">${t}</span>`;
  }
  function bars(vals, opts) {
    opts = opts || {};
    const W = 320, H = opts.h || 96, n = vals.length;
    if (!n) return `<p class="empty">Noch keine Daten. Simuliere eine Woche.</p>`;
    const max = Math.max(1, ...vals.map(Math.abs));
    const hasNeg = vals.some(v => v < 0), hasPos = vals.some(v => v > 0);
    const zero = hasNeg && hasPos ? H / 2 : hasNeg ? 4 : H - 4;
    const scale = (hasNeg && hasPos ? H / 2 - 6 : H - 10) / max;
    const bw = W / Math.max(n, 12);
    let g = `<line x1="0" x2="${W}" y1="${zero}" y2="${zero}" class="axis"/>`;
    vals.forEach((v, i) => {
      const h = Math.max(1, Math.abs(v) * scale);
      const y = v >= 0 ? zero - h : zero;
      g += `<rect x="${(i * bw + bw * 0.15).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${h.toFixed(1)}" class="${v >= 0 ? 'pos' : 'negb'}${i === n - 1 ? ' last' : ''}"/>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(opts.label || 'Verlauf')}">${g}</svg>`;
  }
  function line(vals, opts) {
    opts = opts || {};
    const W = 320, H = 90, n = vals.length;
    if (n < 2) return `<p class="empty">Der Verlauf erscheint nach der ersten Woche.</p>`;
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    const x = i => (i / (n - 1)) * (W - 8) + 4, y = v => H - 12 - ((v - lo) / span) * (H - 24);
    const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const area = `M${x(0)},${H - 4} L${pts.replace(/ /g, ' L')} L${x(n - 1)},${H - 4}Z`;
    return `<div class="linewrap"><svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(opts.label || 'Preisverlauf')}">
      <path d="${area}" class="area"/><polyline points="${pts}" class="ln"/>
      <circle cx="${x(n - 1)}" cy="${y(vals[n - 1])}" r="3.5" class="dot"/></svg>
      <div class="lohi"><span>max ${fmt(hi)}</span><span>min ${fmt(lo)}</span></div></div>`;
  }
  function meter(v, max, cls) {
    const p = Math.max(0, Math.min(1, max ? v / max : 0));
    return `<span class="meter ${cls || ''}"><i style="width:${(p * 100).toFixed(1)}%"></i></span>`;
  }
  function cabTxt(st) { if (!st.tot) return 'Frachter'; return [st.F ? `${st.F} F` : '', `${st.J} J`, st.W ? `${st.W} W` : '', `${st.Y} Y`].filter(Boolean).join(' · '); }
  const CLS_ORDER = ['F', 'J', 'W', 'Y'];
  function priceSliders(a, classes) {
    return CLS_ORDER.filter(c => classes.includes(c)).map(c => slider('p' + c, `Preis ${G.CLS_NAME[c]}`, draft['p' + c] || 100, 50, 200, 5, v => `${v} % · $${fmt(a.fares[c] * v / 100)}`)).join('');
  }
  const hypoPrices = () => ({ pY: (draft.pY || 100) / 100, pJ: (draft.pJ || 100) / 100, pW: (draft.pW || 100) / 100, pF: (draft.pF || 100) / 100, pC: (draft.pC || 100) / 100 });
  function lfClass(lf) { return lf >= 0.8 ? 'good' : lf >= 0.6 ? 'warn' : 'bad'; }
