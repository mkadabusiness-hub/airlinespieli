// Airlinespieli – Netz: Umlaufplanung pro Flugzeug, Slots nach Tageszeit, Kapazität der Flughäfen
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Umlaufplanung pro Flugzeug ----------
  // Jeder Umlauf (hin, Wendezeit, zurück) belegt ein Flugzeug zu einer festen Zeit in der Woche.
  // Ein Flugzeug kann mehrere Routen fliegen, aber nie zwei Umläufe gleichzeitig.
  // Zeiten intern als UTC-Wochenstunden 0..168. Höchstens 126 Flugstunden pro Woche (Rest: Wartung, Puffer).
  const WEEK_H = 126;
  const DAY_ORDER = [0, 4, 2, 6, 1, 5, 3];   // verteilt seltene Flüge gleichmässig über die Woche
  const SHIFTS = [-168, 0, 168];
  const SLIP = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  const SEQ_ORDER = [0, 1, 2, 3, 4, 5, 6];
  const overlaps = (iv, st, en) => iv.some(([x, y]) => SHIFTS.some(sh => st < y + sh && en > x + sh));
  function busyOf(s, acId, exceptRoute) {
    const out = [];
    for (const r of s.routes) {
      if (r.id === exceptRoute || !r.plan) continue;
      for (const p of r.plan) if (p.ac === acId) out.push([p.st, p.en]);
    }
    return out;
  }
  function usedHours(s, id, exceptRoute) { return busyOf(s, id, exceptRoute).reduce((h, [x, y]) => h + (y - x), 0); }
  function freeHours(s, id, exceptRoute) { return Math.max(0, WEEK_H - usedHours(s, id, exceptRoute)); }
  // Setzt die Flüge einer Route lückenlos in die Umlaufpläne der gewählten Flugzeuge
  function placeRoute(s, acs, r, exceptRoute, want) {
    if (r.fl && r.fl.length && (want == null || want === flCount(r))) return placeFl(s, acs, r, exceptRoute); // flugplan.js
    const target = want == null ? r.freq : want;
    const a = placeOrder(s, acs, r, exceptRoute, target, DAY_ORDER);
    if (a.plan.length >= target) return a;
    // Lange Umläufe: Tag für Tag hintereinander packen, das gibt oft mehr Flüge
    const b = placeOrder(s, acs, r, exceptRoute, target, SEQ_ORDER);
    return b.plan.length > a.plan.length ? b : a;
  }
  function placeOrder(s, acs, r, exceptRoute, target, order) {
    const sc = sched(s, r), tz = tzOff(r.a, s.week);
    const busy = {}, used = {};
    for (const a of acs) { busy[a.id] = busyOf(s, a.id, exceptRoute); used[a.id] = busy[a.id].reduce((h, [x, y]) => h + y - x, 0); }
    const plan = [], alloc = {};
    for (const d of order) for (let l = 0; l < sc.legs.length; l++) {
      if (plan.length >= target) break;
      // Zuerst zur geplanten Zeit; passt es nirgends, darf der Abflug bis 3 h später sein
      // (sonst bleibt ein ganzer Tag leer, wenn ein Umlauf etwas länger als 24 h dauert).
      let done = false;
      for (const sh of SLIP) {
        for (const a of acs) {
          const rot = rotation(r.a, r.b, a.type, sc.legs[l].dep, s.week, mOfR(r));
          const st = (((d * 24 + sc.legs[l].dep + sh - tz) % 168) + 168) % 168, en = st + rot.rt;
          if (used[a.id] + rot.rt > WEEK_H + 1e-9 || overlaps(busy[a.id], st, en)) continue;
          busy[a.id].push([st, en]); used[a.id] += rot.rt;
          plan.push(sh ? { ac: a.id, d, l, st, en, sh } : { ac: a.id, d, l, st, en });
          alloc[a.id] = (alloc[a.id] || 0) + 1;
          done = true; break;
        }
        if (done) break;
      }
    }
    return { plan, alloc };
  }
  // Wie viele Flüge pro Woche passen höchstens (ein bis vier Abflugwellen pro Tag)?
  function capFor(s, acs, r, exceptRoute) {
    let best = 0;
    for (let pd = 1; pd <= 4; pd++) {
      const h = Object.assign({}, r, { freq: pd * 7 });
      const n = placeRoute(s, acs, h, exceptRoute, pd * 7).plan.length;
      if (n > best) best = n;
      if (n < pd * 7) break; // mehr Wellen passen nicht
    }
    return best;
  }
  // Passt mindestens ein Umlauf dieses Flugzeugs irgendwann am Tag auf diese Strecke?
  function fitsAnywhere(s, ac, hypo) {
    for (let h = 0; h < 24; h += 0.5) {
      const r = Object.assign({}, hypo, { id: -1, ac: [ac.id], dep: h, deps: null, freq: 1 });
      if (sched(s, r).problems.length) continue;
      if (placeRoute(s, [ac], r, null, 1).plan.length) return true;
    }
    return false;
  }
  function assignPlan(s, acs, r, exceptRoute) {
    const P = placeRoute(s, acs, r, exceptRoute);
    r.plan = P.plan; r.alloc = P.alloc; r.freq = Math.max(1, P.plan.length);
    return P;
  }
  // Ältere Spielstände: Umlaufpläne neu aufbauen, Überschneidungen auflösen
  function rebuildPlans(s) {
    for (const r of s.routes) r.plan = null;
    let fixed = 0;
    for (const r of s.routes) {
      const acs = (r.ac || []).map(id => acById(s, id)).filter(Boolean);
      const want = r.freq;
      const P = placeRoute(s, acs, r, r.id, want);
      r.plan = P.plan; r.alloc = P.alloc;
      if (P.plan.length < want) { fixed++; r.freq = Math.max(1, P.plan.length); }
    }
    fpRealloc(s); // flugplan.js
    if (fixed) s.log.unshift({ w: s.week, t: 'warn', m: `Umlaufplan bereinigt: ${fixed} Route${fixed > 1 ? 'n flogen' : ' flog'} mit Flugzeugen, die zur selben Zeit schon anderswo unterwegs waren. Die Frequenz wurde gesenkt. Weise unter Routen weitere Flugzeuge zu.` });
  }

  // ---------- Slots nach Tageszeit ----------
  // Pro Woche braucht jeder Umlauf einen Slot in a (Zeitfenster des Abflugs) und einen in b (Fenster der Landung)
  function slotNeeds(s, r) {
    const out = {};
    const sc = sched(s, r);
    const add = (c, h, n) => { if (!AP[c].slot) return; (out[c] = out[c] || emptySlots())[windowOf(h)] += n; };
    const share = Math.floor(r.freq / sc.perDay), rest = r.freq - share * sc.perDay;
    sc.legs.forEach((l, i) => { const n = r.fl && r.fl[i] ? r.fl[i].days.length : share + (i < rest ? 1 : 0); add(r.a, l.dep, n); add(r.b, l.arrB, n); });
    return out;
  }
  function slotsUsedWin(s, code, w, exceptRoute) {
    let u = 0;
    for (const r of s.routes) {
      if (r.id === exceptRoute || (r.a !== code && r.b !== code)) continue;
      const n = slotNeeds(s, r)[code]; if (n) u += n[w];
    }
    return u;
  }
  function slotsUsed(s, code) { return WIN_KEYS.reduce((x, w) => x + slotsUsedWin(s, code, w, null), 0); }
  function slotsOwned(s, code) { const o = s.slots[code]; return o ? WIN_KEYS.reduce((x, w) => x + (o[w] || 0), 0) : 0; }
  function slotCheck(s, r, exceptId) {
    const need = slotNeeds(s, r);
    for (const c in need) for (const w of WIN_KEYS) {
      if (!need[c][w]) continue;
      const own = (s.slots[c] || {})[w] || 0;
      const used = slotsUsedWin(s, c, w, exceptId);
      if (used + need[c][w] > own) {
        return err(`Zu wenig Slots in ${AP[c].city}, ${WIN[w]}: frei ${Math.max(0, own - used)}, nötig ${need[c][w]}. Kaufe Slots im Markt, wähle eine andere Abflugzeit oder fliege seltener.`);
      }
    }
    return ok('');
  }
  // Fehlende Slots werden beim Eröffnen automatisch gekauft (wie in AirwaySim).
  // Blockiert ist eine Zeit nur, wenn der Flughafen in diesem Fenster wirklich voll ist.
  function slotQuote(s, r, exceptId) {
    const need = slotNeeds(s, r); let cost = 0; const buys = [], full = [];
    for (const c in need) for (const w of WIN_KEYS) {
      const n = need[c][w]; if (!n) continue;
      const own = (s.slots[c] || {})[w] || 0, used = slotsUsedWin(s, c, w, exceptId);
      const miss = used + n - own; if (miss <= 0) continue;
      const pool = slotPool(s, c, w);
      if (pool.free < miss) { full.push({ c, w, miss, free: pool.free }); continue; }
      const p = slotPrice(s, c, w); cost += p * miss; buys.push({ c, w, n: miss, price: p });
    }
    return { ok: !full.length, cost, buys, full };
  }
  function applySlots(s, q) {
    for (const b of q.buys) {
      (s.slots[b.c] = s.slots[b.c] || emptySlots())[b.w] += b.n;
      const m = s.slotMarket[b.c] && s.slotMarket[b.c][b.w]; if (m) m.avail = Math.max(0, m.avail - b.n);
    }
    s.cash -= q.cost;
  }
  const slotTxt = q => q.buys.map(b => `${b.n} in ${AP[b.c].city} (${WIN[b.w]})`).join(', ');
  // Für jede halbe Stunde: geht es, und was kosten die Slots?
  // Abflugzeit-Leiste. k = welcher Umlauf des Tages verschoben wird (ohne k: alle zusammen)
  function withDep(s, hypo, k, h) {
    if (k == null || !(k > 0 || ownDeps(hypo, sched(s, hypo).perDay))) return Object.assign({}, hypo, { dep: h, deps: null });
    const deps = sched(s, hypo).legs.map(l => l.dep);
    if (k >= deps.length) return Object.assign({}, hypo, { dep: h, deps: null });
    deps[k] = h;
    return Object.assign({}, hypo, { dep: deps[0], deps });
  }
  function depStrip(s, hypo, exceptId, k) {
    const out = [], acs = (hypo.ac || []).map(id => acById(s, id)).filter(Boolean);
    for (let h = 0; h < 24; h += 0.5) {
      const r = withDep(s, hypo, k, h);
      const sc = sched(s, r);
      if (sc.problems.length) { out.push({ h, st: 'curfew', why: sc.problems[0] }); continue; }
      if (acs.length) {
        const n = placeRoute(s, acs, r, exceptId).plan.length;
        if (!n) { out.push({ h, st: 'busy', why: 'Flugzeug ist zu dieser Zeit auf einer anderen Route unterwegs' }); continue; }
        if (n < r.freq) { out.push({ h, st: 'partial', why: `nur ${n}× pro Woche frei, das Flugzeug fliegt sonst andere Routen`, n }); continue; }
      }
      const q = slotQuote(s, r, exceptId);
      if (!q.ok) { const f = q.full[0]; out.push({ h, st: 'full', why: `${AP[f.c].city} ist ${WIN[f.w]} voll` }); continue; }
      out.push({ h, st: q.cost ? 'cost' : 'ok', cost: q.cost });
    }
    return out;
  }
  function nearFree(s, hypo, exceptId) {
    const st = depStrip(s, hypo, exceptId).filter(x => x.st === 'ok' || x.st === 'cost');
    const d = h => Math.min(Math.abs(h - hypo.dep), 24 - Math.abs(h - hypo.dep));
    return st.sort((a, b) => d(a.h) - d(b.h)).slice(0, 3).map(x => hm(x.h));
  }

  // ---------- Kapazität der Flughäfen ----------
  // Wie viele Slots die Konkurrenz pro Woche und Zeitfenster belegt (aus ihren Flugplänen)
  const AP_PAIRS = {};
  for (const k in root.COMP) { const [a, b] = k.split('-'); (AP_PAIRS[a] = AP_PAIRS[a] || []).push(k); (AP_PAIRS[b] = AP_PAIRS[b] || []).push(k); }
  const useCache = new Map();
  function compSlotUse(s, code) {
    const key = code + '|' + s.week + '|' + (s.cmpRev || 0);
    if (useCache.has(key)) return useCache.get(key);
    const use = emptySlots();
    const pairs = new Set(AP_PAIRS[code] || []);
    for (const k in s.compExtra || {}) if (k.split('-').includes(code)) pairs.add(k);
    for (const k of pairs) {
      const [a, b] = k.split('-'), other = a === code ? b : a, st = s.cmp[k];
      for (const n of carriersOn(s, a, b)) {
        const f = st && st[n] ? st[n].f : carrierDefault(n, a, b).f;
        const deps = compDeps(n, code, other, f);
        for (const d of deps) use[windowOf(d)] += f / deps.length;
      }
    }
    if (useCache.size > 400) useCache.clear();
    useCache.set(key, use);
    return use;
  }
  // Reserve über der heutigen Belegung je Engpass-Stufe: [Anteil, fester Puffer]
  const SPARE = { 1: [0.25, 15], 2: [0.06, 4], 3: [0.01, 1] };
  function slotPool(s, code, w) {
    const lvl = AP[code].slot;
    const own = (s.slots[code] || {})[w] || 0;
    if (!lvl) return { cap: Infinity, comp: 0, own, free: Infinity, util: 0 };
    const cfw = curfewOf(code);
    if (w === 'N' && cfw && cfw[0] !== cfw[1]) return { cap: 0, comp: 0, own, free: 0, util: 1, curfew: true };
    const comp = Math.round(compSlotUse(s, code)[w]);
    const [p, b] = SPARE[lvl];
    const cap = Math.max(Math.round(comp * (1 + p) + b), comp + own);
    return { cap, comp, own, free: Math.max(0, cap - comp - own), util: cap ? Math.min(1, (comp + own) / cap) : 1 };
  }
  function slotPrice(s, code, w) {
    const lvl = AP[code].slot; if (!lvl) return 0;
    const base = { 1: 0.05e6, 2: 0.3e6, 3: 1.2e6 }[lvl], winF = { M: 1.5, T: 0.7, A: 1.3, N: 0.4 }[w];
    const pool = slotPool(s, code, w);
    return Math.round(base * winF * (0.5 + 3 * Math.max(0, pool.util - 0.75)) * (s.bases[code] ? 0.6 : 1) * (EFF.fund[AP[code].cc] === 2 ? 0.6 : 1) / 1000) * 1000;
  }
  function refreshSlotMarket(s, r) {
    for (const c of CODES) {
      if (!AP[c].slot) continue;
      const m = {};
      for (const w of WIN_KEYS) {
        const pool = slotPool(s, c, w);
        m[w] = { avail: Math.round(pool.free * (0.25 + 0.5 * r())), price: slotPrice(s, c, w) };
      }
      s.slotMarket[c] = m;
    }
  }
  // Konkurrenz ändert ihr Angebot: Slots werden knapper oder frei
  function compSlotChange(s, n, a, b, delta, news) {
    s.cmpRev = (s.cmpRev || 0) + 1;
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!AP[x].slot) continue;
      const w = windowOf(compDeps(n, x, y, 7)[0]);
      const m = (s.slotMarket[x] = s.slotMarket[x] || {});
      const cur = m[w] || { avail: 0, price: slotPrice(s, x, w) };
      cur.avail = Math.max(0, cur.avail - delta);
      cur.price = slotPrice(s, x, w);
      m[w] = cur;
      if (delta < 0 && news) news.push({ t: 'good', m: `${n} gibt in ${AP[x].city} ${-delta} Slots im Fenster ${WIN[w]} frei. Sie sind jetzt im Markt.` });
    }
  }
