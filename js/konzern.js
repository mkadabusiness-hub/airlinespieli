// Airlinespieli – Konzern (Phase 3a): Holding, Töchter, Chefs, Verrechnung, Synergien, Verkauf
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
// Grundsatz: Ohne Eingriff des Spielers (kein Chef, Marktpreis, nichts verkauft) ändert der Konzern keine Zahl.
// Die Töchter teilen die bestehenden Erlöse und Kosten nur neu auf; Verrechnungen heben sich im Konzern auf.
'use strict';

  // ---------- Konfiguration ----------
  const SUBS = {
    airline: { kind: 'Airline', suf: 'Airline', mult: 6, area: 'routes', areaL: 'Routen', info: 'Flugbetrieb: Tickets, Zusatzverkäufe, Fracht. Bezahlt die anderen Töchter für ihre Leistungen.' },
    technik: { kind: 'Technik (MRO)', suf: 'Technik', mult: 8, area: 'fleet', areaL: 'Flotte', sell: true,
      ic: { what: 'Wartung, Checks und Mechaniker', mk: 0.12, vz: -0.05 }, info: 'Wartet deine Flotte. Mit Wachstum nimmt sie auch Fremdaufträge anderer Airlines an.' },
    loyalty: { kind: 'Vielfliegerprogramm', suf: 'Miles', mult: 12, area: 'marketing', areaL: 'Marketing', sell: true,
      ic: { what: 'Meilen für deine Passagiere', mk: 0.25, vz: -0.2 }, info: 'Verkauft Meilen an die Airline und an Banken. Die Meilen der Mitglieder sind eine Schuld in der Bilanz.' },
    tour: { kind: 'Reiseveranstalter', suf: 'Ferien', mult: 9, area: 'marketing', areaL: 'Marketing', sell: true, info: 'Pauschalreisen: Flug plus Hotel. Lebt von der Marge auf den Hotelpreis.' },
    premium: { kind: 'Premium & Lounges', suf: 'Premium', mult: 8, area: 'premium', areaL: 'Premium', sell: true, info: 'Lounges, Mall, VIP-Terminal und weitere Premium-Projekte.' },
    airports: { kind: 'Flughäfen', suf: 'Airports', mult: 14, area: 'infra', areaL: 'Ausbau', sell: true, info: 'Eigene Flughäfen: Gebühren aller Airlines, die dort landen.' },
    hotels: { kind: 'Hotels & Destination', suf: 'Hotels', mult: 10, area: 'hub', areaL: 'Drehkreuz', sell: true,
      ic: { what: 'Hotelzimmer für Pauschalreisen', mk: 0.3, vz: 0.05, base: 'pkg' }, info: 'Partnerhotels und Destination an deinen Basen, Stopover-Programm.' },
    cargo: { kind: 'Cargo', suf: 'Cargo', mult: 8, area: 'cargo', areaL: 'Fracht', sell: true, info: 'Verkauft Frachtraum an Spediteure: Spotmarkt, Verträge, Frachtterminal. Mietet den Frachtraum von der Airline (55 % des Frachtumsatzes).' },
    leasing: { kind: 'Leasingfirma', suf: 'Leasing', mult: 9, area: 'toechter', areaL: 'Weitere Töchter', sell: true, info: 'Bestellt Flugzeuge bei Airbus und Boeing und vermietet sie an andere Airlines. Risiko: Pleite eines Mieters.' },
    ground: { kind: 'Bodenabfertigung & Catering', suf: 'Ground', mult: 8, area: 'toechter', areaL: 'Weitere Töchter', sell: true, info: 'Fertigt deine Flüge an eigenen Basen ab, auch für fremde Airlines. Spart die Gebühren fremder Abfertiger. Risiko: Streik.' },
    portal: { kind: 'Reiseportal (OTA)', suf: 'Reisen', mult: 14, area: 'portal', areaL: 'Reiseportal', sell: true, info: 'Online-Reisebüro: verkauft eigene und fremde Flüge sowie Hotels. Lebt von Provisionen, Gebühren und Hotelmargen.' },
  };
  const SUB_KEYS = Object.keys(SUBS);
  const STRAT = {
    wachstum: { name: 'Wachstum', vol: 0.06, eff: 0.006, q: -0.02, val: 1.15, info: 'Mehr Umsatz (bis +6 % je Stern), etwas teurer pro Einheit, Qualität leidet leicht. Höherer Firmenwert.' },
    gewinn: { name: 'Gewinn', vol: -0.01, eff: -0.02, q: 0, val: 1, info: 'Kosten runter (bis −2 % je Stern), etwas weniger Umsatz.' },
    halten: { name: 'Halten', vol: 0, eff: -0.005, q: 0.01, val: 1, info: 'Ruhiger Betrieb, wenig Fehler, Qualität steigt leicht.' },
    sanieren: { name: 'Sanieren', vol: -0.025, eff: -0.04, q: -0.05, val: 0.85, info: 'Harte Kostenschnitte (bis −4 % je Stern), Umsatz und Qualität sinken, mehr Fehler. Nur für Verlust-Töchter.' },
  };
  const CHEF_PAY = stars => 3000 + 3000 * stars; // pro Woche
  const CHEF_FIRST = ['Andrea', 'Luca', 'Nina', 'Reto', 'Sara', 'Yusuf', 'Leila', 'Marco', 'Claudia', 'Samir', 'Petra', 'Jonas', 'Amira', 'Beat', 'Fatima', 'Urs'];
  const CHEF_LAST = ['Meier', 'Rossi', 'Keller', 'Haddad', 'Brunner', 'Ferrari', 'Gerber', 'Benali', 'Huber', 'Moser', 'Nasser', 'Frei', 'Kaya', 'Bianchi', 'Steiner', 'Mansour'];
  const BUYERS = ['Private-Equity-Fonds Helvetia Capital', 'Staatsfonds aus dem Golf', 'Infrastruktur-Fonds Alpina', 'Reisekonzern Europa Holiday', 'Familienholding Brunner', 'Pensionskasse Zürich-Land', 'US-Investor Blue Harbor', 'Konkurrenz-Airline'];
  const SUB_BUYER = { technik: [0, 2, 6, 7], loyalty: [0, 1, 6, 4], tour: [3, 0, 4, 6], premium: [1, 0, 4, 2], airports: [2, 1, 5, 6], hotels: [3, 1, 4, 0], portal: [3, 0, 6, 1], cargo: [0, 1, 6, 7], leasing: [0, 1, 6, 5], ground: [0, 2, 5, 7] };

  // ---------- Grundlagen ----------
  const kzRng = s => rngFrom(s.week * 104729 + 17 + Math.round(Math.abs(s.cash) / 1e7));
  function konzInit(s) {
    const K = s.konzern = s.konzern || {};
    K.name = K.name || (s.name || 'Airlinespieli') + ' Holding';
    K.subs = K.subs || {};
    const first = String(s.name || 'Airlinespieli').split(' ')[0];
    for (const k of SUB_KEYS) {
      const t = K.subs[k] = K.subs[k] || {};
      if (!t.name) t.name = k === 'airline' ? (s.name || 'Airlinespieli') : first + ' ' + SUBS[k].suf;
      if (!t.strat) t.strat = 'halten';
      if (!t.price) t.price = 'markt';
      if (t.q == null) t.q = 1;
      if (t.vol == null) t.vol = 1;
      if (t.eff == null) t.eff = 1;
      if (!t.hist) t.hist = [];
      if (t.chef === undefined) t.chef = null;
      if (t.sold === undefined) t.sold = null;
    }
    if (!K.log) K.log = [];
    if (K.offers === undefined) K.offers = null;
    if (K.cands === undefined) K.cands = null;
    return K;
  }
  const kzSub = (s, k) => s.konzern && s.konzern.subs[k];
  const owned = (s, k) => { const t = kzSub(s, k); return !t || !t.sold; };
  function subActive(s, k) {
    switch (k) {
      case 'airline': return true;
      case 'technik': return s.fleet.length > 0;
      case 'loyalty': return !!(s.ffp && (s.ffp.on || (s.ffp.members || 0) > 1000));
      case 'tour': return !!(s.tour && s.tour.on);
      case 'premium': return !!(s.lux && s.lux.projects.some(p => p.phase !== 'study' && p.phase !== 'offer' && p.phase !== 'gone'));
      case 'airports': return Object.keys(s.ownAirports || {}).some(c => s.ownAirports[c].done) || !!(s.apo && Object.keys(s.apo.list).length);
      case 'hotels': return Object.keys(s.hubx || {}).some(b => s.bases[b] && (s.hubx[b].lvl >= 1)) || !!(s.htl && s.htl.props.length);
      case 'leasing': return !!(s.lsg && (s.lsg.fleet.length || s.lsg.book.length));
      case 'ground': return !!(s.gnd && Object.keys(s.gnd.bases).length);
      case 'portal': return !!(s.portal && s.portal.on && s.week >= s.portal.ready);
      case 'cargo': return !!(s.cargo && ((s.cargo.last && s.cargo.last.t > 0) || s.cargo.term.lvl > 0));
    }
    return false;
  }
  // Wirkung auf die Simulation (alles 1, solange der Spieler nichts verändert)
  function konzFx(s) {
    const K = s.konzern; if (!K) return { fail: 1, ffp: 1, pkg: 1 };
    const T = K.subs.technik, L = K.subs.loyalty, H = K.subs.hotels;
    const fail = (T.sold ? 1.15 : (T.price === 'vorzug' ? 0.7 : 1) * (1 + (1 - T.q) * 1.5)) * (T.sold ? 1 : mroFail(s));
    const ffp = (L.sold ? 0.9 : (L.price === 'vorzug' ? 1.2 : 1) * (1 - (1 - L.q) * 0.8)) * loyFx(s);
    const pkg = H.sold ? 0.95 : (H.price === 'vorzug' && subActive(s, 'hotels') ? 1.15 : 1) * (1 - (1 - H.q) * 0.5);
    return { fail, ffp, pkg };
  }
  const konzSig = s => { const f = konzFx(s); return f.ffp === 1 && f.pkg === 1 ? '' : 'K' + f.ffp.toFixed(3) + f.pkg.toFixed(3); };
  const ownApUpkeep = s => { let v = 0; for (const c in s.ownAirports || {}) if (s.ownAirports[c].done) v += 1.2e9 * sizeOf(s.ownAirports[c].of) * 0.0004; return v; };
  const techWage = s => s.staff && s.staff.tech ? s.staff.tech.head * STAFF.tech.wage * s.staff.tech.wage / 52 : 0;

  // Grund-Erfolgsrechnung jeder Tochter aus den Wochenzahlen (ext = Umsatz mit Dritten)
  function subBase(s, W) {
    const c = W.cost || {}, pkg = (W.ancBy || {}).pkg || 0, X = W.kx || { apo: {}, htl: {}, tx: { mro: {}, lsg: {}, gnd: {}, loy: {} } };
    const own = (c.mx || 0) + (c.checks || 0) + techWage(s);
    return {
      technik: { ext: X.tx.mro.rev || 0, cost: own + (c.mro || 0), icb: own },
      loyalty: { ext: (W.ffpRev || 0) + (X.tx.loy.rev || 0), cost: (c.ffp || 0) + (c.loy || 0), icb: c.ffp || 0 },
      tour: { ext: pkg + (W.tourRev || 0), cost: (c.tour || 0) + (c.tourx || 0) + (c.reqm || 0) },
      premium: { ext: W.luxRev || 0, cost: c.lux || 0 },
      airports: { ext: (W.apIncome || 0) + (X.apo.rev || 0), cost: ownApUpkeep(s) + (c.apo || 0) },
      hotels: { ext: (W.hubRev || 0) + (X.htl.rev || 0), cost: (c.hub || 0) + (c.htl || 0) },
      leasing: { ext: X.tx.lsg.rev || 0, cost: c.lsg || 0 },
      ground: { ext: X.tx.gnd.rev || 0, cost: c.gnd || 0 },
      portal: { ext: W.portalRev || 0, cost: c.portal || 0 },
      cargo: { ext: W.cargoRev || 0, cost: (c.cargo || 0) + (W.cargoHand || 0) },
    };
  }
  // Verrechnungspreis einer Leistung (was der Abnehmer bezahlt)
  function icCharge(s, k, B, rate) {
    const d = SUBS[k].ic; if (!d) return 0;
    if (d.base === 'pkg') return B.tour.ext * rate;
    return (B[k].icb != null ? B[k].icb : B[k].cost) * (1 + rate);
  }
  const icRate = (s, k) => { const t = kzSub(s, k), d = SUBS[k].ic; return t && t.price === 'vorzug' ? d.vz : d.mk; };

  // ---------- Woche ----------
  // Gibt { cost, rev } zurück: Zusatzkosten und -erlöse des Konzerns (beide 0 ohne Eingriff)
  function konzernWeek(s, W, news) {
    const K = konzInit(s), r = kzRng(s);
    const B = subBase(s, W);
    let addCost = 0, addRev = 0;
    const P = {}; // Erfolgsrechnung je Tochter
    for (const k of SUB_KEYS) P[k] = { ext: 0, icIn: 0, icOut: 0, cost: 0, chef: 0, fx: 0 };
    // 1) Grundwerte
    for (const k in B) { P[k].ext = B[k].ext; P[k].cost = B[k].cost; }
    // 2) Verrechnung: Technik und Miles an die Airline, Hotels an den Reiseveranstalter
    const pay = (from, to, v) => { P[to].icIn += v; P[from].icOut += v; };
    if (subActive(s, 'technik')) { const v = icCharge(s, 'technik', B, icRate(s, 'technik')); if (owned(s, 'technik')) pay('airline', 'technik', v); }
    if (subActive(s, 'loyalty')) { const v = icCharge(s, 'loyalty', B, icRate(s, 'loyalty')); if (owned(s, 'loyalty')) pay('airline', 'loyalty', v); }
    if (subActive(s, 'hotels') && subActive(s, 'tour')) { const v = icCharge(s, 'hotels', B, icRate(s, 'hotels')); if (owned(s, 'hotels') && owned(s, 'tour')) pay('tour', 'hotels', v); }
    if (subActive(s, 'cargo') && owned(s, 'cargo')) pay('cargo', 'airline', B.cargo.ext * CG.rent); // Fracht: Cargo mietet den Frachtraum
    // 3) Qualität: wirkt auf die Kosten (q = 1 neutral)
    for (const k in B) {
      const t = K.subs[k]; if (t.sold) continue;
      const qd = B[k].cost * (1 - t.q) * 0.5;
      if (Math.abs(qd) > 0.5) { P[k].fx += qd; addCost += Math.max(0, qd); addRev += Math.max(0, -qd); }
    }
    // 4) Chefs und Strategie (nur delegierte Töchter)
    for (const k in B) {
      const t = K.subs[k]; if (t.sold || !t.chef) continue;
      const act = subActive(s, k), st = STRAT[t.strat] || STRAT.halten, stars = t.chef.stars;
      const sal = CHEF_PAY(stars); P[k].chef += sal; addCost += sal;
      if (!act) continue;
      // Volumen und Effizienz nähern sich dem Ziel der Strategie (3 % pro Woche)
      const om = optOf(t.chef); // Nachtrag 4 E: Aktienoptionen verstärken die Wirkung
      const vT = k === 'technik' ? 1 + Math.max(0, st.vol) * stars * 0.5 * om.mul : 1 + st.vol * stars * om.mul;
      const eT = 1 + st.eff * stars * om.mul;
      t.vol += (vT - t.vol) * 0.03; t.eff += (eT - t.eff) * 0.03;
      const volRev = k === 'technik' ? B.technik.icb * 1.15 : B[k].ext;
      const d = volRev * (t.vol - 1) - B[k].cost * (t.vol * t.eff - 1);
      P[k].fx -= d; if (d >= 0) addRev += d; else addCost -= d;
      if (k === 'technik') P[k].ext += volRev * (t.vol - 1);
      // Der Chef steuert die Hebel selbst
      if (k === 'tour' && s.tour && t.auto !== false) { const m = { wachstum: 0.1, gewinn: 0.24, sanieren: 0.22 }[t.strat]; if (m && Math.abs(s.tour.margin - m) > 0.004) s.tour.margin = Math.round((s.tour.margin + (m > s.tour.margin ? 0.01 : -0.01)) * 100) / 100; }
      // Fehler: schlechte Chefs und harte Sanierung machen mehr
      const pErr = (0.03 * (5 - stars) / 4 + (t.strat === 'sanieren' ? 0.012 : 0)) * om.err;
      if (r() < pErr) {
        const loss = Math.max(20000, (B[k].cost + B[k].ext) * (0.4 + r() * 0.8));
        P[k].fx += loss; addCost += loss;
        const m = `${t.name}: ${chefErr(k, r)} Kosten ${money(loss)}. Chef ${t.chef.name} (${'★'.repeat(stars)}).`;
        news.push({ t: 'bad', m }); K.log.unshift({ w: s.week, t: 'bad', m });
      }
    }
    // 5) Verkaufte Töchter: Gewinn geht an den Käufer, ihre Leistungen kosten Marktpreis
    for (const k in B) {
      const t = K.subs[k]; if (!t.sold) continue;
      let d = -B[k].ext + B[k].cost, charge = 0, payer = 'airline';
      if (SUBS[k].ic && subActive(s, k)) {
        if (SUBS[k].ic.base === 'pkg') { payer = 'tour'; charge = owned(s, 'tour') && subActive(s, 'tour') ? B.tour.ext * SUBS[k].ic.mk : 0; }
        else charge = icCharge(s, k, B, SUBS[k].ic.mk);
      }
      if (k === 'cargo') charge = -B.cargo.ext * CG.rent; // der Käufer mietet weiter deinen Frachtraum
      d -= charge; P[payer].fx += charge;
      if (k === 'tour' && owned(s, 'hotels') && subActive(s, 'hotels')) { const v = B.tour.ext * SUBS.hotels.ic.mk; d += v; P.hotels.ext += v; } // der Käufer bezahlt deine Hotels
      if (d >= 0) addRev += d; else addCost -= d;
    }
    // 6) Airline = Rest des Konzerns (ohne alle Töchter, auch verkaufte)
    P.airline.ext = W.groupRev - Object.keys(B).reduce((x, k) => x + B[k].ext, 0);
    P.airline.cost = W.groupCost - Object.keys(B).reduce((x, k) => x + B[k].cost, 0);
    // 6b) Phase 3b: Minderheiten, Beteiligungen, Joint Ventures
    { const X = konzernExtra(s, W, P, news, r); addCost += X.cost; addRev += X.rev; }
    // 7) Qualität driftet
    for (const k of SUB_KEYS) {
      const t = K.subs[k]; if (t.sold) continue;
      let qT = 1;
      if (t.chef) qT += 0.03 * (t.chef.stars - 3) + (STRAT[t.strat] || STRAT.halten).q;
      if (SUBS[k].ic && t.price === 'vorzug') qT -= 0.12;
      t.q = clamp(t.q + (qT - t.q) * 0.02, 0.6, 1.2);
      if (Math.abs(t.q - 1) < 1e-4 && qT === 1) t.q = 1;
    }
    // 8) Verlauf je Tochter
    for (const k of SUB_KEYS) {
      const t = K.subs[k], p = P[k];
      if (t.sold && k !== 'airline') { t.hist.push({ w: s.week, rev: 0, profit: 0 }); }
      else {
        const rev = p.ext + p.icIn, cost = p.cost + p.icOut + p.chef + p.fx;
        t.last = { ext: Math.round(p.ext), icIn: Math.round(p.icIn), icOut: Math.round(p.icOut), cost: Math.round(p.cost), chef: Math.round(p.chef), fx: Math.round(p.fx), rev: Math.round(rev), profit: Math.round(rev - cost) };
        t.hist.push({ w: s.week, rev: t.last.rev, profit: t.last.profit });
      }
      if (t.hist.length > 52) t.hist.shift();
    }
    // Quartalsmeldung der delegierten Töchter (nur das Wichtigste)
    if (s.week % 13 === 0) {
      for (const k of SUB_KEYS) {
        const t = K.subs[k]; if (!t.chef || t.sold || !subActive(s, k)) continue;
        const q = t.hist.slice(-13).reduce((x, y) => x + y.profit, 0);
        const m = `Quartal ${t.name} (Chef ${t.chef.name}, ${STRAT[t.strat].name}): Gewinn ${money(q)}.`;
        K.log.unshift({ w: s.week, t: q >= 0 ? 'good' : 'warn', m });
        if (q < 0) news.push({ t: 'warn', m });
      }
    }
    if (K.offers && s.week > K.offers.until) { K.offers = null; }
    if (K.log.length > 40) K.log.length = 40;
    return { cost: addCost, rev: addRev };
  }
  function chefErr(k, r) {
    const L = {
      technik: ['Falsche Ersatzteile bestellt.', 'Ein Check dauerte länger als geplant.', 'Behörde beanstandet die Dokumentation.'],
      loyalty: ['Doppelte Meilengutschrift nach IT-Fehler.', 'Bank-Partner verlangt Nachbesserung.', 'Kündigungswelle nach Regeländerung.'],
      tour: ['Überbuchte Hotels, Gäste umquartiert.', 'Katalog zu spät gedruckt.', 'Reiseleiter-Streik am Ferienziel.'],
      premium: ['Lounge-Umbau über Budget.', 'Lieferant für die VIP-Küche fällt aus.', 'Schlechte Bewertungen nach Personalmangel.'],
      airports: ['Gepäckanlage ausgefallen.', 'Bauprojekt teurer als offeriert.', 'Busse für Aussenpositionen fehlen.'],
      cargo: ['Kühlcontainer zu spät bestellt.', 'Falsch deklarierte Sendung beim Zoll.', 'Spediteur reklamiert verpasste Anschlüsse.'],
      leasing: ['Mietvertrag mit Lücke bei der Wartungsreserve.', 'Flugzeug zu spät überführt.', 'Versicherung falsch abgeschlossen.'],
      ground: ['Gepäck falsch verladen.', 'Enteisung zu spät bestellt.', 'Catering-Lieferung vergessen.'],
      hotels: ['Partnerhotel kündigt Kontingent.', 'Stopover-Gäste ohne Transfer.', 'Destinations-Werbung am Ziel vorbei.'],
    }[k] || ['Planungsfehler.'];
    return L[Math.floor(r() * L.length)];
  }

  // ---------- Bewertung und Bilanz light ----------
  function subBalance(s, k) {
    const K = s.konzern, t = K.subs[k];
    let assets = 0, debts = 0;
    switch (k) {
      case 'airline': assets = fleetValue(s); debts = planLeft(s); break;
      case 'technik': assets = 5e6 + 1.5e6 * s.fleet.length + (s.mro ? TX.mro.hangar.slice(0, s.mro.lvl + 1).reduce((x, h) => x + h.capex, 0) * 0.7 : 0); break;
      case 'loyalty': assets = 2e6 + (s.ffp && s.ffp.card ? 5e6 : 0); debts = (s.ffp ? s.ffp.members || 0 : 0) * 8 + (s.loyx ? s.loyx.liab : 0); break;
      case 'leasing': assets = lsgAssets(s); break;
      case 'ground': assets = s.gnd ? Object.keys(s.gnd.bases).length * 6e6 : 0; break;
      case 'tour': assets = 1e6; debts = ((s.last && s.last.ancBy && s.last.ancBy.pkg) || 0) * 4; break;
      case 'premium': for (const p of (s.lux ? s.lux.projects : [])) if (LUX[p.kind] && p.tier && p.phase !== 'study' && p.phase !== 'offer') assets += LUX[p.kind].capex[Math.max(0, p.tier - 1)] * 0.7; break;
      case 'airports': for (const c in s.ownAirports || {}) if (s.ownAirports[c].done) assets += 1.2e9 * sizeOf(s.ownAirports[c].of); assets += aoAssets(s); break;
      case 'cargo': assets = CG.term[termLvl(s)].capex; break;
      case 'hotels': for (const b in s.hubx || {}) { const H = s.hubx[b]; if (H.lvl >= 1) assets += DEST[1].capex || 0; if (H.lvl >= 2) assets += DEST[2].capex || 0; } assets += htAssets(s); break;
    }
    return { assets, debts };
  }
  const staffOf = (s, k) => {
    const all = Object.keys(STAFF).reduce((x, j) => x + ((s.staff[j] || {}).head || 0), 0);
    const pk = s.last && s.last.ancBy ? s.last.ancBy.pkg || 0 : 0;
    switch (k) {
      case 'airline': return all - ((s.staff.tech || {}).head || 0);
      case 'technik': return (s.staff.tech || {}).head || 0;
      case 'loyalty': return subActive(s, k) ? Math.round(25 + (s.ffp.members || 0) / 25000) : 0;
      case 'tour': return subActive(s, k) ? Math.round(18 + pk / 5000) : 0;
      case 'premium': return subActive(s, k) ? 60 * s.lux.projects.filter(p => p.phase === 'run' || p.phase === 'ramp').length : 0;
      case 'airports': return Object.keys(s.ownAirports || {}).filter(c => s.ownAirports[c].done).length * 650 + (s.apo ? Object.values(s.apo.list).filter(A => !A.own).reduce((x, A) => x + Math.round(400 * sizeOf(A.code) * A.pct), 0) : 0);
      case 'leasing': return subActive(s, k) ? 12 + s.lsg.fleet.length : 0;
      case 'ground': return subActive(s, k) ? Object.keys(s.gnd.bases).length * 90 + Math.round(((s.gnd.last && s.gnd.last.turns) || 0) / 6) : 0;
      case 'cargo': return subActive(s, k) ? Math.round(15 + ((s.cargo.last && s.cargo.last.t) || 0) / 20 + termLvl(s) * 120) : 0;
      case 'hotels': return Object.keys(s.hubx || {}).reduce((x, b) => x + (s.hubx[b].lvl || 0) * 35, 0) + htStaff(s);
    }
    return 0;
  };
  function subValue(s, k) {
    const t = s.konzern.subs[k], h = t.hist.slice(-13);
    const avg = h.length ? h.reduce((x, y) => x + y.profit, 0) / h.length : 0;
    const bal = subBalance(s, k);
    const st = t.chef ? (STRAT[t.strat] || STRAT.halten).val : 1;
    const earn = avg > 0 ? avg * 52 * SUBS[k].mult * clamp(t.q, 0.6, 1.2) * st : 0;
    return Math.max(0, bal.assets * 0.7 + earn - bal.debts);
  }
  function konzernView(s) {
    const K = konzInit(s);
    const subs = SUB_KEYS.map(k => {
      const t = K.subs[k], h = t.hist.slice(-13);
      return { k, def: SUBS[k], t, active: subActive(s, k), owned: !t.sold, value: t.sold || !subActive(s, k) ? 0 : subValue(s, k) * (1 - (t.minor ? t.minor.pct : 0)), bal: subBalance(s, k), staff: t.sold ? 0 : staffOf(s, k),
        p13: h.reduce((x, y) => x + y.profit, 0), r13: h.reduce((x, y) => x + y.rev, 0), last: t.last || null };
    });
    const sumVal = subs.reduce((x, y) => x + y.value, 0);
    const stakeVal = Object.values(s.stakes || {}).reduce((x, st) => x + (st.bust ? 0 : st.pct * st.val), 0);
    const total = sumVal + s.cash + portfolioValue(s) + stakeVal - (s.debt || 0);
    return { K, subs, sumVal, stakeVal, total, syn: synergies(s), ic: icRows(s) };
  }
  // Synergien als lesbare Zeilen (nur was es im Spielstand wirklich gibt)
  function synergies(s) {
    const K = konzInit(s), fx = konzFx(s), rows = [];
    const T = K.subs.technik, L = K.subs.loyalty, H = K.subs.hotels;
    if (subActive(s, 'technik')) {
      if (T.sold) rows.push({ k: 'technik', bad: true, m: `Werft gehört ${T.sold.to}: Wartung zum Marktpreis (+12 %), technische Ausfälle +15 %.` });
      else rows.push({ k: 'technik', good: fx.fail < 1, m: `Eigene Technik: Die Werft-Marge bleibt im Konzern, keine fremde Werft nötig. Ausfall-Risiko ${fx.fail === 1 ? 'normal' : (fx.fail < 1 ? '−' : '+') + Math.round(Math.abs(1 - fx.fail) * 100) + ' %'}${T.price === 'vorzug' ? ' (Vorzugspreis: deine Flugzeuge haben Vorrang in der Werft)' : ''}.` });
    }
    if (subActive(s, 'loyalty')) {
      if (L.sold) rows.push({ k: 'loyalty', bad: true, m: `Vielfliegerprogramm gehört ${L.sold.to}: Meilen zum Marktpreis (+25 %), Programm 10 % weniger attraktiv.` });
      else rows.push({ k: 'loyalty', good: fx.ffp > 1, m: `Eigenes Vielfliegerprogramm: ${Math.round(ffpU(s, 'J') * 1000) / 10} Nutzenpunkte für Business-Gäste${fx.ffp !== 1 ? ` (${fx.ffp > 1 ? '+' : '−'}${Math.round(Math.abs(fx.ffp - 1) * 100)} % durch ${L.price === 'vorzug' ? 'Vorzugspreis: grosszügigere Prämien' : 'Qualität'})` : ''}.` });
    }
    if (subActive(s, 'tour')) {
      const n = s.last && s.last.ancN ? s.last.ancN.pkg || 0 : 0;
      rows.push({ k: 'tour', good: true, m: `Reiseveranstalter füllt Ferienstrecken: ${fmt(n)} Pauschalreise-Gäste letzte Woche, Nachfrage auf Ferienstrecken höher.` });
    }
    if (subActive(s, 'hotels')) {
      if (H.sold) rows.push({ k: 'hotels', bad: true, m: `Hotels gehören ${H.sold.to}: Pauschalreisen zahlen Marktpreis für Zimmer.` });
      else rows.push({ k: 'hotels', good: fx.pkg > 1, m: `Eigene Hotels: Stopover-Programm möglich${subActive(s, 'tour') ? `, Zimmer für Pauschalreisen ${H.price === 'vorzug' ? 'zum Vorzugspreis: +15 % Pauschalreise-Gäste' : 'zum Marktpreis'}` : ''}.` });
    }
    if (subActive(s, 'portal')) { const L = s.portal.last, v = vtShares(s); rows.push({ k: 'portal', good: true, m: `Eigenes Reiseportal: ${fmt(L ? L.bOwn : 0)} Buchungen deiner Airline pro Woche, ${Math.round(v.portal * 100)} % deines Umsatzes kosten nur 1,5 % Vertrieb statt 6 % bei fremden Portalen${s.portal.bias !== 'neutral' ? '; bevorzugte Anzeige bringt zusätzliche Gäste' : ''}.` }); }
    if (subActive(s, 'cargo')) { const C = s.cargo, t = K.subs.cargo, L = C.last || {}, lv = termLvl(s); rows.push(t.sold ? { k: 'cargo', bad: true, m: `Cargo gehört ${t.sold.to}: Die Airline erhält nur noch die Miete für den Frachtraum (${Math.round(CG.rent * 100)} % des Frachtumsatzes).` } : { k: 'cargo', good: true, m: `Eigene Cargo: ${fmt(L.t || 0)} t letzte Woche${lv ? `, ${CG.term[lv].name} in ${AP[s.hub].city} (Abfertigung $${CG.term[lv].h}/t statt $90)` : ''}${lv >= 2 ? `, Umsteigefracht +${Math.round(CG.term[lv].hub * 100)} %` : ''}.` }); }
    if (subActive(s, 'premium')) rows.push({ k: 'premium', good: true, m: `Premium-Projekte: Prestige ${Math.round(s.lux.prestige || 0)}, Business-Gäste wählen dich lieber.` });
    if (subActive(s, 'airports')) { const n = Object.keys(s.ownAirports).filter(c => s.ownAirports[c].done).length; rows.push({ k: 'airports', good: true, m: `${n} eigene${n > 1 ? '' : 'r'} Flughafen: Gebühren deiner Flüge bleiben im Konzern, fremde Airlines zahlen dir.` }); }
    synergies2(s, K, rows);
    for (const k of SUB_KEYS) { const t = K.subs[k]; if (!t.sold && t.q < 0.97) rows.push({ k, bad: true, m: `${t.name}: Qualität ${Math.round(t.q * 100)} % – Kosten +${Math.round((1 - t.q) * 50)} %${k === 'technik' ? ', mehr Ausfälle' : ''}.` }); }
    return rows;
  }
  function synergies2(s, K, rows) {
    if (s.apo) for (const A of Object.values(s.apo.list)) if (!A.own && A.last && A.last.ownFees > 0) rows.push({ k: 'airports', good: true, m: `${Math.round(A.pct * 100)} % am Flughafen ${AP[A.code].city}: ${money(A.last.ownFees * A.pct)} deiner eigenen Gebühren pro Woche fliessen zurück in den Konzern.` });
    if (s.htl) { const hub = s.htl.props.filter(p => HT.seg[p.seg].airport && p.last && p.last.syn && p.last.syn.hub); if (hub.length) rows.push({ k: 'hotels', good: true, m: `Flughafen-Hotel am eigenen Drehkreuz: +${Math.round(hub[0].last.syn.hub * 100)} Punkte Auslastung durch Umsteiger und Crews.` });
      if (s.htl.props.length && s.portal && s.portal.on) rows.push({ k: 'hotels', good: true, m: 'Eigene Hotels im eigenen Reiseportal: Portal-Provision 6 % statt 15 %, +4 Punkte Auslastung.' }); }
    if (s.gnd && !K.subs.ground.sold) for (const c in s.gnd.bases) rows.push({ k: 'ground', good: true, m: `Eigene Bodenabfertigung in ${AP[c].city}: Umsteigezeit −5 Min., ${money((s.gnd.last && s.gnd.last.save) || 0)} Fremdgebühren gespart (alle Basen).` });
    if (s.mro && s.mro.last && s.mro.last.load > 1) rows.push({ k: 'technik', bad: true, m: `Werft überlastet (${Math.round(s.mro.last.load * 100)} %): eigene Checks warten, technische Ausfälle +${Math.round((mroFail(s) - 1) * 100)} %.` });
    if (s.loyx && loyDeval(s)) rows.push({ k: 'loyalty', bad: true, m: 'Prämien abgewertet: Vielfliegerprogramm 10 % weniger attraktiv.' });
    if (s.lsg && s.lsg.fleet.some(a => !a.lessee)) rows.push({ k: 'leasing', good: true, m: `${s.lsg.fleet.filter(a => !a.lessee).length} freie Leasing-Flugzeuge kannst du an deine eigene Airline übergeben (nur die offenen Raten zahlen).` });
  }
  function icRows(s) {
    const K = konzInit(s), rows = [];
    for (const k of SUB_KEYS) {
      const d = SUBS[k].ic; if (!d || !subActive(s, k)) continue;
      const t = K.subs[k], to = d.base === 'pkg' ? 'tour' : 'airline';
      if (to === 'tour' && !subActive(s, 'tour')) continue;
      rows.push({ k, from: t.name, to: K.subs[to].name, what: d.what, price: t.sold ? 'extern' : t.price, mk: d.mk, vz: d.vz, amount: t.last ? t.last.icIn : 0, sold: !!t.sold });
    }
    if (subActive(s, 'cargo')) { const t = K.subs.cargo; rows.push({ k: 'cargo', from: K.subs.airline.name, to: t.name, what: 'Frachtraum im Bauch der Flüge (fester Anteil)', price: t.sold ? 'extern' : 'markt', mk: CG.rent, vz: CG.rent, amount: t.last ? t.last.icOut : 0, sold: !!t.sold, fixed: true }); }
    return rows;
  }

  // ---------- Aktionen ----------
  const KZ = {
    rename(s, k, name) {
      const K = konzInit(s); name = String(name || '').trim().slice(0, 40);
      if (name.length < 2) return err('Der Name braucht mindestens 2 Zeichen.');
      if (k === 'holding') { K.name = name; return ok(`Holding heisst jetzt ${name}.`); }
      if (!K.subs[k]) return err('Unbekannte Tochter');
      K.subs[k].name = name; if (k === 'airline') s.name = name;
      return ok(`Neuer Name: ${name}.`);
    },
    candidates(s, k) {
      const K = konzInit(s), t = K.subs[k]; if (!t || t.sold) return err('Tochter nicht verfügbar');
      if (k === 'airline') return err('Die Airline führst du selbst.');
      const r = rngFrom(s.week * 7 + SUB_KEYS.indexOf(k) * 131 + 5);
      const c = [];
      for (let i = 0; i < 3; i++) {
        const stars = [1 + Math.floor(r() * 2), 3, 4 + Math.floor(r() * 2)][i];
        c.push({ name: CHEF_FIRST[Math.floor(r() * CHEF_FIRST.length)] + ' ' + CHEF_LAST[Math.floor(r() * CHEF_LAST.length)], stars, pay: CHEF_PAY(stars) });
      }
      K.cands = { k, w: s.week, list: c };
      return ok('Drei Kandidaten haben sich gemeldet.');
    },
    hire(s, k, i) {
      const K = konzInit(s), t = K.subs[k], c = K.cands && K.cands.k === k ? K.cands.list[i] : null;
      if (!t || !c) return err('Kandidat nicht mehr verfügbar.');
      const fee = c.pay * 4; s.cash -= fee;
      t.chef = { name: c.name, stars: c.stars, since: s.week }; K.cands = null;
      K.log.unshift({ w: s.week, t: 'info', m: `${c.name} (${'★'.repeat(c.stars)}) führt jetzt ${t.name}.` });
      return ok(`${c.name} führt jetzt ${t.name}. Antrittsprämie ${money(fee)}.`);
    },
    fire(s, k) {
      const K = konzInit(s), t = K.subs[k]; if (!t || !t.chef) return err('Kein Chef');
      const fee = CHEF_PAY(t.chef.stars) * 12; s.cash -= fee;
      const n = t.chef.name; t.chef = null;
      K.log.unshift({ w: s.week, t: 'info', m: `${n} verlässt ${t.name}. Die Holding führt wieder direkt.` });
      return ok(`${n} entlassen (Abfindung ${money(fee)}). Volumen und Effizienz kehren langsam zum Normalbetrieb zurück.`);
    },
    strategy(s, k, st) {
      const t = konzInit(s).subs[k]; if (!t || !STRAT[st]) return err('Ungültige Strategie');
      if (!t.chef) return err('Eine Strategie braucht einen Chef. Ohne Chef führst du die Tochter direkt.');
      t.strat = st; return ok(`${t.name}: Strategie ${STRAT[st].name}.`);
    },
    price(s, k, p) {
      const t = konzInit(s).subs[k]; if (!t || !SUBS[k].ic || !['markt', 'vorzug'].includes(p)) return err('Ungültig');
      if (t.sold) return err('Verkauft: Der Käufer verlangt den Marktpreis.');
      if (p === 'vorzug' && t.minor) return err(`${t.minor.to} hält ${Math.round(t.minor.pct * 100)} % und lässt keinen Vorzugspreis zu.`);
      t.price = p; delete s.ancSig;
      return ok(p === 'vorzug' ? `${t.name} liefert zum Vorzugspreis. Hilft der Abnehmerin, schwächt ${t.name} langsam.` : `${t.name} liefert zum Marktpreis.`);
    },
    offers(s, k) {
      const K = konzInit(s), t = K.subs[k];
      if (!t || !SUBS[k].sell || t.sold) return err('Diese Tochter kann nicht verkauft werden.');
      if (!subActive(s, k)) return err('Die Tochter hat noch kein Geschäft. Niemand bietet für eine leere Hülle.');
      if (t.hist.length < 8) return err('Käufer wollen mindestens 8 Wochen Zahlen sehen.');
      const v = subValue(s, k), r = rngFrom(s.week * 31 + SUB_KEYS.indexOf(k) * 977 + 3);
      if (v < 1e6) return err(`${t.name} ist kaum etwas wert (${money(v)}). Erst Gewinn machen, dann verkaufen.`);
      const ids = SUB_BUYER[k] || [0, 1, 2];
      const bids = ids.slice(0, 3).map(i => ({ who: BUYERS[i], price: Math.round(v * (0.82 + r() * 0.3) / 1e5) * 1e5, patience: 1 + Math.floor(r() * 3) }));
      K.offers = { k, until: s.week + 4, bids, value: v };
      return ok(`${bids.length} Angebote für ${t.name}. Sie gelten 4 Wochen.`);
    },
    haggle(s, i) {
      const K = konzInit(s), O = K.offers; if (!O || !O.bids[i]) return err('Angebot nicht mehr da.');
      const b = O.bids[i], r = rngFrom(s.week * 53 + i * 17 + Math.round(b.price / 1e5));
      if (b.patience <= 0 || r() < 0.35 + 0.1 * (3 - b.patience)) { O.bids.splice(i, 1); return err(`${b.who} zieht das Angebot zurück.`); }
      const up = 0.03 + r() * 0.05; b.price = Math.round(b.price * (1 + up) / 1e5) * 1e5; b.patience--;
      return ok(`${b.who} erhöht auf ${money(b.price)} (+${Math.round(up * 100)} %).`);
    },
    sell(s, i) {
      const K = konzInit(s), O = K.offers; if (!O || !O.bids[i]) return err('Angebot nicht mehr da.');
      const b = O.bids[i], t = K.subs[O.k];
      const mp = t.minor ? t.minor.pct : 0; t.minor = null;
      s.cash += b.price * (1 - mp); t.sold = { w: s.week, price: b.price, to: b.who }; t.chef = null; t.price = 'markt'; t.q = 1; t.vol = 1; t.eff = 1;
      K.offers = null; delete s.ancSig;
      K.log.unshift({ w: s.week, t: 'good', m: `${t.name} an ${b.who} verkauft für ${money(b.price)}.` });
      return ok(`${t.name} verkauft für ${money(b.price)}. Ihr Gewinn gehört jetzt dem Käufer.`);
    },
    rebuy(s, k) {
      const K = konzInit(s), t = K.subs[k]; if (!t || !t.sold) return err('Nicht verkauft');
      if (s.week - t.sold.w < 13) return err(`${t.sold.to} verkauft frühestens 13 Wochen nach dem Kauf.`);
      const was = t.sold; t.sold = null; const v = subValue(s, k); t.sold = was;
      const price = Math.max(was.price * 1.1, v * 1.25);
      s.cash -= price; t.sold = null; delete s.ancSig;
      K.log.unshift({ w: s.week, t: 'info', m: `${t.name} von ${was.to} zurückgekauft für ${money(price)}.` });
      return ok(`${t.name} zurückgekauft für ${money(price)}.`);
    },
  };
  const rebuyPrice = (s, k) => { const t = s.konzern.subs[k]; if (!t.sold) return 0; const was = t.sold; t.sold = null; const v = subValue(s, k); t.sold = was; return Math.max(was.price * 1.1, v * 1.25); };
