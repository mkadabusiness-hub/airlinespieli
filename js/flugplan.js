// Airlinespieli – Phase 2b: Flugplan nach Strecken (Wunschflüge mit Wochentagen, automatische Zuteilung) und Massnahmen pro Route
// Wunschflüge: r.fl = [{ dep (Ortszeit a), days [0..6, 0 = Mo], size 'auto'|'S'|'M'|'L', ac null|id (fest) }].
// Ohne r.fl gilt der alte Plan (Frequenz + Abflugwellen). Mit r.fl baut placeFl daraus r.plan (gleiche Form wie bisher).
// Massnahmen: r.mx = [{ k, lv, tgt, from, until }], r.mxHab (Kunden warten auf Aktionen), r.mxReact (Konkurrenz reagiert bis Woche).
'use strict';

  const FP = {
    size: { auto: { name: 'Automatisch', min: 0, max: 1e9 }, S: { name: 'Klein (bis 150 Sitze)', min: 0, max: 150 }, M: { name: 'Mittel (150–250)', min: 150, max: 250 }, L: { name: 'Gross (ab 250)', min: 250, max: 1e9 } },
    days: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  };
  const flCount = r => (r.fl || []).reduce((x, f) => x + f.days.length, 0);
  const flSig = r => r.fl ? r.fl.map(f => `${f.dep}/${f.days.join('')}/${f.size || 'auto'}/${f.ac == null ? '' : f.ac}`).join(';') : '';
  const cloneFl = fl => fl.map(f => { const g = { dep: f.dep, days: f.days.slice(), size: f.size || 'auto', ac: f.ac == null ? null : f.ac }; if (f.no != null) g.no = f.no; return g; });
  // Heutiger Plan als Wunschliste (für die Umstellung auf den Flugplan nach Strecken)
  function flOf(s, r) {
    if (r.fl && r.fl.length) return cloneFl(r.fl);
    // Tatsächliche Abflugzeit (der alte Planer verschiebt manchmal bis 3 h, siehe SLIP in netz.js)
    const sc = sched(s, r), by = {};
    for (const p of r.plan || []) {
      const leg = sc.legs[p.l]; if (!leg) continue;
      const dep = Math.round(mod24(leg.dep + (p.sh || 0)) * 4) / 4, f = by[dep] || (by[dep] = { dep, days: [], size: 'auto', ac: null });
      if (!f.days.includes(p.d)) f.days.push(p.d);
    }
    const out = Object.values(by).sort((x, y) => x.dep - y.dep);
    for (const f of out) f.days.sort((x, y) => x - y);
    return out;
  }
  // Alter Automatik-Plan: tatsächliche Abflugzeit (mit Verschiebung p.sh) wie in flOf
  const legacyHit = (s, r, x, f) => { const leg = sched(s, r).legs[x.l]; return !!leg && Math.abs(Math.round(mod24(leg.dep + (x.sh || 0)) * 4) / 4 - f.dep) < 0.01; };
  const fitsSize = (a, size) => { const z = FP.size[size || 'auto'], n = seatsOf(a).tot; return n >= z.min && n < z.max; };
  // ---------- Nachtrag 4 A: Strecke zuerst, Flugzeuge sind ein Pool pro Basis ----------
  // a.base = Flughafen der Basis (leer: frei, bekommt beim ersten Einsatz eine Basis). a.only = rid: fliegt nur diese Strecke
  // (-1: vorübergehend gesperrt). a.res = 1: Reserve, wird nur für sonst offene Flüge genommen.
  // allocAll baut die Umläufe ALLER Strecken neu: 0) fest gewählte Flugzeuge, 1) alle passenden Flugzeuge der Basis.
  // Was nicht passt, bleibt «nicht besetzt» (r.miss), wird aber nie abgelehnt. r.pool gibt es nicht mehr (nur in alten Ständen).
  const uniq = x => x.filter((id, i) => x.indexOf(id) === i);
  // Flugzeuge, die diese Strecke fliegen (Ergebnis der Zuteilung); vorher die beim Eröffnen gewählten
  const poolIds = r => { const k = r.alloc ? Object.keys(r.alloc).map(Number) : []; return uniq(k.length ? k : (r.pool || r.ac || [])); };
  const poolOf = (s, r) => poolIds(r).map(id => acById(s, id)).filter(Boolean);
  const isFr = (s, r) => { const a = poolOf(s, r)[0] || acById(s, (r.ac || [])[0]); return !!(a && AC[a.type].freighter); };
  const waste = (a, d) => AC[a.type].range > 9000 && d < 3000; // Langstreckenflugzeug auf Kurzstrecke
  const flList = (s, r) => r.fl ? (r.flx ? r.fl.concat(activeX(s, r)) : r.fl) : [];
  // Kann a diese Strecke grundsätzlich fliegen (ohne Zeit, Grösse und Basis)?
  const canR = (s, r, a, fr) => AC[a.type].range >= dist(r.a, r.b) && !AC[a.type].freighter === !fr && !cantFly(a.type, r.a, r.b);
  // Kandidaten (für Vorschläge und die Pistenprüfung): Flugzeuge der Basis, zuerst die schon auf der Strecke
  function flCands(s, r, f) {
    if (f.ac != null) { const a = acById(s, f.ac); return a ? [a] : []; }
    const d = dist(r.a, r.b), fr = isFr(s, r), cur = poolOf(s, r);
    return s.fleet.filter(a => (!a.base || a.base === r.a) && (a.only == null || a.only === r.id) && (a.brand || 'main') === (r.brand || 'main') && fitsSize(a, f.size) && canR(s, r, a, fr))
      .sort((x, y) => (cur.includes(y) - cur.includes(x)) || (waste(x, d) - waste(y, d)));
  }
  // opt: { dry, sub: Strecke, die (hypothetisch) die gleichnamige ersetzt }. Gibt Map rid → { plan, alloc, miss }
  function allocAll(s, opt) {
    opt = opt || {};
    const sub = opt.sub, routes = s.routes.map(r => sub && r.id === sub.id ? sub : r);
    if (sub && !routes.includes(sub)) routes.push(sub);
    const fr = routes.filter(r => r.fl && r.fl.length);
    const B = {}, U = {}, base = {}, R = new Map(), rotC = new Map(), okC = new Map();
    for (const a of s.fleet) base[a.id] = a.base || null;
    const put = (id, st, en) => { (B[id] = B[id] || []).push([st, en]); U[id] = (U[id] || 0) + en - st; };
    for (const r of routes) if (!fr.includes(r)) for (const p of r.plan || []) put(p.ac, p.st, p.en); // alte Pläne bleiben fest
    for (const r of fr) R.set(r.id, { plan: [], alloc: {}, miss: [], r });
    const rotOf = (r, a, f) => { const k = r.id + '|' + a.type + '|' + f.dep; let v = rotC.get(k); if (!v) { v = rotation(r.a, r.b, a.type, f.dep, s.week, mOfR(r)); rotC.set(k, v); } return v; };
    const tz = {}; const tzOf = r => tz[r.a] != null ? tz[r.a] : (tz[r.a] = tzOff(r.a, s.week));
    // Versucht, Flug (r, f, l, d) mit Flugzeug a zu setzen. Gibt '' (gesetzt), 'h' (Stunden voll) oder 'b' (unterwegs)
    const tryA = (r, f, l, d, a) => {
      const rot = rotOf(r, a, f), st = (((d * 24 + f.dep - tzOf(r)) % 168) + 168) % 168, en = st + rot.rt;
      if ((U[a.id] || 0) + rot.rt > WEEK_H + 1e-9) return 'h';
      if (overlaps(B[a.id] || [], st, en)) return 'b';
      put(a.id, st, en); if (!base[a.id]) base[a.id] = r.a;
      const o = R.get(r.id); o.plan.push({ ac: a.id, d, l, st, en }); o.alloc[a.id] = (o.alloc[a.id] || 0) + 1;
      return '';
    };
    const cells = [];
    for (const r of fr) flList(s, r).forEach((f, l) => { for (const d of f.days) cells.push({ r, f, l, d }); });
    // 0) fest gewählte Flugzeuge
    const rest = [];
    for (const c of cells) {
      if (c.f.ac == null) { rest.push(c); continue; }
      const a = acById(s, c.f.ac);
      const why = !a ? 'das gewählte Flugzeug fehlt' : tryA(c.r, c.f, c.l, c.d, a);
      if (why) R.get(c.r.id).miss.push({ l: c.l, d: c.d, fixed: true, why: !a ? why : why === 'h' ? `${a.reg} ist schon ${Math.round(U[a.id] || 0)} von ${WEEK_H} Stunden pro Woche im Einsatz` : `${a.reg} ist um diese Zeit noch unterwegs (Umlauf zu knapp)` });
    }
    // 1) Pool der Basis: alle passenden Flugzeuge, die in r.a stationiert oder noch frei sind.
    //    Reihenfolge: nie Langstrecke auf Kurzstrecke (ausser es fehlt sonst), Langstrecke zuerst mit Langstreckenflugzeugen, Reserve zuletzt, gleiches Flugzeug wie an den
    //    anderen Tagen dieses Flugs, Flugzeuge der Basis vor freien, schon fliegende vor stehenden (so bleiben Flugzeuge frei).
    //    Lange Strecken zuerst: sie brauchen Langstreckenflugzeuge, kurze können fast jedes Flugzeug nehmen.
    const idx = new Map(s.fleet.map((a, i) => [a.id, i])), same = {}, ddR = new Map(fr.map(r => [r.id, dist(r.a, r.b)]));
    rest.forEach((c, i) => { c.i = i; });
    rest.sort((x, y) => (ddR.get(y.r.id) > 3000) - (ddR.get(x.r.id) > 3000) || (ddR.get(x.r.id) > 3000 ? ddR.get(y.r.id) - ddR.get(x.r.id) : 0) || x.i - y.i);
    for (const c of rest) {
      const { r, f, l, d } = c, dd = dist(r.a, r.b), frR = isFr(s, r), k = r.id + '|' + l, pref = same[k] || [], bid = r.brand || 'main';
      const cand = s.fleet.filter(a => {
        if (base[a.id] && base[a.id] !== r.a) return false;
        if (a.only != null && a.only !== r.id) return false;
        if ((a.brand || 'main') !== bid || !fitsSize(a, f.size)) return false;
        const q = r.id + '|' + a.type + '|' + frR; let v = okC.get(q); if (v == null) { v = canR(s, r, a, frR); okC.set(q, v); } return v;
      });
      const key = a => [waste(a, dd) ? 1 : 0, dd >= 3000 && AC[a.type].range <= 9000 ? 1 : 0, a.res ? 1 : 0, pref.includes(a.id) ? 0 : 1, base[a.id] ? 0 : 1, U[a.id] ? 0 : 1, U[a.id] || 0, idx.get(a.id)];
      cand.sort((x, y) => { const p = key(x), q = key(y); for (let i = 0; i < 8; i++) if (p[i] !== q[i]) return p[i] - q[i]; return 0; });
      const a = cand.find(a => !tryA(r, f, l, d, a));
      if (a) (same[k] = same[k] || []).push(a.id); else R.get(r.id).miss.push({ l, d, why: missWhy(s, r, f, d, cand.length) });
    }
    if (!opt.dry) {
      for (const [, o] of R) {
        const r = o.r, ids = []; for (const p of o.plan) if (!ids.includes(p.ac)) ids.push(p.ac);
        r.plan = o.plan; r.alloc = o.alloc; r.freq = Math.max(1, o.plan.length); r.ac = ids.length ? ids : (r.ac || []).filter(id => acById(s, id));
        if (o.miss.length) r.miss = o.miss; else delete r.miss;
      }
      for (const a of s.fleet) if (!a.base && base[a.id]) a.base = base[a.id];
    }
    return R;
  }
  // Grund für einen nicht besetzten Flug, in einfachen Worten
  function missWhy(s, r, f, d, nCand) {
    const dd = dist(r.a, r.b), p0 = poolOf(s, r)[0], t = p0 && !waste(p0, dd) ? p0.type : suitableType(dd, r.a, r.b), rot = rotation(r.a, r.b, t, f.dep, s.week, mOfR(r));
    const n = flCount(r) + (r.flx ? activeX(s, r).reduce((x, g) => x + g.days.length, 0) : 0), per = Math.max(1, Math.min(Math.floor(WEEK_H / rot.rt + 1e-9), 7 * Math.max(1, Math.floor(24 / rot.rt + 1e-9))));
    const need = Math.ceil(n / per), nm = `${r.a}–${r.b}`, city = AP[r.a].city;
    if (!nCand) return `In ${city} ist kein Flugzeug stationiert, das diese Strecke fliegen kann (Reichweite, Grösse, Piste).`;
    if (rot.rt >= 20) return `Ein Umlauf ${nm} dauert mit Bodenzeit ${dur(rot.rt)}: ein Flugzeug schafft höchstens ${per} Flüge pro Woche. Für ${n} Flüge braucht es ${need} Flugzeuge.`;
    return `${nCand === 1 ? 'Das einzige passende Flugzeug' : `Alle ${nCand} passenden Flugzeuge`} in ${city} ${nCand === 1 ? 'ist' : 'sind'} um ${hm(f.dep)} unterwegs (ein Umlauf ${nm} dauert ${dur(rot.rt)}). Ein weiteres Flugzeug löst das.`;
  }
  // Ein Durchlauf für alle Strecken mit Flugplan (nach jeder Änderung und jede Woche)
  const fpRealloc = s => { if (s.routes.some(r => r.fl && r.fl.length)) allocAll(s); };
  // Für netz.js (placeRoute): Wunschflüge dieser Strecke setzen, die anderen Strecken wie heute
  function placeFl(s, acs, r) {
    const sub = r.pool ? r : Object.assign({}, r, { pool: acs.map(a => a.id) });
    const o = allocAll(s, { dry: true, sub }).get(r.id) || { plan: [], alloc: {}, miss: [] };
    return { plan: o.plan, alloc: o.alloc, miss: o.miss };
  }
  // Prüfen und übernehmen. dry: nur prüfen. Abgelehnt wird nur bei Nachtflugverbot, vollen Slots oder einem fest gewählten Flugzeug,
  // das nicht kann. Fehlt ein Flugzeug, bleibt der Flug «nicht besetzt».
  function flApply(s, r, fl, dry) {
    if (!fl.length) return err('Mindestens ein Flug muss bleiben. Sonst schliesse die Route.');
    for (const f of fl) {
      if (!f.days.length) return err('Ein Flug braucht mindestens einen Tag.');
      if (!(f.dep >= 0 && f.dep < 24)) return err('Ungültige Abflugzeit.');
    }
    const tmp = Object.assign({}, r, { fl, pool: poolIds(r) });
    // Nachtflugverbot je neuem oder verschobenem Flug (bestehende Zeiten bleiben erlaubt, wie bisher)
    const had = new Set(flOf(s, r).map(f => f.dep));
    for (const f of fl) {
      if (had.has(f.dep)) continue;
      const a = flCands(s, tmp, f)[0];
      const rot = rotation(r.a, r.b, a ? a.type : acType(s, r), f.dep, s.week, mOfR(r));
      if (rot.problems.length) return err(rot.problems[0] + '.', { why: 'curfew' });
    }
    const o = allocAll(s, { dry: true, sub: tmp }).get(r.id), all = flList(s, tmp);
    const fx = o.miss.filter(m => m.fixed), fx0 = (r.miss || []).filter(m => m.fixed).length;
    if (fx.length > fx0) { const m = fx[0]; return err(`${FP.days[m.d]} ${hm(all[m.l].dep)}: ${m.why}.`, { why: 'place', miss: o.miss }); }
    tmp.freq = Math.max(1, o.plan.length);
    const q = slotQuote(s, tmp, r.id);
    if (!q.ok) { const f = q.full[0]; return err(`${AP[f.c].city} ist im Fenster ${WIN[f.w]} voll (Slots).`, { why: 'slot' }); }
    if (s.cash < q.cost) return err(`Zu wenig Geld für die Slots (${money(q.cost)}).`, { why: 'cash' });
    if (dry) return ok('', { cost: q.cost, plan: o.plan, miss: o.miss });
    applySlots(s, q);
    repaint(s, poolOf(s, r), r.brand);
    r.fl = cloneFl(fl); r.dep = fl[0].dep; delete r.deps;
    allocAll(s);
    const nm = (r.miss || []).length;
    return ok((q.cost ? `Flugplan gespeichert, Slots für ${money(q.cost)} gekauft.` : 'Flugplan gespeichert.') + (nm ? ` ${nFl(nm)} noch nicht besetzt (rot gestrichelt): «Flugzeug hinzufügen».` : ''), { cost: q.cost, miss: nm });
  }
  const rtOf = (s, id) => s.routes.find(x => x.id === id);
  // Flug l am Tag d auf Tag d2 um h2 verschieben (nur dieser eine Tag)
  function fpMove(s, rid, l, d, d2, h2, dry) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const fl = flOfE(s, r), f = fl[l]; if (!f && xOfL(s, r, l)) return err('Zusatzflüge änderst du im Menü «…» → Zusatzflüge.'); if (!f || !f.days.includes(d)) return err('Flug nicht gefunden.');
    h2 = ((Math.round(h2 * 4) / 4) % 24 + 24) % 24;
    if (d === d2 && Math.abs(f.dep - h2) < 0.01) return err('Gleiche Zeit.');
    if (f.days.length === 1 && d === d2) f.dep = h2;
    else {
      f.days = f.days.filter(x => x !== d);
      const t = fl.find(g => Math.abs(g.dep - h2) < 0.01 && (g.ac == null ? null : g.ac) === (f.ac == null ? null : f.ac) && (g.size || 'auto') === (f.size || 'auto'));
      if (t) { if (t.days.includes(d2)) return err('Zu dieser Zeit fliegt an diesem Tag schon ein Flug.'); t.days.push(d2); t.days.sort((x, y) => x - y); }
      else fl.push({ dep: h2, days: [d2], size: f.size || 'auto', ac: f.ac == null ? null : f.ac });
    }
    const fl2 = fl.filter(g => g.days.length);
    return flApplyE(s, r, fl2, dry);
  }
  // Flugzeug fest auf Flug l setzen (null = automatisch). Ist es auf einem anderen Flug dieser Route fest, wird getauscht.
  function fpSetAc(s, rid, l, acId, dry) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const fl = flOfE(s, r), f = fl[l]; if (!f) return err('Flug nicht gefunden.');
    if (acId != null) {
      const a = acById(s, acId); if (!a) return err('Flugzeug nicht gefunden.');
      const d = dist(r.a, r.b);
      if (AC[a.type].range < d) return err(`${a.type} hat zu wenig Reichweite.`, { why: 'range' });
      const cf = (r.ac || []).includes(a.id) ? '' : cantFly(a.type, r.a, r.b); if (cf) return err(cf + '.', { why: 'rwy' });
      const bw = acBrandBusy(s, a, r.brand || 'main', r.id); if (bw) return err(bw, { why: 'brand' });
      const other = fl.findIndex((g, i) => i !== l && g.ac === acId);
      if (other >= 0) fl[other].ac = f.ac == null ? null : f.ac; // tauschen
    }
    f.ac = acId == null ? null : acId;
    return flApplyE(s, r, fl, dry);
  }
  // ---------- Nachtrag 5 A: Standard 08:00 und automatische Ausweichzeit ----------
  // Ist ein neuer Flug zur Wunschzeit nicht machbar (Nachtflugverbot, Slots) oder findet sich kein Flugzeug, sucht der Planer
  // selbst die nächste machbare Zeit: zuerst in 15-Min.-Schritten bis ±3 h, dann stündlich über den ganzen Tag. Unter den
  // nächstgelegenen machbaren Zeiten (bis 1 h weiter weg) gewinnt die mit den besten Anschlüssen an der Basis.
  const FPA = { def: 8, step: 0.25, near: 3, win: 1, connMax: 3 };
  const hmod = h => ((Math.round(h * 4) / 4) % 24 + 24) % 24;
  function depCands(h0) {
    const out = [hmod(h0)], add = h => { h = hmod(h); if (!out.some(x => Math.abs(x - h) < 1e-6)) out.push(h); };
    for (let off = FPA.step; off <= 12 + 1e-9; off += FPA.step) { if (off > FPA.near && Math.abs(off - Math.round(off)) > 1e-6) continue; add(h0 + off); add(h0 - off); }
    return out;
  }
  // Anschlüsse an der Basis: Ankünfte anderer Strecken kurz vor dem Abflug, Abflüge kurz nach der Rückkehr (MCT bis 3 h)
  function connScore(s, r, dep) {
    const h = r.a, mct = mctOf(h), rot = rotation(r.a, r.b, acType(s, r), dep, s.week, mOfR(r));
    let n = 0;
    for (const r2 of s.routes) {
      if (r2.id === r.id || (r2.a !== h && r2.b !== h)) continue;
      const L = sched(s, r2).legs, arrs = r2.a === h ? L.map(l => l.arrA) : L.map(l => l.arrB), deps = r2.a === h ? L.map(l => l.dep) : L.map(l => l.depB);
      const w = 1 + 0.2 * Math.log(Math.max(1, baseDemand(r.b, r2.a === h ? r2.b : r2.a) / 100));
      if (arrs.some(a => { const x = mod24(dep - a); return x >= mct && x <= FPA.connMax; })) n += w;
      if (deps.some(d2 => { const x = mod24(d2 - rot.arrA); return x >= mct && x <= FPA.connMax; })) n += w;
    }
    return n;
  }
  // Einen Tag d zur Zeit h in die Liste c einfügen (an einen vorhandenen gleichen Flug anhängen oder neu)
  function flPut(c, h, d, size, ac, no) {
    const c2 = cloneFl(c), t = c2.find(g => Math.abs(g.dep - h) < 1e-6 && (g.size || 'auto') === (size || 'auto') && (g.ac == null ? null : g.ac) === (ac == null ? null : ac) && (no == null || g.no == null || g.no === no));
    if (t) { if (!t.days.includes(d)) { t.days.push(d); t.days.sort((x, y) => x - y); } return { c: c2, l: c2.indexOf(t) }; }
    const g = { dep: h, days: [d], size: size || 'auto', ac: ac == null ? null : ac }; if (no != null && !c2.some(x => x.no === no)) g.no = no;
    c2.push(g); return { c: c2, l: c2.length - 1 };
  }
  // Prüft (trocken), ob Tag d um h machbar UND besetzt ist. Gibt { c, l } oder null
  function tryDay(s, r, c, h, d, size, ac, no) {
    if (c.some(g => Math.abs(g.dep - h) < 1e-6 && g.days.includes(d))) return null;
    const P = flPut(c, h, d, size, ac, no), q = flApplyE(s, r, P.c, true);
    if (!q.ok) return null;
    if (!edInactive(r) && (q.miss || []).some(m => m.l === P.l && m.d === d)) return null;
    return P;
  }
  // Ausweichzeit für Tag d ab Wunschzeit h0. Gibt { c, h } oder null (dann: «nicht besetzt»)
  function placeDay(s, r, c, h0, d, size, ac, no) {
    const tmp = Object.assign({}, r, { fl: c });
    if (ac == null && !flCands(s, tmp, { size: size || 'auto', ac: null }).length) return null; // kein passendes Flugzeug in der Basis: keine Zeit hilft
    let best = null, first = null;
    for (const h of depCands(h0)) {
      const off = Math.min(Math.abs(h - hmod(h0)), 24 - Math.abs(h - hmod(h0)));
      if (first != null && off > first + FPA.win + 1e-9) break;
      const P = tryDay(s, r, c, h, d, size, ac, no); if (!P) continue;
      const sc = connScore(s, r, h) - off * 0.3; // Anschlüsse zählen, Nähe zur Wunschzeit auch
      if (first == null) first = off;
      if (!best || sc > best.sc + 1e-9) best = { c: P.c, h, sc };
    }
    return best;
  }
  // Fügt Tage days zur Wunschzeit h0 ein; besetzt nicht machbare Tage zur Ausweichzeit, sonst «nicht besetzt». Gibt { c, moved, keep, skip }
  function placeDays(s, r, c, h0, days, size, ac, no) {
    const moved = [], keep = [], skip = [];
    h0 = hmod(h0);
    for (const d of days) {
      const P = tryDay(s, r, c, h0, d, size, ac, no);
      if (P) { c = P.c; continue; }
      const A = placeDay(s, r, c, h0, d, size, ac, no);
      if (A) { c = A.c; moved.push({ d, h: A.h }); continue; }
      // Kein Flugzeug zu keiner Zeit: zur Wunschzeit als «nicht besetzt» stehen lassen (falls Verbot/Slots das erlauben)
      //    Verbietet die Wunschzeit das, nächste erlaubte Zeit.
      let why = '', put = false;
      for (const h of depCands(h0)) {
        if (c.some(g => Math.abs(g.dep - h) < 1e-6 && g.days.includes(d))) continue;
        const U = flPut(c, h, d, size, ac, no), q = flApplyE(s, r, U.c, true);
        if (q.ok) { c = U.c; keep.push(d); if (h !== h0) moved.push({ d, h, no: true }); put = true; break; }
        if (!why) why = q.msg.replace(/\.$/, '');
      }
      if (!put) skip.push(`${FP.days[d]} ${hm(h0)}: ${why}`);
    }
    return { c, moved, keep, skip };
  }
  // «08:00 belegt, gelegt auf 09:15» (Tage mit gleicher neuer Zeit zusammen)
  function movedTxt(h0, moved) {
    const by = {}; for (const m of moved) { const k = m.h + (m.no ? 'n' : ''); (by[k] = by[k] || { h: m.h, no: m.no, d: [] }).d.push(FP.days[m.d]); }
    return Object.values(by).map(b => `${b.d.length === 7 ? 'Täglich' : b.d.join(', ')} ${hm(h0)} ${b.no ? 'nicht möglich (Nachtflugverbot oder Slots)' : 'belegt'}, gelegt auf ${hm(b.h)}`).join('. ');
  }
  function fpAdd(s, rid, w) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const days = Array.from(new Set((w.days || []).filter(d => d >= 0 && d < 7))).sort((x, y) => x - y);
    if (!days.length) return err('Wähle mindestens einen Tag.');
    const h0 = hmod(w.dep == null || w.dep === '' ? FPA.def : +w.dep), size = FP.size[w.size] ? w.size : 'auto', ac = w.ac == null || w.ac === '' ? null : +w.ac;
    const R = placeDays(s, r, flOfE(s, r), h0, days, size, ac);
    if (R.skip.length >= days.length) { const res = err(R.skip.join('. ') + '.'); res.tips = fpSuggest(s, r, { dep: h0, days, size, ac }); return res; }
    const res = flApplyE(s, r, R.c);
    if (res.ok && (R.moved.length || R.skip.length)) res.msg = `${movedTxt(h0, R.moved)}${R.moved.length ? '. ' : ''}${R.skip.length ? 'Nicht eingefügt: ' + R.skip.join('; ') + '. ' : ''}${res.msg}`;
    return res;
  }
  function fpDays(s, rid, l, days) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const fl = flOfE(s, r); if (!fl[l]) return err('Flug nicht gefunden.');
    const want = Array.from(new Set(days)).filter(d => d >= 0 && d < 7).sort((x, y) => x - y), f = fl[l], add = want.filter(d => !f.days.includes(d));
    f.days = want.filter(d => f.days.includes(d));
    let c = fl; if (!f.days.length) c = fl.filter((g, i) => i !== l);
    if (add.length) {
      const R = placeDays(s, r, c, f.dep, add, f.size, f.ac, f.no);
      const res = flApplyE(s, r, R.c);
      if (res.ok && R.moved.length) res.msg = movedTxt(f.dep, R.moved) + '. ' + res.msg;
      return res;
    }
    return flApplyE(s, r, c);
  }
  function fpDel(s, rid, l) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const fl = flOfE(s, r); if (!fl[l]) return err('Flug nicht gefunden.');
    fl.splice(l, 1); return flApplyE(s, r, fl);
  }
  function fpSize(s, rid, l, size) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const fl = flOfE(s, r); if (!fl[l] || !FP.size[size]) return err('Ungültig.');
    fl[l].size = size; return flApplyE(s, r, fl);
  }
  // Zurück zum einfachen Plan (Frequenz und Abflugwellen)
  function fpReset(s, rid) {
    const r = rtOf(s, rid); if (!r || !r.fl) return err('Diese Strecke hat keinen eigenen Flugplan.');
    delete r.fl; delete r.sea; delete r.flx; delete r._ed; const acs = (r.ac || []).map(id => acById(s, id)).filter(Boolean);
    assignPlan(s, acs, r, r.id); toFl(s, r); fpRealloc(s); return ok('Flugplan neu nach Frequenz aufgebaut.');
  }
  // Vorschläge, wenn ein Wunschflug nicht passt: andere Zeit, freies Flugzeug, Typ leasen
  function fpSuggest(s, r, f) {
    const tips = [], base = flOfE(s, r).filter(g => g.dep !== f.dep || g.days.join() !== f.days.join());
    const tryFl = g => flApplyE(s, r, base.concat([g]), true).ok;
    for (const dh of [0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 3, -3]) {
      const h = ((f.dep + dh) % 24 + 24) % 24;
      if (tryFl(Object.assign({}, f, { dep: h }))) { tips.push({ k: 'time', dep: h, t: `Abflug ${hm(h)} statt ${hm(f.dep)}` }); if (tips.length >= 2) break; }
    }
    const idle = s.fleet.filter(a => !s.routes.some(x => x.alloc && x.alloc[a.id]) && AC[a.type].range >= dist(r.a, r.b) && !AC[a.type].freighter && !cantFly(a.type, r.a, r.b));
    if (idle.length) tips.push({ k: 'idle', ac: idle[0].id, t: `Freies Flugzeug ${idle[0].reg} (${idle[0].type}) einsetzen` });
    const type = suitableType(dist(r.a, r.b), r.a, r.b);
    tips.push({ k: 'lease', type, t: `${type} leasen (${money(AC[type].lease * 1000)} pro Woche, Kaution ${money(AC[type].lease * 4000)})` });
    return tips;
  }
  // Ein Flug im Detail: Flugzeug, sein Tagesumlauf, Auslastung, Ergebnis
  function flightInfo(s, rid, l, d) {
    const r = rtOf(s, rid); if (!r) return null;
    const fl = flAllE(s, r), f = fl[l]; if (!f) return null;
    const p = edInactive(r) ? null : (r.plan || []).find(x => x.d === d && (r.fl ? x.l === l : legacyHit(s, r, x, f)));
    const a = p ? acById(s, p.ac) : null, L = r.last;
    let day = [];
    if (a) {
      for (const x of s.routes) for (const q of x.plan || []) if (q.ac === a.id) {
        const ld = Math.floor((((q.st + tzOff(x.a, s.week)) % 168 + 168) % 168) / 24); // Ortstag des Abflugs
        if (ld === d) { const rot = rotation(x.a, x.b, a.type, ((q.st + tzOff(x.a, s.week)) % 24 + 24) % 24, s.week, mOfR(x)); day.push({ rt: x, st: q.st, dep: rot.dep, arrB: rot.arrB, depB: rot.depB, arrA: rot.arrA, me: q === p }); }
      }
      day.sort((x, y) => x.st - y.st);
    }
    const rot = rotation(r.a, r.b, a ? a.type : acType(s, r), f.dep, s.week, mOfR(r));
    const st = (flightStats(s, r) || {})[l + '|' + d];
    return { r, f, l, d, p, a, rot, day, lf: st ? st.lf : L ? L.lf : null, perFlight: st ? st.profit : L && r.freq ? L.profit / r.freq : null, st, fixed: f.ac != null, no: flNo(s, r, l), x: !!f.x, xi: f.xi, why: ((r.miss || []).find(m => m.l === l && m.d === d) || {}).why || null };
  }
  // Raster: alle Flüge einer Route mit Tag, Zeit, Flugzeug
  function gridOf(s, r) {
    const fl = flAllE(s, r), out = [], ina = edInactive(r), st = ina ? {} : (flightStats(s, r) || {});
    const off = (r.flx || []).map((x, xi) => Object.assign({}, x, { x: true, xi, off: true })).filter(x => !fl.some(g => g.x && g.xi === x.xi));
    fl.concat(off).forEach((f, i) => {
      const l = i < fl.length ? i : 1000 + f.xi;
      const a0 = f.ac != null ? acById(s, f.ac) : null;
      const rot0 = rotation(r.a, r.b, a0 ? a0.type : acType(s, r), f.dep, s.week, mOfR(r));
      for (const d of f.days) {
        const p = ina || f.off ? null : (r.plan || []).find(x => x.d === d && (r.fl ? x.l === l : legacyHit(s, r, x, f)));
        const a = p ? acById(s, p.ac) : null;
        const ms = !p && !ina && !f.off ? (r.miss || []).find(m => m.l === l && m.d === d) : null;
        const rot = a && (!a0 || a0.type !== a.type) ? rotation(r.a, r.b, a.type, f.dep, s.week, mOfR(r)) : rot0; // Balken mit dem echten Flugzeug
        out.push({ l, d, dep: f.dep, blk: rot.blk, rt: rot.rt, wt: rot.wait, arrB: rot.arrB, arrA: rot.arrA, ac: a ? a.id : null, reg: a ? a.reg : null, type: a ? a.type : null, fixed: f.ac != null, ok: ina || f.off ? null : !!p, why: ms ? ms.why : null,
          no: flNo(s, r, l, f), x: !!f.x, xi: f.xi, off: !!f.off, from: f.from, until: f.until, tag: f.tag, st: st[l + '|' + d] || null });
      }
    });
    return { fl, cells: out, ina };
  }

  // ---------- Nachtrag 2b: Zusatzflüge, Sommer/Winter, Flugnummern, Kopieren/Einfügen, Rückgängig ----------
  // Zusatzflüge: r.flx = [{ dep, days, size, from, until, tag, no }] – gelten nur im Zeitraum (Wochen from..until)
  // Saison: r.sea = { cur: 'S'|'W', S: fl, W: fl }; r._ed = gerade bearbeitete Saison (Oberfläche)
  let fpW = null; // Woche für activeX (beim Saisonwechsel: nächste Woche)
  function activeX(s, r) {
    const wk = fpW != null ? fpW : s.week;
    return (r.flx || []).map((x, xi) => ({ x, xi })).filter(o => o.x.from <= wk && o.x.until >= wk)
      .map(o => ({ dep: o.x.dep, days: o.x.days.slice(), size: o.x.size || 'auto', ac: null, no: o.x.no, x: true, xi: o.xi, from: o.x.from, until: o.x.until, tag: o.x.tag }));
  }
  const edInactive = r => !!(r.sea && r._ed && r._ed !== r.sea.cur);
  const flOfE = (s, r) => edInactive(r) ? cloneFl(r.sea[r._ed] || []) : flOf(s, r);
  const flAllE = (s, r) => edInactive(r) ? flOfE(s, r) : flOf(s, r).concat(activeX(s, r));
  const xOfL = (s, r, l) => { const a = flAllE(s, r)[l]; return a && a.x ? a : null; };
  function flApplyE(s, r, fl, dry) {
    if (!edInactive(r)) { const res = flApply(s, r, fl, dry); if (res.ok && !dry && r.sea) r.sea[r.sea.cur] = cloneFl(fl); return res; }
    if (!fl.length) return err('Mindestens ein Flug muss bleiben.');
    const keep = { fl: r.fl, plan: r.plan, alloc: r.alloc, freq: r.freq, ac: r.ac, dep: r.dep };
    const chk = flApply(s, r, fl, true); Object.assign(r, keep);
    if (!chk.ok) return chk;
    if (dry) return ok('', { cost: chk.cost });
    r.sea[r._ed] = cloneFl(fl);
    return ok(`${SEA_NAME[r._ed]}flugplan gespeichert. Er gilt ab dem Saisonwechsel.`);
  }
  // Flugnummern: Kürzel der Airline + Nummer. Automatisch: Strecke × 10 + 100, Hinflug ungerade, Rückflug gerade
  function airCode(s) {
    if (s.code) return s.code;
    const w = String(s.name || 'Airlinespieli').toUpperCase().replace(/[^A-Z ]/g, '').split(' ').filter(Boolean);
    return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || 'AH').slice(0, 2)).padEnd(2, 'X');
  }
  function flNo(s, r, l, f) {
    f = f || flAllE(s, r)[l];
    if (f && f.no != null) return f.no;
    return 100 + ((r.id - 1) % 89) * 10 + 2 * (l >= 1000 ? 4 + (l - 1000) : l) + 1;
  }
  const flLabel = (s, r, l, f) => `${airCode(s)} ${flNo(s, r, l, f)}`;
  function fpNo(s, rid, l, no) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    no = Math.round(+no); if (!(no >= 1 && no <= 9999)) return err('Flugnummer 1 bis 9999.');
    const X = xOfL(s, r, l); if (X) { r.flx[X.xi].no = no; return ok(`Flugnummer ${airCode(s)} ${no}.`); }
    const fl = flOfE(s, r); if (!fl[l]) return err('Flug nicht gefunden.');
    fl[l].no = no;
    const res = flApplyE(s, r, fl); return res.ok ? ok(`Flugnummer ${airCode(s)} ${no} (Rückflug ${no + 1}).`) : res;
  }
  function fpCode(s, code) { code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); if (code.length < 2) return err('Kürzel mit 2 oder 3 Zeichen.'); s.code = code; return ok(`Airline-Kürzel ${code}.`); }

  // Saison: Sommer ab letztem Sonntag im März, Winter ab letztem Sonntag im Oktober
  const SEA_NAME = { S: 'Sommer', W: 'Winter' };
  const lastSun = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0, 12)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
  function seaOf(week) { const sun = weekDate(week).getTime() + 6 * 864e5, y = new Date(sun).getUTCFullYear(); return sun >= lastSun(y, 2) && sun < lastSun(y, 9) ? 'S' : 'W'; }
  function seaNext(s) { const c = seaOf(s.week); for (let w = s.week + 1; w < s.week + 60; w++) if (seaOf(w) !== c) return w; return s.week + 26; }
  function fpSeaOn(s, rid) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    if (r.sea) return err('Sommer- und Winterflugplan sind schon an.');
    const fl = flOf(s, r), cur = seaOf(s.week);
    if (!r.fl) { const res = flApply(s, r, fl); if (!res.ok) return res; }
    r.sea = { cur, S: cloneFl(fl), W: cloneFl(fl) };
    return ok(`Zwei Pläne: ${SEA_NAME[cur]} gilt jetzt, ${SEA_NAME[cur === 'S' ? 'W' : 'S']} ab ${weekLabel(s, seaNext(s))} (vorerst eine Kopie).`);
  }
  function fpSeaOff(s, rid) { const r = rtOf(s, rid); if (!r || !r.sea) return err('Kein Saisonplan.'); delete r.sea; delete r._ed; return ok('Nur noch ein Flugplan für das ganze Jahr.'); }
  function fpSeaCopy(s, rid, to) {
    const r = rtOf(s, rid); if (!r || !r.sea || !SEA_NAME[to]) return err('Kein Saisonplan.');
    const from = to === 'S' ? 'W' : 'S', src = from === r.sea.cur ? flOf(s, r) : cloneFl(r.sea[from] || []);
    if (to === r.sea.cur) { const res = flApply(s, r, src); if (!res.ok) return res; }
    r.sea[to] = cloneFl(src);
    return ok(`${SEA_NAME[to]}flugplan = Kopie des ${SEA_NAME[from]}flugplans.`);
  }
  function fpEdit(s, rid, sea) { const r = rtOf(s, rid); if (!r || !r.sea) return err('Kein Saisonplan.'); if (sea === r.sea.cur || !SEA_NAME[sea]) delete r._ed; else r._ed = sea; return ok(''); }
  // Wöchentlich (woche.js): Saisonwechsel und Beginn/Ende von Zusatzflügen für die nächste Woche
  function fpTick(s, news) {
    for (const r of s.routes) {
      if (!r.sea && !r.flx) continue;
      const nw = s.week + 1;
      if (r.sea) {
        const c = seaOf(nw);
        if (c !== r.sea.cur) {
          r.sea[r.sea.cur] = cloneFl(flOf(s, r));
          const nx = r.sea[c], old = r.sea.cur; r.sea.cur = c; if (r._ed === c) delete r._ed;
          if (nx && nx.length) {
            fpW = nw; const res = flApply(s, r, nx); fpW = null;
            if (res.ok) news.push({ t: 'info', m: `${routeName(r)}: ${SEA_NAME[c]}flugplan gilt ab jetzt.` });
            else { r.sea.cur = old; news.push({ t: 'warn', m: `${routeName(r)}: ${SEA_NAME[c]}flugplan passt nicht (${res.msg}) – ${SEA_NAME[old]}plan läuft weiter.` }); }
          }
        }
      }
      if (r.flx) {
        r.flx = r.flx.filter(x => x.until >= nw); // abgelaufene Zusatzflüge entfernen
        const sig = r.flx.map((x, i) => x.from <= nw && x.until >= nw ? i : '').join(',');
        if (sig !== (r._xs || '')) {
          r._xs = sig; fpW = nw; const res = flApply(s, r, flOf(s, r)); fpW = null;
          if (!res.ok) news.push({ t: 'warn', m: `${routeName(r)}: Zusatzflüge nicht möglich (${res.msg}).` });
        }
        if (!r.flx.length) { delete r.flx; delete r._xs; }
      }
    }
    // Jede Woche neu zuteilen: neue, zurückgegebene oder freie Flugzeuge, Zusatzflüge, Saison
    const miss0 = s.routes.reduce((x, r) => x + (r.miss || []).length, 0);
    fpW = s.week + 1; try { fpRealloc(s); } finally { fpW = null; }
    const miss1 = s.routes.reduce((x, r) => x + (r.miss || []).length, 0);
    if (miss1 && miss1 !== miss0) news.push({ t: 'warn', m: `Flugplan: ${nFl(miss1)} nicht besetzt. Unter Routen → Flugplan rot gestrichelt, mit «Flugzeug hinzufügen».` });
  }
  // Zeiträume für Zusatzflüge: Anlässe oder freie Wochen
  const XTAG = { ramadan: 'Ramadan', hajj: 'Hajj', sommer: 'Sommerferien', ski: 'Skisaison', weihnacht: 'Weihnachten', frei: 'Zeitraum' };
  function xRange(s, tag) {
    const wy = w => ((w - 1) % 52) + 1, test = {
      ramadan: w => islamPhase(w) < 29.5, hajj: w => { const p = islamPhase(w); return p >= 80 && p < 113; },
      sommer: w => wy(w) >= 27 && wy(w) <= 33, ski: w => wy(w) >= 51 || wy(w) <= 14, weihnacht: w => wy(w) >= 51 || wy(w) <= 1,
    }[tag];
    if (!test) return null;
    let a = null; for (let w = s.week; w < s.week + 70; w++) { if (test(w)) { if (a == null) a = w; } else if (a != null) return { from: a, until: w - 1 }; }
    return a != null ? { from: a, until: a + 8 } : null;
  }
  function fpXAdd(s, rid, o) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const R = o.tag && o.tag !== 'frei' ? xRange(s, o.tag) : { from: Math.round(+o.from), until: Math.round(+o.until) };
    if (!R || !(R.from >= s.week) || !(R.until >= R.from)) return err('Zeitraum ungültig (frühestens diese Woche).');
    const days = Array.from(new Set(o.days || [])).filter(d => d >= 0 && d < 7).sort((x, y) => x - y); if (!days.length) return err('Wähle mindestens einen Tag.');
    const X = { dep: ((Math.round(+o.dep * 4) / 4) % 24 + 24) % 24, days, size: FP.size[o.size] ? o.size : 'auto', from: R.from, until: R.until, tag: o.tag || 'frei' };
    if (!(X.dep >= 0)) return err('Abflugzeit fehlt.');
    const base = flOf(s, r), keep = r.flx;
    r.flx = (r.flx || []).concat([X]);
    fpW = R.from; const chk = flApply(s, r, base, true); fpW = null;
    if (!chk.ok) { if (keep) r.flx = keep; else delete r.flx; return chk; }
    if (!r.fl) { const res = flApply(s, r, base); if (!res.ok) { if (keep) r.flx = keep; else delete r.flx; return res; } }
    if (R.from <= s.week) { const res = flApply(s, r, base); if (!res.ok) { if (keep) r.flx = keep; else delete r.flx; return res; } r._xs = null; }
    return ok(`Zusatzflug ${hm(X.dep)} (${XTAG[X.tag]}) von ${weekLabel(s, R.from)} bis ${weekLabel(s, R.until)}.`);
  }
  function fpXDel(s, rid, xi) {
    const r = rtOf(s, rid); if (!r || !r.flx || !r.flx[xi]) return err('Zusatzflug nicht gefunden.');
    r.flx.splice(xi, 1); if (!r.flx.length) delete r.flx;
    const res = flApply(s, r, flOf(s, r)); return res.ok ? ok('Zusatzflug gelöscht.') : res;
  }

  // Einfügen: items [{ dep, size, ac, no }] auf Tage days. Jede Einfügung einzeln geprüft (wie beim Ziehen).
  function fpPaste(s, rid, items, days, dry) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    if (!items || !items.length) return err('Nichts kopiert.');
    if (!days || !days.length) return err('Klicke zuerst auf die Tage, auf die eingefügt werden soll.');
    let fl = flOfE(s, r); const done = [], skip = [], moved = [];
    for (const d of days) for (const it of items) {
      const dep = ((Math.round(it.dep * 4) / 4) % 24 + 24) % 24;
      const same = g => Math.abs(g.dep - dep) < 0.01 && (it.no == null || g.no == null || g.no === it.no);
      if (fl.some(g => same(g) && g.days.includes(d))) { skip.push(`${FP.days[d]} ${hm(dep)}: schon vorhanden`); continue; }
      const tries = it.ac != null ? [it.ac, null] : [null];
      let okk = false, why = '', unst = null;
      for (const ac of tries) {
        const c = cloneFl(fl); let t = c.find(g => same(g) && (g.ac == null ? null : g.ac) === ac && (g.size || 'auto') === (it.size || 'auto'));
        if (t) { t.days.push(d); t.days.sort((x, y) => x - y); } else { t = { dep, days: [d], size: it.size || 'auto', ac }; if (it.no != null && !c.some(x => x.no === it.no)) t.no = it.no; c.push(t); }
        const res = flApplyE(s, r, c, true);
        if (res.ok) {
          const li = c.indexOf(t);
          if (!dry && !edInactive(r) && (res.miss || []).some(m => m.l === li && m.d === d)) { if (!unst) unst = c; continue; } // ohne Flugzeug: Ausweichzeit suchen
          fl = c; okk = true; break;
        }
        why = res.msg.replace(/\.$/, '');
      }
      // Nachtrag 5 A: zur Wunschzeit nicht machbar oder ohne Flugzeug → nächste machbare Zeit mit guten Anschlüssen
      if (!okk && !dry) {
        const A = placeDay(s, r, fl, dep, d, it.size || 'auto', null, it.no);
        if (A) { fl = A.c; okk = true; moved.push({ d, h: A.h, h0: dep }); }
        else if (unst) { fl = unst; okk = true; }
      }
      if (okk) done.push(`${FP.days[d]} ${hm(dep)}`); else skip.push(`${FP.days[d]} ${hm(dep)}: ${why.replace(/^(Mo|Di|Mi|Do|Fr|Sa|So) \d\d:\d\d(?: \(Zusatzflug\))?: /, '')}`);
    }
    const lines = skip.length ? ' Nicht eingefügt:\n' + skip.slice(0, 7).join('\n') + (skip.length > 7 ? `\n… und ${skip.length - 7} weitere` : '') : '';
    if (!done.length) return err(`Nichts eingefügt.${lines}`, { skip });
    if (dry) return ok('', { n: done.length, skip });
    const res = flApplyE(s, r, fl); if (!res.ok) return res;
    const nm = (r.miss || []).length;
    const mv = [...new Set(moved.map(m => m.h0))].map(h0 => movedTxt(h0, moved.filter(m => m.h0 === h0))).join('. ');
    return ok(`${nFl(done.length)} eingefügt.${mv ? ' ' + mv + '.' : ''}${nm ? ` ${nFl(nm)} noch nicht besetzt: «Flugzeug hinzufügen».` : ''}${lines}`, { n: done.length, skip, moved });
  }
  // Mehrere Flüge löschen: sel [{ l, d }]
  function fpDelMany(s, rid, sel) {
    const r = rtOf(s, rid); if (!r) return err('Route nicht gefunden.');
    const all = flAllE(s, r), fl = flOfE(s, r), nb = fl.length; let n = 0;
    for (const { l, d } of sel) {
      if (l < nb) { if (fl[l] && fl[l].days.includes(d)) { fl[l].days = fl[l].days.filter(x => x !== d); n++; } }
      else { const X = all[l]; if (X && X.x && r.flx[X.xi]) { r.flx[X.xi].days = r.flx[X.xi].days.filter(x => x !== d); n++; } }
    }
    if (r.flx) { r.flx = r.flx.filter(x => x.days.length); if (!r.flx.length) delete r.flx; }
    const rest = fl.filter(g => g.days.length);
    if (!rest.length) return err('Mindestens ein Flug muss bleiben. Sonst schliesse die Strecke.');
    const res = flApplyE(s, r, rest); return res.ok ? ok(`${nFl(n)} gelöscht.`) : res;
  }
  // Plan einer anderen Strecke übernehmen (Zeiten mit Versatz in Stunden)
  function fpTake(s, rid, srcRid, off) {
    const r = rtOf(s, rid), q = rtOf(s, srcRid); if (!r || !q || r === q) return err('Strecke wählen.');
    off = +off || 0;
    const items = []; const src = flOf(s, q);
    const fl0 = src.map(f => ({ dep: ((f.dep + off) % 24 + 24) % 24, days: f.days.slice(), size: f.size || 'auto', ac: null }));
    const full = flApplyE(s, r, fl0); if (full.ok) return ok(`Flugplan von ${routeName(q)} übernommen${off ? ` (${off > 0 ? '+' : ''}${off} h)` : ''}.`);
    // Passt nicht alles: Flug für Flug einfügen, was geht
    for (const f of fl0) items.push(f);
    let fl = [], done = 0, skip = [];
    for (const f of items) for (const d of f.days) {
      const c = cloneFl(fl), t = c.find(g => Math.abs(g.dep - f.dep) < 0.01); if (t) t.days.push(d); else c.push({ dep: f.dep, days: [d], size: f.size, ac: null });
      const res = c.length ? flApplyE(s, r, c, true) : { ok: false };
      if (res.ok) { fl = c; done++; } else skip.push(`${FP.days[d]} ${hm(f.dep)}`);
    }
    if (!done) return err(`Nichts übernommen: ${full.msg}`);
    const res = flApplyE(s, r, fl); if (!res.ok) return res;
    return ok(`${nFl(done)} von ${routeName(q)} übernommen, ${skip.length} passten nicht (z. B. ${skip.slice(0, 2).join(', ')}).`);
  }
  // Schnappschuss für Rückgängig / Wiederholen
  const jcopy = x => x == null ? null : JSON.parse(JSON.stringify(x));
  const nFl = n => n === 1 ? '1 Flug' : `${n} Flüge`;
  const SNAP_K = ['fl', 'pool', 'sea', 'flx', '_ed', 'plan', 'alloc', 'freq', 'ac', 'dep', 'deps', 'miss'];
  // Schnappschuss: der ganze Planzustand der Strecke, damit auch ein alter Automatik-Plan exakt zurückkommt
  function fpSnap(s, rid) { const r = rtOf(s, rid); if (!r) return null; const o = { rid, v: {} }; for (const k of SNAP_K) if (r[k] !== undefined) o.v[k] = jcopy(r[k]); return o; }
  function fpRestore(s, snap) {
    const r = snap && rtOf(s, snap.rid); if (!r) return err('Strecke gibt es nicht mehr.');
    const now = fpSnap(s, snap.rid);
    const set = x => { for (const k of SNAP_K) { if (x.v[k] !== undefined) r[k] = jcopy(x.v[k]); else delete r[k]; } r._xs = null; };
    set(snap);
    // Flugzeuge, die inzwischen anderswo fliegen, dürfen nicht doppelt belegt werden
    if (r.fl) { allocAll(s); return ok('Rückgängig gemacht.'); }
    else if (Object.keys(r.alloc || {}).some(id => s.routes.some(x => x !== r && x.alloc && x.alloc[id]))) { set(now); return err('Geht nicht mehr: ein Flugzeug fliegt inzwischen eine andere Strecke.'); }
    return ok('Rückgängig gemacht.');
  }
  // Geschätzte Zahlen pro Flug: Auslastung der Strecke, verteilt nach der Nachfrage zur Abflugzeit
  const bandAt = (p, h) => { if (h < 5 || h >= 23.5) return p[0] * 0.3; let bi = 0, bd = 99; BANDS.forEach((b, i) => { const x = Math.abs(b - h); if (x < bd) { bd = x; bi = i; } }); return p[bi]; };
  function demandCurve(r) { const pY = profile(r.a, r.b, 'Y'), pJ = profile(r.a, r.b, 'J'); return Array.from({ length: 24 }, (_, h) => 0.8 * bandAt(pY, h + 0.5) + 0.2 * bandAt(pJ, h + 0.5)); }
  function flightStats(s, r) {
    const L = r.last; if (!L || !L.seats || !r.freq) return null;
    const fl = flAllE(s, r), cur = demandCurve(r), cells = [];
    fl.forEach((f, l) => { for (const d of f.days) cells.push({ k: l + '|' + d, w: cur[Math.floor(f.dep) % 24] }); });
    if (!cells.length) return null;
    const mw = cells.reduce((x, c) => x + c.w, 0) / cells.length, seat = L.seats / Math.max(1, r.freq) / 2, pax = L.paxY + L.paxJ, fare = pax ? (L.rev - (L.cargo ? L.cargo.rev : 0) - (L.anc || 0)) / pax : 0;
    const out = {}, lf0 = L.lf, full = cells.filter(c => clamp(lf0 * c.w / mw, 0, 1) >= 0.98), fw = full.reduce((x, c) => x + c.w, 0);
    for (const c of cells) {
      const lf = clamp(lf0 * (0.6 + 0.4 * c.w / mw), 0.03, 1);
      const p = lf * seat * 2, spill = fw && lf >= 0.98 ? (L.spill || 0) * c.w / fw : 0;
      out[c.k] = { lf, pax: Math.round(p), spill: Math.round(spill), profit: L.profit / r.freq + (p - lf0 * seat * 2) * fare };
    }
    return out;
  }
  // Warnungen im Streckenkopf
  function routeWarn(s, r) {
    const out = [], G0 = gridOf(s, r), cells = G0.cells.filter(c => !c.off);
    if (!cells.length) return out;
    const acs = new Set(cells.filter(c => c.ac != null).map(c => c.ac));
    if (acs.size === 1 && cells.length >= 12) out.push(`1 Flugzeug für ${cells.length} Flüge, keine Reserve`);
    const miss = cells.filter(c => c.ok === false).length; if (miss) out.push(`${nFl(miss)} nicht besetzt`);
    const empty = [0, 1, 2, 3, 4, 5, 6].filter(d => !cells.some(c => c.d === d)).length;
    if (empty && cells.length >= 4) out.push(`${empty} Tag${empty > 1 ? 'e' : ''} ohne Flug`);
    for (let d = 0; d < 7; d++) { const t = cells.filter(c => c.d === d).map(c => c.dep).sort((x, y) => x - y); if (t.some((x, i) => i && x - t[i - 1] < 0.75)) { out.push('Abflüge zu dicht beieinander'); break; } }
    const L = r.last; if (L && L.seats) { if (L.lf >= 0.97 && (L.spill || 0) > 20) out.push(`voll, ${fmt(L.spill)} abgewiesen`); else if (L.lf < 0.5) out.push('schwach ausgelastet'); }
    return out;
  }

  // ---------- Nachtrag 4 A: Basis-Pool, «Flugzeug hinzufügen», Flotte als Folge, Umstellung ----------
  const missN = s => s.routes.reduce((x, r) => x + (r.miss || []).length, 0);
  const servedN = s => s.routes.reduce((x, r) => x + (r.plan || []).length, 0);
  // Alte Strecke (Frequenz-Plan) → Wunschflüge; ihre Flugzeuge werden in der Basis der Strecke stationiert
  function toFl(s, r) {
    for (const id of uniq(r.pool || r.ac || [])) { const a = acById(s, id); if (a && !a.base) a.base = r.a; }
    delete r.pool;
    if (!r.fl && r.plan && r.plan.length) { r.fl = flOf(s, r); delete r.deps; }
  }
  // Basis eines Flugzeugs (null: frei, an jeder Basis einsetzbar)
  function acBase(s, a) {
    if (a.base) return a.base;
    const u = s.routes.find(r => r.alloc && r.alloc[a.id]); return u ? u.a : null;
  }
  const acUse = (s, a) => clamp(usedHours(s, a.id, null) / WEEK_H, 0, 1);
  const acRoutes = (s, a) => s.routes.filter(r => r.alloc && r.alloc[a.id]);
  // Flugzeug vorübergehend ändern (Vorschau), danach exakt zurück
  function tmpAc(a, patch, fn) {
    const K = Object.keys(patch), old = K.map(k => [k, Object.prototype.hasOwnProperty.call(a, k), a[k]]);
    for (const k of K) { if (patch[k] === undefined) delete a[k]; else a[k] = patch[k]; }
    try { return fn(); } finally { for (const [k, had, v] of old) { if (had) a[k] = v; else delete a[k]; } }
  }
  // Flugzeug in der Basis dieser Strecke stationieren (Basiswechsel, Reserve und «nur Strecke X» fallen weg), dann neu zuteilen
  function poolAdd(s, rid, acId, base0) {
    const r = rtOf(s, rid), a = acById(s, acId); if (!r || !a) return err('Nicht gefunden.');
    const d = dist(r.a, r.b);
    if (AC[a.type].range < d) return err(`${a.type} hat zu wenig Reichweite (${fmt(AC[a.type].range)} km, nötig ${fmt(d)} km).`);
    const cf = cantFly(a.type, r.a, r.b); if (cf) return err(cf + '.');
    if (!AC[a.type].freighter !== !isFr(s, r) && poolOf(s, r).length) return err(AC[a.type].freighter ? 'Ein Frachter passt nicht auf eine Passagierstrecke.' : 'Diese Strecke fliegt mit Frachtern.');
    const sv0 = base0 ? base0.mine : (r.plan || []).length, oth0 = base0 ? base0.all - base0.mine : servedN(s) - sv0;
    toFl(s, r);
    const moved = a.base && a.base !== r.a ? a.base : null;
    a.base = r.a; delete a.res;
    if (a.only != null && a.only !== r.id) delete a.only;
    repaint(s, [a], r.brand);
    allocAll(s);
    const got = (r.plan || []).length - sv0, left = (r.miss || []).length, lost = oth0 - (servedN(s) - (r.plan || []).length);
    return ok(`${a.reg} (${a.type}) ${moved ? `wechselt von ${AP[moved].city} nach ${AP[r.a].city}` : `ist in ${AP[r.a].city} stationiert`}: ${got > 0 ? `+${nFl(got)} auf ${routeName(r)} besetzt` : `besetzt auf ${routeName(r)} nichts (zu diesen Zeiten unterwegs)`}${left ? `, noch ${nFl(left)} offen` : ', alle Flüge besetzt'}.${lost > 0 ? ` Achtung: auf anderen Strecken fehlen jetzt ${nFl(lost)}.` : ''}`, { got });
  }
  // Feste Zuteilung auf dieser Strecke lösen (das Flugzeug bleibt im Pool seiner Basis)
  function poolDel(s, rid, acId) {
    const r = rtOf(s, rid); if (!r) return err('Strecke nicht gefunden.');
    for (const f of r.fl || []) if (f.ac === acId) f.ac = null;
    const a = acById(s, acId); if (a && a.only === rid) delete a.only;
    allocAll(s);
    return ok(`${a ? a.reg : 'Flugzeug'} ist auf ${routeName(r)} nicht mehr fest eingeteilt.${(r.miss || []).length ? ` ${nFl(r.miss.length)} nicht besetzt.` : ''}`);
  }
  function setOnly(s, acId, rid) {
    const a = acById(s, acId); if (!a) return err('Flugzeug nicht gefunden.');
    if (rid == null) { delete a.only; allocAll(s); return ok(`${a.reg} fliegt frei im Netz seiner Basis.`); }
    const r = rtOf(s, rid); if (!r) return err('Strecke nicht gefunden.');
    toFl(s, r); a.only = rid; a.base = r.a; delete a.res; allocAll(s);
    return ok(`${a.reg} fliegt nur noch ${routeName(r)}.`);
  }
  // Basis wechseln (Flotte)
  function fpSetBase(s, acId, code) {
    const a = acById(s, acId); if (!a) return err('Flugzeug nicht gefunden.');
    if (code && !s.bases[code]) return err('Dort hast du keine Basis.');
    const sv = servedN(s);
    if (code) a.base = code; else delete a.base;
    const or = a.only != null ? rtOf(s, a.only) : null; if (or && or.a !== code) delete a.only;
    allocAll(s);
    const dv = servedN(s) - sv;
    return ok(`${a.reg} ${code ? `ist jetzt in ${AP[code].city} stationiert` : 'ist frei (bekommt beim nächsten Einsatz eine Basis)'}.${dv ? ` ${dv > 0 ? '+' : '−'}${nFl(Math.abs(dv))} besetzt.` : ''}`);
  }
  // Pool einer Basis: Flugzeuge mit Nutzung (für die Strecken-Ansicht)
  function baseInfo(s, code) {
    const acs = s.fleet.filter(a => a.base === code), use = acs.map(a => acUse(s, a));
    return { code, acs, n: acs.length, idle: acs.filter((a, i) => use[i] < 0.01).length, low: acs.filter((a, i) => use[i] >= 0.01 && use[i] < 0.5).length, free: s.fleet.filter(a => !a.base).length,
      use: acs.length ? use.reduce((x, y) => x + y, 0) / acs.length : 0, miss: s.routes.filter(r => r.a === code).reduce((x, r) => x + (r.miss || []).length, 0) };
  }
  // Auswahl für «Flugzeug hinzufügen»: eigene Flugzeuge, die noch nicht im Pool dieser Basis sind (andere Basis, Reserve,
  // nur eine andere Strecke, ohne Basis), leasen, kaufen mit empfohlenem Typ
  function addOpts(s, rid) {
    const r = rtOf(s, rid); if (!r) return null;
    const d = dist(r.a, r.b), fr = isFr(s, r);
    const inPool = a => a.base === r.a && !a.res && (a.only == null || a.only === r.id) && (a.brand || 'main') === (r.brand || 'main');
    const own = s.fleet.filter(a => !inPool(a) && a.only !== -1 && canR(s, r, a, fr)).map(a => {
      const b = acBase(s, a), use = acUse(s, a);
      return { a, base: b, use, routes: acRoutes(s, a).map(x => routeName(x)), same: !b || b === r.a, waste: waste(a, d), brand: (a.brand || 'main') !== (r.brand || 'main'), res: !!a.res };
    }).sort((x, y) => (y.same - x.same) || (x.waste - y.waste) || (x.use - y.use));
    // Vorschau: wie viele Flüge dieses Flugzeug hier besetzen würde (und ob anderswo welche fehlen)
    const sv = servedN(s), mine = (r.plan || []).length;
    for (const o of own.slice(0, 10)) {
      const R = tmpAc(o.a, { base: r.a, res: undefined, only: o.a.only != null && o.a.only !== r.id ? undefined : o.a.only, brand: r.brand && r.brand !== 'main' ? r.brand : undefined }, () => allocAll(s, { dry: true }));
      let n = 0, me = 0; for (const [id, x] of R) { n += x.plan.length; if (id === r.id) me = x.plan.length; }
      o.gain = me - mine; o.lost = Math.max(0, (sv - mine) - (n - me));
    }
    const p0 = poolOf(s, r)[0], rec = fr ? (p0 ? p0.type : '777F') : p0 && !waste(p0, d) && !cantFly(p0.type, r.a, r.b) ? p0.type : suitableType(d, r.a, r.b);
    return { r, own, rec, lease: AC[rec].lease * 1000, dep: AC[rec].lease * 4000, price: AC[rec].price * 1e6, miss: (r.miss || []).length, base: baseInfo(s, r.a) };
  }
  function poolGet(s, rid, type, mode) {
    const t = AC[type]; if (!t) return err('Unbekannter Typ.');
    const r = rtOf(s, rid), base0 = { mine: r ? (r.plan || []).length : 0, all: servedN(s) };
    const res = mode === 'buy' ? A_.buy(s, type) : A_.lease(s, type); if (!res.ok) return res;
    const r2 = poolAdd(s, rid, res.ac.id, base0);
    return r2.ok ? ok(`${type} ${mode === 'buy' ? 'gekauft' : 'geleast'} (${res.ac.reg}). ${r2.msg}`) : r2;
  }
  // Flugzeuge mit wenig Arbeit freispielen: ihre Flüge übernehmen andere Flugzeuge derselben Basis (nie Langstrecke auf Kurzstrecke).
  // Freigespielte Flugzeuge werden Reserve (springen nur ein, wenn sonst Flüge fehlen).
  function fpPack(s) {
    if (!s.routes.some(r => r.fl && r.fl.length)) return [];
    allocAll(s);
    const freed = [];
    const wasteN = () => s.routes.reduce((x, r) => x + (r.plan || []).filter(p => { const a = acById(s, p.ac); return a && waste(a, dist(r.a, r.b)); }).length, 0);
    const list = s.fleet.filter(a => a.only == null && !a.res && usedHours(s, a.id, null) > 0).sort((x, y) => usedHours(s, x.id, null) - usedHours(s, y.id, null));
    for (const a of list) {
      if (s.routes.some(r => (r.fl || []).some(f => f.ac === a.id))) continue;
      const sv = servedN(s), w0 = wasteN();
      const R = tmpAc(a, { only: -1 }, () => allocAll(s, { dry: true }));
      let n = 0; for (const [, o] of R) n += o.plan.length;
      if (n < sv) continue;
      a.res = 1; allocAll(s);
      if (servedN(s) >= sv && !usedHours(s, a.id, null) && wasteN() <= w0) { freed.push(a); continue; }
      delete a.res; allocAll(s);
    }
    return freed;
  }
  // Flotte: Hinweise pro Flugzeug (Langstrecke auf Kurzstrecke, wenig genutzt)
  function acAdvice(s, a) {
    const out = [], rs = acRoutes(s, a), use = acUse(s, a);
    if (rs.length && rs.every(r => waste(a, dist(r.a, r.b)))) {
      const md = Math.max(...rs.map(r => dist(r.a, r.b))), rec = suitableType(md, rs[0].a, rs[0].b);
      out.push({ k: 'waste', type: rec, t: `Langstreckenflugzeug auf Kurzstrecke (${a.type} auf ${rs.map(routeName).join(', ')}): ${rec} wäre günstiger` });
    }
    if (use < 0.3) {
      const can = s.routes.filter(r => (r.miss || []).length && fitsMiss(s, a, r)).length;
      out.push({ k: 'low', t: a.res && use < 0.01 ? 'Reserve: steht in der Basis bereit' : `Nur ${Math.round(use * 100)} % genutzt`, can });
    }
    return out;
  }
  const fitsMiss = (s, a, r) => canR(s, r, a, isFr(s, r)) && a.only !== -1;
  // «Auf Strecken mit fehlenden Flügen einsetzen»: zuerst in der eigenen Basis (Reserve/«nur X» lösen), sonst Basis wechseln
  function acFill(s, acId) {
    const a = acById(s, acId); if (!a) return err('Flugzeug nicht gefunden.');
    const sv = servedN(s), k0 = { base: a.base, res: a.res, only: a.only }, b0 = a.base;
    delete a.res; if (a.only != null && !(rtOf(s, a.only) || {}).miss) delete a.only;
    allocAll(s);
    let got = servedN(s) - sv;
    if (got <= 0) {
      const rs = s.routes.filter(r => (r.miss || []).length && r.a !== a.base && fitsMiss(s, a, r)).sort((x, y) => y.miss.length - x.miss.length);
      for (const r of rs) { a.base = r.a; if (a.only != null) delete a.only; allocAll(s); got = servedN(s) - sv; if (got > 0) { repaint(s, [a], r.brand); break; } }
    }
    if (got <= 0) {
      for (const k of Object.keys(k0)) { if (k0[k] === undefined) delete a[k]; else a[k] = k0[k]; }
      allocAll(s);
      return err(`${a.reg} passt zeitlich in keine Lücke. Versuche eine andere Abflugzeit oder ein anderes Flugzeug.`);
    }
    return ok(`${a.reg} fliegt jetzt ${acRoutes(s, a).map(routeName).join(', ')}: +${nFl(got)} besetzt.${a.base !== b0 && a.base ? ` Neue Basis ${AP[a.base].city}.` : ''}`);
  }
  // «Typ tauschen»: passendes Flugzeug leasen (oder ein wenig genutztes eigenes nehmen), das alte wird Reserve
  function acSwap(s, acId, mode) {
    const a = acById(s, acId); if (!a) return err('Flugzeug nicht gefunden.');
    const rs = acRoutes(s, a); if (!rs.length) return err('Das Flugzeug fliegt keine Strecke.');
    const md = Math.max(...rs.map(r => dist(r.a, r.b))), type = suitableType(md, rs[0].a, rs[0].b);
    if (rs.some(r => cantFly(type, r.a, r.b) || AC[type].range < dist(r.a, r.b))) return err(`${type} kann nicht alle Strecken von ${a.reg} fliegen.`);
    const bs = acBase(s, a), mine = s.fleet.filter(x => x !== a && x.only == null && !AC[x.type].freighter && acUse(s, x) < 0.5 && (!acBase(s, x) || acBase(s, x) === bs)
      && rs.every(r => AC[x.type].range >= dist(r.a, r.b) && !waste(x, dist(r.a, r.b)) && !cantFly(x.type, r.a, r.b))).sort((x, y) => acUse(s, x) - acUse(s, y))[0];
    let n, how;
    if (mine) { n = mine; how = 'übernimmt'; }
    else { const res = mode === 'buy' ? A_.buy(s, type) : A_.lease(s, type); if (!res.ok) return res; n = res.ac; how = mode === 'buy' ? 'gekauft und übernimmt' : 'geleast und übernimmt'; }
    for (const r of rs) { toFl(s, r); for (const f of r.fl || []) if (f.ac === a.id) f.ac = n.id; }
    n.base = bs || rs[0].a; delete n.res;
    if (a.only != null) { n.only = a.only; delete a.only; }
    a.res = 1;
    repaint(s, [n], rs[0].brand);
    allocAll(s);
    const still = usedHours(s, a.id, null) > 0;
    return ok(`${n.type} (${n.reg}) ${how} ${rs.map(routeName).join(', ')}.${still ? ` ${a.reg} hilft noch auf Lücken aus.` : ` ${a.reg} ist jetzt Reserve: abgeben unter Flotte oder für neue Strecken nutzen.`}`);
  }
  // Umstellung alter Spielstände (s.v 11): heutige Flüge → Wunschflüge, Flugzeuge → Basis, einmal neu zuteilen
  function fpConvert(s) {
    for (const r of s.routes) toFl(s, r);
    const before = new Set(s.routes.flatMap(r => Object.keys(r.alloc || {}).map(Number)));
    fpPack(s);
    const after = new Set(s.routes.flatMap(r => Object.keys(r.alloc || {}).map(Number)));
    const gone = [...before].filter(id => !after.has(id)).map(id => acById(s, id)).filter(Boolean), m = missN(s);
    const msg = `Flugplan nach Strecken: alle Strecken umgestellt, Flugzeuge fliegen jetzt frei im Netz ihrer Basis.${gone.length ? ` ${gone.length === 1 ? '1 Flugzeug' : gone.length + ' Flugzeuge'} frei geworden (${gone.map(a => a.reg).join(', ')}).` : ''}${m ? ` ${nFl(m)} nicht besetzt.` : ''}`;
    (s.log = s.log || []).unshift({ w: s.week, t: 'good', m: msg });
    s.fpNote = { w: s.week, m: msg };
    return { freed: gone, miss: m };
  }
  // Umstellung s.v 12 (Nachtrag 4 A): Pools der Strecken → Basis je Flugzeug
  function fpBases(s) {
    for (const r of s.routes) for (const id of r.pool || []) { const a = acById(s, id); if (a && !a.base) a.base = r.a; }
    for (const a of s.fleet) { if (!a.base) { const b = acBase(s, a); if (b) a.base = b; } delete a.home; }
    for (const r of s.routes) delete r.pool;
    if (s.routes.some(r => r.fl && r.fl.length)) allocAll(s);
  }
  // Nachtrag 4 A: Strecke eröffnen ohne Flugzeugwahl. Die Starts gehören der Strecke, die Flugzeuge kommen aus dem Pool der Basis.
  // Fehlt eins, bleiben die Starts «nicht besetzt» (nie abgelehnt). Abgelehnt wird nur bei Nachtflugverbot, vollen Slots oder Geld.
  const daysFor = n => n >= 7 || !n ? [0, 1, 2, 3, 4, 5, 6] : Array.from(new Set(Array.from({ length: n }, (_, i) => Math.round(i * 7 / n) % 7))).sort((x, y) => x - y);
  function openRouteFl(s, a, b, o) {
    o = o || {};
    const bid = o.brand || 'main';
    if (!AP[a] || !AP[b] || a === b) return err('Ungültige Strecke.');
    if (!s.bases[a]) return err(`Strecken starten an einer deiner Basen. ${AP[a].city} ist keine Basis.`);
    if (s.routes.some(x => pairKey(x.a, x.b) === pairKey(a, b) && (x.brand || 'main') === bid)) return err('Diese Strecke fliegst du schon.');
    const bw = brandRouteCheck(s, bid, a); if (bw) return err(bw);
    const d = dist(a, b), ids = (o.ac || []).filter(id => acById(s, id));
    const inBase = s.fleet.find(x => (!x.base || x.base === a) && AC[x.type].range >= d && !cantFly(x.type, a, b) && !waste(x, d));
    const t = ids.length ? acById(s, ids[0]).type : inBase ? inBase.type : suitableType(d, a, b);
    if (!AC[t] || AC[t].range < d) return err('Kein Flugzeugtyp schafft diese Strecke.');
    // Nachtrag 5 A: Wunschzeit (Standard 08:00); nicht machbare oder unbesetzte Tage weichen auf die nächste gute Zeit aus
    const h0 = hmod(o.dep != null ? +o.dep : FPA.def), days = o.days && o.days.length ? o.days.slice() : daysFor(7);
    const fee = 250000; if (s.cash < fee) return err(`Zu wenig Geld: Eröffnung ${money(fee)}.`);
    const r = { id: s.nextRoute, a, b, ac: ids, freq: 7, pY: o.pY || 1, pJ: o.pJ || 1, pW: o.pW || 1, pF: o.pF || 1, pC: 1, dep: h0, opened: s.week, last: null, hist: [], plan: [], alloc: {} };
    if (bid !== 'main') r.brand = bid;
    for (const id of ids) { const x = acById(s, id); if (x && !x.base) x.base = a; }
    let R = placeDays(s, r, [], h0, days, 'auto', null);
    if (!R.c.length) { // ganz ohne Flugzeug: erste Zeit, die Verbot und Slots erlauben (bleibt «nicht besetzt»)
      for (const h of depCands(h0)) { const c = [{ dep: h, days: days.slice(), size: 'auto', ac: null }]; if (flApply(s, r, c, true).ok) { R = { c, moved: [], keep: days, skip: [] }; break; } }
    }
    if (!R.c.length) return err(R.skip[0] ? R.skip[0] + '.' : `Keine Abflugzeit passt (Nachtflugverbot oder Slots in ${AP[a].city} und ${AP[b].city}).`);
    s.routes.push(r); s.nextRoute++;
    const res = flApply(s, r, R.c);
    if (!res.ok) { s.routes.pop(); s.nextRoute--; return res; }
    const dep = r.fl[0].dep; r.dep = dep;
    const mv = R.moved.length ? ` ${movedTxt(h0, R.moved)}.` : '';
    s.cash -= fee;
    const nm = (r.miss || []).length;
    s.log.unshift({ w: s.week, t: 'good', m: `Neue Strecke ${routeName(r)} (${AP[b].city}), Start ${hm(dep)}. Eröffnung ${money(fee)}${res.cost ? `, Slots ${money(res.cost)}` : ''}.${nm ? ` ${nFl(nm)} noch nicht besetzt: «Flugzeug hinzufügen».` : ''}` });
    return ok(`Strecke ${routeName(r)} eröffnet, Start ${hm(h0)}.${mv}${nm ? ` ${nFl(nm)} noch ohne Flugzeug.` : ''} Starts änderst du im Flugplan.`, { route: r });
  }
  { const o0 = A_.openRoute;
    A_.openRoute = function (s, a, b, acIds, freq, pY, pJ, dep, pW, pF, deps, brand) {
      const res = o0.apply(this, arguments);
      if (res.ok || !/Wähle mindestens ein Flugzeug|unterwegs oder ausgelastet/.test(res.msg || '')) return res;
      return openRouteFl(s, a, b, { dep, days: daysFor(freq), brand, pY, pJ, pW, pF, ac: acIds });
    };
  }
  // Flugzeug abgeben: erst sperren und neu zuteilen, dann zurückgeben/verkaufen
  { const rel = A_.releaseAircraft;
    A_.releaseAircraft = function (s, id) {
      const a = acById(s, id); if (!a || !s.routes.some(r => r.alloc && r.alloc[id]) || !s.routes.every(r => r.fl && r.fl.length)) return rel(s, id);
      const keep = s.routes.map(r => r.fl ? cloneFl(r.fl) : null), only = a.only;
      for (const r of s.routes) for (const f of r.fl || []) if (f.ac === id) f.ac = null;
      a.only = -1; allocAll(s);
      const res = rel(s, id);
      if (!res.ok) { s.routes.forEach((r, i) => { if (keep[i]) r.fl = keep[i]; }); if (only == null) delete a.only; else a.only = only; allocAll(s); return res; }
      allocAll(s); const m = missN(s);
      return ok(res.msg + (m ? ` ${nFl(m)} nicht besetzt.` : ''));
    };
    for (const k of ['lease', 'buy']) { const f0 = A_[k]; A_[k] = function (s) { const res = f0.apply(this, arguments); if (res.ok && missN(s)) allocAll(s); return res; }; }
  }

  // ---------- Nachtrag 5 B: Umsteiger sichtbar machen ----------
  // Pro Strecke: wichtigste Umsteige-Verbindungen der letzten Woche (rt.last.cx aus woche.js) und verpasste Verbindungen
  // (Anschluss zu lang, Umweg zu gross) mit Grund.
  const CX5 = { long: 5, top: 6, miss: 5 };
  function routeConn(s, r) {
    const top = ((r.last && r.last.cx) || []).slice(0, CX5.top), seen = new Set(top.map(c => c.x + '>' + c.y)), missed = [];
    let list = [];
    try { list = connections(s, r); } catch (e) { list = []; }
    for (const c of list) {
      for (const [x, y, w] of [[c.from, c.to, c.waitOut], [c.to, c.from, c.waitBack]]) {
        if (seen.has(x + '>' + y) || missed.some(m => m.x === x && m.y === y)) continue;
        const det = (dist(x, c.hub) + dist(c.hub, y)) / Math.max(1, dist(x, y));
        const why = det > 1.8 ? 'Umweg zu gross' : w > CX5.long ? `Anschluss ${dur(w)}, zu lang` : '';
        if (why) missed.push({ x, y, h: c.hub, w, why, dem: baseDemand(x, y) });
      }
    }
    missed.sort((u, v) => v.dem - u.dem);
    return { top, missed: missed.slice(0, CX5.miss) };
  }
  // «Anschluss verbessern»: Abflugzeit (ganzer Tag, 15 Min.) mit den besten Anschlüssen, machbar (Verbot, Slots, Flugzeug)
  function fpConnBest(s, rid, l, apply, opt) {
    const r = rtOf(s, rid); if (!r) return err('Strecke nicht gefunden.');
    const fl = flOfE(s, r); l = l == null ? 0 : l; const f = fl[l]; if (!f || f.x) return err('Flug nicht gefunden.');
    const cur = connScore(s, r, f.dep);
    let best = null;
    for (const h of depCands(f.dep)) {
      if (Math.abs(h - f.dep) < 1e-6) continue;
      if (opt) { // Für «alle Strecken»: keine Nachtabflüge, Flüge derselben Strecke nicht zu dicht
        if (h < opt.lo || h > opt.hi) continue;
        if (fl.some((g, i) => i !== l && !g.x && g.days.some(d => f.days.includes(d)) && Math.min(Math.abs(g.dep - h), 24 - Math.abs(g.dep - h)) < opt.gap)) continue;
      }
      const sc = connScore(s, r, h); if (sc <= cur + 0.5 || (best && sc <= best.sc)) continue;
      const c = cloneFl(fl); c[l] = Object.assign({}, c[l], { dep: h, days: c[l].days.slice() });
      const q = flApplyE(s, r, c, true); if (!q.ok) continue;
      if (!edInactive(r) && (q.miss || []).filter(m => m.l === l).length > (r.miss || []).filter(m => m.l === l).length) continue;
      best = { h, sc, c };
    }
    if (!best) return err(`${hm(f.dep)} hat schon die besten machbaren Anschlüsse (${Math.round(cur)} gute Anschlüsse in ${AP[r.a].city}).`, { cur });
    if (!apply) return ok(`Vorschlag: ${hm(best.h)} statt ${hm(f.dep)} – ${Math.round(best.sc)} statt ${Math.round(cur)} gute Anschlüsse in ${AP[r.a].city}.`, { h: best.h, sc: best.sc, cur });
    const res = flApplyE(s, r, best.c);
    return res.ok ? ok(`${routeName(r)}: Abflug ${hm(f.dep)} → ${hm(best.h)}, ${Math.round(best.sc)} statt ${Math.round(cur)} gute Anschlüsse in ${AP[r.a].city}. ${res.msg}`) : res;
  }
  // Alle Strecken auf einmal: jeden Flug auf die Zeit mit den besten machbaren Anschlüssen legen (ein Durchgang; nochmals drücken verbessert weiter, weil sich Anschlüsse gegenseitig beeinflussen)
  const CBA = { lo: 6, hi: 22, gap: 3 }; // Abflug 06:00–22:00 Ortszeit, mind. 3 h Abstand zwischen Flügen derselben Strecke
  function fpConnBestAll(s) {
    const changed = new Set(); let n = 0;
    for (let pass = 0; pass < 1; pass++) for (const r of s.routes) {
      const fl = flOfE(s, r); if (!fl || !fl.length) continue;
      for (let l = 0; l < fl.length; l++) { if (fl[l].x) continue; const q = fpConnBest(s, r.id, l, true, CBA); if (q.ok) { n++; changed.add(r.id); } }
    }
    if (!n) return err('Alle Abflugzeiten haben schon die besten machbaren Anschlüsse.');
    const names = [...changed].map(id => routeName(rtOf(s, id)));
    return ok(`${n} Abflugzeit${n === 1 ? '' : 'en'} auf ${names.length} Strecke${names.length === 1 ? '' : 'n'} verbessert: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ' …' : ''}.`, { changed: [...changed] });
  }
  // Netz-Übersicht: Top-Umsteigerverbindungen je Basis (jede Verbindung einmal)
  function netTransfers(s) {
    const by = {};
    for (const r of s.routes) for (const c of (r.last && r.last.cx) || []) {
      const B = by[c.h] = by[c.h] || {}, k = c.x + '>' + c.y;
      if (!B[k] || B[k].p < c.p) B[k] = c;
    }
    const out = {};
    for (const h in by) { const L = Object.values(by[h]).sort((u, v) => v.p - u.p); out[h] = { list: L.slice(0, 10), total: L.reduce((x, c) => x + c.p, 0) }; }
    return out;
  }

  // ---------- Massnahmen pro Route ----------
  const MX = {
    rabatt: { name: 'Rabatt', lv: [0.05, 0.1, 0.2], weeks: 4, react: 0.2, info: 'Alle Tickets billiger. Mehr Gäste, aber jeder bringt weniger. Die Konkurrenz kann mitziehen.' },
    flash: { name: 'Flash-Sale', weeks: 1, disc: 0.5, fill: 0.5, hab: 0.05, react: 0.35, info: 'Restplätze 48 Stunden lang zum halben Preis. Füllt leere Sitze, aber Kunden gewöhnen sich daran und warten auf die nächste Aktion.' },
    kampagne: { name: 'Marketing-Kampagne', lv: [{ n: 'Klein', cost: 40000, u: 0.08 }, { n: 'Mittel', cost: 100000, u: 0.15 }, { n: 'Gross', cost: 250000, u: 0.24 }], weeks: 4, info: 'Werbung im gewählten Zielmarkt. Wirkt dort voll, in der Gegenrichtung schwächer. Kostet Geld, senkt keine Preise.' },
    frueh: { name: 'Frühbucher-Aktion', weeks: 8, u: 0.1, yld: 0.93, info: 'Wer früh bucht, zahlt weniger: mehr Gäste über 8 Wochen, aber 7 % weniger Ertrag pro Ticket.' },
    gruppe: { name: 'Gruppentarif', weeks: 4, block: 0.06, disc: 0.25, info: '6 % der Sitze als Gruppenblock zu −25 %. Füllt leere Plätze. Ist der Flug voll, verdrängt die Gruppe Gäste zum vollen Preis.' },
    meilen: { name: 'Meilen-Bonus', weeks: 4, uJ: 0.12, uY: 0.05, cost: 4, info: 'Doppelte Meilen: lockt vor allem Geschäftsreisende. Kostet $4 pro Gast. Nur mit Vielfliegerprogramm.' },
    paket: { name: 'Paket mit Hotel', info: 'Flug + Hotel als Paket: läuft über den Reiseveranstalter und das Reiseportal (Marketing).' },
  };
  const MX_KEYS = Object.keys(MX).filter(k => MX[k].weeks);
  const mxActive = (s, r) => (r.mx || []).filter(m => m.from <= s.week && m.until >= s.week);
  const bPx = cls => ({ Y: 2.2, W: 1.6, J: 0.9, F: 0.6 }[cls]);
  // Nutzen-Term in options() und meParts (Trichter-Hebel «mx»)
  function mxU(s, r, x, cls) {
    if (!r || (!r.mx && !r.mxHab && !r.mxReact)) return 0;
    let u = 0;
    for (const m of mxActive(s, r)) {
      const D = MX[m.k];
      if (m.k === 'rabatt') u += bPx(cls) * D.lv[m.lv];
      else if (m.k === 'frueh') u += D.u;
      else if (m.k === 'kampagne') u += D.lv[m.lv].u * (x === m.tgt ? 1 : 0.4);
      else if (m.k === 'meilen' && s.ffp && s.ffp.on) u += cls === 'J' || cls === 'F' ? D.uJ : D.uY;
    }
    if (r.mxHab) u -= r.mxHab * 0.6;
    if (r.mxReact && r.mxReact >= s.week) u -= 0.1;
    return u;
  }
  // Ertragsfaktor auf die Tickets (Rabatt, Frühbucher)
  function mxYield(s, r) {
    if (!r.mx) return 1;
    let y = 1;
    for (const m of mxActive(s, r)) { if (m.k === 'rabatt') y *= 1 - MX.rabatt.lv[m.lv]; if (m.k === 'frueh') y *= MX.frueh.yld; }
    return y;
  }
  // In simulateWeek nach Revenue Management: Rabatt-Ertrag, Flash-Sale, Gruppe, Kosten. Ändert q0. Gibt Kosten zurück.
  function mxApply(s, rt, q0, seat0) {
    if (!rt.mx || !rt.mx.length) return 0;
    const act = mxActive(s, rt); if (!act.length) return 0;
    const p0 = q0.pax.F + q0.pax.J + q0.pax.W + q0.pax.Y, fare = p0 ? q0.rev / p0 : 0;
    const L = { lost: 0, fill: 0, fillRev: 0, disp: 0, cost: 0 };
    const y = mxYield(s, rt); if (y < 1) { L.lost = q0.rev * (1 - y); q0.rev *= y; }
    const fareY = fare * y;
    for (const m of act) {
      const empty = Math.max(0, seat0 - (q0.pax.F + q0.pax.J + q0.pax.W + q0.pax.Y));
      if (m.k === 'flash') { const x = empty * MX.flash.fill; q0.pax.Y += x; q0.rev += x * fareY * (1 - MX.flash.disc); L.fill += x; L.fillRev += x * fareY * (1 - MX.flash.disc); }
      if (m.k === 'gruppe') {
        const n = seat0 * MX.gruppe.block, disp = Math.max(0, n - empty);
        q0.pax.Y += n - disp; q0.rev += n * fareY * (1 - MX.gruppe.disc) - disp * fareY;
        L.fill += n - disp; L.fillRev += n * fareY * (1 - MX.gruppe.disc) - disp * fareY; L.disp += disp;
      }
      if (m.k === 'kampagne') L.cost += MX.kampagne.lv[m.lv].cost / MX.kampagne.weeks;
      if (m.k === 'meilen' && s.ffp && s.ffp.on) L.cost += MX.meilen.cost * (p0 + L.fill);
    }
    q0.mxL = { lost: Math.round(L.lost), fill: Math.round(L.fill), fillRev: Math.round(L.fillRev), disp: Math.round(L.disp), cost: Math.round(L.cost), names: act.map(m => MX[m.k].name) };
    return L.cost;
  }
  // Nach der Woche: Gewöhnung baut ab, Massnahmen laufen aus
  function mxTick(s, news) {
    for (const r of s.routes) {
      if (r.mxHab) { r.mxHab = Math.max(0, r.mxHab - 0.004); if (r.mxHab < 1e-4) delete r.mxHab; }
      if (r.mxReact && r.mxReact < s.week) delete r.mxReact;
      if (!r.mx) continue;
      for (const m of r.mx) if (m.until === s.week) news.push({ t: 'info', m: `${MX[m.k].name} auf ${routeName(r)} ist beendet.` });
      r.mx = r.mx.filter(m => m.until > s.week);
      if (!r.mx.length) delete r.mx;
    }
  }
  function mxStart(s, rid, k, lv, tgt) {
    const r = rtOf(s, rid), D = MX[k]; if (!r || !D || !D.weeks) return err('Ungültig.');
    if (mxActive(s, r).some(m => m.k === k) || (r.mx || []).some(m => m.k === k && m.from > s.week)) return err(`${D.name} läuft hier schon.`);
    if (k === 'meilen' && !(s.ffp && s.ffp.on)) return err('Dafür brauchst du ein Vielfliegerprogramm (Marketing).');
    if ((k === 'rabatt' || k === 'kampagne') && !(D.lv[lv])) return err('Stufe wählen.');
    if (k === 'kampagne' && tgt !== r.a && tgt !== r.b) tgt = r.a;
    const m = { k, from: s.week, until: s.week + D.weeks - 1 };
    if (D.lv) m.lv = lv; if (k === 'kampagne') m.tgt = tgt;
    (r.mx = r.mx || []).push(m);
    let extra = '';
    if (k === 'flash') r.mxHab = Math.min(0.3, (r.mxHab || 0) + D.hab);
    if (D.react) {
      const rr = rngFrom(s.week * 977 + rid * 31 + k.length), comp = Object.keys(cmpGet(s, r.a, r.b)).length;
      if (comp && rr() < D.react) { r.mxReact = s.week + 4; extra = ' Die Konkurrenz zieht mit und senkt ihre Preise für 4 Wochen.'; }
    }
    const msg = `${D.name} auf ${routeName(r)} gestartet, bis ${weekLabel(s, m.until)}.${extra}`;
    s.log.unshift({ w: s.week, t: 'info', m: msg });
    return ok(msg);
  }
  function mxStop(s, rid, k) {
    const r = rtOf(s, rid); if (!r || !r.mx) return err('Keine Massnahme.');
    const n = r.mx.length; r.mx = r.mx.filter(m => m.k !== k); if (!r.mx.length) delete r.mx;
    return n === (r.mx ? r.mx.length : 0) ? err('Nicht gefunden.') : ok(`${MX[k].name} beendet.`);
  }
  // Schätzung vorher (pro Woche): Gäste, Ertrag, Kosten
  function mxEstimate(s, rid, k, lv, tgt) {
    const r = rtOf(s, rid), D = MX[k], L = r && r.last; if (!r || !D || !L || !L.seats) return null;
    const pax = L.paxY + L.paxJ, fare = pax ? (L.rev - (L.cargo ? L.cargo.rev : 0) - (L.anc || 0)) / pax : 0, empty = Math.max(0, L.seats - pax);
    let dPax = 0, dRev = 0, cost = 0, txt = '';
    if (k === 'flash') { dPax = empty * D.fill; dRev = dPax * fare * (1 - D.disc); txt = 'Nur 1 Woche. Danach warten Kunden eher auf Aktionen (kleiner Dauer-Nachteil auf dieser Strecke).'; }
    else if (k === 'gruppe') { const n = L.seats * D.block, disp = Math.max(0, n - empty); dPax = n - disp; dRev = n * fare * (1 - D.disc) - disp * fare; txt = disp > 1 ? `Der Flug ist fast voll: die Gruppe verdrängt etwa ${fmt(disp)} Gäste zum vollen Preis.` : 'Füllt leere Plätze.'; }
    else {
      const m = { k, from: s.week - 1, until: s.week + 10 }; if (D.lv) m.lv = lv; if (k === 'kampagne') m.tgt = tgt || r.a;
      const sum = () => funnelWhy(s, r).filter(w => w.k === 'mx').reduce((x, w) => x + w.v, 0);
      const before = sum(); const keep = r.mx; r.mx = (r.mx || []).concat([m]);
      let after; try { after = sum(); } finally { if (keep) r.mx = keep; else delete r.mx; }
      dPax = Math.min(Math.max(0, after - before), empty + (L.spill || 0) * 0);
      const y = k === 'rabatt' ? 1 - D.lv[lv] : k === 'frueh' ? D.yld : 1;
      dRev = dPax * fare * y - pax * fare * (1 - y);
      if (k === 'kampagne') cost = D.lv[lv].cost / D.weeks;
      if (k === 'meilen') cost = D.cost * (pax + dPax);
      txt = k === 'rabatt' ? 'Die Konkurrenz kann mitziehen (dann wirkt der Rabatt schwächer).' : k === 'frueh' ? 'Alle zahlen 7 % weniger, auch wer sowieso gebucht hätte.' : k === 'kampagne' ? 'Kostet Geld, Preise bleiben.' : 'Kostet pro Gast, wirkt vor allem in Business.';
      if (empty < 1) txt += ' Achtung: die Strecke ist schon voll, mehr Nachfrage bringt kaum Gäste.';
    }
    return { pax: dPax, rev: dRev, cost, net: dRev - cost, weeks: D.weeks, txt };
  }
  function mxView(s, r) {
    return { act: mxActive(s, r).map(m => Object.assign({ name: MX[m.k].name }, m)), hab: r.mxHab || 0, react: r.mxReact || 0, last: r.last && r.last.mx };
  }

  Object.assign(root.Game, { FPA, connScore, depCands, routeConn, netTransfers, allyFactor, ALLY, apRoutesN: c => (AP_PAIRS[c] || []).length, allocAll, acAdvice, acBase, acUse, poolIds, fpConvert, fpBases, baseInfo, acRoutes, toFl, FP, MX, flOf, gridOf, flightInfo, placeFl, flCount, mxU, mxEstimate, mxView, mxActive,
    SEA_NAME, XTAG, seaOf, seaNext, xRange, airCode, flNo, flLabel, flAllE, flOfE, edInactive, flightStats, routeWarn, demandCurve,
    fp: { move: fpMove, setAc: fpSetAc, add: fpAdd, days: fpDays, del: fpDel, size: fpSize, reset: fpReset, suggest: (s, rid, l) => { const r = rtOf(s, rid); return r ? fpSuggest(s, r, flOfE(s, r)[l]) : []; }, mxStart, mxStop,
      poolAdd, poolDel, only: setOnly, base: fpSetBase, open: openRouteFl, connBest: fpConnBest, connBestAll: fpConnBestAll, addOpts, poolGet, pack: s => { const f = fpPack(s); return ok(f.length ? `${f.length === 1 ? '1 Flugzeug' : f.length + ' Flugzeuge'} frei geworden: ${f.map(a => a.reg).join(', ')}.` : 'Kein Flugzeug lässt sich freispielen, ohne Flüge zu verlieren.', { freed: f }); }, fill: acFill, swap: acSwap, realloc: s => { allocAll(s); return ok(''); },
      paste: fpPaste, delMany: fpDelMany, take: fpTake, snap: fpSnap, restore: fpRestore, no: fpNo, code: fpCode, seaOn: fpSeaOn, seaOff: fpSeaOff, seaCopy: fpSeaCopy, edit: fpEdit, xAdd: fpXAdd, xDel: fpXDel } });
