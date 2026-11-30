// Airlinespieli – Flotte und Spielstart: Sitze, Umläufe, Flugplan einer Route, neues Spiel, upgrade() alter Spielstände
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Flugzeuge und Flugplan ----------
  // Platzbedarf pro Sitz in Economy-Sitzen
  function space(t, c) { return c === 'Y' ? 1 : c === 'W' ? 1.3 : c === 'J' ? t.jf : t.jf * 1.8; }
  function defaultCab(type) { const t = AC[type]; return t.freighter ? { F: 0, J: 0, W: 0 } : { F: 0, J: t.jdef, W: t.wide ? Math.round(t.units * 0.06) : 0 }; }
  // Fracht im Bauch (Passagierflugzeuge) oder Nutzlast (Frachter) in Tonnen
  function bellyOf(type) { const t = AC[type]; return t.freighter ? t.payload : (t.belly || (t.wide ? 18 : 2)); }
  function seatsOf(ac) {
    const t = AC[ac.type], c = ac.cab || { F: 0, J: ac.j || 0, W: 0 };
    const Y = Math.max(0, Math.floor((t.units - c.F * space(t, 'F') - c.J * space(t, 'J') - c.W * space(t, 'W')) * (t.freighter ? 1 : mOfAc(ac).dens)));
    return { F: c.F, J: c.J, W: c.W, Y, f: c.F, j: c.J, w: c.W, y: Y, tot: c.F + c.J + c.W + Y };
  }
  function classSet(s, r) {
    const set = new Set();
    for (const id of r.ac || []) { const a = acById(s, id); if (!a) continue; const st = seatsOf(a); for (const c of CLS) if (st[c] > 0) set.add(c); }
    return set;
  }
  const priceOf = (r, c) => r['p' + c] != null ? r['p' + c] : 1;
  function blockHours(type, d) { return d / AC[type].speed + 0.5; }

  // Ein Umlauf: Abflug in a (Ortszeit a) → Ankunft b → Rückflug → Ankunft a
  function rotation(a, b, type, dep, week, m) {
    const d = dist(a, b), blk = blockHours(type, d), t = AC[type];
    const dz = tzOff(b, week) - tzOff(a, week);
    const arrB = dep + blk + dz;
    const turn = t.turn * (t.freighter ? 1 : (m || CURM).turn || 1);
    let depB = arrB + turn, wait = 0;
    if (inCurfew(b, depB)) { wait = mod24(curfewOf(b)[1] - mod24(depB)); depB += wait; }
    const arrA = depB + blk - dz;
    const problems = [];
    if (inCurfew(a, dep)) problems.push(`Abflug ${hm(dep)} in ${AP[a].city} fällt ins Nachtflugverbot`);
    if (inCurfew(b, arrB)) problems.push(`Landung ${hm(arrB)} in ${AP[b].city} fällt ins Nachtflugverbot`);
    if (inCurfew(a, arrA)) problems.push(`Rückkehr ${hm(arrA)} in ${AP[a].city} fällt ins Nachtflugverbot`);
    return { dep: mod24(dep), arrB: mod24(arrB), depB: mod24(depB), arrA: mod24(arrA), blk, wait, rt: 2 * blk + 2 * turn + wait, problems };
  }
  function acType(s, r) {
    const id = r.ac && r.ac.length ? r.ac[0] : null;
    const a = id != null ? acById(s, id) : null;
    return a ? a.type : 'A320neo';
  }
  // Tägliche Abflüge einer Route
  const schedCache = new Map();
  function sched(s, r, week) {
    const type = acType(s, r), wk = week || s.week;
    const key = `${mOfR(r).name}|${r.a}|${r.b}|${type}|${r.dep}|${r.freq}|${r.deps ? r.deps.join(',') : ''}|${r.fl ? flSig(r) : ''}|${tzOff(r.a, wk)}|${tzOff(r.b, wk)}`;
    const hit = schedCache.get(key); if (hit) return hit;
    const res = schedRaw(s, r, wk, type);
    if (schedCache.size > 5000) schedCache.clear();
    schedCache.set(key, res);
    return res;
  }
  // Eigene Abflugzeit für jeden Umlauf des Tages (sonst gleichmässig verteilt ab r.dep)
  function ownDeps(r, perDay) {
    return perDay > 1 && Array.isArray(r.deps) && r.deps.length === perDay && r.deps.every(Number.isFinite) ? r.deps.map(mod24) : null;
  }
  function schedRaw(s, r, week, type) {
    const fl = r.fl && r.fl.length ? r.fl : null; // Phase 2b: Wunschflüge (flugplan.js)
    const perDay = fl ? fl.length : Math.max(1, Math.ceil((r.freq || 1) / 7));
    const spacing = perDay > 1 ? 15 / perDay : 0;
    const own = fl ? fl.map(f => mod24(f.dep)) : ownDeps(r, perDay);
    const legs = [], problems = [];
    for (let k = 0; k < perDay; k++) {
      const rot = rotation(r.a, r.b, type, own ? own[k] : mod24(r.dep + k * spacing), week || s.week, mOfR(r));
      legs.push(rot);
      for (const p of rot.problems) if (!problems.includes(p)) problems.push(p);
    }
    return { type, perDay, legs, problems, perLeg: (r.freq || 1) / perDay };
  }
  function routeRt(s, r, type) {
    return Math.max(...sched(s, r).legs.map(l => rotation(r.a, r.b, type, l.dep, s.week, mOfR(r)).rt));
  }

  // ---------- Neues Spiel ----------
  function emptySlots() { return { M: 0, T: 0, A: 0, N: 0 }; }
  function newGame(name, opt) {
    const s = {
      v: 4, name: name || 'Alpine Sky', hub: 'ZRH', week: 1, startYear: 2027,
      cash: 150e6, rep: 50,
      fleet: [], nextId: 1,
      routes: [], nextRoute: 1,
      bases: { ZRH: { opened: 1 } },
      slots: { ZRH: { M: 25, T: 30, A: 25, N: 0 } }, slotIdle: {},
      fuel: { stock: 2000, avg: 780, tank: 6000 },
      co2: { stock: 3000, avg: 85 },
      market: { fuel: 780, co2: 85, fuelHist: [780], co2Hist: [85] },
      slotMarket: {},
      cmp: {}, cmpOut: {}, cmpStat: {}, compExtra: {},
      events: [], log: [], hist: [], last: null, over: false,
      staff: newStaff(), stocks: initStocks(), port: {}, divs: 0, debt: 0, debtPay: 0, mode: 'sandbox', quotesAsOf: STOCKS.asof, funds: {}, fundIdx: {}, fundDivs: 0,
      auto: { fuel: false, fuelMax: 760, co2: false, co2Max: 85 },
      infra: {}, projects: [], ownAirports: {}, nextProject: 1,
      settings: { crises: 'rare' }, campaigns: [], awareness: {}, sponsors: [], service: { F: 'std', J: 'std', W: 'std', Y: 'std' }, anc: defaultAnc(), rm: { sys: 'none', ob: 0 }, model: 'network', lux: { projects: [], prestige: 0, next: 1 }, tour: { on: false, margin: 0.15 }, ffp: { on: false, card: false, members: 0 }, ipo: null, crises: [],
    };
    resetCustom();
    applyInfra(s);
    addAircraft(s, 'A320neo', 'lease');
    addAircraft(s, 'A320neo', 'lease');
    refreshSlotMarket(s, rngFrom(7));
    s.log.unshift({ w: 1, t: 'info', m: `${s.name} ist gegründet. Basis Zürich mit 80 Slots pro Woche, zwei geleaste A320neo.` });
    syncModel(s);
    bxInit(s); s.vt = { app: 0, gds: 'voll', ota: 'gelistet', corp: 0 }; s.portal = null; cgInit(s); s.v = SAVE_V;
    Object.assign(s.settings, { tax: 'on', rules: 'on', diff: 'entspannt', req: 'normal', reqLine: 'normal', reqAuto: false, hostile: 'on' });
    s.seat = { code: 'ZRH', move: null, q: 0, lq: 0, paid: 0, hist: [] };
    if (opt && opt.holding) { // Konzern mit leerer Holding: keine Flugzeuge, die Airline ist eine leere Hülle
      s.fleet = []; s.holdingStart = true; konzInit(s); s.konzern.name = (name || 'Airlinespieli') + ' Holding';
      s.log = [{ w: 1, t: 'info', m: `${s.konzern.name} ist gegründet: 150 Mio. Startkapital, noch keine Flugzeuge. Baue den Konzern auf (Konzern → Flughäfen, Hotels, Weitere Töchter) oder starte die Airline unter Flotte.` }];
    }
    return s;
  }
  function newStaff() {
    const o = {};
    for (const k in STAFF) o[k] = { head: 0, wage: 1, sat: 62, target: 62 };
    return o;
  }
  // Ältere Spielstände auf den neuen Stand bringen
  function upgrade(s) {
    if (!s.staff) s.staff = newStaff();
    { // doppelte Kennzeichen aus älteren Versionen bereinigen
      const seen = new Set();
      for (const a of s.fleet) { if (seen.has(a.reg)) { a.reg = null; a.reg = uniqueReg(s, a.id); } seen.add(a.reg); }
    }
    if (!s.anc) s.anc = defaultAnc();
    if (!s.rm) s.rm = { sys: 'none', ob: 0 };
    if (!s.model) s.model = 'network';
    if (!s.lux) s.lux = { projects: [], prestige: 0, next: 1 };
    if (!s.hubx) s.hubx = {};
    if (!s.tour) s.tour = { on: false, margin: 0.15 };
    if (!s.ffp) s.ffp = { on: false, card: false, members: 0 };
    if (!s.funds) s.funds = {};
    if (!s.fundIdx) s.fundIdx = {};
    if (s.fundDivs == null) s.fundDivs = 0;
    syncModel(s);
    delete s.ancSig;
    for (const k in ANC) if (!s.anc[k]) s.anc[k] = { on: false, price: ANC[k].def };
    if (!s.stocks) s.stocks = initStocks();
    for (const st of STOCKS.list) if (!s.stocks[st.id]) s.stocks[st.id] = { p: st.price, hist: [st.price] };
    if (!s.port) s.port = {};
    if (s.divs == null) s.divs = 0;
    if (s.debt == null) s.debt = 0;
    // Kredit ohne Limit und ohne Rückzahlung (nur das Szenario «Neustart nach dem Grounding» hat ein Limit)
    if (!(s.scen && s.scen.id === 'swiss' && s.scen.state === 'run')) s.mode = 'sandbox';
    if (!s.auto) s.auto = { fuel: false, fuelMax: 760, co2: false, co2Max: 85 };
    if (!s.quotesAsOf) s.quotesAsOf = STOCKS.asof;
    if (!s.infra) { s.infra = {}; s.projects = []; s.ownAirports = {}; s.nextProject = 1; }
    for (const a of s.fleet) if (!a.cab) { a.cab = { F: 0, J: a.j != null ? a.j : AC[a.type].jdef, W: 0 }; delete a.j; }
    for (const r of s.routes) { if (r.pW == null) r.pW = 1; if (r.pF == null) r.pF = 1; }
    if (s.alliance === undefined) s.alliance = null;
    if (!s.settings) s.settings = { crises: 'rare' };
    if (!s.campaigns) { s.campaigns = []; s.awareness = {}; s.sponsors = []; s.service = { F: 'std', J: 'std', W: 'std', Y: 'std' }; s.ipo = null; s.crises = []; }
    for (const a of s.fleet) { if (a.bh == null) a.bh = Math.round((a.age || 0) * 60); if (a.mnt === undefined) a.mnt = null; if (a.dDue == null) a.dDue = (Math.floor((a.age || 0) / 312) + 1) * 312; }
    for (const r of s.routes) if (r.pC == null) r.pC = 1;
    if (!s.probSeen) s.probSeen = {}; // Wochen-Rückblick: schon gemeldete ernste Probleme
    if (s.routes.some(r => !Array.isArray(r.plan))) rebuildPlans(s);
    resetCustom();
    for (const c in s.ownAirports) if (s.ownAirports[c].done) registerAirport(s.ownAirports[c]);
    applyInfra(s);
    if (s.v === 1) {
      const hub = s.hub || 'ZRH';
      s.bases = { [hub]: { opened: 1 } };
      for (const r of s.routes) { r.a = hub; r.b = r.dest; delete r.dest; r.dep = 7 + (r.id % 5) * 1.5; }
      const sl = {};
      for (const c in s.slots) {
        const n = s.slots[c];
        if (typeof n === 'number') { const m = Math.round(n * 0.3), t = Math.round(n * 0.4); sl[c] = { M: m, T: t, A: n - m - t, N: 0 }; } else sl[c] = n;
      }
      s.slots = sl; s.slotIdle = {};
      s.cmp = {}; s.cmpOut = {}; s.cmpStat = {}; delete s.compPrice;
      s.compExtra = s.compExtra || {};
      s.v = 2;
      refreshSlotMarket(s, rngFrom(s.week * 13));
      // Slots für bestehende Routen nachrüsten, damit nichts wegfällt
      for (const r of s.routes) {
        const need = slotNeeds(s, r);
        for (const c in need) for (const w in need[c]) {
          const own = (s.slots[c] = s.slots[c] || emptySlots());
          const used = slotsUsedWin(s, c, w, null);
          if (used > own[w]) own[w] = used;
        }
      }
      s.log.unshift({ w: s.week, t: 'info', m: 'Neue Routenlogik: Flugplan mit Abflugzeiten, Slots nach Tageszeit, Konkurrenz pro Airline. Prüfe die Abflugzeiten deiner Routen.' });
    }
    konzInit(s); if ((s.v || 2) < 3) s.v = 3; // Phase 3: Konzern mit Töchtern
    // Phase 3b: Marken (s.brands), Beteiligungen (s.stakes), Joint Ventures (s.jv) sind optional und fehlen in alten Ständen
    if (s.brands) { s.brands = s.brands.filter(b => b && b.id); for (const b of s.brands) b.bases = (b.bases || []).filter(c => s.bases[c]); }
    for (const a of s.fleet) if (a.brand && !(s.brands || []).some(b => b.id === a.brand)) delete a.brand;
    for (const r of s.routes) if (r.brand && !(s.brands || []).some(b => b.id === r.brand)) delete r.brand;
    syncModel(s); if (s.v < 4) s.v = 4;
    bxInit(s); if (s.v < 5) s.v = 5;
    if (!s.vt) s.vt = { app: 0, gds: 'voll', ota: 'gelistet', corp: 0 }; if (s.portal === undefined) s.portal = null; if (s.v < 6) s.v = 6; // Phase 5a: Vertrieb, Reiseportal
    if (s.v < 7) s.v = 7;
    cgInit(s); if (s.v < 8) s.v = 8;
    if (s.v < 9) s.v = 9;
    if (s.v < 10) { // Phase 5 und 8: Konzernsitz und Einstellungen; Steuern in alten Ständen zuerst aus
      s.settings = Object.assign({ tax: 'off', rules: 'on', diff: 'entspannt', req: 'normal', reqLine: 'normal', reqAuto: false, hostile: 'on' }, s.settings || {});
      if (!s.seat) s.seat = { code: 'ZRH', move: null, q: 0, lq: 0, paid: 0, hist: [] };
      (s.log = s.log || []).unshift({ w: s.week, t: 'info', m: 'Neu: Konzernsitz mit Steuern (in diesem Spielstand aus, einschaltbar unter Konzern → Konzernsitz), Flughafen-Betreiber, Hotelkette, Leasing, Bodenabfertigung.' });
      s.v = 10;
    }
    if (s.v < 11) { fpConvert(s); s.v = 11; } // Nachtrag 3: Strecke zuerst, Flugzeuge folgen (flugplan.js)
    if (s.v < 12) { fpBases(s); s.v = 12; } privInit(s); // Nachtrag 4 D/E: Privatvermögen und C-Level (Felder entstehen auch bei Gebrauch) // Nachtrag 4 A: Flugzeuge sind ein Pool pro Basis (a.base statt r.pool)
    // Nachtrag 4 F: kein Konkurs mehr. Früher pleite gegangene Stände laufen mit zinslosem Kredit weiter
    if (s.over) {
      s.over = false; const need = Math.ceil(Math.max(0, -s.cash) / 1e7) * 1e7; if (need) A_.borrow(s, need);
      s.log.unshift({ w: s.week, t: 'info', m: 'Weiter geht’s: Einen Konkurs gibt es nicht mehr. Die Bank hat einen zinslosen Kredit gegeben.' });
    }
    for (const n in s.stakes || {}) if (s.stakes[n].bust) delete s.stakes[n]; // alte «pleite» Beteiligungen ausbuchen
    // Phase 2b: r.fl, r.mx entstehen bei Gebrauch // Phase 6: Fracht (s.cargo), Tochter cargo // Phase 5b: Katalog, Anfragen, Störungen (Felder entstehen bei Gebrauch, tourInit) // Phase 4: Börse (s.bx), Fundamentaldaten in s.stocks[id].f
    return s;
  }
