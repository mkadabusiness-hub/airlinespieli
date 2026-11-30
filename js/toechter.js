// Airlinespieli – Phase 8: Weitere Töchter
// Technik (MRO): Hangar-Kapazität, Zertifikate je Flugzeugfamilie, Fremdaufträge anderer Airlines.
// Leasingfirma: Flugzeuge bei Airbus/Boeing bestellen (Lieferzeit, Bestellbuch), an KI-Airlines vermieten, Risiko: Mieter gibt vorzeitig zurück.
// Bodenabfertigung & Catering: an eigenen Basen, auch für fremde Airlines, Streik- und Qualitätsrisiko, Umsteigezeit −5 Min.
// Loyalty: Meilen an Banken und Partner verkaufen, Meilen als Schuld in der Bilanz, Abwertung als Notbremse.
// Je Tochter: eine Hauptentscheidung, eine Synergie, ein Risiko, ein Auto-Manager. Ohne Eingriff ändert sich keine Zahl.
// Zustand: s.mro, s.lsg, s.gnd, s.loyx (entstehen bei Gebrauch).
'use strict';

  const TX = {
    mro: {
      hangar: [
        { name: 'Linienwartung', cap: 0, capex: 0, wk: 0, info: 'Nur deine eigene Flotte, keine Fremdaufträge.' },
        { name: 'Wartungshangar', cap: 700, capex: 35e6, wk: 12000, weeks: 26, info: '+700 Arbeitsstunden pro Woche für Fremdaufträge.' },
        { name: 'Grosse Werft', cap: 1800, capex: 90e6, wk: 30000, weeks: 40, info: '+1800 Stunden, auch Grossraumflugzeuge.' },
        { name: 'Technik-Zentrum', cap: 4000, capex: 200e6, wk: 60000, weeks: 60, info: '+4000 Stunden, Triebwerkswerkstatt.' },
      ],
      cert: { cost: 600000, wk: 4000, weeks: 8 },
      hOwn: 14,          // Stunden pro eigenem Flugzeug und Woche
      cph: 62,           // Kosten pro Stunde Fremdauftrag (Mechaniker, Teile)
      every: 5,
    },
    lsg: { disc: 0.92, dep: 0.1, finW: 15 * 52, narrow: 78, wide: 130, backlog: 6, admin: 15000, per: 2000, park: 3000, dep52: 0.06, pBack: 0.0009 },
    gnd: { open: 8e6, fix: 10000, mkt: 1800, own: 1450, cat: { std: { name: 'Standard', c: 0, rep: 0 }, plus: { name: 'Frisch und regional', c: 350, rep: 0.02 } }, every: 6 },
    loy: { red: 0.0075, brk: 0.2, out: 0.015, every: 6 },
  };
  const LOY_BANKS = ['Helvetia Kreditkarten', 'Alpen Bank', 'Golf Finance', 'Euro Card Partner', 'Mietwagen Drive', 'Tankstellen-Kette Swiss Fuel', 'Online-Shop Mercato', 'Versicherung Securo'];
  const txRng = (s, k) => rngFrom(s.week * 4421 + k * 37 + 3);
  const evKOf = s => (CRISIS_P[(s.settings || {}).crises || 'rare'] || 0) * diffK(s);

  // Flugzeugfamilie
  function famOf(type) {
    const t = String(type);
    if (/^A22/.test(t)) return 'A220'; if (/^A32/.test(t)) return 'A320'; if (/^A33/.test(t)) return 'A330'; if (/^A35/.test(t)) return 'A350'; if (/^A38/.test(t)) return 'A380';
    if (/^737/.test(t)) return '737'; if (/^767/.test(t)) return '767'; if (/^777/.test(t)) return '777'; if (/^787/.test(t)) return '787';
    return t.split(' ')[0];
  }
  const FAMS = ['A220', 'A320', 'A330', 'A350', 'A380', '737', '767', '777', '787'];
  const wideFam = f => !['A220', 'A320', '737'].includes(f);

  // Gemeinsam: Angebot verhandeln (bis 2 Runden Nachverhandeln, dann ja/nein)
  function haggle(s, O, r, up) {
    O.round = (O.round || 0) + 1;
    if (O.round > 2) return err('Nach zwei Runden ist Schluss.');
    if (r() < (O.round === 1 ? 0.6 : 0.35)) { O.price = O.price < 100 ? Math.round(O.price * (1 + up) * 10) / 10 : Math.round(O.price * (1 + up)); return ok(`Zugestimmt: neuer Preis ${up > 0 ? '+' : ''}${Math.round(up * 100)} %.`); }
    O.gone = true; return ok('Der Partner zieht das Angebot zurück.');
  }

  // ================= Technik (MRO) =================
  function mroInit(s) {
    const M = s.mro = s.mro || {};
    if (M.lvl == null) M.lvl = 0; if (!M.certs) M.certs = {}; if (!M.ext) M.ext = []; if (!M.offers) M.offers = [];
    if (!M.log) M.log = []; if (M.next == null) M.next = s.week + 2; if (M.n == null) M.n = 1; if (M.last === undefined) M.last = null; if (M.build === undefined) M.build = null;
    return M;
  }
  const mroOwnFams = s => [...new Set(s.fleet.map(a => famOf(a.type)))];
  const mroCert = (s, f) => mroOwnFams(s).includes(f) || !!(s.mro && s.mro.certs[f] && s.mro.certs[f].ready <= s.week && !(s.mro.certs[f].susp >= s.week));
  function mroCap(s) { const M = s.mro; return M ? TX.mro.hangar.slice(0, M.lvl + 1).reduce((x, h) => x + h.cap, 0) : 0; }
  // Überlast am Hangar verzögert eigene Checks → mehr Ausfälle (in konzFx)
  function mroFail(s) { const L = s.mro && s.mro.last; return L && L.load > 1 ? 1 + Math.min(0.6, (L.load - 1) * 1.5) : 1; }
  function mroWeek(s, news) {
    const out = { rev: 0, cost: 0 };
    if (!s.mro) return out;
    const M = mroInit(s), w = s.week, r = txRng(s, 1), chef = autoChefOf(s, 'technik'), K = s.konzern && s.konzern.subs.technik;
    if (M.build && M.build.ready <= w) { M.lvl = M.build.lvl; const m = `${TX.mro.hangar[M.lvl].name} ist in Betrieb.`; news.push({ t: 'good', m }); M.log.unshift({ w, t: 'good', m }); M.build = null; }
    M.ext = M.ext.filter(c => c.until >= w);
    const cap = mroCap(s), extH = M.ext.reduce((x, c) => x + (mroCert(s, c.fam) ? c.h : 0), 0);
    const load = cap > 0 ? extH / cap : 0, served = load > 1 ? cap / extH : 1;
    let rev = 0; for (const c of M.ext) if (mroCert(s, c.fam)) rev += c.h * c.price * served;
    let cost = extH * served * TX.mro.cph + TX.mro.hangar[M.lvl].wk;
    for (const f in M.certs) cost += TX.mro.cert.wk;
    if (load > 1.05) { const m = `Werft überlastet (${Math.round(load * 100)} %): Fremdaufträge verspätet, eigene Checks warten – mehr technische Ausfälle.`; if (!(M.last && M.last.load > 1.05)) news.push({ t: 'warn', m }); }
    // Behörden-Audit (folgt der Einstellung)
    if ((extH > 0 || Object.keys(M.certs).length) && r() < 0.01 * evKOf(s) * (load > 1 ? 2 : 1)) {
      const fs = Object.keys(M.certs); const f = fs.length ? fs[Math.floor(r() * fs.length)] : null; const fine = 200000;
      cost += fine; if (f) M.certs[f].susp = w + 4;
      const m = `Behörden-Audit in der Werft: Mängel in der Dokumentation. Busse ${money(fine)}${f ? `, Zertifikat ${f} 4 Wochen ausgesetzt` : ''}.`; news.push({ t: 'bad', m }); M.log.unshift({ w, t: 'bad', m });
    }
    // Angebote
    M.offers = M.offers.filter(o => o.until >= w && !o.gone);
    if (!subSold(s, 'technik') && M.lvl > 0 && w >= M.next && M.offers.length < 4) {
      M.next = w + TX.mro.every;
      const fams = M.lvl >= 2 ? FAMS : FAMS.filter(f => !wideFam(f));
      const fam = fams[Math.floor(r() * fams.length)], h = Math.round((60 + r() * (wideFam(fam) ? 500 : 300)) / 10) * 10;
      const who = (root.CARRIERS || ['Partner-Airline'])[Math.floor(r() * Math.min(120, (root.CARRIERS || [1]).length))];
      M.offers.push({ id: M.n++, who, fam, h, price: Math.round(110 + r() * 50 + (wideFam(fam) ? 15 : 0)), weeks: 26 + Math.floor(r() * 4) * 26, until: w + 4 });
      if (!chef) news.push({ t: 'info', m: `Neuer Wartungsauftrag von ${who} (${fam}). Konzern → Weitere Töchter.` });
    }
    if (chef) for (const o of M.offers.slice()) { const fair = (K.strat === 'wachstum' ? 100 : 118) - chef.stars * 2; if (o.price >= fair && (mroCert(s, o.fam) || K.strat === 'wachstum') && (cap - extH) >= o.h * 0.6) { if (!mroCert(s, o.fam) && !M.certs[o.fam]) mroCertBuy(s, o.fam); mroOffer(s, o.id, 'ja'); } }
    out.rev = rev; out.cost = cost;
    M.last = { w, cap, extH, load: Math.round(load * 100) / 100, rev: Math.round(rev), cost: Math.round(cost), own: s.fleet.length * TX.mro.hOwn };
    if (M.log.length > 20) M.log.length = 20;
    return out;
  }
  function mroCertBuy(s, f) {
    const M = mroInit(s); if (!FAMS.includes(f)) return err('Unbekannte Familie');
    if (M.certs[f]) return err('Schon vorhanden'); if (mroOwnFams(s).includes(f)) return err('Für die eigene Flotte schon zertifiziert.');
    if (!payAuto(s, TX.mro.cert.cost)) return noMoney(); M.certs[f] = { ready: s.week + TX.mro.cert.weeks };
    return ok(`Zertifikat ${f}: ${money(TX.mro.cert.cost)}, gültig in ${TX.mro.cert.weeks} Wochen.`);
  }
  function mroHangar(s) {
    const M = mroInit(s), nx = TX.mro.hangar[M.lvl + 1]; if (!nx) return err('Höchste Stufe erreicht'); if (M.build) return err('Schon im Bau');
    if (subSold(s, 'technik')) return err('Die Technik-Tochter ist verkauft.');
    if (!payAuto(s, nx.capex)) return noMoney(); M.build = { lvl: M.lvl + 1, ready: s.week + nx.weeks };
    return ok(`${nx.name}: ${money(nx.capex)}, fertig in ${nx.weeks} Wochen.`);
  }
  function mroOffer(s, id, v) {
    const M = mroInit(s), O = M.offers.find(o => o.id === id); if (!O) return err('Angebot nicht mehr da.');
    if (v === 'ja') { M.ext.push({ who: O.who, fam: O.fam, h: O.h, price: O.price, until: s.week + O.weeks }); M.offers = M.offers.filter(o => o !== O); const m = `Wartungsvertrag mit ${O.who}: ${O.h} Stunden pro Woche (${O.fam}) zu $${O.price}/h.`; M.log.unshift({ w: s.week, t: 'good', m }); return ok(m + (mroCert(s, O.fam) ? '' : ' Achtung: Zertifikat fehlt noch, bis dahin keine Arbeit und kein Umsatz.')); }
    if (v === 'feilschen') { const R = haggle(s, O, txRng(s, 11 + id), 0.06); if (O.gone) M.offers = M.offers.filter(o => o !== O); return R; }
    M.offers = M.offers.filter(o => o !== O); return ok('Abgelehnt.');
  }

  // ================= Leasingfirma =================
  function lsgInit(s) {
    const L = s.lsg = s.lsg || {};
    if (!L.book) L.book = []; if (!L.fleet) L.fleet = []; if (!L.offers) L.offers = []; if (!L.log) L.log = []; if (L.n == null) L.n = 1; if (L.last === undefined) L.last = null;
    return L;
  }
  const lsgPrice = type => AC[type].price * 1e6 * TX.lsg.disc;
  function lsgDelivery(s, type) {
    const L = lsgInit(s), mk = AC[type].maker, open = L.book.filter(b => AC[b.type].maker === mk).length;
    return (AC[type].wide ? TX.lsg.wide : TX.lsg.narrow) + open * TX.lsg.backlog;
  }
  const lsgVal = (s, a) => a.price * Math.max(0.25, 1 - TX.lsg.dep52 * (s.week - a.since) / 52);
  function lsgOrder(s, type, n) {
    n = Math.max(1, Math.min(10, +n || 1));
    if (!AC[type] || /gebraucht/.test(type)) return err('Nur neue Flugzeuge von Airbus oder Boeing.');
    if (subSold(s, 'leasing')) return err('Die Leasingfirma ist verkauft.');
    const L = lsgInit(s), p = lsgPrice(type);
    const wk = lsgDelivery(s, type);
    if (!payAuto(s, p * TX.lsg.dep * n)) return noMoney();
    for (let i = 0; i < n; i++) L.book.push({ id: L.n++, type, ready: s.week + wk + i * 2, price: p });
    const m = `${n}× ${type} bestellt: Anzahlung ${money(p * TX.lsg.dep * n)}, Rest bei Lieferung in ${wk} Wochen.`; L.log.unshift({ w: s.week, t: 'info', m }); return ok(m);
  }
  function leasingWeek(s, news) {
    const out = { rev: 0, cost: 0 };
    if (!s.lsg) return out;
    const L = lsgInit(s), w = s.week, r = txRng(s, 2), chef = autoChefOf(s, 'leasing'), K = s.konzern && s.konzern.subs.leasing;
    for (const b of L.book.filter(b => b.ready <= w)) {
      // Restzahlung als zinslose Raten über 15 Jahre (= Abschreibung): keine grosse Zahlung bei Lieferung
      L.fleet.push({ id: b.id, type: b.type, price: b.price, since: w, lessee: null, rent: 0, until: 0, fin: b.price * (1 - TX.lsg.dep) });
      const m = `${b.type} ausgeliefert. Rest ${money(b.price * (1 - TX.lsg.dep))} in Raten über 15 Jahre. Jetzt einen Mieter finden.`; news.push({ t: 'info', m }); L.log.unshift({ w, t: 'info', m });
    }
    L.book = L.book.filter(b => b.ready > w);
    let rev = 0, cost = TX.lsg.admin * (L.fleet.length || L.book.length ? 1 : 0);
    for (const a of L.fleet) {
      cost += TX.lsg.per + lsgVal(s, a) * 0.0002;
      if (a.fin > 0) { const am = Math.min(a.fin, a.price * (1 - TX.lsg.dep) / TX.lsg.finW); a.fin -= am; cost += am; }
      if (a.lessee && a.until < w) { const m = `Leasing ${a.type} an ${a.lessee} läuft aus, Flugzeug zurück.`; L.log.unshift({ w, t: 'info', m }); a.lessee = null; a.rent = 0; }
      if (a.lessee) {
        if (r() < TX.lsg.pBack * evKOf(s) * (a.risk || 1)) { // Nachtrag 4 F: keine Pleiten, sondern vorzeitige Rückgabe
          const loss = 300000; cost += loss; rev += a.rent * 4;
          const m = `${a.lessee} verkleinert die Flotte und gibt ${a.type} vorzeitig zurück: 4 Monatsraten Ablöse, Rückführung ${money(loss)}. Das Flugzeug sucht einen neuen Mieter.`; news.push({ t: 'warn', m }); L.log.unshift({ w, t: 'warn', m });
          a.lessee = null; a.rent = 0;
        } else rev += a.rent;
      } else cost += TX.lsg.park;
    }
    // Mietangebote für freie Flugzeuge
    L.offers = L.offers.filter(o => o.until >= w && !o.gone && L.fleet.some(a => a.id === o.ac && !a.lessee));
    for (const a of L.fleet.filter(a => !a.lessee)) {
      if (L.offers.some(o => o.ac === a.id) || r() > 0.35) continue;
      const who = (root.CARRIERS || ['Airline'])[Math.floor(r() * Math.min(200, (root.CARRIERS || [1]).length))];
      const risk = r() < 0.25 ? 2.5 : r() < 0.5 ? 1.3 : 0.7;
      L.offers.push({ id: L.n++, ac: a.id, who, risk, price: Math.round(AC[a.type].lease * 1000 * (0.72 + r() * 0.25 + (risk > 2 ? 0.12 : 0))), weeks: (3 + Math.floor(r() * 6)) * 52, until: w + 3 });
    }
    if (chef) for (const o of L.offers.slice()) { const a = L.fleet.find(x => x.id === o.ac), mk = AC[a.type].lease * 1000; if (o.price >= mk * (0.8 + 0.02 * chef.stars) && (o.risk < 2 || K.strat === 'wachstum')) lsgOffer(s, o.id, 'ja'); }
    out.rev = rev; out.cost = cost;
    L.last = { w, rev: Math.round(rev), cost: Math.round(cost), n: L.fleet.length, idle: L.fleet.filter(a => !a.lessee).length, book: L.book.length };
    if (L.log.length > 20) L.log.length = 20;
    return out;
  }
  function lsgOffer(s, id, v) {
    const L = lsgInit(s), O = L.offers.find(o => o.id === id); if (!O) return err('Angebot nicht mehr da.');
    const a = L.fleet.find(x => x.id === O.ac);
    if (v === 'ja') { a.lessee = O.who; a.rent = O.price; a.until = s.week + O.weeks; a.risk = O.risk; L.offers = L.offers.filter(o => o.ac !== a.id); const m = `${a.type} an ${O.who} vermietet: ${money(O.price)} pro Woche, ${Math.round(O.weeks / 52)} Jahre.`; L.log.unshift({ w: s.week, t: 'good', m }); return ok(m); }
    if (v === 'feilschen') { const R = haggle(s, O, txRng(s, 21 + id), 0.05); if (O.gone) L.offers = L.offers.filter(o => o !== O); return R; }
    L.offers = L.offers.filter(o => o !== O); return ok('Abgelehnt.');
  }
  function lsgSell(s, id) {
    const L = lsgInit(s), a = L.fleet.find(x => x.id === id); if (!a) return err('Flugzeug nicht gefunden');
    const v = Math.round(lsgVal(s, a) * (a.lessee ? 1 : 0.95) / 1e5) * 1e5; s.cash += v - (a.fin || 0); L.fleet = L.fleet.filter(x => x !== a);
    return ok(`${a.type} verkauft für ${money(v)}${a.lessee ? ' (mit Mietvertrag)' : ''}${a.fin ? `, offene Raten ${money(a.fin)} abgelöst` : ''}.`);
  }
  function lsgToOwn(s, id) {
    const L = lsgInit(s), a = L.fleet.find(x => x.id === id); if (!a) return err('Flugzeug nicht gefunden');
    if (a.lessee) return err('Ist vermietet.');
    if (a.fin > 0 && !payAuto(s, a.fin)) return noMoney();
    addAircraft(s, a.type, 'buy'); L.fleet = L.fleet.filter(x => x !== a);
    return ok(`${a.type} an deine Airline übergeben${a.fin ? ` (offene Raten ${money(a.fin)} bezahlt)` : ''}.`);
  }
  const lsgAssets = s => s.lsg ? s.lsg.fleet.reduce((x, a) => x + lsgVal(s, a) - (a.fin || 0), 0) + s.lsg.book.reduce((x, b) => x + b.price * TX.lsg.dep, 0) : 0;

  // ================= Bodenabfertigung & Catering =================
  function gndInit(s) {
    const B = s.gnd = s.gnd || {};
    if (!B.bases) B.bases = {}; if (!B.ext) B.ext = []; if (!B.offers) B.offers = []; if (!B.log) B.log = []; if (B.n == null) B.n = 1; if (B.last === undefined) B.last = null; if (!B.cat) B.cat = 'std'; if (B.strike == null) B.strike = 0;
    return B;
  }
  const groundAt = (s, c) => !!(s.gnd && s.gnd.bases[c] && !subSold(s, 'ground'));
  function groundMct(s) { if (!s.gnd) return; for (const c in s.gnd.bases) if (!subSold(s, 'ground') && AP[c]) EFF.mct[c] = Math.max(0.3, mctOf(c) - 5 / 60); }
  const gndW = c => 0.7 + 0.3 * AP[c].w;
  function groundWeek(s, news) {
    const out = { rev: 0, cost: 0 };
    if (!s.gnd || !Object.keys(s.gnd.bases).length) return out;
    const B = gndInit(s), w = s.week, r = txRng(s, 3), chef = autoChefOf(s, 'ground'), K = s.konzern && s.konzern.subs.ground;
    const sold = subSold(s, 'ground');
    B.ext = B.ext.filter(c => c.until >= w);
    let save = 0, extRev = 0, cost = 0, turns = 0;
    const cat = TX.gnd.cat[B.cat];
    for (const c in B.bases) {
      const X = B.bases[c]; let own = 0;
      for (const rt of s.routes) if (rt.a === c || rt.b === c) own += rt.freq || 0;
      const sf = [0.88, 1, 1.15][X.staff];
      const ext = B.ext.filter(e => e.base === c).reduce((x, e) => x + e.n, 0);
      const strike = B.strike >= w ? 1 : 0;
      cost += TX.gnd.fix + (own + ext) * (TX.gnd.own * sf + cat.c) * gndW(c);
      save += own * (TX.gnd.mkt * gndW(c)) * (strike ? 0.3 : 1);
      extRev += B.ext.filter(e => e.base === c).reduce((x, e) => x + e.n * e.price, 0) * (strike ? 0.3 : 1);
      turns += own + ext;
      X.q = clamp((X.q || 1) + (([0.9, 1, 1.1][X.staff]) - (X.q || 1)) * 0.05, 0.6, 1.2);
    }
    // Streikrisiko: knappes Personal erhöht es (folgt der Einstellung)
    const lowStaff = Object.values(B.bases).some(X => X.staff === 0);
    if (!sold && B.strike < w && r() < 0.006 * evKOf(s) * (lowStaff ? 3 : 1)) {
      B.strike = w + 1; const m = 'Streik beim Bodenpersonal: diese und nächste Woche nur Notbetrieb, Fremdabfertiger teuer eingekauft.'; news.push({ t: 'bad', m }); B.log.unshift({ w, t: 'bad', m });
    }
    if (B.cat === 'plus') s.rep = Math.min(100, s.rep + TX.gnd.cat.plus.rep * 0.1);
    // Angebote fremder Airlines an deinen Basen
    B.offers = B.offers.filter(o => o.until >= w && !o.gone);
    if (!sold && w >= (B.next || 0) && B.offers.length < 3) {
      B.next = w + TX.gnd.every;
      const bs = Object.keys(B.bases), c = bs[Math.floor(r() * bs.length)];
      const who = (root.CARRIERS || ['Airline'])[Math.floor(r() * Math.min(150, (root.CARRIERS || [1]).length))];
      B.offers.push({ id: B.n++, base: c, who, n: 5 + Math.floor(r() * 30), price: Math.round(TX.gnd.mkt * gndW(c) * (0.8 + r() * 0.25)), weeks: 52 + Math.floor(r() * 3) * 26, until: w + 4 });
      if (!chef) news.push({ t: 'info', m: `${who} fragt Bodenabfertigung in ${AP[c].city} an. Konzern → Weitere Töchter.` });
    }
    if (chef) for (const o of B.offers.slice()) if (o.price >= TX.gnd.own * gndW(o.base) * (K.strat === 'wachstum' ? 1.05 : 1.15)) gndOffer(s, o.id, 'ja');
    out.rev = save + extRev; out.cost = cost;
    B.last = { w, save: Math.round(save), ext: Math.round(extRev), cost: Math.round(cost), turns: Math.round(turns), strike: B.strike >= w };
    if (B.log.length > 20) B.log.length = 20;
    return out;
  }
  function gndOpen(s, c) {
    const B = gndInit(s); if (!s.bases[c]) return err('Nur an deinen Basen.'); if (B.bases[c]) return err('Schon offen.');
    if (subSold(s, 'ground')) return err('Die Bodenabfertigung ist verkauft.');
    const cost = Math.round(TX.gnd.open * gndW(c) / 1e5) * 1e5; if (!payAuto(s, cost)) return noMoney(); B.bases[c] = { since: s.week, staff: 1, q: 1 };
    applyInfra(s);
    return ok(`Eigene Bodenabfertigung in ${AP[c].city}: ${money(cost)} für Geräte. Umsteigezeit −5 Minuten.`);
  }
  function gndClose(s, c) { const B = gndInit(s); if (!B.bases[c]) return err('Nicht offen.'); delete B.bases[c]; B.ext = B.ext.filter(e => e.base !== c); applyInfra(s); return ok(`Bodenabfertigung ${AP[c].city} geschlossen.`); }
  function gndSet(s, k, c, v) {
    const B = gndInit(s);
    if (k === 'cat') { if (!TX.gnd.cat[v]) return err('?'); B.cat = v; return ok(`Catering: ${TX.gnd.cat[v].name}.`); }
    if (k === 'staff') { if (!B.bases[c]) return err('?'); B.bases[c].staff = clamp(+v, 0, 2); return ok('Gespeichert.'); }
    return err('?');
  }
  function gndOffer(s, id, v) {
    const B = gndInit(s), O = B.offers.find(o => o.id === id); if (!O) return err('Angebot nicht mehr da.');
    if (v === 'ja') { if (!B.bases[O.base]) return err('Basis nicht mehr offen.'); B.ext.push({ who: O.who, base: O.base, n: O.n, price: O.price, until: s.week + O.weeks }); B.offers = B.offers.filter(o => o !== O); const m = `${O.who}: ${O.n} Abfertigungen pro Woche in ${AP[O.base].city} zu ${money(O.price)}.`; B.log.unshift({ w: s.week, t: 'good', m }); return ok(m); }
    if (v === 'feilschen') { const R = haggle(s, O, txRng(s, 31 + id), 0.06); if (O.gone) B.offers = B.offers.filter(o => o !== O); return R; }
    B.offers = B.offers.filter(o => o !== O); return ok('Abgelehnt.');
  }

  // ================= Loyalty: Meilen an Banken =================
  function loyInit(s) {
    const Y = s.loyx = s.loyx || {};
    if (!Y.banks) Y.banks = []; if (!Y.offers) Y.offers = []; if (!Y.log) Y.log = []; if (Y.liab == null) Y.liab = 0; if (Y.n == null) Y.n = 1; if (Y.deval == null) Y.deval = 0; if (Y.last === undefined) Y.last = null;
    return Y;
  }
  const loyDeval = s => !!(s.loyx && s.loyx.deval >= s.week);
  function loyWeek(s, news) {
    const out = { rev: 0, cost: 0 };
    if (!s.loyx || !(s.ffp && s.ffp.on)) return out;
    const Y = loyInit(s), w = s.week, r = txRng(s, 4), chef = autoChefOf(s, 'loyalty'), K = s.konzern && s.konzern.subs.loyalty;
    Y.banks = Y.banks.filter(b => b.until >= w);
    let rev = 0, added = 0;
    for (const b of Y.banks) { rev += b.k * b.price; added += b.k * 1000 * TX.loy.red * (1 - TX.loy.brk); }
    const redeem = Y.liab * TX.loy.out;
    Y.liab += added - redeem;
    // Angebote
    Y.offers = Y.offers.filter(o => o.until >= w && !o.gone);
    const mem = s.ffp.members || 0;
    if (!subSold(s, 'loyalty') && mem > 50000 && w >= (Y.next || 0) && Y.offers.length < 3) {
      Y.next = w + TX.loy.every;
      const k = Math.round(mem / 1000 * (0.3 + r() * 0.7));
      Y.offers.push({ id: Y.n++, who: LOY_BANKS[Math.floor(r() * LOY_BANKS.length)], k, price: Math.round((8 + r() * 5 + (mem > 1e6 ? 2 : 0)) * 10) / 10, weeks: 52 + Math.floor(r() * 3) * 52, until: w + 4 });
      if (!chef) news.push({ t: 'info', m: 'Ein Partner will Meilen für seine Kunden kaufen. Konzern → Weitere Töchter.' });
    }
    if (chef) for (const o of Y.offers.slice()) if (o.price >= (K.strat === 'wachstum' ? 9 : 10.5)) loyOffer(s, o.id, 'ja');
    out.rev = rev; out.cost = redeem;
    Y.last = { w, rev: Math.round(rev), redeem: Math.round(redeem), liab: Math.round(Y.liab), k: Y.banks.reduce((x, b) => x + b.k, 0) };
    if (Y.log.length > 20) Y.log.length = 20;
    return out;
  }
  function loyOffer(s, id, v) {
    const Y = loyInit(s), O = Y.offers.find(o => o.id === id); if (!O) return err('Angebot nicht mehr da.');
    if (v === 'ja') { Y.banks.push({ who: O.who, k: O.k, price: O.price, until: s.week + O.weeks }); Y.offers = Y.offers.filter(o => o !== O); const m = `${O.who} kauft ${fmt(O.k)}k Meilen pro Woche zu $${O.price} pro 1000.`; Y.log.unshift({ w: s.week, t: 'good', m }); return ok(m); }
    if (v === 'feilschen') { const R = haggle(s, O, txRng(s, 41 + id), 0.05); if (O.gone) Y.offers = Y.offers.filter(o => o !== O); return R; }
    Y.offers = Y.offers.filter(o => o !== O); return ok('Abgelehnt.');
  }
  function loyDevalue(s) {
    const Y = loyInit(s); if (loyDeval(s)) return err('Läuft schon.');
    const cut = Y.liab * 0.15; Y.liab -= cut; Y.deval = s.week + 26;
    return ok(`Prämien abgewertet: Meilenschuld −${money(cut)}. Dein Vielfliegerprogramm ist 26 Wochen 10 % weniger attraktiv, Mitglieder ärgern sich.`);
  }
  // Wirkung auf konzFx (ffp): Abwertung macht das Programm weniger attraktiv
  const loyFx = s => loyDeval(s) ? 0.9 : 1;

  // ================= Gesamtwoche =================
  function tochterWeek(s, news) {
    const m = mroWeek(s, news), l = leasingWeek(s, news), g = groundWeek(s, news), y = loyWeek(s, news);
    return { mro: m, lsg: l, gnd: g, loy: y };
  }
  function txView(s) {
    return { mro: s.mro ? mroInit(s) : null, lsg: s.lsg ? lsgInit(s) : null, gnd: s.gnd ? gndInit(s) : null, loy: s.loyx ? loyInit(s) : null, fams: FAMS, ownFams: mroOwnFams(s), cap: mroCap(s) };
  }

  Object.assign(root.Game, { TX, FAMS, famOf, mroCert, mroCap, lsgPrice, lsgDelivery, lsgVal, gndW, groundAt, txView,
    tx: {
      mroStart: s => { mroInit(s); return ok('Technik-Abteilung bereit für Fremdaufträge (Hangar bauen).'); }, mroHangar, mroCert: mroCertBuy, mroOffer,
      lsgStart: s => { lsgInit(s); return ok('Leasingfirma gegründet.'); }, lsgOrder, lsgOffer, lsgSell, lsgToOwn,
      gndOpen, gndClose, gndSet, gndOffer,
      loyStart: s => { if (!(s.ffp && s.ffp.on)) return err('Zuerst das Vielfliegerprogramm starten (Marketing).'); loyInit(s); return ok('Partnergeschäft gestartet.'); }, loyOffer, loyDevalue,
    } });
