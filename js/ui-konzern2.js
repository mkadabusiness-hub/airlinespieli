// Airlinespieli – Oberfläche Phase 5/8: Konzern → Flughäfen, Hotels, Weitere Töchter, Sitz & Regeln
'use strict';

  let aoQ = '', aoSel = null, htSel = null, htB = { seg: 'mid', city: null, size: 150 }, lsgType = 'A320neo', lsgN = 1;
  const chipK = (on, a, b) => `<span class="chip ${on ? 'good' : ''}">${on ? a : b}</span>`;
  const segBtns = (act, key, cur, opts, extra) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="${act}" data-k="${key}" data-v="${v}" ${extra || ''} aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  const ownerLine = k => { const t = S.konzern.subs[k]; return `Tochter ${esc(t.name)}${t.chef ? ` · Chef ${esc(t.chef.name)} ${t.auto === false ? '(Auto-Manager aus)' : '(Auto-Manager an)'}` : ''} · <a href="#" data-a="sub" data-k="${k}">Führung</a>`; };
  const soldNote = k => { const t = S.konzern.subs[k]; return t.sold ? `<p class="bad">${esc(t.name)} gehört ${esc(t.sold.to)}. Hier entscheidet jetzt der Käufer.</p>` : ''; };
  const logList = L => L && L.length ? `<h3>Verlauf</h3><ul class="log">${L.slice(0, 8).map(x => `<li class="${x.t}">${G.weekLabel(S, x.w)}: ${esc(x.m)}</li>`).join('')}</ul>` : '';

  // ================= Flughäfen =================
  function vApops() {
    const V = G.aoView(S), AO = G.AO;
    let h = `<div class="bar"><h1>Flughäfen</h1><span class="muted">${ownerLine('airports')}</span></div>${soldNote('airports')}`;
    const tot = V.list.reduce((x, y) => { const L = y.A.last || {}; x.pax += L.pax || 0; x.p += (L.profit || 0) * y.A.pct; x.v += y.val * y.A.pct; return x; }, { pax: 0, p: 0, v: 0 });
    h += `<section class="kpis">${kpi('Flughäfen', V.list.length, '', V.list.filter(x => x.ctrl).length + ' mit Kontrolle')}${kpi('Passagiere', fmt(tot.pax), '', 'pro Woche (alle)')}${kpi('Ergebnis', money(tot.p), tot.p >= 0 ? 'good' : 'bad', 'dein Anteil pro Woche')}${kpi('Wert', money(tot.v), '', 'dein Anteil')}</section>`;
    h += `<section class="card"><p class="muted">Ein Flughafen verdient an Gebühren (Landung, Passagiere) und noch mehr an allem anderen: Läden, Restaurants, Parkhaus, Mieten. Hohe Gebühren bringen sofort Geld, aber KI-Airlines fliegen dann langsam weniger. Ist der Flughafen voll, wird es eng: Wartezeiten steigen, die Bewertung sinkt, Flüge finden keinen Platz. Mit 50 % oder mehr bestimmst du selbst; darunter bekommst du nur deinen Anteil am Gewinn.</p></section>`;
    if (!V.list.length) h += `<section class="card"><p class="empty">Noch keine Flughäfen. Kaufe unten eine Beteiligung oder baue einen eigenen unter <a href="#" data-a="go" data-v="infra">Basis & Land → Ausbau</a>.</p></section>`;
    if (!aoSel || !V.P.list[aoSel]) aoSel = V.list.length ? V.list[0].A.code : null;
    if (V.list.length > 1) h += `<div class="seg">${V.list.map(x => `<button data-a="aosel" data-v="${x.A.code}" aria-pressed="${x.A.code === aoSel}">${esc(G.AP[x.A.code].city)} ${Math.round(x.A.pct * 100)} %</button>`).join('')}</div>`;
    const X = V.list.find(x => x.A.code === aoSel);
    if (X) h += aoCardUi(X, V.sold);
    // Verhandlungen
    if (V.cards.length) h += `<section class="card"><h2>Verhandlungen mit Airlines</h2>${V.cards.slice().reverse().map(aoNegUi).join('')}</section>`;
    // Kaufen
    const C = G.aoCands(S, aoQ);
    h += `<section class="card"><h2>Beteiligung kaufen</h2><p class="muted">Preis = Firmenwert × Anteil, plus 10 % Prämie (25 % für die Mehrheit). In Nordamerika und am Golf sind höchstens 49 % erlaubt – ausser dein Konzernsitz erlaubt mehr (Konzern → Sitz & Regeln).</p>
      <div class="actions"><input id="aoq" type="search" placeholder="Stadt oder Code" value="${esc(aoQ)}"><button class="btn small" data-a="aoq">Suchen</button></div>
      <div class="tablewrap"><table><thead><tr><th>Flughafen</th><th>Passagiere/Woche</th><th>Gewinn/Woche (100 %)</th><th>Auslastung</th><th>Wert (100 %)</th><th></th></tr></thead><tbody>
      ${C.map(c => { const left = Math.round((c.max - c.have) * 100) / 100; const steps = [0.1, 0.25, 0.49, 0.51, 1].filter(p => p <= left + 1e-9 && (p !== 0.51 || c.have < 0.5)); return `<tr><td><span class="code">${c.code}</span> ${esc(G.AP[c.code].city)}${c.have ? ` <span class="chip good">${Math.round(c.have * 100)} %</span>` : ''}<br><small>max ${Math.round(c.max * 100)} %</small></td>
        <td class="num">${fmt(c.pax)}</td><td class="num">${money(c.profit)}</td><td class="num ${c.util > 0.92 ? 'warn' : ''}">${pct(c.util)}</td><td class="num">${money(c.val)}</td>
        <td>${V.sold ? '' : steps.map(p => `<button class="btn small" data-a="aobuy" data-c="${c.code}" data-v="${p}">${Math.round(p * 100)} %</button>`).join(' ') || '<small class="muted">Grenze erreicht</small>'}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    h += `<section class="card">${logList(V.P.log) || '<p class="muted">Noch keine Ereignisse.</p>'}</section>`;
    return h;
  }
  function aoCardUi(X, sold) {
    const A = X.A, L = A.last || {}, AO = G.AO, code = A.code, ctl = X.ctrl && !sold, pc = A.pct;
    let h = `<section class="card"><div class="cardhead"><h2><span class="code">${code}</span> ${esc(G.AP[code].city)}</h2>${A.own ? '<span class="chip good">eigener Neubau</span>' : `<span class="chip ${X.ctrl ? 'good' : ''}">${Math.round(pc * 100)} %${X.ctrl ? ' · Kontrolle' : ' · Minderheit'}</span>`}</div>
      <section class="kpis small">${kpi('Passagiere', fmt(L.pax || 0), '', 'pro Woche')}${kpi('Auslastung', pct(L.util || 0), (L.util || 0) > 0.95 ? 'bad' : (L.util || 0) > 0.85 ? 'warn' : 'good', `${fmt(L.mov || 0)} von ${fmt(L.cap || 0)} Bewegungen`)}
        ${kpi('Bewertung', Math.round(A.rating), A.rating >= 70 ? 'good' : A.rating < 50 ? 'bad' : '', `Wartezeit ${L.wait || 0} Min.`)}${kpi('Airlines', Math.round(A.traffic * 100) + ' %', A.traffic < 0.95 ? 'bad' : A.traffic > 1.03 ? 'good' : '', `Ziel ${Math.round(X.tgt * 100)} % (Gebühren, Bewertung, Anreize)`)}</section>
      ${L.lost ? `<p class="bad">${fmt(L.lost / 2)} Flüge pro Woche finden keinen Platz – Ausbau nötig.</p>` : ''}
      <div class="tablewrap"><table><tbody>
        <tr><td>Gebühren (Landung, Passagiere)</td><td class="num">${money(L.aero || 0)}</td></tr><tr><td>Shopping</td><td class="num">${money(L.shop || 0)}</td></tr><tr><td>Gastronomie</td><td class="num">${money(L.food || 0)}</td></tr>
        <tr><td>Parkhaus</td><td class="num">${money(L.park || 0)}</td></tr><tr><td>Mieten</td><td class="num">${money(L.rent || 0)}</td></tr><tr><td>Betrieb${A.own ? ' (Abweichung vom Normalbetrieb)' : ''}</td><td class="num">${money(-(L.opex || 0))}</td></tr>
        ${L.mkt ? `<tr><td>Marketing-Zuschüsse</td><td class="num">${money(-L.mkt)}</td></tr>` : ''}
        <tr class="sum"><td><b>Ergebnis (100 %)</b></td><td class="num ${(L.profit || 0) >= 0 ? 'good' : 'bad'}"><b>${money(L.profit || 0)}</b></td></tr>
        ${pc < 1 ? `<tr><td>Dein Anteil (${Math.round(pc * 100)} %)</td><td class="num">${money((L.profit || 0) * pc)}</td></tr>` : ''}
        ${L.ownFees ? `<tr><td>Gebühren deiner Airline, die zum Anteil zurückfliessen</td><td class="num good">${money(L.ownFees * pc)}</td></tr>` : ''}</tbody></table></div>`;
    if (!ctl) return h + `<p class="muted">${sold ? '' : 'Ohne Mehrheit entscheidet der Hauptaktionär über Gebühren und Ausbau.'}</p>${!A.own && !sold ? `<div class="actions"><button class="btn small ghost${confirmKey === 'aosell' + code ? ' danger' : ''}" data-a="aosell" data-c="${code}">${confirmKey === 'aosell' + code ? `Wirklich verkaufen? ca. ${money(X.val * pc * 0.92)}` : 'Beteiligung verkaufen'}</button></div>` : ''}</section>`;
    const fees = [[0.7, '70 %'], [0.85, '85 %'], [1, '100 %'], [1.15, '115 %'], [1.3, '130 %'], [1.5, '150 %']];
    h += `<h3>Gebühren</h3><p class="muted">In Prozent des üblichen Preises. Teurer bringt sofort mehr pro Flug, aber Airlines ziehen langsam ab (Verkehr sinkt Woche für Woche). Ab 115 % drohen sie mit Streichungen.</p>
      <p>Landegebühr ${segBtns('aofee', 'land', A.fee.land, fees, `data-c="${code}"`)}</p><p>Passagiergebühr ${segBtns('aofee', 'pax', A.fee.pax, fees, `data-c="${code}"`)}</p><p>Parkgebühr ${segBtns('aofee', 'park', A.fee.park, fees, `data-c="${code}"`)}</p>
      <h3>Betrieb und Anreize</h3><p>${segBtns('aosvc', '', A.svc, AO.svc.map((x, i) => [i, x.name]), `data-c="${code}"`)}<small class="muted">${esc(AO.svc[A.svc].info)} Kosten $${AO.svc[A.svc].cost} pro Passagier.</small></p>
      <p>Anreizprogramm für neue Strecken ${segBtns('aoinc', '', A.inc, AO.inc.map((x, i) => [i, x.name.split(' (')[0]]), `data-c="${code}"`)}<small class="muted">${esc(AO.inc[A.inc].name)}: lockt Airlines an (+${Math.round(AO.inc[A.inc].add * 100)} % Verkehr), du verzichtest aber auf Gebühren der neuen Flüge.</small></p>
      <p>Marketing-Zuschüsse ${segBtns('aomkt', '', A.mkt, AO.mkt.map((x, i) => [i, x ? money(x) : 'keine']), `data-c="${code}"`)}<small class="muted">Geld für Werbung der Airlines, die hier fliegen.</small></p>
      <h3>Ausbau</h3><div class="mods">${[['com', AO.com], ['cap', AO.cap]].map(([grp, D]) => Object.keys(D).map(k => { const lv = grp === 'com' ? A.com[k] : A.cap[k], b = A.build.find(x => x.k === k); return `<div class="mod"><div><b>${D[k].name}</b> <span class="lvl">${lv}/${D[k].max}</span>${b ? ` <span class="chip">im Bau bis ${G.weekLabel(S, b.ready)}</span>` : ''}<small>${esc(D[k].info)}</small></div>${lv < D[k].max && !b ? `<button class="btn small" data-a="aobuild" data-c="${code}" data-g="${grp}" data-k="${k}">Bauen</button>` : ''}</div>`; }).join('')).join('')}</div>
      ${A.deals.length ? `<h3>Verträge mit Airlines</h3><ul class="log">${A.deals.map(D => `<li>${esc(D.who)}${D.to ? ` → ${esc(G.AP[D.to].city)}, ${D.f}× pro Woche, ${Math.round(D.reb * 100)} % Rabatt` : ' bleibt (Landegebühr gesenkt)'} · bis ${G.weekLabel(S, D.until)}</li>`).join('')}</ul>` : ''}
      ${!A.own ? `<div class="actions"><button class="btn small ghost${confirmKey === 'aosell' + code ? ' danger' : ''}" data-a="aosell" data-c="${code}">${confirmKey === 'aosell' + code ? `Wirklich verkaufen? ca. ${money(X.val * pc * 0.92)}` : 'Beteiligung verkaufen'}</button></div>` : ''}`;
    return h + `</section>`;
  }
  function aoNegUi(R) {
    const st = { open: 'offen', counter: 'Gegenangebot läuft', won: 'Einigung', lost: 'gescheitert' }[R.state] || R.state;
    let h = `<div class="card"><div class="cardhead"><h3>${R.type === 'neu' ? 'Neue Strecke' : 'Drohung'} · ${esc(G.AP[R.code].city)}</h3><span class="muted">${st}${R.state === 'open' ? ` · Runde ${(R.round || 0) + 1} von 3 · bis ${G.weekLabel(S, R.until)}` : ''}</span></div><p>${esc(R.m)}</p>`;
    if (R.state === 'open') h += `${R.round ? `<p>Aktuell verlangt: <b>${Math.round(R.reb * 100)} %</b> Rabatt.</p>` : ''}<div class="actions"><button class="btn small primary" data-a="aocard" data-i="${R.id}" data-v="ja">Annehmen (${Math.round(R.reb * 100)} %)</button>${(R.round || 0) < 2 ? `<button class="btn small" data-a="aocard" data-i="${R.id}" data-v="gegen">Gegenangebot (${Math.max(0, Math.round((R.reb - 0.15) * 100))} %)</button>` : ''}<button class="btn small ghost" data-a="aocard" data-i="${R.id}" data-v="nein">Ablehnen</button></div>`;
    return h + '</div>';
  }

  // ================= Hotels =================
  function vHotels() {
    const V = G.htView(S), H = V.H, L = H.last || {}, HT = G.HT;
    let h = `<div class="bar"><h1>Hotels</h1><span class="muted">${ownerLine('hotels')}</span></div>${soldNote('hotels')}`;
    const prof = H.hist.slice(-13).reduce((x, y) => x + y.profit, 0);
    h += `<section class="kpis">${kpi('Hotels', V.props.length, '', fmt(L.rooms || 0) + ' Zimmer offen')}${kpi('Auslastung', pct(L.occ || 0), '', 'letzte Woche')}${kpi('ADR', '$' + fmt(L.adr || 0), '', 'Durchschnittspreis pro Zimmer und Nacht')}${kpi('RevPAR', '$' + fmt(L.revpar || 0), '', 'Umsatz pro verfügbarem Zimmer')}${kpi('Ergebnis', money(prof), prof >= 0 ? 'good' : 'bad', 'letzte 13 Wochen')}</section>`;
    if (H.hist.length > 1) h += `<section class="card"><h3>Ergebnis pro Woche</h3>${bars(H.hist.slice(-26).map(x => x.profit), { label: 'Hotel-Ergebnis' })}<h3>Auslastung</h3>${line(H.hist.slice(-52).map(x => Math.round(x.occ * 100)), { label: 'Auslastung in Prozent' })}</section>`;
    // Liste
    h += `<section class="card"><h2>Deine Hotels</h2>${V.props.length ? `<div class="tablewrap"><table><thead><tr><th>Hotel</th><th>Art</th><th>Zimmer</th><th>Auslastung</th><th>ADR</th><th>RevPAR</th><th>Bewertung</th><th>Zustand</th><th>Ergebnis/Woche</th></tr></thead><tbody>
      ${V.props.map(p => { const l = p.last || {}; const open = p.ready <= S.week; return `<tr class="${p.id === htSel ? 'pick' : ''}"><td><a href="#" data-a="htsel" data-v="${p.id}"><b>${esc(p.name)}</b></a><br><small>${esc(HT.seg[p.seg].name)}</small></td><td><small>${esc(HT.mode[p.mode].name)}</small></td><td class="num">${p.rooms}</td>
        <td class="num">${open ? pct(l.occ || 0) : `ab ${G.weekLabel(S, p.ready)}`}</td><td class="num">${open ? '$' + fmt(l.adr || 0) : '–'}</td><td class="num">${open ? '$' + fmt(l.revpar || 0) : '–'}</td><td class="num">${open ? (l.score || '–') + '/10' : '–'}</td>
        <td>${meter(p.cond, 100, p.cond < 50 ? 'bad' : p.cond < 75 ? 'warn' : 'good')}${p.reno ? '<br><small>Renovation</small>' : ''}</td><td class="num ${(l.profit || 0) >= 0 ? 'good' : 'bad'}">${money(l.profit || 0)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">Noch keine Hotels. Baue eins oder übernimm ein Angebot.</p>'}</section>`;
    const P = V.props.find(p => p.id === htSel);
    if (P) h += htDetail(P);
    // Angebote
    h += `<section class="card"><h2>Angebote</h2><p class="muted">Eigentümer suchen Käufer, Pächter oder Betreiber. Neue Angebote alle 8 Wochen.</p>${V.cands.length ? `<div class="tablewrap"><table><thead><tr><th>Ort</th><th>Hotel</th><th>Form</th><th>Zustand</th><th>Preis</th><th></th></tr></thead><tbody>
      ${V.cands.map(c => `<tr><td>${esc(G.htCity(c.city))}</td><td>${esc(HT.seg[c.seg].name)}, ${c.rooms} Zimmer<br><small>${esc(c.who)}</small></td><td><b>${esc(HT.mode[c.mode].name)}</b><br><small>${esc(HT.mode[c.mode].info)}</small></td><td>${meter(c.cond, 100, c.cond < 60 ? 'warn' : 'good')}</td>
        <td class="num">${c.price ? money(c.price) : c.rent ? money(c.rent) + '/Woche' : 'Gebühren'}</td><td>${V.sold ? '' : `<button class="btn small" data-a="httake" data-i="${c.id}">Übernehmen</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Gerade keine.</p>'}</section>`;
    // Bauen
    const cities = [...new Set([S.hub, ...Object.keys(S.bases), ...S.routes.flatMap(r => [r.a, r.b]), 'JED', 'MED', 'PMI', 'DXB', 'MLE', 'HER'])].filter(c => G.AP[c]);
    if (!htB.city || !G.AP[htB.city]) htB.city = S.hub;
    const okSeg = G.htSegOk(htB.seg, htB.city), B = okSeg ? G.htBuildCost(S, htB.seg, htB.city, htB.size) : null;
    h += `<section class="card"><h2>Neues Hotel bauen</h2>
      <p>${segBtns('htb', 'seg', htB.seg, Object.keys(HT.seg).map(k => [k, HT.seg[k].name]))}<small class="muted">${esc(HT.seg[htB.seg].info)} Grundpreis $${HT.seg[htB.seg].adr} pro Nacht (je nach Wohlstand der Stadt).</small></p>
      <label class="field"><span>Ort</span><select id="htcity">${cities.map(c => `<option value="${c}" ${c === htB.city ? 'selected' : ''}>${esc(G.htCity(c))} (${c})</option>`).join('')}</select></label>
      <p>Grösse ${segBtns('htb', 'size', htB.size, HT.sizes.map(n => [n, n + ' Zimmer']))}</p>
      ${B ? `<p>Kosten <b>${money(B.cost)}</b>, Bauzeit ${B.weeks} Wochen.</p><div class="actions"><button class="btn primary" data-a="htbuild" ${V.sold ? 'disabled' : ''}>Bauen</button></div>` : `<p class="warn">${htB.seg === 'pilger' ? 'Pilger-Hotels nur in Mekka (JED) oder Medina (MED).' : 'Ferienresorts nur an Ferienzielen.'}</p>`}</section>`;
    h += `<section class="card"><h2>Segmente</h2><div class="tablewrap"><table><tbody>${Object.keys(HT.seg).map(k => `<tr><td><b>${esc(HT.seg[k].name)}</b></td><td><small>${esc(HT.seg[k].info)}</small></td><td class="num">${V.segs.find(x => x.k === k).n}</td></tr>`).join('')}</tbody></table></div>${logList(H.log)}</section>`;
    return h;
  }
  function htDetail(p) {
    const HT = G.HT, l = p.last || {}, fr = p.mode === 'fran', mg = p.mode === 'mgmt', syn = l.syn || {};
    let h = `<section class="card"><div class="cardhead"><h2>${esc(p.name)}</h2><span class="chip">${esc(HT.mode[p.mode].name)}</span></div><p class="muted">${esc(HT.mode[p.mode].info)}</p>`;
    if (l.syn) h += `<p class="muted">Synergien: ${[syn.air ? `eigene Airline +${Math.round(syn.air * 100)} Punkte` : '', syn.hub ? `eigenes Drehkreuz +${Math.round(syn.hub * 100)}` : '', syn.portal ? 'eigenes Reiseportal +4, tiefere Provision' : '', syn.miles ? 'Meilen +3,5' : ''].filter(Boolean).join(' · ') || 'keine'}${l.ev ? ' · <b>Event in der Stadt</b>' : ''}</p>`;
    if (!fr) h += `<h3>Preis</h3>${segBtns('htset', 'price', p.price, [[0.8, '80 %'], [0.9, '90 %'], [1, '100 %'], [1.1, '110 %'], [1.2, '120 %'], [1.35, '135 %']], `data-i="${p.id}"`)}<small class="muted">Teurer: mehr pro Nacht, aber weniger Gäste und schlechtere Bewertung.</small>
      <h3>Personal</h3>${segBtns('htset', 'staff', p.staff, HT.staffQ.map((x, i) => [i, x.name]), `data-i="${p.id}"`)}<small class="muted">Mehr Personal kostet, hält das Haus in Schuss und bringt bessere Bewertungen.</small>
      <h3>Preisregeln</h3><div class="actions"><button class="btn small ${p.dyn ? 'primary' : 'ghost'}" data-a="htset" data-k="dyn" data-i="${p.id}" data-v="${p.dyn ? 0 : 1}">Saisonpreise ${p.dyn ? 'an' : 'aus'}</button><button class="btn small ${p.evPrice ? 'primary' : 'ghost'}" data-a="htset" data-k="evPrice" data-i="${p.id}" data-v="${p.evPrice ? 0 : 1}">Eventpreise ${p.evPrice ? 'an' : 'aus'}</button></div>
      <small class="muted">Saisonpreise: in der Hochsaison teurer, in der Nebensaison billiger und voller ($3k pro Woche Revenue-Manager). Eventpreise: +25 % bei Messen und Kongressen, Gäste ärgern sich.</small>`;
    h += `<div class="actions"><button class="btn small ${p.miles ? 'primary' : 'ghost'}" data-a="htset" data-k="miles" data-i="${p.id}" data-v="${p.miles ? 0 : 1}">Meilen sammeln ${p.miles ? 'an' : 'aus'}</button></div><small class="muted">Mit deinem Vielfliegerprogramm: mehr Gäste, kostet 2 % des Zimmerumsatzes.</small>`;
    if (!fr && !mg) h += `<h3>Zustand ${Math.round(p.cond)} %</h3>${meter(p.cond, 100, p.cond < 50 ? 'bad' : 'good')}<div class="actions"><button class="btn small" data-a="htreno" data-i="${p.id}" ${p.reno ? 'disabled' : ''}>Renovieren (${G.HT.renoWeeks} Wochen, 40 % der Zimmer zu)</button></div>`;
    if (p.hist && p.hist.length > 1) h += bars(p.hist, { h: 60, label: 'Ergebnis' });
    h += `<div class="actions"><button class="btn small ghost${confirmKey === 'htsell' + p.id ? ' danger' : ''}" data-a="htsell" data-i="${p.id}">${confirmKey === 'htsell' + p.id ? 'Wirklich?' : p.mode === 'own' ? `Verkaufen (ca. ${money(G.htValue(S, p) * 0.95)})` : p.mode === 'lease' ? 'Pacht kündigen (26 Wochen Pacht als Abfindung)' : 'Vertrag beenden'}</button></div>`;
    return h + '</section>';
  }

  // ================= Weitere Töchter =================
  function vToechter() {
    const V = G.txView(S), TX = G.TX;
    let h = `<div class="bar"><h1>Weitere Töchter</h1><span class="muted">Technik, Leasing, Bodenabfertigung, Meilen-Partner</span></div>`;
    // Technik
    const M = V.mro, sm = S.konzern.subs.technik.sold;
    h += `<section class="card"><div class="cardhead"><h2>Technik (MRO)</h2><span class="muted">${ownerLine('technik')}</span></div>${soldNote('technik')}<p class="muted">Hauptentscheidung: wie viel Hangar du baust. Synergie: die Werft-Marge bleibt im Konzern. Risiko: zu viele Fremdaufträge verdrängen deine eigenen Checks (mehr Ausfälle), Behörden-Audits.</p>`;
    if (!M) h += sm ? '' : `<div class="actions"><button class="btn" data-a="tx" data-k="mroStart">Fremdaufträge annehmen</button></div>`;
    else {
      const L = M.last || {}, nx = TX.mro.hangar[M.lvl + 1];
      h += `<section class="kpis small">${kpi('Hangar', esc(TX.mro.hangar[M.lvl].name))}${kpi('Fremdstunden', fmt(L.extH || 0) + ' / ' + fmt(V.cap), (L.load || 0) > 1 ? 'bad' : '', 'pro Woche')}${kpi('Umsatz', money(L.rev || 0), '', 'Fremdaufträge')}${kpi('Ergebnis', money((L.rev || 0) - (L.cost || 0)), (L.rev || 0) >= (L.cost || 0) ? 'good' : 'bad')}</section>`;
      if (V.cap) h += `<p>${meter(L.extH || 0, V.cap, (L.load || 0) > 1 ? 'bad' : 'good')} Auslastung ${pct(L.load || 0)}</p>`;
      h += M.build ? `<p>Im Bau: ${esc(TX.mro.hangar[M.build.lvl].name)}, fertig ${G.weekLabel(S, M.build.ready)}.</p>` : nx && !sm ? `<div class="actions"><button class="btn small" data-a="tx" data-k="mroHangar">${esc(nx.name)} bauen · ${money(nx.capex)} (${esc(nx.info)})</button></div>` : '';
      h += `<h3>Zertifikate</h3><p class="muted">Für die eigene Flotte automatisch. Für fremde Typen: ${money(TX.mro.cert.cost)}, ${TX.mro.cert.weeks} Wochen.</p><div class="actions">${V.fams.map(f => { const own = V.ownFams.includes(f), c = M.certs[f]; return own ? `<span class="chip good">${f} eigen</span>` : c ? `<span class="chip ${c.ready <= S.week && !(c.susp >= S.week) ? 'good' : 'warn'}">${f} ${c.susp >= S.week ? 'ausgesetzt' : c.ready <= S.week ? '' : 'ab ' + G.weekLabel(S, c.ready)}</span>` : `<button class="btn small ghost" data-a="tx" data-k="mroCert" data-v="${f}" ${sm ? 'disabled' : ''}>${f}</button>`; }).join(' ')}</div>`;
      h += txContracts(M.ext.map(c => `${esc(c.who)}: ${c.h} h/Woche ${c.fam} zu $${c.price}/h${G.mroCert(S, c.fam) ? '' : ' <span class="bad">(Zertifikat fehlt)</span>'} · bis ${G.weekLabel(S, c.until)}`), M.offers.map(o => ({ id: o.id, t: `${esc(o.who)}: ${o.h} Stunden pro Woche ${o.fam}, ${Math.round(o.weeks / 52 * 10) / 10} Jahre, <b>$${o.price}/h</b> (Kosten ca. $${TX.mro.cph}/h)${G.mroCert(S, o.fam) ? '' : ' – Zertifikat nötig'}`, r: o.round || 0 })), 'mroOffer', sm) + logList(M.log);
    }
    h += `</section>`;
    // Leasing
    const Ls = V.lsg, sl = S.konzern.subs.leasing.sold;
    h += `<section class="card"><div class="cardhead"><h2>Leasingfirma</h2><span class="muted">${ownerLine('leasing')}</span></div>${soldNote('leasing')}<p class="muted">Hauptentscheidung: welche Flugzeuge du bestellst. Lieferzeit wächst mit deinem Bestellbuch. Bei Lieferung zahlst du nichts mehr: der Rest läuft als zinslose Raten über 15 Jahre (das ist die Abschreibung). Synergie: freie Flugzeuge kannst du deiner eigenen Airline übergeben. Risiko: Mieter gehen pleite (unsichere Mieter zahlen mehr).</p>`;
    if (!Ls) h += sl ? '' : `<div class="actions"><button class="btn" data-a="tx" data-k="lsgStart">Leasingfirma gründen</button></div>`;
    else {
      const L = Ls.last || {};
      h += `<section class="kpis small">${kpi('Flugzeuge', Ls.fleet.length, '', `${L.idle || 0} frei, ${Ls.book.length} bestellt`)}${kpi('Mieten', money(L.rev || 0), '', 'pro Woche')}${kpi('Ergebnis', money((L.rev || 0) - (L.cost || 0)), (L.rev || 0) >= (L.cost || 0) ? 'good' : 'bad')}</section>`;
      const types = Object.keys(G.AC).filter(t => !/gebraucht/.test(t));
      if (!types.includes(lsgType)) lsgType = types[0];
      h += `<h3>Bestellen</h3><label class="field"><span>Typ</span><select id="lsgtype">${types.map(t => `<option ${t === lsgType ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <p>Preis ${money(G.lsgPrice(lsgType))} pro Stück (8 % Mengenrabatt), Anzahlung 10 %, Lieferung in ${G.lsgDelivery(S, lsgType)} Wochen. Marktmiete etwa ${money(G.AC[lsgType].lease * 1000)} pro Woche.</p>
        <div class="actions">${[1, 2, 5].map(n => `<button class="btn small" data-a="lsgorder" data-v="${n}" ${sl ? 'disabled' : ''}>${n} bestellen</button>`).join('')}</div>`;
      if (Ls.book.length) h += `<p class="muted">Bestellbuch: ${Ls.book.map(b => `${b.type} (${G.weekLabel(S, b.ready)})`).join(', ')}</p>`;
      if (Ls.fleet.length) h += `<div class="tablewrap"><table><thead><tr><th>Flugzeug</th><th>Mieter</th><th>Miete</th><th>Wert / Raten offen</th><th></th></tr></thead><tbody>${Ls.fleet.map(a => `<tr><td>${a.type}</td><td>${a.lessee ? esc(a.lessee) + `<br><small>bis ${G.weekLabel(S, a.until)}${a.risk > 2 ? ' · unsicher' : ''}</small>` : '<span class="warn">frei</span>'}</td><td class="num">${a.rent ? money(a.rent) : '–'}</td><td class="num">${money(G.lsgVal(S, a))}<br><small>${money(a.fin || 0)}</small></td>
        <td>${a.lessee ? '' : `<button class="btn small" data-a="tx" data-k="lsgToOwn" data-i="${a.id}">An eigene Airline</button>`} <button class="btn small ghost" data-a="tx" data-k="lsgSell" data-i="${a.id}">Verkaufen</button></td></tr>`).join('')}</tbody></table></div>`;
      h += txContracts([], Ls.offers.map(o => { const a = Ls.fleet.find(x => x.id === o.ac); return { id: o.id, t: `${esc(o.who)} will ${a ? a.type : ''} für ${Math.round(o.weeks / 52)} Jahre: <b>${money(o.price)}/Woche</b>${o.risk > 2 ? ' <span class="warn">(wackelige Finanzen)</span>' : o.risk < 1 ? ' (solide)' : ''}`, r: o.round || 0 }; }), 'lsgOffer', sl) + logList(Ls.log);
    }
    h += `</section>`;
    // Boden
    const B = V.gnd, sg = S.konzern.subs.ground.sold;
    h += `<section class="card"><div class="cardhead"><h2>Bodenabfertigung & Catering</h2><span class="muted">${ownerLine('ground')}</span></div>${soldNote('ground')}<p class="muted">Hauptentscheidung: an welchen Basen du selbst abfertigst. Synergie: Umsteigezeit −5 Minuten, du sparst die Gebühren fremder Abfertiger, bessere Flughafen-Bewertung. Risiko: Streik (häufiger bei knappem Personal).</p>`;
    h += `<div class="tablewrap"><table><tbody>${Object.keys(S.bases).map(c => { const X = B && B.bases[c]; return `<tr><td><span class="code">${c}</span> ${esc(G.AP[c].city)}</td><td>${X ? segBtns('gndstaff', c, X.staff, [[0, 'knapp'], [1, 'normal'], [2, 'grosszügig']]) : '<span class="muted">fremder Abfertiger</span>'}</td>
      <td>${X ? `<button class="btn small ghost" data-a="tx" data-k="gndClose" data-v="${c}">Schliessen</button>` : sg ? '' : `<button class="btn small" data-a="tx" data-k="gndOpen" data-v="${c}">Selbst abfertigen · ${money(Math.round(TX.gnd.open * G.gndW(c) / 1e5) * 1e5)}</button>`}</td></tr>`; }).join('')}</tbody></table></div>`;
    if (B) {
      const L = B.last || {};
      h += `<section class="kpis small">${kpi('Abfertigungen', fmt(L.turns || 0), '', 'pro Woche')}${kpi('Gespart', money(L.save || 0), 'good', 'gegenüber Fremdabfertiger')}${kpi('Fremde Airlines', money(L.ext || 0))}${kpi('Kosten', money(L.cost || 0))}</section>${L.strike ? '<p class="bad">Streik! Nur Notbetrieb.</p>' : ''}
        <p>Catering ${segBtns('gndcat', '', B.cat, Object.keys(TX.gnd.cat).map(k => [k, TX.gnd.cat[k].name]))}<small class="muted">«Frisch und regional» kostet $${TX.gnd.cat.plus.c} mehr pro Flug und hebt langsam deinen Ruf.</small></p>`;
      h += txContracts(B.ext.map(e => `${esc(e.who)}: ${e.n} Abfertigungen/Woche in ${esc(G.AP[e.base].city)} zu ${money(e.price)} · bis ${G.weekLabel(S, e.until)}`), B.offers.map(o => ({ id: o.id, t: `${esc(o.who)}: ${o.n} Abfertigungen pro Woche in ${esc(G.AP[o.base].city)}, <b>${money(o.price)}</b> pro Abfertigung (deine Kosten ca. ${money(TX.gnd.own * G.gndW(o.base))})`, r: o.round || 0 })), 'gndOffer', sg) + logList(B.log);
    }
    h += `</section>`;
    // Meilen
    const Y = V.loy, sy = S.konzern.subs.loyalty.sold;
    h += `<section class="card"><div class="cardhead"><h2>Meilen an Partner verkaufen</h2><span class="muted">${ownerLine('loyalty')}</span></div>${soldNote('loyalty')}<p class="muted">Hauptentscheidung: wie viele Meilen du an Banken und Partner verkaufst. Jede verkaufte Meile ist eine Schuld, bis sie eingelöst wird (rund 20 % verfallen). Notbremse: Prämien abwerten senkt die Schuld, ärgert aber die Mitglieder.</p>`;
    if (!Y) h += sy ? '' : `<div class="actions"><button class="btn" data-a="tx" data-k="loyStart" ${S.ffp && S.ffp.on ? '' : 'disabled'}>Partnergeschäft starten</button></div>${S.ffp && S.ffp.on ? '' : '<p class="muted">Braucht ein laufendes Vielfliegerprogramm (Marketing).</p>'}`;
    else {
      const L = Y.last || {};
      h += `<section class="kpis small">${kpi('Verkauft', fmt(L.k || 0) + 'k', '', 'Meilen pro Woche')}${kpi('Erlös', money(L.rev || 0))}${kpi('Einlösungen', money(L.redeem || 0), '', 'Kosten pro Woche')}${kpi('Meilenschuld', money(L.liab || 0), 'warn', 'in der Bilanz')}</section>
        <div class="actions"><button class="btn small ghost" data-a="tx" data-k="loyDevalue" ${sy ? 'disabled' : ''}>Prämien abwerten (Schuld −15 %, 26 Wochen weniger attraktiv)</button></div>`;
      h += txContracts(Y.banks.map(b => `${esc(b.who)}: ${fmt(b.k)}k Meilen pro Woche zu $${b.price}/1000 · bis ${G.weekLabel(S, b.until)}`), Y.offers.map(o => ({ id: o.id, t: `${esc(o.who)} kauft ${fmt(o.k)}k Meilen pro Woche für ${o.weeks / 52} Jahre, <b>$${o.price} pro 1000</b> (Einlösung kostet ca. $7,50)`, r: o.round || 0 })), 'loyOffer', sy) + logList(Y.log);
    }
    return h + `</section>`;
  }
  function txContracts(run, offers, act, sold) {
    let h = `<h3>Verträge</h3>${run.length ? `<ul class="log">${run.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="muted">Keine.</p>'}`;
    h += `<h3>Angebote</h3>${offers.length ? offers.map(o => `<div class="card"><p>${o.t}</p>${sold ? '' : `<div class="actions"><button class="btn small primary" data-a="tx" data-k="${act}" data-i="${o.id}" data-v="ja">Annehmen</button>${o.r < 2 ? `<button class="btn small" data-a="tx" data-k="${act}" data-i="${o.id}" data-v="feilschen">Nachverhandeln (Runde ${o.r + 1} von 2)</button>` : ''}<button class="btn small ghost" data-a="tx" data-k="${act}" data-i="${o.id}" data-v="nein">Ablehnen</button></div>`}</div>`).join('') : '<p class="muted">Gerade keine. Partner melden sich alle paar Wochen.</p>'}`;
    return h;
  }

  // ================= Sitz & Regeln =================
  function vSitz() {
    const V = G.sitzView(S), st = V.st, S0 = V.S0;
    let h = `<div class="bar"><h1>Sitz & Regeln</h1><span class="muted">Konzernsitz, Steuern, Schwierigkeit, Auto-Manager, Anfragen</span></div>`;
    // Übernahme-Angebote
    const open = V.cards.filter(c => c.state === 'open' || c.state === 'def');
    if (open.length) h += `<section class="card"><h2 class="bad">Feindliche Übernahme</h2>${open.map(R => `<div class="card"><p>${esc(R.m)}</p>${R.state === 'open' ? `<p class="muted">Ohne Abwehr gelingt sie in etwa 2 von 3 Fällen. Entscheidung bis ${G.weekLabel(S, R.until)}.</p><div class="actions">
      <button class="btn small primary" data-a="hb" data-i="${R.id}" data-v="ritter">Ankeraktionär holen (${money(R.val * 0.02)}, sehr sicher)</button><button class="btn small" data-a="hb" data-i="${R.id}" data-v="rueckkauf">Aktien zurückkaufen (${money(R.val * 0.05)})</button>${R.target !== 'holding' ? `<button class="btn small" data-a="hb" data-i="${R.id}" data-v="annehmen">Annehmen (Tochter verkaufen, +${Math.round(R.prem * 100)} %)</button>` : ''}<button class="btn small ghost" data-a="hb" data-i="${R.id}" data-v="nichts">Abwarten</button></div>` : `<p class="muted">Entschieden: ${{ rueckkauf: 'Aktienrückkauf', ritter: 'Ankeraktionär', annehmen: 'Annehmen' }[R.def] || 'Abwarten'}. Ergebnis ${G.weekLabel(S, R.until)}.</p>`}</div>`).join('')}</section>`;
    // Sitz
    h += `<section class="card"><h2>Konzernsitz: ${esc(V.seat.name)}</h2><p>${esc(V.seat.info)} <b>${esc(V.seat.perk)}</b></p>
      ${S0.move ? `<p class="warn">Umzug nach ${esc(V.SEATS[S0.move.to].name)} läuft, fertig ${G.weekLabel(S, S0.move.ready)}.</p>` : ''}
      <section class="kpis small">${kpi('Gewinnsteuer', st.tax === 'on' ? (Math.round(V.seat.tax * 1000) / 10).toString().replace('.', ',') + ' %' : 'aus')}${kpi('Bezahlt', money(S0.paid), '', 'seit Beginn')}${kpi('Quartal bisher', money(S0.q), '', 'steuerbarer Gewinn')}</section>
      ${S0.hist.length > 1 ? `<h3>Steuern pro Quartal</h3>${bars(S0.hist.map(x => x.tax), { h: 60, label: 'Steuern' })}` : ''}
      <div class="tablewrap"><table><thead><tr><th>Sitz</th><th>Steuer</th><th>Besonderheit</th><th></th></tr></thead><tbody>${Object.keys(V.SEATS).map(c => { const X = V.SEATS[c]; return `<tr class="${c === S0.code ? 'pick' : ''}"><td><b>${esc(X.name)}</b><br><small>${esc(X.info)}</small></td><td class="num">${(Math.round(X.tax * 1000) / 10).toString().replace('.', ',')} %</td><td><small>${esc(X.perk)}</small></td>
        <td>${c === S0.code ? '<span class="chip good">hier</span>' : `<button class="btn small ${confirmKey === 'seat' + c ? 'danger' : ''}" data-a="seatmove" data-v="${c}" ${S0.move ? 'disabled' : ''}>${confirmKey === 'seat' + c ? 'Wirklich umziehen?' : `Umziehen · ${money(V.move.cost)}, ${V.move.weeks} Wo.`}</button>`}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    // Einstellungen
    h += `<section class="card"><h2>Einstellungen</h2>
      <p><b>Schwierigkeit</b> ${segBtns('szset', 'diff', st.diff || 'entspannt', Object.keys(V.DIFF).map(k => [k, V.DIFF[k].name]))}<small class="muted">Wirkt auf Zwischenfälle in den Töchtern, vorzeitige Rückgaben von Leasing-Mietern und feindliche Übernahmen. Einen Konkurs gibt es nie.</small></p>
      <p><b>Steuern</b> ${segBtns('szset', 'tax', st.tax || 'off', [['on', 'an'], ['off', 'aus']])}<small class="muted">Gewinnsteuer des Konzernsitzes, abgerechnet jedes Quartal.</small></p>
      <p><b>Regeln</b> ${segBtns('szset', 'rules', st.rules || 'on', [['on', 'an'], ['off', 'aus']])}<small class="muted">Eigentumsgrenzen für Flughäfen (49 % am Golf und in Nordamerika) und Lohnunterschiede der Sitze.</small></p>
      <p><b>Feindliche Übernahmen</b> ${segBtns('szset', 'hostile', st.hostile || 'on', [['on', 'möglich'], ['off', 'aus']])}<small class="muted">Nur wenn deine Holding oder eine Tochter an der Börse ist.</small></p>
      <p><b>Zufallsereignisse</b> ${segBtns('crisisset', '', st.crises || 'rare', [['off', 'Aus'], ['rare', 'Selten'], ['real', 'Realistisch']])}</p>
      <h3>Anfragen (Gruppen, Firmen, Pilger)</h3><p>Häufigkeit ${segBtns('szset', 'req', st.req || 'normal', Object.keys(V.REQF).map(k => [k, k[0].toUpperCase() + k.slice(1)]))}</p>
      <p>Anfragen-Manager ${segBtns('szset', 'reqAuto', !!st.reqAuto, [[true, 'an ($2,5k/Woche)'], [false, 'aus']])}<small class="muted">Beantwortet Anfragen und Gegenangebote selbst.</small></p>
      <p>Linie ${segBtns('szset', 'reqLine', st.reqLine || 'normal', Object.keys(V.REQLINE).map(k => [k, V.REQLINE[k].name]))}<small class="muted">Grosszügig: tiefe Preise, viele Zusagen. Hart: hohe Preise, lehnt Gegenangebote ab.</small></p></section>`;
    // Auto-Manager
    const K = S.konzern;
    h += `<section class="card"><h2>Auto-Manager</h2><p class="muted">Ein Chef führt seine Tochter. Mit Auto-Manager «an» entscheidet er auch Angebote, Preise und Ausbauten selbst; «aus» heisst: er meldet nur, du entscheidest.</p><div class="tablewrap"><table><tbody>
      ${Object.keys(K.subs).filter(k => k !== 'airline').map(k => { const t = K.subs[k]; return `<tr><td><a href="#" data-a="sub" data-k="${k}">${esc(t.name)}</a><br><small>${esc(G.SUBS[k].kind)}</small></td><td>${t.sold ? 'verkauft' : t.chef ? `${esc(t.chef.name)} ${'★'.repeat(t.chef.stars)}` : '<span class="muted">kein Chef</span>'}</td>
        <td>${t.chef && !t.sold ? segBtns('kzauto', k, t.auto !== false, [[true, 'an'], [false, 'aus']]) : ''}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    return h;
  }

  // ---------- Klicks ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !S) return;
    const d = el.dataset;
    const conf = (key, fn) => { if (confirmKey !== key) { confirmKey = key; render(); return; } confirmKey = null; result(fn()); };
    switch (d.a) {
      case 'aosel': aoSel = d.v; render(); break;
      case 'aoq': aoQ = ($('#aoq') || {}).value || ''; render(); break;
      case 'aobuy': result(G.ao.buy(S, d.c, +d.v)); aoSel = d.c; break;
      case 'aosell': conf('aosell' + d.c, () => G.ao.sell(S, d.c)); break;
      case 'aofee': result(G.ao.fee(S, d.c, d.k, +d.v)); break;
      case 'aosvc': result(G.ao.svc(S, d.c, +d.v)); break;
      case 'aoinc': result(G.ao.inc(S, d.c, +d.v)); break;
      case 'aomkt': result(G.ao.mkt(S, d.c, +d.v)); break;
      case 'aobuild': result(G.ao.build(S, d.c, d.g, d.k)); break;
      case 'aocard': result(G.ao.card(S, +d.i, d.v)); break;
      case 'htsel': e.preventDefault(); htSel = htSel === +d.v ? null : +d.v; render(); break;
      case 'httake': result(G.ht.take(S, +d.i)); break;
      case 'htb': htB[d.k] = d.k === 'size' ? +d.v : d.v; render(); break;
      case 'htbuild': result(G.ht.build(S, htB.seg, htB.city, htB.size)); break;
      case 'htset': result(G.ht.set(S, +d.i, d.k, d.v)); break;
      case 'htreno': result(G.ht.reno(S, +d.i)); break;
      case 'htsell': conf('htsell' + d.i, () => G.ht.sell(S, +d.i)); break;
      case 'tx': { const f = G.tx[d.k]; if (!f) break; const a = d.i != null ? +d.i : d.v; result(d.i != null && d.v ? f(S, +d.i, d.v) : f(S, a)); break; }
      case 'lsgorder': result(G.tx.lsgOrder(S, lsgType, +d.v)); break;
      case 'gndstaff': result(G.tx.gndSet(S, 'staff', d.k, +d.v)); break;
      case 'gndcat': result(G.tx.gndSet(S, 'cat', null, d.v)); break;
      case 'seatmove': conf('seat' + d.v, () => G.sz.move(S, d.v)); break;
      case 'szset': result(G.sz.set(S, d.k, d.k === 'reqAuto' ? d.v === 'true' : d.v)); break;
      case 'kzauto': result(G.sz.auto(S, d.k, d.v === 'true')); if (sheetFn) $('#sheetbody').innerHTML = sheetFn(); break;
      case 'hb': result(G.sz.hb(S, +d.i, d.v)); break;
      case 'newholding': {
        if (confirmKey !== 'newh') { confirmKey = 'newh'; render(); break; }
        const name = (($('#newname') || {}).value || '').trim() || 'Alpine Sky';
        S = G.newGame(name, { holding: true }); confirmKey = null; view = 'konzern'; save(); render(); toast('Neuer Konzern mit leerer Holding');
        break;
      }
    }
  });
  document.addEventListener('change', e => {
    if (!S) return;
    if (e.target.id === 'htcity') { htB.city = e.target.value; render(); }
    if (e.target.id === 'lsgtype') { lsgType = e.target.value; render(); }
  });
