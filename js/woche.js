// Airlinespieli – Eine Woche simulieren (simulateWeek)
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Eine Woche simulieren ----------
  function simulateWeek(s) {
    syncModel(s);
    const r = rngFrom(s.week * 7919 + s.routes.length * 31 + Math.round(s.cash / 1e5));
    const week = s.week;
    const news = [];

    // Automatischer Einkauf zu Wochenbeginn
    if (s.auto.fuel && s.market.fuel <= s.auto.fuelMax) {
      const t = Math.max(0, Math.min(s.fuel.tank - s.fuel.stock, Math.floor((s.cash - 5e6) / s.market.fuel)));
      if (t >= 50) { A_.buyFuel(s, t); news.push({ t: 'info', m: `Automatisch ${fmt(t)} t Kerosin zu $${fmt(s.market.fuel)} gekauft.` }); }
    }
    if (s.auto.co2 && s.market.co2 <= s.auto.co2Max && s.last) {
      const t = Math.floor(Math.max(0, s.last.co2T * 4 - s.co2.stock));
      if (t >= 50 && t * s.market.co2 < s.cash - 5e6) { A_.buyCO2(s, t); news.push({ t: 'info', m: `Automatisch ${fmt(t)} t CO₂-Zertifikate zu $${fmt(s.market.co2)} gekauft.` }); }
    }

    // Ereignisse
    s.events = s.events.filter(e => e.until >= week);
    if (r() < 0.09) {
      const roll = r();
      const baseList = Object.keys(s.bases);
      const flying = baseList.filter(c => s.routes.some(x => x.a === c || x.b === c));
      if (roll < 0.22 && flying.length) { const b = flying[Math.floor(r() * flying.length)]; s.events.push({ type: 'strike', ap: b, until: week, m: `Streik der Bodenabfertigung in ${AP[b].city}: diese Woche nur 75 % der Flüge ab dort.` }); }
      else if (roll < 0.42) { s.market.fuel += 160; s.events.push({ type: 'fuel', until: week, m: 'Spannungen am Persischen Golf: Kerosinpreis springt nach oben.' }); }
      else if (roll < 0.55) { s.events.push({ type: 'ash', until: week, m: 'Vulkanasche über Europa: Flüge innerhalb Europas diese Woche nur zu 60 %.' }); }
      else if (roll < 0.85) {
        const pool = s.routes.length ? s.routes.map(x => x.b).concat(CODES.slice(0, 40)) : CODES;
        const ap = pool[Math.floor(r() * pool.length)];
        s.events.push({ type: 'boom', ap, until: week + 3, m: `Grossanlass in ${AP[ap].city}: 4 Wochen lang 40 % mehr Nachfrage.` });
      } else { s.market.co2 += 18; s.events.push({ type: 'co2', until: week, m: 'Die EU verschärft den Emissionshandel: CO₂-Preis steigt.' }); }
      news.push({ t: 'warn', m: s.events[s.events.length - 1].m });
    }
    // Bauprojekte
    for (const p of s.projects.slice()) if (s.week >= p.done) completeProject(s, p, news);
    // Politisches Risiko: Gebühren können steigen
    for (const code in s.infra) {
      const R = RULES[regionOf(code)];
      if (R.risk && r() < R.risk / 52 * 4) {
        const inf = s.infra[code]; inf.feeUp = Math.min(2, (inf.feeUp || 1) * 1.2); applyInfra(s);
        news.push({ t: 'bad', m: `Die Regierung erhöht in ${AP[code].city} die Flughafengebühren um 20 %.` });
      }
    }
    // Konkurrenz entdeckt deine neuen Flughäfen
    for (const code in s.ownAirports) {
      const o = s.ownAirports[code]; if (!o.done || r() > 0.03) continue;
      const pool = ['Lufthansa', 'Turkish Airlines', 'Emirates', 'easyJet', 'Qatar Airways', 'Wizz Air', 'Ryanair', 'Pegasus Airlines'];
      const who = pool[Math.floor(r() * pool.length)];
      const dests = CODES.filter(c => c !== code && !AP[c].custom && dist(code, c) > 500 && dist(code, c) < 6000).sort((x, y) => baseDemand(code, y) - baseDemand(code, x)).slice(0, 12);
      const dst = dests[Math.floor(r() * dests.length)];
      if (dst) { const k = pairKey(code, dst); if (!(s.compExtra[k] || []).includes(who)) { (s.compExtra[k] = s.compExtra[k] || []).push(who); s.cmpRev = (s.cmpRev || 0) + 1; news.push({ t: 'info', m: `${who} fliegt neu ab deinem Flughafen ${o.name} nach ${AP[dst].city}. Du verdienst an den Gebühren.` }); } }
    }
    // Allianzpartner eröffnen mit der Zeit Strecken von ihren Drehkreuzen zu deinen Basen
    if (s.alliance) {
      for (const m of allianceMembers(s)) for (const b in s.bases) {
        if (r() > 0.025) continue;
        const hubs = (HUB_OF[m] || []).filter(h => AP[h] && h !== b && dist(h, b) > 300 && dist(h, b) < 9000 && !carriersOn(s, h, b).includes(m));
        if (!hubs.length) continue;
        const h = hubs[Math.floor(r() * hubs.length)], k = pairKey(h, b);
        (s.compExtra[k] = s.compExtra[k] || []).push(m); s.cmpRev = (s.cmpRev || 0) + 1;
        cmpGet(s, h, b); compSlotChange(s, m, h, b, 7, null);
        news.push({ t: 'good', m: `Allianzpartner ${m} fliegt neu von ${AP[h].city} nach ${AP[b].city}. Das bringt dir Umsteiger.` });
      }
    }
    // Krisen
    rollCrises(s, r, news);
    // Wartung, Checks und Ausfälle
    let mntCost = 0;
    const down = new Set();
    const autoM = !!(s.auto && s.auto.mnt);
    // Nebensaison eines Flugzeugs: Durchschnitt der Saison auf seinen Routen
    const seasonOfAc = a => { const rs = s.routes.filter(x => x.alloc && x.alloc[a.id]); return rs.length ? rs.reduce((x, y) => x + seasonFactor(week, y.a, y.b), 0) / rs.length : 0.9; };
    const downType = {};
    for (const a of s.fleet) if (isDown(s, a) && a.mnt.until > s.week - 1) downType[a.type] = (downType[a.type] || 0) + 1;
    for (const a of s.fleet) {
      if (a.mnt && a.mnt.until < s.week) { news.push({ t: 'good', m: `${a.reg} ist zurück aus der Werft (${a.mnt.kind}).` }); a.mnt = null; }
      const ci = checkInfo(a);
      if (a.dDue == null) a.dDue = (Math.floor(a.age / 312) + 1) * 312;
      if (!a.mnt && a.bh >= ci.thr) {
        a.mnt = { kind: 'C-Check', until: s.week + ci.weeks - 1 }; mntCost += ci.cost; a.bh = 0; a.warned = false;
        news.push({ t: 'warn', m: `${a.reg} (${a.type}) muss in den C-Check: ${ci.weeks} Wochen am Boden, ${money(ci.cost)}.` });
      } else if (!a.mnt && a.age > 0 && a.age >= a.dDue) {
        a.mnt = { kind: 'D-Check', until: s.week + 4 }; mntCost += ci.dCost; a.dDue = a.age + 312; a.bh = 0; a.warned = false;
        news.push({ t: 'warn', m: `${a.reg} ist 6 Jahre im Dienst seit dem letzten Grosscheck: D-Check, 5 Wochen am Boden, ${money(ci.dCost)}. Der C-Check ist darin enthalten.` });
      } else if (!a.mnt && autoM) {
        // Automatische Wartung: Checks in eine ruhige Woche vorziehen, möglichst nie zwei Flugzeuge gleichen Typs gleichzeitig
        const low = seasonOfAc(a) < 0.97, sameDown = downType[a.type] || 0;
        const dSoon = a.dDue - a.age <= 10, cSoon = ci.left < ci.thr * 0.15, cUrgent = ci.left < ci.thr * 0.04;
        if (dSoon && (low || a.dDue - a.age <= 2) && (!sameDown || a.dDue - a.age <= 2) && s.cash > ci.dCost) {
          a.mnt = { kind: 'D-Check', until: s.week + 4, planned: true }; mntCost += ci.dCost * 0.9; a.dDue = a.age + 312; a.bh = 0; a.warned = false;
          downType[a.type] = sameDown + 1;
          news.push({ t: 'info', m: `Automatische Wartung: ${a.reg} geht in der ruhigen Zeit in den D-Check (5 Wochen, ${money(ci.dCost * 0.9)}, mit C-Check).` });
        } else if (cSoon && !dSoon && (low || cUrgent) && (!sameDown || cUrgent) && s.cash > ci.cost) {
          a.mnt = { kind: 'C-Check', until: s.week + ci.weeks - 1, planned: true }; mntCost += ci.cost * 0.9; a.bh = 0; a.warned = false;
          downType[a.type] = sameDown + 1;
          news.push({ t: 'info', m: `Automatische Wartung: ${a.reg} geht ${low ? 'in der Nebensaison' : 'rechtzeitig'} in den C-Check (${ci.weeks} Wochen, ${money(ci.cost * 0.9)}, 10 % günstiger als ungeplant).` });
        }
      } else if (!a.mnt && a.bh >= ci.thr * 0.85 && !a.warned) {
        a.warned = true; news.push({ t: 'info', m: `${a.reg}: C-Check in etwa ${fmt(ci.left)} Flugstunden fällig. Plane Ersatz oder ziehe den Check in die Nebensaison vor. Tipp: Unter Flotte gibt es die automatische Wartung.` });
      }
      if (!a.mnt) {
        const pFail = (0.004 + 0.0015 * ageY(a) + (s.staff.tech.sat < 50 ? 0.01 : 0)) * (autoM ? 0.75 : 1) * konzFx(s).fail;
        if (s.routes.some(x => x.alloc[a.id]) && r() < pFail) {
          a.mnt = { kind: 'Ausfall', until: s.week }; mntCost += AC[a.type].wide ? 400000 : 200000;
          news.push({ t: 'bad', m: `Technischer Ausfall: ${a.reg} steht diese Woche am Boden.` });
        }
      }
      if (isDown(s, a)) down.add(a.id);
    }
    // Automatische Wartung: freie Flugzeuge springen für Flugzeuge in der Werft ein
    const subs = {};
    if (autoM && down.size) {
      const freeH = {};
      for (const b of s.fleet) if (!down.has(b.id)) freeH[b.id] = freeHours(s, b.id, null);
      const ids = [...down].sort((x, y) => seatsOf(acById(s, y)).tot - seatsOf(acById(s, x)).tot);
      for (const id of ids) {
        const a = acById(s, id), rs = s.routes.filter(x => x.alloc && x.alloc[id]);
        if (!a || !rs.length) continue;
        const dmax = Math.max(...rs.map(x => dist(x.a, x.b)));
        let best = null, bestV = Infinity;
        for (const b of s.fleet) {
          if (down.has(b.id) || !!AC[b.type].freighter !== !!AC[a.type].freighter || AC[b.type].range < dmax || rs.some(x => !canFly(b.type, x.a, x.b))) continue;
          const need = rs.reduce((x, y) => x + y.alloc[id] * routeRt(s, y, b.type), 0);
          if (freeH[b.id] < need) continue;
          const v = Math.abs(seatsOf(b).tot - seatsOf(a).tot) + (b.type === a.type ? 0 : 40);
          if (v < bestV) { bestV = v; best = { b, need }; }
        }
        if (best) {
          subs[id] = best.b; freeH[best.b.id] -= best.need;
          if (a.subNote !== a.mnt.until) { a.subNote = a.mnt.until; news.push({ t: 'good', m: `Ersatz: ${best.b.reg} (${best.b.type}) fliegt die Routen von ${a.reg}, solange es in der Werft ist.` }); }
        }
      }
    }
    const strikeAt = s.events.filter(e => e.type === 'strike').map(e => e.ap);
    const ash = s.events.some(e => e.type === 'ash');

    // Personal einstellen oder abbauen, Streiks würfeln
    const need = staffNeed(s, s.last ? s.last.pax : 0);
    let hireCost = 0;
    for (const k in STAFF) {
      const g = s.staff[k], diff = need[k] - g.head;
      if (diff > 0) hireCost += diff * STAFF[k].hire;
      else if (diff < 0) {
        hireCost += -diff * STAFF[k].wage * g.wage / 52 * 8;
        const drop = Math.min(15, -diff / Math.max(1, g.head) * 60);
        if (drop > 2) news.push({ t: 'warn', m: `${-diff} Stellen im Bereich ${STAFF[k].name} abgebaut. Die Stimmung leidet.` });
        g.sat -= drop;
      }
      g.head = need[k];
    }
    let strikeCap = 1, mxStrike = 1;
    const strikes = [];
    for (const k in STAFF) {
      const g = s.staff[k];
      if (g.head > 0 && r() < strikeRisk(g.sat)) {
        strikes.push(k);
        if (k === 'pil' || k === 'cab') strikeCap *= 0.5; else if (k === 'gnd') strikeCap *= 0.75; else if (k === 'tech') { mxStrike = 1.8; strikeCap *= 0.85; } else strikeCap *= 0.95;
        news.push({ t: 'bad', m: `Streik im Bereich ${STAFF[k].name} (Zufriedenheit ${Math.round(g.sat)}). Diese Woche fällt ein Teil der Flüge aus.` });
      }
    }
    s.strikesNow = strikes;
    const fx = staffFx(s);

    // Kapazität pro Route und Richtung
    const ctx = netCtx(s, null);
    const cache = {};
    const legs = {};
    for (const rt of s.routes) {
      const L = routeLegs(s, rt, down, subs);
      let f = strikeCap * crisisCap(s, rt);
      if (strikeAt.includes(rt.a) || strikeAt.includes(rt.b)) f *= 0.75;
      if (ash && ETS.has(AP[rt.a].cc) && ETS.has(AP[rt.b].cc)) f *= 0.6;
      const ob = overbook(s, rt.a, rt.b);
      legs[rt.id] = { L, f, ob, cap0: { F: L.cap.F * f, J: L.cap.J * f, W: L.cap.W * f, Y: L.cap.Y * f }, cap: { F: L.cap.F * f * ob.k, J: L.cap.J * f * ob.k, W: L.cap.W * f * ob.k, Y: L.cap.Y * f * ob.k }, req: {} };
    }
    const reqAdd = (rt, x, cls, p) => { const g = legs[rt.id], k = x + cls; g.req[k] = (g.req[k] || 0) + p; };

    // Nachfrage über alle Städtepaare im eigenen Netz (jede Richtung einzeln)
    const flows = [], homeSt = {}, rs = {}, cannTmp = {};
    const multi = multiBrand(s), jvOn = !!(s.jv && s.jv.length), jvAcc = {};
    if (multi) for (const rt of s.routes) cannTmp[rt.id] = {};
    const stat = {};
    const pairs = [];
    for (const x of ctx.nodes) for (const y of ctx.nodes) if (x !== y) pairs.push([x, y, CLS]);
    for (const [x, y] of feedPairs(s, ctx, ctx.routes)) pairs.push([x, y, ['Y', 'J']]);
    const allyF = allyFactor(s).f;
    for (const [x, y, classes] of pairs) {
      for (const cls of classes) {
        const o = options(s, x, y, cls, ctx, cache);
        if (!o.some(q => q.who === 'me')) continue;
        const T = travellers(s, x, y, cls, o, week);
        const { dem } = distribute(T, o, profile(x, y, cls), cls);
        if (multi) cannibOf(o, T, cannTmp);
        if (jvOn) jvCollect(s, jvAcc, x, y, cls, o, dem);
        if (s.bases[x]) { const h = (homeSt[x] = homeSt[x] || { T: 0, mine: 0 }); h.T += T; o.forEach((q, i) => { if (q.who === 'me') h.mine += dem[i]; }); }
        o.forEach((opt, i) => {
          if (opt.who === 'me') {
            const acc = (cls === 'F' || cls === 'J') ? {} : null, lm = luxFare(x, y, opt.hub, cls, acc), f0 = refFare(x, y, cls) * opt.idx;
            const pax = opt.partner ? dem[i] * allyF : dem[i]; // Nachtrag 4 G: Zubringer aus dem ganzen Partnernetz
            const fl = { x, y, cls, pax, share: T ? dem[i] / T : 0, opt, fare: f0 * lm, f0, acc, T };
            flows.push(fl);
            opt.legs.forEach((rt, j) => reqAdd(rt, (opt.partner ? 'p:' : '') + opt.dirs[j], cls, pax));
          } else if (opt.name && cls === 'Y') {
            const k = pairKey(x, y), st = (stat[k] = stat[k] || {}), c = (st[opt.name] = st[opt.name] || { dem: 0, cap: 0 });
            c.dem += dem[i]; c.cap += opt.cap;
          }
        });
      }
    }
    // Wer keinen Platz bekommt, fliegt mit der Konkurrenz
    // Eigene Passagiere zuerst, Zubringer der Partner bekommen die restlichen Plätze
    // Nachtrag 4 G: Partner bekommen ausserdem ein Kontingent (allyQ der Sitze). Auf vollen Flügen verdrängen sie dort eigene Gäste.
    const allyQ = s.alliance ? Math.min(ALLY.qMax, ALLY.q0 + ALLY.qPer * Math.min(allyFactor(s).P, ALLY.maxPartner)) : 0;
    const scale = (rt, x, cls, partner) => {
      const g = legs[rt.id], req = g.req[x + cls] || 0, cap = g.cap[cls], preq = g.req['p:' + x + cls] || 0;
      const pUse = Math.min(preq, Math.max(cap - req, cap * allyQ, 0));
      if (!partner) { const c2 = cap - pUse; return req > c2 ? Math.max(0, c2) / req : 1; }
      return preq > pUse ? pUse / preq : 1;
    };
    for (const rt of s.routes) rs[rt.id] = { cx: {}, pax: { F: 0, J: 0, W: 0, Y: 0 }, local: 0, transit: 0, feed: 0, rev: 0, spill: 0, shareY: 0, shareN: 0, mkt: 0, trav: 0, want: 0, wantT: 0, spillL: 0 };
    let totalPax = 0, transitPax = 0, feedPax = 0;
    const tixCls = { F: 0, J: 0, W: 0, Y: 0 }; // Nachtrag 6: Ticketumsatz je Klasse (für die Erfolgsrechnung)
    const luxUp = {}, luxSt = { base: {}, prem: 0 };
    for (const fl of flows) {
      const o = fl.opt;
      const scs = o.legs.map((rt, j) => scale(rt, o.dirs[j], fl.cls, !!o.partner));
      const sc = Math.min(...scs);
      const p = fl.pax * sc;
      // Premium-Luxus: Mehrerlös pro Projekt und Nutzung der Basen (für Auslastung von Lounge, Mall usw.)
      if (fl.acc) for (const id in fl.acc) luxUp[id] = (luxUp[id] || 0) + p * fl.f0 * fl.acc[id];
      {
        const bs = luxSt.base, prem = fl.cls === 'F' || fl.cls === 'J', g = c => (bs[c] = bs[c] || { pO: 0, pD: 0, pH: 0, aO: 0, aH: 0, yO: 0 });
        if (s.bases[fl.x]) { const b = g(fl.x); b.aO += p; if (prem) b.pO += p; if (fl.cls === 'Y') b.yO += p; }
        if (s.bases[fl.y] && prem) g(fl.y).pD += p;
        if (o.hub && s.bases[o.hub]) { const b = g(o.hub); b.aH += p; if (prem) b.pH += p; }
        if (prem) luxSt.prem += p * o.legs.length;
      }
      // Abgewiesen zählt nur auf dem Abschnitt, der wirklich voll ist
      const neck = scs.indexOf(sc);
      totalPax += p;
      if (o.stops === 0) {
        const q = rs[o.route.id];
        q.pax[fl.cls] += p; q.local += p; q.rev += p * fl.fare; q.spill += fl.pax - p; tixCls[fl.cls] += p * fl.fare;
        // Nachfrage-Trichter: Markt, Reisende zum Preis, wählen dich (vor dem Engpass)
        q.mkt += baseDemand(fl.x, fl.y) * classShares(fl.x, fl.y)[fl.cls] * seasonFactor(week, fl.x, fl.y); q.trav += fl.T; q.want += fl.pax; q.spillL += fl.pax - p;
        if (fl.cls === 'Y') { q.shareY += fl.share; q.shareN++; }
      } else if (o.partner) {
        transitPax += p; feedPax += p;
        const q = rs[o.legs[0].id];
        q.pax[fl.cls] += p; q.transit += p; q.feed += p; q.rev += p * fl.fare * o.mineD / (o.d1 + o.d2); tixCls[fl.cls] += p * fl.fare * o.mineD / (o.d1 + o.d2); if (sc < 1) q.spill += fl.pax - p; q.wantT += fl.pax;
      } else {
        transitPax += p;
        const tot = o.d1 + o.d2;
        o.legs.forEach((rt, j) => {
          const q = rs[rt.id], dd = j === 0 ? o.d1 : o.d2;
          q.pax[fl.cls] += p; q.transit += p; q.rev += p * fl.fare * dd / tot; tixCls[fl.cls] += p * fl.fare * dd / tot; if (j === neck && sc < 1) q.spill += fl.pax - p; q.wantT += fl.pax;
          const ck = fl.x + '>' + fl.y, cc = q.cx[ck] || (q.cx[ck] = { x: fl.x, y: fl.y, h: o.hub, w: o.wait, p: 0 }); cc.p += p; // Nachtrag 5 B
        });
      }
    }
    const apIncome = airportIncome(s);

    // Auslastung der Konkurrenz speichern
    s.cmpStat = {};
    for (const k in stat) { s.cmpStat[k] = {}; for (const n in stat[k]) s.cmpStat[k][n] = { lf: stat[k][n].cap ? Math.min(1, stat[k][n].dem / stat[k][n].cap) : 0 }; }

    // Kosten
    let fuelT = 0, co2T = 0;
    const SR = salesRate(s); // vertrieb.js: 4 % ohne Eingriff
    const cost = { fuel: 0, co2: 0, staff: 0, hire: 0, crew: 0, mx: 0, airport: 0, pax: 0, lease: 0, overhead: 0, sales: 0, own: 0 };
    const routeCost = {};
    let cargoRev = 0, cargoT = 0, ancRev = 0, wifiCost = 0, milesCost = 0; const cgList = [];
    const ancBy = {}, ancN = {};
    const wifiOn = !!ancOf(s, 'wifi');
    cost.service = 0;
    cost.rm = rmOf(s).cost; cost.denied = 0;
    let deniedAll = 0;
    for (const rt of s.routes) {
      const g = legs[rt.id], L = g.L, mR = mOfR(rt);
      // Revenue Management: mehr Ertrag auf vollen Flügen; Überbuchung: Entschädigung für Abgewiesene
      {
        const q0 = rs[rt.id], seat0 = 2 * (g.cap0.F + g.cap0.J + g.cap0.W + g.cap0.Y);
        const p0 = q0.pax.F + q0.pax.J + q0.pax.W + q0.pax.Y, lf0 = seat0 ? p0 / seat0 : 0;
        q0.rev *= rmMult(s, lf0) * mR.yld;
        q0.denied = g.ob.den && lf0 > 0.97 ? seat0 * g.ob.den : 0;
        q0.deniedCost = q0.denied * g.ob.comp; cost.denied += q0.deniedCost; deniedAll += q0.denied;
        const mxc = mxApply(s, rt, q0, seat0); if (mxc) cost.aktion = (cost.aktion || 0) + mxc; // flugplan.js: Massnahmen
      }
      let fT = 0, crew = 0, mx = 0, apf = 0, seatKm = 0, wf = 0;
      const fuelX = s.crises.some(c => c.type === 'airspace' && c.until >= week) && L.d > 3000 ? 1.08 : 1;
      for (const part of L.parts) {
        const t = AC[part.ac.type];
        const flights = 2 * part.f * g.f;
        const bh = flights * blockHours(part.ac.type, L.d);
        part.ac.bh = (part.ac.bh || 0) + bh;
        const ay = ageY(part.ac);
        if (wifiOn && !t.freighter) wf += WIFI_BH * bh;
        fT += t.burn * bh * (1 + 0.006 * ay) * fuelX; crew += t.crew * 0.25 * bh * mCrew(mR, t); mx += t.mx * bh * fx.mxMult * mxStrike * (1 + 0.03 * ay);
        apf += part.f * g.f * (fee(rt.a, t.units || 250) + fee(rt.b, t.units || 250)) * mR.fee;
        const st = seatsOf(part.ac); seatKm += flights * st.tot * L.d;
      }
      const q = rs[rt.id];
      q.paxY = q.pax.Y; q.paxJ = q.pax.F + q.pax.J + q.pax.W;
      // Fracht in beide Richtungen
      const cg = cgRoute(s, rt, routeCargoCap(s, rt, down, subs) * g.f, routeFrCap(s, rt, down, subs) * g.f, rt.freq * g.f, true); // fracht.js
      cgList.push({ rt, c: cg });
      q.cargo = { t: cg.t, rev: cg.rev, cap: cg.cap, D: cg.D, hand: Math.round(cg.hand), ab: cg.ab, ba: cg.ba };
      q.rev += q.cargo.rev; cargoRev += q.cargo.rev; cargoT += q.cargo.t;
      // Bordservice
      let svc = 0; for (const c of CLS) svc += q.pax[c] * svcCost(s, c);
      // Zusatzverkäufe
      let anc = 0, mi = 0;
      for (const c of CLS) { if (!q.pax[c]) continue; const ap = mR === CURM ? ancPax(s, rt.a, rt.b, c) : withM(mR, () => ancPax(s, rt.a, rt.b, c)); anc += q.pax[c] * ap.rev; mi += q.pax[c] * ap.miles; for (const k in ap.by) { ancBy[k] = (ancBy[k] || 0) + q.pax[c] * ap.by[k]; ancN[k] = (ancN[k] || 0) + q.pax[c] * ap.take[k]; } }
      const up = ancUpgrade(s, rt.a, rt.b, q.pax.Y, q.pax.J, 2 * g.cap.J);
      if (up.n || up.lost) { anc += up.rev; ancBy.upg = (ancBy.upg || 0) + up.rev; ancN.upg = (ancN.upg || 0) + up.n; }
      q.anc = anc; q.rev += anc; ancRev += anc; milesCost += mi; q.miles = mi;
      const paxc = (q.paxY + q.paxJ) * 4 + q.cargo.hand + svc;
      cost.service += svc;
      const c2 = ETS.has(AP[rt.a].cc) && ETS.has(AP[rt.b].cc) ? fT * 3.16 : 0;
      fuelT += fT; co2T += c2;
      routeCost[rt.id] = { fT, c2, crew, mx, apf, paxc, seatKm, sales: q.rev * 0.04, wf, den: q.deniedCost || 0, mi: q.miles || 0 };
      wifiCost += wf;
      cost.crew += crew; cost.mx += mx; cost.airport += apf; cost.pax += paxc - svc; cost.sales += q.rev * SR;
    }
    let revenue = 0;
    for (const id in rs) revenue += rs[id].rev;
    const fromStock = Math.min(fuelT, s.fuel.stock);
    const fuelCost = fromStock * s.fuel.avg + (fuelT - fromStock) * s.market.fuel * 1.12;
    let stockPaid = fromStock * s.fuel.avg; // Nachtrag 6: Lager ist schon bezahlt (Kosten ja, Kasse nicht nochmals)
    s.fuel.stock -= fromStock;
    const co2Stock = Math.min(co2T, s.co2.stock);
    const co2Cost = co2Stock * s.co2.avg + (co2T - co2Stock) * s.market.co2 * 1.12;
    stockPaid += co2Stock * s.co2.avg;
    s.co2.stock -= co2Stock;
    cost.fuel = fuelCost; cost.co2 = co2Cost;
    const shortF = fuelT - fromStock, shortC = co2T - co2Stock;
    if (shortF > 1 || shortC > 1) {
      const parts = [];
      if (shortF > 1) parts.push(`${fmt(shortF)} t Kerosin`);
      if (shortC > 1) parts.push(`${fmt(shortC)} t CO₂-Zertifikate`);
      news.push({ t: 'warn', m: `Lager leer: ${parts.join(' und ')} teuer nachgekauft (+12 %).${s.auto.fuel ? '' : ' Tipp: Automatischen Einkauf im Markt einschalten.'}` });
    }
    const fuelPrice = fuelT ? fuelCost / fuelT : 0, co2Price = co2T ? co2Cost / co2T : 0;
    let planPaid = 0;
    for (const ac of s.fleet) {
      const t = AC[ac.type];
      if (ac.mode === 'lease') cost.lease += t.lease * 1000;
      else cost.own += t.price * 1e6 * 0.0008;
      if (ac.plan) {
        const pay = Math.min(ac.plan.left, ac.plan.weekly);
        ac.plan.left -= pay; planPaid += pay;
        if (ac.plan.left < 1) { ac.plan = null; news.push({ t: 'good', m: `${ac.reg} ist vollständig abbezahlt.` }); }
      }
      ac.age++;
    }
    cost.checks = mntCost;
    cost.wifi = wifiCost;
    // Premium-Luxus-Projekte
    s.luxStats = luxSt;
    const luxRes = luxWeek(s, news, luxUp);
    cost.lux = luxRes.cost;
    const luxRev = luxRes.rev;
    const hubRes = hubWeek(s, luxSt, news);
    cost.hub = hubRes.cost;
    cost.home = homeWeek(s, homeSt);
    const hubRev = hubRes.rev;
    // Reiseveranstalter und Vielfliegerprogramm
    cost.tour = s.tour && s.tour.on ? 80000 : 0;
    let ffpRev = 0;
    cost.ffp = 0;
    if (s.ffp && s.ffp.on) {
      const F = s.ffp;
      F.members = (F.members || 0) * 0.988 + totalPax * 0.06 * (F.card ? 1.3 : 1);
      cost.ffp = 150000 + milesCost;
      if (F.card) ffpRev = F.members * 1.3; // Banken kaufen Meilen für ihre Kreditkarten-Kunden
    } else if (s.ffp && s.ffp.members) s.ffp.members *= 0.97;
    // Marketing und Sponsoring
    cost.marketing = 0;
    for (const c of s.campaigns) if (c.until >= week) cost.marketing += CAMP[c.lvl].cost;
    const codes = new Set([...Object.keys(s.awareness), ...s.campaigns.map(c => c.code)]);
    for (const code of codes) {
      const c = s.campaigns.find(x => x.code === code && x.until >= week);
      const tgt = c ? CAMP[c.lvl].u : 0, cur = s.awareness[code] || 0;
      s.awareness[code] = cur + (tgt - cur) * (tgt > cur ? 0.35 : 0.12);
      if (s.awareness[code] < 0.005 && !c) delete s.awareness[code];
    }
    for (const c of s.campaigns.filter(x => x.until === week)) news.push({ t: 'info', m: `Werbekampagne in ${AP[c.code].city} beendet. Die Wirkung lässt in den nächsten Wochen nach.` });
    s.campaigns = s.campaigns.filter(c => c.until > week);
    cost.sponsoring = activeSponsors(s).reduce((x, y) => x + y.cost / 52, 0);
    for (const sp of (s.sponsors || []).filter(x => x.until === week)) news.push({ t: 'info', m: `Sponsoring-Vertrag ${SPON[sp.id].name} läuft aus. Verlängere ihn im Bereich Marketing.` });
    cost.overhead = overheadW(s);
    cost.staff = staffCost(s);
    cost.hire = hireCost;
    // Unterhalt der Ausbauten und eigenen Flughäfen
    let invested = 0;
    for (const code in s.infra) for (const k in MODULES) { const l = s.infra[code][k] || 0; if (l) invested += MODULES[k].cost * l * sizeOf(code); }
    for (const code in s.ownAirports) if (s.ownAirports[code].done) invested += 1.2e9 * sizeOf(s.ownAirports[code].of);
    cost.infra = invested * 0.0004;
    cost.alliance = s.alliance ? (s.alliance.id === 'own' ? 50000 + 15000 * s.alliance.members.length : 30000 + revenue * 0.004) : 0;
    bxCosts(s, cost, rs); // boerse.js: Kerosin-Termingeschäfte, Währungseffekt
    const vtFix = vtFixed(s); if (vtFix) cost.vertrieb = vtFix; // App und Website
    const ptl = portalWeek(s, news); if (ptl.cost) cost.portal = ptl.cost; // portal.js: Reiseportal
    const portalRev = ptl.rev;
    const tox = tourWeek(s, news); if (tox.cost) cost.tourx = tox.cost; if (tox.corpCost) cost.corpx = tox.corpCost; // veranstalter.js
    const tourRev = tox.rev, corpRev = tox.corpRev;
    mxTick(s, news); // flugplan.js: Massnahmen laufen aus
    fpTick(s, news); // flugplan.js: Saisonwechsel und Zusatzflüge für die nächste Woche
    const cgw = cargoWeek(s, news, cgList); if (cgw.cost) cost.cargo = cgw.cost; // fracht.js: Verträge, Terminal, Schäden, Karten
    const cgRev = cgw.rev;
    // Phase 5 und 8: Flughafen-Betreiber, Hotelkette, Technik/Leasing/Boden/Meilen; Anfragen-Manager, feindliche Übernahmen, Konzernsitz
    const apw = airportsWeek(s, news); if (apw.cost) cost.apo = apw.cost;
    const htw = hotelsWeek(s, news); if (htw.cost) cost.htl = htw.cost;
    const txw = tochterWeek(s, news); if (txw.mro.cost) cost.mro = txw.mro.cost; if (txw.lsg.cost) cost.lsg = txw.lsg.cost; if (txw.gnd.cost) cost.gnd = txw.gnd.cost; if (txw.loy.cost) cost.loy = txw.loy.cost;
    const rqm = reqManager(s, news); if (rqm) cost.reqm = rqm;
    const hbc = hostileWeek(s, news); if (hbc) cost.hostile = hbc;
    const kxRev = apw.rev + htw.rev + txw.mro.rev + txw.lsg.rev + txw.gnd.rev + txw.loy.rev;
    const subsidy = s.rules && s.rules.subsidy && week <= (s.rules.subsidyUntil || 0) ? s.rules.subsidy : 0;
    { const pre = revenue + apIncome + ffpRev + subsidy + luxRev + hubRev + portalRev + tourRev + corpRev + cgRev + kxRev - Object.values(cost).reduce((x, y) => x + y, 0);
      const sz = sitzWeek(s, news, pre, txw.lsg.rev - txw.lsg.cost); if (sz.staff) cost.sitz = sz.staff; if (sz.tax) cost.tax = sz.tax; }
    cost.ceo = privCost(s); cxWeek(s, cost, revenue, news); // privat.js: Gehalt Marwen, C-Level
    // Konzern: Töchter, Chefs, Verrechnung (ohne Eingriff des Spielers beide Werte 0)
    // Joint Venture: eigene Sitze im Korridor (beide Richtungen) für den Erlös-Pool
    let jvMyCap = 0;
    if (jvOn) for (const rt of s.routes) if (s.jv.some(j => inCorridor(s, j, rt.a, rt.b))) { const g = legs[rt.id]; jvMyCap += 2 * (g.cap0.F + g.cap0.J + g.cap0.W + g.cap0.Y); }
    const kzW = konzernWeek(s, { jv: jvAcc, jvMyCap, cost, ancBy, ffpRev, luxRev, hubRev, apIncome, portalRev, tourRev, cargoRev: cargoRev + cgRev, cargoHand: cgw.hand, kx: { apo: apw, htl: htw, tx: txw }, groupRev: revenue + apIncome + ffpRev + subsidy + luxRev + hubRev + portalRev + tourRev + corpRev + cgRev + kxRev, groupCost: Object.values(cost).reduce((x, y) => x + y, 0) }, news);
    if (kzW.cost) cost.konzern = kzW.cost;
    const totalCost = Object.values(cost).reduce((x, y) => x + y, 0);
    const profit = revenue + apIncome + ffpRev + subsidy + luxRev + hubRev + portalRev + tourRev + corpRev + cgRev + kxRev + kzW.rev - totalCost;
    // Schutz: ungültige Zahlen dürfen den Spielstand nie beschädigen
    if (!Number.isFinite(profit)) {
      s.log.unshift({ w: week, t: 'bad', m: 'Rechenfehler in dieser Woche: Ergebnis ungültig, Kasse bleibt unverändert. Bitte melde das.' });
      s.week++;
      return { week, profit: 0, revenue: 0, totalCost: 0, pax: 0, transit: 0, lf: 0, cost: {}, news: [], top: [], error: true };
    }
    const debtPaid = loanRate(s);
    s.debt = Math.max(0, (s.debt || 0) - debtPaid);
    s.cash += profit - planPaid - debtPaid + stockPaid; // Raten sind Tilgung, kein Aufwand; Lager-Verbrauch wurde beim Einkauf bezahlt
    // Dividende an die Aktionäre (nach Börsengang)
    let dividend = 0;
    if (s.ipo && profit > 0 && s.ipo.payout > 0) { dividend = profit * s.ipo.payout * s.ipo.outside / s.ipo.shares; s.cash -= dividend; }
    privWeek(s, profit, news); // privat.js: Gehalt und Dividende aufs Privatkonto

    // Ergebnisse pro Route
    let seatsAll = 0, paxKmAll = 0, seatKmAll = 0;
    for (const rt of s.routes) {
      const q = rs[rt.id], c = routeCost[rt.id], g = legs[rt.id];
      const seats = 2 * (g.cap0.F + g.cap0.J + g.cap0.W + g.cap0.Y);
      const lf = seats ? (q.paxY + q.paxJ) / seats : (q.cargo && q.cargo.cap ? q.cargo.t / q.cargo.cap : 0);
      // Fixkosten: Personal und Verwaltung nach Flugstunden, Flugzeuge voll auf die Routen, die sie fliegen
      let acFixed = 0;
      for (const id in (rt.alloc || {})) {
        const q = acById(s, id); if (!q) continue;
        const mine = rt.alloc[id] * routeRt(s, rt, q.type), all = usedHours(s, q.id, null);
        const t = AC[q.type];
        acFixed += (q.mode === 'lease' ? t.lease * 1000 : t.price * 1e6 * 0.0008) * (all ? mine / all : 0);
      }
      const shareOverhead = (cost.overhead + cost.staff + cost.hire + (cost.rm || 0)) * routeHourShare(s, rt) + acFixed;
      const rcost = c.fT * fuelPrice + c.c2 * co2Price + c.crew + c.mx + c.apf + c.paxc + c.sales + (c.wf || 0) + (c.den || 0) + (c.mi || 0) + shareOverhead;
      const cxTop = Object.values(q.cx).sort((u, v) => v.p - u.p).slice(0, 12).map(c => ({ x: c.x, y: c.y, h: c.h, w: Math.round(c.w * 100) / 100, p: Math.round(c.p) })).filter(c => c.p >= 1);
      rt.last = { cx: cxTop, denied: q.denied || 0, anc: q.anc || 0, cargo: q.cargo, mx: q.mxL, paxY: q.paxY, paxJ: q.paxJ, byCls: q.pax, feed: q.feed, local: q.local, transit: q.transit, spill: q.spill, rev: q.rev, cost: rcost, profit: q.rev - rcost, lf, seats, shareY: q.shareN ? q.shareY / q.shareN : 0, fuel: c.fT, co2: c.c2, mkt: q.mkt, trav: q.trav, want: q.want, wantT: q.wantT, spillL: q.spillL, fx: g.f };
      if (multi && cannTmp[rt.id] && cannTmp[rt.id].cannib > 0.5) rt.last.cannib = cannTmp[rt.id].cannib;
      rt.hist.push(Math.round(q.rev - rcost)); if (rt.hist.length > 26) rt.hist.shift();
      seatsAll += seats; seatKmAll += c.seatKm * g.f; paxKmAll += (q.paxY + q.paxJ) * g.L.d;
    }

    // Konkurrenz reagiert, Airline für Airline (pro Strecke einmal, auch wenn mehrere eigene Marken sie fliegen)
    const pairSh = {}, pairDone = new Set();
    if (multi) for (const rt of s.routes) { const k = pairKey(rt.a, rt.b); pairSh[k] = (pairSh[k] || 0) + rt.last.shareY; }
    for (const rt of s.routes) {
      const k = pairKey(rt.a, rt.b), cm = cmpGet(s, rt.a, rt.b), st = s.cmpStat[k] || {};
      if (multi) { if (pairDone.has(k)) continue; pairDone.add(k); }
      const sh = multi ? pairSh[k] : rt.last.shareY;
      for (const n in cm) {
        const c = cm[n], lf = st[n] ? st[n].lf : 0.8;
        if (isPartner(s, n) || isAllied(s, n) || jvPartner(s, n)) { c.pf += (c.pf0 - c.pf) * 0.2; continue; }
        // Heimat-Airlines verteidigen ihr Drehkreuz hart
        if (c.hub && sh > 0.25 && c.f < c.f0 * 3 && r() < 0.15) {
          c.f += 7; c.pf = Math.max(c.pf0 * 0.88, c.pf - 0.02);
          compSlotChange(s, n, rt.a, rt.b, 7, null);
          news.push({ t: 'bad', m: `${n} verteidigt ihr Drehkreuz: ${routeName(rt)} jetzt ${c.f}× pro Woche und billiger.` });
          continue;
        }
        // Billigairlines unterbieten deinen Economy-Preis
        if ((c.type === 'lcc') && rt.last.lf > 0.8 && c.pf > Math.max(0.6, priceOf(rt, 'Y') * 0.88) && r() < 0.25) {
          c.pf = Math.max(0.6, Math.min(c.pf, priceOf(rt, 'Y') * 0.88));
          news.push({ t: 'warn', m: `${n} unterbietet dich auf ${routeName(rt)}.` });
        }
        if (sh > 0.25) {
          if (c.type === 'lcc' || c.type === 'leisure') {
            const nv = Math.max(c.pf0 * 0.8, c.pf - 0.02);
            if (c.pf - nv > 0.001 && r() < 0.35) news.push({ t: 'warn', m: `${n} senkt auf ${routeName(rt)} die Preise, um dir Passagiere abzujagen.` });
            c.pf = nv;
          } else if (lf > 0.75 && c.f < c.f0 * 2 && r() < 0.08) {
            c.f += 7;
            compSlotChange(s, n, rt.a, rt.b, 7, null);
            news.push({ t: 'bad', m: `${n} stockt auf ${routeName(rt)} auf ${c.f} Flüge pro Woche auf. Die Slots dort werden knapper.` });
          } else if (lf < 0.7) c.pf = Math.max(c.pf0 * 0.85, c.pf - 0.01);
        } else if (sh < 0.1) {
          c.pf += (c.pf0 - c.pf) * 0.15;
          if (c.f > c.f0) c.f = Math.max(c.f0, c.f - 7);
        }
        // Dauerhaft leere Flüge: die Airline zieht sich zurück (nicht auf ihrer Heimatbasis)
        c.low = lf < 0.45 ? c.low + 1 : 0;
        if (c.low >= 6 && !c.hub) {
          if (c.f > 7) { c.f -= 7; c.low = 0; news.push({ t: 'good', m: `${n} reduziert ${routeName(rt)} auf ${c.f} Flüge pro Woche. Deine Konkurrenz wirkt.` }); compSlotChange(s, n, rt.a, rt.b, -7, news); }
          else {
            (s.cmpOut[k] = s.cmpOut[k] || []).push(n); const fOld = c.f; delete cm[n]; compSlotChange(s, n, rt.a, rt.b, -fOld, news);
            news.push({ t: 'good', m: `${n} stellt die Strecke ${routeName(rt)} ein. Du hast sie verdrängt.` });
          }
        }
      }
      // Neue Konkurrenz bei sehr profitablen, vollen Routen
      const n0 = Object.keys(cm).length;
      const monopoly = n0 === 0 && s.week - (rt.opened || 0) >= 8 && rt.last.profit > 0;
      const attack = (rt.last.lf > 0.85 && rt.last.profit > 0) || rt.last.profit > 60000 || monopoly;
      if (attack && n0 < 7 && r() < (monopoly ? 0.05 : 0.04)) {
        const cands = entrantPool(s, rt.a, rt.b, cm);
        const who = cands[Math.floor(r() * cands.length)];
        if (who) {
          (s.compExtra[k] = s.compExtra[k] || []).push(who);
          cmpGet(s, rt.a, rt.b);
          compSlotChange(s, who, rt.a, rt.b, 7, null);
          news.push({ t: 'bad', m: `${who} steigt neu auf ${routeName(rt)} ein.${monopoly ? ' Dein Monopol dort war zu verlockend.' : ' Deine Gewinne haben Konkurrenz angelockt.'}` });
        }
      }
    }

    // Slots: wer sie nicht nutzt, verliert sie (nicht an deinen Basen)
    for (const c in s.slots) {
      if (s.bases[c]) continue;
      for (const w of WIN_KEYS) {
        const own = s.slots[c][w] || 0; if (!own) continue;
        const used = slotsUsedWin(s, c, w, null), key = c + w;
        s.slotIdle[key] = used < own * 0.8 ? (s.slotIdle[key] || 0) + 1 : 0;
        if (s.slotIdle[key] === 6) news.push({ t: 'warn', m: `Slots ${WIN[w]} in ${AP[c].city}: nur ${used} von ${own} genutzt. In 2 Wochen verfällt ein Teil.` });
        if (s.slotIdle[key] >= 8) {
          const lose = Math.ceil((own - used) / 2);
          s.slots[c][w] -= lose; s.slotIdle[key] = 0;
          news.push({ t: 'bad', m: `${lose} ungenutzte Slots ${WIN[w]} in ${AP[c].city} verfallen (Use it or lose it).` });
        }
      }
    }

    // Ruf
    const avgPY = s.routes.length ? s.routes.reduce((x, y) => x + y.pY, 0) / s.routes.length : 1;
    const avgLF = seatsAll ? totalPax / seatsAll : 0;
    const target = clamp(55 + 30 * (1 - avgPY) + (avgLF > 0.97 ? -5 : 0) + Math.min(s.routes.length, 20) * 0.5, 15, 90);
    const extraRep = activeSponsors(s).reduce((x, y) => x + y.rep, 0) + CLS.reduce((x, c) => x + SERVICE[s.service[c] || 'std'].rep, 0) / 2 + ancRep(s) + mAvg(s, 'rep') + (s.lux ? (s.lux.prestige || 0) / 20 : 0);
    const denRep = totalPax ? Math.min(8, 40 * deniedAll / totalPax) : 0;
    s.rep += (clamp(target - denRep + extraRep + 20 * (fx.service - 0.55) + 10 * (fx.punct - 0.55), 10, 95) - s.rep) * 0.08;

    // Zufriedenheit des Personals
    for (const k in STAFF) {
      const g = s.staff[k];
      g.target = clamp(55 + 90 * (g.wage - 1) + (s.rep - 50) * 0.1 + (profit > 0 ? 3 : -3) + (strikes.includes(k) ? 6 : 0), 5, 98);
      g.sat = clamp(g.sat + (g.target - g.sat) * 0.15, 0, 100);
    }

    // Märkte
    const mf = s.crises.some(c => c.type === 'oil' && c.until >= week) ? 1150 : 780, prevFuel = s.market.fuel;
    s.market.fuel = clamp(s.market.fuel + 0.12 * (mf - s.market.fuel) + gauss(r) * 30, 450, 1400);
    s.market.co2 = clamp(s.market.co2 + 0.1 * (85 - s.market.co2) + gauss(r) * 3.5, 40, 160);
    s.market.fuelHist.push(Math.round(s.market.fuel)); if (s.market.fuelHist.length > 52) s.market.fuelHist.shift();
    s.market.co2Hist.push(Math.round(s.market.co2 * 10) / 10); if (s.market.co2Hist.length > 52) s.market.co2Hist.shift();
    if (week % 4 === 0) refreshSlotMarket(s, r);

    // Börse
    const mkt = gauss(r) * 0.018;
    const dFuel = (s.market.fuel - prevFuel) / prevFuel;
    const taken = {};
    for (const rt of s.routes) {
      const cs = carriersOn(s, rt.a, rt.b);
      for (const c of cs) if (GROUP_OF[c]) taken[GROUP_OF[c]] = (taken[GROUP_OF[c]] || 0) + rt.last.local / cs.length;
    }
    const fuelEv = s.events.some(e => e.type === 'fuel' && e.until === week);
    const eps = STOCKS.list.map(() => gauss(r)); // je Aktie ein Wert aus dem Hauptablauf (wie bisher)
    bxWeek(s, { eps, mkt, dFuel, taken, fuelEv, ash, news }); // boerse.js
    fundWeek(s, r, news);
    if (week % 13 === 0) {
      let d = 0;
      for (const id in s.port) if (STOCK[id] && !(s.bx && s.bx.ctrl && s.bx.ctrl[id])) d += s.port[id].sh * s.stocks[id].p * STOCK[id].div / 4;
      if (d > 0) { s.cash += d; s.divs += d; news.push({ t: 'good', m: `Dividenden aus deinen Aktien: ${money(d)}.` }); }
    }

    if (s.ipo) {
      const I = s.ipo, fair = valuation(s) / I.shares * (1 + I.payout * 0.2);
      const pand = s.crises.some(c => c.type === 'pandemic' && c.until >= week) ? -0.03 : 0;
      I.price = Math.max(0.05, I.price * Math.exp(0.12 * Math.log(fair / I.price) + gauss(r) * 0.035 + pand + mkt));
      I.hist.push(Math.round(I.price * 100) / 100); if (I.hist.length > 104) I.hist.shift();
    }
    const res = {
      hubRev, stopGuests: hubRes.guests, luxRev, luxUp, prestige: s.lux ? s.lux.prestige : 0, subsidy, ffpRev, denied: deniedAll, debtPaid, cargoRev, cargoT, ancRev, ancBy, ancN, dividend, planPaid, stockPaid, tixCls, crisis: news.some(n => n.crisis),
      week, revenue: revenue + apIncome + ffpRev + luxRev + hubRev + portalRev + tourRev + corpRev + cgRev + kxRev + kzW.rev, konzRev: kzW.rev, kxRev, kx: { apo: Math.round(apw.rev), htl: Math.round(htw.rev), mro: Math.round(txw.mro.rev), lsg: Math.round(txw.lsg.rev), gnd: Math.round(txw.gnd.rev), loy: Math.round(txw.loy.rev) }, portalRev, tourRev, corpRev, cgRev, routeRevenue: revenue, apIncome, feed: feedPax, cost, totalCost, profit, pax: totalPax, transit: transitPax, lf: avgLF,
      rask: seatKmAll ? revenue / seatKmAll * 100 : 0, cask: seatKmAll ? totalCost / seatKmAll * 100 : 0,
      yield: paxKmAll ? revenue / paxKmAll * 100 : 0, fuelT, co2T, cash: s.cash,
    };
    s.last = res;
    s.hist.push({ w: week, rev: Math.round(revenue), cost: Math.round(totalCost), profit: Math.round(profit), pax: Math.round(totalPax), lf: avgLF, cash: Math.round(s.cash), nw: Math.round(s.cash + portfolioValue(s) + fleetValue(s) - (s.debt || 0) - planLeft(s)) });
    if (s.hist.length > 104) s.hist.shift();
    // Hinweis, wenn die Slots an einer Basis knapp werden
    s.slotHint = s.slotHint || {};
    for (const c in s.bases) {
      const own = slotsOwned(s, c); if (!own) continue;
      const used = slotsUsed(s, c);
      if (used >= own * 0.9 && !s.slotHint[c]) {
        s.slotHint[c] = 1;
        news.push({ t: 'info', m: `Deine Slots in ${AP[c].city} sind fast aufgebraucht (${used} von ${own}). Mehr Slots kaufst du unter Routen → Basis ${AP[c].city} → Slots kaufen. Oder eröffne eine zweite Basis.` });
      } else if (used < own * 0.7) s.slotHint[c] = 0;
    }
    checkGoals(s, news);
    checkScenario(s, news);
    res.news = news.slice();
    res.top = s.routes.filter(x => x.last).map(x => ({ name: routeName(x), profit: x.last.profit, lf: x.last.lf })).sort((x, y) => y.profit - x.profit);
    for (const n of news) s.log.unshift({ w: week, t: n.t, m: n.m });
    s.log.unshift({ w: week, t: profit >= 0 ? 'good' : 'bad', m: `Woche ${weekLabel(s, week)}: ${fmt(totalPax)} Passagiere, Ergebnis ${money(profit)}.` });
    if (s.log.length > 80) s.log.length = 80;
    s.week++;
    // Nachtrag 4 F: kein Konkurs. Kasse leer → zinsloser Kredit (wie der Kredit-Knopf); geht das nicht (Kreditlimit), bleibt die Kasse im Minus
    if (s.cash < -50e6) {
      if (A_.borrow(s, Math.ceil(-s.cash / 1e7) * 1e7).ok) s.log.unshift({ w: week, t: 'warn', m: 'Kasse leer: automatisch einen zinslosen Kredit aufgenommen.' });
      else if (week % 4 === 0) s.log.unshift({ w: week, t: 'warn', m: 'Kasse tief im Minus und das Kreditlimit ist erreicht. Verlustrouten schliessen oder Töchter verkaufen hilft.' });
    }
    return res;
  }

  function routeHourShare(s, rt) {
    let mine = 0, all = 0;
    for (const r of s.routes) for (const id in (r.alloc || {})) {
      const a = acById(s, id); if (!a) continue;
      const h = r.alloc[id] * routeRt(s, r, a.type);
      all += h; if (r === rt) mine += h;
    }
    return all ? mine / all : 0;
  }

  // Wer realistisch neu auf einer Strecke einsteigen kann: Airlines mit Drehkreuz an einem Ende, in Europa zusätzlich Billig- und Ferienairlines
  const ENTRANTS_SHORT = ['easyJet', 'Wizz Air', 'Ryanair', 'Pegasus Airlines', 'Vueling', 'Eurowings', 'Edelweiss Air', 'Condor', 'Lufthansa', 'Turkish Airlines'];
  function entrantPool(s, a, b, cm) {
    const k = pairKey(a, b);
    const hubC = Object.keys(HUB_OF).filter(n => (isHubOf(n, a) || isHubOf(n, b)) && !/cargo|charter|private|jet aviation|comlux/i.test(n));
    const eu = ETS.has(AP[a].cc) && ETS.has(AP[b].cc);
    const pool = dist(a, b) < 3500 && eu ? [...new Set([...ENTRANTS_SHORT, ...hubC])] : hubC;
    const out = s.cmpOut[k] || [];
    return pool.filter(p => !cm[p] && !isPartner(s, p, 0.10) && !isAllied(s, p) && !out.includes(p));
  }
  // Rechnet die Route mit einem zusätzlichen Konkurrenten durch (danach wird alles zurückgesetzt)
  function withEntrant(s, hypo, calc) {
    const { a, b } = hypo, k = pairKey(a, b);
    const cands = entrantPool(s, a, b, cmpGet(s, a, b));
    if (!cands.length) return null;
    const who = cands[hashStr(k + s.week) % cands.length];
    const had = s.compExtra[k];
    s.compExtra[k] = (had || []).concat([who]);
    try {
      const an = analyze(s, a, b, hypo);
      const base = calc(an);
      const r = withReaction(s, hypo, an, base, calc) || base;
      return Object.assign({ who }, r);
    } finally {
      if (had) s.compExtra[k] = had; else delete s.compExtra[k];
      if (s.cmp[k]) delete s.cmp[k][who];
    }
  }

  // Wie die Konkurrenz in den ersten Wochen nach dem Start voraussichtlich reagiert (gleiche Regeln wie in simulateWeek)
  function withReaction(s, hypo, an, base, fn) {
    const { a, b } = hypo;
    const meI = an.options.findIndex(q => q.who === 'me' && q.stops === 0);
    const sh = meI >= 0 ? an.sharesY[meI] || 0 : 0;
    const cm = cmpGet(s, a, b);
    if (sh <= 0.25 || !Object.keys(cm).length) return null;
    const backup = {};
    for (const n in cm) backup[n] = { f: cm[n].f, pf: cm[n].pf };
    let changed = false;
    for (const n in cm) {
      const c = cm[n];
      if (isPartner(s, n) || isAllied(s, n)) continue;
      if (c.hub && c.f < c.f0 * 3) { c.f += 7; c.pf = Math.max(c.pf0 * 0.88, c.pf - 0.04); }
      else if (c.type === 'lcc' || c.type === 'leisure') {
        c.pf = Math.max(c.pf0 * 0.8, c.pf - 0.12);
        if (c.type === 'lcc' && base.lf > 0.8) c.pf = Math.max(0.6, Math.min(c.pf, priceOf(hypo, 'Y') * 0.88));
      } else c.pf = Math.max(c.pf0 * 0.85, c.pf - 0.04);
      if (c.f !== backup[n].f || Math.abs(c.pf - backup[n].pf) > 1e-6) changed = true;
    }
    try { return changed ? fn(analyze(s, a, b, hypo)) : null; }
    finally { for (const n in backup) Object.assign(cm[n], backup[n]); }
  }

  // Wochenrechnung für eine Route mit bestimmten Einstellungen.
  // Rechnet Kosten genau so wie die Wochensimulation, damit Schätzung und Ergebnis zusammenpassen.
  // Verwaltung pro Woche (Basis, Flotte, Basen; weitere Marken mit eigener Führung und Betriebsbewilligung)
  function overheadW(s) {
    return (30000 + 6000 * s.fleet.length + 25000 * (Object.keys(s.bases).length - 1)) * mAvg(s, 'ovh') + fleetMixCost(s) + brandFix(s);
  }
  function estimateRoute(s, hypo, opt) {
    syncModel(s);
    const m = mOfR(hypo);
    return m === CURM ? estimateRouteRaw(s, hypo, opt) : withM(m, () => estimateRouteRaw(s, hypo, opt));
  }
  function estimateRouteRaw(s, hypo, opt) {
    const acs = (hypo.ac || []).map(id => acById(s, id)).filter(Boolean);
    if (!acs.length || !hypo.freq) return null;
    const { a, b, freq } = hypo, d = dist(a, b);
    const an = analyze(s, a, b, hypo);
    const avg = f => acs.reduce((x, q) => x + f(q), 0) / acs.length;
    const cap = {}; for (const c of CLS) cap[c] = avg(q => seatsOf(q)[c]) * freq;
    const seats = cap.F + cap.J + cap.W + cap.Y;
    const pY = priceOf(hypo, 'Y');
    const cf = cgFlowAvg(s, hypo, acs.reduce((x, q) => x + bellyOf(q.type), 0) / acs.length * freq, acs.reduce((x, q) => x + (AC[q.type].freighter ? bellyOf(q.type) : 0), 0) / acs.length * freq, freq); // fracht.js
    syncModel(s);
    const fx = staffFx(s), q0 = acs[0], t = AC[q0.type], blk = blockHours(q0.type, d), bh = 2 * freq * blk;
    const age = avg(q => ageY(q));
    const fuelT = bh * t.burn * (1 + 0.006 * age);
    const co2T = an.ets ? fuelT * 3.16 : 0;
    const au = s.auto || {};
    const fuelP = s.fuel.stock >= fuelT ? s.fuel.avg : s.market.fuel * (au.fuel && s.market.fuel <= au.fuelMax ? 1 : 1.12);
    const co2P = !co2T ? 0 : s.co2.stock >= co2T ? s.co2.avg : s.market.co2 * (au.co2 && s.market.co2 <= au.co2Max ? 1 : 1.12);
    // Personal, Verwaltung und Flugzeuge: Anteil nach Flugstunden wie in der Wochensimulation
    const myH = acs.reduce((x, q) => x + freq / acs.length * routeRt(s, hypo, q.type), 0);
    let otherH = 0;
    for (const r of s.routes) if (r.id !== hypo.id) for (const id in (r.alloc || {})) { const q = acById(s, id); if (q) otherH += r.alloc[id] * routeRt(s, r, q.type); }
    const saved = s.routes, prev = saved.find(r => r.id === hypo.id);
    const prevPax = prev && prev.last ? prev.last.paxY + prev.last.paxJ : 0;
    let need;
    s.routes = saved.filter(r => r.id !== hypo.id).concat([{ id: -77, a, b, alloc: Object.fromEntries(acs.map(q => [q.id, freq / acs.length])) }]);
    try { need = staffNeed(s, Math.max(0, (s.last ? s.last.pax : 0) - prevPax) + 2 * Math.min(seats, an.localY + an.localJ + an.transit)); }
    finally { s.routes = saved; }
    let staff = 0; for (const k in STAFF) staff += need[k] * STAFF[k].wage * s.staff[k].wage / 52;
    staff *= mAvg(s, 'staff');
    const overhead = overheadW(s), mR = mOfR(hypo);
    const hShare = myH / Math.max(1e-9, myH + otherH);
    const hrsEach = myH / acs.length;
    const acFixed = acs.reduce((x, q) => {
      const other = WEEK_H - freeHours(s, q.id, hypo.id);
      return x + hrsEach / Math.max(hrsEach, hrsEach + other) * (q.mode === 'lease' ? AC[q.type].lease * 1000 : AC[q.type].price * 1e6 * 0.0008);
    }, 0);
    const fixedCost = fuelT * fuelP + co2T * co2P + t.crew * 0.25 * bh * mCrew(mR, t) + t.mx * bh * fx.mxMult * (1 + 0.03 * age)
      + freq * (fee(a, t.units || 250) + fee(b, t.units || 250)) * mR.fee + cf.carried * 2 * 90 + (staff + overhead) * hShare + acFixed
      + (ancOf(s, 'wifi') && !t.freighter ? WIFI_BH * bh : 0);
    // Schätzung im Jahresschnitt: die Saison dieser Woche wird herausgerechnet
    const sf = seasonFactor(s.week, a, b), adj = 1 / sf;
    const obk = overbook(s, a, b), rmShare = rmOf(s).cost * hShare;
    const calc = (A, k) => {
      k = k || adj;
      const wantY = (A.localY + A.transit) * k;
      const paxY = Math.min(wantY, cap.Y * obk.k);
      const prem = {}; let paxJ = 0, premRev = 0;
      for (const c of ['F', 'J', 'W']) { prem[c] = Math.min(A.local[c] * k, cap[c] * obk.k); paxJ += prem[c]; premRev += prem[c] * A.fares[c] * priceOf(hypo, c) * luxFare(a, b, null, c); }
      const loc = wantY ? A.localY / wantY : 1;
      let svc = paxY * svcCost(s, 'Y'); for (const c of ['F', 'J', 'W']) svc += prem[c] * svcCost(s, c);
      let anc = 2 * paxY * ancPax(s, a, b, 'Y').rev;
      for (const c of ['F', 'J', 'W']) anc += 2 * prem[c] * ancPax(s, a, b, c).rev;
      let miles = 2 * paxY * ancPax(s, a, b, 'Y').miles; for (const c of ['F', 'J', 'W']) miles += 2 * prem[c] * ancPax(s, a, b, c).miles;
      anc += ancUpgrade(s, a, b, 2 * paxY, 2 * prem.J, 2 * cap.J).rev;
      const lfx = seats ? (paxY + paxJ) / seats : 0;
      const ticket = 2 * (paxY * loc * A.fareY * pY + paxY * (1 - loc) * A.fareY * pY * 0.6 + premRev) * rmMult(s, lfx) * mR.yld;
      const rev = ticket + cf.rev * 2 + anc;
      const denied = obk.den && lfx > 0.97 ? 2 * seats * obk.den : 0;
      const cost = fixedCost + 2 * (paxY + paxJ) * 4 + 2 * cf.hand + 2 * svc + rev * 0.04 + denied * obk.comp + rmShare + miles;
      return { denied, anc, paxY, paxJ, prem, pax: paxY + paxJ, rev, cost, profit: rev - cost, spill: Math.max(0, wantY - cap.Y * obk.k), transit: Math.min(A.transit * k, paxY),
        lf: seats ? (paxY + paxJ) / seats : (cf.carried / Math.max(1, avg(q => bellyOf(q.type)) * freq)) };
    };
    const base = calc(an);
    const out = Object.assign({ cargo: { t: cf.carried * 2, rev: cf.rev * 2, D: cf.D * 2 }, an, season: sf }, base);
    if (Math.abs(sf - 1) > 0.03) out.now = calc(an, 1);
    // Risiko, dass neue Konkurrenz einsteigt (gleiche Auslöser wie in der Wochensimulation)
    const nComp = Object.keys(cmpGet(s, a, b)).length;
    out.entry = nComp >= 7 || base.profit <= 0 ? null : nComp === 0 ? 'high' : (base.profit > 60000 || base.lf > 0.85) ? 'mid' : null;
    if (!(opt && opt.noLater)) {
      const later = !prev || (s.week - (prev.opened || 0) < 8) ? withReaction(s, hypo, an, base, calc) : null;
      out.later = later || base;
    }
    // Langfristig: Reaktion der Konkurrenz plus Wahrscheinlichkeit, dass innerhalb eines Jahres jemand neu einsteigt
    if (out.later) {
      const ent = out.entry ? withEntrant(s, hypo, calc) : null;
      if (ent) out.entrant = ent; else out.entry = null;
      const p = !ent ? 0 : out.entry === 'high' ? 0.85 : 0.6;
      out.longRun = (1 - p) * out.later.profit + p * (ent ? ent.profit : 0);
    }
    return out;
  }

  // Tipps für eine Route nach der letzten Woche
  function routeAdvice(s, rt) {
    const out = [];
    const sc = sched(s, rt);
    if (sc.legs.some(l => l.wait > 0.5)) out.push(`Wegen des Nachtflugverbots in ${AP[rt.b].city} wartet das Flugzeug dort ${hm(Math.max(...sc.legs.map(l => l.wait))).replace(':', ' h ')} min. Ein anderer Abflug spart Flugzeugstunden.`);
    const cn = connections(s, rt);
    const good = cn.filter(c => Math.min(c.waitOut, c.waitBack) <= 3).length;
    if (cn.length >= 2 && good < cn.length / 2) out.push(`Nur ${good} von ${cn.length} Anschlüssen in ${AP[cn[0].hub].city} sind unter 3 Stunden. Lege die Abflugzeit in eine Umsteigewelle.`);
    const L = rt.last; if (!L) return out;
    if (L.lf > 0.95 && L.spill > 30) out.push(`${fmt(L.spill)} Passagiere fanden keinen Platz. Mehr Flüge, ein grösseres Flugzeug oder ein höherer Preis bringen mehr Geld.`);
    else if (L.lf > 0.92) out.push('Fast immer voll. Ein höherer Preis lohnt sich wahrscheinlich.');
    if (L.lf < 0.6) out.push('Viele leere Sitze. Weniger Flüge, ein kleineres Flugzeug oder ein tieferer Preis helfen.');
    if (L.profit < 0 && L.lf >= 0.75) out.push('Voll, aber trotzdem Verlust: Der Preis ist zu tief oder das Flugzeug zu teuer für diese Strecke.');
    if (L.transit > L.local * 0.3) out.push('Viele Umsteiger: Diese Route ist wichtig für dein Netz, auch wenn sie allein wenig verdient.');
    const cm = s.cmp[pairKey(rt.a, rt.b)] || {};
    const war = Object.keys(cm).filter(n => cm[n].pf < cm[n].pf0 * 0.9);
    if (war.length) out.push(`${war.join(', ')} ${war.length > 1 ? 'führen' : 'führt'} einen Preiskampf. Aktien der Konkurrenz (ab 3 %) beenden ihn.`);
    return out;
  }
