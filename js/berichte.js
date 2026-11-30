// Airlinespieli – Nachtrag 6: Finanzberichte (Erfolgsrechnung, Bilanz, Geldfluss) pro Woche, zusammengefasst zu Quartal und Jahr
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
// Grundlage ist die bestehende Wochenabrechnung (s.last): nichts wird doppelt gerechnet.
// Zustand: s.fin = { w: [Wochenabschlüsse], q: [ältere Quartale], cur: { inv, fin, op } Geldflüsse seit dem letzten Abschluss, end }.
// Ein Abschluss R = { w, i: Erträge, e: Aufwand, p: Gewinn, a: Aktiven, l: Passiven, c: { op, inv, fin }, c0, c1: Kasse Anfang/Ende,
//   t: { tochter: [ext, icIn, cost, icOut, chef, fx] }, pv: { nw, sal, div } }.
'use strict';

  const FIN = { keepW: 104, keepQ: 40 };
  // Erklärsätze (beim Darüberfahren)
  const FIN_TIP = {
    tixY: 'Tickets Economy: Direktgäste, Umsteiger und Allianz-Zubringer (dein Anteil der Strecke).', tixW: 'Tickets Premium Economy.', tixJ: 'Tickets Business.', tixF: 'Tickets First.',
    cargo: 'Fracht im Bauch und mit Frachtern, Spotmarkt und Verträge.', anc: 'Gepäck, Sitzplatz, Essen, WLAN und weitere Zusatzverkäufe.',
    ffp: 'Meilen, die Banken für ihre Kreditkarten kaufen.', lux: 'Lounges, Mall und weitere Premium-Projekte.', hub: 'Drehkreuz: Stopover-Programm und Destination.',
    portal: 'Reiseportal: Provisionen und Gebühren auf eigene und fremde Buchungen.', tour: 'Reiseveranstalter: Marge auf Pauschalreisen und Firmenverträge.',
    apo: 'Flughäfen: Landegebühren aller Airlines, Shopping und Parkhäuser.', htl: 'Hotelkette: Zimmer, Restaurants, Events.', mro: 'Technik: Fremdaufträge anderer Airlines.',
    lsg: 'Leasingfirma: Mieten anderer Airlines.', gnd: 'Bodenabfertigung und Catering für fremde Airlines.', loy: 'Vielfliegerprogramm: Meilenverkauf an Partner.',
    konz: 'Konzern: Dividenden aus Beteiligungen, Joint Ventures, Verrechnungen mit verkauften Töchtern.', sub: 'Staatliche Unterstützung (Szenario).', oth: 'Übrige Erträge.',
    fuel: 'Kerosin für alle Flüge (aus dem Lager zum Einkaufspreis, sonst Tagespreis +12 %).', co2: 'CO₂-Zertifikate (Emissionshandel).',
    staff: 'Crew, Mitarbeitende, Einstellungen, dein Gehalt, Konzernleitung (abzüglich ihrer Einsparungen).', lease: 'Leasingraten der geleasten Flugzeuge.',
    fees: 'Flughafen- und Passagiergebühren, Abfertigung, Entschädigungen.', mx: 'Wartung, C- und D-Checks.', sales: 'Vertrieb: Buchungssysteme, Reisebüros, App, Portal-Kosten, Ertragsmanagement.',
    mkt: 'Werbung, Sponsoring, Aktionen, Service an Bord, WLAN.', admin: 'Verwaltung, Allianz-Beitrag, Konzernsitz, Ausbau-Unterhalt, Konzern.', subs: 'Betriebskosten der Töchter (Flughäfen, Hotels, Technik, Leasing, Boden, Cargo, Meilen, Reisen).',
    dep: 'Abschreibung eigener Flugzeuge (Wertverlust).', tax: 'Gewinnsteuern am Konzernsitz.', othE: 'Übriger Aufwand.',
    cash: 'Geld in der Konzernkasse (kann negativ sein).', fuelS: 'Kerosin und CO₂-Zertifikate im Lager, zum Einkaufspreis.', fleet: 'Eigene Flugzeuge zum Buchwert (Neupreis minus Wertverlust).',
    aps: 'Eigene und beteiligte Flughäfen.', htls: 'Hotels, Destination und Stopover.', lsgs: 'Flugzeuge der Leasingfirma.', other: 'Hangars, Terminals, Lounges, Bodenabfertigung und weitere Anlagen der Töchter.',
    port: 'Aktien, Länderfonds, Leerverkäufe und Beteiligungen zum Kurs- bzw. Marktwert.', slots: 'Eigene Slots zum halben Marktpreis.',
    debt: 'Zinsloser Kredit ohne Rückzahlung (Kredit-Knopf).', plan: 'Noch offene Raten aus Ratenkäufen.', miles: 'Meilen der Mitglieder: ein Versprechen, das noch eingelöst wird.',
    pre: 'Vorauszahlungen von Pauschalreise-Kunden.', eq: 'Eigenkapital = Aktiven minus Fremdkapital.',
    profit: 'Gewinn laut Erfolgsrechnung.', stock: 'Kerosin und CO₂ aus dem Lager wurden schon beim Einkauf bezahlt.', goal: 'Prämien für erreichte Ziele.', res: 'Übrige Zahlungen im Wochenlauf (Börse, Übernahmen, Ereignisse).',
  };
  const FIN_NAME = {
    tixY: 'Tickets Economy', tixW: 'Tickets Premium Economy', tixJ: 'Tickets Business', tixF: 'Tickets First', cargo: 'Fracht', anc: 'Zusatzverkäufe', ffp: 'Meilenverkauf an Banken',
    lux: 'Premium & Lounges', hub: 'Drehkreuz & Destination', portal: 'Reiseportal', tour: 'Reiseveranstalter', apo: 'Flughafen-Gebühren und Shopping', htl: 'Hotels',
    mro: 'Technik-Aufträge', lsg: 'Leasing-Einnahmen', gnd: 'Bodenabfertigung', loy: 'Vielfliegerprogramm', konz: 'Dividenden und Beteiligungen', sub: 'Unterstützung', oth: 'Übrige Erträge',
    fuel: 'Treibstoff', co2: 'CO₂', staff: 'Personal und Führung', lease: 'Leasing', fees: 'Gebühren und Abfertigung', mx: 'Wartung', sales: 'Vertrieb', mkt: 'Marketing und Service',
    admin: 'Verwaltung', subs: 'Betrieb der Töchter', dep: 'Abschreibung', tax: 'Steuern', othE: 'Übriger Aufwand',
    cash: 'Kasse', fuelS: 'Treibstoff-Lager', fleet: 'Flugzeuge', aps: 'Flughäfen', htls: 'Hotels', lsgs: 'Leasing-Flotte', other: 'Übrige Anlagen', port: 'Beteiligungen und Aktien', slots: 'Slots',
    debt: 'Kredit', plan: 'Offene Ratenkäufe', miles: 'Meilen-Schuld', pre: 'Kundenanzahlungen', eq: 'Eigenkapital',
    profit: 'Gewinn', stock: 'Lager-Verbrauch (schon bezahlt)', goal: 'Ziel-Prämien', res: 'Übrige im Wochenlauf', debtpaid: 'Kredit-Tilgung',
    'inv:ac': 'Flugzeuge kaufen, leasen, verkaufen', 'inv:base': 'Basen, Ausbau, Flughäfen', 'inv:slot': 'Strecken und Slots', 'inv:sec': 'Wertschriften und Übernahmen',
    'inv:mk': 'Marken und Beteiligungen', 'inv:sub': 'Töchter kaufen, verkaufen, ausbauen', 'inv:htl': 'Hotels', 'inv:lux': 'Premium-Projekte', 'inv:hub': 'Drehkreuz und Destination',
    'op:stockbuy': 'Treibstoff- und CO₂-Einkauf', 'op:once': 'Einmalige Ausgaben (Personal, Marketing, Verträge)', 'op:out': 'Übrige Zahlungen zwischen den Wochen',
    'fin:debt': 'Kredit', 'fin:plan': 'Ratenkauf-Tilgung', 'fin:eq': 'Börsengang und Kapitalerhöhung', 'fin:bb': 'Aktienrückkauf', 'fin:div': 'Dividenden an Aktionäre', 'fin:me': 'Ausschüttung an dich',
    'fin:priv': 'Einlage aus Privatvermögen', 'fin:minor': 'Investoren in Töchter und Marken',
  };
  const I_KEYS = ['tixY', 'tixW', 'tixJ', 'tixF', 'cargo', 'anc', 'ffp', 'lux', 'hub', 'portal', 'tour', 'apo', 'htl', 'mro', 'lsg', 'gnd', 'loy', 'konz', 'sub', 'oth'];
  const E_KEYS = ['fuel', 'co2', 'staff', 'lease', 'fees', 'mx', 'sales', 'mkt', 'admin', 'subs', 'dep', 'tax', 'othE'];
  const A_KEYS = ['cash', 'fuelS', 'fleet', 'aps', 'htls', 'lsgs', 'other', 'port', 'slots'];
  const L_KEYS = ['debt', 'plan', 'miles', 'pre', 'eq'];
  // Kostenzeilen der Wochenabrechnung → Aufwand-Gruppen (unbekannte → Übriger Aufwand)
  const COST_GRP = {
    fuel: 'fuel', co2: 'co2', crew: 'staff', staff: 'staff', hire: 'staff', ceo: 'staff', cxo: 'staff', cxoFx: 'staff', sitz: 'staff',
    lease: 'lease', airport: 'fees', pax: 'fees', denied: 'fees', home: 'fees', mx: 'mx', checks: 'mx',
    sales: 'sales', vertrieb: 'sales', portal: 'sales', rm: 'sales', marketing: 'mkt', sponsoring: 'mkt', aktion: 'mkt', service: 'mkt', wifi: 'mkt', lux: 'mkt', ffp: 'mkt', hub: 'mkt',
    overhead: 'admin', alliance: 'admin', infra: 'admin', konzern: 'admin', reqm: 'admin', hostile: 'admin', tour: 'admin',
    apo: 'subs', htl: 'subs', mro: 'subs', lsg: 'subs', gnd: 'subs', loy: 'subs', cargo: 'subs', tourx: 'subs', corpx: 'subs', own: 'dep', tax: 'tax',
  };
  // Aktionen zwischen den Wochen → Geldfluss-Zeile. [Bereich, Zeile] je «Namensraum.Funktion» oder «Namensraum.*»
  const CF_MAP = {
    'act.borrow': 'fin:debt', 'act.repay': 'fin:debt', 'act.ipo': 'fin:eq', 'act.issue': 'fin:eq', 'act.buyback': 'fin:bb', 'act.payoffPlan': 'fin:plan', 'pv.invest': 'fin:priv',
    'bx.ipoPrep': 'fin:eq', 'bx.ipoPrice': 'fin:eq', 'bx.ipoCancel': 'fin:eq', 'bx.subIpo': 'fin:eq', 'mk.minorSell': 'fin:minor', 'mk.minorBuy': 'fin:minor',
    'act.lease': 'inv:ac', 'act.buy': 'inv:ac', 'act.buyPlan': 'inv:ac', 'act.releaseAircraft': 'inv:ac', 'act.swapType': 'inv:ac', 'fp.poolGet': 'inv:ac', 'fp.swap': 'inv:ac',
    'act.openBase': 'inv:base', 'act.closeBase': 'inv:base', 'act.build': 'inv:base', 'act.buildAirport': 'inv:base', 'act.rush': 'inv:base', 'act.upgradeTank': 'inv:base', 'ao.*': 'inv:base',
    'act.buySlots': 'inv:slot', 'act.sellSlots': 'inv:slot', 'act.openRoute': 'inv:slot', 'act.updateRoute': 'inv:slot', 'act.addToRoute': 'inv:slot', 'fp.*': 'inv:slot',
    'act.buyStock': 'inv:sec', 'act.sellStock': 'inv:sec', 'act.fundBuy': 'inv:sec', 'act.fundSell': 'inv:sec', 'bx.*': 'inv:sec',
    'mk.*': 'inv:mk', 'kz.sell': 'inv:sub', 'kz.rebuy': 'inv:sub', 'kz.offers': 'inv:sub', 'kz.haggle': 'inv:sub', 'tx.*': 'inv:sub', 'ht.*': 'inv:htl',
    'act.luxStudy': 'inv:lux', 'act.luxContract': 'inv:lux', 'act.luxRush': 'inv:lux', 'act.luxLaunch': 'inv:lux', 'act.luxUpgrade': 'inv:lux', 'act.luxClose': 'inv:lux',
    'act.destUp': 'inv:hub', 'act.homeSet': 'inv:hub', 'act.destEvent': 'inv:hub',
    'act.buyFuel': 'op:stockbuy', 'act.buyCO2': 'op:stockbuy',
  };
  const cfKey = (ns, fn) => CF_MAP[ns + '.' + fn] || CF_MAP[ns + '.*'] || 'op:once';
  const r0 = x => Math.round(x || 0);

  function finInit(s) {
    const F = s.fin = s.fin || {};
    if (!F.w) F.w = []; if (!F.q) F.q = [];
    if (!F.cur) F.cur = {};
    if (F.end == null) F.end = s.cash;
    return F;
  }
  // Geld zwischen den Wochen (nur äusserste Aktion zählt, sonst doppelt)
  let finDepth = 0;
  function finWrap(ns, obj) {
    for (const fn of Object.keys(obj)) {
      const f0 = obj[fn]; if (typeof f0 !== 'function' || f0._fin) continue;
      const f = function (s) {
        if (!s || typeof s !== 'object' || s.cash == null || finDepth) return f0.apply(this, arguments);
        finInit(s); const c0 = s.cash; finDepth++; // erst Startstand merken, dann handeln
        try { return f0.apply(this, arguments); }
        finally { finDepth--; const d = s.cash - c0; if (Math.abs(d) > 0.5) { const F = finInit(s), k = cfKey(ns, fn); F.cur[k] = (F.cur[k] || 0) + d; } }
      };
      f._fin = 1; obj[fn] = f;
    }
  }
  // Bilanz (Stand jetzt)
  function finBalance(s) {
    const sb = k => { try { return subBalance(s, k); } catch (e) { return { assets: 0, debts: 0 }; } };
    const has = k => !!(s.konzern && s.konzern.subs && s.konzern.subs[k] && !s.konzern.subs[k].sold);
    const a = {}, l = {};
    a.cash = s.cash;
    a.fuelS = (s.fuel ? s.fuel.stock * s.fuel.avg : 0) + (s.co2 ? s.co2.stock * s.co2.avg : 0);
    a.fleet = fleetValue(s);
    a.aps = has('airports') ? sb('airports').assets : 0;
    a.htls = has('hotels') ? sb('hotels').assets : 0;
    a.lsgs = has('leasing') ? sb('leasing').assets : 0;
    a.other = ['technik', 'loyalty', 'ground', 'tour', 'premium', 'cargo'].reduce((x, k) => x + (has(k) ? sb(k).assets : 0), 0);
    a.port = portfolioValue(s) + Object.values(s.stakes || {}).reduce((x, st) => x + (st.bust ? 0 : st.pct * st.val), 0);
    let sl = 0; for (const c in s.slots || {}) for (const w of WIN_KEYS) { const n = (s.slots[c] || {})[w] || 0; if (n) { try { sl += n * slotPrice(s, c, w) * 0.5; } catch (e) { /* ohne Preis */ } } }
    a.slots = sl;
    l.debt = s.debt || 0;
    l.plan = planLeft(s);
    l.miles = has('loyalty') ? sb('loyalty').debts : 0;
    l.pre = has('tour') ? sb('tour').debts : 0;
    const A = A_KEYS.reduce((x, k) => x + a[k], 0), FK = l.debt + l.plan + l.miles + l.pre;
    l.eq = A - FK;
    for (const k in a) a[k] = r0(a[k]); for (const k in l) l[k] = r0(l[k]);
    l.eq = A_KEYS.reduce((x, k) => x + a[k], 0) - (l.debt + l.plan + l.miles + l.pre); // ganzzahlig, geht exakt auf
    return { a, l };
  }
  // Erfolgsrechnung aus der Wochenabrechnung
  function finIncome(res, tix) {
    const i = {}, e = {}, c = res.cost || {};
    const tickets = (res.routeRevenue || 0) - (res.cargoRev || 0) - (res.ancRev || 0), tt = (tix.Y + tix.W + tix.J + tix.F) || 1;
    const any = tix.Y + tix.W + tix.J + tix.F > 0;
    for (const k of ['Y', 'W', 'J', 'F']) i['tix' + k] = any ? tickets * tix[k] / tt : (k === 'Y' ? tickets : 0);
    i.cargo = (res.cargoRev || 0) + (res.cgRev || 0); i.anc = res.ancRev || 0; i.ffp = res.ffpRev || 0; i.lux = res.luxRev || 0; i.hub = res.hubRev || 0;
    i.portal = res.portalRev || 0; i.tour = (res.tourRev || 0) + (res.corpRev || 0);
    const kx = res.kx || {}, kxR = res.kxRev || 0;
    i.apo = (res.apIncome || 0) + (kx.apo || 0); i.htl = kx.htl || 0; i.mro = kx.mro || 0; i.lsg = kx.lsg || 0; i.gnd = kx.gnd || 0;
    i.loy = kxR - ((kx.apo || 0) + (kx.htl || 0) + (kx.mro || 0) + (kx.lsg || 0) + (kx.gnd || 0)); // Rest exakt
    i.konz = res.konzRev || 0; i.sub = res.subsidy || 0;
    for (const k in c) { const g = COST_GRP[k] || 'othE'; e[g] = (e[g] || 0) + (c[k] || 0); }
    const inc = (res.profit || 0) + (res.totalCost || 0), sumI = I_KEYS.reduce((x, k) => x + (i[k] || 0), 0);
    i.oth = inc - sumI;
    for (const k of I_KEYS) i[k] = r0(i[k]); for (const k of E_KEYS) e[k] = r0(e[k]);
    // Rundung: Gewinn = Erträge − Aufwand exakt in ganzen Dollar
    const p = I_KEYS.reduce((x, k) => x + i[k], 0) - E_KEYS.reduce((x, k) => x + e[k], 0);
    return { i, e, p };
  }
  // Wochenabschluss (nach simulateWeek)
  function finClose(s, res, c0, tix) {
    const F = finInit(s);
    const IS = finIncome(res, tix || { Y: 1, W: 0, J: 0, F: 0 }), BS = finBalance(s);
    // Geldfluss: Zahlungen zwischen den Wochen (F.cur) + Wochenlauf
    const op = {}, inv = {}, fin = {};
    const put = (k, v) => { if (Math.abs(v) < 0.5) return; const [sec, n] = k.split(':'); const o = sec === 'inv' ? inv : sec === 'fin' ? fin : op; o[n] = (o[n] || 0) + v; };
    const out = c0 - F.end, known = Object.values(F.cur).reduce((x, y) => x + y, 0);
    for (const k in F.cur) put(k, F.cur[k]);
    put('op:out', out - known); // nicht erfasste Änderungen zwischen den Wochen
    put('op:profit', IS.p); put('op:stock', res.stockPaid || 0);
    put('fin:plan', -(res.planPaid || 0)); put('fin:debtpaid', -(res.debtPaid || 0)); put('fin:div', -(res.dividend || 0));
    const me = s.priv ? s.priv.lastDiv || 0 : 0; put('fin:me', -me);
    const goal = s.goalCash || 0; delete s.goalCash; put('op:goal', goal);
    const known2 = IS.p + (res.stockPaid || 0) - (res.planPaid || 0) - (res.debtPaid || 0) - (res.dividend || 0) - me + goal;
    put('op:res', (s.cash - c0) - known2);
    for (const o of [op, inv, fin]) for (const k in o) o[k] = r0(o[k]);
    const cA = r0(F.end), cB = r0(s.cash), sum = [op, inv, fin].reduce((x, o) => x + Object.values(o).reduce((y, z) => y + z, 0), 0);
    if (sum !== cB - cA) op.res = (op.res || 0) + (cB - cA - sum); // ganze Dollar: geht exakt auf
    const t = {};
    if (s.konzern && s.konzern.subs) for (const k in s.konzern.subs) { const L = s.konzern.subs[k].last; if (L && !s.konzern.subs[k].sold) t[k] = [L.ext, L.icIn, L.cost, L.icOut, L.chef, L.fx]; }
    const pv = s.priv ? { nw: r0(netWorth(s)), sal: r0(s.priv.sal), div: r0(me), cash: r0(s.priv.cash) } : null;
    F.w.push({ w: res.week, i: IS.i, e: IS.e, p: IS.p, a: BS.a, l: BS.l, c: { op, inv, fin }, c0: cA, c1: cB, t, pv });
    F.cur = {}; F.end = s.cash;
    // Speicher begrenzen: älteste 13 Wochen → ein Quartal
    while (F.w.length > FIN.keepW) { F.q.push(finSum(F.w.splice(0, 13))); if (F.q.length > FIN.keepQ) F.q.shift(); }
  }
  // Mehrere Abschlüsse zusammenfassen: Flüsse summieren, Bilanz = letzter Stand
  function finSum(list) {
    const add = (o, x) => { for (const k in x || {}) o[k] = (o[k] || 0) + x[k]; return o; };
    const R = { w: list[0].w, w1: list[list.length - 1].w, i: {}, e: {}, p: 0, c: { op: {}, inv: {}, fin: {} }, c0: list[0].c0, c1: list[list.length - 1].c1, t: {}, n: 0 };
    for (const x of list) {
      add(R.i, x.i); add(R.e, x.e); R.p += x.p; R.n += x.n || 1;
      add(R.c.op, x.c.op); add(R.c.inv, x.c.inv); add(R.c.fin, x.c.fin);
      for (const k in x.t || {}) { const a = R.t[k] = R.t[k] || [0, 0, 0, 0, 0, 0]; x.t[k].forEach((v, j) => { a[j] += v || 0; }); }
      if (x.pv) R.pv = { nw: x.pv.nw, sal: ((R.pv && R.pv.sal) || 0) + x.pv.sal, div: ((R.pv && R.pv.div) || 0) + x.pv.div, cash: x.pv.cash };
    }
    const last = list[list.length - 1]; R.a = last.a; R.l = last.l;
    return R;
  }
  // Perioden für die Anzeige: 'w' Woche, 'q' Quartal, 'y' Jahr. Gibt bis zu n Spalten, neueste rechts
  function periodKey(s, w, kind) {
    const m = /KW (\d+)\/(\d+)/.exec(weekLabel(s, w)) || [0, 1, 2026], kw = +m[1], y = +m[2];
    return kind === 'y' ? String(y) : kind === 'q' ? `Q${Math.min(4, Math.ceil(kw / 13))}/${y}` : `KW ${kw}/${y}`;
  }
  function finPeriods(s, kind, n) {
    const F = finInit(s), all = F.q.concat(F.w);
    if (kind === 'w') return F.w.slice(-(n || 6)).map(x => Object.assign({ label: periodKey(s, x.w, 'w') }, x));
    const groups = [];
    for (const x of all) {
      const k = periodKey(s, x.w1 != null ? x.w1 : x.w, kind);
      const g = groups.length && groups[groups.length - 1].k === k ? groups[groups.length - 1] : (groups.push({ k, list: [] }), groups[groups.length - 1]);
      g.list.push(x);
    }
    return groups.slice(-(n || 6)).map(g => Object.assign({ label: g.k, part: g.list.reduce((x, r) => x + (r.n || 1), 0) }, finSum(g.list)));
  }
  // Verlauf einer Zeile (für das kleine Diagramm): Woche für Woche
  function finSeries(s, sec, key) {
    const F = finInit(s);
    return F.w.map(x => {
      if (sec === 'i') return x.i[key] || 0; if (sec === 'e') return x.e[key] || 0; if (sec === 'p') return x.p;
      if (sec === 'a') return x.a[key] || 0; if (sec === 'l') return x.l[key] || 0;
      if (sec === 'op' || sec === 'inv' || sec === 'fin') return x.c[sec][key] || 0;
      if (sec === 't') { const [k, j] = key.split('|'); return ((x.t[k] || [])[+j]) || 0; }
      if (sec === 'pv') return x.pv ? x.pv[key] || 0 : 0;
      return 0;
    });
  }

  // Simulation einhängen: Ticketumsatz je Klasse kommt aus woche.js (res.tixCls), Abschluss nach jeder Woche
  { const sim0 = root.Game.simulateWeek;
    root.Game.simulateWeek = function (s) {
      finInit(s);
      const c0 = s.cash; let res; finDepth++; // Aktionen im Wochenlauf zählen im Wochenlauf, nicht doppelt
      try { res = sim0.apply(this, arguments); } finally { finDepth--; }
      if (res && !res.error) finClose(s, res, c0, res.tixCls);
      else if (res) { s.fin.end = s.cash; }
      return res;
    };
    const G_ = root.Game;
    for (const ns of ['act', 'kz', 'mk', 'bx', 'vt', 'tr', 'cg', 'fp', 'ao', 'ht', 'tx', 'sz', 'pv', 'cx']) if (G_[ns]) finWrap(ns, G_[ns]);
  }

  Object.assign(root.Game, { FIN, FIN_TIP, FIN_NAME, I_KEYS, E_KEYS, A_KEYS, L_KEYS, finInit, finBalance, finPeriods, finSeries, finSum });
