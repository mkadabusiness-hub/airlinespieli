// Airlinespieli – Konzern (Phase 3b): weitere Airline-Marken, Kannibalisierung, Minderheitsanteile, Beteiligungen, Joint Ventures
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
// Grundsatz: Ohne zweite Marke, Beteiligung oder Joint Venture ändert diese Datei keine Zahl.
'use strict';

  // ---------- Konfiguration ----------
  const BRAND = {
    max: 2,                 // weitere Marken neben der Hauptmarke (also höchstens 3 Airlines)
    found: { network: 30e6, hybrid: 18e6, lcc: 14e6, leisure: 12e6, regional: 9e6 }, // Gründung: Marke, Bewilligung, Systeme
    aoc: 8,                 // Wochen bis zur Betriebsbewilligung (AOC)
    fix: 70000,             // Führung, Marke, eigene Bewilligung pro Woche
    base: 1.5e6,            // Station einer Marke an einer bestehenden Basis
    repaint: 180000,        // Flugzeug wechselt die Marke (Lackierung, Kabine)
    remodel: 0.3,           // Modellwechsel einer Marke: Anteil der Gründungskosten
    goodwill: 2.5e6,        // Kauf einer Airline: pro übernommene Strecke (Kunden, Slots, Personal)
    buyMaxPairs: 25,        // nur kleine Airlines sind kaufbar
  };
  const STAKE = {
    steps: [0.1, 0.25, 0.49], codeshare: 0.25, premium: 1.15, sellCut: 0.95,
    perPair: 9e6, typeMult: { premium: 1.6, full: 1.1, lcc: 1.0, leisure: 0.8 },
    div: 0.05,              // Dividende pro Jahr auf den Wert (nur in guten Quartalen)
    exit: { lcc: 0.0012, leisure: 0.0012, full: 0.0006, premium: 0.0003 }, // Nachtrag 4 F: Partner kauft die Beteiligung zurück (pro Woche)
  };
  const MINOR = { steps: [0.25, 0.49], cut: 0.9, back: 1.15 }; // Minderheit an eigener Tochter: Abschlag beim Verkauf, Aufpreis beim Rückkauf
  const JV = { max: 2, setup: 2e6, fix: 40000, u: 0.12, cap: 0.5, dominant: 0.6 };
  const REGION_NAME = { strict: 'Europa (und Australien)', na: 'Nordamerika', asia: 'Asien', gulf: 'Golfstaaten', emerging: 'Schwellenländer' };

  // ---------- Marken ----------
  const brandList = s => [{ id: 'main', name: s.name, model: s.model || 'network', bases: Object.keys(s.bases), main: true, ready: 0 }].concat(s.brands || []);
  const brandOf = (s, id) => (!id || id === 'main') ? brandList(s)[0] : (s.brands || []).find(b => b.id === id);
  const brandName = (s, id) => { const b = brandOf(s, id); return b ? b.name : s.name; };
  const brandFix = s => (s.brands || []).length * BRAND.fix;
  const multiBrand = s => !!(s.brands && s.brands.length);
  function brandRouteCheck(s, id, a) {
    if (!id || id === 'main') return '';
    const b = brandOf(s, id); if (!b) return 'Unbekannte Marke.';
    if (s.week < b.ready) return `${b.name} hat noch keine Betriebsbewilligung (ab ${weekLabel(b.ready)}).`;
    if (!b.bases.includes(a) || !s.bases[a]) return `${b.name} hat keine Station in ${AP[a].city}. Füge sie unter Konzern → Marken hinzu.`;
    return '';
  }
  // Ein Flugzeug gehört immer einer Marke; frei gewordene wechseln beim Zuteilen
  function acBrandBusy(s, a, bid, exceptId) {
    const ab = a.brand || 'main'; if (ab === bid) return '';
    const other = s.routes.find(r => r.id !== exceptId && (r.brand || 'main') === ab && (r.ac || []).includes(a.id));
    return other ? `${a.reg || a.type} fliegt für ${brandName(s, ab)} (${routeName(other)}). Ein Flugzeug gehört immer einer Marke.` : '';
  }
  function repaint(s, acs, bid) {
    bid = bid || 'main';
    for (const a of acs) {
      if ((a.brand || 'main') === bid) continue;
      const fresh = !a.bh; // neue Flugzeuge kommen gleich in der richtigen Lackierung
      if (bid === 'main') delete a.brand; else a.brand = bid;
      if (!fresh) { s.cash -= BRAND.repaint; s.log.unshift({ w: s.week, t: 'info', m: `${a.reg} wechselt zu ${brandName(s, bid)}: Lackierung und Kabine ${money(BRAND.repaint)}, Sitze nach deren Modell.` }); }
    }
  }
  // Kleine, nicht börsenkotierte Airlines, die zu deinen Basen fliegen, stehen zum Verkauf
  function brandCands(s) {
    const listed = new Set(Object.keys(GROUP_OF)), had = new Set((s.brands || []).map(b => b.from).filter(Boolean));
    const pairs = {};
    for (const k in root.COMP) for (const i of root.COMP[k]) { const n = root.CARRIERS[i]; (pairs[n] = pairs[n] || []).push(k); }
    const out = [];
    for (const n in pairs) {
      if (listed.has(n) || had.has(n)) continue;
      const hub = (HUB_OF[n] || [])[0]; if (!hub || !AP[hub]) continue;
      const mine = pairs[n].filter(k => k.split('-').includes(hub)).map(k => k.split('-').find(c => c !== hub)).filter(c => AP[c]);
      if (mine.length < 2 || pairs[n].length > BRAND.buyMaxPairs) continue;
      if (!Object.keys(s.bases).some(b => pairs[n].some(k => k.split('-').includes(b)))) continue;
      out.push({ name: n, hub, dests: mine.slice(0, 12) });
    }
    return out;
  }
  const modelForCarrier = (n, nPairs) => ({ lcc: 'lcc', leisure: 'leisure', premium: 'network' })[carrierType(n)] || (nPairs <= 12 ? 'regional' : 'hybrid');
  function brandOfferPrice(s, o) {
    return o.dests.reduce((x, c) => { const d = dist(o.hub, c); return x + BRAND.goodwill + 0.5 * AC[suitableType(d, o.hub, c)].price * 1e6; }, 0) + (s.bases[o.hub] ? 0 : 5e6);
  }

  // Ergebnis pro Marke (aus den Routen der letzten Woche)
  function brandView(s) {
    return brandList(s).map(b => {
      const rts = s.routes.filter(r => (r.brand || 'main') === b.id);
      const fleet = s.fleet.filter(a => (a.brand || 'main') === b.id).length;
      let rev = 0, profit = 0, pax = 0, cannib = 0;
      for (const r of rts) if (r.last) { rev += r.last.rev; profit += r.last.profit; pax += (r.last.paxY || 0) + (r.last.paxJ || 0); cannib += r.last.cannib || 0; }
      if (!b.main) profit -= BRAND.fix;
      return { b, model: MODELS[b.model] || MODELS.network, routes: rts.length, fleet, rev, profit, pax, cannib, ready: s.week >= (b.ready || 0) };
    });
  }
  // Kannibalisierung: wie viele Passagiere nimmt eine eigene Marke der anderen weg (einfaches Logit, nur zur Anzeige)
  function cannibOf(o, T, rsById) {
    const bOf = q => q.legs[0].brand || 'main';
    const me = o.filter(q => q.who === 'me');
    if (me.length < 2 || new Set(me.map(bOf)).size < 2) return;
    const sh = shares(o);
    o.forEach((q, i) => {
      if (q.who !== 'me' || q.stops || !q.route) return;
      const keep = o.filter(z => z.who !== 'me' || bOf(z) === bOf(q)), j = keep.indexOf(q);
      const lost = T * Math.max(0, shares(keep)[j] - sh[i]);
      const st = rsById[q.route.id]; if (st && lost > 0) { st.cannib = (st.cannib || 0) + lost; }
    });
  }

  // ---------- Beteiligungen an nicht kotierten Airlines ----------
  const stakePct = (s, n) => (s.stakes && s.stakes[n] && !s.stakes[n].bust) ? s.stakes[n].pct : 0;
  const codeshare = (s, n) => stakePct(s, n) >= STAKE.codeshare;
  const hasCodeshare = s => !!s.stakes && Object.keys(s.stakes).some(n => codeshare(s, n));
  function stakeValue0(n) {
    let pairs = 0; for (const k in root.COMP) if (root.COMP[k].includes(root.CARRIERS.indexOf(n))) pairs++;
    return pairs * STAKE.perPair * (STAKE.typeMult[carrierType(n)] || 1);
  }
  // Nicht kotierte Airlines, die in deinem Netz fliegen (sortiert nach Überschneidung mit deinem Netz)
  function stakeCands(s) {
    const listed = new Set(Object.keys(GROUP_OF)), hit = {};
    const nodes = new Set([...Object.keys(s.bases), ...s.routes.map(r => r.b)]);
    for (const k in root.COMP) {
      const [a, b] = k.split('-'); if (!nodes.has(a) && !nodes.has(b)) continue;
      for (const i of root.COMP[k]) { const n = root.CARRIERS[i]; if (!listed.has(n)) hit[n] = (hit[n] || 0) + 1; }
    }
    for (const n in s.stakes || {}) if (!hit[n]) hit[n] = 99;
    return Object.keys(hit).map(n => ({ name: n, type: carrierType(n), hub: (HUB_OF[n] || [])[0] || '', overlap: hit[n], value: (s.stakes && s.stakes[n] && s.stakes[n].val) || stakeValue0(n), pct: stakePct(s, n) }))
      .filter(c => c.value > 0).sort((x, y) => (y.pct - x.pct) || (y.overlap - x.overlap) || (y.value - x.value)).slice(0, 40);
  }

  // ---------- Joint Ventures ----------
  const homeRegion = s => regionOf(s.hub && AP[s.hub] ? s.hub : Object.keys(s.bases)[0] || 'ZRH');
  // Korridor-Region des Partners: wohin er ab seiner Heimat am meisten fliegt, ausserhalb deiner Region (sonst seine Heimatregion)
  function jvRegion(n, home) {
    const h = (HUB_OF[n] || [])[0]; if (!h || !AP[h]) return 'strict';
    const H = home || 'strict', i = root.CARRIERS.indexOf(n), cnt = {};
    for (const k in root.COMP) { if (!root.COMP[k].includes(i)) continue; const [a, b] = k.split('-'); for (const c of [a, b]) if (AP[c] && regionOf(c) !== H) cnt[regionOf(c)] = (cnt[regionOf(c)] || 0) + 1; }
    if (regionOf(h) !== H) return regionOf(h);
    const best = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0];
    return best || regionOf(h);
  }
  function inCorridor(s, j, x, y) {
    const H = homeRegion(s), rx = regionOf(x), ry = regionOf(y);
    return (rx === H && ry === j.region) || (rx === j.region && ry === H);
  }
  // Nutzen-Zuschlag: abgestimmte Flugpläne, gemeinsame Lounges und Meilen im Korridor
  function jvU(s, x, y) {
    if (!s.jv || !s.jv.length) return 0;
    for (const j of s.jv) if (inCorridor(s, j, x, y)) return JV.u;
    return 0;
  }
  const jvPartner = (s, n) => !!(s.jv && s.jv.some(j => j.name === n));
  // Wochenwerte des Pools sammeln (in simulateWeek, nur wenn ein JV läuft)
  function jvCollect(s, acc, x, y, cls, o, dem) {
    for (const j of s.jv) {
      if (!inCorridor(s, j, x, y)) continue;
      const A = acc[j.name] = acc[j.name] || { myRev: 0, pRev: 0, myCap: 0, pCap: 0 };
      o.forEach((q, i) => {
        if (q.who === 'me' && q.stops === 0) A.myRev += dem[i] * refFare(x, y, cls) * q.idx;
        else if (q.name === j.name) { A.pRev += dem[i] * refFare(x, y, cls) * q.idx; A.pCap += q.cap || 0; }
      });
    }
  }

  // ---------- Woche: Minderheiten, Beteiligungen, Joint Ventures (aus konzernWeek) ----------
  // P = Erfolgsrechnung je Tochter; Erträge dieser Teile laufen über die Airline
  function konzernExtra(s, W, P, news, r) {
    let addCost = 0, addRev = 0;
    const K = s.konzern, book = (k, d) => { P[k].fx -= d; if (d >= 0) addRev += d; else addCost -= d; };
    // Minderheitsaktionäre eigener Töchter bekommen ihren Anteil am Gewinn der Vorwoche
    for (const k in K.subs) {
      const t = K.subs[k]; if (!t.minor || t.sold || !t.last) continue;
      const d = Math.max(0, t.last.profit) * t.minor.pct;
      if (d > 0) { book(k, -d); t.minor.paid = (t.minor.paid || 0) + d; }
    }
    // Beteiligungen: Wert schwankt, Dividende im Quartal; selten kauft der Partner deinen Anteil zum Marktwert zurück (keine Pleiten)
    for (const n in s.stakes || {}) {
      const st = s.stakes[n]; if (st.bust) continue;
      const tp = carrierType(n), crisis = (s.crises || []).some(c => c.until >= s.week) ? -0.006 : 0;
      st.val = Math.max(1e6, st.val * (1 + (r() - 0.48) * 0.03 + crisis));
      if (r() < (STAKE.exit[tp] || 0.0006) * (crisis ? 2 : 1)) {
        const v = st.pct * st.val, cs = codeshare(s, n); book('airline', v); delete s.stakes[n];
        const m = `${n} holt sich Unabhängigkeit zurück und kauft deine Beteiligung (${Math.round(st.pct * 100)} %) zum Marktwert: ${money(v)}${cs ? '. Der Codeshare endet' : ''}.`;
        news.push({ t: 'info', m }); K.log.unshift({ w: s.week, t: 'info', m }); continue;
      }
      if (s.week % 13 === 0) {
        const good = r() < 0.7, d = good ? st.pct * st.val * STAKE.div / 4 : 0;
        if (d > 0) { book('airline', d); st.divs = (st.divs || 0) + d; }
        K.log.unshift({ w: s.week, t: good ? 'good' : 'warn', m: `${n}: ${good ? `Quartal mit Gewinn, Dividende ${moneyDot(d)}` : 'Quartal mit Verlust, keine Dividende.'}` });
      }
    }
    // Joint Ventures: Erlös-Pool nach Kapazität, Fixkosten
    for (const j of s.jv || []) {
      book('airline', -JV.fix);
      const A = (W.jv || {})[j.name]; if (!A) { j.last = null; continue; }
      const myCap = W.jvMyCap || 0, all = myCap + A.pCap, pool = A.myRev + A.pRev;
      let settle = all > 0 ? pool * myCap / all - A.myRev : 0;
      settle = clamp(settle, -JV.cap * A.myRev, JV.cap * A.myRev);
      if (Number.isFinite(settle) && Math.abs(settle) > 1) book('airline', settle);
      j.last = { myRev: A.myRev, pRev: A.pRev, settle, share: all > 0 ? myCap / all : 0 };
    }
    return { cost: addCost, rev: addRev };
  }

  // ---------- Aktionen (G.mk) ----------
  const moneyDot = v => { const m = money(v); return /\.$/.test(m) ? m : m + '.'; }; // kein «Mio..» am Satzende
  const cleanName = n => String(n || '').trim().replace(/[<>]/g, '').slice(0, 40);
  const MK = {
    // Neue Marke gründen
    found(s, model, name, base) {
      if (!MODELS[model]) return err('Unbekanntes Geschäftsmodell.');
      if ((s.brands || []).length >= BRAND.max) return err(`Höchstens ${BRAND.max + 1} Airline-Marken.`);
      if (!s.bases[base]) return err('Wähle eine deiner Basen als Heimat der neuen Marke.');
      name = cleanName(name);
      if (name.length < 2) return err('Gib der Marke einen Namen (mindestens 2 Zeichen).');
      if (brandList(s).some(b => b.name.toLowerCase() === name.toLowerCase())) return err('Diesen Namen trägt schon eine deiner Marken.');
      const c = BRAND.found[model] || 15e6;
      if (s.cash < c) return err(`Zu wenig Geld: Die Gründung kostet ${moneyDot(c)}`);
      s.brands = s.brands || []; s.nextBrand = s.nextBrand || 1;
      const b = { id: 'b' + s.nextBrand++, name, model, bases: [base], since: s.week, ready: s.week + BRAND.aoc, how: 'gegründet' };
      s.brands.push(b); s.cash -= c; syncModel(s); delete s.ancSig;
      const m = `${name} gegründet (${MODELS[model].name}, Heimat ${AP[base].city}, ${money(c)}). Die Betriebsbewilligung kommt in ${BRAND.aoc} Wochen.`;
      s.log.unshift({ w: s.week, t: 'good', m }); konzInit(s).log.unshift({ w: s.week, t: 'good', m });
      return ok(m);
    },
    rename(s, id, name) {
      const b = brandOf(s, id); if (!b) return err('Unbekannte Marke');
      name = cleanName(name); if (name.length < 2) return err('Der Name braucht mindestens 2 Zeichen.');
      if (b.main) return KZ.rename(s, 'airline', name);
      b.name = name; return ok(`Die Marke heisst jetzt ${name}.`);
    },
    // Modell einer weiteren Marke ändern (die Hauptmarke unter Marketing → Geschäftsmodell)
    model(s, id, m) {
      const b = brandOf(s, id); if (!b || b.main) return err('Das Modell der Hauptmarke änderst du unter Marketing.');
      if (!MODELS[m] || m === b.model) return err('Ungültig');
      if (s.week - (b.modelSince || b.since) < 52) return err(`${b.name} kann ihr Modell frühestens 52 Wochen nach der letzten Änderung wechseln.`);
      const c = (BRAND.found[m] || 15e6) * BRAND.remodel; if (s.cash < c) return err(`Zu wenig Geld: Umbau ${moneyDot(c)}`);
      s.cash -= c; b.model = m; b.modelSince = s.week; syncModel(s); rebuildPlans(s); delete s.ancSig;
      return ok(`${b.name} ist jetzt ${MODELS[m].name} (Umbau ${money(c)}). Sitze und Bodenzeiten sind angepasst.`);
    },
    addBase(s, id, code) {
      const b = brandOf(s, id); if (!b || b.main) return err('Die Hauptmarke fliegt an allen Basen.');
      if (!s.bases[code]) return err('Zuerst eine Basis eröffnen (Basis & Land).');
      if (b.bases.includes(code)) return err('Station gibt es schon.');
      if (s.cash < BRAND.base) return err(`Zu wenig Geld: Station ${moneyDot(BRAND.base)}`);
      s.cash -= BRAND.base; b.bases.push(code);
      return ok(`${b.name} fliegt jetzt auch ab ${AP[code].city} (${money(BRAND.base)}).`);
    },
    // Marke in die Hauptmarke integrieren: Routen und Flugzeuge wechseln, Umlackieren kostet
    merge(s, id) {
      const b = brandOf(s, id); if (!b || b.main) return err('Ungültig');
      const acs = s.fleet.filter(a => a.brand === id), clash = s.routes.filter(r => r.brand === id && s.routes.some(x => !x.brand && pairKey(x.a, x.b) === pairKey(r.a, r.b)));
      for (const r of clash) s.routes = s.routes.filter(x => x !== r);
      for (const r of s.routes) if (r.brand === id) delete r.brand;
      repaint(s, acs, 'main');
      s.brands = s.brands.filter(x => x !== b); syncModel(s); rebuildPlans(s); delete s.ancSig;
      const m = `${b.name} in ${s.name} integriert: ${acs.length} Flugzeuge umlackiert${clash.length ? `, ${clash.length} doppelte Strecken geschlossen` : ''}.`;
      s.log.unshift({ w: s.week, t: 'info', m }); konzInit(s).log.unshift({ w: s.week, t: 'info', m });
      return ok(m);
    },
    // Kaufangebote für kleine Airlines (gelten 4 Wochen)
    offers(s) {
      if ((s.brands || []).length >= BRAND.max) return err(`Du hast schon ${BRAND.max + 1} Marken.`);
      const c = brandCands(s); if (!c.length) return err('Zurzeit steht keine passende Airline zum Verkauf.');
      const r = rngFrom(s.week * 61 + 9), pick = [];
      const pool = c.slice(); while (pick.length < 3 && pool.length) pick.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
      s.brandOffers = { until: s.week + 4, list: pick.map(o => Object.assign(o, { model: modelForCarrier(o.name, o.dests.length), price: Math.round(brandOfferPrice(s, o) * (0.9 + r() * 0.3) / 1e5) * 1e5 })) };
      return ok(`${pick.length} Airlines stehen zum Verkauf. Die Angebote gelten 4 Wochen.`);
    },
    buy(s, i) {
      const O = s.brandOffers, o = O && s.week <= O.until ? O.list[i] : null; if (!o) return err('Angebot nicht mehr da.');
      if ((s.brands || []).length >= BRAND.max) return err(`Höchstens ${BRAND.max + 1} Airline-Marken.`);
      if (s.cash < o.price) return err(`Zu wenig Geld: ${o.name} kostet ${moneyDot(o.price)}`);
      const cash0 = s.cash, r = rngFrom(s.week * 71 + i);
      s.brands = s.brands || []; s.nextBrand = s.nextBrand || 1;
      const b = { id: 'b' + s.nextBrand++, name: o.name, model: o.model, bases: [o.hub], since: s.week, ready: s.week, how: 'gekauft', from: o.name };
      s.brands.push(b); syncModel(s);
      if (!s.bases[o.hub]) {
        s.bases[o.hub] = { opened: s.week };
        if (AP[o.hub].slot) { const q = (s.slots[o.hub] = s.slots[o.hub] || emptySlots()); q.M += 4; q.T += 6; q.A += 4; if (!curfewOf(o.hub)) q.N += 2; }
      }
      let n = 0; const fails = [];
      for (const c of o.dests) {
        const type = suitableType(dist(o.hub, c), o.hub, c);
        if (AC[type].range < dist(o.hub, c)) { fails.push(c); continue; }
        const ac = addAircraft(s, type, 'own'); ac.age = 52 * (3 + Math.floor(r() * 9)); ac.bh = Math.round(ac.age * 60); ac.dDue = (Math.floor(ac.age / 312) + 1) * 312; ac.brand = b.id;
        const res = A_.openRoute(s, o.hub, c, [ac.id], null, 1, 1, null, 1, 1, null, b.id);
        if (!res.ok) { s.fleet = s.fleet.filter(x => x !== ac); fails.push(c); continue; }
        const k = pairKey(o.hub, c); (s.cmpOut[k] = s.cmpOut[k] || []).push(o.name); if (s.cmp[k]) delete s.cmp[k][o.name];
        n++;
      }
      // Preis nur für die übernommenen Strecken; Eröffnung und Slots sind im Kaufpreis drin
      const price = Math.round(o.price * (n + 1) / (o.dests.length + 1) / 1e5) * 1e5;
      s.cash = cash0 - price; s.brandOffers = null; delete s.ancSig;
      const m = `${o.name} gekauft für ${money(price)}: ${n} Strecken ab ${AP[o.hub].city} mit eigener Flotte, Marke bleibt bestehen (${MODELS[o.model].name}).${fails.length ? ` ${fails.length} Strecken liessen sich nicht übernehmen (Slots/Nachtsperre).` : ''}`;
      s.log.unshift({ w: s.week, t: 'good', m }); konzInit(s).log.unshift({ w: s.week, t: 'good', m });
      return ok(m);
    },
    // Minderheit an einer eigenen Tochter an einen Investor verkaufen
    minorSell(s, k, pct) {
      const K = konzInit(s), t = K.subs[k];
      if (!t || !SUBS[k].sell || t.sold) return err('Diese Tochter kann keine Investoren aufnehmen.');
      if (!MINOR.steps.includes(pct)) return err('Ungültiger Anteil');
      if (t.minor) return err(`${t.minor.to} hält schon ${Math.round(t.minor.pct * 100)} %.`);
      if (t.price === 'vorzug') return err('Investoren steigen nur ein, wenn die Tochter zum Marktpreis liefert.');
      if (t.hist.length < 8 || !subActive(s, k)) return err('Investoren wollen mindestens 8 Wochen Zahlen sehen.');
      const v = subValue(s, k); if (v < 1e6) return err(`${t.name} ist kaum etwas wert (${money(v)}).`);
      const who = BUYERS[(SUB_BUYER[k] || [0])[s.week % (SUB_BUYER[k] || [0]).length]];
      const price = Math.round(v * pct * MINOR.cut / 1e5) * 1e5;
      s.cash += price; t.minor = { pct, to: who, price, w: s.week, paid: 0 };
      const m = `${who} kauft ${Math.round(pct * 100)} % von ${t.name} (${money(price)}). Er bekommt diesen Anteil am Gewinn; Vorzugspreise sind jetzt gesperrt.`;
      K.log.unshift({ w: s.week, t: 'good', m });
      return ok(m);
    },
    minorBuy(s, k) {
      const K = konzInit(s), t = K.subs[k]; if (!t || !t.minor) return err('Kein Minderheitsaktionär');
      const price = Math.max(t.minor.price, subValue(s, k) * t.minor.pct * MINOR.back);
      if (s.cash < price) return err(`Zu wenig Geld: Rückkauf ${moneyDot(price)}`);
      s.cash -= price; const who = t.minor.to; t.minor = null;
      K.log.unshift({ w: s.week, t: 'info', m: `Anteil von ${who} an ${t.name} zurückgekauft für ${moneyDot(price)}` });
      return ok(`${t.name} gehört wieder ganz dir (${money(price)}).`);
    },
    // Beteiligung an einer nicht kotierten Airline
    stakeBuy(s, n, pct) {
      if (!STAKE.steps.includes(pct)) return err('Ungültiger Anteil');
      if (GROUP_OF[n]) return err(`${n} ist an der Börse: Aktien kaufst du unter Markt → Börse.`);
      s.stakes = s.stakes || {};
      const st = s.stakes[n], have = st && !st.bust ? st.pct : 0;
      if (pct <= have) return err(`Du hältst schon ${Math.round(have * 100)} %.`);
      const val = st && !st.bust ? st.val : stakeValue0(n); if (!val) return err('Unbekannte Airline');
      const price = Math.round((pct - have) * val * STAKE.premium / 1e5) * 1e5;
      if (s.cash < price) return err(`Zu wenig Geld: ${Math.round((pct - have) * 100)} % kosten ${moneyDot(price)}`);
      s.cash -= price;
      s.stakes[n] = { pct, val, paid: (have ? st.paid : 0) + price, since: have ? st.since : s.week, divs: have ? st.divs || 0 : 0 };
      delete s.ancSig;
      const m = `${Math.round(pct * 100)} % an ${n} gekauft (${money(price)}).${pct >= STAKE.codeshare ? ' Codeshare: Umsteiger fliegen mit Partner-Anschluss über deine Basen, die Airline greift dich nicht mehr an.' : ''}`;
      s.log.unshift({ w: s.week, t: 'good', m }); konzInit(s).log.unshift({ w: s.week, t: 'good', m });
      return ok(m);
    },
    stakeSell(s, n) {
      const st = s.stakes && s.stakes[n]; if (!st) return err('Keine Beteiligung');
      if (s.jv && s.jv.some(j => j.name === n) && !s.alliance) return err('Beende zuerst das Joint Venture mit dieser Airline.');
      const v = st.bust ? 0 : st.pct * st.val * STAKE.sellCut;
      s.cash += v; delete s.stakes[n]; delete s.ancSig;
      return ok(st.bust ? `Beteiligung an ${n} ausgebucht.` : `Beteiligung an ${n} verkauft (${money(v)}).`);
    },
    // Joint Venture: Antrag bei der Wettbewerbsbehörde, dann unterschreiben
    jvAsk(s, n) {
      if (!isAllied(s, n)) return err(`${n} muss Allianz-Partner sein oder du brauchst mindestens ${Math.round(STAKE.codeshare * 100)} % Beteiligung (Codeshare).`);
      if ((s.jv || []).length >= JV.max) return err(`Höchstens ${JV.max} Joint Ventures.`);
      if ((s.jv || []).some(j => j.name === n)) return err('Mit dieser Airline gibt es schon ein Joint Venture.');
      const H = homeRegion(s), region = jvRegion(n, H);
      // Behörde prüft die gemeinsame Stellung auf den Strecken im Korridor
      let worst = null;
      for (const r of s.routes) {
        if (!inCorridor(s, { region }, r.a, r.b)) continue;
        const cm = cmpGet(s, r.a, r.b), tot = Object.values(cm).reduce((x, c) => x + c.f, 0) + r.freq;
        if (!cm[n]) continue;
        const sh = (cm[n].f + r.freq) / tot;
        if (sh > JV.dominant && (!worst || sh > worst.sh)) worst = { a: r.a, b: r.b, sh };
      }
      let cond = null;
      if (worst) {
        const k = pairKey(worst.a, worst.b), pool = entrantPool(s, worst.a, worst.b, cmpGet(s, worst.a, worst.b)).filter(x => x !== n);
        cond = { a: worst.a, b: worst.b, sh: worst.sh, who: pool[0] || 'easyJet', k };
      }
      s.jvAsk = { name: n, region, w: s.week, cond };
      return ok(cond ? `Die Wettbewerbskommission genehmigt nur mit Auflage: ${cond.who} bekommt Slots auf ${cond.a}–${cond.b} (ihr hättet dort ${Math.round(cond.sh * 100)} %).` : `Die Wettbewerbskommission hat keine Einwände (Korridor ${REGION_NAME[H]} ↔ ${REGION_NAME[region]}).`);
    },
    jvSign(s) {
      const A = s.jvAsk; if (!A || s.week - A.w > 4) return err('Kein gültiger Entscheid der Behörde. Stelle den Antrag neu.');
      if (s.cash < JV.setup) return err(`Zu wenig Geld: Aufbau ${moneyDot(JV.setup)}`);
      s.cash -= JV.setup;
      if (A.cond) { const k = A.cond.k; s.compExtra[k] = s.compExtra[k] || []; if (!s.compExtra[k].includes(A.cond.who)) s.compExtra[k].push(A.cond.who); if (s.cmpOut[k]) s.cmpOut[k] = s.cmpOut[k].filter(x => x !== A.cond.who); }
      s.jv = s.jv || []; s.jv.push({ name: A.name, region: A.region, since: s.week, cond: A.cond ? `${A.cond.who} auf ${A.cond.a}–${A.cond.b}` : '' });
      s.jvAsk = null; delete s.ancSig;
      const m = `Joint Venture mit ${A.name} (${REGION_NAME[homeRegion(s)]} ↔ ${REGION_NAME[A.region]}) gestartet (Aufbau ${money(JV.setup)}).${A.cond ? ` Auflage erfüllt: ${A.cond.who} fliegt neu ${A.cond.a}–${A.cond.b}.` : ''}`;
      s.log.unshift({ w: s.week, t: 'good', m }); konzInit(s).log.unshift({ w: s.week, t: 'good', m });
      return ok(m);
    },
    jvEnd(s, n) {
      if (!(s.jv || []).some(j => j.name === n)) return err('Kein Joint Venture');
      s.jv = s.jv.filter(j => j.name !== n); delete s.ancSig;
      return ok(`Joint Venture mit ${n} beendet. Die Auflage der Behörde bleibt bestehen.`);
    },
  };

  Object.assign(root.Game, { mk: MK, BRAND, STAKE, MINOR, JV, REGION_NAME, brandList, brandOf, brandName, brandView, brandCands, stakeCands, stakePct, codeshare, jvRegion, homeRegion, inCorridor, multiBrand, mOfR, mOfAc });
