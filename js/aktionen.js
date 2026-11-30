// Airlinespieli – Aktionen des Spielers (Objekt A_, im Spiel G.act)
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Aktionen ----------
  function err(m, extra) { return Object.assign({ ok: false, msg: m }, extra || {}); }
  const ok = (m, extra) => Object.assign({ ok: true, msg: m }, extra || {});
  function baseCost(code) { return 5e6 + 5e6 * AP[code].slot + (AP[code].cc === 'CH' ? 0 : 10e6); }

  function checkRoute(s, r, exceptId) {
    if (!AP[r.a] || !AP[r.b] || r.a === r.b) return err('Ungültige Strecke');
    if (!s.bases[r.a]) return err(`Routen starten an einer deiner Basen. ${AP[r.a].city} ist keine Basis.`);
    const bid = r.brand || 'main';
    if (s.routes.some(x => x.id !== exceptId && pairKey(x.a, x.b) === pairKey(r.a, r.b) && (x.brand || 'main') === bid)) return err(s.brands && s.brands.length ? `Diese Strecke fliegt ${brandName(s, bid)} schon.` : 'Diese Strecke fliegst du schon.');
    const bw = brandRouteCheck(s, bid, r.a); if (bw) return err(bw);
    const d = dist(r.a, r.b);
    const acs = r.ac.map(id => acById(s, id)).filter(Boolean);
    if (!acs.length) return err('Wähle mindestens ein Flugzeug.');
    for (const a of acs) { const why = acBrandBusy(s, a, bid, exceptId); if (why) return err(why); }
    // Pisten-Regel nur für neu zugeteilte Flugzeuge: bestehende Routen aus alten Spielständen bleiben erlaubt
    const before = (s.routes.find(x => x.id === exceptId) || { ac: [] }).ac;
    for (const a of acs) {
      if (AC[a.type].range < d) return err(`${a.type} hat zu wenig Reichweite (${fmt(AC[a.type].range)} km, nötig ${fmt(d)} km).`);
      const why = before.includes(a.id) ? '' : cantFly(a.type, r.a, r.b);
      if (why) return err(why + '.');
    }
    const sc = sched(s, r);
    if (sc.problems.length) return err(sc.problems[0] + '. Wähle eine andere Abflugzeit.');
    const maxF = capFor(s, acs, r, exceptId);
    if (!maxF) {
      const alt = nearFree(s, r, exceptId);
      return err(`Die gewählten Flugzeuge sind um ${hm(r.dep)} schon auf anderen Routen unterwegs oder ausgelastet.${alt.length ? ` Freie Abflugzeiten: ${alt.join(', ')}.` : ' Nimm ein weiteres Flugzeug dazu.'}`);
    }
    if (r.freq > maxF) r.freq = maxF;
    const q = slotQuote(s, r, exceptId);
    if (!q.ok) {
      const f = q.full[0], alt = nearFree(s, r, exceptId);
      return err(`${AP[f.c].city} ist im Fenster ${WIN[f.w]} voll${f.free ? ` (nur ${f.free} Slots frei, nötig ${f.miss})` : ''}. ${alt.length ? `Freie Abflugzeiten: ${alt.join(', ')}.` : 'Fliege seltener oder warte, bis Slots frei werden.'}`);
    }
    return ok('', { acs, quote: q });
  }

  const num = x => Number.isFinite(+x) ? +x : NaN;
  const A_ = {
    lease(s, type, j) {
      const t = AC[type]; if (!t) return err('Unbekannter Typ');
      const dep = t.lease * 1000 * 4;
      if (s.cash < dep) return err('Zu wenig Geld für die Kaution (4 Wochen Leasing).');
      s.cash -= dep;
      const ac = addAircraft(s, type, 'lease', j);
      s.log.unshift({ w: s.week, t: 'info', m: `${type} (${ac.reg}) geleast. Kaution ${money(dep)}.` });
      return ok(`${type} geleast`, { ac });
    },
    buy(s, type, j) {
      const t = AC[type]; if (!t) return err('Unbekannter Typ');
      const p = t.price * 1e6;
      if (s.cash < p) return err(`Zu wenig Geld. Der ${type} kostet ${money(p)}.`);
      s.cash -= p;
      const ac = addAircraft(s, type, 'own', j);
      s.log.unshift({ w: s.week, t: 'info', m: `${type} (${ac.reg}) gekauft für ${money(p)}.` });
      return ok(`${type} gekauft`, { ac });
    },
    releaseAircraft(s, id) {
      const ac = acById(s, id); if (!ac) return err('Flugzeug nicht gefunden');
      if (s.routes.some(r => r.alloc[ac.id])) return err('Das Flugzeug fliegt noch Routen. Ziehe es zuerst ab.');
      const t = AC[ac.type];
      if (ac.mode === 'own') {
        const v = t.price * 1e6 * 0.85 * Math.pow(0.93, ac.age / 52) - (ac.plan ? ac.plan.left : 0);
        if (s.cash + v < 0) return err('Der Verkaufserlös deckt die offenen Raten nicht.');
        s.cash += v; s.fleet = s.fleet.filter(a => a !== ac);
        s.log.unshift({ w: s.week, t: 'info', m: `${ac.type} (${ac.reg}) verkauft für ${money(v)}.` });
        return ok('Verkauft');
      }
      const fee = t.lease * 1000 * 4;
      s.cash -= fee; s.fleet = s.fleet.filter(a => a !== ac);
      s.log.unshift({ w: s.week, t: 'info', m: `${ac.type} (${ac.reg}) zurückgegeben. Rückgabegebühr ${money(fee)}.` });
      return ok('Zurückgegeben');
    },
    setSeats(s, id, j) {
      const ac = acById(s, id); if (!ac) return err('Flugzeug nicht gefunden');
      const t = AC[ac.type];
      if (t.freighter) return err('Ein Frachtflugzeug hat keine Passagierkabine.');
      const c = typeof j === 'object' ? j : { F: 0, J: j, W: 0 };
      const cab = { F: t.wide ? Math.max(0, Math.round(c.F || 0)) : 0, J: Math.max(0, Math.round(c.J || 0)), W: Math.max(0, Math.round(c.W || 0)) };
      const prem = cab.F * space(t, 'F') + cab.J * space(t, 'J') + cab.W * space(t, 'W');
      if (prem > t.units * 0.7) return err('Zu viele Premium-Sitze: Höchstens 70 % der Kabine dürfen First, Business oder Premium Economy sein.');
      ac.cab = cab; delete ac.j;
      const st = seatsOf(ac);
      return ok(`Kabine gespeichert: ${st.F ? st.F + ' F, ' : ''}${st.J} J, ${st.W ? st.W + ' W, ' : ''}${st.Y} Y`);
    },
    openBase(s, code) {
      if (!AP[code]) return err('Unbekannter Flughafen');
      if (s.bases[code]) return err('Das ist schon eine Basis.');
      const c = baseCost(code);
      if (s.cash < c) return err(`Zu wenig Geld. Eine Basis in ${AP[code].city} kostet ${money(c)}.`);
      s.cash -= c;
      s.bases[code] = { opened: s.week };
      if (AP[code].slot) {
        const o = (s.slots[code] = s.slots[code] || emptySlots());
        o.M += 4; o.T += 6; o.A += 4; if (!curfewOf(code)) o.N += 2;
      }
      s.log.unshift({ w: s.week, t: 'good', m: `Neue Basis in ${AP[code].city} eröffnet (${money(c)}). Von hier kannst du jetzt Routen starten, und Passagiere steigen hier um.${AP[code].slot ? ' 14 Start-Slots inklusive.' : ''}` });
      return ok(`Basis ${AP[code].city} eröffnet`);
    },
    closeBase(s, code) {
      if (!s.bases[code]) return err('Keine Basis');
      if (Object.keys(s.bases).length === 1) return err('Du brauchst mindestens eine Basis.');
      if (s.routes.some(r => r.a === code)) return err('Schliesse zuerst alle Routen, die hier starten.');
      delete s.bases[code];
      s.log.unshift({ w: s.week, t: 'info', m: `Basis ${AP[code].city} geschlossen.` });
      return ok('Basis geschlossen');
    },
    openRoute(s, a, b, acIds, freq, pY, pJ, dep, pW, pF, deps, brand) {
      const r = { id: s.nextRoute, a, b, ac: acIds.slice(), freq: freq || 7, pY: pY || 1, pJ: pJ || 1, pW: pW || 1, pF: pF || 1, pC: 1, dep: dep != null ? dep : 8, opened: s.week, last: null, hist: [] };
      if (brand && brand !== 'main') r.brand = brand;
      if (Array.isArray(deps)) r.deps = deps.slice();
      if (dep == null) {
        const acs = r.ac.map(id => acById(s, id)).filter(Boolean);
        const ap = acs.length ? autoPlan(s, Object.assign({}, r, { id: -1 }), acs, null) : null;
        if (ap) { r.dep = ap.dep; if (!freq) { r.freq = ap.freq; freq = ap.freq; } }
      }
      if (!freq) {
        const c0 = checkRoute(s, Object.assign({}, r, { freq: 1 }), null);
        if (!c0.ok) return c0;
        r.freq = suggestFreq(s, r, c0.acs) || 1;
      }
      const c = checkRoute(s, r, null);
      if (!c.ok) return c;
      const fee = 250000;
      if (s.cash < fee + c.quote.cost) return err(`Zu wenig Geld: Eröffnung ${money(fee)}${c.quote.cost ? ` plus Slots ${money(c.quote.cost)}` : ''}.`);
      applySlots(s, c.quote);
      repaint(s, c.acs, r.brand);
      assignPlan(s, c.acs, r, null);
      s.nextRoute++;
      s.routes.push(r);
      toFl(s, r); fpRealloc(s); // Nachtrag 3: Strecke besitzt den Flugplan, r.pool = Flugzeuge
      s.cash -= fee;
      s.log.unshift({ w: s.week, t: 'good', m: `Neue Route ${routeName(r)} (${AP[b].city}) mit ${r.freq} Flügen pro Woche, Abflug ${sched(s, r).legs.map(l => hm(l.dep)).join(', ')}. Eröffnung ${money(fee)}${c.quote.cost ? `, Slots ${money(c.quote.cost)}: ${slotTxt(c.quote)}` : ''}.` });
      return ok('Route eröffnet', { route: r });
    },
    // Flugzeugtyp einer Route tauschen: neue Flugzeuge holen, Route umstellen, alte auf Wunsch abgeben
    swapType(s, id, type, mode, freq, dropOld) {
      const rt = s.routes.find(x => x.id === id); if (!rt) return err('Route nicht gefunden');
      const t = AC[type]; if (!t) return err('Unbekannter Typ');
      const f = freq || rt.freq, n = needFor(s, Object.assign({}, rt, { freq: f }), type, f);
      if (!n) return err(`Mit ${type} findet sich kein machbarer Umlauf für ${f}× pro Woche.`);
      const cost = mode === 'buy' ? t.price * 1e6 * n : t.lease * 1000 * 4 * n;
      if (s.cash < cost) return err(`Zu wenig Geld: ${n}× ${type} ${mode === 'buy' ? 'kosten' : 'brauchen als Kaution'} ${money(cost)}.`);
      const old = rt.ac.slice(), fresh = [];
      for (let i = 0; i < n; i++) { const r = mode === 'buy' ? A_.buy(s, type) : A_.lease(s, type); if (!r.ok) return r; fresh.push(r.ac.id); }
      const r = A_.updateRoute(s, id, { ac: fresh, freq: f });
      if (!r.ok) { for (const i of fresh) A_.releaseAircraft(s, i); return r; }
      let dropped = 0;
      if (dropOld) for (const i of old) { if (!s.routes.some(x => x.alloc && x.alloc[i])) { const q = A_.releaseAircraft(s, i); if (q.ok) dropped++; } }
      const idle = old.filter(i => acById(s, i) && !s.routes.some(x => x.alloc && x.alloc[i])).length;
      s.log.unshift({ w: s.week, t: 'good', m: `${routeName(rt)} fliegt jetzt mit ${n}× ${type} (${f}× pro Woche).${dropped ? ` ${dropped} alte Flugzeuge abgegeben.` : idle ? ` ${idle} alte Flugzeuge sind jetzt frei.` : ''}` });
      return ok(`${routeName(rt)}: ${n}× ${type}${dropped ? `, ${dropped} alte abgegeben` : idle ? `, ${idle} alte frei` : ''}`);
    },
    // Flugzeug zusätzlich auf einer Route einsetzen bzw. von einer Route nehmen
    addToRoute(s, acId, id, extra) {
      const rt = s.routes.find(x => x.id === id); if (!rt) return err('Route nicht gefunden');
      return A_.updateRoute(s, id, { ac: rt.ac.concat(acId), freq: rt.freq + Math.max(1, extra || 1) });
    },
    removeFromRoute(s, acId, id) {
      const rt = s.routes.find(x => x.id === id); if (!rt) return err('Route nicht gefunden');
      const ac = rt.ac.filter(i => i !== acId);
      if (!ac.length) return err('Das ist das einzige Flugzeug dieser Route. Schliesse die Route oder weise zuerst ein anderes zu.');
      const lost = (rt.alloc && rt.alloc[acId]) || 0;
      return A_.updateRoute(s, id, { ac, freq: Math.max(1, rt.freq - lost) });
    },
    updateRoute(s, id, changes) {
      const r = s.routes.find(x => x.id === id); if (!r) return err('Route nicht gefunden');
      const next = Object.assign({}, r, changes);
      if (r.fl && ((changes.freq != null && changes.freq !== r.freq) || (changes.dep != null && Math.abs(changes.dep - r.dep) > 0.01) || (changes.deps !== undefined && JSON.stringify(changes.deps || null) !== JSON.stringify(r.deps || null)) || (changes.ac && changes.ac.join() !== r.ac.join()))) delete next.fl; // Flugplan nach Frequenz
      for (const c of CLS) next['p' + c] = clamp(priceOf(next, c), 0.5, 2);
      next.pC = clamp(next.pC || 1, 0.5, 2);
      next.freq = Math.max(1, Math.round(next.freq));
      const c = checkRoute(s, next, r.id);
      if (!c.ok) return c;
      if (s.cash < c.quote.cost) return err(`Zu wenig Geld für die zusätzlichen Slots (${money(c.quote.cost)}).`);
      if (c.quote.cost) s.log.unshift({ w: s.week, t: 'info', m: `Slots für ${routeName(r)} gekauft: ${slotTxt(c.quote)} für ${money(c.quote.cost)}.` });
      applySlots(s, c.quote);
      repaint(s, c.acs, r.brand);
      const P = placeRoute(s, c.acs, next, r.id);
      r.plan = P.plan; r.alloc = P.alloc; next.freq = Math.max(1, P.plan.length);
      if (!next.fl) delete r.fl;
      Object.assign(r, { ac: next.ac, freq: next.freq, pY: next.pY, pJ: next.pJ, pW: next.pW, pF: next.pF, pC: next.pC, dep: next.dep });
      if (ownDeps(next, sched(s, next).perDay)) r.deps = next.deps.slice(); else delete r.deps;
      if (changes.ac || !r.pool) r.pool = next.ac.filter((x, i, a) => a.indexOf(x) === i);
      toFl(s, r); fpRealloc(s);
      return ok('Route aktualisiert');
    },
    closeRoute(s, id) {
      const r = s.routes.find(x => x.id === id); if (!r) return err('Route nicht gefunden');
      s.routes = s.routes.filter(x => x !== r);
      fpRealloc(s);
      s.log.unshift({ w: s.week, t: 'info', m: `Route ${routeName(r)} geschlossen. Die Slots sind wieder frei.` });
      return ok('Route geschlossen');
    },
    buyFuel(s, t) {
      if (!Number.isFinite(+t)) return err('Ungültige Menge');
      t = Math.floor(t);
      const room = s.fuel.tank - s.fuel.stock;
      if (t <= 0) return err('Menge eingeben');
      if (t > room) return err(`Nur noch ${fmt(room)} t Platz im Tanklager.`);
      const c = t * s.market.fuel;
      if (c > s.cash) return err('Zu wenig Geld.');
      s.fuel.avg = (s.fuel.avg * s.fuel.stock + c) / (s.fuel.stock + t);
      s.fuel.stock += t; s.cash -= c;
      return ok(`${fmt(t)} t Kerosin gekauft für ${money(c)}`);
    },
    buyCO2(s, t) {
      if (!Number.isFinite(+t)) return err('Ungültige Menge');
      t = Math.floor(t);
      if (t <= 0) return err('Menge eingeben');
      const c = t * s.market.co2;
      if (c > s.cash) return err('Zu wenig Geld.');
      s.co2.avg = (s.co2.avg * s.co2.stock + c) / (s.co2.stock + t);
      s.co2.stock += t; s.cash -= c;
      return ok(`${fmt(t)} CO₂-Zertifikate gekauft für ${money(c)}`);
    },
    upgradeTank(s) {
      const c = 2e6;
      if (s.cash < c) return err('Zu wenig Geld.');
      s.cash -= c; s.fuel.tank += 5000;
      return ok('Tanklager um 5000 t erweitert');
    },
    setWage(s, k, w) {
      if (!STAFF[k]) return err('Unbekannte Gruppe');
      s.staff[k].wage = clamp(Math.round(w * 100) / 100, 0.7, 1.4);
      return ok(`Lohn ${STAFF[k].name}: ${Math.round(s.staff[k].wage * 100)} % vom Marktlohn`);
    },
    bonus(s, k) {
      const g = s.staff[k]; if (!g) return err('Unbekannte Gruppe');
      const c = g.head * STAFF[k].wage * g.wage / 52 * 2;
      if (!g.head) return err('In diesem Bereich arbeitet noch niemand.');
      if (c > s.cash) return err('Zu wenig Geld.');
      if (g.bonusWeek && s.week - g.bonusWeek < 8) return err('Ein Bonus wirkt nur alle 8 Wochen.');
      s.cash -= c; g.sat = clamp(g.sat + 12, 0, 100); g.bonusWeek = s.week;
      s.log.unshift({ w: s.week, t: 'good', m: `Bonus für ${STAFF[k].name} ausgezahlt (${money(c)}). Die Stimmung steigt.` });
      return ok(`Bonus ausgezahlt: ${money(c)}`);
    },
    // buyStock, sellStock, syncQuotes: siehe boerse.js
    borrow(s, usd) {
      if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
      usd = Math.floor(usd);
      if (!(usd > 0)) return err('Betrag eingeben');
      const lim = creditLimit(s), room = lim - (s.debt || 0);
      if (usd > room) return err(room > 0 ? `Die Bank leiht dir höchstens noch ${money(room)} (Limit ${money(lim)}, abhängig von Flotte, Aktien, Kasse und Gewinn).` : `Dein Kreditlimit von ${money(lim)} ist ausgeschöpft. Zahle zuerst zurück oder steigere den Firmenwert.`);
      s.debt += usd; s.cash += usd;
      if (s.mode !== 'sandbox') s.debtPay = s.debt / LOAN_WEEKS;
      s.log.unshift({ w: s.week, t: 'info', m: `Kredit aufgenommen: ${money(usd)}. Schulden total ${money(s.debt)}.` });
      return ok(`Kredit ${money(usd)} erhalten`);
    },
    repay(s, usd) {
      if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
      usd = Math.min(Math.floor(usd), s.debt);
      if (!(usd > 0)) return err(s.debt ? 'Betrag eingeben' : 'Du hast keine Schulden.');
      if (usd > s.cash) return err('Zu wenig Geld in der Kasse.');
      s.debt -= usd; s.cash -= usd;
      if (s.mode !== 'sandbox') s.debtPay = s.debt > 0 ? Math.min(s.debtPay || s.debt / LOAN_WEEKS, s.debt) : 0;
      s.log.unshift({ w: s.week, t: 'good', m: `${money(usd)} Kredit zurückbezahlt. Verbleibende Schulden ${money(s.debt)}.` });
      return ok(`${money(usd)} zurückbezahlt`);
    },
    setAuto(s, patch) {
      Object.assign(s.auto, patch);
      return ok(s.auto.fuel || s.auto.co2 ? 'Automatischer Einkauf gespeichert' : 'Automatischer Einkauf aus');
    },
    build(s, code, kind) {
      if (!s.bases[code]) return err('Ausbauen kannst du nur an deinen Basen.');
      const o = moduleOffer(s, code, kind);
      if (!o.ok) return err(o.why);
      if (s.cash < o.cost) return err(`Zu wenig Geld. ${MODULES[kind].name} kostet ${money(o.cost)}.`);
      if (o.approve < 1) {
        const r = rngFrom(s.week * 31 + code.charCodeAt(0) * 7 + kind.length * 101 + s.nextProject * 13)();
        if (r > o.approve) {
          const lost = Math.round(o.cost * 0.05);
          s.cash -= lost;
          const what = AP[code].cc === 'CH' ? 'Volksabstimmung' : 'Bewilligung';
          s.log.unshift({ w: s.week, t: 'bad', m: `${what} für ${MODULES[kind].name} in ${AP[code].city} abgelehnt. Planungskosten ${money(lost)} verloren.` });
          return err(`${what} abgelehnt. Planungskosten ${money(lost)} verloren. Du kannst es später nochmals versuchen.`);
        }
      }
      s.cash -= o.cost;
      const p = { id: s.nextProject++, code, kind, cost: o.cost, start: s.week, weeks: o.weeks, done: s.week + o.weeks };
      s.projects.push(p);
      s.log.unshift({ w: s.week, t: 'info', m: `Bau gestartet: ${MODULES[kind].name} in ${AP[code].city} für ${money(o.cost)}, fertig in ${o.weeks} Wochen.` });
      return ok(`Bau gestartet, fertig in ${o.weeks} Wochen`);
    },
    buildAirport(s, of) {
      const o = newAirportOffer(s, of);
      if (!o.ok) return err(o.why);
      if (s.cash < o.cost) return err(`Zu wenig Geld. Ein neuer Flughafen in ${AP[of].city} kostet ${money(o.cost)}.`);
      if (o.approve < 1) {
        const r = rngFrom(s.week * 57 + of.charCodeAt(1) * 11 + s.nextProject * 17)();
        if (r > o.approve) {
          const lost = Math.round(o.cost * 0.03);
          s.cash -= lost;
          s.log.unshift({ w: s.week, t: 'bad', m: `Neuer Flughafen in ${AP[of].city} abgelehnt. Planungskosten ${money(lost)} verloren.` });
          return err(`Abgelehnt. Planungskosten ${money(lost)} verloren.`);
        }
      }
      let code = 'N' + of.slice(0, 2); let i = 0;
      while (AP[code] || s.ownAirports[code]) code = 'N' + of[0] + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i++];
      s.cash -= o.cost;
      s.ownAirports[code] = { code, of, name: `${AP[of].city} ${s.name.split(' ')[0]}`, start: s.week, done: 0 };
      const p = { id: s.nextProject++, code, kind: 'airport', cost: o.cost, start: s.week, weeks: o.weeks, done: s.week + o.weeks };
      s.projects.push(p);
      s.log.unshift({ w: s.week, t: 'info', m: `Bau eines neuen Flughafens bei ${AP[of].city} gestartet (${money(o.cost)}), fertig in ${o.weeks} Wochen.` });
      return ok(`Neuer Flughafen im Bau, fertig in ${o.weeks} Wochen`);
    },
    rush(s, id) {
      const p = s.projects.find(x => x.id === id); if (!p) return err('Projekt nicht gefunden');
      const c = rushPrice(p, s.week);
      if (s.cash < c) return err(`Zu wenig Geld. Sofortbau kostet ${money(c)}.`);
      s.cash -= c;
      const news = [];
      completeProject(s, p, news);
      for (const n of news) s.log.unshift({ w: s.week, t: n.t, m: n.m });
      s.log.unshift({ w: s.week, t: 'info', m: `Sofortbau bezahlt: ${money(c)}.` });
      return ok(`Sofort fertig für ${money(c)}`);
    },
    joinAlliance(s, id) {
      const A = ALLIANCES[id]; if (!A) return err('Unbekannte Allianz');
      if (s.alliance) return err(`Du bist schon in ${s.alliance.name}. Tritt zuerst aus.`);
      if (s.allianceWait && s.week < s.allianceWait) return err(`Nach einer Absage kannst du dich erst ab ${weekLabel(s, s.allianceWait)} wieder bewerben.`);
      if (s.rep < A.rep) return err(`${A.name} verlangt einen Ruf von mindestens ${A.rep}. Du hast ${Math.round(s.rep)}.`);
      if (s.routes.length < A.routes) return err(`${A.name} verlangt mindestens ${A.routes} Routen. Du hast ${s.routes.length}.`);
      if (s.cash < A.fee) return err(`Die Aufnahmegebühr beträgt ${money(A.fee)}.`);
      const { p, conf } = joinChance(s, id);
      const roll = rngFrom(s.week * 97 + id.length * 13 + s.routes.length)();
      if (roll > p) {
        s.allianceWait = s.week + 13;
        s.log.unshift({ w: s.week, t: 'bad', m: `${A.name} lehnt deine Aufnahme ab${conf.length ? ` (Konflikt mit ${conf[0]})` : ''}. Neuer Versuch in 13 Wochen möglich.` });
        return err(`Abgelehnt${conf.length ? `: Konflikt mit ${conf[0]}` : ''}.`);
      }
      s.cash -= A.fee;
      s.alliance = { id, name: A.name, joined: s.week };
      s.log.unshift({ w: s.week, t: 'good', m: `Willkommen in ${A.name}! ${A.present.length} Partner bringen dir Umsteiger und führen keinen Preiskampf mehr gegen dich.` });
      return ok(`Aufgenommen in ${A.name}`);
    },
    foundAlliance(s, name) {
      if (s.alliance) return err(`Du bist schon in ${s.alliance.name}.`);
      name = String(name || '').trim().slice(0, 30);
      if (!name) return err('Gib deiner Allianz einen Namen.');
      if (s.rep < 55) return err('Für eine eigene Allianz brauchst du einen Ruf von mindestens 55.');
      if (s.cash < 40e6) return err('Die Gründung kostet $40 Mio.');
      s.cash -= 40e6;
      s.alliance = { id: 'own', name, joined: s.week, members: [], tried: {} };
      s.log.unshift({ w: s.week, t: 'good', m: `Du hast die Allianz „${name}“ gegründet. Jetzt kannst du Airlines einladen.` });
      return ok(`Allianz ${name} gegründet`);
    },
    invite(s, n) {
      const al = s.alliance;
      if (!al || al.id !== 'own') return err('Einladen kannst du nur in deine eigene Allianz.');
      if (!al.members) al.members = [];
      if (!al.tried) al.tried = {};
      if (al.members.includes(n)) return err(`${n} ist schon dabei.`);
      if (al.tried[n] && s.week - al.tried[n] < 13) return err(`${n} hat kürzlich abgesagt. Versuch es ab ${weekLabel(s, al.tried[n] + 13)} wieder.`);
      if (s.cash < 1e6) return err('Eine Einladung kostet $1 Mio. für Verhandlungen.');
      s.cash -= 1e6;
      const p = inviteChance(s, n);
      const roll = rngFrom(s.week * 131 + n.length * 7 + al.members.length * 3 + hashStr(n) % 1000)();
      if (roll > p) {
        al.tried[n] = s.week;
        s.log.unshift({ w: s.week, t: 'bad', m: `${n} lehnt die Einladung in ${al.name} ab.` });
        return err(`${n} lehnt ab.`);
      }
      al.members.push(n);
      feedCache.clear();
      s.log.unshift({ w: s.week, t: 'good', m: `${n} tritt deiner Allianz ${al.name} bei.${allianceOf(n) ? ` Sie verlässt dafür ${ALLIANCES[allianceOf(n)].name}.` : ''}` });
      return ok(`${n} ist dabei`);
    },
    leaveAlliance(s) {
      const al = s.alliance; if (!al) return err('Du bist in keiner Allianz.');
      const pen = al.id === 'own' ? 0 : ALLIANCES[al.id].fee * 0.5;
      if (s.cash < pen) return err(`Der Austritt kostet ${money(pen)}.`);
      s.cash -= pen;
      s.alliance = null; feedCache.clear();
      s.log.unshift({ w: s.week, t: 'info', m: al.id === 'own' ? `Allianz ${al.name} aufgelöst.` : `Austritt aus ${al.name}. Austrittsgebühr ${money(pen)}.` });
      return ok(al.id === 'own' ? 'Allianz aufgelöst' : 'Ausgetreten');
    },
    buyPlan(s, type, weeks, cab) {
      const t = AC[type]; if (!t) return err('Unbekannter Typ');
      const m = PLANS[weeks]; if (m == null) return err('Laufzeit wählen');
      const total = t.price * 1e6 * (1 + m), down = total * 0.1;
      if (s.cash < down) return err(`Für den Ratenkauf brauchst du 10 % Anzahlung: ${money(down)}.`);
      s.cash -= down;
      const ac = addAircraft(s, type, 'own', cab);
      ac.plan = { left: total - down, weekly: (total - down) / weeks, total, weeks };
      s.log.unshift({ w: s.week, t: 'info', m: `${type} (${ac.reg}) auf Raten gekauft: ${money(total)} total, ${money(ac.plan.weekly)} pro Woche über ${weeks} Wochen, ohne Zinsen.` });
      return ok(`${type} auf Raten gekauft`, { ac });
    },
    payoffPlan(s, id) {
      const a = acById(s, id); if (!a || !a.plan) return err('Keine offenen Raten.');
      if (s.cash < a.plan.left) return err(`Zu wenig Geld. Offen sind ${money(a.plan.left)}.`);
      s.cash -= a.plan.left;
      s.log.unshift({ w: s.week, t: 'good', m: `${a.reg} ist abbezahlt (${money(a.plan.left)}).` });
      a.plan = null;
      return ok('Abbezahlt');
    },
    checkNow(s, id) {
      const a = acById(s, id); if (!a) return err('Flugzeug nicht gefunden');
      if (isDown(s, a)) return err('Das Flugzeug ist schon in der Werft.');
      const ci = checkInfo(a);
      if (s.cash < ci.cost) return err(`Zu wenig Geld. Der C-Check kostet ${money(ci.cost)}.`);
      s.cash -= ci.cost; a.bh = 0; a.warned = false;
      a.mnt = { kind: 'C-Check', until: s.week + ci.weeks - 1 };
      s.log.unshift({ w: s.week, t: 'info', m: `${a.reg} geht in den C-Check (${ci.weeks} Wochen, ${money(ci.cost)}).` });
      return ok(`C-Check gestartet, ${ci.weeks} Wochen`);
    },
    campaign(s, code, lvl, weeks) {
      if (!AP[code] || !CAMP[lvl]) return err('Ungültige Kampagne');
      s.campaigns = s.campaigns.filter(c => c.code !== code);
      s.campaigns.push({ code, lvl, start: s.week, until: s.week + weeks - 1 });
      s.log.unshift({ w: s.week, t: 'info', m: `Werbekampagne ${CAMP[lvl].name} in ${AP[code].city} für ${weeks} Wochen gestartet (${money(CAMP[lvl].cost)} pro Woche).` });
      return ok('Kampagne gestartet');
    },
    stopCampaign(s, code) {
      s.campaigns = s.campaigns.filter(c => c.code !== code);
      return ok('Kampagne gestoppt');
    },
    sponsor(s, id) {
      const x = SPON[id]; if (!x) return err('Unbekannt');
      if (activeSponsors(s).includes(x)) return err('Dieser Vertrag läuft schon.');
      if (s.cash < x.cost / 4) return err(`Zu wenig Geld. Der Vertrag kostet ${money(x.cost)} pro Jahr.`);
      s.sponsors = (s.sponsors || []).filter(y => y.id !== id);
      s.sponsors.push({ id, start: s.week, until: s.week + 51 });
      s.log.unshift({ w: s.week, t: 'good', m: `Sponsoring-Vertrag: ${x.name} für ein Jahr (${money(x.cost)}).` });
      return ok('Vertrag unterschrieben');
    },
    cancelSponsor(s, id) {
      const c = (s.sponsors || []).find(y => y.id === id && y.until >= s.week); if (!c) return err('Kein laufender Vertrag');
      const pen = SPON[id].cost / 52 * (c.until - s.week + 1) * 0.25;
      if (s.cash < pen) return err(`Die Auflösung kostet ${money(pen)}.`);
      s.cash -= pen; c.until = s.week - 1;
      s.log.unshift({ w: s.week, t: 'info', m: `Sponsoring ${SPON[id].name} aufgelöst. Abfindung ${money(pen)}.` });
      return ok('Vertrag aufgelöst');
    },
    setAnc(s, k, on, price) {
      const A = ANC[k]; if (!A) return err('Unbekanntes Angebot');
      const a = s.anc[k];
      if (on != null) a.on = !!on;
      if (price != null && !A.noPrice) a.price = clamp(Math.round(+price / A.step) * A.step, A.min, A.max);
      s.ancSig = JSON.stringify(s.anc);
      return ok(`${A.name}: ${a.on ? (A.noPrice ? 'an' : 'an, ' + (A.unit ? a.price + ' %' : '$' + a.price)) : 'aus'}`);
    },
    setMode(s, mode) {
      if (mode === s.mode) return ok('');
      if (mode === 'sandbox') { s.mode = 'sandbox'; return ok('Sandbox-Modus: Kredit ohne Limit und ohne Rückzahlung. Ideal zum Ausprobieren.'); }
      if (mode !== 'career') return err('Ungültig');
      const lim = (s.mode = 'career', creditLimit(s));
      if (s.debt > lim) { s.mode = 'sandbox'; return err(`Für den Karriere-Modus sind deine Schulden zu hoch (Limit ${money(lim)}). Nutze «Finanzen neu starten».`); }
      s.debtPay = s.debt / LOAN_WEEKS;
      return ok('Karriere-Modus: Kredit begrenzt, Rückzahlung in festen Raten über 5 Jahre.');
    },
    // Für Spielstände aus dem Sandbox-Modus: Kasse und Schulden auf einen vernünftigen Stand setzen
    careerReset(s) {
      const start = Math.max(150e6, Math.min(2e9, 0.25 * (fleetValue(s) + portfolioValue(s))));
      s.cash = start; s.debt = 0; s.debtPay = 0; s.mode = 'career';
      for (const h of s.hist) { h.cash = start; h.nw = start; }
      s.log.unshift({ w: s.week, t: 'info', m: `Finanzen neu gestartet: Kasse ${money(start)}, keine Schulden. Karriere-Modus.` });
      return ok(`Karriere-Modus mit ${money(start)} Startkapital`);
    },
    setModel(s, m) {
      if (!MODELS[m]) return err('Unbekanntes Modell');
      if (m === (s.model || 'network')) return ok('');
      const cool = (s.modelSince || -999) + 52 - s.week;
      if (cool > 0 && s.mode !== 'sandbox') return err(`Ein Modellwechsel ist erst in ${cool} Wochen wieder möglich.`);
      const cost = s.routes.length ? 10e6 : 0;
      if (s.cash < cost) return err(`Der Umbau kostet ${money(cost)}.`);
      s.cash -= cost; s.model = m; s.modelSince = s.week; syncModel(s); rebuildPlans(s);
      if (s.routes.length) s.rep = Math.max(10, s.rep - 3);
      s.log.unshift({ w: s.week, t: 'info', m: `Neues Geschäftsmodell: ${MODELS[m].name}.${cost ? ` Umbau ${money(cost)}, der Ruf leidet kurz.` : ''}` });
      return ok(`Geschäftsmodell: ${MODELS[m].name}`);
    },
    homeSet(s, b, lv) {
      if (!s.bases[b]) return err('Nur an deinen Basen.');
      const H = hubOf(s, b), cur = H.home || 0;
      lv = clamp(Math.round(lv), 0, 4);
      if (lv > cur + 1) return err('Stufen nur eine nach der anderen.');
      if (lv > cur) {
        const c = HOME[lv].capex * destSize(b);
        if (s.cash < c) return err(`Das kostet ${money(c)}.`);
        s.cash -= c; H.home = lv;
        s.log.unshift({ w: s.week, t: 'info', m: `${AP[b].city}: Heimatmarkt Stufe ${lv} «${HOME[lv].name}»${c ? ` (${money(c)})` : ''}. Das Vertrauen der Einheimischen wächst über Monate.` });
        return ok(`Heimatmarkt Stufe ${lv}`);
      }
      H.home = lv;
      s.log.unshift({ w: s.week, t: 'warn', m: `${AP[b].city}: Heimatmarkt auf Stufe ${lv} reduziert. Die Treue lässt langsam nach.` });
      return ok(lv ? `Heimatmarkt auf Stufe ${lv} reduziert` : 'Heimatmarkt-Engagement beendet');
    },
    destUp(s, b) {
      if (!s.bases[b]) return err('Nur an deinen Basen.');
      const H = hubOf(s, b), n = H.lvl + 1;
      if (n > 2) return err('Höchste Stufe erreicht. Das Mega-Event startest du separat.');
      const c = DEST[n].capex * destSize(b) * (1 - destShare(b));
      if (s.cash < c) return err(`Das kostet ${money(c)}.`);
      s.cash -= c; H.lvl = n;
      s.log.unshift({ w: s.week, t: 'info', m: `${AP[b].city}: ${DEST[n].name} gestartet${c ? ` (${money(c)})` : ''}. Die Wirkung baut sich über Monate auf.` });
      return ok(`${DEST[n].name} gestartet`);
    },
    destStop(s, b) {
      const H = hubOf(s, b); if (!H.lvl) return err('Nichts zu beenden.');
      const n = H.lvl; H.lvl--;
      if (H.lvl < 2) H.stop.on = false;
      s.log.unshift({ w: s.week, t: 'warn', m: `${AP[b].city}: ${DEST[n].name} beendet. Die Wirkung lässt langsam nach.` });
      return ok(`${DEST[n].name} beendet`);
    },
    destEvent(s, b) {
      const H = hubOf(s, b);
      if (H.lvl < 2) return err('Ein Mega-Event braucht zuerst Hotels und Infrastruktur (Stufe 2).');
      if (s.week < H.evCool) return err(`Das nächste Mega-Event ist frühestens in ${H.evCool - s.week} Wochen möglich.`);
      const c = DEST[3].capex * destSize(b) * (1 - destShare(b));
      if (s.cash < c) return err(`Das Event kostet ${money(c)}.`);
      s.cash -= c; H.evUntil = s.week + DEST[3].weeks; H.evCool = s.week + DEST[3].cool;
      s.log.unshift({ w: s.week, t: 'good', m: `${AP[b].city}: Mega-Event angekündigt (${money(c)}). 13 Wochen lang deutlich mehr Nachfrage.` });
      return ok('Mega-Event gestartet');
    },
    fundBuy(s, cc, usd) {
      if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
      if (!fundCountries(s).includes(cc)) return err('Fonds gibt es nur für Länder in deinem Netz.');
      usd = Math.floor(usd);
      const q = fundIdx(s, cc), fee = usd * 0.01;
      if (usd + fee > s.cash) return err('Zu wenig Geld. Nimm bei Finanzen einen Kredit auf.');
      if (!s.funds) s.funds = {};
      const h = s.funds[cc] || { u: 0, cost: 0 };
      const max = fundUnits(cc) * 0.4 - h.u;
      if (max <= 0) return err('Mehr als 40 % des Fonds gibt der Staat nicht her.');
      let u = usd / q.p; if (u > max) { u = max; usd = u * q.p; }
      const t0 = fundTier(s, cc);
      h.u += u; h.cost += usd; s.funds[cc] = h; s.cash -= usd + usd * 0.01;
      applyInfra(s); ancCache.clear();
      const t1 = fundTier(s, cc), name = ccName(cc);
      const note = t1 > t0 ? ` Neu: ${FUND_TIER[t1].name}. ${FUND_TIER[t1].info}` : '';
      s.log.unshift({ w: s.week, t: 'info', m: `Länderfonds ${name}: ${money(usd)} investiert${note ? ' –' + note : ''}` });
      return ok(`Investiert: ${money(usd)}${note ? ' –' + note : ''}`);
    },
    fundSell(s, cc, frac) {
      const h = s.funds[cc]; if (!h || h.u <= 0) return err('Du hast keine Anteile an diesem Fonds.');
      const u = h.u * clamp(frac, 0, 1), v = u * fundIdx(s, cc).p, fee = v * 0.01, costPart = h.cost * u / h.u;
      h.u -= u; h.cost -= costPart; s.cash += v - fee;
      if (h.u < 1e-6) delete s.funds[cc];
      applyInfra(s); ancCache.clear();
      const pl = v - costPart;
      s.log.unshift({ w: s.week, t: pl >= 0 ? 'good' : 'bad', m: `Länderfonds verkauft für ${money(v)} (${pl >= 0 ? 'Gewinn' : 'Verlust'} ${money(pl)}).` });
      return ok(`Verkauft für ${money(v)}`);
    },
    setStop(s, b, patch) {
      const H = hubOf(s, b);
      if (patch.on && H.lvl < 2) return err('Das Stopover-Programm braucht Hotels und Infrastruktur (Destination Stufe 2).');
      Object.assign(H.stop, patch);
      H.stop.price = clamp(Math.round(H.stop.price), 49, 199);
      return ok(H.stop.on ? `Stopover-Programm ${AP[b].city}: $${H.stop.price}` : 'Stopover-Programm aus');
    },
    luxStudy(s, kind, base) {
      const K = LUX[kind]; if (!K) return err('Unbekanntes Projekt');
      if (K.scope === 'base' && !s.bases[base]) return err('Nur an deinen Basen möglich.');
      const why = K.req(s, base); if (why) return err(why);
      const b = K.scope === 'network' ? null : base;
      if (s.lux.projects.some(p => p.kind === kind && p.base === b && p.phase !== 'closed')) return err('Dafür läuft schon ein Projekt.');
      if (s.cash < K.study) return err(`Die Studie kostet ${money(K.study)}.`);
      s.cash -= K.study;
      s.lux.projects.push({ id: s.lux.next++, kind, base: b, phase: 'study', tier: 1, started: s.week, until: s.week + 3 });
      s.log.unshift({ w: s.week, t: 'info', m: `Machbarkeitsstudie gestartet: ${K.name}${b ? ' in ' + AP[b].city : ''} (${money(K.study)}, 3 Wochen).` });
      return ok('Studie gestartet, Ergebnis in 3 Wochen');
    },
    luxContract(s, id, scale, partner) {
      const p = s.lux.projects.find(x => x.id === id); if (!p || p.phase !== 'offer') return err('Kein offenes Angebot');
      const K = LUX[p.kind], P = PARTNER[partner], i = SCALE.indexOf(scale);
      if (!P || i < 0) return err('Ungültig');
      const capex = K.capex[i] * P.capex;
      if (s.cash < capex) return err(`Die Investition kostet ${money(capex)}.`);
      s.cash -= capex;
      Object.assign(p, { phase: 'build', scale, partner, partnerName: partner === 'own' ? 'Eigenbetrieb' : (K.partners.find(x => x[0] === partner) || [0, PARTNER[partner].label])[1], until: s.week + K.build[i], invested: capex });
      if (P.len) p.contractUntil = p.until + P.len;
      s.log.unshift({ w: s.week, t: 'info', m: `${K.name}: Vertrag mit ${p.partnerName}, Grösse ${SCALE_NAME[scale]}. Investition ${money(capex)}, Bauzeit ${K.build[i]} Wochen.` });
      return ok(`Bau gestartet, fertig in ${K.build[i]} Wochen`);
    },
    luxRush(s, id) {
      const p = s.lux.projects.find(x => x.id === id); if (!p || p.phase !== 'build') return err('Nicht im Bau');
      const left = p.until - s.week; if (left <= 1) return err('Fast fertig.');
      const K = LUX[p.kind], c = K.capex[SCALE.indexOf(p.scale)] * PARTNER[p.partner].capex * 0.3 * (p.tier > 1 ? 0.6 : 1);
      if (s.cash < c) return err(`Beschleunigen kostet ${money(c)}.`);
      s.cash -= c; p.until = s.week + Math.ceil(left / 2); p.invested = (p.invested || 0) + c;
      return ok(`Beschleunigt, fertig in ${p.until - s.week} Wochen`);
    },
    luxLaunch(s, id) {
      const p = s.lux.projects.find(x => x.id === id); if (!p || p.phase !== 'ramp') return err('Nur im Hochlauf');
      if (p.launched) return err('Die Eröffnungskampagne läuft schon.');
      const c = 2e6; if (s.cash < c) return err(`Die Kampagne kostet ${money(c)}.`);
      s.cash -= c; p.launched = true; p.rampStart -= 3;
      return ok('Eröffnungskampagne gestartet: schnellerer Hochlauf');
    },
    luxUpgrade(s, id) {
      const p = s.lux.projects.find(x => x.id === id); if (!p || p.phase !== 'run') return err('Nur im laufenden Betrieb');
      if (p.tier >= 3) return err('Höchste Stufe erreicht.');
      const h = (p.hist || []).slice(-6), avg = h.length ? h.reduce((x, y) => x + y, 0) / h.length : 0;
      if (h.length < 6 || avg < 0.75 || p.q < 50) return err(`Ausbau erst möglich, wenn 6 Wochen lang im Schnitt mindestens 75 % ausgelastet und Qualität mindestens 50 (jetzt ${Math.round(avg * 100)} %, Qualität ${Math.round(p.q || 0)}).`);
      const K = LUX[p.kind], i = SCALE.indexOf(p.scale), c = K.capex[i] * 0.6 * p.tier * PARTNER[p.partner].capex;
      if (s.cash < c) return err(`Der Ausbau kostet ${money(c)}.`);
      s.cash -= c; p.invested = (p.invested || 0) + c;
      p.tier++; p.phase = 'build'; p.until = s.week + Math.ceil(K.build[i] / 2);
      s.log.unshift({ w: s.week, t: 'info', m: `${K.name}: Ausbau auf Stufe ${p.tier} (${money(c)}, ${p.until - s.week} Wochen). Der Betrieb läuft weiter.` });
      return ok(`Ausbau auf Stufe ${p.tier} gestartet`);
    },
    luxClose(s, id) {
      const p = s.lux.projects.find(x => x.id === id); if (!p || p.phase === 'closed') return err('Nicht aktiv');
      const K = LUX[p.kind], P = PARTNER[p.partner || 'own'], i = Math.max(0, SCALE.indexOf(p.scale));
      const pen = P.len && p.contractUntil > s.week ? K.opex[i] * P.opex * P.exit : 0;
      const back = p.partner === 'own' && p.invested ? p.invested * 0.2 : 0;
      if (s.cash + back < pen) return err(`Der Ausstieg kostet ${money(pen)}.`);
      s.cash += back - pen; p.phase = 'closed'; p.closed = 'geschlossen'; p.ramp = 0;
      s.log.unshift({ w: s.week, t: 'warn', m: `${K.name}${p.base ? ' in ' + AP[p.base].city : ''} geschlossen.${pen ? ` Ausstiegsgebühr ${money(pen)}.` : ''}${back ? ` Verkaufserlös Einrichtung ${money(back)}.` : ''}` });
      luxSync(s);
      return ok('Geschlossen');
    },
    setTour(s, patch) {
      s.tour = Object.assign({ on: false, margin: 0.15 }, s.tour || {}, patch);
      s.tour.margin = clamp(Math.round(s.tour.margin * 100) / 100, 0.05, 0.35);
      return ok(s.tour.on ? `Pauschalreisen an, Marge ${Math.round(s.tour.margin * 100)} %` : 'Pauschalreisen aus');
    },
    setFFP(s, patch) {
      const F = s.ffp = Object.assign({ on: false, card: false, members: 0, setup: false, cardSetup: false }, s.ffp || {});
      if (patch.on && !F.setup) { if (s.cash < 15e6) return err('Der Aufbau kostet $15 Mio.'); s.cash -= 15e6; F.setup = true; s.log.unshift({ w: s.week, t: 'info', m: 'Vielfliegerprogramm gestartet (Aufbau $15 Mio.).' }); }
      if (patch.card && !F.cardSetup) { if (s.cash < 5e6) return err('Die Kreditkarte kostet $5 Mio. Lancierung.'); s.cash -= 5e6; F.cardSetup = true; }
      Object.assign(F, patch);
      if (!F.on) F.card = false;
      return ok(F.on ? `Vielfliegerprogramm an${F.card ? ', mit Kreditkarte' : ''}` : 'Vielfliegerprogramm aus. Die Mitglieder wandern langsam ab.');
    },
    setRM(s, patch) {
      s.rm = Object.assign({ sys: 'none', ob: 0 }, s.rm || {}, patch);
      if (!RM_SYS[s.rm.sys]) s.rm.sys = 'none';
      s.rm.ob = clamp(Math.round((+s.rm.ob || 0) * 100) / 100, 0, 0.15);
      return ok(`Revenue Management: ${RM_SYS[s.rm.sys].name}${s.rm.ob ? `, Überbuchung ${Math.round(s.rm.ob * 100)} %` : ''}`);
    },
    setMaint(s, on) {
      s.auto.mnt = !!on;
      return ok(on ? 'Automatische Wartung an' : 'Automatische Wartung aus');
    },
    setService(s, cls, lvl) {
      if (!SERVICE[lvl] || !CLS.includes(cls)) return err('Ungültig');
      s.service[cls] = lvl;
      return ok(`Bordservice ${CLS_NAME[cls]}: ${SERVICE[lvl].name}`);
    },
    ipo(s, pct) {
      if (s.ipo) return err('Deine Airline ist schon an der Börse.');
      const c = ipoCheck(s); if (!c.ok) return err('Noch nicht börsenreif: ' + c.why.join(', ') + '.');
      pct = clamp(pct, 0.1, 0.49);
      const V = valuation(s), shares = 100e6, price = V / shares;
      const cash = V * pct * 0.95;
      s.cash += cash;
      s.ipo = { shares, outside: shares * pct, price, hist: [price], listed: s.week, payout: 0, raised: cash };
      s.log.unshift({ w: s.week, t: 'good', m: `Börsengang! ${Math.round(pct * 100)} % der Aktien verkauft zu $${price.toFixed(2)}. Erlös ${money(cash)}.` });
      return ok(`Börsengang: ${money(cash)} eingenommen`);
    },
    issue(s, pct) {
      const I = s.ipo; if (!I) return err('Zuerst an die Börse gehen.');
      const add = I.shares * clamp(pct, 0.01, 0.3);
      if ((I.outside + add) / (I.shares + add) > 0.49) return err('Mehr als 49 % in fremden Händen geht nicht, sonst verlierst du die Kontrolle.');
      const cash = add * I.price * 0.95;
      I.shares += add; I.outside += add; s.cash += cash; I.price *= 0.97;
      s.log.unshift({ w: s.week, t: 'info', m: `Kapitalerhöhung: ${fmt(add)} neue Aktien, Erlös ${money(cash)}.` });
      return ok(`Kapitalerhöhung: ${money(cash)}`);
    },
    buyback(s, usd) {
      if (!(num(usd) > 0)) return err('Bitte einen gültigen Betrag eingeben.');
      const I = s.ipo; if (!I) return err('Nicht an der Börse.');
      usd = Math.min(usd, I.outside * I.price);
      if (!(usd > 0)) return err('Betrag eingeben');
      if (s.cash < usd) return err('Zu wenig Geld.');
      const sh = usd / I.price;
      I.outside -= sh; I.shares -= sh; s.cash -= usd; I.price *= 1.01;
      s.log.unshift({ w: s.week, t: 'info', m: `Aktienrückkauf: ${fmt(sh)} Aktien für ${money(usd)}.` });
      return ok(`Rückkauf für ${money(usd)}`);
    },
    setPayout(s, x) { if (!s.ipo) return err('Nicht an der Börse.'); s.ipo.payout = clamp(x, 0, 0.6); return ok(`Ausschüttung ${Math.round(s.ipo.payout * 100)} % des Gewinns`); },
    setSetting(s, k, v) { s.settings[k] = v; return ok('Einstellung gespeichert'); },
    buySlots(s, code, w, n) {
      const m = s.slotMarket[code] && s.slotMarket[code][w];
      if (!m || m.avail < n || n <= 0) return err('So viele Slots sind in diesem Zeitfenster gerade nicht verfügbar.');
      if (slotPool(s, code, w).free < n) return err('Der Flughafen ist in diesem Zeitfenster voll. Warte, bis die Konkurrenz Slots abgibt.');
      const c = m.price * n;
      if (c > s.cash) return err('Zu wenig Geld.');
      s.cash -= c; m.avail -= n;
      (s.slots[code] = s.slots[code] || emptySlots())[w] += n;
      s.log.unshift({ w: s.week, t: 'info', m: `${n} Slots ${WIN[w]} in ${AP[code].city} gekauft für ${money(c)}.` });
      return ok(`${n} Slots gekauft`);
    },
    sellSlots(s, code, w, n) {
      const o = s.slots[code]; if (!o || !o[w]) return err('Keine Slots in diesem Fenster.');
      const free = o[w] - slotsUsedWin(s, code, w, null);
      n = Math.min(n, free);
      if (n <= 0) return err('Alle Slots in diesem Fenster sind belegt.');
      const m = s.slotMarket[code] && s.slotMarket[code][w];
      const v = slotPrice(s, code, w) * 0.7 * n;
      o[w] -= n; s.cash += v;
      if (m) m.avail += n;
      s.log.unshift({ w: s.week, t: 'info', m: `${n} Slots ${WIN[w]} in ${AP[code].city} verkauft für ${money(v)}.` });
      return ok(`${n} Slots verkauft für ${money(v)}`);
    },
  };
