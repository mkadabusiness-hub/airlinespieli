// Airlinespieli – Oberfläche Phase 5a: Vertrieb (Kanäle der Airline) und Reiseportal (OTA, Hotels)
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  const vtP = (x, d) => (x * 100).toFixed(d == null ? 1 : d).replace('.', ',') + ' %';
  const CH_NAME = { direct: 'Direkt (Website, App)', portal: 'Eigenes Reiseportal', ota: 'Fremde Reiseportale', gds: 'GDS und Reisebüros', corp: 'Firmenkunden' };
  const vtSeg = (k, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="vtset" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;

  function vVertrieb() {
    const V = G.vtView(S), v = S.vt, VT = G.VT;
    let h = `<div class="bar"><h1>Vertrieb</h1><span class="muted">Über welche Kanäle deine Tickets verkauft werden</span></div>
      <section class="card"><div class="cardhead"><h2>Deine Kanäle</h2><span class="price num">${vtP(V.rate, 2)}<small> vom Umsatz</small></span></div>
      <div class="tablewrap"><table><thead><tr><th>Kanal</th><th>Anteil Umsatz</th><th>Kosten</th><th>letzte Woche</th></tr></thead><tbody>
      ${V.rows.filter(r => r.share > 0.0005 || r.k !== 'portal').map(r => `<tr><td>${CH_NAME[r.k]}</td><td class="num">${vtP(r.share, 0)}</td><td class="num">${vtP(r.cost, 1)}</td><td class="num">${money(r.amount)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted">Standard ist ${vtP(0.04, 0)} vom Umsatz. Fremde Portale (Provision) und GDS (Buchungsgebühr) sind teuer, der Direktverkauf ist billig.${V.sh.lost > 0.001 ? ` <b class="bad">${vtP(V.sh.lost, 0)} deiner bisherigen Buchungen erreichst du über keinen Kanal mehr</b> – das zeigt der Nachfrage-Trichter als «Vertrieb».` : ''}</p>
      <p class="lever"><b>Wirkt auf:</b> Zeile «Vertrieb (Kanäle)» in der Erfolgsrechnung und im Nachfrage-Trichter jeder Route der Grund «Vertrieb: Kanäle, App und Reiseportal».</p></section>
      <div class="grid2">
      <section class="card"><h2>App und Website</h2>${vtSeg('app', VT.app.map((a, i) => [i, a.name.split(' ')[0] + (a.cost ? ' · ' + money(a.cost) : '')]), v.app)}
        <p class="muted">${esc(VT.app[v.app].name)}. Jede Stufe holt ${vtP(0.05, 0)} des Umsatzes von Portalen und Reisebüros in den billigen Direktverkauf und macht Buchen für Ferien- und Economy-Gäste etwas angenehmer. Nachteil: feste Kosten pro Woche.</p></section>
      <section class="card"><h2>GDS und Reisebüros</h2>${vtSeg('gds', Object.keys(VT.gds).map(k => [k, VT.gds[k].name]), v.gds)}<p class="muted">${esc(VT.gds[v.gds].info)}</p></section>
      <section class="card"><h2>Fremde Reiseportale</h2>${vtSeg('ota', Object.keys(VT.ota).map(k => [k, VT.ota[k].name]), v.ota)}<p class="muted">${esc(VT.ota[v.ota].info)}${S.portal && S.portal.on ? ' Dein eigenes Portal fängt einen Teil davon auf.' : ''}</p></section>
      <section class="card"><h2>Firmenkunden</h2>${vtSeg('corp', VT.corp.map(c => [c, c ? `${vtP(c, 0)} Rabatt` : 'Kein Rabatt']), v.corp)}
        <p class="muted">Firmenverträge mit Rabatt auf Business und First: mehr Geschäftsreisende wählen dich (im Trichter sichtbar), aber der Rabatt kostet auf allen Firmenbuchungen.</p></section></div>
      <section class="card"><h2>Eigenes Reiseportal</h2><p class="muted">${S.portal && S.portal.on ? 'Dein Portal verkauft deine Flüge billig (1,5 % statt 6 % Provision) und kann sie bevorzugt anzeigen.' : 'Ein eigenes Online-Reisebüro verkauft deine und fremde Flüge sowie Hotels – eine neue Konzern-Tochter.'}</p>
        <div class="actions"><button class="btn" data-a="go" data-v="portal">Zum Reiseportal</button></div></section>`;
    return h;
  }

  function vPortal() {
    const P = S.portal, PT = G.PT;
    if (!P || !P.on) {
      return `<div class="bar"><h1>Reiseportal</h1><span class="muted">Dein eigenes Online-Reisebüro</span></div>
        <section class="card"><h2>Reiseportal gründen</h2>
        <p>Ein Portal wie die grossen Online-Reisebüros: Es verkauft deine Flüge, Flüge der Konkurrenz (gegen Provision) und Hotels. Es wird eine eigene Konzern-Tochter mit eigener Erfolgsrechnung.</p>
        <ul class="tips"><li>Besucher kommen über bezahlte Suchanzeigen (Klickpreis) und über die Bekanntheit, die langsam wächst.</li><li>Bewertungen hängen vom Kundenservice ab und bestimmen, wie viele Besucher buchen.</li>
        <li>Zeigst du deine eigenen Flüge bevorzugt, hilft das der Airline – aber Kunden merken es, Bewertungen und Provisionen sinken.</li><li>Hotels sind das grosse Geschäft: als Agentur, Händler oder mit festen Kontingenten.</li>
        <li>Erst nach 1–2 Jahren Aufbau richtig profitabel.</li></ul>
        <label class="field"><span>Name</span><input id="ptlname" type="text" maxlength="30" value="${esc(String(S.name).split(' ')[0])} Reisen"></label>
        <div class="actions"><button class="btn primary" data-a="vtfound">Gründen · ${money(PT.setup)}, ${PT.weeks} Wochen Aufbau</button></div></section>`;
    }
    const name = S.konzern.subs.portal.name;
    if (S.week < P.ready) return `<div class="bar"><h1>${esc(name)}</h1></div><section class="card"><p>Im Aufbau. Online ab <b>${G.weekLabel(S, P.ready)}</b>. Die Einstellungen kannst du schon jetzt vorbereiten, sobald es online ist.</p></section>`;
    const L = P.last || {}, H = P.hotel, war = P.rival.war > S.week, B = PT.bias;
    const stars = '★'.repeat(Math.round(P.rev)) + '☆'.repeat(5 - Math.round(P.rev));
    let h = `<div class="bar"><h1>${esc(name)}</h1><button class="btn small ghost" data-a="sub" data-k="portal">Tochter</button></div>
      <section class="kpis">${kpi('Besucher pro Woche', fmt(L.V || 0), '', `${fmt(L.organic || 0)} über Bekanntheit, ${fmt(L.paid || 0)} über Anzeigen`)}${kpi('Buchungen', fmt(L.bk || 0), '', `${vtP(L.conv || 0, 2)} der Besucher · ${fmt(L.bOwn || 0)} deine Airline`)}
      ${kpi('Bewertungen', P.rev.toFixed(1).replace('.', ',') + ' ' + stars, P.rev >= 3.8 ? 'good' : P.rev < 3 ? 'bad' : '', `Bekanntheit ${vtP(P.aw, 0)}`)}${kpi('Ergebnis letzte Woche', money(L.profit || 0), (L.profit || 0) >= 0 ? 'good' : 'bad', `Umsatz ${money(L.rev || 0)}`)}</section>
      <section class="card"><h2>Ergebnis pro Woche</h2>${bars(P.hist.map(x => x.profit))}
        <dl class="facts"><dt>Provisionen fremde Flüge</dt><dd class="num">${money(L.commRev || 0)}</dd><dt>Servicegebühren</dt><dd class="num">${money(L.feeRev || 0)}</dd><dt>Hotels</dt><dd class="num">${money(L.hotelRev || 0)}</dd>
        <dt>Suchanzeigen</dt><dd class="num">−${money(L.mkt || 0)}</dd><dt>Technik</dt><dd class="num">−${money(L.tech || 0)}</dd><dt>Kundenservice</dt><dd class="num">−${money(L.svcCost || 0)}</dd>${L.hotelCost ? `<dt>Hotel-Kontingente</dt><dd class="num">−${money(L.hotelCost)}</dd>` : ''}</dl></section>
      <div class="grid2">
      <section class="card"><h2>Suchanzeigen und Metasuche</h2>${vtSeg('p-mkt', PT.mkts.map(m => [m, money(m)]), P.mkt)}
        <p class="muted">Klickpreis heute $${(L.cpc || 0).toFixed(2)}. Mehr Budget bringt mehr Besucher, aber jeder Klick wird teurer. Anzeigen bauen auch die Bekanntheit auf – und Bekanntheit bringt Besucher gratis.</p></section>
      <section class="card"><h2>Gebühr und Kundenservice</h2>${vtSeg('p-fee', PT.fees.map(f => [f, `$${f}`]), P.fee)}${vtSeg('p-svc', PT.svc.map((x, i) => [i, `${x.name} · ${money(x.cost)}`]), P.svc)}
        <p class="muted">Jeder Dollar Servicegebühr ist Gewinn, senkt aber die Buchungsquote. Guter Service hebt die Bewertungen langsam – und gute Bewertungen bringen mehr Buchungen und Bekanntheit.</p></section>
      <section class="card"><h2>Ranking: eigene Flüge bevorzugen?</h2>${vtSeg('p-bias', Object.keys(B).map(k => [k, B[k].name.split(' (')[0]]), P.bias)}
        <p class="muted">${esc(B[P.bias].name)}. Fremde Flüge bringen dir $${PT.comm} Provision pro Buchung. Bevorzugst du deine Airline, bucht das Portal mehr eigene Flüge (Schub im Nachfrage-Trichter, billiger Vertrieb), verdient aber weniger und die Kunden merken es: Bewertungen und Buchungsquote sinken.</p>
        <p>Deine Airline bekommt ${vtP(G.vtShares(S).portal, 1)} ihres Umsatzes über das Portal${P.push ? `, dazu Schub +${(P.push * 100).toFixed(1).replace('.', ',')} Nutzenpunkte für Economy` : ''}.</p></section>
      <section class="card"><h2>Konkurrenz: ${esc(P.rival.name)}</h2><p class="${war ? 'bad' : 'muted'}">${war ? `Preiskrieg bis ${G.weekLabel(S, P.rival.war)}: keine Gebühren bei ${esc(P.rival.name)}, Klicks 30 % teurer. Ohne eigene Gebühr verlierst du kaum Buchungen.` : 'Im Moment ruhig. Ein Preiskrieg kann jederzeit kommen.'}</p></section></div>
      <section class="card"><h2>Hotels</h2>${vtSeg('p-model', Object.keys(PT.hotel).map(k => [k, PT.hotel[k].name]), H.model)}
        <p class="muted">${esc(PT.hotel[H.model].info)} Letzte Woche ${fmt(L.hotelBk || 0)} Hotelbuchungen, Hotelerlös ${money(L.hotelRev || 0)}.</p>
        ${vtSeg('p-pkg', [[0, 'Einzeln buchen'], [1, 'Dynamische Pakete']], P.pkg ? 1 : 0)}<p class="muted">Pakete bündeln Flug, Hotel, Transfer und Ausflug zu einem Preis: mehr Hotelbuchungen, $22 Marge für Transfer und Ausflug, und der Kunde sieht den Hotelpreis nicht (Händler-Aufschlag fällt weniger auf). Nachteil: etwas kompliziertere Buchung (−2 % Buchungsquote).${L.pkgRev ? ` Letzte Woche ${money(L.pkgRev)} aus Paketen.` : ''}</p>
        ${H.model === 'haendler' ? vtSeg('p-markup', [[0.15, 'Aufschlag 15 %'], [0.25, '25 %'], [0.35, '35 %']], H.markup) : ''}
        ${H.model === 'kontingent' ? `<p>Nachfrage letzte Woche etwa <b>${fmt(Math.round((L.hotelBk || 0) * PT.nights))}</b> Zimmernächte, dein Kontingent <b>${fmt(H.allot)}</b>${L.empty ? `, davon <b class="bad">${fmt(Math.round(L.empty))} leer</b>` : ''}. Im Sommer ist die Nachfrage höher, im Winter tiefer.</p>
          <label class="field"><span>Kontingent pro Woche (Zimmernächte)</span><input id="ptlallot" type="number" min="0" step="500" value="${H.allot}"></label><div class="actions"><button class="btn" data-a="vtallot">Kontingent festlegen</button></div>` : ''}
        <h3>Hotelpartner</h3><div class="tablewrap"><table><thead><tr><th>Partner</th><th>Provision</th><th>Nettorabatt</th><th>Beziehung</th><th></th></tr></thead><tbody>
        ${P.partners.map((p, i) => { const gone = p.gone > S.week, angry = p.angry > S.week; return `<tr${gone ? ' class="muted"' : ''}><td>${esc(p.name)}${gone ? '<br><small class="bad">ausgestiegen bis ' + G.weekLabel(S, p.gone) + '</small>' : angry ? '<br><small class="bad">verärgert</small>' : ''}</td><td class="num">${vtP(p.comm)}</td><td class="num">${vtP(p.disc)}</td><td>${meter(p.rel, 1, p.rel < 0.3 ? 'bad' : 'good')}</td><td><button class="btn small" data-a="vthaggle" data-i="${i}" ${gone || angry ? 'disabled' : ''}>Nachverhandeln</button></td></tr>`; }).join('')}
        </tbody></table></div>
        <p class="muted">Bessere Bedingungen gelingen eher mit viel Volumen und guter Beziehung. Scheitert es, ist der Partner verärgert (halb so viele Zimmer) oder steigt ganz aus.</p></section>`;
    return h;
  }

  // ---------- Reiseveranstalter (Phase 5b) ----------
  const ppT = x => '$' + fmt(Math.round(x));
  function trOpts() {
    const out = [], seen = new Set();
    for (const b of Object.keys(S.bases)) {
      for (const r of S.routes) { const d = r.a === b ? r.b : r.b === b ? r.a : null; if (d && !seen.has(b + d)) { seen.add(b + d); out.push([b, d, 'eigen']); } }
      for (const d of G.TO.charter) if (AP[d] && d !== b && !seen.has(b + d + 'c')) { seen.add(b + d + 'c'); out.push([b, d, 'charter']); }
    }
    for (const r of S.routes) for (const [o, d] of [[r.b, r.a]]) if (!S.bases[o] && !seen.has(o + d)) { seen.add(o + d); out.push([o, d, 'eigen']); }
    return out;
  }
  function catTable(key, C, edit) {
    if (!C || !C.products.length) return '<p class="empty">Noch keine Produkte.</p>';
    return `<div class="tablewrap"><table><thead><tr><th>Reise</th><th>Transport</th><th>Plätze/Woche</th><th>Preis p.P.</th><th>letzte Woche</th><th></th></tr></thead><tbody>
      ${C.products.map(p => { const L = p.last; return `<tr><td><b>${p.o} → ${p.d}</b><br><small>${esc(AP[p.d].city)} · ${G.TO.cats[p.cat].name} · Marge ${vtP(p.margin, 0)}</small></td><td>${p.via === 'eigen' ? 'eigene Flüge' : 'Charterkette'}</td><td class="num">${fmt(p.places)}</td><td class="num">${ppT(G.pricePP(S, p))}</td>
        <td class="num">${L ? `${fmt(Math.round(L.sold))} verkauft${L.lm >= 1 ? ` + ${fmt(Math.round(L.lm))} Last-Minute` : ''}${L.empty >= 1 ? `, <span class="bad">${fmt(Math.round(L.empty))} leer</span>` : ''}<br><b class="${L.profit >= 0 ? 'good' : 'bad'}">${money(L.profit)}</b>` : '–'}</td>
        <td>${edit ? `<button class="btn small ghost" data-a="trdel" data-k="${key}" data-i="${p.id}">Entfernen</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function cardBlock(c) {
    if (c.kind === 'dis') return `<div class="card"><h3>Störung</h3><p>${esc(c.m)}</p>${c.state === 'open' ? `<div class="actions"><button class="btn primary" data-a="trdis" data-i="${c.id}" data-v="1">Grosszügig · ${money(c.costHigh)}</button><button class="btn ghost" data-a="trdis" data-i="${c.id}" data-v="0">Nur gesetzlich · ${money(c.costLow)}</button></div><p class="muted">Grosszügig: Bewertungen von Veranstalter und Portal steigen. Gesetzlich: billiger, aber verärgerte Kunden. Ohne Entscheid gilt «gesetzlich».</p>` : `<p class="muted">${c.state === 'gen' ? 'Grosszügig gelöst.' : 'Nach Gesetz gelöst.'}</p>`}</div>`;
    const D = G.REQ[c.type], st = { open: 'offen', offered: 'Angebot gesendet', counter: 'Gegenangebot', won: 'gewonnen', lost: 'verloren', done: 'durchgeführt' }[c.state];
    let h = `<div class="card"><div class="cardhead"><h3>${esc(D.name)}</h3><span class="muted">${st}${c.state === 'open' || c.state === 'counter' ? ' · Antwort bis ' + G.weekLabel(S, c.until) : ''}</span></div><p>${esc(c.m)}</p>`;
    if (c.type === 'firma') {
      if (c.state === 'open') h += `<p class="muted">Rabatt auf Business für ${c.n} Tickets pro Woche, 52 Wochen. Je näher an der Forderung, desto eher sagen sie zu.</p><div class="actions">${[0.05, 0.08, 0.1, 0.12, 0.15].map(x => `<button class="btn small" data-a="troffer" data-i="${c.id}" data-v="${x}">${vtP(x, 0)} bieten</button>`).join('')}</div>`;
      if (c.state === 'counter') h += `<p>Sie bieten an: <b>${vtP(c.counter, 0)}</b> Rabatt.</p><div class="actions"><button class="btn primary" data-a="trcounter" data-i="${c.id}" data-v="1">Annehmen</button><button class="btn ghost" data-a="trcounter" data-i="${c.id}" data-v="0">Ablehnen</button></div>`;
      return h + '</div>';
    }
    if (c.state === 'open') {
      const cat = (draft.trCat || {})[c.id] || c.pref, cost = G.reqCost(S, c, cat);
      h += `<div class="seg">${[3, 4, 5].map(k => `<button data-a="trcat" data-i="${c.id}" data-v="${k}" aria-pressed="${k === cat}">${G.TO.cats[k].name} · Kosten ${ppT(G.reqCost(S, c, k).pp)}</button>`).join('')}</div>
        <p class="muted">Kosten pro Person ${ppT(cost.pp)} (${cost.via === 'eigen' ? 'eigene Flüge' : 'Charter, keine eigene Route'}). Gewünscht ${G.TO.cats[c.pref].name}. Über dem Budget sinkt die Zusage-Chance schnell.</p>
        <div class="actions">${[1.1, 1.2, 1.3, 1.45].map(m => `<button class="btn small" data-a="troffer" data-i="${c.id}" data-v="${Math.round(cost.pp * m / 10) * 10}" data-c="${cat}">${ppT(Math.round(cost.pp * m / 10) * 10)} (+${Math.round((m - 1) * 100)} %)</button>`).join('')}</div>`;
    }
    if (c.state === 'counter') h += `<p>Gegenangebot: <b>${ppT(c.counter)}</b> pro Person.</p><div class="actions"><button class="btn primary" data-a="trcounter" data-i="${c.id}" data-v="1">Annehmen</button><button class="btn ghost" data-a="trcounter" data-i="${c.id}" data-v="0">Ablehnen</button></div>`;
    if (c.state === 'won') h += `<p class="good">Reise ${G.weekLabel(S, c.travel)} zu ${ppT(c.offer.price)} pro Person.</p>`;
    return h + '</div>';
  }
  function vTour() {
    const V = G.tourView(S), T = V.T, opts = trOpts();
    const key = draft.trKey || (V.curEdit ? V.nx.key : V.cur.key);
    let h = `<div class="bar"><h1>Reiseveranstalter</h1><button class="btn small${T.on ? ' primary' : ''}" data-a="tour">${T.on ? 'Aktiv' : 'Einschalten'}</button></div>`;
    h += `<section class="card"><h2>Kundensegmente</h2><p class="muted">Jedes Segment reist zu anderen Zeiten. Der Index zeigt die Reiselust heute (1 = normal), der Verlauf die nächsten 26 Wochen.</p>
      <div class="tablewrap"><table><tbody>${Object.keys(G.SEG).map(k => { const now = G.segIdx(k, S.week), nx = Array.from({ length: 26 }, (_, i) => G.segIdx(k, S.week + i)); return `<tr><td>${esc(G.SEG[k].name)}</td><td>${meter(now, 3, now >= 1.3 ? 'good' : now < 0.6 ? 'bad' : 'warn')} ${now.toFixed(1).replace('.', ',')}</td><td>${spark(nx)}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    if (!T.on) return h + `<section class="card"><p>Schalte den Reiseveranstalter ein (Knopf oben). Dann druckst du Kataloge pro Saison, nimmst Gruppen-Anfragen an und lieferst Pauschalreisen auf deinen Strecken.</p></section>` + cardsSection();
    h += `<section class="card"><div class="cardhead"><h2>Katalog ${esc(V.cur.name)}</h2><span class="muted">läuft bis ${G.weekLabel(S, V.cur.end)}</span></div>
      ${V.curCat && V.curCat.sonder ? '<p class="muted">Sonderkatalog: Produkte starten in der nächsten Woche.</p>' : ''}${catTable(V.cur.key, V.curCat, !V.curEdit)}
      ${V.curEdit ? `<p class="muted">${esc(V.curEdit)}</p>` : ''}</section>
      <section class="card"><div class="cardhead"><h2>Katalog ${esc(V.nx.name)}</h2><span class="muted">${V.nxEdit ? 'gedruckt' : `Druck ${G.weekLabel(S, V.nx.publish)}`}</span></div>
      ${catTable(V.nx.key, V.nxCat, !V.nxEdit)}${V.nxEdit ? `<p class="muted">${esc(V.nxEdit)}</p>` : ''}</section>
      <section class="card"><h2>Produkt hinzufügen</h2>
      <p class="muted">Ein Produkt ist Flug + Hotel + Transfer. Die Hotelzimmer kaufst du fest pro Woche (leere zahlst du), bei einer Charterkette auch die Sitze. Auf eigenen Strecken zahlst du nur die belegten Sitze. Preise sind ab Druck fix für die ganze Saison.</p>
      <div class="seg">${[[V.cur.key, V.cur.name], [V.nx.key, V.nx.name]].map(([k, n]) => `<button data-a="trkey" data-v="${k}" aria-pressed="${k === key}">${esc(n)}</button>`).join('')}</div>
      <div class="frow"><label class="field"><span>Reise</span><select id="trprod">${opts.map(([o, d, via]) => `<option value="${o}|${d}|${via}">${o} → ${d} ${esc(AP[d].city)} (${via === 'eigen' ? 'eigene Flüge' : 'Charter'})</option>`).join('')}</select></label>
      <label class="field"><span>Plätze pro Woche</span><input id="trplaces" type="number" min="20" max="${G.TO.placesMax}" step="10" value="100"></label>
      <label class="field"><span>Hotel</span><select id="trcat"><option value="3">3★</option><option value="4" selected>4★</option><option value="5">5★</option></select></label>
      <label class="field"><span>Marge</span><select id="trmargin"><option value="0.1">10 %</option><option value="0.2" selected>20 %</option><option value="0.3">30 %</option></select></label></div>
      <div class="actions"><button class="btn primary" data-a="tradd">In den Katalog</button></div></section>
      <section class="card"><h2>Last-Minute und Absicherung</h2>
      <div class="seg"><button data-a="trlm" data-v="0" aria-pressed="${!T.lm}">Kein Last-Minute</button><button data-a="trlm" data-v="1" aria-pressed="${T.lm}">Last-Minute (−30 %)</button></div>
      <p class="muted">Last-Minute verkauft leere Plätze kurz vor Abreise billiger. Nachteil: Kunden gewöhnen sich daran und warten (heute ${vtP(T.habit, 0)} weniger Buchungen zum vollen Preis).</p>
      <div class="seg">${Object.keys(G.TO.guard).map(k => `<button data-a="trguard" data-v="${k}" aria-pressed="${T.guard === k}">${G.TO.guard[k].name} · ${vtP(G.TO.guard[k].rate, 1)}</button>`).join('')}</div>
      <p class="muted">Pauschalreisen müssen gegen Ausfälle abgesichert sein. Das Minimum ist billig, aber fällt ein Hotelpartner aus, zahlst du die neuen Zimmer selbst. Die volle Versicherung übernimmt 80 %. Bewertungen ${T.q.toFixed(1).replace('.', ',')} von 5.</p></section>`;
    if (T.last) h += `<section class="card"><h2>Letzte Woche</h2><p>${fmt(Math.round(T.last.guests))} Gäste, Umsatz ${money(T.last.rev)}, Ergebnis <b class="${T.last.rev - T.last.cost >= 0 ? 'good' : 'bad'}">${money(T.last.rev - T.last.cost)}</b> (zusätzlich zu den Pauschalreisen auf deinen Flügen).</p></section>`;
    return h + cardsSection();
  }
  function cardsSection() {
    const L = (S.cards || []).filter(c => c.state !== 'done'), deals = S.corpDeals || [];
    return `<section class="card"><h2>Anfragen und Störungen</h2>${L.length ? L.slice().reverse().map(cardBlock).join('') : '<p class="empty">Keine offenen Anfragen. Sie kommen, wenn Veranstalter oder Reiseportal aktiv sind.</p>'}
      ${deals.length ? `<h3>Firmenverträge</h3><ul class="log">${deals.map(d => `<li>${esc(d.who)}: ${d.n} Business-Tickets/Woche ${d.o}–${d.d}, ${vtP(d.reb, 0)} Rabatt, bis ${G.weekLabel(S, d.until)}</li>`).join('')}</ul>` : ''}</section>`;
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !S) return;
    const a = el.dataset.a;
    switch (a) {
      case 'vtset': {
        const k = el.dataset.k, v = el.dataset.v;
        if (k.startsWith('p-')) result(G.vt.portal(S, k.slice(2), v));
        else result(G.vt.set(S, k, v));
        break;
      }
      case 'vtfound': result(G.vt.found(S, $('#ptlname').value)); break;
      case 'vtallot': result(G.vt.portal(S, 'allot', +$('#ptlallot').value)); break;
      case 'trkey': draft.trKey = el.dataset.v; render(); break;
      case 'tradd': { const [o, d, via] = $('#trprod').value.split('|'); const key = draft.trKey || (G.tourView(S).curEdit ? G.tourView(S).nx.key : G.tourView(S).cur.key); result(G.tr.add(S, key, o, d, via, +$('#trplaces').value, +$('#trmargin').value, +$('#trcat').value)); break; }
      case 'trdel': result(G.tr.del(S, el.dataset.k, +el.dataset.i)); break;
      case 'trlm': result(G.tr.set(S, 'lm', el.dataset.v === '1')); break;
      case 'trguard': result(G.tr.set(S, 'guard', el.dataset.v)); break;
      case 'trcat': draft.trCat = draft.trCat || {}; draft.trCat[+el.dataset.i] = +el.dataset.v; render(); break;
      case 'troffer': result(G.tr.offer(S, +el.dataset.i, +el.dataset.v, el.dataset.c ? +el.dataset.c : undefined)); break;
      case 'trcounter': result(G.tr.counter(S, +el.dataset.i, el.dataset.v === '1')); break;
      case 'trdis': result(G.tr.dis(S, +el.dataset.i, el.dataset.v === '1')); break;
      case 'vthaggle': { const r = G.vt.haggle(S, +el.dataset.i); toast(r.msg, !r.ok); save(); render(); break; }
    }
  });
