// Airlinespieli – Phase 5b: Reiseveranstalter in die Tiefe, Kundensegmente, Anfragen, Störungen
// Katalog pro Saison (Sommer KW 14–39, Winter KW 40–13), 13 Wochen vor Saisonstart gedruckt (Preise fix).
// Produkte: Flug (eigene Strecke oder Charterkette) + Hotel (festes Kontingent) + Transfer. Last-Minute,
// Pauschalreise-Absicherung. Anfragen (Gruppen, Firmenverträge) und Störungen als Karten mit Entscheidung.
// Zustand: s.tour.cat, s.tour.lm, s.tour.guard, s.tour.q, s.tour.habit, s.cards. Ohne Nutzung keine Wirkung.
'use strict';

  const TO = {
    publish: 13, maxProducts: 8, placesMax: 1500,
    margins: [0.1, 0.2, 0.3],
    cats: { 3: { name: '3★', f: 0.8 }, 4: { name: '4★', f: 1 }, 5: { name: '5★', f: 1.7 } },
    extras: 60, seatOwn: 0.45, seatCharter: 0.85, share: 0.05,
    lm: { disc: 0.3, sell: 0.55, habit: 0.015, habitMax: 0.25, decay: 0.01 },
    guard: { min: { name: 'Gesetzliches Minimum', rate: 0.005, cover: 0 }, voll: { name: 'Volle Versicherung', rate: 0.012, cover: 0.8 } },
    charter: ['PMI', 'HER', 'AYT', 'HRG', 'TFS', 'FAO', 'RHO', 'DJE', 'SSH', 'LPA', 'NBE', 'CFU', 'JED', 'MED', 'ZRH', 'GVA'],
    reqP: 0.14, reqWeeks: 2,
  };
  const ppTxt = x => '$' + fmt(Math.round(x)); // Preis pro Person genau
  const GULF = new Set(['AE', 'QA', 'SA', 'KW', 'BH', 'OM']);
  // ---------- Kundensegmente mit eigenen Saisons ----------
  const inW = (wy, a, b) => a <= b ? wy >= a && wy <= b : wy >= a || wy <= b;
  const SEG = {
    familie: { name: 'Familien', f: (w, wy) => inW(wy, 27, 33) ? 1.6 : inW(wy, 51, 1) ? 1.3 : inW(wy, 40, 42) || inW(wy, 15, 16) ? 1.2 : 0.8 },
    geschaeft: { name: 'Geschäftsreisende', f: (w, wy) => inW(wy, 29, 32) ? 0.6 : inW(wy, 51, 1) ? 0.4 : 1.05 },
    pilger: { name: 'Pilger', f: w => { const p = islamPhase(w); return p >= 80 && p < 113 ? 3 : p < 29.5 ? 2.2 : 0.7; } },
    luxus: { name: 'Luxus', f: (w, wy) => { const p = islamPhase(w); return (inW(wy, 26, 35) ? 1.5 : 0.9) * (p >= 29.5 && p < 37 ? 1.3 : 1); } },
    backpacker: { name: 'Backpacker', f: (w, wy) => inW(wy, 25, 36) ? 1.4 : 0.8 },
    golf: { name: 'Golf in der Schweiz', f: (w, wy) => inW(wy, 23, 37) ? 1.8 : 0.3 },
    ski: { name: 'Skifahrer', f: (w, wy) => inW(wy, 50, 12) ? 1.7 : 0.2 },
  };
  const segIdx = (k, w) => SEG[k].f(w, ((w - 1) % 52) + 1);
  // Welche Segmente kaufen ein Produkt o → d?
  function segMix(o, d) {
    const A = AP[o], B = AP[d], m = {};
    if (HOLY.has(d)) { m.pilger = MUSLIM.has(A.cc) ? 0.85 : 0.5; m.familie = 0.15; }
    else if (B.cc === 'CH' && GULF.has(A.cc)) { m.golf = 0.4; m.luxus = 0.4; m.familie = 0.2; }
    else if (SKI.has(d) && SKI_FROM.has(A.cc)) { m.ski = 0.5; m.familie = 0.3; m.backpacker = 0.2; }
    else if (GULF.has(A.cc)) { m.luxus = 0.5; m.familie = 0.5; }
    else if (B.t >= 1.3) { m.familie = 0.6; m.backpacker = 0.25; m.luxus = 0.15; }
    else { m.geschaeft = 0.4; m.familie = 0.3; m.backpacker = 0.3; }
    return m;
  }
  const segOf = (o, d, w) => { const m = segMix(o, d); let x = 0; for (const k in m) x += m[k] * segIdx(k, w); return x; };

  // ---------- Saisons und Katalog ----------
  const wyOf = w => ((w - 1) % 52) + 1, yOf = (s, w) => s.startYear + Math.floor((w - 1) / 52);
  function seasonAt(s, w) {
    const wy = wyOf(w), S = wy >= 14 && wy <= 39, base = w - wy; // base: Woche 0 dieses Jahres
    const start = S ? base + 14 : wy >= 40 ? base + 40 : base - 12, end = S ? base + 39 : start + 25;
    const code = S ? 'S' : 'W', y = yOf(s, start);
    return { code, y, key: code + y, name: (S ? 'Sommer ' : 'Winter ') + (S ? y : `${y}/${String(y + 1).slice(2)}`), start, end, publish: start - TO.publish };
  }
  const seasonNext = (s, w) => seasonAt(s, seasonAt(s, w).end + 1);
  function tourInit(s) {
    const T = s.tour || (s.tour = { on: false, margin: 0.15 });
    if (!T.cat) T.cat = {};
    if (T.lm == null) T.lm = false;
    if (!T.guard) T.guard = 'min';
    if (T.q == null) T.q = 3.8;
    if (T.habit == null) T.habit = 0;
    if (!s.cards) s.cards = [];
    if (s.cardN == null) s.cardN = 1;
    if (!s.corpDeals) s.corpDeals = [];
    return T;
  }
  // Darf dieser Katalog noch verändert werden?
  function catEditable(s, key) {
    const T = tourInit(s), cur = seasonAt(s, s.week), nx = seasonNext(s, s.week), C = T.cat[key];
    if (key === nx.key) return s.week < nx.publish ? '' : `Der ${nx.name}-Katalog ist gedruckt (seit ${weekLabel(s, nx.publish)}).`;
    if (key === cur.key) return !C || C.sonder ? '' : 'Der laufende Katalog ist gedruckt. Ändern geht erst wieder für die nächste Saison.';
    return 'Diese Saison ist vorbei.';
  }
  function nightsOf(o, d) { return dist(o, d) > 4000 ? 10 : 7; }
  const hasRoute = (s, o, d) => s.routes.some(r => (r.a === o && r.b === d) || (r.a === d && r.b === o));
  function costPP(s, o, d, via, cat) {
    const B = AP[d], seat = 2 * refFare(o, d, 'Y') * (via === 'eigen' ? TO.seatOwn : TO.seatCharter);
    const hotel = nightsOf(o, d) * (45 + 70 * B.w) * TO.cats[cat].f * hotelMult(B.cc);
    return { seat, hotel, extras: TO.extras, tot: seat + hotel + TO.extras };
  }
  const pricePP = (s, p) => { const c = costPP(s, p.o, p.d, p.via, p.cat); return c.tot * (1 + p.margin) * (1 + TO.guard[tourInit(s).guard].rate); };
  function prodAdd(s, key, o, d, via, places, margin, cat) {
    const T = tourInit(s);
    if (!T.on) return err('Schalte zuerst den Reiseveranstalter ein (Marketing → Werbung & Service → Pauschalreisen).');
    if (konzInit(s).subs.tour.sold) return err('Der Reiseveranstalter gehört nicht mehr dir.');
    const why = catEditable(s, key); if (why) return err(why);
    if (!AP[o] || !AP[d] || o === d) return err('Ungültige Strecke');
    if (!s.bases[o] && !hasRoute(s, o, d)) return err('Abflug ab einer deiner Basen oder auf einer eigenen Strecke.');
    if (via === 'eigen' && !hasRoute(s, o, d)) return err('Für «eigene Flüge» brauchst du eine Route dorthin. Sonst Charterkette wählen.');
    if (via !== 'eigen' && via !== 'charter') return err('Transport wählen');
    places = Math.round(+places); if (!(places >= 20 && places <= TO.placesMax)) return err(`20 bis ${TO.placesMax} Plätze pro Woche`);
    if (!TO.margins.includes(+margin) || !TO.cats[cat]) return err('Ungültig');
    const cur = seasonAt(s, s.week);
    const C = T.cat[key] || (T.cat[key] = { products: [], sonder: key === cur.key, from: key === cur.key ? s.week + 1 : null });
    if (C.products.length >= TO.maxProducts) return err(`Höchstens ${TO.maxProducts} Produkte pro Katalog.`);
    const p = { id: s.cardN++, o, d, via, places, margin: +margin, cat: +cat };
    C.products.push(p);
    return ok(`${AP[o].city} → ${AP[d].city} (${via === 'eigen' ? 'eigene Flüge' : 'Charterkette'}, ${places} Plätze/Woche, ${TO.cats[cat].name}) zu ${ppTxt(pricePP(s, p))} pro Person im Katalog.`);
  }
  function prodDel(s, key, id) {
    const T = tourInit(s), why = catEditable(s, key); if (why) return err(why);
    const C = T.cat[key]; if (!C) return err('Kein Katalog');
    C.products = C.products.filter(p => p.id !== id);
    return ok('Produkt aus dem Katalog entfernt.');
  }
  function tourSet(s, k, v) {
    const T = tourInit(s);
    if (k === 'lm') { T.lm = !!v; return ok(T.lm ? 'Last-Minute an: leere Plätze werden billiger abverkauft. Kunden gewöhnen sich daran und warten öfter.' : 'Last-Minute aus.'); }
    if (k === 'guard') { if (!TO.guard[v]) return err('Ungültig'); T.guard = v; return ok(`Pauschalreise-Absicherung: ${TO.guard[v].name}.`); }
    return err('Ungültig');
  }

  // ---------- Anfragen ----------
  const REQ = {
    pilger: { name: 'Pilgergruppe', nights: 10, cat: 4, n: [120, 300], bud: [1.12, 1.45] },
    messe: { name: 'Messe- und Kongressgruppe', nights: 4, cat: 4, n: [150, 450], bud: [1.1, 1.4] },
    hochzeit: { name: 'Hochzeitsgesellschaft', nights: 5, cat: 5, n: [80, 160], bud: [1.2, 1.6] },
    sport: { name: 'Sportteam mit Betreuern', nights: 3, cat: 4, n: [40, 70], bud: [1.1, 1.35] },
    firma: { name: 'Firmenvertrag', n: [15, 60], bud: [0.05, 0.15] },
  };
  const AGENTS = { pilger: ['Pilger-Reisebüro'], messe: ['Messe Basel', 'Kongressveranstalter in Genf', 'Pharma-Konzern', 'Uhrenmesse'], hochzeit: ['Familie aus Dubai', 'Hochzeitsplanerin aus Zürich', 'Familie aus Kuwait'], sport: ['Fussballclub aus der Super League', 'Eishockey-Club', 'Volleyball-Nationalteam'], firma: ['Pharma-Konzern', 'Grossbank', 'Uhrenhersteller', 'Rohstoffhändler', 'Versicherung'] };
  function reqCost(s, R, cat) {
    const via = hasRoute(s, R.o, R.d) ? 'eigen' : 'charter', B = AP[R.d];
    const seat = 2 * refFare(R.o, R.d, 'Y') * (via === 'eigen' ? TO.seatOwn : TO.seatCharter);
    const hotel = R.nights * (45 + 70 * B.w) * TO.cats[cat].f * hotelMult(B.cc);
    return { via, pp: seat + hotel + TO.extras };
  }
  function makeReq(s, r) {
    const w = s.week, ks = Object.keys(REQ);
    const wt = { pilger: segIdx('pilger', w), messe: segIdx('geschaeft', w), hochzeit: segIdx('luxus', w), sport: 0.6, firma: s.routes.length >= 3 ? 0.8 : 0 };
    let tot = 0; for (const k of ks) tot += wt[k]; let x = r() * tot, kind = ks[0];
    for (const k of ks) { x -= wt[k]; if (x <= 0) { kind = k; break; } }
    const D = REQ[kind], bases = Object.keys(s.bases), base = bases[Math.floor(r() * bases.length)];
    const ends = [...new Set(s.routes.map(rt => rt.a === base ? rt.b : rt.b === base ? rt.a : null).filter(Boolean))];
    const n = Math.round(D.n[0] + r() * (D.n[1] - D.n[0]));
    const who = AGENTS[kind][Math.floor(r() * AGENTS[kind].length)];
    if (kind === 'firma') {
      if (!ends.length) return null;
      const d = ends[Math.floor(r() * ends.length)], reb = Math.round((D.bud[0] + r() * (D.bud[1] - D.bud[0])) * 100) / 100;
      return { id: s.cardN++, kind: 'req', type: kind, who, o: base, d, n, ask: reb, until: w + TO.reqWeeks, state: 'open', m: `${who} will einen Jahresvertrag: ${n} Business-Tickets pro Woche ${AP[base].city}–${AP[d].city}, verlangt ${Math.round(reb * 100)} % Rabatt.` };
    }
    let o = base, d;
    if (kind === 'pilger') { const mus = [...new Set(s.routes.flatMap(rt => [rt.a, rt.b]))].filter(c => MUSLIM.has(AP[c].cc) && !HOLY.has(c)); o = mus.length ? mus[Math.floor(r() * mus.length)] : base; d = r() < 0.5 ? 'JED' : 'MED'; if (!AP[d]) return null; }
    else if (kind === 'hochzeit') { const c = ends.filter(x => AP[x].t >= 1.2).concat(['PMI', 'HER', 'DXB'].filter(x => AP[x])); d = c[Math.floor(r() * c.length)]; }
    else { const c = ends.filter(x => AP[x].w >= 0.9 || AP[x].pop >= 2).concat(['FRA', 'MUC', 'BCN', 'LHR'].filter(x => AP[x] && x !== base)); d = c[Math.floor(r() * c.length)]; }
    if (!d || d === o || !AP[o] || !AP[d]) return null;
    const R = { id: s.cardN++, kind: 'req', type: kind, who: kind === 'pilger' ? `${r() < 0.5 ? 'Pilger-Reisebüro' : 'Moschee-Verein'} in ${AP[o].city}` : who, o, d, n, nights: D.nights, pref: D.cat, travel: w + 4 + Math.floor(r() * 7), until: w + TO.reqWeeks, state: 'open' };
    const base4 = reqCost(s, R, D.cat).pp;
    R.budget = Math.round(base4 * (D.bud[0] + r() * (D.bud[1] - D.bud[0])) / 10) * 10;
    R.m = `${R.who}: ${n} Personen ${AP[o].city} → ${AP[d].city}, ${D.nights} Nächte, Reise in ${R.travel - w} Wochen. Budget etwa ${ppTxt(R.budget)} pro Person, gewünscht ${TO.cats[D.cat].name}.`;
    return R;
  }
  // Angebot abgeben: Preis pro Person (bzw. Rabatt bei Firmen) und Hotelkategorie
  function reqOffer(s, id, price, cat) {
    const R = (s.cards || []).find(c => c.id === id && c.kind === 'req'); if (!R) return err('Anfrage nicht gefunden.');
    if (R.state !== 'open' && R.state !== 'counter') return err('Diese Anfrage ist schon beantwortet.');
    if (R.type === 'firma') {
      const reb = +price; if (!(reb >= 0 && reb <= 0.3)) return err('Rabatt 0 bis 30 %');
      R.offer = { reb }; R.state = 'offered';
      return ok(`Angebot: ${Math.round(reb * 100)} % Rabatt. Antwort nächste Woche.`);
    }
    cat = +cat; if (!TO.cats[cat]) return err('Kategorie wählen');
    price = Math.round(+price); if (!(price > 0)) return err('Preis eingeben');
    R.offer = { price, cat, cost: reqCost(s, R, cat).pp }; R.state = 'offered';
    return ok(`Angebot an ${R.who}: ${ppTxt(price)} pro Person (${TO.cats[cat].name}). Antwort nächste Woche.`);
  }
  function reqCounter(s, id, yes) {
    const R = (s.cards || []).find(c => c.id === id && c.kind === 'req'); if (!R || R.state !== 'counter') return err('Kein Gegenangebot offen.');
    if (!yes) { R.state = 'lost'; R.done = s.week; return ok('Gegenangebot abgelehnt.'); }
    if (R.type === 'firma') { R.offer.reb = R.counter; reqWin(s, R); return ok(`Firmenvertrag mit ${R.who} zu ${Math.round(R.counter * 100)} % Rabatt.`); }
    R.offer.price = R.counter; reqWin(s, R); return ok(`Auftrag ${R.who}: ${ppTxt(R.counter)} pro Person.`);
  }
  function reqWin(s, R) {
    R.state = 'won'; R.done = s.week;
    if (R.type === 'firma') {
      const fare = refFare(R.o, R.d, 'J');
      s.corpDeals.push({ who: R.who, o: R.o, d: R.d, n: R.n, reb: R.offer.reb, fare, until: s.week + 52 });
      s.log.unshift({ w: s.week, t: 'good', m: `Firmenvertrag ${R.who}: ${R.n} Business-Tickets pro Woche ${AP[R.o].city}–${AP[R.d].city}, ${Math.round(R.offer.reb * 100)} % Rabatt, 52 Wochen.` });
    } else s.log.unshift({ w: s.week, t: 'good', m: `Auftrag gewonnen: ${R.who}, ${R.n} Personen nach ${AP[R.d].city} zu ${ppTxt(R.offer.price)} pro Person. Reise ${weekLabel(s, R.travel)}.` });
  }
  // Antwort der Kunden
  function reqAnswer(s, R, r) {
    if (R.type === 'firma') {
      const gap = R.ask - R.offer.reb, P = clamp(1 - gap / 0.08, 0.02, 0.97);
      if (r() < P) reqWin(s, R);
      else if (gap < 0.1 && r() < 0.6) { R.state = 'counter'; R.counter = Math.round((R.ask + R.offer.reb) / 2 * 100) / 100; R.until = s.week + 1; }
      else { R.state = 'lost'; R.done = s.week; }
      return;
    }
    const fit = { 0: 1, 1: 0.75 }[Math.abs(R.offer.cat - R.pref)] || 0.4;
    const P = clamp(1 / (1 + Math.exp((R.offer.price - R.budget) / (0.07 * R.budget))) * fit, 0.02, 0.97);
    if (r() < P) reqWin(s, R);
    else if (R.offer.price > R.budget && R.offer.price < R.budget * 1.4 && r() < 0.6) { R.state = 'counter'; R.counter = Math.round((R.budget * 1.02 + R.offer.price) / 2 / 10) * 10; R.until = s.week + 1; }
    else { R.state = 'lost'; R.done = s.week; }
  }

  // ---------- Störungen ----------
  function disAnswer(s, id, generous) {
    const D = (s.cards || []).find(c => c.id === id && c.kind === 'dis'); if (!D || D.state !== 'open') return err('Keine offene Störung.');
    D.state = generous ? 'gen' : 'law'; D.done = s.week;
    return ok(generous ? `Grosszügig: Hotel und Umbuchung für ${fmt(D.n)} Kunden (${money(D.costHigh)}). Bewertungen steigen.` : `Nur das Gesetz: ${money(D.costLow)}. Kunden sind verärgert, Bewertungen sinken.`);
  }

  // ---------- Woche (aus simulateWeek vor der Konzern-Rechnung) ----------
  // Gibt { rev, cost } (Tochter Ferien) und { corpRev, corpCost } (Airline, Firmenverträge) zurück
  function tourWeek(s, news) {
    const out = { rev: 0, cost: 0, corpRev: 0, corpCost: 0 };
    const pOn5 = !!(s.portal && s.portal.on && s.week >= s.portal.ready);
    if (!s.tour || (!s.tour.on && !pOn5 && !s.tour.cat && !s.cards && !s.corpDeals)) return out; // unbenutzt: keine Wirkung
    const T = tourInit(s), w = s.week, r = rngFrom(w * 3301 + 29), sold0 = konzInit(s).subs.tour.sold;
    // Firmenverträge (Airline)
    s.corpDeals = s.corpDeals.filter(c => c.until >= w);
    for (const c of s.corpDeals) { const rv = c.n * c.fare * (1 - c.reb); out.corpRev += rv; out.corpCost += c.n * c.fare * 0.35; }
    // Katalog dieser Saison
    const cur = seasonAt(s, w), C = T.cat[cur.key], gd = TO.guard[T.guard];
    T.habit = clamp(T.habit + (T.lm ? TO.lm.habit : -TO.lm.decay), 0, TO.lm.habitMax);
    let guests = 0; const dest = {};
    if (C && T.on && !sold0) for (const p of C.products) {
      if (C.from && w < C.from) continue;
      const c = costPP(s, p.o, p.d, p.via, p.cat), price = pricePP(s, p);
      const dm = baseDemand(p.o, p.d) * TO.share * segOf(p.o, p.d, w) * Math.exp(-(p.margin - 0.2) * 5) * Math.pow(T.q / 3.8, 1.5) * crisisDemand(s, p.o, p.d) * (1 - T.habit) * (0.9 + 0.2 * r());
      const sold = Math.min(dm, p.places), lm = T.lm ? Math.min((p.places - sold) * TO.lm.sell, dm * 0.6 + 5) : 0;
      const rev = sold * price + lm * price * (1 - TO.lm.disc);
      const cost = p.places * c.hotel + (p.via === 'charter' ? p.places * c.seat : (sold + lm) * c.seat) + (sold + lm) * c.extras + rev * gd.rate;
      p.last = { dm, sold, lm, empty: p.places - sold - lm, rev, cost, profit: rev - cost, price };
      out.rev += rev; out.cost += cost; guests += sold + lm; dest[p.d] = (dest[p.d] || 0) + sold + lm;
    }
    // Gewonnene Gruppenreisen, die diese Woche reisen
    for (const R of s.cards) if (R.kind === 'req' && R.state === 'won' && R.type !== 'firma' && R.travel === w) {
      const rev = R.n * R.offer.price, cost = R.n * R.offer.cost;
      out.rev += rev; out.cost += cost; guests += R.n; dest[R.d] = (dest[R.d] || 0) + R.n; R.state = 'done';
      news.push({ t: 'good', m: `${R.who} reist nach ${AP[R.d].city}: ${R.n} Personen, Ergebnis ${money(rev - cost)}.` });
    }
    // Antworten auf Angebote, neue Anfragen, verfallene Karten
    for (const R of s.cards) if (R.kind === 'req' && R.state === 'offered') reqAnswer(s, R, r);
    for (const R of s.cards) if (R.kind === 'req' && R.state === 'won' && R.done === w) news.push({ t: 'good', m: `Zusage: ${R.who} nimmt dein Angebot an.` });
    for (const R of s.cards) if ((R.state === 'open' || R.state === 'counter') && R.until < w) { if (R.kind === 'dis') { R.state = 'law'; R.done = w; } else { R.state = 'lost'; R.done = w; } }
    const active = (T.on && !sold0) || (s.portal && s.portal.on && w >= s.portal.ready);
    if (active && r() < TO.reqP * reqF(s) && s.cards.filter(c => c.state === 'open').length < 4) {
      const R = makeReq(s, r);
      if (R) { s.cards.push(R); news.push({ t: 'info', m: `Neue Anfrage: ${R.m} Antwort unter Marketing → Reiseveranstalter.` }); }
    }
    // Störungen: Flugausfall (Streik, Asche) bei Reisenden, Ausfall eines Hotelpartners (überbucht, Umbau)
    const P = s.portal, pBk = P && P.on && P.last ? P.last.bk : 0;
    const cancel = s.events.some(e => (e.type === 'strike' || e.type === 'ash') && e.until === w);
    if ((cancel && guests + pBk > 50) || (pBk > 2000 && r() < 0.012)) {
      const n = Math.round((cancel ? guests * 0.4 : 0) + pBk * 0.08);
      if (n > 20) {
        const D = { id: s.cardN++, kind: 'dis', type: 'ausfall', n, costHigh: Math.round(n * 210), costLow: Math.round(n * 60), until: w + 1, state: 'open', m: `${cancel ? 'Streik/Asche' : 'Ausfall bei einer Partner-Airline'}: ${fmt(n)} Kunden deines Veranstalters und Portals sitzen fest. Grosszügig (Hotel, Umbuchen) oder nur das gesetzliche Minimum?` };
        s.cards.push(D); news.push({ t: 'bad', m: D.m + ' Entscheide unter Marketing → Reiseveranstalter.' });
      }
    }
    for (const D of s.cards) if (D.kind === 'dis' && (D.state === 'gen' || D.state === 'law') && !D.paid) {
      const c = D.state === 'gen' ? D.costHigh : D.costLow; D.paid = c; out.cost += c;
      const dq = D.state === 'gen' ? 0.15 : -0.3; T.q = clamp(T.q + dq, 1, 5); if (P && P.on) P.rev = clamp(P.rev + dq / 2, 1, 5);
    }
    if ((guests > 0 || (P && P.on)) && r() < 0.006) {
      const hp = P && P.on ? P.partners.filter(p => !(p.gone > w)) : [], partner = hp.length ? hp[Math.floor(r() * hp.length)] : null;
      const d = Object.keys(dest)[0], nG = d ? dest[d] : 0;
      if (partner) partner.gone = w + 52;
      const replace = nG * (45 + 70 * (d ? AP[d].w : 1)) * 1.5 * 4, paid = replace * (1 - gd.cover);
      out.cost += paid; T.q = clamp(T.q - (gd.cover ? 0.05 : 0.4), 1, 5);
      news.push({ t: 'bad', m: `Hotelpartner ${partner ? partner.name : 'am Ferienziel'} fällt aus (überbucht, Umbau).${nG ? ` ${fmt(nG)} Gäste in ${AP[d].city} brauchen neue Zimmer (${money(replace)}${gd.cover ? `, die Versicherung zahlt ${Math.round(gd.cover * 100)} %` : ', die Absicherung deckt nichts'}).` : ''}${partner ? ' Der Partner fällt 52 Wochen aus.' : ''}` });
    }
    T.q = clamp(T.q + (3.8 - T.q) * 0.01, 1, 5);
    T.last = { rev: out.rev, cost: out.cost, guests, w };
    s.cards = s.cards.filter(c => !(c.done && w - c.done > 8) && c.state !== 'done');
    return out;
  }
  function tourView(s) {
    const T = tourInit(s), cur = seasonAt(s, s.week), nx = seasonNext(s, s.week);
    return { T, cur, nx, curCat: T.cat[cur.key] || null, nxCat: T.cat[nx.key] || null, curEdit: catEditable(s, cur.key), nxEdit: catEditable(s, nx.key) };
  }

  Object.assign(root.Game, { TO, SEG, REQ, segIdx, segMix, segOf, seasonAt, seasonNext, costPP, pricePP, tourView, hasRoute, reqCost, makeReq,
    tr: { add: prodAdd, del: prodDel, set: tourSet, offer: reqOffer, counter: reqCounter, dis: disAnswer } });
