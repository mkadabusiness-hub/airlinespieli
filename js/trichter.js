// Airlinespieli – Nachfrage-Trichter, Gründe mit Zahl, Wochen-Rückblick, Nachfrage-Ampel
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
// Rechnet nichts an der Simulation um: liest rt.last (aus simulateWeek) und spielt einzelne Hebel «weg», um ihre Wirkung zu zeigen.
'use strict';

  const FUN = { maxWhy: 6, minPax: 1, probMax: 3, reAlert: 13 };

  // Einzelteile des Nutzens deines Direktflugs (muss zur Formel in options() passen, test.js prüft das)
  function meParts(s, x, y, cls, o) {
    const fxs = staffFx(s), H = s.hubx && s.hubx[x];
    const ax = (s.awareness && s.awareness[x]) || 0, ay = (s.awareness && s.awareness[y]) || 0;
    const sx = sponsorAw(s, x), sy = sponsorAw(s, y);
    const m = mOfR(o.legs ? o.legs[0] : o.route);
    const ap = m === CURM ? ancPax(s, x, y, cls) : withM(m, () => ancPax(s, x, y, cls)), rmU = rmOf(s).u;
    const prem = cls === 'J' || cls === 'F';
    return {
      rep: (s.rep - 50) / 50 * 0.4, staff: fxs.uService + fxs.uPunct, alli: s.alliance ? 0.08 : 0,
      camp: ax + 0.5 * ay, spons: sx.v + 0.5 * sy.v + (prem ? sx.p : 0), svc: SERVICE[(s.service || {})[cls] || 'std'].u[cls],
      anc: -({ Y: 2.2, W: 1.6, J: 0.9, F: 0.6 }[cls]) * ap.pen * m.anc / Math.max(1, refFare(x, y, cls)) + ap.du, rm: rmU,
      model: modelU(x, y, cls, o.stops, m), lux: luxU(x, y, o.hub, cls) + (prem ? 0.15 * ((EFF.lounge[x] || 0) + (o.hub ? EFF.lounge[o.hub] || 0 : 0)) : 0),
      home: H && H.loyal ? H.loyal : 0, jv: jvU(s, x, y), vt: vtU(s, x, y, cls), mx: mxU(s, o.legs ? o.legs[0] : o.route, x, cls),
    };
  }
  const bPof = cls => ({ Y: 2.2, W: 1.6, J: 0.9, F: 0.6 }[cls]);
  const bFof = cls => ({ Y: 0.18, W: 0.22, J: 0.3, F: 0.3 }[cls]);
  function genericU(o, x, y, cls) {
    const dt = dist(x, y) / 850 + 0.6;
    return -bPof(cls) * (o.idx - 1) - 1.0 * (o.time / dt - 1) - 0.7 * o.stops + bFof(cls) * Math.log(Math.max(o.freq, 1) / 7);
  }

  // Gründe: jeder Hebel einzeln auf «neutral» gesetzt; Differenz = seine Wirkung auf «wählen dich» (beide Richtungen, alle Klassen)
  function funnelWhy(s, rt) {
    syncModel(s);
    const ctx = netCtx(s, null), cache = {}, week = rt.last ? s.week - 1 : s.week;
    const R = ctx.routes.find(r => r.id === rt.id); if (!R) return [];
    const acc = {}, info = {};
    const add = (k, v) => { acc[k] = (acc[k] || 0) + v; };
    for (const [x, y] of [[R.a, R.b], [R.b, R.a]]) for (const cls of R._cls) {
      const o = options(s, x, y, cls, ctx, cache), i = o.findIndex(q => q.who === 'me' && q.route === R);
      if (i < 0) continue;
      const prof = profile(x, y, cls), T = travellers(s, x, y, cls, o, week);
      const mine = (opts, t, p) => distribute(t, opts, p === undefined ? prof : p, cls).dem[i];
      const base = mine(o, T);
      const me = o[i], P = meParts(s, x, y, cls, me);
      const withU = du => o.map((q, j) => j === i ? Object.assign({}, q, { u: q.u + du }) : q);
      // Nutzen-Hebel: Wirkung = jetzt − ohne Hebel
      for (const k in P) if (Math.abs(P[k]) > 1e-6) add(k, base - mine(withU(-P[k]), T));
      // Preis gegenüber der Konkurrenz (direkt, nach Flügen gewichtet); ohne Konkurrenz gegenüber dem Marktpreis
      const comps = o.filter(q => q.who === 'comp' && q.stops === 0);
      const fq = comps.reduce((a, q) => a + q.freq, 0);
      const ref = fq ? comps.reduce((a, q) => a + q.idx * q.freq, 0) / fq : 1;
      if (Math.abs(me.idx - ref) > 0.005) {
        const o2 = withU(bPof(cls) * (me.idx - ref)); o2[i] = Object.assign({}, o2[i], { idx: ref });
        add('price', base - mine(o2, travellers(s, x, y, cls, o2, week)));
        if (cls === 'Y') info.price = { me: me.idx, ref, comp: !!fq };
      }
      // Flüge pro Woche gegenüber der stärksten Konkurrenz (oder täglich)
      const fRef = comps.length ? Math.max(...comps.map(q => q.freq)) : 7;
      if (me.freq !== fRef) { add('freq', base - mine(withU(bFof(cls) * (Math.log(Math.max(fRef, 1) / 7) - Math.log(Math.max(me.freq, 1) / 7))), T)); info.freq = { me: me.freq, ref: fRef }; }
      // Abflugzeiten: gegenüber «Tageszeit egal»
      add('time', base - mine(o, T, null));
      // Markt-Hebel (wirken auf die Zahl der Reisenden)
      const db = destBoost(s, x, y, cls); if (db > 1.0001) add('dest', base - mine(o, T / db));
      const sf = seasonFactor(week, x, y); if (Math.abs(sf - 1) > 0.01) { add('season', base - mine(o, T / sf)); info.season = (info.season || 0) + (sf - 1); }
      const cd = crisisDemand(s, x, y);
      if (cd < 0.999) {
        add('crisis', base - mine(o, T / cd));
        // Heimatmarkt und Länderfonds dämpfen Krisen: Wirkung = Krise mit gegenüber ohne Dämpfer
        const H = s.hubx && s.hubx[x], loy = H ? H.loyal : 0;
        if (H && loy) { H.loyal = 0; const cd0 = crisisDemand(s, x, y); H.loyal = loy; if (cd0 < cd) add('homeCrisis', base - mine(o, T * cd0 / cd)); }
        for (const c of [AP[x].cc, AP[y].cc]) if (EFF.fund[c] === 2) { const v = EFF.fund[c]; EFF.fund[c] = 0; const cd0 = crisisDemand(s, x, y); EFF.fund[c] = v; if (cd0 < cd) add('fund', base - mine(o, T * cd0 / cd)); }
      }
      let ev = 1; for (const e of s.events) if (e.type === 'boom' && (e.ap === x || e.ap === y)) ev *= 1.4;
      if (ev > 1) add('boom', base - mine(o, T / ev));
    }
    const L = rt.last, out = [];
    const pr = info.price, pctTxt = v => `${Math.round(Math.abs(v) * 100)} %`;
    const label = {
      price: pr ? (pr.comp ? `Preis ${pctTxt(pr.me / pr.ref - 1)} ${pr.me > pr.ref ? 'über' : 'unter'} der Konkurrenz` : `Preis ${pctTxt(pr.me - 1)} ${pr.me > 1 ? 'über' : 'unter'} dem Marktpreis`) : 'Preise',
      freq: info.freq ? `${info.freq.me} Flüge pro Woche (Konkurrenz ${info.freq.ref})` : 'Flüge pro Woche',
      time: 'Abflugzeiten im Tagesverlauf', rep: `Ruf ${Math.round(s.rep)}`, staff: 'Service und Pünktlichkeit des Personals', alli: 'Allianz',
      camp: 'Werbekampagnen', spons: 'Sponsoring', svc: 'Bordservice', anc: 'Gebühren und Zusatzangebote', rm: 'Revenue Management (Spartarife)',
      model: 'Geschäftsmodell', lux: 'Lounges und Premium', home: 'Heimatmarkt: Einheimische bevorzugen dich',
      dest: 'Destination (mehr Reisende in die Stadt)', season: (info.season || 0) > 0 ? 'Hochsaison' : 'Nebensaison', crisis: 'Krise', homeCrisis: 'Heimatmarkt dämpft die Krise',
      fund: 'Länderfonds dämpft die Unruhen', boom: 'Grossanlass', jv: 'Joint Venture: abgestimmte Flugpläne und Meilen', vt: 'Vertrieb: Kanäle, App und Reiseportal', mx: (rt.mx && rt.mx.length ? 'Massnahmen: ' + mxActive(s, rt).map(m => MX[m.k].name).join(', ') : 'Massnahmen') + (rt.mxHab > 0.01 ? ' (Kunden warten auf Aktionen)' : '') + (rt.mxReact >= s.week ? ' (Konkurrenz zieht mit)' : ''),
    };
    const go = { price: 'plan', freq: 'plan', time: 'plan', rep: 'staff', staff: 'staff', camp: 'marketing', spons: 'marketing', svc: 'marketing', anc: 'marketing', rm: 'marketing', model: 'marketing', lux: 'premium', home: 'hub', dest: 'hub', homeCrisis: 'hub', fund: 'funds', alli: 'alliance', jv: 'konzern', vt: 'vertrieb' };
    for (const k in acc) if (Math.abs(acc[k]) >= FUN.minPax) out.push({ k, v: acc[k], t: label[k] || k, go: go[k] || null });
    if (L && L.cannib >= 1) { const oth = s.routes.filter(r => r !== rt && pairKey(r.a, r.b) === pairKey(rt.a, rt.b)).map(r => brandName(s, r.brand)); out.push({ k: 'cannib', v: -L.cannib, t: `Eigene Marke ${oth.join(', ') || ''} fliegt hier auch (Kannibalisierung)`, go: 'konzern' }); }
    if (L && L.spill > 0.5) out.push({ k: 'spill', v: -L.spill, t: 'Ausgebucht: auf dieser Route kein Platz mehr', go: 'plan' });
    if (L && L.wantT) { const le = L.want + L.wantT - L.local - L.transit - L.spill; if (le >= 1) out.push({ k: 'neckElse', v: -le, t: 'Umsteiger: Anschlussflug ausgebucht', go: null }); }
    return out.sort((p, q) => Math.abs(q.v) - Math.abs(p.v)).slice(0, FUN.maxWhy);
  }

  // Trichter pro Route (letzte Woche, beide Richtungen): Markt → Reisende zum Preis → wählen dich → befördert / abgewiesen
  function funnel(s, rt) {
    const L = rt.last; if (!L || L.mkt == null) return null;
    return { mkt: L.mkt, trav: L.trav, want: L.want + (L.wantT || 0), wantL: L.want, wantT: L.wantT || 0, local: L.local, transit: L.transit, feed: L.feed || 0, carried: L.local + L.transit, spill: L.spill, spillL: L.spillL || 0, why: funnelWhy(s, rt),
      // Umsteiger, die an einem anderen, vollen Abschnitt scheitern (dort als abgewiesen gezählt)
      lostElse: Math.max(0, L.want + (L.wantT || 0) - L.local - L.transit - L.spill) };
  }

  // Nachfrage-Ampel beim Anlegen: rechnet mit den gewählten Flugzeugen, sonst mit einem passenden neuen Typ täglich
  function demandLight(s, hypo) {
    let e = null, type = null;
    if ((hypo.ac || []).length) e = estimateRoute(s, hypo);
    else {
      type = suitableType(dist(hypo.a, hypo.b), hypo.a, hypo.b);
      e = withTemp(s, type, 1, ids => estimateRoute(s, Object.assign({}, hypo, { ac: ids, freq: 7 })));
    }
    if (!e) return null;
    const c = e.lf >= 0.72 && e.profit > 0 ? 'green' : e.lf >= 0.5 || e.profit > 0 ? 'yellow' : 'red';
    const txt = c === 'green' ? 'Genug Nachfrage, die Route kann Gewinn bringen.' : c === 'yellow' ? (e.profit > 0 ? 'Knapp: kleiner Gewinn, wenig Spielraum.' : 'Mittlere Nachfrage: Mit kleinerem Flugzeug, weniger Flügen oder anderem Preis rechnen.') : 'Zu wenig Nachfrage für diesen Plan.';
    return { c, lf: e.lf, pax: e.pax * 2, profit: e.profit, type, txt };
  }

  // Wochen-Rückblick: die grössten Probleme mit Lösung, nach Geldwirkung pro Woche sortiert
  function weekProblems(s, res) {
    const out = [];
    for (const rt of s.routes) {
      const L = rt.last; if (!L || !L.seats) continue;
      const name = routeName(rt);
      const fare = (L.paxY + L.paxJ) ? L.rev / (L.paxY + L.paxJ) : 0;
      if (L.spill > 30 && L.lf > 0.9) out.push({ key: 'spill' + rt.id, sev: L.spill * fare * 0.4 > 150000 ? 3 : 2, val: L.spill * fare * 0.4, t: `${name} ausgebucht`, m: `${fmt(L.spill)} Passagiere abgewiesen. Mehr Flüge, ein grösseres Flugzeug oder höhere Preise bringen etwa ${money(L.spill * fare * 0.4)} pro Woche.`, btn: { a: 'route', id: rt.id, l: 'Route öffnen' } });
      else if (L.profit < -50000) {
        const lowLf = L.lf < 0.6, h = rt.hist || [], bad4 = h.length >= 4 && h.slice(-4).every(v => v < 0);
        out.push({ key: 'loss' + rt.id, sev: bad4 && L.profit < -250000 ? 3 : 2, val: -L.profit, t: `${name} verliert ${money(-L.profit)}`, m: lowLf ? `Nur ${Math.round(L.lf * 100)} % voll. Preis senken, kleineres Flugzeug oder weniger Flüge. Die Gründe stehen im Nachfrage-Trichter der Route.` : `Voll genug (${Math.round(L.lf * 100)} %), aber zu teuer betrieben oder zu billig verkauft. Preis erhöhen oder sparsameren Typ prüfen.`, btn: { a: 'route', id: rt.id, l: 'Trichter ansehen' } });
      }
    }
    const idle = s.fleet.filter(a => !isDown(s, a) && freeHours(s, a.id, null) > WEEK_H * 0.85);
    if (idle.length) {
      const c = idle.reduce((x, a) => x + (a.mode === 'lease' ? AC[a.type].lease * 1000 : AC[a.type].price * 1e6 * 0.0008), 0);
      out.push({ key: 'idle', sev: 2, val: c, t: `${idle.length} ${idle.length === 1 ? 'Flugzeug steht' : 'Flugzeuge stehen'} still`, m: `Kostet etwa ${money(c)} pro Woche ohne Ertrag. Einer Route zuteilen oder abgeben.`, btn: { a: 'go', v: 'fleet', l: 'Zur Flotte' } });
    }
    for (const k in STAFF) {
      const g = s.staff[k]; if (!g || !g.head) continue;
      const p = strikeRisk(g.sat);
      if (p > 0.04) out.push({ key: 'staff' + k, sev: p > 0.1 ? 3 : 2, val: p * (res ? res.revenue : 0) * 0.5, t: `Streikgefahr ${STAFF[k].name}`, m: `Zufriedenheit ${Math.round(g.sat)}, Streikrisiko ${Math.round(p * 100)} % pro Woche. Lohn erhöhen oder mehr Personal einstellen.`, btn: { a: 'go', v: 'staff', l: 'Zum Personal' } });
    }
    // Phase 6: Fracht
    const CL = s.cargo && s.cargo.last;
    if (CL && CL.B && CL.B.pen > 1000) out.push({ key: 'cgshort', sev: CL.B.pen > 150000 ? 3 : 2, val: CL.B.pen, t: `Fracht-Verträge nicht erfüllt`, m: `${fmt(CL.short)} t fehlen, Strafe ${money(CL.B.pen)}. Mehr Frachtraum auf der Strecke oder Vertrag kündigen.`, btn: { a: 'go', v: 'cargo', l: 'Zur Fracht' } });
    if (CL && CL.over > 1) out.push({ key: 'cgover', sev: 2, val: CL.hand * 0.3, t: 'Frachtterminal überlastet', m: `${fmt(CL.hubT)} t bei ${fmt(CL.cap)} t Kapazität: Abfertigung +40 %, mehr Schäden. Terminal ausbauen oder Frachtpreis erhöhen.`, btn: { a: 'go', v: 'cargo', l: 'Zur Fracht' } });
    const cgOpen = (s.cards || []).filter(c => c.kind === 'cg' && c.state === 'open');
    if (cgOpen.length) out.push({ key: 'cgcard' + cgOpen[0].id, sev: 2, val: cgOpen[0].t * (cgOpen[0].price || 1000), t: `Fracht: ${cgOpen.length} Entscheidung${cgOpen.length > 1 ? 'en' : ''} offen`, m: cgOpen[0].m, btn: { a: 'go', v: 'cargo', l: 'Entscheiden' } });
    if (s.cash < 0) out.push({ key: 'cash', sev: 3, val: -s.cash, t: 'Kasse im Minus', m: `${money(s.cash)}. Kredit aufnehmen oder Verlustrouten schliessen. Unter −50 Mio. nimmt die Bank automatisch einen zinslosen Kredit auf.`, btn: { a: 'go', v: 'money', l: 'Zu den Finanzen' } });
    return out.sort((p, q) => q.sev - p.sev || q.val - p.val).slice(0, FUN.probMax);
  }
  // Auto-Modus: nur anhalten, wenn ein ernstes Problem neu ist (gleiches Problem frühestens nach 13 Wochen wieder)
  function newSevere(s, probs) {
    s.probSeen = s.probSeen || {};
    const p = probs.find(x => x.sev >= 3 && !(s.probSeen[x.key] > s.week - FUN.reAlert));
    if (p) s.probSeen[p.key] = s.week;
    return p || null;
  }
