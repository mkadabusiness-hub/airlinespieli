// Airlinespieli – Kredit, Börsengang, Krisen, Zufall, Flugzeug-Registrierung
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Kredit: zinsfrei, aber begrenzt (Karriere) oder unbegrenzt (Sandbox) ----------
  const LOAN_WEEKS = 260; // Rückzahlung in 5 Jahren, feste Raten, keine Zinsen
  function creditLimit(s) {
    if (s.mode === 'sandbox' && !(s.bx && s.bx.capMode)) return Infinity; // Phase 4b: Konzern-Modus mit Kapitalbedarf
    const h = (s.hist || []).slice(-13), avg = h.length ? h.reduce((x, y) => x + y.profit, 0) / h.length : 0;
    return Math.max(50e6, 0.5 * (fleetValue(s) + portfolioValue(s) + Math.max(0, s.cash - (s.debt || 0))) + Math.max(0, avg) * 26);
  }
  const loanRate = s => (s.debt > 0 && s.mode !== 'sandbox') ? Math.min(s.debt, s.debtPay || s.debt / LOAN_WEEKS) : 0;

  // ---------- Börsengang ----------
  function valuation(s) {
    const h = s.hist.slice(-13);
    const avg = h.length ? h.reduce((x, y) => x + y.profit, 0) / h.length : 0;
    const assets = s.cash + fleetValue(s) + portfolioValue(s) - (s.debt || 0) - planLeft(s);
    return Math.max(50e6, assets * 0.7 + Math.max(0, avg) * 52 * 9 + s.routes.length * 2e6 + (s.rep - 50) * 2e6);
  }
  function ipoCheck(s) {
    const h = s.hist.slice(-13);
    const avg = h.length ? h.reduce((x, y) => x + y.profit, 0) / h.length : 0;
    const why = [];
    if (s.hist.length < 26) why.push(`mindestens 26 Wochen Geschichte (du hast ${s.hist.length})`);
    if (avg <= 0) why.push('Gewinn im Schnitt der letzten 13 Wochen');
    if (s.rep < 55) why.push(`Ruf mindestens 55 (du hast ${Math.round(s.rep)})`);
    return { ok: !why.length, why, avg };
  }

  // ---------- Krisen ----------
  const CRISIS_P = { off: 0, rare: 0.4, real: 1 };
  const AIRSPACE = [{ name: 'Levante', cc: ['JO', 'LB', 'IL'] }, { name: 'Kaukasus', cc: ['GE', 'AZ'] }, { name: 'Ostafrika', cc: ['ET', 'KE', 'UG', 'RW', 'TZ'] }, { name: 'Südasien', cc: ['PK', 'IN'] }];
  function crisisDemand(s, a, b) {
    let m = 1;
    const H = s.hubx && s.hubx[a], res = H && H.home ? HOME[H.home].crisis * clamp((H.loyal || 0) / HOME[H.home].u, 0, 1) : 0;
    for (const c of s.crises || []) {
      if (c.until < s.week) continue;
      if (c.type === 'pandemic') { const t = s.week - c.start; m *= t < 6 ? 0.25 : 0.25 + 0.75 * Math.min(1, (t - 6) / 30); }
      if (c.type === 'country' && (AP[a].cc === c.cc || AP[b].cc === c.cc)) m *= EFF.fund[c.cc] === 2 ? 0.65 : 0.5;
    }
    return m < 1 ? m + (1 - m) * res : m; // Heimatmarkt: Einheimische reisen in Krisen eher weiter
  }
  function crisisCap(s, rt) {
    let f = 1;
    for (const c of s.crises || []) {
      if (c.until < s.week) continue;
      if (c.type === 'airspace' && (c.cc.includes(AP[rt.a].cc) || c.cc.includes(AP[rt.b].cc))) f = 0;
      if (c.type === 'atc' && ETS.has(AP[rt.a].cc) && ETS.has(AP[rt.b].cc)) f *= 0.8;
    }
    return f;
  }
  function rollCrises(s, r, news) {
    s.crises = (s.crises || []).filter(c => c.until >= s.week);
    const k = CRISIS_P[(s.settings || {}).crises || 'rare'] || 0;
    if (!k) return;
    const has = t => s.crises.some(c => c.type === t);
    const add = (c, m) => { s.crises.push(Object.assign({ start: s.week }, c)); news.push({ t: 'bad', m, crisis: true }); };
    if (!has('oil') && r() < 0.006 * k) add({ type: 'oil', until: s.week + 10 + Math.floor(r() * 10) }, 'Krise: Ölpreisschock. Kerosin bleibt über Wochen deutlich teurer.');
    if (!has('airspace') && r() < 0.004 * k) { const z = AIRSPACE[Math.floor(r() * AIRSPACE.length)]; add({ type: 'airspace', cc: z.cc, name: z.name, until: s.week + 4 + Math.floor(r() * 8) }, `Krise: Luftraum ${z.name} gesperrt. Flüge dorthin fallen aus.`); }
    if (!has('pandemic') && r() < 0.0012 * k) add({ type: 'pandemic', until: s.week + 36 }, 'Krise: Pandemie. Die Nachfrage bricht für einige Wochen um drei Viertel ein und erholt sich danach langsam. Reduziere Flüge, um Kosten zu sparen.');
    if (!has('country') && r() < 0.01 * k) {
      const ccs = [...new Set(s.routes.flatMap(x => [AP[x.a].cc, AP[x.b].cc]))].filter(c => c !== 'CH');
      if (ccs.length) { const cc = ccs[Math.floor(r() * ccs.length)]; const ap = CODES.find(c => AP[c].cc === cc); add({ type: 'country', cc, until: s.week + 8 + Math.floor(r() * 8) }, `Krise: Politische Unruhen in ${AP[ap].city} und dem ganzen Land. Halb so viele Reisende dorthin.`); }
    }
    if (!has('atc') && r() < 0.015 * k) add({ type: 'atc', until: s.week }, 'Krise: Fluglotsenstreik in Europa. Diese Woche fallen 20 % der Europaflüge aus.');
  }

  // Einfacher, speicherbarer Zufall
  function rngFrom(seed) {
    let x = seed >>> 0 || 1;
    return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  }
  function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r()); }
  function regName(s, id) { return 'HB-' + String.fromCharCode(65 + (id * 7) % 26) + String.fromCharCode(65 + (id * 11 + 3) % 26) + String.fromCharCode(65 + (id * 5 + 9) % 26); }
  // Eindeutiges Kennzeichen: HB-ABC, bei Kollision das nächste freie
  function uniqueReg(s, id) {
    const used = new Set(s.fleet.map(a => a.reg));
    for (let k = 0; k < 17576; k++) {
      const n = (id * 7919 + k * 104729) % 17576;
      const r = 'HB-' + String.fromCharCode(65 + Math.floor(n / 676)) + String.fromCharCode(65 + Math.floor(n / 26) % 26) + String.fromCharCode(65 + n % 26);
      if (!used.has(r)) return r;
    }
    return regName(s, id);
  }
  function addAircraft(s, type, mode, j) {
    const t = AC[type];
    const ac = { id: s.nextId++, type, mode, cab: j && typeof j === 'object' ? j : defaultCab(type), age: /gebraucht/.test(type) ? 12 * 52 : 0, bh: 0, mnt: null, plan: null };
    ac.dDue = (Math.floor(ac.age / 312) + 1) * 312;
    ac.reg = uniqueReg(s, ac.id);
    s.fleet.push(ac);
    return ac;
  }
  const routeName = r => `${r.a}–${r.b}`;
  // Schneller Zugriff auf Flugzeuge per ID (wird neu gebaut, wenn sich die Flotte ändert)
  const fleetIdx = new WeakMap();
  function acById(s, id) {
    let m = fleetIdx.get(s.fleet);
    const lastAc = s.fleet[s.fleet.length - 1];
    // Neu aufbauen, wenn sich die Flotte geändert hat (auch wenn ein Probe-Flugzeug am Ende ausgetauscht wurde)
    if (!m || m.size !== s.fleet.length || m.lastAc !== lastAc) { m = new Map(s.fleet.map(a => [a.id, a])); m.lastAc = lastAc; fleetIdx.set(s.fleet, m); }
    let x = m.get(+id);
    if (!x && s.fleet.some(a => a.id === +id)) { m = new Map(s.fleet.map(a => [a.id, a])); fleetIdx.set(s.fleet, m); x = m.get(+id); }
    return x;
  }
