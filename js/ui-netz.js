// Airlinespieli – Oberfläche: Routen, Umlaufplan, Routen-Finder
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Routen ----------
  function vRoutes() {
    let h = `<div class="bar"><h1>Routen</h1><span class="actions tight"><button class="btn" data-a="go" data-v="flugplan">Flugplan</button><button class="btn" data-a="finder">Routen-Finder</button><button class="btn primary" data-a="newroute">Neue Route</button></span></div>
      <section class="card"><div class="cardhead"><h2>Basen</h2><button class="btn small" data-a="newbase">Basis eröffnen</button></div>
      <p class="muted">Routen starten an einer Basis. An jeder Basis steigen Passagiere um. Tippe auf eine Basis für den Tagesablauf mit den Umsteigewellen.</p>
      <div class="chips">${Object.keys(S.bases).map(c => `<button class="basechip" data-a="base" data-c="${c}"><span class="code">${c}</span> ${esc(AP[c].city)} <small>${S.routes.filter(r => r.a === c || r.b === c).length} Routen</small></button>`).join('')}</div></section>
      ${(() => { const T = G.netTransfers(S), hs = Object.keys(T).filter(h => T[h].list.length); if (!hs.length) return '';
        return `<section class="card"><h2>Top-Umsteiger über deine Basen</h2><p class="muted">Gäste pro Woche, die bei dir umsteigen (letzte Woche). Kurze Anschlüsse bringen mehr.</p>${hs.map(h => `<h3>${esc(AP[h].city)} <small class="muted">${fmt(T[h].total)} Umsteiger</small></h3><ul class="cxlist">${T[h].list.map(c => `<li><span>${esc(AP[c.x].city)} → ${esc(AP[c.y].city)}</span><b class="num">${fmt(c.p)}</b><small class="${c.w <= 3 ? 'good' : c.w > 5 ? 'warn' : 'muted'}">Anschluss ${G.dur(c.w)}</small></li>`).join('')}</ul>`).join('')}</section>`; })()}`;
    if (!S.routes.length) h += `<section class="card"><p>Du fliegst noch keine Route. Tippe auf <b>Neue Route</b> und wähle ein Ziel. Tipp: Ziele mit <span class="chip s0">Slots frei</span> und wenig Konkurrenz sind für den Anfang ideal.</p></section>`;
    const val = r => r.last ? ({ profit: r.last.profit, lf: r.last.lf, dist: G.dist(r.a, r.b), transit: r.last.transit })[routeSort] : -1e12;
    const rs = S.routes.slice().sort((a, b) => val(b) - val(a));
    if (S.routes.length) {
      const L = S.routes.filter(r => r.last);
      const tp = L.reduce((x, r) => x + r.last.profit, 0), tx = L.reduce((x, r) => x + r.last.paxY + r.last.paxJ, 0);
      const win = L.filter(r => r.last.profit >= 0).length;
      h += `<section class="kpis">${kpi('Routen-Ergebnis', money(tp), tp >= 0 ? 'good' : 'bad', 'letzte Woche, alle Kosten verteilt')}${kpi('Passagiere', fmt(tx), '', 'auf allen Routen')}${kpi('Mit Gewinn', `${win} von ${L.length}`, win === L.length ? 'good' : 'warn')}${kpi(`Slots ${esc(AP[S.hub].city)}`, `${G.slotsUsed(S, S.hub)}/${G.slotsOwned(S, S.hub)}`, '', 'genutzt')}</section>
      <div class="seg">${[['profit', 'Ergebnis'], ['lf', 'Auslastung'], ['transit', 'Umsteiger'], ['dist', 'Distanz']].map(([k, l]) => `<button data-a="rsort" data-k="${k}" aria-pressed="${k === routeSort}">${l}</button>`).join('')}</div>`;
    }
    h += `<div class="strips">`;
    for (const rt of rs) {
      const L = rt.last, A = AP[rt.b];
      const probs = G.sched(S, rt).problems.length;
      h += `<button class="strip ${L ? (L.profit >= 0 ? 'ok' : 'loss') : 'new'}" data-a="route" data-id="${rt.id}">
        <span class="code">${rt.a}<span class="arr">→</span>${rt.b}</span>
        <span class="city">${esc(A.city)}<small>${rt.brand ? `<b>${esc(G.brandName(S, rt.brand))}</b> · ` : ''}${rt.freq}× pro Woche · ab ${depList(rt)} · ${fmt(G.dist(rt.a, rt.b))} km${L && L.spill > 30 ? ` · <b class="warn">ausgebucht, ${fmt(L.spill)} abgewiesen</b>` : ''}${probs ? ' · <b class="bad">Flugplan prüfen</b>' : ''}</small></span>
        <span class="lf">${L ? `${meter(L.lf, 1, lfClass(L.lf))}<small>${pct(L.lf)} voll</small>` : '<small>startet nächste Woche</small>'}</span>
        <span class="pr num ${L ? (L.profit >= 0 ? 'good' : 'bad') : ''}">${L ? money(L.profit) : '–'}<small>${L ? fmt(L.transit) + ' Umsteiger' : ''}</small></span>
      </button>`;
    }
    return h + `</div>`;
  }

  function fromBase() {
    const bs = Object.keys(S.bases);
    if (!destFrom || !S.bases[destFrom]) destFrom = bs[0];
    return destFrom;
  }
  function destList() {
    const from = fromBase();
    const q = filterText.trim().toLowerCase();
    const have = new Set(S.routes.filter(r => r.a === from || r.b === from).map(r => r.a === from ? r.b : r.a));
    const rows = G.CODES.filter(c => c !== from && !have.has(c)).map(c => {
      const A = AP[c];
      return { c, A, D: G.baseDemand(from, c), lvl: G.competitionLevel(G.carriersOn(S, from, c).length, G.compConnections(from, c).length), d: G.dist(from, c) };
    }).filter(r => !q || r.c.toLowerCase().includes(q) || r.A.city.toLowerCase().includes(q))
      .sort((a, b) => b.D - a.D);
    const bs = Object.keys(S.bases);
    return `<h2>Ziel wählen</h2>
      ${bs.length > 1 ? `<p class="muted">Start an der Basis</p><div class="seg">${bs.map(b => `<button data-a="pickfrom" data-c="${b}" aria-pressed="${b === from}">${esc(AP[b].city)}</button>`).join('')}</div>` : ''}
      <label class="field"><span>Suche</span><input id="destq" type="search" placeholder="Stadt oder Code, z. B. Enfidha oder NBE" value="${esc(filterText)}" data-live="destq" autocomplete="off"></label>
      <p class="muted">Ab ${esc(AP[from].city)}, sortiert nach Nachfrage pro Woche und Richtung.</p>
      <div class="destlist">${rows.map(r => `<button class="destrow" data-a="dest" data-c="${r.c}" data-from="${from}">
        <span class="code">${r.c}</span><span class="city">${esc(r.A.city)}<small>${fmt(r.d)} km${r.A.est ? ' · <span title="Neuer Flughafen: Einwohner, Wohlstand und Tourismus sind geschätzt">Werte geschätzt</span>' : ''}</small></span>
        <span class="num dem">${fmt(r.D)}<small>Pax/Woche</small></span>
        <span class="chips">${chipComp(r.lvl)}${chipSlot(r.c)}</span></button>`).join('') || '<p class="empty">Kein Ziel gefunden.</p>'}</div>`;
  }

  // Marktanalyse und Eröffnung
  function sheetDest(code, from) {
    if (S.bases[code] && !from) return () => sheetBase(code);
    const exist = S.routes.find(r => (r.a === code || r.b === code) && (!from || r.a === from || r.b === from));
    if (exist && !from) return () => sheetRoute(exist.id);
    from = from || fromBase();
    if (from === code) from = Object.keys(S.bases).find(b => b !== code) || from;
    const ex2 = S.routes.find(r => G.pairKey(r.a, r.b) === G.pairKey(from, code));
    if (ex2) return () => sheetRoute(ex2.id);
    draft = { from, dest: code, ac: [], freq: 0, pY: 100, pJ: 100, pW: 100, pF: 100, dep: 8 };
    return () => sheetOpen();
  }
  // Marke einer Route; mit mehreren Marken: dieselbe Strecke auch mit einer anderen Marke fliegen
  function brandLine(rt) {
    if (!G.multiBrand(S)) return '';
    const bid = rt.brand || 'main', B = G.brandOf(S, bid);
    const others = G.brandList(S).filter(b => b.id !== bid && S.week >= (b.ready || 0) && b.bases.includes(rt.a) && !S.routes.some(r => r.a === rt.a && r.b === rt.b && (r.brand || 'main') === b.id));
    return `<p class="muted">Marke: <b>${esc(B.name)}</b> (${esc((G.MODELS[B.model] || G.MODELS.network).name)})${rt.last && rt.last.cannib ? ` · <span class="warn">${fmt(rt.last.cannib)} Pass. gehen an eine eigene Marke</span>` : ''}
      ${others.map(b => `<button class="btn small ghost" data-a="brandopen" data-f="${rt.a}" data-c="${rt.b}" data-v="${b.id}">Auch mit ${esc(b.name)} fliegen</button>`).join(' ')}</p>`;
  }
  // Auswahl der Marke beim Anlegen (nur Marken mit Station an der Startbasis)
  function brandPick(from) {
    if (!G.multiBrand(S)) return '';
    const list = G.brandList(S).filter(b => b.bases.includes(from));
    const cur = draft.brand || 'main';
    return `<h3><span class="stepn">0</span> Marke</h3><div class="actions">${list.map(b => {
      const wait = S.week < (b.ready || 0), dup = S.routes.some(r => G.pairKey(r.a, r.b) === G.pairKey(draft.from, draft.dest) && (r.brand || 'main') === b.id);
      return `<button class="btn small${cur === b.id ? ' primary' : ''}" data-a="brandpick" data-v="${b.id}" ${wait || dup ? 'disabled' : ''} title="${esc((G.MODELS[b.model] || G.MODELS.network).info)}">${esc(b.name)}${wait ? ` (ab ${G.weekLabel(S, b.ready)})` : dup ? ' (fliegt schon)' : ''}</button>`;
    }).join('')}</div><p class="muted">Jede Marke rechnet mit ihrem Geschäftsmodell (Sitze, Bodenzeiten, Kosten, Kunden). Ein Flugzeug gehört immer einer Marke; freie Flugzeuge werden beim Zuteilen umlackiert.</p>`;
  }
  const winLabel = w => G.WIN[w];
  // IATA-Code und Land einer Airline (aus OpenFlights), z. B. «LX · Schweiz · »
  function carrierCode(n) {
    const i = (window.CARRIER_INFO || {})[n]; if (!i) return '';
    return esc([i[0], i[2] ? G.ccName(i[2]) : ''].filter(Boolean).join(' · ')) + ' · ';
  }
  function carrierTable(a) {
    if (!a.carrierList.length) return '<p>Heute fliegt <b>niemand direkt</b>.</p>';
    return `<div class="tablewrap"><table class="ctab"><thead><tr><th>Airline</th><th>Flüge/Wo.</th><th>Preis</th><th>Auslastung</th></tr></thead><tbody>
      ${a.carrierList.map(c => `<tr><td><b>${esc(c.name)}</b><small>${carrierCode(c.name)}${esc(c.type)}${c.hub ? ' · Heimatbasis' : ''}${c.partner ? ' · <span class="good">Partner</span>' : ''}</small><small class="deps">ab ${a.a}: ${c.deps.map(G.hm).join(', ')}</small></td><td class="num">${c.f}</td><td class="num ${c.idx < 0.95 ? 'good' : ''}">${pct(c.idx)}</td><td class="num">${c.lf == null ? '–' : pct(c.lf)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function slotBlock(a) {
    const rows = [];
    for (const c in a.slotNeed) for (const w of G.WIN_KEYS) {
      const n = a.slotNeed[c][w]; if (!n) continue;
      const inf = a.slotInfo[c] && a.slotInfo[c][w];
      const free = inf ? inf.own - inf.used : 0, okk = free >= n;
      const pool = G.slotPool(S, c, w);
      rows.push(`<li class="${okk ? '' : 'bad'}"><b>${esc(AP[c].city)}</b>, ${winLabel(w)}: ${n} nötig, ${Math.max(0, free)} frei${okk ? ' ✓' : ` · <button class="btn small" data-a="slotap" data-c="${c}">Slots kaufen</button>`}<small>Flughafen zu ${pct(pool.util)} ausgelastet</small></li>`);
    }
    const free = [a.a, a.b].filter(c => !AP[c].slot).map(c => AP[c].city);
    return `${rows.length ? `<ul class="slotneed">${rows.join('')}</ul>` : ''}${free.length ? `<p class="muted">${free.map(esc).join(' und ')}: keine Slot-Pflicht.</p>` : ''}`;
  }
  function schedBlock(sc, a, b) {
    const L = sc.legs;
    return `<div class="tt">${L.map(l => `<div class="ttrow"><span class="num">${G.hm(l.dep)}</span><span>ab ${a}</span><span class="num">${G.hm(l.arrB)}</span><span>an ${b}</span></div>
      <div class="ttrow back"><span class="num">${G.hm(l.depB)}</span><span>ab ${b}${l.wait > 0.2 ? ` <small class="warn">wartet ${G.dur(l.wait)}</small>` : ''}</span><span class="num">${G.hm(l.arrA)}</span><span>an ${a}</span></div>`).join('')}</div>
      <p class="muted">Zeiten in Ortszeit. Flugzeit ${G.dur(L[0].blk)}.${G.curfewOf(a) || G.curfewOf(b) ? ` Nachtflugverbot: ${[a, b].filter(c => G.curfewOf(c)).map(c => `${c} ${G.hm(G.curfewOf(c)[0])}–${G.hm(G.curfewOf(c)[1])}`).join(', ')}.` : ''}</p>
      ${sc.problems.length ? `<ul class="tips bad">${sc.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}`;
  }
  // Tagesprofil: wann die Leute fliegen wollen, wann die Konkurrenz fliegt, was du bekommst
  function dayBlock(a) {
    const D = a.day; if (!D || !D.length) return '';
    const W = 360, H = 150, top = 14, base = 104, x = h => 18 + (h - 5) / 18 * (W - 36);
    const max = Math.max(1, ...D.map(d => d.pax));
    const bw = (W - 36) / 18 * 1.6;
    let g = '';
    D.forEach(d => {
      const hT = (d.pax / max) * (base - top), hM = (d.mine / max) * (base - top);
      g += `<rect x="${(x(d.h) - bw / 2).toFixed(1)}" y="${(base - hT).toFixed(1)}" width="${bw.toFixed(1)}" height="${hT.toFixed(1)}" class="dem"><title>${G.hm(d.h)}: ${fmt(d.pax)} Reisende pro Woche</title></rect>`;
      if (hM > 0.5) g += `<rect x="${(x(d.h) - bw / 2).toFixed(1)}" y="${(base - hM).toFixed(1)}" width="${bw.toFixed(1)}" height="${hM.toFixed(1)}" class="mine"><title>${G.hm(d.h)}: davon ${fmt(d.mine)} bei dir</title></rect>`;
    });
    a.carrierList.forEach((c, i) => c.deps.forEach(h => { const xx = x(Math.min(23, Math.max(5, h < 4 ? h + 24 : h))); g += `<line x1="${xx.toFixed(1)}" x2="${xx.toFixed(1)}" y1="${base + 6 + i * 5}" y2="${base + 10 + i * 5}" class="comp"><title>${esc(c.name)} ${G.hm(h)}</title></line>`; }));
    (a.myDeps || []).forEach(h => { const xx = x(Math.min(23, Math.max(5, h < 4 ? h + 24 : h))); g += `<path d="M${xx.toFixed(1)} ${top - 2} l-5 -8 h10 z" class="me"><title>Dein Abflug ${G.hm(h)}</title></path>`; });
    for (let h = 6; h <= 22; h += 4) g += `<text x="${x(h)}" y="${H - 4}" class="tl">${String(h).padStart(2, '0')}</text>`;
    return `<svg class="dayprof" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tagesprofil">${g}</svg>
      <p class="legend"><span><i class="lg demq"></i>Reisende pro Tageszeit</span><span><i class="lg mine"></i>davon bei dir</span><span><i class="lg compq"></i>Abflüge Konkurrenz</span><span>▼ dein Abflug</span></p>
      ${a.gap ? `<p class="muted">Lücke im Angebot: um <b>${G.hm(a.gap.h)}</b> wollen ${fmt(a.gap.pax)} Leute pro Woche reisen, und ${a.gap.compN ? `nur ${a.gap.compN} Abflug${a.gap.compN > 1 ? 'e' : ''} der Konkurrenz liegen in der Nähe` : 'keine Konkurrenz fliegt zu dieser Zeit'}.</p>` : ''}`;
  }
  function connBlock(cn) {
    if (!cn.length) return '<p class="muted">Noch keine Anschlüsse. Sobald du an dieser Basis weitere Routen fliegst, siehst du hier die Umsteigezeiten.</p>';
    const tag = w => w <= 3 ? `<b class="good">${G.dur(w)}</b>` : w <= 6 ? `<b class="warn">${G.dur(w)}</b>` : `<b class="bad">${isFinite(w) ? G.dur(w) : '–'}</b>`;
    return `<div class="tablewrap"><table class="ctab"><thead><tr><th>Anschluss in</th><th>hin</th><th>zurück</th></tr></thead><tbody>
      ${cn.slice(0, 8).map(c => `<tr><td>${c.from} → <b>${c.hub}</b> → ${c.to}</td><td class="num">${tag(c.waitOut)}</td><td class="num">${tag(c.waitBack)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted">Wartezeit beim Umsteigen. Unter 3 Stunden ist gut, über 6 Stunden steigt kaum jemand um.</p>`;
  }
  function analysisBlock(a) {
    const showBase = !S.bases[a.b];
    return `<div class="routehead"><span class="code big">${a.a}<span class="arr">→</span>${a.b}</span><span>${esc(a.ap.city)}</span></div>
      <div class="chips">${chipComp(a.lvl)}${chipSlot(a.b)}${a.ets ? '<span class="chip ets">CO₂-pflichtig</span>' : ''}${a.rel.why ? `<span class="chip rel">${esc(a.rel.why)}</span>` : ''}</div>
      <dl class="facts">
        <dt>Distanz</dt><dd class="num">${fmt(a.d)} km</dd>
        ${CLS_ORDER.filter(c => a.demand[c] >= 1).map(c => `<dt>Nachfrage ${G.CLS_NAME[c]}</dt><dd class="num">${fmt(a.demand[c])} / Woche · $${fmt(a.fares[c])}</dd>`).join('')}
        <dt></dt><dd class="muted">pro Richtung, diese Saison, mit Marktpreis</dd>

      </dl>
      <h3>Konkurrenz</h3>${carrierTable(a)}
      ${a.conns.length ? `<p class="muted">Mit Umsteigen: ${a.conns.map(c => esc(c.who ? `${c.who} über ${AP[c.hub].city}` : AP[c.hub].city)).join(', ')}.</p>` : ''}
      <h3>Umsteiger über deine Basen</h3>
      <p>${a.transitTop.length ? `Etwa <b>${fmt(a.transit)}</b> Umsteiger pro Richtung, vor allem von und nach ${a.transitTop.slice(0, 3).map(t => `${esc(AP[t.x].city)} (${fmt(t.p)})`).join(', ')}.` : 'Noch keine. Je mehr Ziele du an einer Basis fliegst und je besser die Anschlüsse, desto mehr Leute steigen um.'}</p>
      ${showBase ? `<p class="muted">${esc(a.ap.city)} als eigene Basis: ${money(G.baseCost(a.b))}. <button class="btn small" data-a="openbase" data-c="${a.b}">Basis eröffnen</button></p>` : ''}`;
  }
  function acPicks(hypo, exceptId, demY) {
    const d = G.dist(hypo.a, hypo.b), rtNow = exceptId != null ? S.routes.find(r => r.id === exceptId) : null;
    const rtOf = q => G.routeRt(S, hypo, q.type);
    // 1. Flugzeuge, die auf dieser Route fliegen (oder dafür ausgewählt sind)
    const mine = (draft.ac || []).map(id => S.fleet.find(q => q.id === id)).filter(Boolean);
    const rowsMine = mine.map(q => {
      const st = G.seatsOf(q), cur = rtNow && rtNow.alloc ? rtNow.alloc[q.id] || 0 : 0, free = G.freeHours(S, q.id, exceptId), can = Math.floor(free / rtOf(q) + 1e-9);
      return `<div class="acrow on"><span><b>${esc(q.reg)}</b> ${esc(q.type)}<small>${fmt(st.tot)} Sitze${cur ? ` · fliegt hier ${cur}×` : ''} · Platz für bis ${can}× auf dieser Route</small></span>
        <button class="btn small ghost" data-a="acdel" data-id="${q.id}">Entfernen</button></div>`;
    }).join('');
    // 2. Freie, passende Flugzeuge, nach Typ gruppiert (ausgebuchte werden nicht gezeigt)
    let hidden = 0;
    const frt = mine.length ? !!AC[mine[0].type].freighter : null;
    const avail = S.fleet.filter(q => !(draft.ac || []).includes(q.id) && G.canFly(q.type, hypo.a, hypo.b) && (frt === null || !!AC[q.type].freighter === frt))
      .map(q => ({ q, free: G.freeHours(S, q.id, exceptId), can: Math.floor(G.freeHours(S, q.id, exceptId) / rtOf(q) + 1e-9) }))
      .filter(x => { if (x.can < 1 || (exceptId == null && !G.fitsAnywhere(S, x.q, hypo))) { hidden++; return false; } return true; });
    const groups = {};
    for (const x of avail) (groups[x.q.type] = groups[x.q.type] || []).push(x);
    const tooShort = S.fleet.filter(q => AC[q.type].range < d).length;
    const noRwy = S.fleet.filter(q => AC[q.type].range >= d && !G.canFly(q.type, hypo.a, hypo.b)).length;
    // Passt am besten: Sitze bei täglichem Flug nahe an der Nachfrage pro Richtung
    const fit = type => demY > 0 ? Math.abs(Math.log(G.seatsOf(groups[type][0].q).tot * 7 / Math.max(50, demY * 0.85))) : -G.seatsOf(groups[type][0].q).tot;
    const order = Object.keys(groups).sort((x, y) => fit(x) - fit(y));
    const rowsAvail = order.map(type => [type, groups[type]]).map(([type, xs], gi) => {
      xs.sort((p, q) => q.free - p.free);
      const best = xs[0];
      return `<div class="acrow"><span><b>${esc(type)}</b>${gi === 0 && demY > 0 ? ' <span class="chip good">passt am besten</span>' : ''}<small>${xs.length} frei · ${fmt(G.seatsOf(best.q).tot)} Sitze · das freieste: ${esc(best.q.reg)} mit ${Math.round(best.free)} h, bis ${best.can}× hier</small></span>
        <button class="btn small" data-a="acadd" data-id="${best.q.id}">+ ${esc(best.q.reg)}</button></div>
        ${xs.length > 1 ? `<details class="acmore"><summary>Andere ${esc(type)} wählen</summary>${xs.slice(1).map(x => `<div class="acrow sub"><span>${esc(x.q.reg)}<small>${Math.round(x.free)} h frei · bis ${x.can}×</small></span><button class="btn small ghost" data-a="acadd" data-id="${x.q.id}">+ ${esc(x.q.reg)}</button></div>`).join('')}</details>` : ''}`;
    }).join('');
    return `${mine.length ? `<div class="aclist">${rowsMine}</div>` : '<p class="muted">Noch kein Flugzeug gewählt.</p>'}
      <h4 class="acsub">Flugzeug dazunehmen</h4>
      ${rowsAvail ? `<div class="aclist">${rowsAvail}</div>` : '<p class="muted">Kein freies Flugzeug mit genug Reichweite. Hol unten ein neues.</p>'}
      <p class="muted">${hidden ? `${hidden} ausgebuchte Flugzeuge ausgeblendet. ` : ''}${tooShort ? `${tooShort} mit zu wenig Reichweite (${fmt(d)} km nötig). ` : ''}${noRwy ? `${noRwy} brauchen eine längere Piste (${pisteTxt(hypo.a, hypo.b)}).` : ''}</p>`;
  }
  // Welcher Flugzeugtyp passt am besten zu dieser Route?
  function typeBlock(rt) {
    if (!draft.cmp) return `<div class="actions"><button class="btn small" data-a="cmptypes">Flugzeugtyp vergleichen</button><span class="muted small">Welches Flugzeug passt am besten zu dieser Route?</span></div>`;
    const A = G.typeAdvice(S, rt), cur = A.cur ? A.cur.profit : 0;
    const curT = [...new Set(rt.ac.map(i => (S.fleet.find(q => q.id === i) || {}).type).filter(Boolean))].join(', ');
    const top = A.list[0], fine = !top || top.profit <= cur + 20000;
    return `<div class="typecmp"><h4 class="acsub">Flugzeugtyp vergleichen</h4>
      <p class="muted">Jetzt: ${esc(curT)} · ${A.cur ? `${pct(A.cur.lf)} voll · <b class="num ${cur >= 0 ? 'good' : 'bad'}">${money(cur)}</b> pro Woche (Jahresschnitt)` : ''}.${fine ? ' <b class="good">Dein jetziges Flugzeug passt schon gut.</b>' : ''}</p>
      <div class="aclist">${A.list.map(x => `<div class="acrow"><span><b>${esc(x.type)}</b> · ${x.n} ${x.n === 1 ? 'Flugzeug' : 'Flugzeuge'} für ${x.freq}× pro Woche
        <small>${pct(x.lf)} voll · <b class="num ${x.profit >= 0 ? 'good' : 'bad'}">${money(x.profit)}</b> pro Woche (${x.profit >= cur ? '+' : '−'}${money(Math.abs(x.profit - cur)).replace('$', '$')} gegenüber jetzt)${x.newFam ? ' · neue Flugzeugfamilie, $120k pro Woche bereits abgezogen' : ''}</small></span>
        <span class="acbtns"><button class="btn small primary" data-a="swap" data-id="${rt.id}" data-t="${esc(x.type)}" data-m="buy" data-f="${x.freq}">Kaufen · ${money(x.buy)}</button><button class="btn small" data-a="swap" data-id="${rt.id}" data-t="${esc(x.type)}" data-m="lease" data-f="${x.freq}">Leasen · ${money(x.lease)}/Wo.</button></span></div>`).join('')}</div>
      <label class="auto"><input type="checkbox" data-dropold="1" ${draft.dropOld ? 'checked' : ''}><span>Alte Flugzeuge danach abgeben (gekaufte verkaufen, geleaste zurückgeben), sofern sie keine andere Route mehr fliegen. Sonst bleiben sie frei für andere Routen.</span></label>
      <p class="muted">Rechnet mit neuen Flugzeugen und derselben Abflugzeit. Kaufen kostet einmalig den Preis, danach nur noch Versicherung; Leasen kostet jede Woche.</p></div>`;
  }
  const depList = r => G.sched(S, r).legs.map(l => G.hm(l.dep)).join(', ');
  // Hypothese aus dem Entwurf (neue Route oder bestehende Route)
  function draftHypo() {
    const rt = draft.rid != null ? S.routes.find(r => r.id === draft.rid) : null;
    return rt ? Object.assign({}, rt, { ac: draft.ac.slice(), freq: draft.freq, dep: draft.dep, deps: draft.deps || null })
      : { id: -1, a: draft.from, b: draft.dest, ac: (draft.ac || []).slice(), freq: draft.freq || 7, dep: draft.dep, deps: draft.deps || null };
  }
  // Abflugzeit-Leiste: 48 halbe Stunden, grün = geht, gelb = Slots werden gekauft, grau = Nachtflugverbot, rot = Flughafen voll
  // Bei mehreren Flügen pro Tag: alle zusammen verschieben oder jeden Flug einzeln setzen
  function depStripHtml(hypo, exceptId) {
    const sc = G.sched(S, hypo), multi = sc.perDay > 1;
    const k = multi && draft.legK != null && draft.legK < sc.perDay ? draft.legK : null;
    const legDeps = sc.legs.map(l => Math.round(l.dep * 2) / 2);
    const st = G.depStrip(S, hypo, exceptId, k), ci = k == null ? 0 : k, cur = legDeps[ci];
    const others = legDeps.filter((h, i) => i !== ci);
    const tabs = multi ? `<div class="seg legtabs"><button data-a="legk" data-k="" aria-pressed="${k == null}">Alle zusammen</button>${sc.legs.map((l, i) => `<button data-a="legk" data-k="${i}" aria-pressed="${k === i}">${i + 1}. Flug ${G.hm(l.dep)}</button>`).join('')}</div>
      <p class="muted">${k == null ? `${sc.perDay} Flüge pro Tag. Tippe auf die Leiste, um alle zusammen zu verschieben (gleichmässiger Abstand), oder wähle oben einen Flug, um seine Zeit einzeln zu setzen.` : `Tippe auf die Leiste, um die Abflugzeit vom ${k + 1}. Flug zu setzen. Die anderen Flüge bleiben, wo sie sind (umrandet).`}</p>` : '';
    const cell = x => `<button class="dc ${x.st}${x.h === cur ? ' sel' : others.includes(x.h) ? ' sel2' : ''}${k != null && (x.st === 'busy' || x.st === 'partial') ? ' blocked' : ''}" data-a="setdep" data-h="${x.h}" ${x.st === 'curfew' || x.st === 'full' || (k != null && (x.st === 'busy' || x.st === 'partial')) ? 'disabled' : ''} title="${G.hm(x.h)}${x.why ? ' · ' + esc(x.why) : x.cost ? ' · Slots ' + money(x.cost) : ' · frei'}"></button>`;
    const sel = st.find(x => x.h === cur);
    return `${tabs}<div class="depstrip" role="group" aria-label="Abflugzeit">${st.map(cell).join('')}</div>
      <div class="depaxis">${[0, 6, 12, 18, 24].map(h => `<span>${String(h).padStart(2, '0')}</span>`).join('')}</div>
      <p class="legend"><span><i class="lg dc-ok"></i>frei</span><span><i class="lg dc-cost"></i>Slots werden gekauft</span><span><i class="lg dc-curfew"></i>Nachtflugverbot</span><span><i class="lg dc-full"></i>Flughafen voll</span></p>
      ${sel && (sel.st === 'curfew' || sel.st === 'full') ? `<p class="bad">${G.hm(cur)} geht nicht: ${esc(sel.why)}. Tippe auf ein grünes oder gelbes Feld.</p>` : ''}`;
  }
  function schedLine(hypo) {
    const sc = G.sched(S, hypo);
    return sc.legs.map(l => `<span class="num">${G.hm(l.dep)}</span> ${hypo.a} → <span class="num">${G.hm(l.arrB)}</span> ${hypo.b} · zurück <span class="num">${G.hm(l.depB)}</span> → <span class="num">${G.hm(l.arrA)}</span>${l.wait > 0.2 ? ` <small class="warn">(wartet ${G.dur(l.wait)} wegen Nachtflugverbot)</small>` : ''}`).join('<br>');
  }
  // Passende neue Flugzeuge für eine Strecke (wie in AM4: direkt aus der Route heraus holen)
  // Pisten beider Enden in Worten
  function pisteTxt(a, b) { return [a, b].filter(c => AP[c].rwy).map(c => `${esc(AP[c].city)} ${fmt(AP[c].rwy)} m${AP[c].elev > 1000 ? ` auf ${fmt(AP[c].elev)} m ü. M.` : ''}`).join(', '); }
  function newAcFor(d, demY, a, b) {
    const L = Object.entries(AC).filter(([k, t]) => !t.freighter && t.range >= d * 1.02 && (!a || G.canFly(k, a, b)))
      .map(([k, t]) => ({ k, t, fit: Math.abs(Math.log((t.units * 7) / Math.max(50, demY * 0.7))) + t.lease / 2000 }))
      .sort((a, b) => a.fit - b.fit).slice(0, 3);
    return L.map(({ k, t }) => `<div class="newac"><span><b>${esc(k)}</b><small>${fmt(t.units)} Plätze · ${fmt(t.range)} km</small></span>
      <button class="btn small" data-a="leasefor" data-t="${esc(k)}">Leasen · $${fmt(t.lease)}k/Wo.</button>
      <button class="btn small ghost" data-a="buyfor" data-t="${esc(k)}">Kaufen · ${money(t.price * 1e6)}</button></div>`).join('');
  }
  // Preisniveau eines Markts in Worten
  function marketLine(a) {
    const m = a.market; if (!m) return '';
    const why = [m.w > 1.2 ? 'hohes Einkommen' : m.w < 0.8 ? 'tiefes Einkommen' : '', m.ls < 0.35 ? 'viele Geschäftsreisende' : m.ls > 0.7 ? 'viele Ferienreisende' : '', m.nL ? `${m.nL} ${m.nL === 1 ? 'Billigairline' : 'Billigairlines'} drücken die Economy-Preise` : ''].filter(Boolean);
    return `Preisniveau Economy <b class="num">${Math.round(m.Y * 100)} %</b>, Business <b class="num">${Math.round(m.J * 100)} %</b> vom Schnitt ab Zürich${why.length ? ` (${why.join(', ')})` : ''}.`;
  }
  function sheetOpen() {
    const hypo = Object.assign({ id: -1, a: draft.from, b: draft.dest, ac: draft.ac.slice(), freq: draft.freq || 7, dep: draft.dep, deps: draft.deps || null }, hypoPrices());
    if (draft.brand && draft.brand !== 'main') hypo.brand = draft.brand;
    const acs = draft.ac.map(id => S.fleet.find(a => a.id === id)).filter(Boolean);
    // Beim ersten Flugzeug: Abflugzeit und Frequenz automatisch vorschlagen
    if (acs.length && !draft.auto) {
      draft.auto = true;
      const ap = G.autoPlan(S, hypo, acs, null);
      if (ap) { draft.dep = ap.dep; draft.freq = ap.freq; hypo.dep = ap.dep; draft.noPlan = false; } else draft.noPlan = true;
    }
    const maxF = acs.length ? G.capFor(S, acs, hypo, null) : 0;
    if (acs.length && maxF && (!draft.freq || draft.freq > maxF)) { draft.freq = Math.max(1, Math.min(maxF, G.suggestFreq(S, hypo, acs) || 1)); }
    hypo.freq = draft.freq || 7;
    const a = G.analyze(S, hypo.a, hypo.b, hypo);
    const d = G.dist(hypo.a, hypo.b);
    const okAcs = S.fleet.filter(q => G.canFly(q.type, hypo.a, hypo.b));
    const q = acs.length && maxF ? G.slotQuote(S, hypo, null) : null;
    const e = acs.length && maxF ? G.estimateRoute(S, hypo) : null;
    const fee = 250000, total = fee + (q && q.ok ? q.cost : 0);
    const demRow = CLS_ORDER.filter(c => a.demand[c] >= 1).map(c => `<span class="dm"><small>${G.CLS_NAME[c]}</small><b class="num">${fmt(a.demand[c])}</b><small>$${fmt(a.fares[c])}</small></span>`).join('');
    return `<div class="routehead"><span class="code big">${hypo.a}<span class="arr">→</span>${hypo.b}</span><span>${esc(AP[hypo.b].city)} · ${fmt(d)} km</span></div>
      <p class="muted">Pisten: ${(pisteTxt(hypo.a, hypo.b) || 'unbekannt').replace(/\.?$/, '.')}${AP[hypo.b].est ? ` ${esc(AP[hypo.b].city)} ist neu im Spiel: Einwohner, Wohlstand und Tourismus sind geschätzt.` : ''}</p>
      <div class="chips">${chipComp(a.lvl)}${chipSlot(hypo.b)}${a.ets ? '<span class="chip ets">CO₂-pflichtig</span>' : ''}</div>
      <div class="demrow">${demRow}</div>
      ${lightBlock(hypo)}
      <p class="muted">Nachfrage pro Woche und Richtung, mit Marktpreis. ${marketLine(a)} ${a.carrierList.length ? `Konkurrenz: ${a.carrierList.map(c => `${esc(c.name)} ${c.f}×`).join(', ')}.` : 'Niemand fliegt direkt.'}</p>

      ${brandPick(hypo.a)}
      <section class="card fpfirst"><h3>Strecke zuerst</h3><p class="muted">Eröffnen und im Flugplan nur die Starts setzen (Tag und Uhrzeit). Welche Flugzeuge fliegen, ergibt sich automatisch aus dem Pool ${esc(AP[hypo.a].city)}. Fehlt eins, steht der Start als «nicht besetzt» da, mit Knopf «Flugzeug hinzufügen».</p>
        <div class="actions"><button class="btn primary" data-a="doopenfl">Strecke eröffnen und planen · ${money(250000)} + Slots</button></div></section>
      <details class="oldopen" ${acs.length ? 'open' : ''}><summary>Oder klassisch: mit gewähltem Flugzeug und Frequenz</summary>
      <h3><span class="stepn">1</span> Flugzeug</h3>
      ${okAcs.length ? `<div class="picks">${acPicks(hypo, null, a.demand.Y)}</div>` : '<p class="muted">Kein eigenes Flugzeug mit genug Reichweite und passender Piste.</p>'}
      <details class="newacs" ${okAcs.some(q2 => G.freeHours(S, q2.id, null) > 10) ? '' : 'open'}><summary>Neues Flugzeug für diese Strecke holen</summary>${newAcFor(d, a.demand.Y, hypo.a, hypo.b) || `<p class="muted">Kein Typ kann diese Strecke fliegen (Pisten: ${pisteTxt(hypo.a, hypo.b)}).</p>`}</details>

      ${acs.length ? `<h3><span class="stepn">2</span> Flugplan</h3>
      ${draft.noPlan ? `<p class="bad">Mit diesem Flugzeug findet sich keine machbare Zeit: Die Flughäfen sind zu den möglichen Zeiten voll. Versuche es mit weniger Flügen oder später, wenn Slots frei werden.</p>` : ''}
      ${maxF ? `${depStripHtml(hypo, null)}
      <p class="schedline">${schedLine(hypo)}</p>
      <div class="actions"><button class="btn small" data-a="bestdep">Beste Zeit automatisch</button></div>
      ${slider('freq', 'Flüge pro Woche', Math.min(draft.freq, maxF), 1, Math.max(1, maxF), 1, v => `${v}× · ${v >= 7 ? Math.round(v / 7 * 10) / 10 + '× täglich' : 'nicht täglich'}`)}` : '<p class="bad">Die gewählten Flugzeuge haben keine freien Stunden mehr.</p>'}

      <h3><span class="stepn">3</span> Preis und Erwartung</h3>
      <details ${draft.openPrices ? 'open' : ''} data-keep="openPrices"><summary>Preise anpassen (Vorschlag: Marktpreis)</summary>${priceSliders(a, a.classes)}</details>
      ${e ? estBlock(e, 'Erwartung pro Woche') : ''}
      ${q && q.cost ? `<p class="muted">Slots werden automatisch gekauft: ${q.buys.map(b => `${b.n} in ${esc(AP[b.c].city)} (${esc(G.WIN[b.w])})`).join(', ')} · <b>${money(q.cost)}</b> einmalig.</p>` : ''}
      <div class="actions"><button class="btn primary big" data-a="doopen" ${maxF && q && q.ok ? '' : 'disabled'}>Route eröffnen · ${money(total)}</button></div>` : ''}</details>

      <details><summary>Marktanalyse, Tagesprofil und Anschlüsse</summary>
        <h3>Tagesprofil ${hypo.a} → ${hypo.b}</h3>${dayBlock(a)}
        <h3>Konkurrenz</h3>${carrierTable(a)}
        <h3>Umsteiger</h3><p>${a.transitTop.length ? `Etwa <b>${fmt(a.transit)}</b> Umsteiger pro Richtung, vor allem ${a.transitTop.slice(0, 3).map(t => `${esc(AP[t.x].city)} (${fmt(t.p)})`).join(', ')}.` : 'Noch keine.'}</p>
        ${acs.length ? `<h3>Anschlüsse</h3>${connBlock(G.connections(S, hypo, hypo))}` : ''}
      </details>`;
  }
  function estBlock(e, title) {
    if (!e) return '';
    return `<div class="estimate"><b class="esttitle">${title}</b>
      <div class="estgrid"><span>Passagiere<b class="num">${fmt(e.pax * 2)}</b></span><span>Auslastung<b class="num ${lfClass(e.lf)}">${pct(e.lf)}</b></span>
      ${e.cargo && e.cargo.t > 0.5 ? `<span>Fracht<b class="num">${fmt(e.cargo.t)} t</b></span><span>Frachtumsatz<b class="num">${money(e.cargo.rev)}</b></span>` : ''}
      <span>Umsatz<b class="num">${money(e.rev)}</b></span><span>Kosten<b class="num">${money(e.cost)}</b></span>
      <span class="wide">Ergebnis pro Woche<b class="num ${e.profit >= 0 ? 'good' : 'bad'}">${money(e.profit)}</b></span>
      ${e.later && Math.abs(e.later.profit - e.profit) > 5000 ? `<span class="wide">Nach Reaktion der Konkurrenz (${fmt(e.later.pax * 2)} Pass., ${pct(e.later.lf)} voll)<b class="num ${e.later.profit >= 0 ? 'good' : 'bad'}">${money(e.later.profit)}</b></span>` : ''}
      ${e.entrant ? `<span class="wide">Falls z. B. ${esc(e.entrant.who)} neu einsteigt (${fmt(e.entrant.pax * 2)} Pass., ${pct(e.entrant.lf)} voll)<b class="num ${e.entrant.profit >= 0 ? 'good' : 'bad'}">${money(e.entrant.profit)}</b></span>` : ''}</div>
      ${e.entrant ? `<small class="warn">${e.entry === 'high' ? 'Eine Strecke ohne Konkurrenz und mit Gewinn lockt neue Airlines an. Rechne damit, dass innerhalb eines Jahres jemand einsteigt.' : 'Gewinnbringende oder volle Strecken locken neue Konkurrenz an.'}</small>` : ''}
      ${e.anc > 500 ? `<small>Im Umsatz enthalten: ${money(e.anc)} aus Zusatzverkäufen.</small>` : ''}
      ${e.spill > 20 ? `<small>${fmt(e.spill * 2)} Passagiere finden keinen Platz.</small>` : ''}${e.now ? `<small>Im Jahresschnitt. Wegen der ${e.season > 1 ? 'Hochsaison' : 'Nebensaison'} sind es zurzeit eher ${money(e.now.profit)} pro Woche.</small>` : ''}<small>Schätzung im Jahresschnitt, beide Richtungen zusammen, inklusive Anteil an Personal und Verwaltung.</small></div>`;
  }
  function cargoBlock(rt, hypo) {
    const L = rt.last && rt.last.cargo, D = G.cargoDemand(rt.a, rt.b) * 2, y = G.cargoYield(rt.a, rt.b);
    return `<h3>Fracht</h3>
      <p class="muted">Markt ${esc(AP[rt.a].city)} ↔ ${esc(AP[rt.b].city)}: etwa ${fmt(D)} t pro Woche, Grundpreis $${fmt(y)} pro Tonne. Passagierflugzeuge tragen Fracht im Bauch (Schmalrumpf 2 t, Grossraum 18 t pro Flug), Frachter ihre volle Nutzlast.${L ? ` Letzte Woche: <b class="num">${fmt(L.t)} t</b> von ${fmt(L.cap)} t Platz, ${money(L.rev)}.` : ''}</p>
      ${L && L.ab ? `<p class="muted">Hin ${rt.a}→${rt.b}: ${fmt(L.ab.t)} t von ${fmt(L.ab.cap)} t (Markt ${fmt(L.ab.D)} t) · Zurück ${rt.b}→${rt.a}: ${fmt(L.ba.t)} t von ${fmt(L.ba.cap)} t (Markt ${fmt(L.ba.D)} t).${Object.keys(Object.assign({}, L.ab.miss, L.ba.miss)).length ? ` Verpasst: ${Object.keys(Object.assign({}, L.ab.miss, L.ba.miss)).map(k => G.CG.kinds[k].name).join(', ')}.` : ''} Details unter <a href="#" data-a="go" data-v="cargo">Routen → Fracht</a>.</p>` : ''}
      ${slider('pC', 'Frachtpreis', draft.pC || 100, 50, 200, 5, v => `${v} % · $${fmt(y * v / 100)} pro Tonne`)}`;
  }
  function slider(key, label, val, min, max, step, show) {
    return `<label class="field"><span>${label}<b id="lv-${key}">${show(val)}</b></span>
      <input type="range" id="sl-${key}" min="${min}" max="${max}" step="${step}" value="${val}" data-live="${key}"></label>`;
  }

  let routeTab = 'plan';
  function sheetRoute(id) {
    const rt = S.routes.find(r => r.id === id);
    if (!rt) { closeSheet(); return ''; }
    if (draft.rid !== id) { draft = { rid: id, ac: rt.ac.slice(), freq: rt.freq, pY: Math.round(rt.pY * 100), pJ: Math.round(rt.pJ * 100), pW: Math.round(G.priceOf(rt, 'W') * 100), pF: Math.round(G.priceOf(rt, 'F') * 100), pC: Math.round((rt.pC || 1) * 100), dep: rt.dep, deps: rt.deps ? rt.deps.slice() : null, legK: null }; }
    const hypo = Object.assign({}, rt, { ac: draft.ac.slice(), freq: draft.freq, dep: draft.dep, deps: draft.deps || null }, hypoPrices());
    const acs = draft.ac.map(i => S.fleet.find(q => q.id === i)).filter(Boolean);
    const maxF = acs.length ? G.capFor(S, acs, hypo, rt.id) : 0;
    hypo.freq = Math.min(draft.freq, maxF || 1);
    const a = G.analyze(S, rt.a, rt.b, hypo);
    const L = rt.last;
    const changed = draft.freq !== rt.freq || Math.abs(draft.dep - rt.dep) > 0.01 || JSON.stringify(draft.deps || null) !== JSON.stringify(rt.deps || null) || draft.ac.join() !== rt.ac.join() || CLS_ORDER.some(c => Math.abs((draft['p' + c] || 100) - Math.round(G.priceOf(rt, c) * 100)) > 0) || (draft.pC || 100) !== Math.round((rt.pC || 1) * 100);
    const tabs = `<div class="seg tabs">${[['plan', 'Planung'], ['nachfrage', 'Nachfrage'], ['markt', 'Markt'], ['netz', 'Netz & Slots']].map(([k, l]) => `<button data-a="rtab" data-t="${k}" aria-pressed="${k === routeTab}">${l}</button>`).join('')}</div>`;
    const head = `<div class="routehead"><span class="code big">${rt.a}<span class="arr">→</span>${rt.b}</span><span>${esc(AP[rt.b].city)} · ${fmt(G.dist(rt.a, rt.b))} km</span></div>
      ${brandLine(rt)}
      ${L && L.seats ? `<div class="actions"><button class="btn small" data-a="mxopen" data-rid="${rt.id}">Massnahmen${G.mxActive(S, rt).length ? ` (${G.mxActive(S, rt).map(m => G.MX[m.k].name).join(', ')})` : ''}</button><button class="btn small ghost" data-a="go" data-v="flugplan">Im Flugplan zeigen</button></div>` : ''}
      ${L ? `<section class="kpis small">
        ${kpi('Ergebnis', money(L.profit), L.profit >= 0 ? 'good' : 'bad', `Umsatz ${money(L.rev)}${L.anc > 500 ? `, davon Zusatz ${money(L.anc)}` : ''}`)}
        ${kpi('Auslastung', pct(L.lf), lfClass(L.lf), L.seats ? `${fmt(L.paxY + L.paxJ)} von ${fmt(L.seats)} Plätzen` : 'Frachtraum')}
        ${kpi('Umsteiger', fmt(L.transit), '', `${fmt(L.local)} Direktreisende${L.feed ? ` · ${fmt(L.feed)} von Partnern` : ''}`)}
        ${L.seats ? kpi('Abgewiesen', fmt(L.spill), L.spill > 50 ? 'warn' : '', 'kein Platz mehr frei') : kpi('Fracht', fmt(L.cargo ? L.cargo.t : 0) + ' t', '', L.cargo ? `${money(L.cargo.rev)} Umsatz` : '')}
      </section>${cxBlock(rt)}` : '<p class="muted">Die Route startet mit der nächsten simulierten Woche.</p>'}${tabs}`;
    let body = '';
    if (routeTab === 'plan') {
      const adv = G.routeAdvice(S, rt);
      const q = maxF ? G.slotQuote(S, hypo, rt.id) : null;
      body = `${L && L.byCls ? `<p class="muted classline">${CLS_ORDER.filter(c => L.byCls[c] > 0.5).map(c => `${G.CLS_NAME[c]} <b class="num">${fmt(L.byCls[c])}</b>`).join(' · ')} Passagiere</p>` : ''}${L ? bars(rt.hist, { h: 60, label: 'Ergebnis pro Woche' }) : ''}
      ${adv.length ? `<ul class="tips">${adv.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <h3>Flugzeuge</h3><div class="picks">${acPicks(hypo, rt.id, a.demand.Y)}</div>
      ${typeBlock(rt)}
      <h3>Abflugzeit</h3>${acs.length ? depStripHtml(hypo, rt.id) : ''}
      <p class="schedline">${schedLine(hypo)}</p>
      <div class="actions"><button class="btn small" data-a="bestdep">Beste Zeit automatisch</button></div>
      ${acs.length ? (maxF ? slider('freq', 'Flüge pro Woche', Math.min(draft.freq, maxF), 1, Math.max(1, maxF), 1, v => `${v}× · ${v >= 7 ? Math.round(v / 7 * 10) / 10 + '× täglich' : 'nicht täglich'}`) : '<p class="bad">Mit dieser Abflugzeit haben die Flugzeuge keine freien Stunden.</p>') : '<p class="warn">Wähle mindestens ein Flugzeug.</p>'}
      <details ${draft.openPrices ? 'open' : ''} data-keep="openPrices"><summary>Preise${L && L.seats ? '' : ' und Fracht'}</summary>${priceSliders(a, a.classes)}${cargoBlock(rt, hypo)}</details>
      ${acs.length && maxF ? estBlock(G.estimateRoute(S, hypo), changed ? 'Schätzung mit den neuen Einstellungen' : 'Schätzung') : ''}
      ${q && q.cost ? `<p class="muted">Zusätzliche Slots werden automatisch gekauft: ${money(q.cost)}.</p>` : ''}
      <div class="actions"><button class="btn primary" data-a="saveroute" data-id="${id}" ${changed ? '' : 'disabled'}>Änderungen speichern</button>
      <button class="btn ghost danger" data-a="closeroute" data-id="${id}">${confirmKey === 'close' + id ? 'Wirklich schliessen?' : 'Route schliessen'}</button></div>`;
    } else if (routeTab === 'nachfrage') {
      body = funnelBlock(rt);
    } else if (routeTab === 'markt') {
      const tot = a.sharesY.reduce((x, y) => x + y, 0) || 1;
      const opts = a.options.map((o, i) => ({ o, s: a.sharesY[i] / tot })).sort((x, y) => y.s - x.s);
      body = `<h3>Wer bekommt die Economy-Passagiere?</h3>
      <div class="share">${opts.map(x => `<div class="sharerow ${x.o.who === 'me' ? 'me' : ''}"><span>${esc(x.o.label)}<small>${x.o.stops ? `1 Umstieg${x.o.wait != null ? `, ${G.dur(x.o.wait)} warten` : ''}` : 'direkt'} · Preis ${pct(x.o.idx)} · ${fmt(x.o.freq)}× pro Woche</small></span>${meter(x.s, 1, x.o.who === 'me' ? 'me' : '')}<b class="num">${pct(x.s)}</b></div>`).join('')}</div>
      <h3>Konkurrenz</h3>${carrierTable(a)}
      <h3>Tagesprofil ${rt.a} → ${rt.b}</h3>${dayBlock(a)}
      <details><summary>Ganze Marktanalyse</summary>${analysisBlock(a)}</details>`;
    } else {
      body = `<h3>Flugplan</h3>${schedBlock(a.sched, rt.a, rt.b)}
      <h3>Anschlüsse</h3>${connBlock(G.connections(S, hypo, hypo))}
      <h3>Slots</h3>${slotBlock(a)}`;
    }
    return head + body;
  }

  // ---------- Umlaufplan (Wochenplan pro Flugzeug, wie in AirlineSim) ----------
  function ganttLayout(q) {
    const occ = [], bars = []; let missing = 0;
    const free = (st, len) => occ.every(([x, y]) => { for (const sh of [-168, 0, 168]) if (st < y + sh && st + len > x + sh) return false; return true; });
    const rs = S.routes.filter(r => r.alloc && r.alloc[q.id]);
    for (const rt of rs) {
      const n = rt.alloc[q.id], sc = G.sched(S, rt);
      for (let k = 0; k < n; k++) {
        let placed = false;
        for (let tryL = 0; tryL < sc.legs.length && !placed; tryL++) {
          const leg = sc.legs[(k + tryL) % sc.legs.length], rot = G.rotation(rt.a, rt.b, q.type, leg.dep, S.week);
          const pref = Math.floor(k * 7 / n);
          for (let i = 0; i < 7 && !placed; i++) {
            const day = (pref + i) % 7, st = day * 24 + leg.dep;
            if (free(st, rot.rt)) { occ.push([st, st + rot.rt]); bars.push({ rt, st, len: rot.rt, blk: rot.blk, turn: AC[q.type].turn + rot.wait }); placed = true; }
          }
        }
        if (!placed) missing++;
      }
    }
    return { bars, missing };
  }
  let ganttSort = 'reg', ganttType = 'all';
  function ganttSvg() {
    if (!S.fleet.length) return '<p class="empty">Keine Flugzeuge.</p>';
    const util = q => (G.WEEK_H - G.freeHours(S, q.id)) / G.WEEK_H;
    const types = [...new Set(S.fleet.map(q => q.type))];
    if (ganttType !== 'all' && !types.includes(ganttType)) ganttType = 'all';
    let fleet = S.fleet.filter(q => ganttType === 'all' || q.type === ganttType);
    if (ganttSort === 'type') fleet = fleet.slice().sort((a, b) => a.type.localeCompare(b.type) || a.reg.localeCompare(b.reg));
    else if (ganttSort === 'util') fleet = fleet.slice().sort((a, b) => util(a) - util(b));
    const idle = S.fleet.filter(q => !S.routes.some(r => r.alloc && r.alloc[q.id])), low = S.fleet.filter(q => util(q) < 0.5 && !idle.includes(q));
    const tools = `<div class="gtools"><div class="seg">${[['reg', 'Kennzeichen'], ['type', 'Typ'], ['util', 'Auslastung']].map(([k, l]) => `<button data-a="gsort" data-v="${k}" aria-pressed="${ganttSort === k}">${l}</button>`).join('')}</div>
      <label class="field inline"><select data-gtype="1"><option value="all">Alle Typen (${S.fleet.length})</option>${types.map(t => `<option value="${esc(t)}" ${t === ganttType ? 'selected' : ''}>${esc(t)} (${S.fleet.filter(q => q.type === t).length})</option>`).join('')}</select></label></div>
      ${idle.length || low.length ? `<p class="warn">${idle.length ? `${idle.length} ${idle.length === 1 ? 'Flugzeug fliegt' : 'Flugzeuge fliegen'} gar nicht (${idle.slice(0, 6).map(q => esc(q.reg)).join(', ')}${idle.length > 6 ? ' …' : ''}). ` : ''}${low.length ? `${low.length} unter 50 % ausgelastet. ` : ''}Tippe auf ein Kennzeichen: Dort siehst du, auf welchen Routen es zusätzlich fliegen kann.</p>` : ''}`;
    const LW = 190, W = 1000, PW = W - LW, RH = 30, top = 22, H = top + fleet.length * RH + 4, x = h => LW + h / 168 * PW;
    const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
    let g = '';
    for (let d = 0; d < 7; d++) { g += `<text x="${x(d * 24 + 12)}" y="14" class="gday">${DAYS[d]}</text>`; g += `<line x1="${x(d * 24)}" x2="${x(d * 24)}" y1="${top - 4}" y2="${H}" class="gd"/>`; for (const hh of [6, 12, 18]) g += `<line x1="${x(d * 24 + hh)}" x2="${x(d * 24 + hh)}" y1="${top}" y2="${H}" class="gh"/>`; }
    const colorOf = rt => 'gc' + (S.routes.indexOf(rt) % 6);
    fleet.forEach((q, i) => {
      const y = top + i * RH, u0 = util(q);
      g += `<g data-a="ac" data-id="${q.id}" class="grow" role="button" tabindex="0"><rect x="0" y="${y}" width="${LW - 4}" height="${RH - 4}" class="glab"/><text x="6" y="${y + 17}" class="greg">${esc(q.reg)}</text><text x="${LW - 52}" y="${y + 17}" class="gtype">${esc(q.type.replace(/ \(.*\)/, ''))}</text><text x="${LW - 10}" y="${y + 17}" class="gtype ${u0 < 0.5 ? 'gwarn' : ''}">${Math.round(u0 * 100)}%</text></g>`;
      if (G.isDown(S, q)) { g += `<rect x="${x(0)}" y="${y + 2}" width="${PW}" height="${RH - 8}" class="gmnt"/><text x="${x(84)}" y="${y + 15}" class="gtxt c">${esc(q.mnt.kind)} bis ${esc(G.weekLabel(S, q.mnt.until))}</text>`; return; }
      const L = ganttLayout(q);
      for (const b of L.bars) {
        for (const sh of [0, -168]) {
          const s0 = b.st + sh; if (s0 + b.len <= 0 || s0 >= 168) continue;
          const xa = x(Math.max(0, s0)), xb = x(Math.min(168, s0 + b.len)), w = Math.max(1, xb - xa);
          g += `<g data-a="route" data-id="${b.rt.id}" role="button" tabindex="0"><title>${b.rt.a}–${b.rt.b} ab ${G.hm(b.st % 24)} · Umlauf ${G.dur(b.len)}</title><rect x="${xa.toFixed(1)}" y="${y + 2}" width="${w.toFixed(1)}" height="${RH - 8}" rx="3" class="gbar ${colorOf(b.rt)}"/>${w > 16 ? `<text x="${(xa + w / 2).toFixed(1)}" y="${y + 17}" class="gtxt c">${b.rt.b}</text>` : ''}</g>`;
        }
      }
      if (L.missing) g += `<text x="${W - 4}" y="${y + 15}" class="gwarn">+${L.missing}</text>`;
    });
    return `${tools}<div class="ganttwrap"><svg class="gantt" viewBox="0 0 ${W} ${H}" role="img" aria-label="Umlaufplan">${g}</svg></div>
      <p class="muted">Jeder Balken ist ein Umlauf: hin, Wendezeit am Ziel, zurück. Leere Flächen sind ungenutzte Zeit. Tippe auf einen Balken, um die Route zu bearbeiten, oder auf ein Kennzeichen für das Flugzeug.</p>`;
  }

  // ---------- Routen-Finder ----------
  let finderCache = null;
  function sheetFinder() {
    const from = fromBase();
    const bs = Object.keys(S.bases);
    if (!finderCache || finderCache.from !== from || finderCache.week !== S.week || finderCache.n !== S.routes.length + S.fleet.length) {
      finderCache = { from, week: S.week, n: S.routes.length + S.fleet.length, list: G.recommend(S, from, 12) };
    }
    const L = finderCache.list;
    return `<h2>Routen-Finder</h2>
      ${bs.length > 1 ? `<div class="seg">${bs.map(b => `<button data-a="finderfrom" data-c="${b}" aria-pressed="${b === from}">${esc(AP[b].city)}</button>`).join('')}</div>` : ''}
      <p class="muted">Die besten neuen Strecken ab ${esc(AP[from].city)} nach geschätztem Wochenergebnis, mit passender Frequenz und Abflugzeit. Ohne freies Flugzeug rechnet der Finder mit einem neu geleasten.</p>
      <div class="destlist">${L.map(r => `<button class="destrow finder" data-a="usefind" data-c="${r.c}">
        <span class="code">${r.c}</span><span class="city">${esc(AP[r.c].city)}<small>${r.freq}× pro Woche · ab ${G.hm(r.dep)} · ${esc(r.type)}${r.acId ? '' : ' <b class="warn">(leasen)</b>'} · ${pct(r.laterLf != null ? r.laterLf : r.lf)} voll${r.entrant ? ` · <b class="warn">${r.entry === 'high' ? 'Monopol lockt Konkurrenz an' : 'Konkurrenz könnte einsteigen'}</b>` : ''}</small></span>
        <span class="num dem ${r.longRun >= 0 ? 'good' : 'bad'}">${money(r.longRun)}<small>${Math.abs(r.longRun - r.profit) > 5000 ? `anfangs ${money(r.profit)}` : 'pro Woche'}</small></span></button>`).join('') || '<p class="empty">Keine lohnende Strecke gefunden. Prüfe Slots und Flugzeuge.</p>'}</div>
      <p class="muted">Sortiert nach dem langfristigen Ergebnis pro Woche im Jahresschnitt: nachdem die Konkurrenz reagiert hat (Preissenkungen, mehr Flüge) und mit dem Risiko, dass neue Airlines einsteigen. «Anfangs» zeigt die ersten Wochen.</p>`;
  }
  function sheetReport(res, n) {
    const top = res.top || [];
    const news = (res.news || []).filter(x => !/^Automatisch/.test(x.m));
    return `<h2>${n > 1 ? `${n} Wochen bis ` : 'Wochenbericht '}${G.weekLabel(S, res.week)}</h2>
      <section class="kpis small">
        ${kpi(n > 1 ? `Ergebnis ${n} Wochen` : 'Ergebnis', money(res.sum != null ? res.sum : res.profit), (res.sum != null ? res.sum : res.profit) >= 0 ? 'good' : 'bad', `Umsatz ${money(res.revenue)} in der letzten Woche`)}
        ${kpi('Passagiere', fmt(res.pax), '', `${fmt(res.transit)} Umsteiger${res.feed ? `, ${fmt(res.feed)} von Partnern` : ''}`)}
        ${kpi('Auslastung', pct(res.lf), lfClass(res.lf))}
        ${kpi('Kasse', money(S.cash), S.cash < 0 ? 'bad' : '', `Ruf ${Math.round(S.rep)}`)}
      </section>
      ${problemsBlock(res)}${mxReportBlock()}
      ${res.cargoRev > 1000 ? `<p class="muted">Fracht: ${fmt(res.cargoT)} t, ${money(res.cargoRev)} Umsatz.${res.dividend ? ` Dividende an Aktionäre: ${money(res.dividend)}.` : ''}</p>` : ''}
      ${res.cost && res.cost.hire > 50000 ? `<p class="muted">Darin enthalten: ${money(res.cost.hire)} einmalige Kosten für neue oder abgebaute Stellen.</p>` : ''}
      ${top.length ? `<h3>Beste und schwächste Route</h3><div class="share">${[top[0], top.length > 1 ? top[top.length - 1] : null].filter(Boolean).map(t => `<div class="sharerow"><span>${t.name}<small>${pct(t.lf)} voll</small></span>${meter(t.lf, 1, lfClass(t.lf))}<b class="num ${t.profit >= 0 ? 'good' : 'bad'}">${money(t.profit)}</b></div>`).join('')}</div>` : ''}
      ${news.length ? `<h3>Was passiert ist</h3><ul class="log">${news.slice(0, 12).map(l => `<li class="l-${l.t}">${esc(l.m)}</li>`).join('')}</ul>` : '<p class="muted">Eine ruhige Woche.</p>'}
      <div class="actions"><button class="btn primary" data-a="close">Weiter</button><button class="btn ghost" data-a="sim" data-n="1">Nächste Woche fliegen</button></div>
      <label class="auto"><input type="checkbox" data-pref="report" ${S.showReport !== false ? 'checked' : ''}><span>Bericht nach jeder Woche zeigen</span></label>`;
  }
