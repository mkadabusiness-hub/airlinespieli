// Airlinespieli – Phase 4a: Börse in die Tiefe
// Fundamentaldaten der KI-Airlines, Quartalsberichte, Gewinnwarnungen, Analysten, Ticker, Branchenindex,
// Handel (Markt, Limit, Stop-Loss, Leerverkauf, Markttiefe), Meldeschwellen und Verwaltungsratssitz,
// Kerosin- und Währungsabsicherung, echte Kurse (Start oder Folgen).
// Lädt nach marken.js, ergänzt root.Game und A_ (= G.act). Zufall nur aus eigenem Generator, damit der
// Hauptablauf der Woche unverändert bleibt.
'use strict';

  const SAVE_V = 12; // 12: Nachtrag 4 (a.base, s.priv, s.mgr, Allianz-Zeile) // 11: Nachtrag 3 zu 2b (r.pool, a.only, alle Strecken mit r.fl) // 10: Phase 5/8 (s.seat, s.settings.tax/diff/req…, s.apo, s.htl, s.mro, s.lsg, s.gnd, s.loyx entstehen bei Gebrauch); // 9: Phase 2b (r.fl Wunschflüge, r.mx Massnahmen, entstehen bei Gebrauch) // 8: Phase 6 (s.cargo, Tochter cargo); // 6: Phase 5a (s.vt, s.portal, Tochter portal), 7: Phase 5b (s.tour.cat, s.cards, s.corpDeals, entstehen bei Gebrauch)
  const BX = {
    fee: 0.001, feeMin: 50,              // Handelsgebühr 0,1 %, mindestens $50
    depth: 0.06, turn: 0.02,             // Markttiefe: Kursbewegung = depth × √(dein Volumen / Wochenumsatz), Wochenumsatz = 2 % des Börsenwerts
    maxLong: 1 / 3 - 1e-4,               // ab 33⅓ % Pflichtangebot (kommt mit der Übernahme)
    maxShort: 0.05,                      // höchstens 5 % der Aktien leihbar
    coll: 1.5, warnAt: 0.8, callAt: 0.95, // Sicherheitsleistung 150 % des Verkaufswerts, Zwangseindeckung bei 95 % davon
    steps: [0.03, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30], // Meldeschwellen (Schweizer Regel)
    partner: 0.03, big: 0.10, board: 0.20,
    swapN: 6, swapEvery: 13, swapCut: 0.5, // Slot-Tausch mit Verwaltungsratssitz
    orderWeeks: 13, pullWeeks: 6,
    fuel0: 815, fuelPrem: 0.03,          // Kerosin-Durchschnitt im Spiel (Ereignisse treiben ihn über 780); Terminpreis = erwarteter Preis + 3 % Aufschlag
    maxHedge: 1.2,                       // höchstens 120 % des Wochenverbrauchs abgesichert
    chf0: 0.80, eur0: 1.16, fxVol: 0.011, fxRev: 0.03, fxFee: 0.003,
    fare: 160,                           // Erlös pro Passagier, den du einer KI-Airline abnimmt
    growth: { RYA: 0.06, WIZZ: 0.08, THY: 0.07, EZJ: 0.04, IAG: 0.035, SIA: 0.035 },
    beta: { WIZZ: 1.3, AFKL: 1.2, UAL: 1.15, RYA: 0.9, SIA: 0.8, CX: 0.85 },
    analysts: 7,
  };
  const EURO = new Set('AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'.split(' '));
  const RATING = { buy: 'Kaufen', hold: 'Halten', sell: 'Verkaufen' };
  const woy = w => ((w - 1) % 52) + 1;
  const qLabel = (s, w) => `Q${Math.ceil(woy(w) / 13)}/${s.startYear + Math.floor((w - 1) / 52)}`;
  const mo = x => money(x).replace(/\.$/, ""); // Geldbetrag am Satzende ohne doppelten Punkt
  const bxPc = (x, d) => (x * 100).toFixed(d == null ? 1 : d).replace('.', ',') + ' %';
  const bxCap = (s, id) => s.stocks[id].p * sharesOut(id);

  // ---------- Grundzustand ----------
  function bxInit(s) {
    if (!s.bx) s.bx = { mood: 0, idx: { p: 1000, hist: [1000] }, news: [], orders: [], short: {}, fh: [], real: 'start', pl: 0, fees: 0, n: 1, swap: {}, hedgePL: 0 };
    const B = s.bx;
    if (B.seed == null) B.seed = Math.floor(Math.random() * 1e6); // eigener Börsen-Zufall pro Spiel
    if (!B.fx) B.fx = { chf: BX.chf0, eur: BX.eur0, chfH: [BX.chf0], eurH: [BX.eur0], h: {}, last: null };
    tkInit(s); ownInit(s); // uebernahme.js, boersengang.js
    for (const st of STOCKS.list) {
      const q = s.stocks[st.id]; if (!q) continue;
      if (!q.f) {
        const f = q.f = { t0: s.week, g: BX.growth[st.id] || 0.03, fh: (s.market && s.market.fuel) || BX.fuel0, debt: st.debt || 0, qRev: 0, qProf: 0, qW: 0, qs: [], lf: st.lf || 0.84, lost: 0 };
        f.exp = expQ(s, st, f, s.week, 13 - ((woy(s.week) - 1) % 13));
        q.fair = fairOf(s, st, q);
        rateIt(s, st, q, null);
      }
    }
    return s;
  }

  // ---------- Fundamentaldaten der KI-Airlines ----------
  function bxSeason(region, w) {
    const wy = woy(w), c = peak => Math.cos(2 * Math.PI * (wy - peak) / 52);
    return region === 'EU' ? 1 + 0.15 * c(30) : region === 'AM' ? 1 + 0.08 * c(28) : region === 'ME' ? 1 + 0.06 * c(2) : 1 + 0.05 * c(30);
  }
  function bxDemand(s, st, ash) {
    let d = 1;
    for (const c of s.crises || []) {
      if (c.until < s.week) continue;
      if (c.type === 'pandemic') { const t = s.week - c.start; d *= t < 6 ? 0.3 : 0.3 + 0.7 * Math.min(1, (t - 6) / 30); }
      if (c.type === 'airspace' && (st.region === 'ME' || st.region === 'EU')) d *= st.region === 'ME' ? 0.94 : 0.98;
      if (c.type === 'atc' && st.region === 'EU') d *= 0.97;
    }
    if (ash && st.region === 'EU') d *= 0.7;
    return d;
  }
  const growthF = (f, w) => Math.pow(1 + f.g, (w - f.t0) / 52) * (f.X || 1); // f.X: Zusatzwachstum unter deiner Kontrolle
  // Eine Woche einer KI-Airline: Erlös und Gewinn (ohne Druck durch dich)
  function wkProfit(st, f, w, spot, d, noise) {
    const base = st.rev / 52 * growthF(f, w), sea = bxSeason(st.region, w), a = sea * (0.5 + 0.5 * d);
    const rev = base * sea * d * (1 + noise);
    const fp = st.hedge * f.fh + (1 - st.hedge) * spot;
    const m = st.margin * (f.mAdj || 1);
    const cost = base * ((1 - m - st.fuelShare) * (0.5 + 0.5 * a) + st.fuelShare * a * fp / BX.fuel0);
    return { rev, prof: rev - cost };
  }
  // Erwartung der Analysten: Kerosin kehrt wie am Terminmarkt zum Normalpreis zurück, Krise klingt zur Hälfte ab
  function expQ(s, st, f, w0, n) {
    const d = bxDemand(s, st, false), dA = d + (1 - d) * 0.5;
    let e = 0;
    for (let k = 0; k < n; k++) e += wkProfit(st, f, w0 + k, BX.fuel0 + (s.market.fuel - BX.fuel0) * Math.pow(0.88, k + 1), dA, 0).prof - (f.lost || 0) * 0.6;
    return e;
  }
  function fairOf(s, st, q) {
    const f = q.f, w = s.week, G = growthF(f, w), normal = st.rev * G * st.margin * (f.mLong || 1);
    // Abweichung vom saisonal normalen Gewinn (Kerosin $780, keine Krise), aufs Jahr gerechnet
    const qs = f.qs.slice(-4), dev = qs.length ? qs.reduce((x, y) => x + y.prof - (y.norm != null ? y.norm : y.prof), 0) * 4 / qs.length : 0;
    const earn = clamp(1 + 0.35 * dev / normal, 0.3, 2);
    const fairCap = Math.max(0.25 * st.cap, st.cap * G * earn * Math.exp(0.25 * ((s.bx && s.bx.mood) || 0)) - (f.debt - (st.debt || 0)) * 0.2);
    return fairCap / sharesOut(st.id);
  }
  function rateIt(s, st, q, tick) {
    const tgt = q.fair * (1 + 0.03 * ((s.bx && s.bx.mood) || 0)), up = tgt / q.p - 1, N = BX.analysts;
    const buy = clamp(Math.round(2.5 + up * 12), 0, N), sell = clamp(Math.round(1.5 - up * 10), 0, N - buy), hold = N - buy - sell;
    const r = buy >= 4 ? 'buy' : sell >= 3 ? 'sell' : 'hold';
    const prev = q.f.an && q.f.an.r;
    q.f.an = { buy, hold, sell, r, tgt: Math.round(tgt * 100) / 100, w: s.week };
    if (tick && prev && prev !== r) {
      const upg = (r === 'buy' && prev !== 'buy') || (r === 'hold' && prev === 'sell');
      q.p *= upg ? 1.02 : 0.98;
      tick(st.id, upg ? 'good' : 'bad', `Analysten ${upg ? 'stufen' : 'senken'} ${st.name} ${upg ? 'hoch' : 'ab'}: «${RATING[r]}», Kursziel $${tgt.toFixed(2)}.`);
    }
  }
  const bxMine = (s, id) => !!((s.port[id] && s.port[id].sh > 0) || s.bx.short[id] || s.bx.orders.some(o => o.id === id));

  // ---------- Wochenlauf (aus simulateWeek) ----------
  // ctx: eps (je Aktie ein Zufallswert aus dem Hauptablauf), mkt, dFuel, taken, fuelEv, ash, news
  function bxWeek(s, ctx) {
    bxInit(s);
    const w = s.week, B = s.bx, rb = rngFrom(w * 4099 + 77 + B.seed), wy = woy(w), news = ctx.news;
    const tick = (id, t, m, force) => {
      B.news.unshift({ w, id, t, m }); if (B.news.length > 40) B.news.length = 40;
      if (force || (id && bxMine(s, id))) news.push({ t, m });
    };
    // Börsenstimmung
    const crisis = (s.crises || []).some(c => (c.type === 'pandemic' || c.type === 'oil') && c.until >= w);
    const m0 = B.mood;
    B.mood = clamp(B.mood + 0.15 * ((crisis ? -0.6 : 0) - B.mood) + gauss(rb) * 0.1, -1, 1);
    const mkt = ctx.mkt + 0.08 * (B.mood - m0);
    if (B.mood < -0.45 && m0 >= -0.45) tick(null, 'bad', 'Börsenstimmung kippt: Anleger flüchten aus Airline-Aktien.', true);
    if (B.mood > 0.3 && m0 <= 0.3) tick(null, 'good', 'Börsenstimmung euphorisch: Airline-Aktien sind gefragt.');
    // Echte Kurse folgen
    if (B.real === 'follow' && s.quotesAsOf !== STOCKS.asof) {
      for (const st of STOCKS.list) s.stocks[st.id].pull = { to: st.price, left: BX.pullWeeks };
      s.quotesAsOf = STOCKS.asof;
      tick(null, 'info', `Neue echte Kurse (${STOCKS.asofLabel}): die Spielkurse nähern sich ihnen in ${BX.pullWeeks} Wochen an.`, true);
    }
    const qEnd = wy % 13 === 0, warnW = wy % 13 === 8;
    let capSum = 0, cap0Sum = 0;
    STOCKS.list.forEach((st, i) => {
      const q = s.stocks[st.id], f = q.f;
      f.fh += (s.market.fuel - f.fh) / 20;
      const d = bxDemand(s, st, ctx.ash);
      const pw = wkProfit(st, f, w, s.market.fuel, d, gauss(rb) * 0.015);
      f.lost = (ctx.taken[st.id] || 0) * BX.fare;
      f.qRev += pw.rev - f.lost; f.qProf += pw.prof - f.lost * 0.6; f.qW++;
      f.qNorm = (f.qNorm || 0) + wkProfit(st, f, w, BX.fuel0, 1, 0).prof;
      f.lf = clamp(st.lf * (0.8 + 0.2 * d) * (0.97 + 0.2 * (bxSeason(st.region, w) - 1)), 0.3, 0.97);
      f.debt -= (pw.prof - f.lost * 0.6) * 0.5;
      let jump = 0;
      const floor = 0.01 * st.rev / 4;
      if (warnW && f.exp != null) {
        const proj = f.qProf + expQ(s, st, f, w + 1, 13 - (wy % 13));
        const gap = (proj - f.exp) / Math.max(Math.abs(f.exp), floor);
        if (gap < -0.35) { jump = clamp(0.2 * gap, -0.12, -0.02); tick(st.id, 'bad', `Gewinnwarnung: ${st.name} erwartet für ${qLabel(s, w)} nur noch ${money(proj)} statt ${mo(f.exp)}.`); f.exp = proj; }
        else if (gap > 0.35) { jump = clamp(0.15 * gap, 0.02, 0.08); tick(st.id, 'good', `${st.name} hebt die Prognose an: ${money(proj)} statt ${money(f.exp)} für ${qLabel(s, w)}.`); f.exp = proj; }
      }
      if (qEnd) {
        const sr = (f.qProf - f.exp) / Math.max(Math.abs(f.exp), floor);
        jump += clamp(0.25 * sr, -0.15, 0.15);
        f.qs.push({ q: qLabel(s, w), w, rev: Math.round(f.qRev), prof: Math.round(f.qProf), exp: Math.round(f.exp), norm: Math.round(f.qNorm || 0) });
        if (f.qs.length > 8) f.qs.shift();
        const beat = f.qProf >= f.exp;
        tick(st.id, Math.abs(sr) < 0.1 ? 'info' : beat ? 'good' : 'bad', `Quartalsbericht ${st.name} ${qLabel(s, w)}: Gewinn ${money(f.qProf)}, erwartet ${money(f.exp)} (${beat ? 'über' : 'unter'} Erwartung). Kurs ${jump >= 0 ? '+' : ''}${bxPc(jump)}.`);
        f.qRev = 0; f.qProf = 0; f.qW = 0; f.qNorm = 0;
        f.exp = expQ(s, st, f, w + 1, 13) * (1 + gauss(rb) * 0.04);
      }
      q.fair = fairOf(s, st, q);
      const oilS = 0.45 * st.fuelShare / 0.28 * (1 - 0.5 * st.hedge);
      let ret = (BX.beta[st.id] || 1) * mkt - oilS * ctx.dFuel + ctx.eps[i] * st.vol * 0.85 + 0.04 * Math.log(q.fair / q.p) + jump;
      if (ctx.fuelEv) ret -= 0.02;
      if (ctx.ash && st.region === 'EU') ret -= 0.03;
      if (q.pull) {
        ret = Math.log(q.pull.to / q.p) / q.pull.left + 0.3 * ret;
        if (--q.pull.left <= 0) delete q.pull;
      }
      const p0 = q.p;
      q.p = Math.max(0.05, q.p * Math.exp(ret));
      if (!jump && Math.abs(q.p / p0 - 1) > 0.09) tick(st.id, q.p > p0 ? 'good' : 'bad', `${st.name} ${q.p > p0 ? 'springt' : 'stürzt'} ${bxPc(q.p / p0 - 1)} – ${q.p > p0 ? 'Käufer greifen zu' : 'Verkaufsdruck'}.`);
      if (qEnd) rateIt(s, st, q, tick);
      q.hist.push(Math.round(q.p * 100) / 100); if (q.hist.length > 104) q.hist.shift();
      q.vol = 0;
      capSum += q.p * sharesOut(st.id); cap0Sum += st.cap;
    });
    if (Math.abs(ctx.dFuel) > 0.08) tick(null, ctx.dFuel > 0 ? 'bad' : 'good', `Kerosin ${ctx.dFuel > 0 ? '+' : ''}${bxPc(ctx.dFuel)}: ${ctx.dFuel > 0 ? 'Airline-Aktien unter Druck' : 'Rückenwind für Airline-Aktien'}.`);
    B.idx.p = cap0Sum ? 1000 * capSum / cap0Sum : 1000;
    B.idx.hist.push(Math.round(B.idx.p * 10) / 10); if (B.idx.hist.length > 104) B.idx.hist.shift();

    tkWeek(s, rb, qEnd);       // uebernahme.js
    ownWeek(s, rb, qEnd, tick); // boersengang.js
    // Aufträge, Leerverkäufe
    runOrders(s, tick);
    for (const id in B.short) {
      const S_ = B.short[id], st = STOCK[id], cur = S_.sh * s.stocks[id].p;
      if (w % 13 === 0 && st.div) { const dv = cur * st.div / 4; s.cash -= dv; B.pl -= dv; news.push({ t: 'bad', m: `Leerverkauf ${st.name}: du zahlst die Dividende an den Verleiher (${money(dv)}).` }); }
      if (cur >= S_.coll * BX.callAt) {
        const r = coverIt(s, id, 1, true);
        tick(id, 'bad', `Zwangseindeckung ${st.name}: der Kurs ist zu stark gestiegen, die Sicherheit ist aufgebraucht. ${r.msg}`, true);
      } else if (cur >= S_.coll * BX.warnAt && !S_.warned) { S_.warned = 1; news.push({ t: 'bad', m: `Leerverkauf ${st.name}: Sicherheit wird knapp (${bxPc(cur / S_.coll, 0)} genutzt). Schiess Sicherheit nach oder decke ein, sonst wird zwangsweise eingedeckt.` }); }
      else if (cur < S_.coll * (BX.warnAt - 0.1)) S_.warned = 0;
    }

    // Währungen (eigener Zufall, sicherer Hafen Franken in Krisen)
    const X = B.fx;
    X.chf = clamp(X.chf * Math.exp(-BX.fxRev * Math.log(X.chf / BX.chf0) + gauss(rb) * BX.fxVol - (crisis ? 0.004 : 0)), 0.55, 1.1);
    X.eur = clamp(X.eur * Math.exp(-BX.fxRev * Math.log(X.eur / BX.eur0) + gauss(rb) * BX.fxVol), 0.85, 1.5);
    X.chfH.push(Math.round(X.chf * 10000) / 10000); if (X.chfH.length > 104) X.chfH.shift();
    X.eurH.push(Math.round(X.eur * 10000) / 10000); if (X.eurH.length > 104) X.eurH.shift();
    for (const k of ['chf', 'eur']) if (X.h[k] && X.h[k].until < w + 1) { news.push({ t: 'info', m: `Währungsabsicherung ${k === 'chf' ? 'Franken' : 'Euro'} läuft aus.` }); delete X.h[k]; }
    // Kerosin-Termingeschäfte, die abgelaufen sind
    B.fh = B.fh.filter(c => { if (c.until < w + 1) { news.push({ t: c.pl >= 0 ? 'good' : 'bad', m: `Kerosin-Termingeschäft (${fmt(c.t)} t/Woche zu $${fmt(c.px)}) beendet: Ergebnis ${mo(c.pl)}.` }); return false; } return true; });
  }

  // Kosten der Absicherungen und Währungseffekt (aus simulateWeek, vor der Konzern-Rechnung)
  function bxCosts(s, cost, rs) {
    bxInit(s);
    const B = s.bx, w = s.week, spot = s.market.fuel;
    let settle = 0;
    for (const c of B.fh) if (c.from <= w && c.until >= w) { const v = (spot - c.px) * c.t; c.pl += v; settle += v; }
    if (settle) { cost.hedge = -settle; B.hedgePL += settle; }
    const X = B.fx, bases = Object.keys(s.bases), ch = bases.filter(c => AP[c].cc === 'CH').length;
    const chfCost = ((cost.staff || 0) + (cost.overhead || 0) + (cost.hire || 0)) * (bases.length ? ch / bases.length : 0);
    let eurRev = 0;
    for (const rt of s.routes) if (rs[rt.id] && (EURO.has(AP[rt.a].cc) || EURO.has(AP[rt.b].cc))) eurRev += rs[rt.id].rev * 0.5;
    const blend = (k, spotR) => X.h[k] ? X.h[k].share * X.h[k].rate + (1 - X.h[k].share) * spotR : spotR;
    const eff = chfCost * (BX.chf0 / blend('chf', X.chf) - 1) - eurRev * (blend('eur', X.eur) / BX.eur0 - 1);
    const raw = chfCost * (BX.chf0 / X.chf - 1) - eurRev * (X.eur / BX.eur0 - 1);
    X.last = { chfCost, eurRev, eff, raw, w };
    if (Math.abs(eff) > 0.5) cost.fx = eff;
  }

  // ---------- Handel ----------
  function impactOf(s, id, val) {
    const v0 = s.stocks[id].vol || 0, wv = BX.turn * bxCap(s, id);
    return Math.min(0.5, BX.depth * (Math.sqrt((v0 + val) / wv) - Math.sqrt(v0 / wv)));
  }
  function fill(s, id, side, val) {
    const q = s.stocks[id], m = impactOf(s, id, val), px = q.p * (1 + side * m / 2);
    q.vol = (q.vol || 0) + val; q.p = Math.max(0.05, q.p * (1 + side * m));
    return { px, m };
  }
  const feeOf = v => Math.max(BX.feeMin, v * BX.fee);
  // Meldeschwellen: Meldung, Kursreaktion, Wirkung
  function stakeNews(s, id, before, after) {
    const st = STOCK[id], up = BX.steps.filter(x => before < x && after >= x), down = BX.steps.filter(x => before >= x && after < x);
    if (!up.length && !down.length) return '';
    const q = s.stocks[id];
    const top = up.length ? up[up.length - 1] : down[0];
    q.p *= up.length ? (top >= BX.big ? 1.03 : 1.015) : 0.99;
    const m = `Meldung an die Börse: ${s.name} hält ${up.length ? 'jetzt über' : 'nur noch unter'} ${bxPc(top, 0)} an ${st.name}.`;
    s.bx.news.unshift({ w: s.week, id, t: 'info', m }); if (s.bx.news.length > 40) s.bx.news.length = 40;
    s.log.unshift({ w: s.week, t: 'info', m });
    let note = ' Meldepflicht: Die Börse erfährt es, der Kurs reagiert.';
    if (before < BX.partner && after >= BX.partner) note += ` Ab jetzt Partner: ${st.name} führt keinen Preiskampf mehr gegen dich.`;
    if (before < BX.big && after >= BX.big) note += ` Grossaktionär: ${st.name} steigt nicht mehr neu auf deinen Routen ein.`;
    if (before < BX.board && after >= BX.board) note += ` Sitz im Verwaltungsrat: Codeshare mit allen Airlines der Gruppe, Slot-Tausch an ihren Drehkreuzen, bessere Chancen in ihrer Allianz.`;
    if (before >= BX.board && after < BX.board) note += ' Du verlierst den Sitz im Verwaltungsrat (Codeshare und Slot-Tausch enden).';
    return note;
  }
  function buyStock(s, id, usd, auto) {
    if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
    const st = STOCK[id]; if (!st) return err('Unbekannte Aktie');
    if (s.bx.short[id]) return err(`Du hast ${st.name} leerverkauft. Decke zuerst ein.`);
    usd = Math.floor(usd);
    const h = s.port[id] || { sh: 0, cost: 0 }, q = s.stocks[id];
    if (s.bx.bid && s.bx.bid.id === id) return err('Während deines Übernahmeangebots kaufst du nur über das Angebot.');
    const cap = longCap(s, id), capTxt = st.maxForeign && cap <= st.maxForeign ? `${bxPc(st.maxForeign, 1)} (gesetzliche Grenze für Ausländer)` : cap > BX.maxLong ? bxPc(cap, 0) : '33⅓ %';
    const room = (sharesOut(id) * cap - h.sh) * q.p;
    if (room <= q.p) return err(cap === BX.maxLong ? 'Mehr als 33⅓ % geht nur mit einem öffentlichen Übernahmeangebot an alle Aktionäre (im Fenster der Aktie).' : `Mehr geht nicht: Grenze ${capTxt}.`);
    let note = '';
    if (usd > room * 0.97) { usd = Math.floor(room * 0.97); note = ` (begrenzt auf knapp ${capTxt})`; }
    const fee = feeOf(usd);
    if (usd + fee > s.cash) return err('Zu wenig Geld.');
    const before = stakeOf(s, id), p0 = q.p;
    const f = fill(s, id, 1, usd), sh = usd / f.px;
    h.sh += sh; h.cost += usd; s.port[id] = h; s.cash -= usd + fee; s.bx.fees += fee;
    const mp = s.bx.maxPaid[id]; if (!mp || f.px >= mp.px || s.week - mp.w > 52) s.bx.maxPaid[id] = { px: f.px, w: s.week };
    note += stakeNews(s, id, before, stakeOf(s, id));
    const mv = q.p / p0 - 1;
    const msg = `${fmt(sh)} Aktien ${st.name} gekauft zu Ø $${f.px.toFixed(2)} (${money(usd)})${mv > 0.005 ? `, dein Kauf treibt den Kurs um ${bxPc(mv)}` : ''}.${note}`;
    s.log.unshift({ w: s.week, t: 'info', m: (auto ? 'Auftrag ausgeführt: ' : '') + msg });
    return ok(msg);
  }
  function sellStock(s, id, frac, auto) {
    const st = STOCK[id], h = s.port[id];
    if (!st || !h || h.sh <= 0) return err('Du hast keine Aktien davon.');
    const sh = h.sh * clamp(frac, 0, 1); if (!(sh > 0)) return err('Menge wählen');
    const before = stakeOf(s, id), q = s.stocks[id], p0 = q.p;
    const f = fill(s, id, -1, sh * q.p), v = sh * f.px, fee = feeOf(v);
    const costPart = h.cost * sh / h.sh;
    h.sh -= sh; h.cost -= costPart; s.cash += v - fee; s.bx.fees += fee;
    if (h.sh < 1e-6) delete s.port[id];
    const pl = v - costPart; s.bx.pl += pl;
    const note = stakeNews(s, id, before, stakeOf(s, id)), mv = 1 - q.p / p0;
    const msg = `Aktien ${st.name} verkauft zu Ø $${f.px.toFixed(2)} für ${money(v)} (${pl >= 0 ? 'Gewinn' : 'Verlust'} ${money(pl)})${mv > 0.005 ? `, Kurs −${bxPc(mv)} durch deinen Verkauf` : ''}.${note}`;
    s.log.unshift({ w: s.week, t: pl >= 0 ? 'good' : 'bad', m: (auto ? 'Auftrag ausgeführt: ' : '') + msg });
    return ok(msg);
  }
  function shortIt(s, id, usd) {
    if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
    const st = STOCK[id]; if (!st) return err('Unbekannte Aktie');
    if (s.port[id]) return err(`Du besitzt Aktien von ${st.name}. Verkaufe sie zuerst, bevor du leerverkaufst.`);
    usd = Math.floor(usd);
    const S_ = s.bx.short[id] || { sh: 0, coll: 0, entry: 0 }, q = s.stocks[id];
    const room = (sharesOut(id) * BX.maxShort - S_.sh) * q.p;
    if (room <= q.p) return err(`Mehr als ${bxPc(BX.maxShort, 0)} der Aktien kann man nicht ausleihen.`);
    usd = Math.min(usd, Math.floor(room));
    const fee = feeOf(usd), extra = (BX.coll - 1) * usd;
    if (extra + fee > s.cash) return err(`Zu wenig Geld für die Sicherheit: du musst ${money(extra + fee)} hinterlegen (Erlös plus ${bxPc(BX.coll - 1, 0)}).`);
    const f = fill(s, id, -1, usd), sh = usd / f.px, got = usd;
    S_.entry = (S_.entry * S_.sh + f.px * sh) / (S_.sh + sh);
    S_.sh += sh; S_.coll += BX.coll * got; s.bx.short[id] = S_;
    s.cash += got - BX.coll * got - fee; s.bx.fees += fee;
    const msg = `Leerverkauf: ${fmt(sh)} Aktien ${st.name} geliehen und zu Ø $${f.px.toFixed(2)} verkauft. Gesperrte Sicherheit ${mo(S_.coll)}. Steigt der Kurs um rund ${bxPc(BX.callAt * BX.coll - 1, 0)}, wird zwangsweise eingedeckt.`;
    s.log.unshift({ w: s.week, t: 'info', m: msg });
    return ok(msg);
  }
  function coverIt(s, id, frac, auto) {
    const S_ = s.bx.short[id], st = STOCK[id];
    if (!S_) return err('Kein Leerverkauf offen.');
    frac = clamp(frac, 0, 1); if (!(frac > 0)) return err('Menge wählen');
    const sh = S_.sh * frac, q = s.stocks[id];
    const f = fill(s, id, 1, sh * q.p), c = sh * f.px, fee = feeOf(c), coll = S_.coll * frac;
    const pl = sh * S_.entry - c;
    s.cash += coll - c - fee; s.bx.fees += fee; s.bx.pl += pl;
    S_.sh -= sh; S_.coll -= coll;
    if (S_.sh < 1e-6) delete s.bx.short[id];
    const msg = `${fmt(sh)} Aktien ${st.name} zurückgekauft zu Ø $${f.px.toFixed(2)}: ${pl >= 0 ? 'Gewinn' : 'Verlust'} ${mo(pl)}.`;
    s.log.unshift({ w: s.week, t: pl >= 0 ? 'good' : 'bad', m: (auto ? 'Eingedeckt: ' : '') + msg });
    return ok(msg);
  }
  function addColl(s, id, usd) {
    const S_ = s.bx.short[id]; if (!S_) return err('Kein Leerverkauf offen.');
    if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
    if (usd > s.cash) return err('Zu wenig Geld.');
    s.cash -= usd; S_.coll += usd; S_.warned = 0;
    return ok(`Sicherheit ${STOCK[id].name} um ${money(usd)} erhöht: jetzt ${mo(S_.coll)}.`);
  }
  // Aufträge: limit (kaufen ≤ Preis, verkaufen ≥ Preis), stop (Stop-Loss verkaufen ≤ Preis, Leerverkauf eindecken ≥ Preis)
  const ORDER = {
    buyLim: { name: 'Limit kaufen', hit: (p, x) => p <= x },
    sellLim: { name: 'Limit verkaufen', hit: (p, x) => p >= x },
    stop: { name: 'Stop-Loss', hit: (p, x) => p <= x },
    coverStop: { name: 'Stop eindecken', hit: (p, x) => p >= x },
    coverLim: { name: 'Limit eindecken', hit: (p, x) => p <= x },
  };
  function bxOrder(s, id, kind, px, amt) {
    const st = STOCK[id], O = ORDER[kind]; if (!st || !O) return err('Ungültiger Auftrag');
    if (!(num(px) > 0)) return err('Bitte einen Kurs eingeben.');
    const p = s.stocks[id].p;
    if (kind === 'buyLim') { if (!(num(amt) > 0)) return err('Bitte einen Betrag eingeben.'); if (s.bx.short[id]) return err('Zuerst eindecken.'); }
    else if (kind === 'sellLim' || kind === 'stop') { if (!s.port[id]) return err('Du hast keine Aktien davon.'); amt = clamp(amt || 1, 0.01, 1); }
    else { if (!s.bx.short[id]) return err('Kein Leerverkauf offen.'); amt = clamp(amt || 1, 0.01, 1); }
    if (O.hit(p, px) && kind !== 'buyLim' && kind !== 'sellLim') return err(`Der Kurs ($${p.toFixed(2)}) hat diese Schwelle schon erreicht. Handle direkt.`);
    if (s.bx.orders.length >= 20) return err('Höchstens 20 offene Aufträge.');
    s.bx.orders.push({ n: s.bx.n++, id, kind, px: Math.round(px * 100) / 100, amt, until: s.week + BX.orderWeeks });
    return ok(`${O.name} ${st.name} bei $${(+px).toFixed(2)} erfasst. Geprüft wird am Wochenende, gültig ${BX.orderWeeks} Wochen.`);
  }
  function cancelOrder(s, n) {
    const i = s.bx.orders.findIndex(o => o.n === n); if (i < 0) return err('Auftrag nicht gefunden.');
    s.bx.orders.splice(i, 1); return ok('Auftrag gelöscht.');
  }
  function runOrders(s, tick) {
    const B = s.bx, keep = [];
    for (const o of B.orders) {
      const st = STOCK[o.id], p = s.stocks[o.id].p;
      if (!st) continue;
      if (!ORDER[o.kind].hit(p, o.px)) {
        if (o.until <= s.week) s.log.unshift({ w: s.week, t: 'info', m: `Auftrag ${ORDER[o.kind].name} ${st.name} bei $${o.px.toFixed(2)} ist abgelaufen.` });
        else keep.push(o);
        continue;
      }
      let r;
      if (o.kind === 'buyLim') r = buyStock(s, o.id, o.amt, true);
      else if (o.kind === 'sellLim' || o.kind === 'stop') r = s.port[o.id] ? sellStock(s, o.id, o.amt, true) : err('keine Aktien mehr');
      else r = s.bx.short[o.id] ? coverIt(s, o.id, o.amt, true) : err('kein Leerverkauf mehr');
      tick(o.id, r.ok ? 'info' : 'bad', `${ORDER[o.kind].name} ${st.name} bei $${o.px.toFixed(2)}: ${r.ok ? 'ausgeführt' : 'nicht ausgeführt (' + r.msg + ')'}.`, true);
    }
    B.orders = keep;
  }
  function syncQuotes(s) {
    for (const st of STOCKS.list) { const q = s.stocks[st.id]; q.p = st.price; q.hist.push(st.price); delete q.pull; }
    s.quotesAsOf = STOCKS.asof;
    s.log.unshift({ w: s.week, t: 'info', m: `Aktienkurse auf echte Werte gesetzt (Stand ${STOCKS.asofLabel}).` });
    return ok('Echte Kurse übernommen');
  }
  function setReal(s, mode) {
    if (mode !== 'start' && mode !== 'follow') return err('Ungültig');
    s.bx.real = mode;
    return ok(mode === 'follow' ? 'Echte Kurse folgen: neue Kurse ziehen die Spielkurse sanft mit.' : 'Echte Kurse nur als Start, danach simuliert.');
  }

  // ---------- Verwaltungsratssitz ----------
  const boardSeat = (s, name) => !!(GROUP_OF[name] && s.port && s.port[GROUP_OF[name]] && stakeOf(s, GROUP_OF[name]) >= BX.board);
  function swapHubs(id) {
    const out = new Set();
    for (const c of STOCK[id].carriers) for (const h of HUB_OF[c] || []) if (AP[h] && AP[h].slot > 0) out.add(h);
    return [...out];
  }
  function slotSwap(s, id, code, w, n) {
    const st = STOCK[id]; if (!st) return err('Unbekannt');
    if (stakeOf(s, id) < BX.board) return err(`Slot-Tausch braucht einen Sitz im Verwaltungsrat (ab ${bxPc(BX.board, 0)}).`);
    if (!swapHubs(id).includes(code)) return err('Das ist kein Drehkreuz dieser Gruppe.');
    const last = s.bx.swap[id];
    if (last != null && s.week - last < BX.swapEvery) return err(`Nächster Slot-Tausch mit ${st.name} ab Woche ${weekLabel(s, last + BX.swapEvery)}.`);
    n = Math.round(n); if (!(n >= 1 && n <= BX.swapN)) return err(`1 bis ${BX.swapN} Slots`);
    if (!WIN_KEYS.includes(w)) return err('Zeitfenster wählen');
    const c = Math.round(slotPrice(s, code, w) * BX.swapCut * n);
    if (c > s.cash) return err('Zu wenig Geld.');
    s.cash -= c; (s.slots[code] = s.slots[code] || emptySlots())[w] += n; s.bx.swap[id] = s.week;
    const m = `Slot-Tausch mit ${st.name}: ${n} Slots in ${AP[code].city} (${w}) für ${money(c)} übernommen.`;
    s.log.unshift({ w: s.week, t: 'good', m });
    return ok(m);
  }

  // ---------- Absicherung ----------
  function fwdFuel(s, n) {
    const spot = s.market.fuel, oil = (s.crises || []).some(c => c.type === 'oil' && c.until >= s.week);
    const k = oil ? 0.96 : 0.88, avg = BX.fuel0 + (spot - BX.fuel0) * k * (1 - Math.pow(k, n)) / ((1 - k) * n);
    return Math.round(avg * (1 + BX.fuelPrem));
  }
  const fuelNeed = s => (s.last && s.last.fuelT) || 0;
  const hedgedT = s => s.bx.fh.filter(c => c.until >= s.week).reduce((x, c) => x + c.t, 0);
  function hedgeFuel(s, share, n) {
    const need = fuelNeed(s); if (need < 1) return err('Fliege zuerst eine Woche, damit dein Verbrauch bekannt ist.');
    if (![13, 26, 52].includes(n)) return err('Laufzeit 13, 26 oder 52 Wochen');
    const t = Math.round(need * clamp(share, 0.05, 1));
    if (hedgedT(s) + t > need * BX.maxHedge) return err(`Mehr als ${bxPc(BX.maxHedge, 0)} deines Wochenverbrauchs wäre Spekulation – die Bank macht nicht mit.`);
    const px = fwdFuel(s, n);
    s.bx.fh.push({ t, px, from: s.week, until: s.week + n - 1, pl: 0 });
    const m = `Kerosin-Termingeschäft: ${fmt(t)} t pro Woche zu $${fmt(px)}/t für ${n} Wochen. Liegt der Marktpreis höher, zahlt die Bank dir die Differenz, liegt er tiefer, zahlst du.`;
    s.log.unshift({ w: s.week, t: 'info', m });
    return ok(m);
  }
  function hedgeFx(s, k, share, n) {
    if (k !== 'chf' && k !== 'eur') return err('Ungültig');
    if (![13, 26, 52].includes(n)) return err('Laufzeit 13, 26 oder 52 Wochen');
    const X = s.bx.fx;
    if (!share) { delete X.h[k]; return ok('Währungsabsicherung aufgehoben.'); }
    const rate = X[k] * (1 - BX.fxFee);
    X.h[k] = { share: clamp(share, 0.25, 1), rate, from: s.week, until: s.week + n - 1 };
    return ok(`${k === 'chf' ? 'Franken-Kosten' : 'Euro-Erlöse'} zu ${bxPc(X.h[k].share, 0)} abgesichert, Kurs ${rate.toFixed(4)} für ${n} Wochen.`);
  }

  // ---------- Ansichten ----------
  function stockView(s, id) {
    const st = STOCK[id], q = s.stocks[id], f = q.f, so = sharesOut(id);
    const qs = f.qs.slice(-4), miss = (4 - qs.length) / 4, G = Math.pow(1 + f.g, (s.week - f.t0) / 52);
    const ttm = qs.reduce((x, y) => x + y.prof, 0) + miss * st.rev * G * st.margin;   // fehlende Quartale: normaler Wert
    const revY = qs.reduce((x, y) => x + y.rev, 0) + miss * st.rev * G;
    const cap = q.p * so;
    return { st, q, f, cap, ttm, revY, margin: revY ? ttm / revY : 0, pe: ttm > 0 ? cap / ttm : null, nextQ: 13 - ((woy(s.week) - 1) % 13), stake: stakeOf(s, id), short: s.bx.short[id] || null, board: stakeOf(s, id) >= BX.board, hubs: swapHubs(id) };
  }
  function shortValue(s) { let v = 0; for (const id in s.bx ? s.bx.short : {}) { const S_ = s.bx.short[id]; v += S_.coll - S_.sh * s.stocks[id].p; } return v; }

  // isAllied und portfolioValue aus früheren Dateien bekommen den Verwaltungsratssitz bzw. Leerverkäufe dazu (siehe basis.js, personal.js)
  Object.assign(A_, { buyStock, sellStock, syncQuotes });
  const BXA = { buy: buyStock, sell: sellStock, short: shortIt, cover: coverIt, addColl, order: bxOrder, cancel: cancelOrder, real: setReal, sync: syncQuotes, slotSwap, hedgeFuel, hedgeFx };
  Object.assign(root.Game, { bx: BXA, BX, SAVE_V, ORDER, RATING, bxInit, stockView, fwdFuel, fuelNeed, hedgedT, impactOf, boardSeat, swapHubs, qLabel, shortValue, EURO });
