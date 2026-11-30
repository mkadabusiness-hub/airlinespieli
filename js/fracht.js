// Airlinespieli – Phase 6: Cargo in die Tiefe
// Frachtarten (Standard, Express, Pharma, E-Commerce, Gefahrgut, Tiere, Übergross) mit Preis, Bedingung und Risiko.
// Jede Richtung einzeln (Asien→Europa voll, zurück halb leer), Q4-Spitze, Spotmarkt-Index, Verträge mit Spediteuren
// (feste Tonnen zum Garantiepreis, Strafe bei Nichterfüllung), Frachtterminal und Cargo-Hub, Ereignisse als Karten.
// Zustand: s.cargo (spot, rel, certs, term, acc, ctr, offers, pend, wait, last, hist, log). Tochter «cargo» in konzern.js.
'use strict';

  const CG = {
    kinds: {
      std: { name: 'Standard', share: 0.50, y: 1.0, h: 0, info: 'Stückgut, Maschinenteile, Textilien. Keine Bedingungen.' },
      exp: { name: 'Express', share: 0.10, y: 1.7, h: 15, minF: 7, info: 'Termingebunden. Nur auf Strecken mit mindestens 7 Flügen pro Woche.' },
      ecom: { name: 'E-Commerce', share: 0.18, y: 0.8, h: 0, q4: 1.6, info: 'Pakete aus Onlineshops: tiefer Preis, viel Volumen, starke Spitze vor Weihnachten.' },
      pharma: { name: 'Pharma', share: 0.06, y: 2.6, h: 140, cert: 'gdp', term: 1, risk: 0.012, claim: 6000, info: 'Impfstoffe und Medikamente bei 2–8 °C. GDP-Zertifikat und Kühlraum im eigenen Frachtterminal nötig. Kühlkette reisst: teurer Schaden.' },
      dg: { name: 'Gefahrgut', share: 0.08, y: 1.5, h: 60, cert: 'dgr', risk: 0.006, claim: 4000, fine: 250000, info: 'Batterien, Chemikalien. Schulung nötig. Zwischenfall: Busse und Ruf.' },
      ani: { name: 'Lebende Tiere', share: 0.03, y: 2.0, h: 160, cert: 'lar', risk: 0.01, claim: 5000, info: 'Pferde, Zuchttiere, Haustiere. Tierpfleger-Schulung nötig. Tote Tiere schaden dem Ruf.' },
      big: { name: 'Übergrosse Teile', share: 0.05, y: 1.9, h: 80, fr: true, info: 'Triebwerke, Maschinen, Rotorblätter. Passt nur ins Hauptdeck eines Frachters.' },
    },
    certs: {
      gdp: { name: 'GDP-Zertifikat (Pharma)', cost: 400000, wk: 8000, weeks: 8 },
      dgr: { name: 'Gefahrgut-Schulung (DGR)', cost: 150000, wk: 3000, weeks: 4 },
      lar: { name: 'Tiertransport (LAR)', cost: 120000, wk: 2500, weeks: 4 },
    },
    term: [
      { name: 'Fremde Abfertigung', capex: 0, wk: 0, h: 90, cap: Infinity, hub: 0, weeks: 0, info: 'Ein Dienstleister fertigt deine Fracht ab: $90 pro Tonne, keine Kühlräume.' },
      { name: 'Eigenes Frachtterminal', capex: 25e6, wk: 40000, h: 65, cap: 1500, hub: 0, weeks: 20, info: 'Abfertigung $65 pro Tonne an deinem Drehkreuz, Kühlraum für Pharma. Kapazität 1500 t pro Woche.' },
      { name: 'Cargo-Hub', capex: 80e6, wk: 110000, h: 50, cap: 5000, hub: 0.15, weeks: 30, info: 'Umsteigefracht: +15 % Frachtmarkt auf allen Strecken ab dem Drehkreuz. $50 pro Tonne, 5000 t pro Woche.' },
      { name: 'Grosser Cargo-Hub', capex: 200e6, wk: 240000, h: 40, cap: 15000, hub: 0.30, weeks: 40, info: '+30 % Frachtmarkt ab dem Drehkreuz, $40 pro Tonne, 15 000 t pro Woche.' },
    ],
    rent: 0.55,        // Cargo zahlt der Airline diesen Anteil des Frachtumsatzes für den Frachtraum
    maxCt: 0.7,        // höchstens so viel der Kapazität einer Richtung unter Vertrag
    every: 4,          // neue Vertragsangebote alle 4 Wochen
    fw: [
      { name: 'Alpina Spedition', kinds: ['std', 'exp', 'dg'] },
      { name: 'Rheinhafen Logistik', kinds: ['std', 'big', 'dg'] },
      { name: 'Nordsee Freight', kinds: ['std', 'ecom'] },
      { name: 'Gulf Star Cargo', kinds: ['std', 'exp', 'ani'] },
      { name: 'Pacific Bridge Forwarding', kinds: ['std', 'ecom', 'exp'] },
      { name: 'MediCool Logistics', kinds: ['pharma'] },
      { name: 'ShopStream Fulfilment', kinds: ['ecom'] },
      { name: 'Atlas Projektlogistik', kinds: ['big', 'std'] },
    ],
    pGross: 0.07, pZoll: 0.04, pHilfe: 0.025,
  };
  const CG_KEYS = Object.keys(CG.kinds);
  const CG_ORDER = CG_KEYS.slice().sort((x, y) => CG.kinds[y].y - CG.kinds[x].y); // knapper Platz: teure Ware zuerst

  // ---------- Richtungen und Saison ----------
  const ME_CC = new Set(['AE', 'QA', 'SA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IL', 'IR', 'IQ', 'YE', 'SY']);
  function cgReg(c) {
    const A = AP[c]; if (!A) return 'eu';
    if (A.cont === 'AS') return ME_CC.has(A.cc) ? 'me' : 'as';
    return { EU: 'eu', NA: 'na', SA: 'sa', AF: 'af', OC: 'oc' }[A.cont] || 'eu';
  }
  const REG_NAME = { eu: 'Europa', as: 'Asien', me: 'Nahost', na: 'Nordamerika', sa: 'Südamerika', af: 'Afrika', oc: 'Ozeanien' };
  // Anteil der Fracht eines Paars, der in Richtung von → nach fliesst
  const FLOW = { 'as>eu': 0.65, 'as>na': 0.68, 'as>me': 0.6, 'as>af': 0.65, 'as>sa': 0.6, 'as>oc': 0.55, 'eu>na': 0.55, 'eu>me': 0.6, 'eu>af': 0.58, 'eu>sa': 0.55, 'eu>oc': 0.55, 'sa>na': 0.6, 'na>me': 0.6, 'na>af': 0.6, 'na>oc': 0.55, 'me>af': 0.6 };
  function dirF(a, b) {
    const x = cgReg(a), y = cgReg(b); if (x === y) return 1;
    const f = FLOW[x + '>' + y]; if (f != null) return 2 * f;
    const g = FLOW[y + '>' + x]; return g != null ? 2 * (1 - g) : 1;
  }
  const cgWy = w => ((((w - 1) % 52) + 52) % 52) + 1;
  const cgSeason = w => { const wy = cgWy(w); return wy >= 40 && wy <= 50 ? 1.22 : wy >= 51 ? 1.05 : wy <= 6 ? 0.86 : 1; };
  const ecomQ4 = w => { const wy = cgWy(w); return wy >= 44 && wy <= 51 ? CG.kinds.ecom.q4 : 1; };

  // ---------- Zustand ----------
  function cgInit(s) {
    const C = s.cargo || (s.cargo = {});
    if (C.spot == null) C.spot = 1;
    if (C.rel == null) C.rel = 70;
    if (!C.certs) C.certs = {};
    if (!C.term) C.term = { lvl: 0, build: null };
    if (!C.acc) C.acc = {};
    for (const k of CG_KEYS) if (C.acc[k] == null) C.acc[k] = true;
    if (!C.ctr) C.ctr = [];
    if (!C.offers) C.offers = [];
    if (!C.pend) C.pend = [];
    if (!C.wait) C.wait = [];
    if (C.next == null) C.next = (s.week || 1) + 3;
    if (C.n == null) C.n = 1;
    if (!C.hist) C.hist = [];
    if (!C.log) C.log = [];
    if (C.over == null) C.over = 0;
    return C;
  }
  const certOk = (s, c) => { const x = s.cargo && s.cargo.certs[c]; return !!(x && x.ready <= s.week); };
  const termLvl = s => (s.cargo && s.cargo.term && s.cargo.term.lvl) || 0;
  const touchesHub = (s, rt) => rt.a === s.hub || rt.b === s.hub;
  const hubBoost = (s, rt) => touchesHub(s, rt) ? CG.term[termLvl(s)].hub : 0;
  const cgSold = s => { const t = s.konzern && s.konzern.subs.cargo; return t && t.sold ? t.sold : null; };
  // Abfertigung pro Tonne (eigenes Terminal nur am Drehkreuz; überlastet +40 %)
  function handRate(s, rt) {
    const L = termLvl(s);
    if (!L || !touchesHub(s, rt)) return CG.term[0].h;
    return CG.term[L].h * ((s.cargo.over || 0) > 1 ? 1.4 : 1);
  }
  // Warum darf diese Frachtart nicht mit? '' = erlaubt
  function kindBlock(s, k, freq, capFr) {
    const K = CG.kinds[k];
    if (K.cert && !certOk(s, K.cert)) return CG.certs[K.cert].name + ' fehlt';
    if (K.term && termLvl(s) < K.term) return 'Kühlraum fehlt (eigenes Frachtterminal)';
    if (K.minF && freq < K.minF) return `erst ab ${K.minF} Flügen pro Woche`;
    if (K.fr && !(capFr > 0)) return 'nur im Frachter';
    if (s.cargo && s.cargo.acc[k] === false) return 'von dir abgelehnt';
    return '';
  }
  // Frachter-Tonnage einer Route (Hauptdeck)
  function routeFrCap(s, r, down, subs) {
    let k = 0;
    for (const id in (r.alloc || {})) {
      const a = acById(s, id); if (!a) continue;
      const t = down && down.has(a.id) ? (subs && subs[a.id] ? subs[a.id].type : null) : a.type;
      if (t && AC[t].freighter) k += r.alloc[id] * bellyOf(t);
    }
    return k;
  }

  // ---------- Eine Richtung ----------
  function cgDir(s, rt, from, to, cap, capFr, freq, cts) {
    const C = s.cargo || {}, w = s.week;
    const D = cargoDemand(from, to) * dirF(from, to) * cgSeason(w) * crisisDemand(s, from, to) * (1 + hubBoost(s, rt));
    const o = { D, cap, t: 0, rev: 0, hand: 0, ct: 0, ctRev: 0, short: 0, pen: 0, k: {}, miss: {} };
    const hr = handRate(s, rt);
    let left = cap;
    // 1) Verträge zuerst (fester Platz zum Garantiepreis)
    for (const c of cts) {
      const x = Math.min(left, c.t); left -= x;
      o.ct += x; o.ctRev += x * c.price; o.k[c.kind] = (o.k[c.kind] || 0) + x; o.hand += x * (hr + CG.kinds[c.kind].h);
      if (x < c.t - 1e-9) { o.short += c.t - x; o.pen += (c.t - x) * c.pen; }
    }
    if (!cap) { o.short = cts.reduce((x, c) => x + c.t, 0); return o; }
    // 2) Spotmarkt: Anteil am Markt nach Preis, Zuverlässigkeit und Kapazität der Konkurrenz
    const pC = rt.pC || 1, rel = C.rel == null ? 70 : C.rel;
    const wgt = Math.pow(pC, -2.5) * clamp(0.4 + 0.6 * rel / 70, 0.5, 1.3), Kc = compCargoCap(s, from, to);
    const share = cap * wgt / (cap * wgt + Kc + 1e-9), resp = clamp(Math.pow(pC, -0.6), 0.5, 1.5);
    const y0 = cargoYield(from, to) * pC * (C.spot || 1);
    let fr = capFr;
    for (const k of CG_ORDER) {
      const K = CG.kinds[k], want = D * K.share * (k === 'ecom' ? ecomQ4(w) : 1) * share * resp;
      if (kindBlock(s, k, freq, capFr)) { o.miss[k] = want; continue; }
      let x = Math.min(left, want); if (K.fr) { x = Math.min(x, fr); fr -= x; }
      if (x <= 0) continue;
      left -= x; o.t += x; o.k[k] = (o.k[k] || 0) + x; o.rev += x * y0 * K.y; o.hand += x * (hr + K.h);
    }
    o.t += o.ct; o.rev += o.ctRev;
    return o;
  }
  const r1 = x => Math.round(x * 10) / 10;
  const slim = o => { const k = {}, m = {}; for (const x in o.k) if (o.k[x] >= 0.05) k[x] = r1(o.k[x]); for (const x in o.miss) if (o.miss[x] >= 0.05) m[x] = r1(o.miss[x]); return { D: r1(o.D), t: r1(o.t), cap: r1(o.cap), ct: r1(o.ct), short: r1(o.short), rev: Math.round(o.rev), k, miss: m }; };
  // Verträge dieser Route (live: Vertrag wird dieser Route zugeteilt, damit er pro Woche nur einmal zählt)
  function ctOn(s, rt, live) {
    const out = { ab: [], ba: [] }, w = s.week;
    if (!live || !s.cargo) return out;
    for (const c of s.cargo.ctr) {
      if (c.from > w || c.until < w || c.wk === w) continue;
      if (c.a === rt.a && c.b === rt.b) { out.ab.push(c); c.wk = w; }
      else if (c.a === rt.b && c.b === rt.a) { out.ba.push(c); c.wk = w; }
    }
    return out;
  }
  // Ganze Route, beide Richtungen. cap/capFr: Tonnen pro Richtung und Woche
  function cgRoute(s, rt, cap, capFr, freq, live) {
    const cts = ctOn(s, rt, live);
    const ab = cgDir(s, rt, rt.a, rt.b, cap, capFr, freq, cts.ab), ba = cgDir(s, rt, rt.b, rt.a, cap, capFr, freq, cts.ba);
    return { t: ab.t + ba.t, rev: ab.rev + ba.rev, cap: cap * 2, D: ab.D + ba.D, hand: ab.hand + ba.hand, pen: ab.pen + ba.pen, ab: slim(ab), ba: slim(ba) };
  }
  // Für Schätzungen (estimateRoute): Mittel pro Richtung, ohne Verträge
  function cgFlowAvg(s, hypo, cap, capFr, freq) {
    const R = cgRoute(s, hypo, cap, capFr, freq, false);
    return { D: R.D / 2, carried: R.t / 2, rev: R.rev / 2, hand: R.hand / 2 };
  }

  // ---------- Karten (Ereignisse) ----------
  const cgRng = s => rngFrom(s.week * 7919 + 61);
  const charterCost = (a, b, t) => Math.round((40000 + 2 * 15000 * (dist(a, b) / 800 + 0.6)) * Math.max(1, t / 100) / 1000) * 1000;
  function cgCard(s, r) {
    const C = s.cargo, w = s.week, rts = s.routes.filter(x => x.last && x.last.cargo && x.last.cargo.cap > 0);
    const x = r();
    if (x < 0.5 && rts.length) {
      const rt = rts[Math.floor(r() * rts.length)], back = r() < 0.4, a = back ? rt.b : rt.a, b = back ? rt.a : rt.b;
      const cap = rt.last.cargo.cap / 2, t = Math.round(clamp(cap * (0.5 + r() * 0.9), 15, 400));
      const price = Math.round(cargoYield(a, b) * (2 + r() * 0.6) / 10) * 10;
      const who = ['Autobauer', 'Maschinenfabrik', 'Uhrenhersteller', 'Modekette', 'Elektronikkonzern', 'Bauunternehmen'][Math.floor(r() * 6)];
      return { id: C.n++, kind: 'cg', type: 'gross', a, b, t, price, cost: charterCost(a, b, t), cap: Math.round(cap), until: w + 1, state: 'open',
        m: `Grossauftrag: ${who} braucht nächste Woche ${fmt(t)} t von ${AP[a].city} nach ${AP[b].city} für $${fmt(price)} pro Tonne (${money(t * price)}). Dein Frachtraum in dieser Richtung: ${fmt(cap)} t.` };
    }
    if (x < 0.8 && rts.length) {
      const rt = rts[Math.floor(r() * rts.length)], at = r() < 0.5 ? rt.a : rt.b, t = Math.round(5 + r() * 30), ph = certOk(s, 'gdp') && r() < 0.4;
      return { id: C.n++, kind: 'cg', type: 'zoll', a: at, t, ph, fee: Math.round((15000 + t * 1500) / 1000) * 1000, until: w + 1, state: 'open',
        m: `Zollproblem in ${AP[at].city}: ${fmt(t)} t ${ph ? 'Pharma-Fracht' : 'Fracht'} hängen fest, Papiere unvollständig.${ph ? ' Die Kühlkette hält nur wenige Tage.' : ''}` };
    }
    const places = s.routes.map(x => x.b).filter(c => AP[c] && AP[c].cc !== 'CH');
    if (!places.length) return null;
    const at = places[Math.floor(r() * places.length)], t = Math.round(40 + r() * 80);
    const what = ['Erdbeben', 'Überschwemmung', 'Wirbelsturm', 'Choleraausbruch'][Math.floor(r() * 4)];
    return { id: C.n++, kind: 'cg', type: 'hilfe', a: s.hub, b: at, t, cost: charterCost(s.hub, at, t), until: w + 1, state: 'open',
      m: `${what} in ${AP[at].city}: Ein Hilfswerk sucht Frachtraum für ${fmt(t)} t Zelte, Wasser und Medikamente.` };
  }
  function cardAnswer(s, id, v) {
    const C = cgInit(s), R = (s.cards || []).find(c => c.id === id && c.kind === 'cg');
    if (!R || R.state !== 'open') return err('Keine offene Karte.');
    const w = s.week;
    if (R.type === 'gross') {
      if (v === 'eigen') { C.ctr.push({ id: C.n++, who: 'Grossauftrag', a: R.a, b: R.b, kind: 'std', t: R.t, price: R.price, pen: Math.round(R.price * 0.5), from: w, until: w, one: true }); R.state = 'won'; R.done = w; return ok(`Angenommen: ${fmt(R.t)} t mit eigenem Frachtraum. Fehlt Platz, zahlst du die Hälfte des Preises als Strafe.`); }
      if (v === 'charter') { C.pend.push({ w, rev: R.t * R.price, cost: R.cost, m: `Grossauftrag mit gechartertem Frachter: ${money(R.t * R.price - R.cost)} Gewinn.` }); R.state = 'won'; R.done = w; return ok(`Angenommen mit Charter-Frachter (Kosten ${money(R.cost)}).`); }
      R.state = 'lost'; R.done = w; return ok('Abgelehnt.');
    }
    if (R.type === 'zoll') {
      if (v === 'agent') { C.pend.push({ w, cost: R.fee, m: `Zollagent löst die Sendung in ${AP[R.a].city}: ${money(R.fee)}.` }); R.state = 'done'; R.done = w; return ok(`Zollagent beauftragt (${money(R.fee)}). Die Fracht ist frei.`); }
      C.wait.push({ w: w + 1, a: R.a, t: R.t, ph: R.ph }); R.state = 'won'; R.done = w; return ok('Du wartest ab. Nächste Woche zeigt sich, ob der Zoll die Fracht freigibt.');
    }
    if (R.type === 'hilfe') {
      if (v === 'gratis') { C.pend.push({ w, cost: R.cost, rep: 1.5, m: `Hilfsflug nach ${AP[R.b].city} gratis geflogen (${money(R.cost)}). Grosses Echo in den Medien.` }); R.state = 'done'; R.done = w; return ok(`Hilfsflug gratis (${money(R.cost)}). Ruf steigt.`); }
      if (v === 'selbst') { C.pend.push({ w, cost: 0, rep: 0.4, m: `Hilfsflug nach ${AP[R.b].city} zum Selbstkostenpreis.` }); R.state = 'done'; R.done = w; return ok('Hilfsflug zum Selbstkostenpreis. Ruf steigt leicht.'); }
      R.state = 'lost'; R.done = w; return ok('Abgelehnt.');
    }
    return err('Unbekannte Karte.');
  }

  // ---------- Vertragsangebote ----------
  function makeOffer(s, r) {
    const C = s.cargo, w = s.week;
    const rts = s.routes.filter(x => x.last && x.last.cargo && x.last.cargo.cap > 0);
    if (!rts.length) return null;
    const rt = rts[Math.floor(r() * rts.length)], L = rt.last.cargo;
    const heavy = (L.ab && L.ba && L.ba.D > L.ab.D) ? 1 : 0, back = r() < 0.7 ? heavy : 1 - heavy;
    const a = back ? rt.b : rt.a, b = back ? rt.a : rt.b, cap = L.cap / 2;
    const capFr = routeFrCap(s, rt);
    const used = C.ctr.filter(c => c.a === a && c.b === b && c.until >= w).reduce((x, c) => x + c.t, 0);
    const room = cap * CG.maxCt - used; if (room < 3) return null;
    const fws = CG.fw.map(f => ({ f, ks: f.kinds.filter(k => !kindBlock(s, k, rt.freq || 7, capFr)) })).filter(x => x.ks.length);
    if (!fws.length) return null;
    const F = fws[Math.floor(r() * fws.length)], kind = F.ks[Math.floor(r() * F.ks.length)];
    const t = Math.max(2, Math.round(room * (0.3 + r() * 0.4)));
    const price = Math.round(cargoYield(a, b) * CG.kinds[kind].y * (0.86 + r() * 0.14) * (0.92 + 0.16 * (C.rel || 70) / 100) / 5) * 5;
    const weeks = r() < 0.5 ? 26 : 52;
    return { id: C.n++, who: F.f.name, a, b, kind, t, price, pen: Math.round(price * 0.6), weeks, until: w + 3, haggled: false };
  }
  function offerAnswer(s, id, v) {
    if (cgSold(s)) return err('Die Cargo-Tochter ist verkauft.');
    const C = cgInit(s), i = C.offers.findIndex(o => o.id === id); if (i < 0) return err('Angebot nicht mehr gültig.');
    const O = C.offers[i], w = s.week;
    if (v === 'nein') { C.offers.splice(i, 1); return ok('Angebot abgelehnt.'); }
    if (v === 'feilschen') {
      if (O.haggled) return err('Du hast schon nachverhandelt.');
      O.haggled = true;
      const r = rngFrom(w * 131 + id * 17);
      if (r() < 0.45 + (C.rel - 70) / 200) { O.price = Math.round(O.price * 1.06 / 5) * 5; O.pen = Math.round(O.price * 0.6); return ok(`${O.who} akzeptiert: neu $${fmt(O.price)} pro Tonne.`); }
      C.offers.splice(i, 1); return ok(`${O.who} geht zur Konkurrenz. Angebot weg.`);
    }
    C.offers.splice(i, 1);
    C.ctr.push({ id: O.id, who: O.who, a: O.a, b: O.b, kind: O.kind, t: O.t, price: O.price, pen: O.pen, from: w, until: w + O.weeks - 1 });
    const m = `Vertrag mit ${O.who}: ${fmt(O.t)} t ${CG.kinds[O.kind].name} pro Woche ${O.a}→${O.b} zu $${fmt(O.price)}, ${O.weeks} Wochen.`;
    C.log.unshift({ w, t: 'good', m });
    return ok(m);
  }
  function ctCancel(s, id) {
    if (cgSold(s)) return err('Die Cargo-Tochter ist verkauft.');
    const C = cgInit(s), i = C.ctr.findIndex(c => c.id === id && !c.one); if (i < 0) return err('Vertrag nicht gefunden.');
    const c = C.ctr[i], fee = Math.round(c.t * c.price * 4);
    C.ctr.splice(i, 1); C.pend.push({ w: s.week, cost: fee, m: `Vertrag mit ${c.who} gekündigt: Abgangsentschädigung ${money(fee)}.` });
    C.rel = Math.max(20, C.rel - 5);
    return ok(`Gekündigt. Entschädigung ${money(fee)}, Zuverlässigkeit −5.`);
  }

  // ---------- Aktionen ----------
  function cgCert(s, c, on) {
    if (cgSold(s)) return err('Die Cargo-Tochter ist verkauft.');
    const C = cgInit(s), D = CG.certs[c]; if (!D) return err('Unbekannt.');
    if (!on) { if (!C.certs[c]) return err('Nicht vorhanden.'); delete C.certs[c]; return ok(`${D.name} aufgegeben. Diese Fracht darfst du nicht mehr laden.`); }
    if (C.certs[c]) return err('Schon vorhanden.');
    if (s.cash < D.cost) return err(`Zu wenig Geld (${money(D.cost)}).`);
    s.cash -= D.cost; C.certs[c] = { ready: s.week + D.weeks, since: s.week };
    const m = `${D.name} gestartet (${money(D.cost)}). Gültig ab ${weekLabel(s, s.week + D.weeks)}.`;
    C.log.unshift({ w: s.week, t: 'info', m }); return ok(m);
  }
  function cgAccept(s, k, on) {
    if (!CG.kinds[k]) return err('Unbekannt.');
    cgInit(s).acc[k] = !!on; return ok(on ? `${CG.kinds[k].name} wird wieder geladen.` : `${CG.kinds[k].name} lehnst du ab.`);
  }
  function cgTerm(s) {
    if (cgSold(s)) return err('Die Cargo-Tochter ist verkauft.');
    const C = cgInit(s), T = C.term;
    if (T.build) return err('Es wird schon gebaut.');
    const nx = T.lvl + 1; if (!CG.term[nx]) return err('Höchste Stufe erreicht.');
    if (!s.bases[s.hub]) return err('Das Terminal braucht dein Drehkreuz als Basis.');
    const D = CG.term[nx], cost = D.capex - CG.term[T.lvl].capex;
    if (s.cash < cost) return err(`Zu wenig Geld (${money(cost)}).`);
    s.cash -= cost; T.build = { lvl: nx, ready: s.week + D.weeks, cost };
    const m = `${D.name} in ${AP[s.hub].city} im Bau (${money(cost)}), fertig ${weekLabel(s, s.week + D.weeks)}.`;
    C.log.unshift({ w: s.week, t: 'info', m }); s.log.unshift({ w: s.week, t: 'info', m }); return ok(m);
  }

  // ---------- Woche (aus simulateWeek nach den Routen, vor der Konzern-Rechnung) ----------
  // list: [{ rt, c }] mit c = Ergebnis von cgRoute. Gibt { cost, rev, hand } zurück.
  function cargoWeek(s, news, list) {
    const C = cgInit(s), w = s.week, r = cgRng(s), out = { cost: 0, rev: 0, hand: 0 }, B = { cert: 0, term: 0, pen: 0, claim: 0, charter: 0, other: 0 };
    const sold = cgSold(s), K = s.konzern && s.konzern.subs.cargo, chef = K && !K.sold ? autoChefOf(s, 'cargo') : null;
    let T = 0, rev = 0, hubT = 0, ct = 0, short = 0, pen = 0; const byK = {}, miss = {};
    for (const { rt, c } of list) {
      T += c.t; rev += c.rev; out.hand += c.hand; pen += c.pen;
      if (touchesHub(s, rt)) hubT += c.t;
      for (const d of [c.ab, c.ba]) { ct += d.ct; short += d.short; for (const k in d.k) byK[k] = (byK[k] || 0) + d.k[k]; for (const k in d.miss) miss[k] = (miss[k] || 0) + d.miss[k]; }
    }
    // Verträge ohne passende Route: alles fehlt
    for (const c of C.ctr) if (c.from <= w && c.until >= w && c.wk !== w) { short += c.t; pen += c.t * c.pen; c.miss = (c.miss || 0) + 1; }
    B.pen = pen;
    // Zertifikate und Terminal
    for (const c in C.certs) B.cert += CG.certs[c].wk;
    const TB = C.term.build;
    if (TB && TB.ready <= w) { C.term.lvl = TB.lvl; C.term.build = null; const m = `${CG.term[TB.lvl].name} in ${AP[s.hub].city} ist in Betrieb.`; news.push({ t: 'good', m }); C.log.unshift({ w, t: 'good', m }); }
    B.term = CG.term[C.term.lvl].wk;
    // Überlast am Terminal
    const capT = CG.term[C.term.lvl].cap, over = Number.isFinite(capT) ? hubT / capT : 0;
    C.over = over;
    if (over > 1 && (!C.last || !(C.last.over > 1))) news.push({ t: 'warn', m: `Frachtterminal überlastet (${fmt(hubT)} t bei ${fmt(capT)} t Kapazität): Abfertigung +40 %, mehr Schäden.` });
    // Schäden und Zwischenfälle
    const ovF = over > 1 ? 1 + (over - 1) * 2 : 1, chefF = chef ? 1.2 - 0.1 * chef.stars : 1;
    const evK = CRISIS_P[(s.settings || {}).crises || 'rare'] || 0; // Einstellung Zufallsereignisse: Aus 0, Selten 0.4, Realistisch 1
    for (const k of CG_KEYS) {
      const D = CG.kinds[k], tk = byK[k] || 0; if (!D.risk || tk < 0.5) continue;
      if (r() < D.risk * Math.min(3, tk / 30) * ovF * chefF * evK) {
        const cl = Math.round(D.claim * Math.min(tk, 25) / 1000) * 1000 + (D.fine || 0);
        B.claim += cl; C.rel = Math.max(20, C.rel - 6);
        if (k === 'dg') s.rep = Math.max(10, s.rep - 1);
        if (k === 'ani') s.rep = Math.max(10, s.rep - 0.8);
        const m = { pharma: `Kühlkette gerissen: Pharma-Sendung unbrauchbar. Schadenersatz ${money(cl)}.`, dg: `Gefahrgut-Zwischenfall (auslaufende Batterien). Busse und Schaden ${money(cl)}, Ruf −1.`, ani: `Tiere beim Transport gestorben. Schadenersatz ${money(cl)}, Tierschützer protestieren.` }[k];
        news.push({ t: 'bad', m }); C.log.unshift({ w, t: 'bad', m });
      }
    }
    if (T > 20 && r() < 0.025 * ovF * Math.min(2, T / 200) * chefF * evK) {
      const cl = Math.round((20000 + r() * 60000) / 1000) * 1000; B.claim += cl; C.rel = Math.max(20, C.rel - 3);
      const m = `Frachtschaden: Paletten beim Umladen beschädigt. Schadenersatz ${money(cl)}.`; news.push({ t: 'bad', m }); C.log.unshift({ w, t: 'bad', m });
    }
    // Zuverlässigkeit: Fehlmengen kosten, ruhige Wochen bauen auf
    if (short > 0.5) {
      const ctT = ct + short; C.rel = Math.max(20, C.rel - Math.min(8, 10 * short / Math.max(1, ctT)));
      if (pen > 1000) { const m = `Fracht-Verträge nicht erfüllt: ${fmt(short)} t fehlen, Strafe ${money(pen)}.`; news.push({ t: 'warn', m }); C.log.unshift({ w, t: 'warn', m }); }
    } else C.rel = Math.min(90, C.rel + (T > 0 ? 0.4 : 0.1));
    // Fällige Kartenfolgen
    for (const p of C.pend.filter(p => p.w <= w)) {
      out.rev += p.rev || 0; B.other += p.cost || 0;
      if (p.rep) s.rep = Math.min(100, s.rep + p.rep);
      if (p.m) { news.push({ t: p.rep || (p.rev || 0) > (p.cost || 0) ? 'good' : 'info', m: p.m }); C.log.unshift({ w, t: 'info', m: p.m }); }
    }
    C.pend = C.pend.filter(p => p.w > w);
    for (const x of C.wait.filter(x => x.w <= w)) {
      if (r() < 0.6) { B.other += 8000; const m = `Zoll in ${AP[x.a].city} gibt die Fracht frei. Lagergeld $8k.`; news.push({ t: 'info', m }); C.log.unshift({ w, t: 'info', m }); }
      else { const cl = Math.round((x.ph ? 6000 : 1500) * x.t / 1000) * 1000 + 8000; B.claim += cl; C.rel = Math.max(20, C.rel - 5); const m = `Zoll in ${AP[x.a].city} hält die Fracht weiter fest${x.ph ? ', die Pharma-Ware verdirbt' : ''}. Schaden ${money(cl)}, Zuverlässigkeit −5.`; news.push({ t: 'bad', m }); C.log.unshift({ w, t: 'bad', m }); }
    }
    C.wait = C.wait.filter(x => x.w > w);
    // Verträge laufen aus
    for (const c of C.ctr.filter(c => c.until < w + 1 && c.until >= w && !c.one)) { const m = `Vertrag mit ${c.who} (${c.a}→${c.b}) läuft aus.`; C.log.unshift({ w, t: 'info', m }); }
    C.ctr = C.ctr.filter(c => c.until > w);
    // Angebote und Karten (nicht nach Verkauf der Tochter)
    C.offers = C.offers.filter(o => o.until >= w + 1);
    if (!sold && T > 0 && w >= C.next) {
      C.next = w + CG.every;
      const n = 1 + (r() < 0.5 ? 1 : 0);
      for (let i = 0; i < n && C.offers.length < 4; i++) { const O = makeOffer(s, r); if (O) C.offers.push(O); }
      if (C.offers.length && !chef) news.push({ t: 'info', m: `Neue Fracht-Vertragsangebote von Spediteuren: Routen → Fracht.` });
    }
    if (!s.cards) s.cards = [];
    for (const R of s.cards) if (R.kind === 'cg' && R.state === 'open' && R.until < w + 1) { if (R.type === 'zoll') cardAnswer(s, R.id, 'warten'); else { R.state = 'lost'; R.done = w; } }
    if (!sold && T > 20 && s.cards.filter(c => c.kind === 'cg' && c.state === 'open').length < 3) {
      const x = r();
      const pZ = CG.pZoll * evK; // Zollprobleme folgen der Einstellung, Grossaufträge und Hilfsflüge nicht
      if (x < CG.pGross + pZ + CG.pHilfe) { const R = cgCard(s, () => x < CG.pGross ? r() * 0.5 : x < CG.pGross + pZ ? 0.5 + r() * 0.3 : 0.8 + r() * 0.2); if (R) { s.cards.push(R); if (!chef) news.push({ t: R.type === 'zoll' ? 'bad' : 'info', m: R.m + ' Entscheide unter Routen → Fracht.' }); } }
    }
    // Delegiert: der Chef entscheidet selbst
    if (chef) {
      const good = (K.strat === 'wachstum' ? 0.9 : 0.96) - 0.01 * chef.stars;
      for (const O of C.offers.slice()) { const fair = cargoYield(O.a, O.b) * CG.kinds[O.kind].y; if (K.strat !== 'sanieren' && O.price >= fair * good) offerAnswer(s, O.id, 'ja'); }
      for (const R of s.cards.filter(c => c.kind === 'cg' && c.state === 'open')) {
        if (R.type === 'gross') cardAnswer(s, R.id, R.cap >= R.t ? 'eigen' : R.t * R.price > R.cost * 1.1 ? 'charter' : 'nein');
        else if (R.type === 'zoll') cardAnswer(s, R.id, chef.stars >= 3 || R.ph ? 'agent' : 'warten');
        else cardAnswer(s, R.id, K.strat === 'gewinn' || K.strat === 'sanieren' ? 'nein' : 'selbst');
      }
    }
    s.cards = s.cards.filter(c => !(c.kind === 'cg' && c.done && w - c.done > 4));
    // Spotmarkt für nächste Woche: Saison, Pandemie (Bauchfracht fehlt), Zufall
    const pand = (s.crises || []).some(c => c.type === 'pandemic' && c.until >= w);
    const tgt = (1 + 0.6 * (cgSeason(w + 1) - 1)) * (pand ? 1.5 : 1);
    C.spot = clamp(C.spot + (tgt - C.spot) * 0.3 + (r() - 0.5) * 0.06, 0.65, 1.8);
    // Abrechnung
    out.cost = B.cert + B.term + B.pen + B.claim + B.other;
    C.last = { w, t: r1(T), rev: Math.round(rev + out.rev), hubT: r1(hubT), cap: Number.isFinite(capT) ? capT : 0, over: Math.round(over * 100) / 100, ct: r1(ct), short: r1(short), k: byK, miss, B, hand: Math.round(out.hand), cost: Math.round(out.cost) };
    for (const k in byK) byK[k] = r1(byK[k]); for (const k in miss) miss[k] = r1(miss[k]);
    C.hist.push({ w, t: r1(T), rev: Math.round(rev + out.rev), spot: Math.round(C.spot * 1000) / 1000 });
    if (C.hist.length > 52) C.hist.shift();
    if (C.log.length > 30) C.log.length = 30;
    return out;
  }

  // ---------- Ansicht ----------
  function cargoView(s) {
    const C = cgInit(s), w = s.week;
    const routes = s.routes.map(rt => ({ rt, L: rt.last && rt.last.cargo, capFr: routeFrCap(s, rt) }));
    const kinds = CG_KEYS.map(k => {
      const why = (() => { const K = CG.kinds[k]; if (K.cert && !certOk(s, K.cert)) return C.certs[K.cert] ? `${CG.certs[K.cert].name} ab ${weekLabel(s, C.certs[K.cert].ready)}` : CG.certs[K.cert].name + ' fehlt'; if (K.term && termLvl(s) < K.term) return 'Kühlraum fehlt (eigenes Frachtterminal)'; if (K.minF) return `nur Strecken mit ${K.minF}+ Flügen pro Woche`; if (K.fr) return 'nur im Frachter'; return ''; })();
      return { k, d: CG.kinds[k], why, acc: C.acc[k] !== false, t: (C.last && C.last.k[k]) || 0, miss: (C.last && C.last.miss[k]) || 0 };
    });
    const season = Array.from({ length: 26 }, (_, i) => cgSeason(w + i));
    const ctSum = C.ctr.filter(c => !c.one).reduce((x, c) => x + c.t * c.price, 0);
    return { C, routes, kinds, season, sold: cgSold(s), lvl: termLvl(s), ctSum, spotNow: C.spot };
  }

  Object.assign(root.Game, { CG, REG_NAME, cgReg, dirF, cgSeason, cgInit, cargoView, kindBlock, handRate, charterCost,
    cg: { cert: cgCert, accept: cgAccept, term: cgTerm, offer: offerAnswer, cancel: ctCancel, card: cardAnswer } });
