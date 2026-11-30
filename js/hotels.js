// Airlinespieli – Phase 5b: Hotelkette in die Tiefe
// Segmente (Luxus, Business, Mittelklasse, Budget, Pilger in Mekka/Medina, Flughafen-Hotel, Ferienresort),
// Kennzahlen Auslastung, ADR, RevPAR, Restaurant/Bankett. Bauen, kaufen, pachten, Management-Vertrag, Franchise.
// Renovieren, Bewertung, Personalqualität, Saison- und Eventpreise. Synergien: eigener Hub, eigenes Portal, Meilen.
// Zustand: s.htl = { props: [], n, cands, candW, log, last, hist, ev }. Tochter «hotels» in konzern.js.
// Grundsatz: ohne eigenes Hotel ändert sich keine Zahl.
'use strict';

  const HT = {
    seg: {
      lux: { name: 'Luxus', adr: 420, fb: 0.45, staff: 1.1, cpor: 55, capex: 650000, stars: 5, like: A => 0.6 * A.w + 0.4 * A.t, info: 'Wenige, sehr zahlungskräftige Gäste. Hohe Kosten, viel Restaurant und Bankett.' },
      biz: { name: 'Business', adr: 210, fb: 0.32, staff: 0.6, cpor: 32, capex: 320000, stars: 4, like: A => 0.5 * A.w + 0.5 * Math.min(2, A.pop / 3), week: true, info: 'Geschäftsreisende unter der Woche, Messen und Kongresse. Wochenenden schwach.' },
      mid: { name: 'Mittelklasse', adr: 130, fb: 0.18, staff: 0.35, cpor: 22, capex: 190000, stars: 3, like: A => 0.5 + 0.25 * A.t + 0.25 * A.w, info: 'Breites Publikum, stabil.' },
      bud: { name: 'Budget', adr: 75, fb: 0.04, staff: 0.18, cpor: 14, capex: 95000, stars: 2, like: A => 0.7 + 0.3 * A.t, info: 'Günstig und schlank. Kaum Restaurant, reagiert stark auf den Preis.' },
      pilger: { name: 'Pilger-Hotel', adr: 190, fb: 0.15, staff: 0.3, cpor: 20, capex: 260000, stars: 3, holy: true, like: () => 1, info: 'Nur in Mekka (über Jeddah) und Medina. Voll im Ramadan und zur Hajj, sonst ruhig.' },
      apt: { name: 'Flughafen-Hotel', adr: 150, fb: 0.25, staff: 0.4, cpor: 24, capex: 230000, stars: 4, airport: true, like: A => 0.6 + 0.2 * A.w + 0.1 * (A.slot || 0), info: 'Umsteiger, Crews, verspätete Gäste. Lebt vom Verkehr am Flughafen, besonders an deinem Drehkreuz.' },
      resort: { name: 'Ferienresort', adr: 260, fb: 0.5, staff: 0.8, cpor: 40, capex: 420000, stars: 4, like: A => 0.3 + 0.7 * A.t, season: true, info: 'Ferienziele am Meer oder in den Bergen. Starke Saison, viel Essen und Trinken.' },
    },
    mode: {
      own: { name: 'Eigentum', info: 'Du baust oder kaufst. Ganzer Gewinn und Verlust, Kapital gebunden.' },
      lease: { name: 'Pacht', info: 'Du betreibst, der Eigentümer bekommt eine feste Pacht. Kein Kaufpreis, aber Pacht auch in leeren Wochen.' },
      mgmt: { name: 'Management-Vertrag', info: 'Du führst das Hotel für den Eigentümer: 3 % vom Umsatz plus 8 % vom Betriebsgewinn. Kaum Risiko, kleiner Ertrag.' },
      fran: { name: 'Franchise', info: 'Ein Eigentümer nutzt deine Marke: 5 % vom Zimmerumsatz. Kein Risiko, kaum Einfluss auf die Qualität.' },
    },
    sizes: [80, 150, 250, 400, 700],
    staffQ: [{ name: 'knapp', f: 0.85, q: -0.35 }, { name: 'normal', f: 1, q: 0 }, { name: 'grosszügig', f: 1.2, q: 0.35 }],
    ota: 0.15,          // Provision fremder Portale auf ihren Anteil
    otaShare: 0.4,      // Anteil der Zimmer über Portale
    decay: 0.18,        // Zustand verliert pro Woche
    renoWeeks: 10,
    leaseR: 0.0018,     // Pacht pro Woche in Teilen des Bauwerts
  };
  const HT_SEG = Object.keys(HT.seg);
  const htRng = s => rngFrom(s.week * 6007 + 97);
  function htInit(s) {
    const H = s.htl = s.htl || {};
    if (!H.props) H.props = [];
    if (H.n == null) H.n = 1;
    if (!H.log) H.log = [];
    if (!H.hist) H.hist = [];
    if (H.last === undefined) H.last = null;
    if (!H.ev) H.ev = {};
    if (!H.brand) H.brand = {};
    return H;
  }
  const htCity = c => c === 'JED' ? 'Mekka' : AP[c] ? AP[c].city : c;
  const htWage = c => 240 + 330 * AP[c].w;         // pro Zimmer und Woche bei «normal», je nach Land
  function htSegOk(seg, c) {
    const D = HT.seg[seg]; if (!D || !AP[c]) return false;
    if (D.holy) return c === 'JED' || c === 'MED';
    if (seg === 'resort') return AP[c].t >= 1.1;
    return true;
  }
  // Saison eines Segments in einer Stadt
  function htSeason(s, seg, c, w) {
    const D = HT.seg[seg], wy = ((w - 1) % 52) + 1;
    if (D.holy) { const p = islamPhase(w); return p < 29.5 ? (p > 19 ? 1.55 : 1.3) : p >= 80 && p < 113 ? 1.7 : 0.62; }
    const lat = AP[c].lat || 45, south = lat < 0 ? 26 : 0;
    if (D.season) return 1 + 0.45 * Math.cos(2 * Math.PI * (wy - 29 - south) / 52) + (AP[c].t > 1.3 && (wy >= 51 || wy <= 2) ? 0.15 : 0);
    if (D.week) return 1 - 0.12 * Math.max(0, Math.cos(2 * Math.PI * (wy - 31) / 52)) - (wy >= 51 || wy <= 1 ? 0.3 : 0);
    return 1 + 0.15 * Math.cos(2 * Math.PI * (wy - 29 - south) / 52);
  }
  // Event (Messe, Kongress, Konzert) in einer Stadt: höhere Nachfrage, Eventpreise möglich
  function htEvent(s, c) { const e = s.htl && s.htl.ev[c]; return e && e.until >= s.week ? e : null; }
  // Gäste der eigenen Airline in die Stadt (Ankünfte pro Woche)
  function htArrivals(s, c) {
    let n = 0;
    for (const rt of s.routes) if ((rt.a === c || rt.b === c) && rt.last) n += ((rt.last.paxY || 0) + (rt.last.paxJ || 0)) / 2;
    return n;
  }
  // Qualität 0–1 aus Zustand, Personal, Sterne
  const htQual = p => clamp(0.35 + 0.45 * p.cond / 100 + HT.staffQ[p.staff].q * 0.3 + (p.mode === 'fran' ? -0.05 : 0), 0.1, 1.15);
  // Gästebewertung 1–10
  const htScore = p => Math.round(clamp(4 + 5.5 * htQual(p) - Math.max(0, p.price - 1) * 3, 1, 10) * 10) / 10;
  // Wochenrechnung eines Hotels (dry = ohne Zufall/Zustand)
  function htCalc(s, p, dry) {
    const D = HT.seg[p.seg], A = AP[p.city], w = s.week;
    const open = p.ready <= w ? 1 : 0;
    const renoF = p.reno && p.reno.until >= w ? 0.6 : 1;
    const rooms = p.rooms * open * renoF;
    const ev = htEvent(s, p.city);
    let base = 0.48 + 0.16 * clamp(D.like(A), 0.3, 2);
    base *= htSeason(s, p.seg, p.city, w);
    if (ev) base *= 1 + ev.up;
    // Synergien: eigene Airline, eigener Hub, eigenes Portal, Meilen
    const arr = htArrivals(s, p.city), syn = { air: 0, hub: 0, portal: 0, miles: 0 };
    if (arr > 0) syn.air = Math.min(0.12, arr * 0.012 * (D.airport ? 1.5 : 1) / Math.max(1, p.rooms));
    if (D.airport && (s.bases[p.city] || (s.apo && s.apo.list[p.city]))) syn.hub = s.hub === p.city ? 0.12 : 0.06;
    const portalOn = !!(s.portal && s.portal.on && w >= s.portal.ready && !(s.konzern && s.konzern.subs.portal && s.konzern.subs.portal.sold));
    if (portalOn) syn.portal = 0.04;
    if (p.miles && s.ffp && s.ffp.on) syn.miles = 0.035;
    base += syn.air + syn.hub + syn.portal + syn.miles;
    // Preis: Grundpreis × Wohlstand × gewählter Faktor (Saisonpreise: in der Hochsaison teurer)
    const seasF = htSeason(s, p.seg, p.city, w);
    let priceF = p.price * (p.dyn ? clamp(1 + (seasF - 1) * 0.5, 0.85, 1.3) : 1) * (ev && p.evPrice ? 1.25 : 1);
    const adr = D.adr * (0.55 + 0.45 * A.w) * priceF;
    const el = p.seg === 'bud' ? 1.9 : D.holy ? 0.9 : 1.35;
    let occ = base * Math.pow(priceF, -el) * (0.7 + 0.35 * htQual(p));
    if (p.dyn) occ *= 1 + (1 - seasF) * 0.25;   // Saisonpreise füllen die Nebensaison
    occ = clamp(occ, 0.05, 0.97);
    const rn = rooms * 7 * occ;
    const roomRev = rn * adr, fbRev = roomRev * D.fb * (0.8 + 0.4 * htQual(p));
    const rev = roomRev + fbRev;
    const sq = HT.staffQ[p.staff];
    const staff = p.rooms * open * D.staff * htWage(p.city) * sq.f;
    const varC = rn * D.cpor * (0.6 + 0.4 * A.w) + fbRev * 0.62;
    const dist = roomRev * HT.otaShare * (portalOn ? HT.ota * 0.4 : HT.ota) + (p.miles ? roomRev * 0.02 : 0) + (p.dyn ? 3000 : 0);
    const upkeep = open * p.rooms * D.capex * (0.6 + 0.4 * A.w) * 0.0006;
    const gop = rev - staff - varC - dist - upkeep;
    const lease = p.mode === 'lease' ? p.rent : 0;
    let my, myCost, myRev;
    if (p.mode === 'mgmt') { myRev = open ? rev * 0.03 + Math.max(0, gop) * 0.08 : 0; myCost = open ? 4000 + p.rooms * 15 : 0; }
    else if (p.mode === 'fran') { myRev = open ? roomRev * 0.05 : 0; myCost = open ? 2500 : 0; }
    else { myRev = rev; myCost = staff + varC + dist + upkeep + lease; }
    my = myRev - myCost;
    return { occ, adr, revpar: adr * occ, rn, roomRev, fbRev, rev, staff, varC, dist, upkeep, lease, gop, myRev, myCost, profit: my, syn, ev: !!ev };
  }
  function htValue(s, p) {
    if (p.mode !== 'own') { const h = (p.hist || []).slice(-13), a = h.length ? h.reduce((x, y) => x + y, 0) / h.length : 0; return Math.max(0, a * 52 * 6); }
    const D = HT.seg[p.seg];
    return p.rooms * D.capex * (0.6 + 0.4 * AP[p.city].w) * (0.5 + 0.5 * p.cond / 100);
  }

  // ---------- Woche ----------
  function hotelsWeek(s, news) {
    const out = { rev: 0, cost: 0 };
    if (!s.htl) return out;
    const H = htInit(s), w = s.week, r = htRng(s);
    const chef = autoChefOf(s, 'hotels'), K = s.konzern && s.konzern.subs.hotels;
    const evK = CRISIS_P[(s.settings || {}).crises || 'rare'] || 0;
    // Events in Städten mit eigenen Hotels
    for (const c of [...new Set(H.props.map(p => p.city))]) {
      if (!htEvent(s, c) && r() < 0.04) {
        const kind = ['Messe', 'Kongress', 'Konzert-Wochenende', 'Sportanlass', 'Uhrenmesse'][Math.floor(r() * 5)];
        H.ev[c] = { kind, from: w + 2, until: w + 3, up: 0.15 + r() * 0.2 };
        H.log.unshift({ w, t: 'info', m: `${kind} in ${htCity(c)} in 2 Wochen: mehr Nachfrage. Eventpreise lohnen sich.` });
      }
      const e = H.ev[c]; if (e && e.until < w) delete H.ev[c];
    }
    let tot = { rev: 0, cost: 0, rn: 0, rooms: 0, roomRev: 0 };
    for (const p of H.props) {
      if (p.ready === w) { const m = `${p.name} in ${htCity(p.city)} ist eröffnet.`; news.push({ t: 'good', m }); H.log.unshift({ w, t: 'good', m }); }
      if (p.reno && p.reno.until === w) { p.cond = 100; p.stars = Math.min(5, Math.max(p.stars, HT.seg[p.seg].stars)); const m = `Renovation ${p.name} abgeschlossen.`; news.push({ t: 'good', m }); H.log.unshift({ w, t: 'good', m }); }
      if (p.reno && p.reno.until < w) p.reno = null;
      if (chef && p.mode !== 'fran' && p.mode !== 'mgmt') htChef(s, p, chef, K.strat);
      const C = htCalc(s, p);
      // Zustand sinkt, schneller bei knappem Personal
      if (p.ready <= w && p.mode !== 'fran' && p.mode !== 'mgmt') p.cond = Math.max(10, p.cond - HT.decay * (p.staff === 0 ? 1.5 : 1));
      if (p.mode === 'fran' || p.mode === 'mgmt') p.cond = Math.max(30, p.cond - HT.decay * 0.5);
      // Zwischenfälle (folgen der Einstellung)
      let ev = 0;
      if (p.ready <= w && p.mode !== 'fran' && r() < 0.006 * evK * diffK(s) * (p.cond < 50 ? 2 : 1)) {
        ev = Math.round(p.rooms * (300 + r() * 900) / 1000) * 1000;
        const m = `${p.name}: ${['Wasserrohrbruch', 'Küche geschlossen nach Hygienekontrolle', 'Personal kündigt in der Hochsaison', 'Lift ausgefallen'][Math.floor(r() * 4)]}. Kosten ${money(ev)}.`;
        news.push({ t: 'bad', m }); H.log.unshift({ w, t: 'bad', m });
        if (p.mode === 'mgmt') ev *= 0.1;
      }
      // Management-Vertrag: Eigentümer kündigt bei schlechter Leistung
      if (p.mode === 'mgmt' && p.ready <= w && C.gop < 0 && r() < 0.03) { p.end = w; const m = `Eigentümer kündigt den Management-Vertrag für ${p.name} (Verlust).`; news.push({ t: 'warn', m }); H.log.unshift({ w, t: 'warn', m }); }
      if (p.mode === 'fran' && htQual(p) < 0.55 && r() < 0.03) { p.cond = Math.min(100, p.cond + 20); const m = `${p.name} (Franchise) schadet deiner Marke: Gästebewertung tief. Der Eigentümer renoviert nach Mahnung.`; H.log.unshift({ w, t: 'warn', m }); }
      out.rev += C.myRev; out.cost += C.myCost + ev;
      p.last = { w, occ: Math.round(C.occ * 1000) / 1000, adr: Math.round(C.adr), revpar: Math.round(C.revpar), rev: Math.round(C.rev), myRev: Math.round(C.myRev), profit: Math.round(C.profit - ev), gop: Math.round(C.gop), score: htScore(p), ev: C.ev, syn: C.syn };
      p.hist = p.hist || []; p.hist.push(Math.round(C.profit - ev)); if (p.hist.length > 26) p.hist.shift();
      if (p.ready <= w) { tot.rn += C.rn; tot.rooms += p.rooms; tot.roomRev += C.roomRev; }
    }
    H.props = H.props.filter(p => !(p.end && p.end <= w));
    // Kauf-, Pacht- und Vertragsangebote alle 8 Wochen
    if (!H.cands || w >= (H.candW || 0) + 8) { H.cands = htMakeCands(s, r); H.candW = w; }
    if (chef && K.strat === 'wachstum' && H.cands.length && r() < 0.15) { const c = H.cands.find(c => c.mode === 'mgmt' || c.mode === 'fran'); if (c) htTake(s, c.id); }
    H.last = { w, rev: Math.round(out.rev), cost: Math.round(out.cost), occ: tot.rooms ? Math.round(tot.rn / (tot.rooms * 7) * 1000) / 1000 : 0, adr: tot.rn ? Math.round(tot.roomRev / tot.rn) : 0, revpar: tot.rooms ? Math.round(tot.roomRev / (tot.rooms * 7)) : 0, rooms: tot.rooms };
    H.hist.push({ w, rev: H.last.rev, profit: Math.round(out.rev - out.cost), occ: H.last.occ });
    if (H.hist.length > 52) H.hist.shift();
    if (H.log.length > 30) H.log.length = 30;
    return out;
  }
  function htChef(s, p, chef, strat) {
    const tgt = { wachstum: 0.95, gewinn: 1.08, halten: 1, sanieren: 1.03 }[strat] || 1;
    if (Math.abs(p.price - tgt) > 0.02) p.price = Math.round((p.price + (tgt > p.price ? 0.02 : -0.02)) * 100) / 100;
    p.staff = strat === 'sanieren' ? 0 : strat === 'wachstum' && chef.stars >= 4 ? 2 : 1;
    p.dyn = chef.stars >= 3; p.evPrice = true;
    if (p.mode === 'own' || p.mode === 'lease') if (p.cond < 45 && !p.reno && strat !== 'sanieren') htReno(s, p.id);
  }

  // ---------- Angebote ----------
  const HT_OWNERS = ['Familie Brunner', 'Immobilienfonds Helvetia', 'Pensionskasse', 'Investor aus Katar', 'Hotelgruppe in Not', 'Erbengemeinschaft', 'Staatsfonds', 'Bauunternehmer'];
  function htMakeCands(s, r) {
    const cities = [...new Set([s.hub, ...Object.keys(s.bases), ...s.routes.flatMap(rt => [rt.a, rt.b]), 'JED', 'MED', 'PMI', 'DXB', 'MLE', 'HER'])].filter(c => AP[c]);
    const out = [];
    for (let i = 0; i < 6; i++) {
      const c = cities[Math.floor(r() * cities.length)];
      const segs = HT_SEG.filter(k => htSegOk(k, c)); const seg = segs[Math.floor(r() * segs.length)];
      const mode = ['own', 'own', 'lease', 'mgmt', 'fran'][Math.floor(r() * 5)];
      const rooms = HT.sizes[Math.floor(r() * 4)];
      const cond = Math.round(45 + r() * 50);
      const D = HT.seg[seg], bau = rooms * D.capex * (0.6 + 0.4 * AP[c].w);
      const price = mode === 'own' ? Math.round(bau * (0.55 + 0.4 * cond / 100) * (0.85 + r() * 0.3) / 1e5) * 1e5 : 0;
      const rent = mode === 'lease' ? Math.round(bau * HT.leaseR * (0.85 + r() * 0.3) / 1000) * 1000 : 0;
      out.push({ id: i + 1 + s.week * 10, city: c, seg, mode, rooms, cond, price, rent, who: HT_OWNERS[Math.floor(r() * HT_OWNERS.length)], until: s.week + 8 });
    }
    return out;
  }
  function htName(s, seg, city) {
    const H = htInit(s), b = H.brand[seg] || ((s.name || 'Airlinespieli').split(' ')[0] + ' ' + { lux: 'Palace', biz: 'Business', mid: 'Inn', bud: 'Easy', pilger: 'Haram View', apt: 'Airport Hotel', resort: 'Resort' }[seg]);
    return `${b} ${htCity(city)}`;
  }
  function htAdd(s, o) {
    const H = htInit(s);
    const p = Object.assign({ id: H.n++, name: htName(s, o.seg, o.city), price: 1, staff: 1, dyn: false, evPrice: false, miles: false, stars: HT.seg[o.seg].stars, reno: null, hist: [], since: s.week }, o);
    H.props.push(p); return p;
  }
  function htTake(s, id) {
    const H = htInit(s), c = (H.cands || []).find(x => x.id === id); if (!c) return err('Angebot nicht mehr da.');
    if (subSold(s, 'hotels')) return err('Die Hotel-Tochter ist verkauft.');
    if (c.mode === 'own' && !payAuto(s, c.price)) return noMoney();
    const p = htAdd(s, { city: c.city, seg: c.seg, mode: c.mode, rooms: c.rooms, cond: c.cond, rent: c.rent, ready: s.week + 1, paid: c.price });
    H.cands = H.cands.filter(x => x !== c);
    const m = `${HT.mode[c.mode].name}: ${p.name} (${c.rooms} Zimmer)${c.price ? ' für ' + money(c.price) : c.rent ? ', Pacht ' + money(c.rent) + ' pro Woche' : ''}.`;
    H.log.unshift({ w: s.week, t: 'good', m }); return ok(m);
  }
  function htBuildCost(s, seg, city, rooms) {
    const R = RULES[regionOf(city)], D = HT.seg[seg];
    return { cost: Math.round(rooms * D.capex * (0.6 + 0.4 * AP[city].w) * R.cost * (1 - R.subsidy) / 1e5) * 1e5, weeks: Math.max(30, Math.round((40 + rooms / 10) * R.time)) };
  }
  function htBuild(s, seg, city, rooms) {
    rooms = +rooms;
    if (!AP[city]) return err('Stadt unbekannt');
    if (!htSegOk(seg, city)) return err(seg === 'pilger' ? 'Pilger-Hotels nur in Mekka (JED) und Medina (MED).' : seg === 'resort' ? 'Ferienresorts nur an Ferienzielen.' : 'Segment unbekannt');
    if (!HT.sizes.includes(rooms)) return err('Grösse wählen');
    if (subSold(s, 'hotels')) return err('Die Hotel-Tochter ist verkauft.');
    const B = htBuildCost(s, seg, city, rooms);
    if (!payAuto(s, B.cost)) return noMoney();
    const p = htAdd(s, { city, seg, mode: 'own', rooms, cond: 100, ready: s.week + B.weeks, paid: B.cost });
    return ok(`${p.name} im Bau: ${rooms} Zimmer, ${money(B.cost)}, Eröffnung in ${B.weeks} Wochen.`);
  }
  function htReno(s, id) {
    const p = htInit(s).props.find(x => x.id === id); if (!p) return err('Hotel nicht gefunden');
    if (p.mode === 'fran' || p.mode === 'mgmt') return err('Renovieren muss der Eigentümer.');
    if (p.reno) return err('Wird schon renoviert.');
    const cost = Math.round(p.rooms * HT.seg[p.seg].capex * (0.6 + 0.4 * AP[p.city].w) * 0.15 * (1 - p.cond / 140) / 1e4) * 1e4;
    if (!payAuto(s, cost)) return noMoney(); p.reno = { until: s.week + HT.renoWeeks, cost };
    return ok(`Renovation ${p.name}: ${money(cost)}, ${HT.renoWeeks} Wochen, 40 % der Zimmer geschlossen.`);
  }
  function htSet(s, id, k, v) {
    const p = htInit(s).props.find(x => x.id === id); if (!p) return err('Hotel nicht gefunden');
    if (p.mode === 'fran' && k !== 'miles') return err('Beim Franchise bestimmt der Eigentümer.');
    if (k === 'price') { p.price = Math.round(clamp(+v, 0.6, 1.6) * 100) / 100; return ok(`Preis ${Math.round(p.price * 100)} % des Marktpreises.`); }
    if (k === 'staff') { v = +v; if (!HT.staffQ[v]) return err('?'); p.staff = v; return ok(`Personal ${HT.staffQ[v].name}.`); }
    if (k === 'dyn' || k === 'evPrice' || k === 'miles') { p[k] = !!+v; return ok('Gespeichert.'); }
    if (k === 'name') { const n = String(v || '').trim().slice(0, 40); if (n.length < 2) return err('Name zu kurz'); p.name = n; return ok('Neuer Name: ' + n); }
    return err('?');
  }
  function htSell(s, id) {
    const H = htInit(s), p = H.props.find(x => x.id === id); if (!p) return err('Hotel nicht gefunden');
    const v = p.mode === 'own' ? Math.round(htValue(s, p) * 0.95 / 1e5) * 1e5 : 0;
    const pen = p.mode === 'lease' ? p.rent * 26 : 0;
    s.cash += v - pen; H.props = H.props.filter(x => x !== p);
    const m = p.mode === 'own' ? `${p.name} verkauft für ${money(v)}.` : p.mode === 'lease' ? `Pacht ${p.name} gekündigt, Abfindung ${money(pen)}.` : `Vertrag ${p.name} beendet.`;
    H.log.unshift({ w: s.week, t: 'info', m }); return ok(m);
  }
  function htBrand(s, seg, name) { const H = htInit(s); name = String(name || '').trim().slice(0, 30); if (name.length < 2) return err('Name zu kurz'); H.brand[seg] = name; return ok(`Marke für ${HT.seg[seg].name}: ${name}. Gilt für neue Hotels.`); }
  function htView(s) {
    const H = htInit(s);
    return { H, props: H.props, cands: H.cands || [], sold: subSold(s, 'hotels'), segs: HT_SEG.map(k => ({ k, d: HT.seg[k], n: H.props.filter(p => p.seg === k).length })) };
  }
  const htAssets = s => s.htl ? s.htl.props.reduce((x, p) => x + (p.mode === 'own' ? htValue(s, p) : 0), 0) : 0;
  const htStaff = s => s.htl ? s.htl.props.reduce((x, p) => x + (p.mode === 'fran' ? 0 : p.mode === 'mgmt' ? 3 : Math.round(p.rooms * HT.seg[p.seg].staff)), 0) : 0;

  Object.assign(root.Game, { HT, htInit, htView, htCalc, htValue, htCity, htSegOk, htBuildCost, htSeason,
    ht: { take: htTake, build: htBuild, reno: htReno, set: htSet, sell: htSell, brand: htBrand } });
