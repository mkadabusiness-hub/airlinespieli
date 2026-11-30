// Airlinespieli – Phase 5a: Flughafen-Betreiber in die Tiefe
// Eigene Flughäfen (gebaut) und gekaufte Konzessionen/Beteiligungen an bestehenden Flughäfen.
// Einnahmen: Lande- und Passagiergebühren, Shopping, Gastronomie, Parkhaus, Mieten. Gebühren selbst festlegen
// (hohe Gebühren bringen Geld, vertreiben aber KI-Airlines). Anreizprogramm und Marketing-Zuschüsse locken Airlines an.
// Kapazität mit Ausbau in Stufen, Qualität → Bewertung. Verhandlungen mit KI-Airlines als Karten (kind 'ao', 3 Runden).
// Zustand: s.apo = { list: { CODE: A }, offers, log, next, last, hist }. Tochter «airports» in konzern.js.
// Grundsatz: ohne eigenen Flughafen und ohne Kauf ändert sich keine Zahl.
'use strict';

  const AO = {
    // Gebühren je Bewegung wie fee() in personal.js: (600 + 8 × 170 Sitze) × Slot-Faktor × Wohlstand
    paxMov: 130,
    aeroF: 0.6,                   // Anteil der Gebühren, der beim Betreiber bleibt (Rest: Sicherheit, Flugsicherung, Lärmfonds)                  // Passagiere je Bewegung einer KI-Airline (170 Sitze × ~77 %)
    com: {
      shop: { name: 'Shopping', max: 3, per: 3.2, step: 0.4, capex: 12e6, weeks: 16, info: 'Läden und Duty-free: Einnahmen pro Passagier, steigen mit Wohlstand und Bewertung.' },
      food: { name: 'Gastronomie', max: 3, per: 2.4, step: 0.35, capex: 8e6, weeks: 12, info: 'Restaurants und Bars: Einnahmen pro Passagier, bessere Bewertung.' },
      park: { name: 'Parkhaus', max: 3, per: 1.6, step: 0.45, capex: 30e6, weeks: 26, info: 'Parkgebühren der Reisenden aus der Region (nicht der Umsteiger).' },
      rent: { name: 'Büros und Mieten', max: 2, per: 0, step: 0.5, capex: 40e6, weeks: 40, fix: 45000, info: 'Bürogebäude, Autovermieter, Logistik: feste Miete pro Woche.' },
    },
    cap: {
      gate: { name: 'Zusätzliche Gates', max: 3, add: 0.10, capex: 25e6, weeks: 20, info: '+10 % Kapazität pro Stufe.' },
      term: { name: 'Terminal-Erweiterung', max: 2, add: 0.25, capex: 120e6, weeks: 60, info: '+25 % Kapazität pro Stufe.' },
      rwy: { name: 'Pistensystem', max: 1, add: 0.45, capex: 450e6, weeks: 150, info: '+45 % Kapazität, braucht in streng regulierten Ländern eine Abstimmung.' },
    },
    svc: [
      { name: 'Sparbetrieb', cost: 10, rate: -10, info: 'Weniger Personal und Reinigung: billig, aber längere Wartezeiten.' },
      { name: 'Normal', cost: 14, rate: 0, info: 'Übliche Abläufe.' },
      { name: 'Premium', cost: 19, rate: 12, info: 'Mehr Schalter, schnelle Sicherheitskontrolle, sehr sauber.' },
    ],
    inc: [{ name: 'Kein Programm', reb: 0, add: 0 }, { name: 'Klein (25 % Rabatt für neue Strecken)', reb: 0.25, add: 0.04 }, { name: 'Mittel (50 %)', reb: 0.5, add: 0.08 }, { name: 'Gross (75 %)', reb: 0.75, add: 0.12 }],
    mkt: [0, 50000, 150000, 400000],     // Marketing-Zuschüsse pro Woche
    head: [1.6, 1.3, 1.12, 1.03],        // Kapazitäts-Reserve nach Slot-Engpass 0–3
    ownHead: 1.5,
    mult: 13,                            // Firmenwert = Jahresgewinn × 13 (+ Substanz)
    every: 6,                            // Verhandlungen frühestens alle 6 Wochen je Flughafen
  };
  const AO_COM = Object.keys(AO.com), AO_CAP = Object.keys(AO.cap);

  const aoRng = s => rngFrom(s.week * 7919 + 311);
  function aoInit(s) {
    const P = s.apo = s.apo || {};
    if (!P.list) P.list = {};
    if (!P.log) P.log = [];
    if (P.next == null) P.next = 0;
    if (!P.hist) P.hist = [];
    if (P.last === undefined) P.last = null;
    if (!s.cards) s.cards = [];
    if (s.cardN == null) s.cardN = 1;
    // gebaute eigene Flughäfen automatisch übernehmen
    for (const c in s.ownAirports || {}) if (s.ownAirports[c].done && !P.list[c]) P.list[c] = aoNew(s, c, 1, true);
    return P;
  }
  function aoNew(s, code, pct, own) {
    return { code, pct, own: !!own, since: s.week, fee: { land: 1, pax: 1, park: 1 }, com: { shop: 0, food: 0, park: 0, rent: 0 }, cap: { gate: 0, term: 0, rwy: 0 },
      svc: 1, inc: 0, mkt: 0, traffic: 1, rating: own ? 62 : 58 + Math.round((AP[code].w - 1) * 10), build: [], deals: [], next: s.week + 3, last: null };
  }
  const aoCtrl = A => A.own || A.pct >= 0.5 - 1e-9;
  const aoActive = s => !!(s.apo && Object.keys(s.apo.list).length);
  // Wie viel darf ein Ausländer besitzen? (Konzernsitz kann das ändern, siehe sitz.js)
  function aoMaxPct(s, code) {
    const reg = regionOf(code);
    let m = reg === 'na' ? 0.49 : reg === 'gulf' ? 0.49 : 1;
    if (typeof seatAllows === 'function') m = seatAllows(s, code, m);
    return m;
  }
  // Grunddaten: Abflüge der KI-Airlines und der eigenen Airline pro Woche
  function aoDeps(s, code) {
    const use = compSlotUse(s, code);
    const ai = WIN_KEYS.reduce((x, k) => x + use[k], 0);
    let own = 0; for (const r of s.routes) if (r.a === code || r.b === code) own += r.freq || 0;
    return { ai, own };
  }
  const movFee = code => (600 + 8 * 170) * [1, 1.25, 1.6, 2.2][AP[code].slot || 0] * (0.7 + 0.3 * AP[code].w);
  const ownBase = code => 1960 * (0.7 + 0.3 * AP[code].w); // wie airportIncome() in basis.js (ohne Slot-Faktor)
  function aoCapMov(s, A, base) {
    let f = A.own ? AO.ownHead : AO.head[AP[A.code].slot || 0];
    for (const k of AO_CAP) f += (A.cap[k] || 0) * AO.cap[k].add;
    const inf = s.infra && s.infra[A.code] || {};
    f += 0.2 * (inf.terminal || 0) + 0.4 * (inf.runway || 0);
    return Math.max(50, base * f);
  }
  // Wochenrechnung eines Flughafens zu 100 % (A = Zustand, dry = nur rechnen)
  function aoCalc(s, A, dry) {
    const code = A.code, Ap = AP[code], d = aoDeps(s, code);
    const base = 2 * (d.ai + d.own);
    const capMov = aoCapMov(s, A, Math.max(base, 60));
    const dealMov = A.deals.reduce((x, D) => x + (D.until >= s.week ? 2 * D.f : 0), 0);
    let aiMov = 2 * d.ai * A.traffic + dealMov;
    const ownMov = 2 * d.own;
    const free = Math.max(0, capMov - ownMov), lost = Math.max(0, aiMov - free);
    aiMov = Math.min(aiMov, free);
    const util = (aiMov + ownMov) / capMov;
    const pax = (aiMov + ownMov) * AO.paxMov, odShare = clamp(0.55 + 0.1 * (Ap.pop > 4 ? 1 : 0), 0.4, 0.7);
    const feeAvg = (A.fee.land + A.fee.pax) / 2;
    // Gebühren: ohne Rabatt-Verträge voll; Verträge zahlen nur (1 − Rabatt) auf ihre Zusatzflüge
    const mf = A.own ? ownBase(code) : movFee(code);
    const dealRebate = A.deals.reduce((x, D) => x + (D.until >= s.week ? 2 * D.f * D.reb : 0), 0);
    const incReb = AO.inc[A.inc].reb * Math.max(0, A.traffic - 1) * 2 * d.ai;
    const landPart = 600 / 1960;
    const aero = (A.own ? 1 : AO.aeroF) * Math.max(0, aiMov * mf * (landPart * A.fee.land + (1 - landPart) * A.fee.pax) - mf * feeAvg * (dealRebate + incReb));
    const qF = 0.85 + 0.3 * A.rating / 100, wF = 0.6 + 0.4 * Ap.w;
    const shop = pax * AO.com.shop.per * (1 + AO.com.shop.step * A.com.shop) * qF * wF;
    const food = pax * AO.com.food.per * (1 + AO.com.food.step * A.com.food) * qF * wF;
    const parkFee = A.fee.park, park = pax * odShare * AO.com.park.per * (1 + AO.com.park.step * A.com.park) * parkFee * clamp(1.5 - 0.5 * parkFee, 0.3, 1.2) * wF;
    const rent = (30000 + AO.com.rent.fix * A.com.rent) * sizeOf(code);
    const svc = AO.svc[A.svc];
    // Gebaute Flughäfen: Grundbetrieb steckt schon im Unterhalt (basis.js), hier nur die Abweichung vom Normalbetrieb
    const opexVar = pax * (A.own ? svc.cost - AO.svc[1].cost : svc.cost) * (0.7 + 0.3 * Ap.w);
    const opexFix = (A.own ? 0 : 1.5e6 * sizeOf(code)) + 6000 * AO_CAP.concat(AO_COM).reduce((x, k) => x + (A.cap[k] || A.com[k] || 0), 0) * sizeOf(code);
    const mkt = AO.mkt[A.mkt] || 0;
    const rev = aero + shop + food + park + rent, cost = opexVar + opexFix + mkt;
    // Gebühren der eigenen Airline: bleiben zum Anteil im Konzern (nicht bei eigenem Neubau: dort zahlst du ohnehin nur 30 %)
    const ownFees = A.own ? 0 : ownMov * movFee(code) * (EFF.feeMult[code] || 1);
    return { d, base, capMov, aiMov, ownMov, lost, util, pax, aero, shop, food, park, rent, opexVar, opexFix, mkt, rev, cost, profit: rev - cost, ownFees, dealMov };
  }
  // Bewertung 0–100 (Ziel), daraus Wartezeit und Anziehung
  function aoRatingTarget(s, A, C) {
    const inf = s.infra && s.infra[A.code] || {};
    let t = 58 + AO.svc[A.svc].rate + 2.2 * (A.com.shop + A.com.food) + 3 * (inf.lounge || 0) + 3 * (inf.transfer || 0);
    if (C.util > 0.85) t -= (C.util - 0.85) * 140;
    if (groundAt(s, A.code)) t += 4 * ((s.gnd.bases[A.code].q || 1));
    return clamp(t, 15, 98);
  }
  const waitMin = (A, C) => Math.round(8 + Math.max(0, C.util - 0.7) * 60 + (1 - A.svc) * 5);
  function aoTrafficTarget(s, A) {
    const feeAvg = (A.fee.land + A.fee.pax) / 2;
    let t = clamp(1 - 0.65 * (feeAvg - 1), 0.55, 1.25);
    t *= 1 + (A.rating - 60) / 300;
    t += AO.inc[A.inc].add + 0.10 * (1 - Math.exp(-(AO.mkt[A.mkt] || 0) / 250000));
    return clamp(t, 0.4, 1.45);
  }
  // Firmenwert zu 100 %
  function aoValue(s, A) {
    const C = A.last || aoCalc(s, A, true);
    const assets = A.own ? 1.2e9 * sizeOf(A.code) : 0;
    return Math.max(150e6 * sizeOf(A.code), C.profit * 52 * AO.mult + assets * 0.7);
  }
  function aoOffer(s, code) {
    const A = (s.apo && s.apo.list[code]) || aoNew(s, code, 0, false);
    return aoValue(s, A);
  }

  // ---------- Woche ----------
  function airportsWeek(s, news) {
    const out = { rev: 0, cost: 0, ownBack: 0 };
    if (!s.apo && !Object.keys(s.ownAirports || {}).some(c => s.ownAirports[c].done)) return out;
    const P = aoInit(s), w = s.week, r = aoRng(s);
    const K = s.konzern && s.konzern.subs.airports, chef = autoChefOf(s, 'airports');
    const evK = CRISIS_P[(s.settings || {}).crises || 'rare'] || 0;
    let tot = { rev: 0, cost: 0, pax: 0, n: 0 };
    for (const code in P.list) {
      const A = P.list[code];
      if (!AP[code]) continue;
      // Bauprojekte fertig?
      for (const b of A.build.filter(b => b.ready <= w)) {
        if (b.grp === 'com') A.com[b.k] = (A.com[b.k] || 0) + 1; else A.cap[b.k] = (A.cap[b.k] || 0) + 1;
        const m = `${(b.grp === 'com' ? AO.com : AO.cap)[b.k].name} in ${AP[code].city} ist fertig.`; news.push({ t: 'good', m }); P.log.unshift({ w, t: 'good', m });
      }
      A.build = A.build.filter(b => b.ready > w);
      A.deals = A.deals.filter(D => D.until >= w);
      // Chef steuert (nur wenn der Flughafen kontrolliert wird)
      if (chef && aoCtrl(A)) aoChefWeek(s, A, chef, K.strat);
      const C = aoCalc(s, A);
      A.rating += (aoRatingTarget(s, A, C) - A.rating) * 0.06;
      A.traffic += (aoTrafficTarget(s, A) - A.traffic) * 0.04;
      if (C.lost > 1 && !(A.last && A.last.lost > 1)) { const m = `${AP[code].city}: Flughafen voll, ${fmt(C.lost / 2)} Flüge pro Woche finden keinen Platz. Ausbau unter Konzern → Flughäfen.`; news.push({ t: 'warn', m }); P.log.unshift({ w, t: 'warn', m }); }
      // Störungen (folgen der Einstellung Zufallsereignisse und der Schwierigkeit)
      let ev = 0;
      if (r() < 0.012 * evK * diffK(s) * (C.util > 0.95 ? 2 : 1)) {
        ev = Math.round((150000 + r() * 400000) * sizeOf(code) / 1000) * 1000; A.rating = Math.max(15, A.rating - 6);
        const m = `${AP[code].city}: ${['Gepäckanlage ausgefallen', 'IT-Störung beim Check-in', 'Streik beim Sicherheitspersonal', 'Wasserschaden im Terminal'][Math.floor(r() * 4)]}. Kosten ${money(ev)}, Bewertung −6.`;
        news.push({ t: 'bad', m }); P.log.unshift({ w, t: 'bad', m });
      }
      const share = A.pct;
      const myRev = C.rev * share, myCost = (C.cost + ev) * share;
      // Gebaute Flughäfen: die Grundgebühren zählt airportIncome() schon (basis.js) → hier nur die Abweichung
      const baseAero = A.own ? 2 * C.d.ai * ownBase(code) : 0;
      out.rev += myRev - baseAero; out.cost += myCost;
      out.ownBack += C.ownFees * share;
      A.last = { w, pax: Math.round(C.pax), mov: Math.round(C.aiMov + C.ownMov), cap: Math.round(C.capMov), util: Math.round(C.util * 1000) / 1000, lost: Math.round(C.lost), aero: Math.round(C.aero), shop: Math.round(C.shop), food: Math.round(C.food), park: Math.round(C.park), rent: Math.round(C.rent), opex: Math.round(C.opexVar + C.opexFix + ev), mkt: Math.round(C.mkt), rev: Math.round(C.rev), profit: Math.round(C.rev - C.cost - ev), wait: waitMin(A, C), ownFees: Math.round(C.ownFees), deal: Math.round(C.dealMov) };
      tot.rev += myRev; tot.cost += myCost; tot.pax += C.pax; tot.n++;
      // Verhandlungen mit KI-Airlines (nur kontrollierte Flughäfen)
      if (aoCtrl(A) && w >= A.next && s.cards.filter(c => c.kind === 'ao' && c.state === 'open').length < 3) {
        A.next = w + AO.every + Math.floor(r() * 4);
        const R = aoCard(s, A, r); if (R) { s.cards.push(R); if (!chef) news.push({ t: 'info', m: R.m + ' Antwort unter Konzern → Flughäfen.' }); }
      }
    }
    // Rückflüsse: eigene Gebühren an Flughäfen mit Beteiligung
    out.rev += out.ownBack;
    // Antworten auf Gegenangebote und verfallene Karten
    for (const R of s.cards.filter(c => c.kind === 'ao')) {
      if (R.state === 'counter') aoReply(s, R, r, news);
      if (R.state === 'open' && R.until < w) { aoAnswer(s, R.id, 'nein', true); }
    }
    if (chef) for (const R of s.cards.filter(c => c.kind === 'ao' && c.state === 'open')) aoChefCard(s, R, chef, K.strat);
    s.cards = s.cards.filter(c => !(c.kind === 'ao' && c.done && w - c.done > 4));
    P.last = { w, rev: Math.round(tot.rev + out.ownBack), cost: Math.round(tot.cost), pax: Math.round(tot.pax), n: tot.n, ownBack: Math.round(out.ownBack) };
    P.hist.push({ w, rev: P.last.rev, profit: Math.round(tot.rev + out.ownBack - tot.cost) });
    if (P.hist.length > 52) P.hist.shift();
    if (P.log.length > 30) P.log.length = 30;
    return out;
  }
  function aoChefWeek(s, A, chef, strat) {
    const tgtFee = { wachstum: 0.9, gewinn: 1.15, halten: 1, sanieren: 1.1 }[strat] || 1;
    for (const k of ['land', 'pax']) if (Math.abs(A.fee[k] - tgtFee) > 0.02) A.fee[k] = Math.round((A.fee[k] + (tgtFee > A.fee[k] ? 0.05 : -0.05)) * 100) / 100;
    A.svc = strat === 'sanieren' ? 0 : strat === 'wachstum' && chef.stars >= 3 ? 2 : 1;
    A.inc = strat === 'wachstum' ? 2 : strat === 'halten' ? 1 : 0;
  }
  function aoChefCard(s, R, chef, strat) {
    const hard = strat === 'gewinn' || strat === 'sanieren';
    if (R.type === 'neu') aoAnswer(s, R.id, R.reb <= (hard ? 0.3 : 0.55) ? 'ja' : (R.round || 0) < 2 ? 'gegen' : 'nein', true);
    else aoAnswer(s, R.id, hard ? 'gegen' : 'ja', true);
  }

  // ---------- Verhandlungen (Karten kind 'ao') ----------
  function aoCard(s, A, r) {
    const code = A.code, w = s.week;
    const pairs = (AP_PAIRS[code] || []).slice(0, 40);
    const names = [...new Set(pairs.flatMap(k => { const [a, b] = k.split('-'); return carriersOn(s, a, b); }))].filter(n => !(s.brands || []).some(b => b.name === n));
    const pool = names.length ? names : (root.CARRIERS || []).slice(0, 60);
    const who = pool[Math.floor(r() * pool.length)] || 'Eine Airline';
    const feeAvg = (A.fee.land + A.fee.pax) / 2;
    if (feeAvg > 1.12 && r() < 0.6) {
      const f = Math.max(3, Math.round(4 + r() * 10));
      return { id: s.cardN++, kind: 'ao', type: 'droh', code, who, f, reb: Math.round(Math.min(0.4, (feeAvg - 1) * 1.2) * 100) / 100, round: 0, until: w + 3, state: 'open',
        m: `${who} droht in ${AP[code].city}: Gebühren zu hoch. Ohne ${Math.round(Math.min(0.4, (feeAvg - 1) * 1.2) * 100)} % Rabatt werden ${f} Flüge pro Woche gestrichen.` };
    }
    const dests = CODES.filter(c => c !== code && AP[c].pop > 1 && dist(code, c) > 300 && dist(code, c) < 9000);
    const to = dests[Math.floor(r() * dests.length)] || 'LHR';
    const f = [3, 5, 7, 7, 10, 14][Math.floor(r() * 6)];
    const reb = Math.round((0.3 + r() * 0.4) * 20) / 20;
    const weeks = 52 + Math.floor(r() * 3) * 26;
    const mf = A.own ? ownBase(code) : movFee(code);
    return { id: s.cardN++, kind: 'ao', type: 'neu', code, who, to, f, reb, weeks, val: Math.round(2 * f * mf), round: 0, until: w + 3, state: 'open',
      m: `${who} will eine neue Strecke ${AP[code].city}–${AP[to].city} mit ${f} Flügen pro Woche eröffnen, verlangt aber ${Math.round(reb * 100)} % Rabatt auf die Gebühren für ${weeks} Wochen.` };
  }
  // v: 'ja' | 'gegen' | 'nein'
  function aoAnswer(s, id, v, quiet) {
    const R = (s.cards || []).find(c => c.id === id && c.kind === 'ao'); if (!R) return err('Verhandlung nicht gefunden.');
    if (R.state !== 'open') return err('Schon beantwortet.');
    const A = s.apo && s.apo.list[R.code]; if (!A) { R.state = 'lost'; R.done = s.week; return err('Flughafen nicht mehr im Besitz.'); }
    const P = s.apo, w = s.week;
    if (v === 'ja') {
      R.state = 'won'; R.done = w;
      if (R.type === 'neu') { A.deals.push({ who: R.who, to: R.to, f: R.f, reb: R.reb, until: w + R.weeks }); A.traffic = Math.min(1.45, A.traffic + 0.004 * R.f); }
      else { A.deals.push({ who: R.who, f: 0, reb: 0, until: w + 52, keep: true }); A.fee.land = Math.max(0.5, Math.round((A.fee.land - R.reb / 3) * 100) / 100); }
      const m = R.type === 'neu' ? `${R.who} fliegt ab ${AP[R.code].city} nach ${AP[R.to].city} (${R.f}× pro Woche, ${Math.round(R.reb * 100)} % Rabatt).` : `${R.who} bleibt in ${AP[R.code].city}; Landegebühr gesenkt.`;
      P.log.unshift({ w, t: 'good', m });
      return ok(m);
    }
    if (v === 'gegen') {
      if ((R.round || 0) >= 2) return err('Nach drei Runden ist Schluss: annehmen oder ablehnen.');
      R.state = 'counter'; R.my = Math.max(0, Math.round((R.reb - 0.15) * 100) / 100);
      return ok(`Gegenangebot: ${Math.round(R.my * 100)} % Rabatt. Antwort nächste Woche.`);
    }
    R.state = 'lost'; R.done = w;
    if (R.type === 'droh') { A.traffic = Math.max(0.4, A.traffic - 0.01 * R.f); const m = `${R.who} streicht ${R.f} Flüge pro Woche ab ${AP[R.code].city}.`; P.log.unshift({ w, t: 'bad', m }); if (!quiet) return ok(m); }
    return ok('Abgelehnt.');
  }
  function aoReply(s, R, r, news) {
    const w = s.week; R.round = (R.round || 0) + 1;
    const gap = R.reb - R.my, p = clamp(0.85 - gap * 2.2 - 0.12 * R.round, 0.05, 0.9);
    if (r() < p) { R.reb = R.my; R.state = 'open'; aoAnswer(s, R.id, 'ja'); news.push({ t: 'good', m: `${R.who} akzeptiert dein Gegenangebot (${Math.round(R.my * 100)} % Rabatt).` }); return; }
    if (R.round >= 3 || r() < 0.25) { R.state = 'lost'; R.done = w; if (R.type === 'droh') { const A = s.apo.list[R.code]; if (A) A.traffic = Math.max(0.4, A.traffic - 0.01 * R.f); } news.push({ t: 'warn', m: `${R.who} bricht die Verhandlung in ${AP[R.code].city} ab.` }); return; }
    R.reb = Math.round(((R.reb + R.my) / 2) * 100) / 100; R.state = 'open'; R.until = w + 2;
    news.push({ t: 'info', m: `${R.who} kommt dir entgegen: jetzt ${Math.round(R.reb * 100)} % Rabatt (Runde ${R.round + 1} von 3).` });
  }

  // ---------- Aktionen ----------
  function aoNeedCtrl(s, code) {
    const P = aoInit(s), A = P.list[code];
    if (!A) return [null, err('Kein Flughafen im Besitz.')];
    if (!aoCtrl(A)) return [null, err('Ohne Mehrheit (50 %) entscheidet der Hauptaktionär.')];
    if (subSold(s, 'airports')) return [null, err('Die Flughafen-Tochter ist verkauft.')];
    return [A, null];
  }
  const subSold = (s, k) => !!(s.konzern && s.konzern.subs[k] && s.konzern.subs[k].sold); // auch hotels.js, toechter.js
  const AOA = {
    fee(s, code, k, v) {
      const [A, e] = aoNeedCtrl(s, code); if (e) return e;
      if (!['land', 'pax', 'park'].includes(k)) return err('Unbekannte Gebühr');
      v = Math.round(clamp(+v, 0.5, 1.8) * 100) / 100; A.fee[k] = v;
      return ok(`${{ land: 'Landegebühr', pax: 'Passagiergebühr', park: 'Parkgebühr' }[k]} ${AP[code].city}: ${Math.round(v * 100)} % des Marktpreises.`);
    },
    svc(s, code, v) { const [A, e] = aoNeedCtrl(s, code); if (e) return e; v = +v; if (!AO.svc[v]) return err('?'); A.svc = v; return ok(`Betrieb ${AO.svc[v].name}.`); },
    inc(s, code, v) { const [A, e] = aoNeedCtrl(s, code); if (e) return e; v = +v; if (!AO.inc[v]) return err('?'); A.inc = v; return ok(`Anreizprogramm: ${AO.inc[v].name}.`); },
    mkt(s, code, v) { const [A, e] = aoNeedCtrl(s, code); if (e) return e; v = +v; if (AO.mkt[v] == null) return err('?'); A.mkt = v; return ok(v ? `Marketing-Zuschüsse ${money(AO.mkt[v])} pro Woche.` : 'Keine Marketing-Zuschüsse.'); },
    build(s, code, grp, k) {
      const [A, e] = aoNeedCtrl(s, code); if (e) return e;
      const D = (grp === 'com' ? AO.com : AO.cap)[k]; if (!D) return err('Unbekannter Ausbau');
      const lvl = (grp === 'com' ? A.com[k] : A.cap[k]) + A.build.filter(b => b.k === k).length;
      if (lvl >= D.max) return err('Höchste Stufe erreicht');
      const R = RULES[regionOf(code)];
      if (k === 'rwy' && regionOf(code) === 'strict') { const r = rngFrom(s.week * 13 + code.charCodeAt(0)); if (r() > (AP[code].cc === 'CH' ? 0.5 : R.runway)) { return err('Abstimmung verloren: Die Bevölkerung lehnt die neue Piste ab. Versuche es später wieder.'); } }
      const cost = Math.round(D.capex * (grp === 'cap' ? sizeOf(code) : Math.max(0.7, sizeOf(code) * 0.7)) * R.cost * (1 - R.subsidy) * (1 + 0.35 * lvl) / 1e5) * 1e5 * (A.pct < 1 ? A.pct : 1);
      const weeks = Math.max(4, Math.round(D.weeks * R.time));
      if (!payAuto(s, cost)) return noMoney();
      A.build.push({ grp, k, ready: s.week + weeks, cost });
      return ok(`${D.name} in ${AP[code].city}: ${money(cost)}${A.pct < 1 ? ' (dein Anteil)' : ''}, fertig in ${weeks} Wochen.`);
    },
    buy(s, code, pct) {
      const P = aoInit(s); pct = +pct;
      if (!AP[code] || AP[code].custom) return err('Flughafen unbekannt');
      if (subSold(s, 'airports')) return err('Die Flughafen-Tochter ist verkauft.');
      const A = P.list[code] || aoNew(s, code, 0, false);
      if (A.own) return err('Das ist schon dein eigener Flughafen.');
      const max = aoMaxPct(s, code);
      if (!(pct > 0) || A.pct + pct > max + 1e-9) return err(`Hier darfst du höchstens ${Math.round(max * 100)} % besitzen (${max < 1 ? 'Regel des Landes' : ''}).`);
      const val = aoValue(s, A), prem = A.pct + pct >= 0.5 && A.pct < 0.5 ? 1.25 : 1.1;
      const price = Math.round(val * pct * prem / 1e5) * 1e5;
      if (!payAuto(s, price)) return noMoney(); A.pct = Math.round((A.pct + pct) * 100) / 100; A.paid = (A.paid || 0) + price;
      P.list[code] = A;
      const m = `${Math.round(pct * 100)} % des Flughafens ${AP[code].city} gekauft für ${money(price)}${A.pct >= 0.5 ? ' – du hast die Kontrolle.' : ''}`;
      P.log.unshift({ w: s.week, t: 'good', m });
      return ok(m);
    },
    sell(s, code) {
      const P = aoInit(s), A = P.list[code];
      if (!A || A.own) return err('Nur gekaufte Beteiligungen lassen sich hier verkaufen.');
      const price = Math.round(aoValue(s, A) * A.pct * 0.92 / 1e5) * 1e5;
      s.cash += price; delete P.list[code];
      s.cards = (s.cards || []).filter(c => !(c.kind === 'ao' && c.code === code && c.state === 'open'));
      const m = `Beteiligung am Flughafen ${AP[code].city} verkauft für ${money(price)}.`; P.log.unshift({ w: s.week, t: 'info', m });
      return ok(m);
    },
    card: aoAnswer,
  };
  // Kaufbare Flughäfen: die grössten nach Verkehr, ohne eigene
  function aoCands(s, q) {
    const P = s.apo || { list: {} };
    q = String(q || '').trim().toLowerCase();
    const rows = CODES.filter(c => !AP[c].custom && (!q || c.toLowerCase().includes(q) || AP[c].city.toLowerCase().includes(q)))
      .map(c => ({ c, v: AP[c].pop * AP[c].w * (1 + (AP[c].slot || 0) * 0.4) + (s.bases[c] ? 1e6 : 0) + (P.list[c] ? 2e6 : 0) })).sort((a, b) => b.v - a.v).slice(0, q ? 30 : 16);
    return rows.map(({ c }) => {
      const A = P.list[c] || aoNew(s, c, 0, false), C = aoCalc(s, A, true);
      const max = aoMaxPct(s, c);
      return { code: c, have: P.list[c] ? P.list[c].pct : 0, max, val: Math.max(150e6 * sizeOf(c), C.profit * 52 * AO.mult), pax: C.pax, profit: C.profit, util: C.util, reg: regionOf(c) };
    });
  }
  function aoView(s) {
    const P = aoInit(s);
    const list = Object.values(P.list).map(A => ({ A, C: A.last, ctrl: aoCtrl(A), val: aoValue(s, A), tgt: aoTrafficTarget(s, A) }));
    return { P, list, cards: (s.cards || []).filter(c => c.kind === 'ao'), sold: subSold(s, 'airports') };
  }
  // Bilanz light: Beteiligungen zum Firmenwert
  const aoAssets = s => s.apo ? Object.values(s.apo.list).reduce((x, A) => x + (A.own ? 0 : aoValue(s, A) * A.pct), 0) : 0;

  Object.assign(root.Game, { AO, aoInit, aoView, aoCands, aoCalc, aoValue, aoMaxPct, aoCtrl, ao: AOA });
