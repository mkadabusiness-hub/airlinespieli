// Airlinespieli – Nachtrag 4 D und E: Marwen als Person (Privatvermögen) und Konzern-Führung (C-Level)
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
// D: s.priv = { cash, sal, payout, optF, divs, salTot, dep: { stockId: Aktien }, hist }. Firmengeld (s.cash) ist nicht Privatgeld.
//    Marwens Anteil an der Holding = (vor Börsengang 100 %, danach Aktien ohne Publikum) × optF (Verwässerung durch Aktienoptionen).
// E: s.mgr = { coo|cfo|cmo|cto: { name, stars, since, opt, last } }. Tochter-Chefs (konzern.js) bekommen ebenfalls t.chef.opt.
//    Gute Manager verbessern ihren Bereich messbar, schlechte machen Fehler. Aktienoptionen: mehr Wirkung, weniger Fehler,
//    kosten aber Anteile (Verwässerung jedes Quartal).
'use strict';

  const PRIV = { sal0: 20000, salMax: 400000, payMax: 0.5, fee: 0.002 };
  const CX = {
    coo: { name: 'COO', t: 'Betrieb', area: 'Crew, Flughafen- und Passagierkosten', keys: ['crew', 'airport', 'pax'], k: 0.015, info: 'Führt den Flugbetrieb. Ein guter COO senkt Crew-, Flughafen- und Passagierkosten.' },
    cfo: { name: 'CFO', t: 'Finanzen', area: 'Kerosin, Leasing, Steuern', keys: ['fuel', 'lease', 'tax'], k: 0.012, info: 'Verhandelt Kerosin, Leasingraten und Steuern. Ein guter CFO senkt diese Kosten.' },
    cmo: { name: 'CMO', t: 'Marketing', area: 'Ticketumsatz', rev: true, k: 0.006, info: 'Verantwortet Marke, Preise und Werbung. Ein guter CMO bringt mehr Ticketumsatz.' },
    cto: { name: 'CTO', t: 'Technik & IT', area: 'Wartung, Checks, IT und Vertrieb', keys: ['mx', 'checks', 'wifi', 'vertrieb', 'rm'], k: 0.02, info: 'Führt Technik und IT. Ein guter CTO senkt Wartung, Checks und IT-Kosten.' },
  };
  const CX_KEYS = Object.keys(CX);
  const CX_PAY = stars => 4000 + 3000 * stars; // pro Woche
  // Aktienoptionen: Wirkung ×, Fehler ×, Verwässerung pro Quartal (Anteil an der Holding)
  const OPT = [
    { n: 'Keine', mul: 1, err: 1, dil: 0 },
    { n: 'Normal', mul: 1.15, err: 0.8, dil: 0.0008 },
    { n: 'Grosszügig', mul: 1.3, err: 0.6, dil: 0.002 },
  ];
  const optOf = m => OPT[(m && m.opt) || 0] || OPT[0];
  const CX_FIRST = ['Elena', 'Daniel', 'Mira', 'Tobias', 'Hana', 'Karim', 'Sophie', 'Adrian', 'Lea', 'Omar', 'Julia', 'Felix', 'Noor', 'Patrick', 'Ines', 'Rafael'];
  const CX_LAST = ['Schmid', 'Weber', 'Aziz', 'Fischer', 'Wyss', 'Lombardi', 'Haas', 'Saleh', 'Baumann', 'Conti', 'Graf', 'Rahman', 'Kälin', 'Marino', 'Vogel', 'Darwish'];

  // ---------- D: Privatvermögen ----------
  function privInit(s) {
    const P = s.priv = s.priv || {};
    if (P.cash == null) P.cash = 0;
    if (P.sal == null) P.sal = PRIV.sal0;
    if (P.payout == null) P.payout = 0;
    if (P.optF == null) P.optF = 1;
    if (P.divs == null) P.divs = 0;
    if (P.salTot == null) P.salTot = 0;
    if (!P.dep) P.dep = {};
    if (!P.hist) P.hist = [];
    if (!s.mgr) s.mgr = {};
    return P;
  }
  // Marwens Anteil an der Holding (0..1)
  function myFrac(s) {
    const P = privInit(s), pub = s.ipo ? (s.ipo.shares - s.ipo.outside) / s.ipo.shares : 1;
    return clamp(pub * P.optF, 0, 1);
  }
  const holdValue = s => s.ipo ? s.ipo.price * s.ipo.shares : valuation(s);
  const depValue = s => Object.entries(privInit(s).dep).reduce((x, [id, n]) => x + (s.stocks[id] ? s.stocks[id].p * n : 0), 0);
  function netWorth(s) { const P = privInit(s); return P.cash + depValue(s) + myFrac(s) * holdValue(s); }
  const payoutOf = s => s.ipo ? (s.ipo.payout || 0) : privInit(s).payout;
  // Kostenzeile «Gehalt Marwen» (vor dem Gewinn)
  const privCost = s => privInit(s).sal;
  // Nach dem Gewinn: Gehalt und Dividende auf das Privatkonto, Depot-Dividenden, Verwässerung, Verlauf
  function privWeek(s, profit, news) {
    const P = privInit(s);
    P.cash += P.sal; P.salTot += P.sal;
    const pay = payoutOf(s);
    if (profit > 0 && pay > 0) { const d = profit * pay * myFrac(s); s.cash -= d; P.cash += d; P.divs += d; P.lastDiv = d; } else P.lastDiv = 0;
    if (s.week % 13 === 0) {
      let dd = 0;
      for (const id in P.dep) { const st = STOCK[id], q = s.stocks[id]; if (st && q && st.div) dd += P.dep[id] * q.p * st.div / 4; }
      if (dd > 0) { P.cash += dd; P.divs += dd; news.push({ t: 'good', m: `Privat: Dividenden aus deinem Depot ${money(dd)}.` }); }
      // Aktienoptionen der Manager verwässern deinen Anteil
      let dil = 0;
      for (const k of CX_KEYS) if (s.mgr[k]) dil += optOf(s.mgr[k]).dil;
      const K = s.konzern; if (K && K.subs) for (const k in K.subs) { const t = K.subs[k]; if (t.chef && !t.sold) dil += optOf(t.chef).dil * 0.5; }
      if (dil > 0) { P.optF *= 1 - dil; P.lastDil = dil; news.push({ t: 'info', m: `Aktienoptionen der Manager: dein Anteil an der Holding sinkt um ${(dil * 100).toFixed(2).replace('.', ',')} Prozentpunkte-Anteile (jetzt ${(myFrac(s) * 100).toFixed(1).replace('.', ',')} %).` }); }
    }
    P.hist.push({ w: s.week, nw: Math.round(netWorth(s)), cash: Math.round(P.cash) });
    if (P.hist.length > 104) P.hist.shift();
  }
  const PV = {
    sal(s, v) { const P = privInit(s); v = Math.round(clamp(+v || 0, 0, PRIV.salMax) / 1000) * 1000; P.sal = v; return ok(`Dein Gehalt: ${money(v)} pro Woche. Es ist ein Kostenpunkt des Konzerns.`); },
    payout(s, v) {
      v = clamp(+v || 0, 0, PRIV.payMax);
      if (s.ipo) { s.ipo.payout = v; return ok(`Ausschüttung ${Math.round(v * 100)} % des Wochengewinns an alle Aktionäre (dein Teil ${(myFrac(s) * 100).toFixed(1)} %).`); }
      privInit(s).payout = v; return ok(`Ausschüttung ${Math.round(v * 100)} % des Wochengewinns an dich als Eigentümer.`);
    },
    buy(s, id, usd) {
      const P = privInit(s), q = s.stocks[id], st = STOCK[id]; usd = Math.round(+usd || 0);
      if (!q || !st) return err('Unbekannte Aktie.');
      if (usd <= 0) return err('Betrag eingeben.');
      if (P.cash < usd) return err(`Privat hast du nur ${money(P.cash)}. Firmengeld ist kein Privatgeld.`);
      const n = usd * (1 - PRIV.fee) / q.p; P.cash -= usd; P.dep[id] = (P.dep[id] || 0) + n;
      return ok(`Privat ${fmt(n)} Aktien ${st.name} gekauft (${money(usd)}).`);
    },
    sell(s, id, frac) {
      const P = privInit(s), q = s.stocks[id], n0 = P.dep[id] || 0; if (!q || !n0) return err('Keine Aktien im Privatdepot.');
      const n = n0 * clamp(frac == null ? 1 : +frac, 0, 1), usd = n * q.p * (1 - PRIV.fee);
      P.dep[id] = n0 - n; if (P.dep[id] < 1e-6) delete P.dep[id];
      P.cash += usd; return ok(`Privat ${fmt(n)} Aktien ${STOCK[id].name} verkauft (${money(usd)}).`);
    },
    // Eigene Holding-Aktien privat kaufen/verkaufen (nur nach Börsengang)
    buyOwn(s, usd) {
      const P = privInit(s); usd = Math.round(+usd || 0);
      if (!s.ipo) return err('Vor dem Börsengang gehört dir die Holding schon (abzüglich Optionen).');
      if (usd <= 0 || P.cash < usd) return err(`Privat hast du nur ${money(P.cash)}.`);
      const n = Math.min(s.ipo.outside, usd / s.ipo.price); if (n <= 0) return err('Es sind keine Aktien im Publikum.');
      s.ipo.outside -= n; P.cash -= n * s.ipo.price;
      return ok(`${fmt(n)} eigene Aktien gekauft (${money(n * s.ipo.price)}). Dein Anteil: ${(myFrac(s) * 100).toFixed(1).replace('.', ',')} %.`);
    },
    sellOwn(s, usd) {
      const P = privInit(s); usd = Math.round(+usd || 0);
      if (!s.ipo) return err('Verkaufen kannst du erst nach dem Börsengang.');
      const mine = s.ipo.shares - s.ipo.outside, n = Math.min(mine * 0.98, usd / s.ipo.price);
      if (n <= 0) return err('Betrag eingeben.');
      s.ipo.outside += n; P.cash += n * s.ipo.price * (1 - PRIV.fee);
      return ok(`${fmt(n)} eigene Aktien verkauft (${money(n * s.ipo.price)}). Dein Anteil: ${(myFrac(s) * 100).toFixed(1).replace('.', ',')} %.${myFrac(s) < 0.5 ? ' Achtung: unter 50 % wird eine Übernahme leichter.' : ''}`);
    },
    // Privatgeld in den Konzern einlegen (ohne neue Aktien)
    invest(s, usd) {
      const P = privInit(s); usd = Math.round(+usd || 0);
      if (usd <= 0 || P.cash < usd) return err(`Privat hast du nur ${money(P.cash)}.`);
      P.cash -= usd; s.cash += usd;
      return ok(`${money(usd)} privat in den Konzern eingelegt.${s.ipo ? ' Ohne neue Aktien: Die anderen Aktionäre profitieren mit.' : ''}`);
    },
  };

  // ---------- E: C-Level ----------
  const mgrRng = (s, salt) => rngFrom(s.week * 9973 + salt * 31 + 7);
  function cxCands(s, role) {
    privInit(s);
    if (!CX[role]) return err('Unbekannte Rolle.');
    const r = mgrRng(s, CX_KEYS.indexOf(role) + 1), c = [];
    for (let i = 0; i < 3; i++) {
      const stars = [1 + Math.floor(r() * 2), 3, 4 + Math.floor(r() * 2)][i];
      c.push({ name: CX_FIRST[Math.floor(r() * CX_FIRST.length)] + ' ' + CX_LAST[Math.floor(r() * CX_LAST.length)], stars, pay: CX_PAY(stars) });
    }
    s.mgrCands = { role, w: s.week, list: c };
    return ok('Drei Kandidaten haben sich gemeldet.', { list: c });
  }
  function cxHire(s, role, i, opt) {
    privInit(s);
    const c = s.mgrCands && s.mgrCands.role === role ? s.mgrCands.list[i] : null; if (!c) return err('Kandidat nicht mehr verfügbar.');
    if (s.mgr[role]) return err(`Zuerst ${s.mgr[role].name} entlassen.`);
    const fee = c.pay * 4; s.cash -= fee;
    s.mgr[role] = { name: c.name, stars: c.stars, since: s.week, opt: clamp(opt | 0, 0, 2), last: null };
    s.mgrCands = null;
    s.log.unshift({ w: s.week, t: 'info', m: `${c.name} (${'★'.repeat(c.stars)}) ist neuer ${CX[role].name} (${CX[role].t}).` });
    return ok(`${c.name} ist ${CX[role].name}. Antrittsprämie ${money(fee)}.`);
  }
  function cxFire(s, role) {
    privInit(s); const m = s.mgr[role]; if (!m) return err('Niemand in dieser Rolle.');
    const fee = CX_PAY(m.stars) * 12; s.cash -= fee; delete s.mgr[role];
    s.log.unshift({ w: s.week, t: 'info', m: `${m.name} verlässt die Konzernleitung (${CX[role].name}). Abfindung ${money(fee)}.` });
    return ok(`${m.name} entlassen (Abfindung ${money(fee)}).`);
  }
  // Aktienoptionen für C-Level (role) oder Tochter-Chef ('sub:k')
  function cxOpt(s, who, lvl) {
    privInit(s); lvl = clamp(lvl | 0, 0, 2);
    let m = null;
    if (String(who).startsWith('sub:')) { const K = s.konzern, t = K && K.subs[String(who).slice(4)]; m = t && t.chef; }
    else m = s.mgr[who];
    if (!m) return err('Niemand in dieser Rolle.');
    m.opt = lvl;
    return ok(`${m.name}: Aktienoptionen «${OPT[lvl].n}».${lvl ? ` Kostet dich etwa ${(OPT[lvl].dil * 100 * (String(who).startsWith('sub:') ? 0.5 : 1)).toFixed(2).replace('.', ',')} % deines Holding-Anteils pro Quartal.` : ''}`);
  }
  // Wöchentliche Wirkung (vor totalCost): Löhne, Einsparungen/Mehrumsatz, Fehler. Schreibt cost.cxo und cost.cxoFx.
  function cxWeek(s, cost, revenue, news) {
    privInit(s);
    let pay = 0, fx = 0, errs = 0;
    const r = mgrRng(s, 99);
    for (const k of CX_KEYS) {
      const m = s.mgr[k]; if (!m) continue;
      const C = CX[k], o = optOf(m), g = C.k * (m.stars - 3) * (m.stars >= 3 ? o.mul : 1);
      pay += CX_PAY(m.stars);
      const base = C.rev ? revenue : C.keys.reduce((x, kk) => x + Math.max(0, cost[kk] || 0), 0);
      const gain = base * g; fx += gain;
      let e = 0;
      const pErr = 0.035 * (5 - m.stars) / 4 * o.err;
      if (r() < pErr) {
        e = Math.max(25000, base * (0.01 + r() * 0.02)); errs += e;
        const m2 = `${C.name} ${m.name}: ${CX_ERR[k][Math.floor(r() * CX_ERR[k].length)]} Kosten ${money(e)}.`;
        news.push({ t: 'bad', m: m2 });
      }
      m.last = { w: s.week, gain: Math.round(gain), err: Math.round(e), pay: CX_PAY(m.stars) };
    }
    if (pay + errs) cost.cxo = pay + errs;
    if (fx) cost.cxoFx = -fx;
  }
  const CX_ERR = {
    coo: ['Dienstplan-Chaos, viele Ersatz-Crews nötig.', 'Abfertigung verpatzt, Entschädigungen fällig.', 'Falsche Crew-Ruhezeiten, Flüge mussten umgeplant werden.'],
    cfo: ['Kerosin zum falschen Zeitpunkt gekauft.', 'Steuerfrist verpasst, Busse bezahlt.', 'Leasingvertrag schlecht verlängert.'],
    cmo: ['Missglückte Werbekampagne, Geld verbrannt.', 'Preisfehler im Buchungssystem, Tickets zu billig verkauft.', 'Shitstorm nach einem Werbespot.'],
    cto: ['IT-Ausfall im Check-in.', 'Ersatzteile zu spät bestellt, Flugzeug stand am Boden.', 'Software-Update ging schief.'],
  };

  Object.assign(root.Game, {
    PRIV, CX, CX_KEYS, CX_PAY, OPT, privInit, myFrac, holdValue, depValue, netWorth, payoutOf,
    pv: PV, cx: { cands: cxCands, hire: cxHire, fire: cxFire, opt: cxOpt },
  });
