// Airlinespieli – Reisemöglichkeiten, Marktanalyse, Planer-Hilfen, Szenarien, Ziele, Routen-Kapazität
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Netz und Reisemöglichkeiten ----------
  // Baut das eigene Netz, optional mit einer geplanten oder geänderten Route
  function netCtx(s, hypo) {
    const routes = s.routes.filter(r => r.freq > 0 && (!hypo || r.id !== hypo.id));
    if (hypo) routes.push(hypo);
    const byPair = {}, adj = {}, allPair = {};
    for (const r of routes) {
      r._sc = sched(s, r);
      r._cls = classSet(s, r);
      const k = pairKey(r.a, r.b);
      (allPair[k] = allPair[k] || []).push(r);
      // Umsteigen: pro Strecke eine Route (die zuerst eröffnete Marke)
      if (!byPair[k]) byPair[k] = r;
      (adj[r.a] = adj[r.a] || []).push(r);
      (adj[r.b] = adj[r.b] || []).push(r);
    }
    const nodes = Object.keys(adj);
    return { routes, byPair, allPair, adj, nodes, nodeSet: new Set(nodes) };
  }
  // Zeiten einer Route in Richtung von x weg: Abflüge in x und Ankünfte am anderen Ende (jeweils Ortszeit)
  function dirTimes(r, x) {
    const L = r._sc.legs;
    return r.a === x ? { deps: L.map(l => l.dep), arrs: L.map(l => l.arrB) } : { deps: L.map(l => l.depB), arrs: L.map(l => l.arrA) };
  }
  function bestWait(arrs, deps, mct) {
    let best = Infinity;
    for (const a of arrs) for (const d of deps) {
      let w = mod24(d - a);
      if (w < mct) w += 24;
      if (w < best) best = w;
    }
    return best;
  }

  // Alle Reisemöglichkeiten von x nach y (eine Richtung) samt Nutzen
  // Nachtrag 5 B: Umsteigen über die eigene Basis wird belohnt (Spiel statt Realität): milderer Umsteige-Malus für eigene
  // Verbindungen (own), Drehkreuz-Note wirkt stärker (hubW statt 0.7). Umsteiger zahlen weiterhin 8 % weniger (idx × 0.92).
  const HUB5 = { own: 0.25, hubW: 1.2 };
  function options(s, x, y, cls, ctx, carriersCache) {
    const d = dist(x, y), dt = d / 850 + 0.6;
    const opts = [];
    // Konkurrenz direkt, jede Airline einzeln
    const key = pairKey(x, y);
    let cm = carriersCache && carriersCache[key];
    if (!cm) { cm = cmpGet(s, x, y); if (carriersCache) carriersCache[key] = cm; }
    for (const n in cm) {
      const c = cm[n];
      const seats = cls === 'Y' ? c.seats - (c.jSeats || 0) - (c.wSeats || 0) - (c.fSeats || 0) : cls === 'W' ? c.wSeats || 0 : cls === 'J' ? c.jSeats || 0 : c.fSeats || 0;
      if (!seats) continue;
      const idx = cls === 'Y' ? c.pf : cls === 'W' ? 0.95 + 0.05 * c.pf : cls === 'J' ? 0.9 + 0.1 * c.pf : 1;
      opts.push({ who: 'comp', name: n, label: n, kind: c.type, stops: 0, idx, freq: c.f, time: dt, q: TYPES[c.type].q, cap: c.f * seats, deps: compDeps(n, x, y, c.f) });
    }
    for (const c of compConnections(x, y)) {
      const dk = 'C|' + c.hub + x + y; // Abflugzeiten im depCache (wird mit applyInfra geleert, Nachtsperren bleiben aktuell)
      let deps = depCache.get(dk);
      if (!deps) { const hh = hashStr(c.hub + x + y); deps = [fixCurfew(x, 7 + hh % 4), fixCurfew(x, 14 + hh % 5)]; depCache.set(dk, deps); }
      opts.push({ who: 'comp', label: `${c.who ? c.who + ' über ' : 'Umsteigen in '}${AP[c.hub].city}`, hub: c.hub, stops: 1, idx: cls === 'Y' ? 0.82 : 0.75, freq: 10, time: (c.d1 + c.d2) / 850 + 1.2 + 1.8, q: 0, deps });
    }
    // Eigene Angebote: direkt oder mit einem Umstieg an einer Basis
    // Mehrere eigene Marken dürfen dieselbe Strecke fliegen (Kannibalisierung)
    for (const direct of ctx.allPair[key] || []) if (direct._cls.has(cls)) {
      const t = dirTimes(direct, x);
      opts.push({ who: 'me', route: direct, legs: [direct], dirs: [x], stops: 0, idx: priceOf(direct, cls), freq: direct.freq, time: direct._sc.legs[0].blk, deps: t.deps, label: direct.brand && direct.brand !== 'main' ? `Direkt (${brandName(s, direct.brand)})` : 'Direkt (du)' });
    }
    for (const h in s.bases) {
      if (h === x || h === y) continue;
      const r1 = ctx.byPair[pairKey(x, h)], r2 = ctx.byPair[pairKey(h, y)];
      if (r1 && r2 && (!r1._cls.has(cls) || !r2._cls.has(cls))) continue;
      if (!r1 || !r2) {
        // Allianz: ein Partner fliegt den anderen Abschnitt
        const mine = r1 || r2; if (!mine || !mine._cls.has(cls) || (!s.alliance && !hasCodeshare(s))) continue;
        const px = r1 ? h : x, py = r1 ? y : h;
        const partner = carriersOn(s, px, py).find(n => isAllied(s, n));
        if (!partner) continue;
        const d1 = dist(x, h), d2 = dist(h, y);
        if ((d1 + d2) / d > 1.6) continue;
        const pf = (cm2 => cm2[partner] ? cm2[partner].f : 7)(cmpGet(s, px, py));
        const myBlk = mine._sc.legs[0].blk, pBlk = dist(px, py) / 850 + 0.6;
        const time = myBlk + 1.5 + pBlk;
        if (time > dt * 2.4 + 3) continue;
        opts.push({ who: 'me', partner, legs: [mine], dirs: [r1 ? x : h], hub: h, d1, d2, mineD: r1 ? d1 : d2, stops: 1, idx: priceOf(mine, cls) * 0.92, freq: Math.min(pf, mine.freq), time, wait: 1.5,
          deps: r1 ? dirTimes(r1, x).deps : compDeps(partner, x, h, pf), label: r1 ? `Du bis ${AP[h].city}, weiter mit ${partner}` : `${partner} bis ${AP[h].city}, weiter mit dir` });
        continue;
      }
      const d1 = dist(x, h), d2 = dist(h, y);
      if ((d1 + d2) / d > 1.8) continue;
      const w = bestWait(dirTimes(r1, x).arrs, dirTimes(r2, h).deps, mctOf(h));
      // Spiel statt Realität: Wartezeit über 4 h zählt nur zu 35 %. Lange Anschlüsse bleiben buchbar, gute Wellen lohnen sich trotzdem klar mehr.
      const wEff = w <= 4 ? w : 4 + (w - 4) * 0.35;
      const time = r1._sc.legs[0].blk + wEff + r2._sc.legs[0].blk;
      if (time > dt * 2.6 + 3) continue;
      const ia = priceOf(r1, cls), ib = priceOf(r2, cls);
      opts.push({ who: 'me', legs: [r1, r2], dirs: [x, h], hub: h, d1, d2, wait: w, stops: 1, idx: 0.5 * (ia + ib) * 0.92, freq: Math.min(r1.freq, r2.freq), time, deps: dirTimes(r1, x).deps, label: `Umsteigen in ${AP[h].city} (du)` });
    }
    const fxs = staffFx(s);
    const rep = (s.rep - 50) / 50 * 0.4 + fxs.uService + fxs.uPunct + (s.alliance ? 0.08 : 0);
    // Pro Marke: Vielflieger und Gebühren hängen vom Geschäftsmodell der Marke ab (eine Marke: wie bisher)
    const per = {};
    const bu = id => per[id] || (per[id] = (m => m === CURM ? meBrandU(s, x, y, cls) : withM(m, () => meBrandU(s, x, y, cls)))(mOfB(id)));
    // Frequenz wirkt hier schwächer, weil die Abflugzeiten im Tagesprofil separat zählen
    const bP = { Y: 2.2, W: 1.6, J: 0.9, F: 0.6 }[cls], bF = { Y: 0.18, W: 0.22, J: 0.3, F: 0.3 }[cls];
    for (const o of opts) {
      const B = o.who === 'me' ? bu(o.legs[0].brand || 'main') : null;
      o.u = -bP * (o.idx - 1) - 1.0 * (o.time / dt - 1) - 0.7 * o.stops + bF * Math.log(Math.max(o.freq, 1) / 7)
        + (o.who === 'me' ? rep + B.brand + B.anc + modelU(x, y, cls, o.stops, B.m) + luxU(x, y, o.hub, cls) + (o.hub && s.hubx && s.hubx[o.hub] ? HUB5.hubW * o.stops * hubRed(s.hubx[o.hub].score || 0) + stopU(s, o.hub) : 0) + (o.legs.length === 2 ? HUB5.own * o.stops : 0) + homeU(s, x) + (cls === 'J' || cls === 'F' ? 0.15 * ((EFF.lounge[x] || 0) + (o.hub ? EFF.lounge[o.hub] || 0 : 0)) : 0) + jvU(s, x, y) + vtU(s, x, y, cls) + mxU(s, o.legs[0], x, cls) : (o.q || 0));
    }
    return opts;
  }

  // Markenabhängige Teile des Nutzens (mit CURM = Modell der Marke aufrufen)
  function meBrandU(s, x, y, cls) {
    const brand = brandU(s, x, y, cls);
    // Gebühren für Gepäck usw. wirken wie ein Aufpreis, Kaufmenüs und WLAN direkt auf die Zufriedenheit
    const ap = ancPax(s, x, y, cls), rmU = rmOf(s).u, ancU = rmU + -({ Y: 2.2, W: 1.6, J: 0.9, F: 0.6 }[cls]) * ap.pen * CURM.anc / Math.max(1, refFare(x, y, cls)) + ap.du;
    return { brand, anc: ancU, m: CURM };
  }
  function travellers(s, a, b, cls, opts, week) {
    if (!opts.length) return 0;
    const best = Math.min(...opts.map(o => o.stops));
    const access = best === 0 ? 1 : 0.55;
    const ls = leisureShare(a, b);
    const e = cls === 'Y' ? 1.1 * (0.6 + 0.6 * ls) : cls === 'W' ? 0.8 : cls === 'J' ? 0.4 : 0.3;
    const minIdx = Math.min(...opts.filter(o => o.stops === best).map(o => o.idx));
    const pm = clamp(Math.pow(minIdx, -e), 0.6, 1.7);
    const base = baseDemand(a, b) * classShares(a, b)[cls];
    let ev = 1;
    for (const x of s.events) if (x.type === 'boom' && (x.ap === a || x.ap === b)) ev *= 1.4;
    // Flugticketabgabe Schweiz (Szenario): teurere Tickets ab der Schweiz, Umsteiger befreit
    let tax = 1;
    if (s.rules && s.rules.chTax && (AP[a].cc === 'CH' || AP[b].cc === 'CH')) { const d = dist(a, b), t = d < 2000 ? 30 : d < 6000 ? 60 : 120; tax = Math.pow(1 + 0.5 * t / Math.max(50, refFare(a, b, cls)), -e); }
    return base * access * pm * seasonFactor(week, a, b) * ev * crisisDemand(s, a, b) * tax * destBoost(s, a, b, cls);
  }
  function shares(opts) {
    if (!opts.length) return [];
    const m = Math.max(...opts.map(o => o.u));
    const ex = opts.map(o => Math.exp(o.u - m));
    const t = ex.reduce((x, y) => x + y, 0);
    return ex.map(x => x / t);
  }
  // Verteilt die Reisenden; volle Flüge der Konkurrenz schicken Leute zu den anderen
  // Jede Tageszeit einzeln: wer zur gewünschten Zeit fliegt, bekommt mehr Reisende
  // Verspätung zur Wunschzeit je Tageszeit-Band, pro Abflugliste nur einmal gerechnet (Listen werden nicht verändert)
  const bandDlyCache = new WeakMap(), BAND_NONE = new Float64Array(BANDS.length).fill(4); // delayTo ohne Abflüge = 4
  function bandDly(deps) {
    if (!deps || !deps.length) return BAND_NONE;
    let a = bandDlyCache.get(deps);
    if (!a) { a = new Float64Array(BANDS.length); for (let bi = 0; bi < BANDS.length; bi++) a[bi] = Math.min(8, delayTo(deps, BANDS[bi])); bandDlyCache.set(deps, a); }
    return a;
  }
  function distribute(T, opts, prof, cls) {
    let sh;
    const byBand = [];
    if (prof && opts.length) {
      const k = { Y: 0.12, W: 0.16, J: 0.25, F: 0.25 }[cls];
      // Schleifen statt map/reduce (heissester Teil der Simulation), gleiche Rechenreihenfolge
      const n = opts.length, u = new Float64Array(n), ex = new Float64Array(n), dl = opts.map(o => bandDly(o.deps));
      sh = new Array(n).fill(0);
      for (let bi = 0; bi < BANDS.length; bi++) {
        let m = -Infinity;
        for (let i = 0; i < n; i++) { const v = opts[i].u - k * dl[i][bi]; u[i] = v; if (v > m) m = v; }
        let t = 0; for (let i = 0; i < n; i++) { ex[i] = Math.exp(u[i] - m); t += ex[i]; }
        const bs = new Array(n);
        for (let i = 0; i < n; i++) { bs[i] = ex[i] / t; sh[i] += prof[bi] * bs[i]; }
        byBand.push(bs);
      }
    } else sh = shares(opts);
    const dem = sh.map(x => x * T);
    let over = 0;
    const full = opts.map((o, i) => { if (o.cap != null && dem[i] > o.cap) { over += dem[i] - o.cap; dem[i] = o.cap; return true; } return false; });
    if (over > 0) {
      const w = sh.map((x, i) => full[i] ? 0 : x), tw = w.reduce((a, b) => a + b, 0);
      if (tw > 0) w.forEach((x, i) => { dem[i] += over * x / tw; });
    }
    return { sh, dem, byBand };
  }

  // ---------- Marktanalyse für eine Strecke (auch ohne eigene Route) ----------
  function analyze(s, a, b, hypo) {
    syncModel(s);
    const d = dist(a, b);
    const existing = s.routes.find(r => pairKey(r.a, r.b) === pairKey(a, b));
    const r = Object.assign({ id: -1, a, b, ac: [], pY: 1, pJ: 1, pW: 1, pF: 1, freq: 7, dep: 8 }, existing || {}, hypo || {});
    const ctx = netCtx(s, r);
    const cache = {};
    const carriers = carriersOn(s, a, b);
    const conns = compConnections(a, b);
    const cm = cmpGet(s, a, b), stat = s.cmpStat[pairKey(a, b)] || {};
    const carrierList = Object.keys(cm).map(n => ({ name: n, type: TYPES[cm[n].type].label, kind: cm[n].type, f: cm[n].f, idx: cm[n].pf, seats: cm[n].seats, lf: stat[n] ? stat[n].lf : null, partner: isPartner(s, n), hub: cm[n].hub, deps: compDeps(n, a, b, cm[n].f) }));
    // Direktreisende und Umsteiger über diese Route
    let transit = 0, feed = 0;
    const local = { F: 0, J: 0, W: 0, Y: 0 };
    const top = {};
    for (const [x, y] of [[a, b], [b, a]]) for (const cls of CLS) {
      const o = options(s, x, y, cls, ctx, cache), i = o.findIndex(q => q.who === 'me' && q.route === r);
      if (i < 0) continue;
      local[cls] += distribute(travellers(s, x, y, cls, o, s.week), o, profile(x, y, cls), cls).dem[i] / 2;
    }
    const localY = local.Y, localJ = local.F + local.J + local.W;
    // Zubringer der Allianz-Partner über deine Basen
    for (const [x, y] of feedPairs(s, ctx, [r])) {
      const o = options(s, x, y, 'Y', ctx, cache);
      const i = o.findIndex(q => q.who === 'me' && q.partner && q.legs.includes(r));
      if (i < 0) continue;
      const v = distribute(travellers(s, x, y, 'Y', o, s.week), o, profile(x, y, 'Y'), 'Y').dem[i] / 2 * allyFactor(s).f;
      transit += v; feed += v;
      const k = x === a || x === b ? y : x;
      top[k] = (top[k] || 0) + v;
    }
    for (const x of ctx.nodes) for (const y of ctx.nodes) {
      if (x === y || pairKey(x, y) === pairKey(a, b)) continue;
      // Ein Umsteiger nutzt diese Route nur, wenn Start oder Ziel an einem ihrer Enden liegt
      if (x !== a && x !== b && y !== a && y !== b) continue;
      const o = options(s, x, y, 'Y', ctx, cache);
      const i = o.findIndex(q => q.who === 'me' && q.stops === 1 && q.legs.includes(r));
      if (i < 0) continue;
      const v = distribute(travellers(s, x, y, 'Y', o, s.week), o, profile(x, y, 'Y'), 'Y').dem[i] / 2;
      transit += v; if (o[i].partner) feed += v;
      const k = x === a || x === b ? y : x;
      top[k] = (top[k] || 0) + v;
    }
    const oY = options(s, a, b, 'Y', ctx, cache);
    const profY = profile(a, b, 'Y');
    const TY = travellers(s, a, b, 'Y', oY, s.week);
    const dY = distribute(1, oY, profY, 'Y');
    // Tagesprofil in Richtung a → b: Reisende je Zeitfenster, dein Anteil, Abflüge der Konkurrenz
    const meI = oY.findIndex(q => q.who === 'me' && q.route === r);
    const day = BANDS.map((h, bi) => {
      const compN = oY.filter(o => o.who === 'comp' && o.stops === 0).reduce((x, o) => x + o.deps.filter(d => delayTo([d], h) <= 1).length, 0);
      return { h, pax: TY * profY[bi], mine: meI >= 0 && dY.byBand[bi] ? TY * profY[bi] * dY.byBand[bi][meI] : 0, compN };
    });
    const gap = day.slice().sort((p, q) => q.pax / (1 + q.compN) - p.pax / (1 + p.compN))[0];
    const myDeps = meI >= 0 ? oY[meI].deps : [];
    const sc = sched(s, r);
    const D = baseDemand(a, b), js = jShare(a, b), sf = seasonFactor(s.week, a, b), csh = classShares(a, b);
    const slotInfo = {};
    for (const c of [a, b]) if (AP[c].slot) {
      slotInfo[c] = {};
      for (const w of WIN_KEYS) slotInfo[c][w] = { own: (s.slots[c] || {})[w] || 0, used: slotsUsedWin(s, c, w, r.id), market: s.slotMarket[c] && s.slotMarket[c][w] };
    }
    return {
      a, b, d, ap: AP[b], apA: AP[a], carriers, carrierList, conns, lvl: competitionLevel(carriers.length, conns.length),
      ets: ETS.has(AP[a].cc) && ETS.has(AP[b].cc),
      demandY: D * (1 - js) * sf, demandJ: D * js * sf,
      market: fareMarket(a, b),
      fareY: refFare(a, b, 'Y'), fareJ: refFare(a, b, 'J'),
      fares: { F: refFare(a, b, 'F'), J: refFare(a, b, 'J'), W: refFare(a, b, 'W'), Y: refFare(a, b, 'Y') },
      demand: { F: D * csh.F * sf, J: D * csh.J * sf, W: D * csh.W * sf, Y: D * csh.Y * sf }, classes: [...classSet(s, r)],
      rel: relation(a, b), sched: sc, slotNeed: slotNeeds(s, r), slotInfo,
      transit, transitTop: Object.entries(top).map(([x, p]) => ({ x, p })).sort((p, q) => q.p - p.p).slice(0, 5),
      localY, localJ, local, feed, options: oY, sharesY: dY.dem, day, gap, myDeps,
    };
  }

  // Anschlüsse an einer Basis für eine Route (beide Richtungen)
  function connections(s, r, hypo) {
    const ctx = netCtx(s, hypo || null);
    const R = ctx.routes.find(x => x.id === r.id) || r;
    if (!R._sc) R._sc = sched(s, R);
    const out = [];
    for (const h of [R.a, R.b]) {
      if (!s.bases[h]) continue;
      const other = R.a === h ? R.b : R.a;
      for (const r2 of ctx.adj[h] || []) {
        if (r2 === R) continue;
        const o2 = r2.a === h ? r2.b : r2.a;
        const into = bestWait(dirTimes(R, other).arrs, dirTimes(r2, h).deps, mctOf(h));
        const back = bestWait(dirTimes(r2, o2).arrs, dirTimes(R, h).deps, mctOf(h));
        out.push({ hub: h, from: other, to: o2, waitOut: into, waitBack: back });
      }
    }
    return out.sort((x, y) => Math.min(x.waitOut, x.waitBack) - Math.min(y.waitOut, y.waitBack));
  }
  // Alle Bewegungen an einer Basis (für die Umsteigewellen-Ansicht)
  function timeline(s, code) {
    const ctx = netCtx(s, null), arr = [], dep = [];
    for (const r of ctx.adj[code] || []) {
      const other = r.a === code ? r.b : r.a;
      const tIn = dirTimes(r, other), tOut = dirTimes(r, code);
      tIn.arrs.forEach(h => arr.push({ h, from: other }));
      tOut.deps.forEach(h => dep.push({ h, to: other }));
    }
    return { arr: arr.sort((x, y) => x.h - y.h), dep: dep.sort((x, y) => x.h - y.h) };
  }

  // Vorschlag: so viele Flüge, dass die Flugzeuge etwa zu 85 % voll sind
  function suggestFreq(s, r, acs) {
    const maxF = capFor(s, acs, r, r.id);
    if (!maxF) return 0;
    if (acs.every(a => AC[a.type].freighter)) {
      const pl = acs.reduce((x, a) => x + bellyOf(a.type), 0) / acs.length;
      return clamp(Math.round(cargoDemand(r.a, r.b) * 0.45 / (pl * 0.85)), 1, maxF);
    }
    const seats = acs.reduce((x, a) => x + seatsOf(a).tot, 0) / acs.length;
    // Zwei Schätzrunden genügen: die Nachfrage hängt nur schwach von der Frequenz ab
    let f = Math.min(7, maxF);
    for (let i = 0; i < 2; i++) {
      const an = analyze(s, r.a, r.b, Object.assign({}, r, { freq: f }));
      f = clamp(Math.round((an.localY + an.localJ + an.transit) / (seats * 0.85)), 1, maxF);
    }
    return f;
  }

  // Beste Abflugzeit: probiert alle halben Stunden und nimmt die profitabelste machbare
  function bestDeparture(s, hypo) {
    let best = null;
    const acs = (hypo.ac || []).map(id => acById(s, id)).filter(Boolean);
    for (let h = 0; h < 24; h += 0.5) {
      const r = Object.assign({}, hypo, { dep: h, deps: null });
      if (sched(s, r).problems.length) continue;
      if (acs.length && placeRoute(s, acs, r, hypo.id).plan.length < r.freq) continue; // Flugzeug zu dieser Zeit unterwegs
      const q = slotQuote(s, r, hypo.id);
      if (!q.ok) continue;
      const e = estimateRoute(s, r, { noLater: true });
      if (!e) continue;
      const v = e.profit - q.cost / 52; // Slotkosten über ein Jahr verteilt
      if (!best || v > best.v + 1) best = { dep: h, profit: e.profit, v, slotCost: q.cost };
    }
    return best;
  }

  // Automatischer Vorschlag wie in AM4: höchste sinnvolle Frequenz, die zeitlich und mit Slots machbar ist, dazu die beste Abflugzeit
  function autoPlan(s, hypo, acs, exceptId) {
    // Zuerst eine Abflugzeit suchen, zu der die Flugzeuge überhaupt frei sind
    let base = null, maxF = 0;
    for (let h = 0; h < 24; h += 1) {
      const c = capFor(s, acs, Object.assign({}, hypo, { dep: h, freq: 7 }), exceptId);
      if (c > maxF) { maxF = c; base = Object.assign({}, hypo, { dep: h, freq: 7 }); }
    }
    if (!maxF) return null;
    hypo = base;
    let f = Math.max(1, Math.min(maxF, suggestFreq(s, base, acs) || 1));
    while (f >= 1) {
      const h = Object.assign({}, hypo, { freq: f });
      if (depStrip(s, h, exceptId).some(x => x.st === 'ok' || x.st === 'cost')) {
        const bd = bestDeparture(s, h);
        if (bd) return { freq: Math.min(f, capFor(s, acs, Object.assign({}, h, { dep: bd.dep }), exceptId) || f), dep: bd.dep };
      }
      const pd = Math.ceil(f / 7);
      f = pd > 1 ? (pd - 1) * 7 : f - 1;
    }
    return null;
  }

  // ---------- Planer-Hilfen ----------
  // Probe-Flugzeuge eines Typs anlegen (werden danach wieder entfernt)
  function withTemp(s, type, n, fn) {
    const ids = [];
    for (let i = 0; i < n; i++) { const a = { id: -300 - i, type, mode: 'own', cab: defaultCab(type), age: 0, bh: 0, reg: 'neu' }; s.fleet.push(a); ids.push(a.id); }
    try { return fn(ids); } finally { s.fleet.splice(s.fleet.length - n, n); }
  }
  // Wie viele neue Flugzeuge eines Typs braucht eine Route für f Flüge pro Woche?
  function needFor(s, rt, type, f) {
    for (let n = 1; n <= 8; n++) {
      const ok = withTemp(s, type, n, ids => placeRoute(s, ids.map(id => acById(s, id)), Object.assign({}, rt, { ac: ids, freq: f }), rt.id, f).plan.length >= f);
      if (ok) return n;
    }
    return null;
  }
  // Vergleicht Flugzeugtypen für eine bestehende Route (neue, gekaufte Flugzeuge, gleiche Abflugzeit)
  const adviceCache = new Map();
  function typeAdvice(s, rt) {
    const key = rt.id + '|' + s.week + '|' + rt.freq + '|' + rt.ac.join(',') + '|' + rt.dep + '|' + (s.model || '');
    if (adviceCache.has(key)) return adviceCache.get(key);
    const d = dist(rt.a, rt.b);
    const cur = estimateRoute(s, rt, { noLater: true });
    const out = [];
    const types = Object.keys(AC).filter(t => !AC[t].freighter && canFly(t, rt.a, rt.b));
    for (const t of types) {
      let best = null;
      for (const f of [...new Set([rt.freq, 7, 14, 21].filter(x => x >= 1 && x <= 28))]) {
        const fr = Object.assign({}, rt, { freq: f });
        if (sched(s, fr).problems.length) continue;
        const n = needFor(s, fr, t, f); if (!n) continue;
        const e = withTemp(s, t, n, ids => estimateRoute(s, Object.assign({}, rt, { ac: ids, freq: f, alloc: {} }), { noLater: true }));
        const newFam = fleetFamilies(s).length >= 2 && !fleetFamilies(s).includes(FAMILY(t));
        const p = e ? e.profit - (newFam ? 120000 : 0) : 0;
        if (e && (!best || p > best.profit)) best = { type: t, n, freq: f, profit: p, newFam, lf: e.lf, pax: e.pax * 2, buy: AC[t].price * 1e6 * n, lease: AC[t].lease * 1000 * n };
      }
      if (best) out.push(best);
    }
    out.sort((x, y) => y.profit - x.profit);
    const res = { cur: cur ? { profit: cur.profit, lf: cur.lf } : null, list: out.slice(0, 4) };
    if (adviceCache.size > 100) adviceCache.clear();
    adviceCache.set(key, res);
    return res;
  }
  // Routen, auf denen ein Flugzeug zusätzlich fliegen könnte
  function routesFor(s, acId) {
    const a = acById(s, acId); if (!a) return [];
    const free = freeHours(s, acId, null), t = AC[a.type];
    return s.routes.filter(r => !r.ac.includes(acId) && canFly(a.type, r.a, r.b) && !!t.freighter === r.ac.every(i => { const q = acById(s, i); return q && AC[q.type].freighter; }))
      .map(r => ({ r, can: Math.min(14, Math.floor(free / routeRt(s, r, a.type) + 1e-9)), lf: r.last ? r.last.lf : 0, spill: r.last ? r.last.spill : 0 }))
      .filter(x => x.can >= 1).sort((x, y) => (y.spill - x.spill) || (y.lf - x.lf)).slice(0, 8);
  }

  // Routen-Finder: schätzt für viele Ziele, was eine neue Route bringen würde
  function suitableType(d, a, b) {
    const pref = d <= 5800 ? ['A320neo', '737 MAX 8', 'A220-300', 'A321XLR', '787-9'] : d <= 8000 ? ['A321XLR', '787-8', '787-9', 'A350-900'] : ['787-9', 'A350-900', 'A350-1000', '787-8'];
    return (a && b && pref.find(t => canFly(t, a, b))) || pref[0];
  }
  function recommend(s, from, limit) {
    syncModel(s);
    const have = new Set(s.routes.filter(r => r.a === from || r.b === from).map(r => r.a === from ? r.b : r.a));
    const cands = CODES.filter(c => c !== from && !have.has(c) && dist(from, c) >= 300 && dist(from, c) <= 15500)
      .map(c => ({ c, v: baseDemand(from, c) * Math.min(1, dist(from, c) / 1500) / (1 + carriersOn(s, from, c).length) }))
      .sort((x, y) => y.v - x.v).slice(0, 45);
    const out = [];
    for (const { c } of cands) {
      const d = dist(from, c);
      if (!Object.keys(AC).some(t => !AC[t].freighter && canFly(t, from, c))) continue;
      // Freies eigenes Flugzeug mit Reichweite; passt es zu keiner Abflugzeit, ein Musterflugzeug zum Leasen
      const own = s.fleet.filter(a => canFly(a.type, from, c) && freeHours(s, a.id, null) > 20).sort((x, y) => freeHours(s, y.id, null) - freeHours(s, x.id, null))[0];
      const tryAc = useOwn => {
        let tmp = null, ac = useOwn ? own : null, best = null;
        if (!ac) { tmp = { id: -99, type: suitableType(d, from, c), mode: 'lease', cab: defaultCab(suitableType(d, from, c)), age: 0, reg: 'neu' }; s.fleet.push(tmp); ac = tmp; }
        try {
          for (const dep of [6, 7, 10, 13, 16]) {
            const r = { id: -1, a: from, b: c, ac: [ac.id], pY: 1, pJ: 1, pW: 1, pF: 1, freq: 7, dep };
            if (sched(s, r).problems.length) continue;
            let f = suggestFreq(s, r, [ac]);
            // Mehrere Umläufe pro Tag: der letzte darf nicht ins Nachtflugverbot fallen
            while (f > 7 && sched(s, Object.assign({}, r, { freq: f })).problems.length) f = (Math.ceil(f / 7) - 1) * 7;
            if (!f || sched(s, Object.assign({}, r, { freq: f })).problems.length) continue;
            r.freq = f;
            const q = slotQuote(s, r, null);
            if (!q.ok) { if (!best) best = { c, slotBlocked: true }; continue; }
            const e = estimateRoute(s, r, { noLater: true });
            if (e && (!best || best.slotBlocked || e.profit - q.cost / 52 > best.profit - best.slotCost / 52)) best = { c, dep, freq: f, profit: e.profit, slotCost: q.cost, lf: e.lf, pax: e.pax * 2, type: ac.type, acId: tmp ? null : ac.id, transit: e.transit, r };
          }
        } finally { if (tmp) s.fleet.pop(); }
        return best;
      };
      let best = own ? tryAc(true) : null;
      if (!best || best.slotBlocked) best = tryAc(false) || best;
      if (best && !best.slotBlocked) out.push(best);
    }
    // Für die besten Kandidaten auch die Reaktion der Konkurrenz einrechnen
    const top = out.sort((x, y) => y.profit - x.profit).slice(0, Math.max(15, 2 * (limit || 10)));
    for (const b of top) {
      let tmp = null;
      if (b.acId == null) { tmp = { id: -99, type: b.type, mode: 'lease', cab: defaultCab(b.type), age: 0, reg: 'neu' }; s.fleet.push(tmp); }
      try {
        const e = estimateRoute(s, b.r);
        b.later = e ? e.later.profit : b.profit; b.laterLf = e ? e.later.lf : b.lf; b.entry = e ? e.entry : null;
        b.longRun = e ? e.longRun : b.profit; b.entrant = e && e.entrant ? { who: e.entrant.who, profit: e.entrant.profit } : null;
      } finally { if (tmp) s.fleet.pop(); }
      delete b.r;
    }
    return top.sort((x, y) => y.longRun - x.longRun).slice(0, limit || 10);
  }

  // Abflugzeiten aller Routen einer Basis aufeinander abstimmen (zwei Durchgänge)
  function optimizeBase(s, code) {
    const rs = s.routes.filter(r => r.a === code);
    let changed = 0;
    const NL = { noLater: true };
    const before = rs.reduce((x, r) => x + (estimateRoute(s, r, NL) || { profit: 0 }).profit, 0);
    for (let pass = 0; pass < 2; pass++) {
      for (const r of rs) {
        const cur = estimateRoute(s, r, NL);
        const b = bestDeparture(s, Object.assign({}, r));
        if (b && cur && b.profit > cur.profit + 500 && Math.abs(b.dep - r.dep) > 0.01) {
          const res = A_.updateRoute(s, r.id, { dep: b.dep, deps: null });
          if (res.ok) changed++;
        }
      }
    }
    const after = rs.reduce((x, r) => x + (estimateRoute(s, r, NL) || { profit: 0 }).profit, 0);
    return { changed, gain: after - before };
  }

  // ---------- Szenarien (nach Fällen aus dem Kurs Aviation Management) ----------
  function setBase(s, code) {
    s.hub = code; s.bases = { [code]: { opened: 1 } }; s.slots = {};
    if (AP[code].slot) s.slots[code] = { M: 25, T: 30, A: 25, N: curfewOf(code) ? 0 : 8 };
    refreshSlotMarket(s, rngFrom(11));
  }
  const sumLast = (s, n) => s.hist.slice(-n).reduce((x, y) => x + y.profit, 0);
  const SCEN = {
    swiss: { name: 'Neustart nach dem Grounding', year: '2002', weeks: 156,
      info: 'Wie die Swiss nach dem Swissair-Grounding: eine grosse, bunt gemischte Flotte, wenig Geld, hohe Schulden und ein angeschlagener Ruf. Bring die Airline auf Kurs.',
      goal: '26 Wochen in Folge mit Gewinn und die Schulden unter $100 Mio. drücken, innert 3 Jahren.',
      setup(s) {
        s.fleet = []; for (const t of ['A320neo', 'A320neo', 'A320neo', 'A320neo', 'A220-300', 'A220-300', 'A330-900', 'A330-900', '777-300ER (gebraucht)']) addAircraft(s, t, 'lease');
        s.cash = 60e6; s.debt = 250e6; s.debtPay = 250e6 / 260; s.rep = 35; s.mode = 'career';
      },
      check(s) { let n = 0; for (let i = s.hist.length - 1; i >= 0 && s.hist[i].profit > 0; i--) n++; return { done: n >= 26 && s.debt < 100e6, prog: `${Math.min(n, 26)} von 26 Wochen in Folge mit Gewinn, Schulden ${money(s.debt)} (Ziel unter $100 Mio.)` }; } },
    a380: { name: 'Der A380: zu gross?', year: '2020', weeks: 156,
      info: 'Wie beim Scheitern des A380: Du startest mit drei gebrauchten A380 und zwei A320neo. Riesige Kabinen, hoher Verbrauch, teure Ersatzteile. Finde Strecken, auf denen sich der Riese lohnt.',
      goal: 'Ein Jahr (52 Wochen) mit Gewinn in der Summe, und alle drei A380 fliegen dabei mindestens 60 Stunden pro Woche, innert 3 Jahren.',
      setup(s) { for (let i = 0; i < 3; i++) addAircraft(s, 'A380 (gebraucht)', 'lease'); s.cash = 140e6; },
      check(s) { const big = s.fleet.filter(a => /A380/.test(a.type)), n = big.length, busy = big.filter(a => usedHours(s, a.id, null) >= 60).length, sum = sumLast(s, 52); s.scen.streak = busy >= 3 ? (s.scen.streak || 0) + 1 : 0; return { done: s.scen.streak >= 52 && sum > 0, fail: n < 3 ? 'Du hast einen A380 abgegeben.' : null, prog: `Letzte 52 Wochen: ${money(sum)} · A380 voll im Einsatz: ${busy} von 3 · seit ${s.scen.streak} Wochen alle im Einsatz` }; } },
    tax: { name: 'Flugticketabgabe Schweiz', year: '2020', weeks: 156,
      info: 'Wie im Case «Introducing an Airline Ticket Tax in Switzerland»: Ab sofort zahlen Passagiere ab der Schweiz eine Abgabe von $30 (Europa), $60 (Mittelstrecke) oder $120 (Langstrecke). Das kostet Nachfrage, auch bei der Konkurrenz. Umsteiger sind befreit.',
      goal: 'Ein Jahr mit Gewinn in der Summe und eine Woche mit mindestens 20’000 Passagieren, innert 3 Jahren.',
      setup(s) { s.rules = Object.assign({}, s.rules, { chTax: true }); },
      check(s) { const sum = sumLast(s, 52), mx = Math.max(0, ...s.hist.map(h => h.pax)); return { done: s.hist.length >= 52 && sum > 0 && mx >= 20000, prog: `Letzte 52 Wochen: ${money(sum)}, beste Woche ${fmt(mx)} Passagiere` }; } },
    gulf: { name: 'Neues Drehkreuz am Golf', year: '2027', weeks: 156,
      info: 'Starte in Maskat (Oman) und baue ein Umsteige-Drehkreuz zwischen Europa, Asien und Afrika, mitten zwischen Emirates und Qatar Airways. Der Staat zahlt in den ersten zwei Jahren eine Anschubhilfe von $2 Mio. pro Woche, wie bei vielen Golf-Airlines.',
      goal: 'Eine Woche mit mindestens 5’000 Umsteigern in Maskat, innert 3 Jahren.',
      setup(s) { setBase(s, 'MCT'); s.fleet = []; for (const t of ['A321neo', 'A321neo', '787-9']) addAircraft(s, t, 'lease'); s.cash = 220e6; s.rules = Object.assign({}, s.rules, { subsidy: 2e6, subsidyUntil: 104 }); },
      check(s) { const t = s.last ? s.last.transit : 0; s.scen.best = Math.max(s.scen.best || 0, t); return { done: t >= 5000, prog: `Umsteiger letzte Woche: ${fmt(t)} (Bestwert ${fmt(s.scen.best)})` }; } },
    lcc: { name: 'Billigairline gegen den Platzhirsch', year: '2027', weeks: 104,
      info: 'Du startest als Billigairline in Basel, wo easyJet stark ist. Tiefe Kosten, viele Sitze, Zusatzverkäufe statt hoher Ticketpreise.',
      goal: 'In einer Woche 8 Routen ab Basel gleichzeitig mit Gewinn, innert 2 Jahren.',
      setup(s) { setBase(s, 'BSL'); s.model = 'lcc'; syncModel(s); s.fleet = []; for (let i = 0; i < 3; i++) addAircraft(s, 'A320neo', 'lease'); s.cash = 120e6; },
      check(s) { const n = s.routes.filter(r => r.a === 'BSL' && r.last && r.last.profit > 0).length; return { done: n >= 8, prog: `${n} von 8 Routen ab Basel mit Gewinn` }; } },
  };
  function newScenario(id, name) {
    const S0 = SCEN[id]; if (!S0) return null;
    const s = newGame(name);
    S0.setup(s);
    s.scen = { id, start: s.week, until: s.week + S0.weeks - 1, state: 'run' };
    s.log.unshift({ w: 1, t: 'info', m: `Szenario «${S0.name}»: ${S0.goal}` });
    syncModel(s);
    return s;
  }
  function checkScenario(s, news) {
    const sc = s.scen; if (!sc || sc.state !== 'run') return;
    const S0 = SCEN[sc.id], r = S0.check(s);
    sc.prog = r.prog;
    if (r.done) { sc.state = 'won'; news.push({ t: 'good', m: `Szenario geschafft: «${S0.name}» in ${s.week - sc.start + 1} Wochen. Du kannst einfach weiterspielen.` }); }
    else if (r.fail || s.week >= sc.until) { sc.state = 'lost'; news.push({ t: 'bad', m: `Szenario nicht geschafft: ${r.fail || 'Die Zeit ist abgelaufen.'} Du kannst trotzdem weiterspielen.` }); }
  }

  // ---------- Ziele ----------
  const GOALS = [
    { id: 'r1', t: 'Erste Route eröffnen', cash: 2e6, test: s => s.routes.length >= 1 },
    { id: 'w1', t: 'Eine Woche mit Gewinn', cash: 3e6, test: s => s.last && s.last.profit > 0 },
    { id: 'r5', t: '5 Routen gleichzeitig', cash: 5e6, rep: 2, test: s => s.routes.length >= 5 },
    { id: 'tr', t: '1’000 Umsteiger pro Woche', cash: 5e6, test: s => s.last && s.last.transit >= 1000 },
    { id: 'b2', t: 'Eine zweite Basis eröffnen', cash: 5e6, test: s => Object.keys(s.bases).length >= 2 },
    { id: 'p10', t: '10’000 Passagiere pro Woche', cash: 10e6, test: s => s.last && s.last.pax >= 10000 },
    { id: 'lh', t: 'Langstrecke über 6’000 km mit Gewinn', cash: 8e6, test: s => s.routes.some(r => dist(r.a, r.b) > 6000 && r.last && r.last.profit > 0) },
    { id: 'kick', t: 'Eine Airline von einer Strecke verdrängen', cash: 8e6, rep: 3, test: s => Object.values(s.cmpOut || {}).some(x => x.length) },
    { id: 'part', t: 'Partner-Airline: 3 % Aktien einer Airline', cash: 5e6, test: s => STOCKS.list.some(st => stakeOf(s, st.id) >= 0.03) },
    { id: 'happy', t: 'Alle Personalgruppen über 70 Zufriedenheit', rep: 5, test: s => Object.keys(STAFF).every(k => s.staff[k].head > 0 && s.staff[k].sat >= 70) },
    { id: 'f10', t: 'Flotte von 10 Flugzeugen', cash: 10e6, test: s => s.fleet.length >= 10 },
    { id: 'w500', t: 'Wochengewinn über $500k', cash: 10e6, rep: 3, test: s => s.last && s.last.profit >= 500000 },
    { id: 'p50', t: '50’000 Passagiere pro Woche', cash: 25e6, rep: 5, test: s => s.last && s.last.pax >= 50000 },
  ];
  function checkGoals(s, news) {
    s.goals = s.goals || {};
    for (const g of GOALS) {
      if (s.goals[g.id] || !g.test(s)) continue;
      s.goals[g.id] = s.week;
      if (g.cash) { s.cash += g.cash; s.goalCash = (s.goalCash || 0) + g.cash; } // Nachtrag 6: Geldfluss «Ziel-Prämien»
      if (g.rep) s.rep = clamp(s.rep + g.rep, 0, 100);
      news.push({ t: 'good', m: `Ziel erreicht: ${g.t}. Belohnung ${[g.cash ? money(g.cash) : '', g.rep ? `+${g.rep} Ruf` : ''].filter(Boolean).join(' und ')}.`, goal: true });
    }
  }

  // ---------- Kapazität einer Route ----------
  function routeLegs(s, r, down, subs) {
    const out = [];
    for (const id in (r.alloc || {})) {
      const a = acById(s, id);
      if (!a || !(r.alloc[id] > 0)) continue;
      if (!(down && down.has(a.id))) out.push({ ac: a, f: r.alloc[id] });
      else if (subs && subs[a.id]) out.push({ ac: subs[a.id], f: r.alloc[id], sub: true });
    }
    const cap = { F: 0, J: 0, W: 0, Y: 0 };
    for (const o of out) { const st = seatsOf(o.ac); for (const c of CLS) cap[c] += st[c] * o.f; }
    return { d: dist(r.a, r.b), parts: out, cap, capY: cap.Y, capJ: cap.F + cap.J + cap.W };
  }
