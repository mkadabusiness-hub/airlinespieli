// Airlinespieli – Oberfläche Phase 2b: Routen → Flugplan (Wochenraster pro Strecke) und Massnahmen-Fenster
// Nachträge: Auswahl, Kopieren/Einfügen/Rückgängig (auch per Tastatur), Alt-Ziehen = Kopie, Menü «…», Zahlen auf den Balken,
// Einfärbung der besten Abflugzeiten, Warnungen im Streckenkopf, Sommer/Winter, Zusatzflüge, Flugnummern.
'use strict';

  const FPD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const fpOpen = new Set();     // aufgeklappte Strecken
  const fpSelS = new Set();     // ausgewählte Flüge «rid|l|d»
  const fpTgt = new Map();      // rid → Set(Tage) als Ziel fürs Einfügen
  let fpRid = null;             // zuletzt benutzte Strecke
  let fpClip = null;            // { rid, items: [{ dep, size, ac, no }] }
  const fpUndo = [], fpRedo = [];
  let fpNew = null;             // { rid, days, dep, size, ac } Formular «+ Flug»
  let fpTips = null;            // { rid, msg, tips } Vorschläge, wenn ein Flug nicht passt
  let fpPanel = null;           // { rid, k: 'copy'|'take'|'xf'|'code', ... } Zusatzfelder aus dem Menü
  let fpDrag = null;            // laufendes Ziehen
  let mxSel = null;             // { rid, k, lv, tgt } im Massnahmen-Fenster
  const pctFp = x => (x * 100).toFixed(2) + '%';
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* privat */ } };
  let fpHeat = lsGet('ah-fp-heat', '1') === '1';
  const fpKey = (rid, l, d) => `${rid}|${l}|${d}`;
  const fpSelOf = rid => [...fpSelS].map(k => k.split('|').map(Number)).filter(x => x[0] === rid).map(([, l, d]) => ({ l, d }));
  const tgtOf = rid => fpTgt.get(rid) || new Set();
  const rtById = rid => S.routes.find(r => r.id === rid);

  // Jede Planänderung läuft hierüber: Schnappschuss für Rückgängig
  function fpDo(rid, fn) {
    const snap = G.fp.snap(S, rid), r = fn();
    if (r && r.ok) { fpUndo.push(snap); if (fpUndo.length > 30) fpUndo.shift(); fpRedo.length = 0; }
    return r;
  }
  function fpUndoGo(redo) {
    const from = redo ? fpRedo : fpUndo, to = redo ? fpUndo : fpRedo;
    const snap = from.pop(); if (!snap) { toast(redo ? 'Nichts zum Wiederholen.' : 'Nichts rückgängig zu machen.', true); return; }
    const cur = G.fp.snap(S, snap.rid), r = G.fp.restore(S, snap);
    if (r.ok) { to.push(cur); fpSelS.clear(); r.msg = redo ? 'Wiederholt.' : 'Rückgängig gemacht.'; result(r); } else { toast(r.msg, true); render(); }
  }
  // Taste B / Menü: beste Abflugzeiten für alle Strecken, mit Rückgängig (⌘Z pro Strecke)
  let fpBusy = false;
  function fpBestAll() {
    if (fpBusy) return; fpBusy = true;
    toast('Suche die besten Abflugzeiten für alle Strecken …');
    setTimeout(() => { try { fpBestAllGo(); } finally { fpBusy = false; } }, 30);
  }
  function fpBestAllGo() {
    const snaps = S.routes.map(r => G.fp.snap(S, r.id));
    const r = G.fp.connBestAll(S);
    if (r.ok) { for (const sn of snaps) if (r.changed.includes(sn.rid)) fpUndo.push(sn); while (fpUndo.length > 60) fpUndo.shift(); fpRedo.length = 0; }
    result(r);
  }
  function fpCopy() {
    if (!fpRid) return;
    const rt = rtById(fpRid), sel = fpSelOf(fpRid); if (!rt || !sel.length) { toast('Wähle zuerst Flüge aus (anklicken, Shift/Cmd für mehrere, oder einen Tag).', true); return; }
    const all = G.flAllE(S, rt), seen = new Set(), items = [];
    for (const { l } of sel) { const f = all[l]; if (!f || seen.has(l)) continue; seen.add(l); items.push({ dep: f.dep, size: f.size || 'auto', ac: f.ac == null ? null : f.ac, no: f.no != null ? f.no : undefined }); }
    fpClip = { rid: fpRid, items };
    fpTgt.delete(fpRid);
    toast(`${items.length === 1 ? '1 Flug' : items.length + ' Flüge'} kopiert. Jetzt Zieltage anklicken (z. B. «Do» und «Sa»), dann ⌘V oder «Einfügen». Esc beendet.`);
    render();
  }
  function fpPasteGo(days) {
    if (!fpClip || !fpRid) { toast('Zuerst Flüge kopieren (⌘C).', true); return; }
    const d = days || [...tgtOf(fpRid)];
    const rid = fpRid; if (result(fpDo(rid, () => G.fp.paste(S, rid, fpClip.items, d)))) { fpClip = null; fpTgt.delete(rid); render(); }
  }
  function fpDelSel() {
    if (!fpRid) return; const sel = fpSelOf(fpRid); if (!sel.length) return;
    const rid = fpRid; if (result(fpDo(rid, () => G.fp.delMany(S, rid, sel)))) fpSelS.clear();
  }

  // ---------- Raster ----------
  function heatCss(rt) {
    const c = G.demandCurve(rt), mx = Math.max(...c) || 1;
    return `linear-gradient(90deg, ${c.map((v, h) => `color-mix(in srgb, var(--good) ${Math.round(v / mx * 24)}%, transparent) ${((h + 0.5) / 24 * 100).toFixed(1)}%`).join(', ')})`;
  }
  // Nachtrag 4 A: ein Balken = Hinflug, Wende am Ziel, Rückflug (und Bodenzeit zu Hause, hell). Über Mitternacht geht er in der
  // nächsten Zeile weiter. Mehrere Flüge zur gleichen Zeit liegen in eigenen Spuren übereinander.
  function fpPieces(G0) {
    const rows = Array.from({ length: 7 }, () => []);
    for (const c of G0.cells) {
      const wt = c.wt || 0, turn = Math.max(0, (c.rt - 2 * c.blk - wt) / 2), back = 2 * c.blk + turn + wt;
      const segs = [['o', 0, c.blk], ['t', c.blk, c.blk + turn + wt], ['r', c.blk + turn + wt, back], ['g', back, c.rt]];
      let t0 = 0, d = c.d, h = c.dep;
      while (t0 < c.rt - 1e-6 && t0 < 168) {
        const len = Math.min(c.rt - t0, 24 - h);
        rows[d].push({ c, h, len, t0, segs, back, first: t0 === 0 });
        t0 += len; h = 0; d = (d + 1) % 7;
      }
    }
    for (const row of rows) { // Spuren: erster freier Platz
      row.sort((x, y) => x.h - y.h || (y.first - x.first));
      const ends = [];
      for (const p of row) { let k = ends.findIndex(e => e <= p.h + 1e-6); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = p.h + p.len; p.lane = k; }
      row.lanes = Math.max(1, ends.length);
    }
    return rows;
  }
  function fpGrid(rt) {
    const G0 = G.gridOf(S, rt), tg = tgtOf(rt.id), heat = fpHeat && !G0.ina ? heatCss(rt) : '', rows = fpPieces(G0);
    const blocks = d => rows[d].map(p => {
      const c = p.c, sel = fpSelS.has(fpKey(rt.id, c.l, c.d)), st = c.st, w = p.len;
      const lfc = !st ? '' : st.lf >= 0.8 ? ' lfg' : st.lf >= 0.6 ? ' lfw' : ' lfb';
      const lab = `${G.airCode(S)} ${c.no}`, back = G.hm(c.arrA), days = Math.floor((c.dep + p.back) / 24);
      const tip = `${lab} · ${FPD[c.d]} ${G.hm(c.dep)} ${rt.a}→${rt.b} ${G.hm(c.arrB)} · zurück in ${rt.a} ${back}${days ? ` (+${days} Tag)` : ''} · ${c.reg ? c.reg + ' (' + c.type + ')' : c.ok === null ? 'geplant' : 'nicht besetzt'}${c.fixed ? ' · fest' : ''}${c.why ? ' · ' + c.why : ''}`
        + (st ? ` · ca. ${st.pax} Passagiere (${Math.round(st.lf * 100)} %)${st.spill ? `, ${st.spill} abgewiesen` : ''}, Ergebnis ca. ${money(st.profit)} (Schätzung)` : '')
        + (c.x ? ` · Zusatzflug ${G.XTAG[c.tag] || ''} ${G.weekLabel(S, c.from)}–${G.weekLabel(S, c.until)}${c.off ? ' (noch nicht aktiv)' : ''}` : '');
      const segs = c.ok === false ? '' : p.segs.map(([k, a, b]) => { const x = Math.max(a, p.t0), y = Math.min(b, p.t0 + w); return y > x + 1e-6 ? `<i class="s${k}" style="left:${pctFp((x - p.t0) / w)};width:${pctFp((y - x) / w)}"></i>` : ''; }).join('');
      const retHere = p.back > p.t0 && p.back <= p.t0 + w + 1e-6;
      let inner;
      if (!p.first) inner = `<span>${retHere ? `↩ ${back}` : ''}<small>${c.no}${c.reg ? ' · ' + esc(c.reg) : ''}</small></span>`;
      else if (c.ok === false) inner = `<span>${c.no} ${G.hm(c.dep)} ↩ ${back}<small>nicht besetzt</small></span><b class="fpplus" data-a="fpaddac" data-rid="${rt.id}" title="Flugzeug hinzufügen">＋</b>`;
      else inner = `<span>${c.no} ${G.hm(c.dep)}${c.fixed ? ' 📌' : ''} <em>↩ ${back}${days ? `<sup>+${days}</sup>` : ''}</em><small>${st ? Math.round(st.lf * 100) + ' %' : ''}${st && c.reg ? ' · ' : ''}${c.reg ? esc(c.reg) : st ? '' : '–'}</small></span>`;
      return `<div class="fpblk fc${c.l % 6}${c.ok === false ? ' miss' : ''}${sel ? ' sel' : ''}${lfc}${c.x ? ' xf' : ''}${c.off ? ' xoff' : ''}${p.first ? '' : ' cont'}" draggable="${c.x || !p.first ? 'false' : 'true'}" data-fp="blk" data-a="fpsel" data-rid="${rt.id}" data-l="${c.l}" data-d="${c.d}"
        style="left:${pctFp(p.h / 24)};width:${pctFp(w / 24)};top:${3 + p.lane * 31}px" title="${esc(tip)}">${segs}${inner}</div>`;
    }).join('');
    const hours = Array.from({ length: 24 }, (_, h) => `<button class="fphr" data-a="fphour" data-rid="${rt.id}" data-v="${h}" style="left:${pctFp(h / 24)};width:${pctFp(1 / 24)}" title="Alle Flüge um ${String(h).padStart(2, '0')} Uhr wählen">${h % 3 ? '' : String(h).padStart(2, '0')}</button>`).join('');
    return `<div class="fpgrid"><div class="fprow fphead"><span class="fpday"></span><div class="fpticks">${hours}</div></div>
      ${FPD.map((n, d) => `<div class="fprow"><button class="fpday${tg.has(d) ? ' tgt' : ''}" data-a="fpdayname" data-rid="${rt.id}" data-d="${d}" title="${fpClip ? `${n} als Ziel fürs Einfügen markieren (nochmals klicken: entfernen)` : `Alle Flüge am ${n} wählen (Shift: mehrere Tage)`}">${n}</button><div class="fptrack${heat ? ' heat' : ''}" data-rid="${rt.id}" data-d="${d}" style="height:${rows[d].lanes * 31 + 4}px${heat ? `;--heat:${heat}` : ''}" title="Doppelklick: neuer Start um diese Zeit">${blocks(d)}</div></div>`).join('')}</div>
      <p class="fplegend muted small"><i class="so"></i> Hinflug <i class="st"></i> am Ziel <i class="sr"></i> Rückflug <i class="sg"></i> Bodenzeit zu Hause · ↩ = zurück in ${esc(rt.a)} · Doppelklick ins Raster setzt einen neuen Start. Welche Flugzeuge fliegen, ergibt sich automatisch.</p>
      <p class="fphint muted" id="fphint-${rt.id}"></p>${fpMissBox(rt, G0)}`;
  }
  // Nicht besetzte Flüge: Gründe in einfachen Worten und ein Knopf
  function fpMissBox(rt, G0) {
    const ms = G0.cells.filter(c => c.ok === false); if (!ms.length) return '';
    const why = [...new Set(ms.map(c => c.why).filter(Boolean))];
    return `<div class="fpmiss"><b>${ms.length === 1 ? '1 Flug' : ms.length + ' Flüge'} nicht besetzt</b> (${ms.slice(0, 6).map(c => `${FPD[c.d]} ${G.hm(c.dep)}`).join(', ')}${ms.length > 6 ? ' …' : ''}). ${esc(why.slice(0, 2).join(' '))}
      <button class="btn small primary" data-a="fpaddac" data-rid="${rt.id}">Flugzeug hinzufügen</button></div>`;
  }
  // Nachtrag 4 A: Flugzeuge sind ein Pool der Basis. Hier nur klein, wer diese Woche fliegt. Chip auf einen Flug ziehen = fest zuteilen
  function fpAcChips(rt) {
    const B = G.baseInfo(S, rt.a), fly = G.poolIds(rt).map(id => S.fleet.find(a => a.id === id)).filter(Boolean);
    const chip = a => `<span class="chip fpac${a.only === rt.id ? ' only' : ''}" draggable="true" data-fp="ac" data-id="${a.id}" title="${esc(a.type)} · ${Math.round(G.acUse(S, a) * 100)} % genutzt${a.only === rt.id ? ' · fliegt nur diese Strecke' : ''} · auf einen Flug ziehen = fest zuteilen">${esc(a.reg)} <small>${(rt.alloc || {})[a.id] || 0}×</small></span>`;
    return `<div class="fpbase"><span class="muted" title="Alle Flugzeuge einer Basis bilden einen Pool. Der Zuteiler verteilt sie automatisch auf alle Strecken ab ${esc(AP[rt.a].city)}.">Pool ${esc(AP[rt.a].city)}: <b>${B.n}</b> Flugzeuge, im Schnitt ${Math.round(B.use * 100)} % genutzt${B.idle ? `, ${B.idle} ${B.idle === 1 ? 'steht' : 'stehen'}` : ''}${B.free ? ` · ${B.free} ohne Basis` : ''}.</span>
      <span class="muted">Diese Woche auf ${rt.a}–${rt.b}:</span> ${fly.length ? fly.map(chip).join(' ') : '<span class="muted">noch keins</span>'} <button class="btn small ghost" data-a="fpaddac" data-rid="${rt.id}">+ Flugzeug</button></div>`;
  }
  // Nachtrag 5 B: Zeile «Umsteiger» pro Strecke: wichtigste Verbindungen, verpasste Verbindungen, «Anschluss verbessern»
  function cxBlock(rt) {
    const C = G.routeConn(S, rt), L = rt.last;
    const nm = c => esc(AP[c].city);
    const own = L ? Math.max(0, (L.transit || 0) - (L.feed || 0)) : 0;
    return `<div class="cxblock"><h4>Umsteiger${L ? ` <span class="muted">${fmt(own)} über eigene Basis${L.feed ? ` · ${fmt(L.feed)} über Allianz-Partner` : ''} pro Woche</span>` : ''}</h4>
      ${C.top.length ? `<ul class="cxlist">${C.top.map(c => `<li><span>${nm(c.x)} → ${nm(c.y)} <small class="muted">über ${esc(c.h)}</small></span><b class="num">${fmt(c.p)} Gäste/Woche</b><small class="${c.w <= 3 ? 'good' : c.w > 5 ? 'warn' : 'muted'}">Anschluss ${G.dur(c.w)}</small></li>`).join('')}</ul>` : `<p class="muted small">${L ? 'Noch keine Umsteiger. Strecken ab derselben Basis mit passenden Zeiten bringen welche.' : 'Erscheint nach der ersten Woche.'}</p>`}
      ${C.missed.length ? `<ul class="cxlist miss">${C.missed.map(c => `<li><span>${nm(c.x)} → ${nm(c.y)}</span><b class="num muted">0 Gäste</b><small class="warn">${esc(c.why)}</small></li>`).join('')}</ul>` : ''}
      ${rt.fl && rt.fl.length ? `<div class="actions"><button class="btn small" data-a="cxbest" data-rid="${rt.id}" title="Sucht eine Abflugzeit des ersten Flugs, die mehr Anschlüsse an der Basis schafft (Umsteigewellen)">Anschluss verbessern</button></div>` : ''}</div>`;
  }
  // Fenster «Flugzeug hinzufügen»: eigenes Flugzeug (Basis, Nutzung) · leasen · kaufen, mit empfohlenem Typ
  function fpAddSheet(rid) {
    const O = G.fp.addOpts(S, rid); if (!O) { closeSheet(); return ''; }
    const rt = O.r, row = x => `<div class="acrow"><span><b>${esc(x.a.reg)}</b> · ${esc(x.a.type)} · ${Math.round(x.use * 100)} % genutzt<small>${x.base ? `Basis ${esc(AP[x.base].city)}` : 'frei'}${x.routes.length ? ' · fliegt ' + esc(x.routes.join(', ')) : ' · steht am Boden'}${x.waste ? ' · Langstreckenflugzeug, auf dieser Strecke teuer' : ''}${!x.same ? ` · wechselt die Basis nach ${esc(AP[rt.a].city)}` : ''}${x.res ? ' · Reserve' : ''}${x.brand ? ' · neue Lackierung nötig' : ''}</small></span>${x.gain == null ? '' : `<b class="num ${x.gain > 0 ? 'good' : 'muted'}" title="Schätzung: so viele nicht besetzte Flüge übernimmt es hier">${x.gain > 0 ? '+' + x.gain + ' Flüge' : 'passt zeitlich nicht'}${x.lost ? ` <span class="bad">(−${x.lost} anderswo)</span>` : ''}</b>`}<button class="btn small${x.gain > 0 && !x.lost && !x.waste ? ' primary' : ''}" data-a="fppool" data-rid="${rid}" data-id="${x.a.id}">Einsetzen</button></div>`;
    return `<h2>Flugzeug für ${rt.a}–${rt.b}</h2>
      <p class="muted">${O.miss ? `${O.miss === 1 ? '1 Flug ist' : O.miss + ' Flüge sind'} nicht besetzt. ` : ''}Das Flugzeug wird in ${esc(AP[rt.a].city)} stationiert und gehört dann zum Pool dieser Basis (heute ${O.base.n} Flugzeuge). Danach wird sofort neu zugeteilt.</p>
      <section class="card"><h3>Empfohlen: ${esc(O.rec)}</h3><div class="actions"><button class="btn primary" data-a="fppoolget" data-rid="${rid}" data-v="${esc(O.rec)}" data-m="lease">Leasen · ${money(O.lease)} pro Woche (Kaution ${money(O.dep)})</button><button class="btn" data-a="fppoolget" data-rid="${rid}" data-v="${esc(O.rec)}" data-m="buy">Kaufen · ${money(O.price)}</button></div></section>
      <section class="card"><h3>Eigene Flugzeuge aus anderen Basen oder in Reserve</h3>${O.own.length ? `<div class="aclist">${O.own.slice().sort((x, y) => ((y.gain || 0) - (y.lost || 0)) - ((x.gain || 0) - (x.lost || 0))).map(row).join('')}</div>` : '<p class="empty">Kein weiteres eigenes Flugzeug kann hier aushelfen (Reichweite, Piste, oder schon im Pool dieser Basis und unterwegs).</p>'}</section>`;
  }
  function fpDetail(rt) {
    const sel = fpSelOf(rt.id); if (sel.length !== 1) return '';
    const I = G.flightInfo(S, rt.id, sel[0].l, sel[0].d); if (!I) return '';
    const f = I.f, rot = I.rot, lab = `${G.airCode(S)} ${I.no}`;
    if (I.x) return `<div class="card fpdet"><div class="cardhead"><h3>${lab} · ${FPD[I.d]} ${G.hm(f.dep)} · Zusatzflug</h3><button class="btn small ghost" data-a="fpunsel">✕</button></div>
      <p>${esc(G.XTAG[f.tag] || 'Zeitraum')} · ${G.weekLabel(S, f.from)} bis ${G.weekLabel(S, f.until)} · ${I.a ? esc(I.a.reg) : 'automatisch'}</p>
      <div class="actions"><button class="btn small ghost" data-a="fpxdel" data-rid="${rt.id}" data-i="${f.xi}">Zusatzflug löschen</button></div></div>`;
    const acOpts = S.fleet.filter(a => G.AC[a.type].range >= G.dist(rt.a, rt.b) && !G.AC[a.type].freighter).map(a => `<option value="${a.id}" ${f.ac === a.id ? 'selected' : ''}>${esc(a.reg)} · ${esc(a.type)}</option>`).join('');
    return `<div class="card fpdet"><div class="cardhead"><h3>${lab} · ${FPD[I.d]} ${G.hm(f.dep)}</h3><button class="btn small ghost" data-a="fpunsel" title="Schliessen (Esc)">✕</button></div>
      <p><b class="num">${G.hm(rot.dep)}</b> ${rt.a} → <b class="num">${G.hm(rot.arrB)}</b> ${rt.b} · zurück ${G.airCode(S)} ${I.no + 1} <b class="num">${G.hm(rot.depB)}</b> → <b class="num">${G.hm(rot.arrA)}</b> · Umlauf ${G.dur(rot.rt)}</p>
      <dl class="facts tight"><dt>Flugzeug</dt><dd>${I.a ? `${esc(I.a.reg)} (${esc(I.a.type)})${I.fixed ? ' · fest' : ' · automatisch aus dem Pool ' + esc(AP[rt.a].city)}` : G.edInactive(rt) ? 'wird beim Saisonwechsel zugeteilt' : `<span class="bad">nicht besetzt</span>${I.why ? `<br><small>${esc(I.why)}</small>` : ''} <button class="btn small primary" data-a="fpaddac" data-rid="${rt.id}">Flugzeug hinzufügen</button>`}</dd>
        <dt title="Schätzung aus Auslastung der Strecke und Nachfrage zur Abflugzeit">Auslastung</dt><dd class="num">${I.lf != null ? pct(I.lf) : '–'}${I.st ? ` · ca. ${I.st.pax} Pass.${I.st.spill ? `, ${I.st.spill} abgewiesen` : ''}` : ''}</dd>
        <dt>Ergebnis pro Flug</dt><dd class="num ${I.perFlight >= 0 ? 'good' : 'bad'}">${I.perFlight != null ? money(I.perFlight) : '–'}</dd></dl>
      ${I.day.length ? `<h3>Tagesumlauf von ${esc(I.a.reg)}</h3><ul class="log">${I.day.map(x => `<li class="${x.me ? 'good' : ''}">${G.hm(x.dep)} ${x.rt.a} → ${G.hm(x.arrB)} ${x.rt.b} · ${G.hm(x.depB)} → ${G.hm(x.arrA)} ${x.rt.a}${x.me ? ' · dieser Flug' : ''}</li>`).join('')}</ul>` : ''}
      <div class="seg">${FPD.map((n, d) => `<button data-a="fpday" data-rid="${rt.id}" data-l="${I.l}" data-d="${d}" aria-pressed="${f.days.includes(d)}" title="Tage dieses Flugs">${n}</button>`).join('')}</div>
      <div class="frow"><label class="field"><span>Flugnummer</span><input type="number" min="1" max="9999" value="${I.no}" data-fpno="1" data-rid="${rt.id}" data-l="${I.l}"></label>
        <label class="field"><span>Flugzeug</span><select data-fpch="ac" data-rid="${rt.id}" data-l="${I.l}"><option value="">Automatisch zuteilen</option>${acOpts}</select></label>
        <label class="field"><span>Grösse</span><select data-fpch="size" data-rid="${rt.id}" data-l="${I.l}">${Object.keys(G.FP.size).map(k => `<option value="${k}" ${(f.size || 'auto') === k ? 'selected' : ''}>${G.FP.size[k].name}</option>`).join('')}</select></label></div>
      <div class="actions"><button class="btn small ghost" data-a="fpdel" data-rid="${rt.id}" data-l="${I.l}">${lab} löschen (alle Tage)</button></div></div>`;
  }
  function fpAddForm(rt) {
    if (!fpNew || fpNew.rid !== rt.id) return '';
    const N = fpNew, tips = fpTips && fpTips.rid === rt.id ? fpTips : null;
    return `<div class="card fpdet"><div class="cardhead"><h3>Neuer Flug</h3><button class="btn small ghost" data-a="fpaddx">✕</button></div>
      <div class="seg">${FPD.map((n, d) => `<button data-a="fpnday" data-d="${d}" aria-pressed="${N.days.includes(d)}">${n}</button>`).join('')}<button data-a="fpnday" data-d="all">Täglich</button></div>
      <div class="frow"><label class="field"><span>Abflug ${esc(AP[rt.a].city)} (Ortszeit)</span><input type="time" step="900" value="${G.hm(N.dep)}" data-fpn="dep"></label>
        <label class="field"><span>Grösse</span><select data-fpn="size">${Object.keys(G.FP.size).map(k => `<option value="${k}" ${N.size === k ? 'selected' : ''}>${G.FP.size[k].name}</option>`).join('')}</select></label>
        <label class="field" title="Automatisch: zuerst ein Flugzeug dieser Strecke, dann ein freies aus der Flotte"><span>Flugzeug</span><select data-fpn="ac"><option value="">Automatisch zuteilen</option>${S.fleet.filter(a => G.AC[a.type].range >= G.dist(rt.a, rt.b) && !G.AC[a.type].freighter).map(a => `<option value="${a.id}" ${String(N.ac) === String(a.id) ? 'selected' : ''}>${esc(a.reg)} · ${esc(a.type)}</option>`).join('')}</select></label></div>
      ${tips ? `<p class="bad">${esc(tips.msg)}</p><div class="actions">${tips.tips.map((t, i) => `<button class="btn small" data-a="fptip" data-rid="${rt.id}" data-i="${i}">${esc(t.t)}</button>`).join('')}</div>` : ''}
      <div class="actions"><button class="btn primary" data-a="fpaddgo" data-rid="${rt.id}">Flug anlegen</button></div></div>`;
  }
  // Auswahl-Leiste: erscheint nur, wenn etwas gewählt oder kopiert ist
  function fpSelBar(rt) {
    const sel = fpSelOf(rt.id), tg = tgtOf(rt.id); if (!sel.length && !fpClip) return '';
    let h = '<div class="fpbar">';
    if (sel.length) h += `<b>${sel.length} gewählt</b><button class="btn small" data-a="fpcopy" title="⌘C / Ctrl+C">Kopieren</button><button class="btn small" data-a="fpall" data-rid="${rt.id}" title="Gewählte Flüge auf alle 7 Tage">Auf alle Tage</button><button class="btn small" data-a="fppanel" data-rid="${rt.id}" data-k="copy">Kopieren auf …</button><button class="btn small ghost" data-a="fpdelsel" title="Entf / Backspace">Löschen</button>`;
    if (fpClip) h += `<span class="fpclip">${fpClip.items.length === 1 ? '1 Flug' : fpClip.items.length + ' Flüge'} kopiert → ${tg.size ? [...tg].sort().map(d => FPD[d]).join(', ') : '<i>Zieltage anklicken</i>'}</span><button class="btn small primary" data-a="fppaste" ${tg.size ? '' : 'disabled'} title="⌘V / Ctrl+V">Einfügen</button>`;
    return h + '</div>';
  }
  // Felder aus dem Menü «…» (kopieren auf, Plan übernehmen, Zusatzflüge, Kürzel)
  function fpPanelHtml(rt) {
    const P = fpPanel; if (!P || P.rid !== rt.id) return '';
    const x = `<button class="btn small ghost" data-a="fppanelx">✕</button>`;
    if (P.k === 'copy') return `<div class="card fpdet"><div class="cardhead"><h3>Gewählte Flüge kopieren auf …</h3>${x}</div><div class="seg">${FPD.map((n, d) => `<button data-a="fppd" data-d="${d}" aria-pressed="${P.days.includes(d)}">${n}</button>`).join('')}</div>
      <div class="actions"><button class="btn small primary" data-a="fpcopygo" data-rid="${rt.id}" ${P.days.length ? '' : 'disabled'}>Kopieren</button></div></div>`;
    if (P.k === 'take') { const others = S.routes.filter(r => r.id !== rt.id); return `<div class="card fpdet"><div class="cardhead"><h3>Flugplan übernehmen von …</h3>${x}</div>
      <div class="frow"><label class="field"><span>Vorlage</span><select data-fpp="src">${others.map(r => `<option value="${r.id}" ${P.src === r.id ? 'selected' : ''}>${r.a}–${r.b} (${r.freq} Flüge)</option>`).join('')}</select></label>
      <label class="field"><span>Zeiten verschieben</span><select data-fpp="off">${[-3, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 3].map(o => `<option value="${o}" ${P.off === o ? 'selected' : ''}>${o > 0 ? '+' : ''}${o} h</option>`).join('')}</select></label></div>
      <p class="muted">Ersetzt den Plan dieser Strecke. Was nicht passt, wird ausgelassen. Mit ⌘Z rückgängig.</p><div class="actions"><button class="btn small primary" data-a="fptakego" data-rid="${rt.id}" ${others.length ? '' : 'disabled'}>Übernehmen</button></div></div>`; }
    if (P.k === 'code') return `<div class="card fpdet"><div class="cardhead"><h3>Airline-Kürzel</h3>${x}</div><div class="frow"><label class="field"><span>Kürzel (2–3 Zeichen)</span><input id="fpcode" maxlength="3" value="${esc(G.airCode(S))}"></label></div><div class="actions"><button class="btn small primary" data-a="fpcodego">Speichern</button></div></div>`;
    if (P.k === 'xf') {
      const R = P.tag === 'frei' ? null : G.xRange(S, P.tag), X = rt.flx || [];
      const wks = Array.from({ length: 60 }, (_, i) => S.week + i);
      return `<div class="card fpdet"><div class="cardhead"><h3>Zusatzflüge für einen Zeitraum</h3>${x}</div>
        ${X.length ? `<ul class="log">${X.map((f, i) => `<li>${G.hm(f.dep)} · ${f.days.map(d => FPD[d]).join(' ')} · ${esc(G.XTAG[f.tag])} ${G.weekLabel(S, f.from)}–${G.weekLabel(S, f.until)} <button class="btn small ghost" data-a="fpxdel" data-rid="${rt.id}" data-i="${i}">Löschen</button></li>`).join('')}</ul>` : ''}
        <div class="seg">${Object.keys(G.XTAG).map(k => `<button data-a="fpxtag" data-v="${k}" aria-pressed="${P.tag === k}">${esc(G.XTAG[k])}</button>`).join('')}</div>
        ${P.tag === 'frei' ? `<div class="frow"><label class="field"><span>von</span><select data-fpp="from">${wks.map(w => `<option value="${w}" ${P.from === w ? 'selected' : ''}>${G.weekLabel(S, w)}</option>`).join('')}</select></label><label class="field"><span>bis</span><select data-fpp="until">${wks.map(w => `<option value="${w}" ${P.until === w ? 'selected' : ''}>${G.weekLabel(S, w)}</option>`).join('')}</select></label></div>`
          : `<p class="muted">${R ? `Nächster Zeitraum: ${G.weekLabel(S, R.from)} bis ${G.weekLabel(S, R.until)}` : 'Kein Zeitraum gefunden.'}</p>`}
        <div class="seg">${FPD.map((n, d) => `<button data-a="fppd" data-d="${d}" aria-pressed="${P.days.includes(d)}">${n}</button>`).join('')}</div>
        <div class="frow"><label class="field"><span>Abflug (Ortszeit)</span><input type="time" step="900" value="${G.hm(P.dep)}" data-fpp="dep"></label></div>
        <div class="actions"><button class="btn small primary" data-a="fpxgo" data-rid="${rt.id}">Zusatzflug anlegen</button></div></div>`;
    }
    return '';
  }
  function fpMenu(rt) {
    const b = (a, l, extra) => `<button class="btn small ghost" data-a="${a}" data-rid="${rt.id}" ${extra || ''}>${l}</button>`;
    const sea = rt.sea;
    return `<details class="fpmenu"><summary class="btn small" title="Weitere Aktionen">…</summary><div class="fpmenu-in">
      ${b('route', 'Strecke öffnen', `data-id="${rt.id}"`)}${b('fppanel', 'Flugplan übernehmen von …', 'data-k="take"')}${b('fppanel', 'Zusatzflüge (Ramadan, Hajj, Ferien …)', 'data-k="xf"')}
      ${sea ? `${b('fpseacopy', `Winterplan = Kopie Sommerplan`, 'data-v="W"')}${b('fpseacopy', `Sommerplan = Kopie Winterplan`, 'data-v="S"')}${b('fpseaoff', 'Nur ein Plan fürs ganze Jahr')}` : b('fpseaon', 'Sommer- und Winterflugplan')}
      ${b('fpheat', `Beste Abflugzeiten einfärben: ${fpHeat ? 'an' : 'aus'}`)}${b('fppanel', `Airline-Kürzel (${esc(G.airCode(S))})`, 'data-k="code"')}
      ${b('fppack', 'Flotte optimieren: Flugzeuge freispielen')}${b('fpbestall', 'Alle Strecken: beste Abflugzeiten (Taste B)')}</div></details>`;
  }
  function fpHead(rt, open) {
    const L = rt.last, mxs = G.mxActive(S, rt), warn = G.routeWarn(S, rt), lfOk = L && L.seats;
    return `<button class="fpsum" data-a="fpopen" data-rid="${rt.id}" aria-expanded="${open}">
      <span class="code">${rt.a}–${rt.b}</span><span>${esc(AP[rt.b].city)}</span><span class="muted">${rt.freq} Flüge/Woche${rt.sea ? ` · ${G.SEA_NAME[rt.sea.cur]}plan` : ''}${rt.flx ? ' · Zusatzflüge' : ''}</span>
      ${L ? `<span class="num ${!lfOk ? '' : L.lf >= 0.75 ? 'good' : L.lf < 0.55 ? 'bad' : 'warn'}" title="Auslastung letzte Woche">${lfOk ? pct(L.lf) : '–'}</span><span class="num ${L.profit >= 0 ? 'good' : 'bad'}" title="Ergebnis letzte Woche">${money(L.profit)}</span>` : '<span class="muted">noch keine Woche geflogen</span>'}
      ${warn.map(w => `<span class="chip warn fpwarn" title="${esc(w)}">⚠ ${esc(w)}</span>`).join('')}${mxs.map(m => `<span class="chip">${esc(G.MX[m.k].name)}</span>`).join('')}<span class="fpcar">${open ? '▾' : '▸'}</span></button>`;
  }
  function vFlugplan() {
    const intro = lsGet('ah-fp-intro', '') !== '1';
    let h = `<div class="bar"><h1>Flugplan</h1><span class="actions tight"><button class="btn small ghost" data-a="fpundo" ${fpUndo.length ? '' : 'disabled'} title="Rückgängig (⌘Z)">↶</button><button class="btn small ghost" data-a="fpredo" ${fpRedo.length ? '' : 'disabled'} title="Wiederholen (⌘⇧Z)">↷</button>
      <span class="seg"><button aria-pressed="true">Nach Strecke</button><button data-a="go" data-v="fleet" data-ft="plan">Nach Flugzeug</button></span></span></div>`;
    h += intro ? `<section class="card fpintro"><p><b>So geht’s:</b> Flug anklicken (Shift/Cmd: mehrere, Klick auf «Mo»: ganzer Tag) · ziehen = verschieben, mit Alt = kopieren · ⌘C / ⌘V kopieren und auf markierte Tage einfügen · ⌘Z rückgängig · Entf löscht. Grün hinterlegt: beste Abflugzeiten. Seltenes steckt im Menü «…».</p><div class="actions"><button class="btn small" data-a="fpintro">Verstanden</button></div></section>`
      : `<p class="muted small" title="Klick wählt, Shift/Cmd mehrere, Klick auf den Tag wählt den ganzen Tag. Ziehen verschiebt, Alt+Ziehen kopiert. ⌘C/⌘V, ⌘Z, Entf.">Tipp: ⌘C / ⌘V kopieren, ⌘Z rückgängig, Alt+Ziehen kopiert.</p>`;
    if (S.fpNote) h += `<section class="card fpnote"><p>${esc(S.fpNote.m)}</p><div class="actions"><button class="btn small" data-a="fpnote">OK</button></div></section>`;
    if (!S.routes.length) return h + '<section class="card"><p class="empty">Noch keine Strecken. Eröffne eine unter Routen → Strecken.</p></section>';
    for (const rt of S.routes) {
      const open = fpOpen.has(rt.id), mxs = G.mxActive(S, rt);
      h += `<section class="card fpcard">${fpHead(rt, open)}`;
      if (open) {
        const sea = rt.sea, ed = rt._ed || (sea && sea.cur);
        h += `<div class="fptools"><button class="btn small primary" data-a="fpadd" data-rid="${rt.id}">+ Flug</button><button class="btn small" data-a="mxopen" data-rid="${rt.id}">Massnahmen${mxs.length ? ` (${mxs.length})` : ''}</button>
          ${sea ? `<span class="seg">${['S', 'W'].map(k => `<button data-a="fpsea" data-rid="${rt.id}" data-v="${k}" aria-pressed="${ed === k}" title="${k === sea.cur ? 'gilt jetzt' : 'gilt ab ' + G.weekLabel(S, G.seaNext(S))}">${G.SEA_NAME[k]}${k === sea.cur ? ' ●' : ''}</button>`).join('')}</span>` : ''}
          ${fpMenu(rt)}</div>${G.edInactive(rt) ? `<p class="warn small">Du bearbeitest den ${G.SEA_NAME[rt._ed]}flugplan. Er gilt ab ${G.weekLabel(S, G.seaNext(S))}.</p>` : ''}`
          + fpSelBar(rt) + fpPanelHtml(rt) + fpGrid(rt) + fpAcChips(rt) + fpDetail(rt) + fpAddForm(rt) + cxBlock(rt);
      }
      h += '</section>';
    }
    return h;
  }

  // ---------- Massnahmen-Fenster ----------
  function mxSheet(rid) {
    const rt = S.routes.find(r => r.id === rid); if (!rt) { closeSheet(); return ''; }
    const V = G.mxView(S, rt), MX = G.MX, L = rt.last;
    if (!mxSel || mxSel.rid !== rid) mxSel = { rid, k: 'rabatt', lv: 1, tgt: rt.a };
    let h = `<h2>Massnahmen ${rt.a}–${rt.b}</h2>`;
    if (!L || !L.seats) return h + '<p class="empty">Erst nach der ersten geflogenen Woche (und nur für Passagierflüge).</p>';
    // laufend
    const fw = V.act.length || V.hab || V.react ? (G.funnel(S, rt) || { why: [] }).why.find(w => w.k === 'mx') : null;
    h += `<section class="card"><h3>Laufend</h3>${V.act.length ? `<ul class="log">${V.act.map(m => `<li>${esc(m.name)}${m.lv != null ? ` · ${m.k === 'rabatt' ? Math.round(MX.rabatt.lv[m.lv] * 100) + ' %' : MX.kampagne.lv[m.lv].n}` : ''}${m.tgt ? ` · Zielmarkt ${esc(AP[m.tgt].city)}` : ''} · bis ${G.weekLabel(S, m.until)} <button class="btn small ghost" data-a="mxstop" data-rid="${rid}" data-k="${m.k}">Beenden</button></li>`).join('')}</ul>` : '<p class="empty">Keine Massnahme aktiv.</p>'}
      ${V.last ? `<p class="muted">Letzte Woche: ${mxLastTxt(V.last)}.</p>` : ''}
      ${fw ? `<p>Wirkung im Nachfrage-Trichter: <b class="num ${fw.v >= 0 ? 'good' : 'bad'}">${fw.v >= 0 ? '+' : '−'}${fmt(Math.abs(fw.v))} Passagiere</b> (${esc(fw.t)}).</p>` : ''}
      ${V.hab > 0.01 ? `<p class="warn">Kunden warten auf Aktionen: Nachfrage dauerhaft etwas tiefer (baut langsam ab).</p>` : ''}${V.react >= S.week ? `<p class="warn">Die Konkurrenz hat mit Preissenkungen reagiert (bis ${G.weekLabel(S, V.react)}).</p>` : ''}</section>`;
    // neue
    const k = mxSel.k, D = MX[k];
    h += `<section class="card"><h3>Neue Massnahme</h3><div class="seg wrap">${Object.keys(MX).map(x => `<button data-a="mxk" data-k="${x}" aria-pressed="${x === k}">${esc(MX[x].name)}</button>`).join('')}</div><p class="muted">${esc(D.info)}</p>`;
    if (k === 'paket') return h + `<div class="actions"><button class="btn" data-a="go" data-v="tour">Zum Reiseveranstalter</button></div></section>`;
    if (k === 'rabatt') h += `<div class="seg">${D.lv.map((x, i) => `<button data-a="mxlv" data-v="${i}" aria-pressed="${mxSel.lv === i}">${Math.round(x * 100)} %</button>`).join('')}</div>`;
    if (k === 'kampagne') h += `<div class="seg">${D.lv.map((x, i) => `<button data-a="mxlv" data-v="${i}" aria-pressed="${mxSel.lv === i}">${x.n} · ${money(x.cost)}</button>`).join('')}</div>
      <div class="seg">${[rt.a, rt.b].map(c => `<button data-a="mxtgt" data-v="${c}" aria-pressed="${mxSel.tgt === c}">Zielmarkt ${esc(AP[c].city)}</button>`).join('')}</div>`;
    const lv = D.lv ? Math.min(mxSel.lv, D.lv.length - 1) : 0, E = G.mxEstimate(S, rid, k, lv, mxSel.tgt);
    if (E) h += `<div class="kpis small">${kpi('Gäste pro Woche', (E.pax >= 0 ? '+' : '') + fmt(E.pax), E.pax > 0 ? 'good' : '', 'Schätzung')}${kpi('Ertrag pro Woche', money(E.rev), E.rev >= 0 ? 'good' : 'bad', 'mehr Gäste minus Rabatt')}${kpi('Kosten pro Woche', money(E.cost), '', `${E.weeks} Woche${E.weeks > 1 ? 'n' : ''} Laufzeit`)}${kpi('Netto pro Woche', money(E.net), E.net >= 0 ? 'good' : 'bad', 'Schätzung')}</div><p class="muted">${esc(E.txt)}</p>`;
    h += `<div class="actions"><button class="btn primary" data-a="mxgo" data-rid="${rid}">${esc(D.name)} starten</button></div></section>`;
    return h;
  }
  const mxLastTxt = m => [m.fill ? `${fmt(m.fill)} Gäste dazu (${money(m.fillRev)})` : '', m.disp ? `${fmt(m.disp)} Gäste verdrängt` : '', m.lost ? `Rabatt kostete ${money(m.lost)} Ertrag` : '', m.cost ? `Kosten ${money(m.cost)}` : ''].filter(Boolean).join(', ') || 'keine messbaren Zahlen';
  function mxReportBlock() {
    const rows = S.routes.filter(r => G.mxActive(S, r).length);
    if (!rows.length) return '';
    return `<h3>Laufende Massnahmen</h3><ul class="log">${rows.map(r => `<li>${r.a}–${r.b}: ${G.mxActive(S, r).map(m => `${esc(G.MX[m.k].name)} bis ${G.weekLabel(S, m.until)}`).join(', ')}${r.last && r.last.mx ? ` · letzte Woche: ${mxLastTxt(r.last.mx)}` : ''}</li>`).join('')}</ul>`;
  }

  // ---------- Klicks ----------
  function fpPick(rid, keys, add) {
    if (!add || fpRid !== rid) fpSelS.clear();
    fpRid = rid;
    const allIn = keys.length && keys.every(k => fpSelS.has(k));
    for (const k of keys) { if (add && allIn) fpSelS.delete(k); else fpSelS.add(k); }
  }
  const cellsOf = rt => G.gridOf(S, rt).cells.filter(c => !c.off);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !S) return;
    const rid = el.dataset.rid != null ? +el.dataset.rid : null, multi = e.shiftKey || e.metaKey || e.ctrlKey;
    const rt = rid != null ? rtById(rid) : null;
    switch (el.dataset.a) {
      case 'fpintro': lsSet('ah-fp-intro', '1'); render(); break;
      case 'fpopen': if (fpOpen.has(rid)) fpOpen.delete(rid); else { fpOpen.add(rid); fpRid = rid; } render(); break;
      case 'fpsel': fpPick(rid, [fpKey(rid, +el.dataset.l, +el.dataset.d)], multi); render(); break;
      case 'fpunsel': fpSelS.clear(); render(); break;
      case 'fpdayname': {
        const d = +el.dataset.d;
        if (fpClip) { const t = new Set(tgtOf(rid)); if (t.has(d)) t.delete(d); else t.add(d); fpTgt.set(rid, t); fpRid = rid; } // nach «Kopieren»: nur Ziel setzen (mehrere Tage ohne Shift)
        else { fpTgt.delete(rid); fpPick(rid, cellsOf(rt).filter(c => c.d === d).map(c => fpKey(rid, c.l, c.d)), multi); }
        render(); break;
      }
      case 'fphour': { const h = +el.dataset.v; fpPick(rid, cellsOf(rt).filter(c => Math.floor(c.dep) === h).map(c => fpKey(rid, c.l, c.d)), multi); render(); break; }
      case 'fpcopy': fpCopy(); break;
      case 'fppaste': fpPasteGo(); break;
      case 'fpall': fpRid = rid; if (!fpClipFromSel()) break; fpPasteGo([0, 1, 2, 3, 4, 5, 6]); break;
      case 'fpdelsel': fpDelSel(); break;
      case 'fpundo': fpUndoGo(false); break;
      case 'fpredo': fpUndoGo(true); break;
      case 'fpday': { const f = G.flOfE(S, rt)[+el.dataset.l], d = +el.dataset.d; if (!f) break; const days = f.days.includes(d) ? f.days.filter(x => x !== d) : f.days.concat(d); if (!days.length) { toast('Mindestens ein Tag. Zum Entfernen «löschen».', true); break; } result(fpDo(rid, () => G.fp.days(S, rid, +el.dataset.l, days))); break; }
      case 'fpdel': if (result(fpDo(rid, () => G.fp.del(S, rid, +el.dataset.l)))) fpSelS.clear(); render(); break;
      case 'fpreset': fpSelS.clear(); result(fpDo(rid, () => G.fp.reset(S, rid))); break;
      case 'fpadd': fpNew = { rid, days: [0, 1, 2, 3, 4, 5, 6], dep: G.FPA.def, size: 'auto', ac: '' }; fpTips = null; render(); break;
      case 'fpaddx': fpNew = null; fpTips = null; render(); break;
      case 'fpnday': { if (!fpNew) break; const v = el.dataset.d; if (v === 'all') fpNew.days = [0, 1, 2, 3, 4, 5, 6]; else { const d = +v; fpNew.days = fpNew.days.includes(d) ? fpNew.days.filter(x => x !== d) : fpNew.days.concat(d).sort(); } render(); break; }
      case 'fpaddgo': case 'fptip': {
        if (!fpNew) break;
        if (el.dataset.a === 'fptip') {
          const t = fpTips && fpTips.tips[+el.dataset.i]; if (!t) break;
          if (t.k === 'time') fpNew.dep = t.dep;
          if (t.k === 'idle') fpNew.ac = t.ac;
          if (t.k === 'lease') { const L = G.act.lease(S, t.type); if (!L.ok) { toast(L.msg, true); break; } fpNew.ac = L.ac.id; save(); }
        }
        const r = fpDo(rid, () => G.fp.add(S, rid, { dep: fpNew.dep, days: fpNew.days, size: fpNew.size, ac: fpNew.ac === '' ? null : +fpNew.ac }));
        if (r.ok) { fpNew = null; fpTips = null; result(r); } else { fpTips = { rid, msg: r.msg, tips: r.tips || [] }; toast(r.msg, true); render(); }
        break;
      }
      case 'fppanel': {
        const k = el.dataset.k; el.closest('details') && el.closest('details').removeAttribute('open');
        if (k === 'copy') { fpRid = rid; if (!fpClipFromSel()) break; }
        fpPanel = { rid, k, days: [], src: (S.routes.find(r => r.id !== rid) || {}).id, off: 0, tag: 'ramadan', dep: 20, from: S.week + 1, until: S.week + 4 };
        render(); break;
      }
      case 'fppanelx': fpPanel = null; render(); break;
      case 'fppd': if (fpPanel) { const d = +el.dataset.d; fpPanel.days = fpPanel.days.includes(d) ? fpPanel.days.filter(x => x !== d) : fpPanel.days.concat(d).sort(); render(); } break;
      case 'fpcopygo': if (fpPanel) { const days = fpPanel.days; fpPanel = null; fpRid = rid; fpPasteGo(days); } break;
      case 'fptakego': if (fpPanel) { const P = fpPanel; if (result(fpDo(rid, () => G.fp.take(S, rid, +P.src, +P.off)))) fpPanel = null; } break;
      case 'fpcodego': if (result(G.fp.code(S, ($('#fpcode') || {}).value))) fpPanel = null; render(); break;
      case 'fpxtag': if (fpPanel) { fpPanel.tag = el.dataset.v; render(); } break;
      case 'fpxgo': if (fpPanel) { const P = fpPanel; if (result(fpDo(rid, () => G.fp.xAdd(S, rid, { tag: P.tag, dep: P.dep, days: P.days, from: P.from, until: P.until })))) fpPanel.days = []; } break;
      case 'fpxdel': fpSelS.clear(); result(fpDo(rid, () => G.fp.xDel(S, rid, +el.dataset.i))); break;
      case 'fpseaon': el.closest('details') && el.closest('details').removeAttribute('open'); result(fpDo(rid, () => G.fp.seaOn(S, rid))); break;
      case 'fpseaoff': result(fpDo(rid, () => G.fp.seaOff(S, rid))); break;
      case 'fpseacopy': result(fpDo(rid, () => G.fp.seaCopy(S, rid, el.dataset.v))); break;
      case 'fpsea': fpSelS.clear(); G.fp.edit(S, rid, el.dataset.v); save(); render(); break;
      case 'fpheat': fpHeat = !fpHeat; lsSet('ah-fp-heat', fpHeat ? '1' : '0'); render(); break;
      case 'mxopen': mxSel = null; openSheet(() => mxSheet(rid)); break;
      // Nachtrag 3: Pool, Flugzeug hinzufügen, Flotte als Folge
      case 'fpaddac': e.stopPropagation(); openSheet(() => fpAddSheet(rid)); break;
      case 'doopenfl': { const r = G.fp.open(S, draft.from, draft.dest, Object.assign({ brand: draft.brand || null }, hypoPrices())); if (result(r)) { draft = {}; closeSheet(); fpOpen.add(r.route.id); view = 'flugplan'; render(); } break; }
      case 'cxbest': { const q = G.fp.connBest(S, rid, 0, false); if (!q.ok) { toast(q.msg, true); break; } if (confirmKey === 'cx' + rid) { confirmKey = null; result(fpDo(rid, () => G.fp.connBest(S, rid, 0, true))); } else { confirmKey = 'cx' + rid; toast(q.msg + ' Nochmals klicken zum Übernehmen.'); } break; }
      case 'fppool': if (result(fpDo(rid, () => G.fp.poolAdd(S, rid, +el.dataset.id)))) closeSheet(); break;
      case 'fppoolget': if (result(fpDo(rid, () => G.fp.poolGet(S, rid, el.dataset.v, el.dataset.m)))) closeSheet(); break;
      case 'fppooldel': result(fpDo(rid, () => G.fp.poolDel(S, rid, +el.dataset.ac))); break;
      case 'fponly': { const a = S.fleet.find(x => x.id === +el.dataset.id); if (a) result(G.fp.only(S, a.id, a.only === rid ? null : rid)); break; }
      case 'aconly': result(G.fp.only(S, +el.dataset.id, el.dataset.v === '' ? null : +el.dataset.v)); break;
      case 'acswap': result(G.fp.swap(S, +el.dataset.id, 'lease')); break;
      case 'acfill': result(G.fp.fill(S, +el.dataset.id)); break;
      case 'fpbestall': el.closest('details') && el.closest('details').removeAttribute('open'); fpBestAll(); break;
      case 'fppack': el.closest('details') && el.closest('details').removeAttribute('open'); result(G.fp.pack(S)); break;
      case 'fpnote': delete S.fpNote; save(); render(); break;
      case 'mxk': if (mxSel) { mxSel.k = el.dataset.k; mxSel.lv = 1; render(); } break;
      case 'mxlv': if (mxSel) { mxSel.lv = +el.dataset.v; render(); } break;
      case 'mxtgt': if (mxSel) { mxSel.tgt = el.dataset.v; render(); } break;
      case 'mxgo': if (mxSel) result(G.fp.mxStart(S, rid, mxSel.k, mxSel.lv, mxSel.tgt)); break;
      case 'mxstop': result(G.fp.mxStop(S, rid, el.dataset.k)); break;
    }
  });
  // Für «Auf alle Tage» und «Kopieren auf …»: die Auswahl wird zur Kopie
  function fpClipFromSel() {
    const sel = fpRid != null ? fpSelOf(fpRid) : []; if (!sel.length) { toast('Wähle zuerst Flüge aus.', true); return false; }
    const all = G.flAllE(S, rtById(fpRid)), seen = new Set(), items = [];
    for (const { l } of sel) { const f = all[l]; if (!f || seen.has(l)) continue; seen.add(l); items.push({ dep: f.dep, size: f.size || 'auto', ac: f.ac == null ? null : f.ac, no: f.no != null ? f.no : undefined }); }
    fpClip = { rid: fpRid, items }; return true;
  }
  document.addEventListener('change', e => {
    const el = e.target; if (!S || !el.dataset) return;
    if (el.dataset.fpch === 'ac') { const rid = +el.dataset.rid; result(fpDo(rid, () => G.fp.setAc(S, rid, +el.dataset.l, el.value === '' ? null : +el.value))); }
    if (el.dataset.fpch === 'size') { const rid = +el.dataset.rid; result(fpDo(rid, () => G.fp.size(S, rid, +el.dataset.l, el.value))); }
    if (el.dataset.acbase) result(G.fp.base(S, +el.dataset.acbase, el.value || null));
    if (el.dataset.fpno) { const rid = +el.dataset.rid; result(fpDo(rid, () => G.fp.no(S, rid, +el.dataset.l, +el.value))); }
    if (fpNew && el.dataset.fpn) {
      if (el.dataset.fpn === 'dep') { const [hh, mm] = el.value.split(':').map(Number); if (Number.isFinite(hh)) fpNew.dep = hh + (mm || 0) / 60; }
      else fpNew[el.dataset.fpn] = el.value;
    }
    if (fpPanel && el.dataset.fpp) {
      const k = el.dataset.fpp;
      if (k === 'dep') { const [hh, mm] = el.value.split(':').map(Number); if (Number.isFinite(hh)) fpPanel.dep = hh + (mm || 0) / 60; }
      else fpPanel[k] = +el.value;
    }
  });
  // ---------- Tastatur ----------
  document.addEventListener('keydown', e => {
    if (!S || view !== 'flugplan' || sheetFn || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === 'c') { e.preventDefault(); fpCopy(); }
    else if (mod && k === 'v') { e.preventDefault(); fpPasteGo(); }
    else if (mod && k === 'z') { e.preventDefault(); fpUndoGo(e.shiftKey); }
    else if (mod && k === 'y') { e.preventDefault(); fpUndoGo(true); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && fpSelS.size) { e.preventDefault(); fpDelSel(); }
    else if (!mod && !e.altKey && k === 'b') { e.preventDefault(); fpBestAll(); }
    else if (e.key === 'Escape' && (fpSelS.size || fpClip)) { fpSelS.clear(); fpClip = null; fpTgt.clear(); render(); }
  });

  // ---------- Drag and Drop (Alt = Kopie) ----------
  const fpHint = (rid, txt, bad) => { const h = document.getElementById('fphint-' + rid); if (h) { h.textContent = txt; h.className = 'fphint ' + (bad ? 'bad' : 'good'); } };
  function fpClear() { document.querySelectorAll('.fptrack.ok,.fptrack.no,.fpblk.ok,.fpblk.no').forEach(x => x.classList.remove('ok', 'no')); document.querySelectorAll('.fpghost').forEach(x => x.remove()); }
  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[data-fp]'); if (!el || !S) return;
    fpDrag = el.dataset.fp === 'blk' ? { kind: 'blk', rid: +el.dataset.rid, l: +el.dataset.l, d: +el.dataset.d, key: '', res: null } : { kind: 'ac', id: +el.dataset.id, key: '', res: null };
    if (fpDrag.kind === 'blk') { const tr = el.closest('.fptrack'), bw = tr ? tr.getBoundingClientRect().width : 0; fpDrag.off = bw ? (e.clientX - el.getBoundingClientRect().left) / bw * 24 : 0; } // Griff-Abstand zum Balkenanfang
    try { e.dataTransfer.setData('text/plain', 'alpenhub'); e.dataTransfer.effectAllowed = 'copyMove'; } catch (x) { /* Safari */ }
  });
  document.addEventListener('dragend', () => { fpDrag = null; fpClear(); });
  // Nachtrag 4 A: Doppelklick ins leere Raster = neuer Start an diesem Tag um diese Zeit (Flugzeug kommt automatisch)
  document.addEventListener('dblclick', e => {
    if (!S || view !== 'flugplan') return;
    const tr = e.target.closest && e.target.closest('.fptrack'); if (!tr || e.target.closest('.fpblk')) return;
    const rid = +tr.dataset.rid, d = +tr.dataset.d, box = tr.getBoundingClientRect();
    const h = Math.max(0, Math.min(23.75, Math.round((e.clientX - box.left) / box.width * 24 * 4) / 4));
    result(fpDo(rid, () => G.fp.add(S, rid, { dep: h, days: [d], size: 'auto', ac: null })));
  });
  document.addEventListener('dragover', e => {
    if (!fpDrag || !S) return;
    if (fpDrag.kind === 'blk') {
      const tr = e.target.closest && e.target.closest('.fptrack'); if (!tr) return;
      const rid = +tr.dataset.rid, d2 = +tr.dataset.d, box = tr.getBoundingClientRect(), alt = e.altKey;
      const h2 = Math.max(0, Math.min(23.75, Math.round(((e.clientX - box.left) / box.width * 24 - (fpDrag.off || 0)) * 4) / 4));
      const key = rid + '|' + d2 + '|' + h2 + '|' + alt;
      if (key !== fpDrag.key) {
        fpDrag.key = key; fpClear();
        const src = rtById(fpDrag.rid), f = src && G.flAllE(S, src)[fpDrag.l];
        if (alt) fpDrag.res = f ? G.fp.paste(S, rid, [{ dep: h2, size: f.size || 'auto', ac: rid === fpDrag.rid && f.ac != null ? f.ac : null }], [d2], true) : { ok: false, msg: 'Flug nicht gefunden.' };
        else fpDrag.res = rid !== fpDrag.rid ? { ok: false, msg: 'Verschieben nur innerhalb der Strecke. Mit Alt kopierst du auf eine andere Strecke.' } : G.fp.move(S, rid, fpDrag.l, fpDrag.d, d2, h2, true);
        const g = document.createElement('div'); g.className = 'fpghost'; g.style.left = pctFp(h2 / 24); tr.appendChild(g);
        tr.classList.add(fpDrag.res.ok ? 'ok' : 'no');
        fpHint(rid, fpDrag.res.ok ? `${alt ? 'Kopie' : 'Verschieben'} → ${FPD[d2]} ${G.hm(h2)}: möglich${fpDrag.res.cost ? `, Slots ${money(fpDrag.res.cost)}` : ''}` : (fpDrag.res.msg.startsWith(FPD[d2] + ' ') ? '' : `${FPD[d2]} ${G.hm(h2)}: `) + fpDrag.res.msg, !fpDrag.res.ok);
        fpDrag.to = { rid, d2, h2, alt };
      }
      if (fpDrag.res && fpDrag.res.ok) { e.preventDefault(); e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move'; }
    } else {
      const b = e.target.closest && e.target.closest('.fpblk'); if (!b) return;
      const rid = +b.dataset.rid, l = +b.dataset.l, key = rid + '|' + l;
      if (key !== fpDrag.key) {
        fpDrag.key = key; fpClear();
        fpDrag.res = G.fp.setAc(S, rid, l, fpDrag.id, true);
        b.classList.add(fpDrag.res.ok ? 'ok' : 'no');
        const a = S.fleet.find(x => x.id === fpDrag.id);
        fpHint(rid, `${a ? a.reg : 'Flugzeug'} auf ${G.airCode(S)} ${G.flNo(S, rtById(rid), l)}: ${fpDrag.res.ok ? 'möglich (alle Tage dieses Flugs)' : fpDrag.res.msg}`, !fpDrag.res.ok);
        fpDrag.to = { rid, l };
      }
      if (fpDrag.res && fpDrag.res.ok) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
    }
  });
  document.addEventListener('drop', e => {
    if (!fpDrag || !fpDrag.res || !fpDrag.res.ok || !fpDrag.to) return;
    e.preventDefault();
    const D = fpDrag, T = D.to; fpDrag = null; fpClear();
    if (D.kind === 'blk') {
      if (T.alt) { const src = rtById(D.rid), f = G.flAllE(S, src)[D.l]; result(fpDo(T.rid, () => G.fp.paste(S, T.rid, [{ dep: T.h2, size: f.size || 'auto', ac: T.rid === D.rid && f.ac != null ? f.ac : null }], [T.d2]))); }
      else if (result(fpDo(T.rid, () => G.fp.move(S, T.rid, D.l, D.d, T.d2, T.h2)))) fpSelS.clear();
    } else result(fpDo(T.rid, () => G.fp.setAc(S, T.rid, T.l, D.id)));
  });
