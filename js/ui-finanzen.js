// Airlinespieli – Oberfläche: Finanzen, Drehkreuz, Premium-Luxus, Marketing
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Finanzen ----------
  function vMoney() {
    const L = S.last;
    const c = L ? L.cost : null;
    const rows = L ? [['Ticketumsatz', (L.routeRevenue != null ? L.routeRevenue : L.revenue) - (L.cargoRev || 0) - (L.ancRev || 0), 'in'], ...(L.ancRev - ((L.ancBy || {}).pkg || 0) > 0.5 ? [['Zusatzverkäufe', L.ancRev - ((L.ancBy || {}).pkg || 0), 'in']] : []), ...((L.ancBy || {}).pkg ? [['Pauschalreisen (Marge)', L.ancBy.pkg, 'in']] : []), ...(L.ffpRev ? [['Meilenverkauf an Bank', L.ffpRev, 'in']] : []), ...(L.subsidy ? [['Staatliche Anschubhilfe', L.subsidy, 'in']] : []), ...(L.luxRev ? [['Non-Aviation (Mall, Lounge, VIP)', L.luxRev, 'in']] : []), ...(L.hubRev ? [['Stopover-Programm', L.hubRev, 'in']] : []), ...(L.cargoRev ? [['Frachtumsatz', L.cargoRev, 'in']] : []), ...(L.apIncome ? [['Gebühren an deinen Flughäfen', L.apIncome, 'in']] : []), ...(L.portalRev ? [['Reiseportal: Provisionen, Gebühren, Hotels', L.portalRev, 'in']] : []), ...(L.tourRev ? [['Reiseveranstalter: Katalog und Gruppen', L.tourRev, 'in']] : []), ...(L.corpRev ? [['Firmenverträge', L.corpRev, 'in']] : []), ...(L.konzRev ? [['Konzern: Strategie, Effizienz, Verkäufe', L.konzRev, 'in']] : []), ...[['apo', 'Flughafen-Betreiber: Gebühren, Shopping, Parkhaus, Mieten'], ['htl', 'Hotels: Zimmer, Restaurant, Gebühren'], ['mro', 'Technik: Fremdaufträge'], ['lsg', 'Leasing: Mieten'], ['gnd', 'Bodenabfertigung: Einsparung und fremde Airlines'], ['loy', 'Meilen an Partner']].filter(([k]) => L.kx && L.kx[k]).map(([k, l]) => [l, L.kx[k], 'in']), ['Unterhalt Flughäfen', -(c.infra || 0)], ['Löhne Personal', -(c.staff || 0)], ['Einstellungen und Abfindungen', -(c.hire || 0)], ['Kerosin', -c.fuel], ['Kerosin-Absicherung (Termingeschäfte)', -(c.hedge || 0)], ['Währungseffekt Franken/Euro', -(c.fx || 0)], ['CO₂-Zertifikate', -c.co2], ['Crew-Spesen und Hotels', -c.crew], ['Wartung', -c.mx], ['Flughafengebühren', -c.airport], ['Passagier-Abfertigung', -c.pax], ['Vertrieb (Kanäle)', -c.sales], ['App und Website', -(c.vertrieb || 0)], ['Reiseportal: Anzeigen, Technik, Service, Kontingente', -(c.portal || 0)], ['Reiseveranstalter: Hotels, Sitze, Charter, Absicherung, Störungen', -(c.tourx || 0)], ['Firmenverträge: Kosten der Sitze', -(c.corpx || 0)], ['Leasing', -c.lease], ['Versicherung eigene Flugzeuge', -c.own], ['Verwaltung', -c.overhead], ['Allianz-Gebühren', -(c.alliance || 0)], ['Bordservice', -(c.service || 0)], ['WLAN-Technik', -(c.wifi || 0)], ['Revenue-Management-System', -(c.rm || 0)], ['Vielfliegerprogramm (inkl. Meilen)', -(c.ffp || 0)], ['Reiseveranstalter-Büro', -(c.tour || 0)], ['Premium-Luxus (Betrieb, Abgaben, Garantien)', -(c.lux || 0)], ['Destination und Stopover', -(c.hub || 0)], ['Heimatmarkt-Engagement', -(c.home || 0)], ['Entschädigung abgewiesene Passagiere', -(c.denied || 0)], ['Werft: Checks und Ausfälle', -(c.checks || 0)], ['Werbung', -(c.marketing || 0)], ['Sponsoring', -(c.sponsoring || 0)], ['Dein Gehalt (aufs Privatkonto)', -(c.ceo || 0)], ['Konzernleitung: Löhne und Fehler', -(c.cxo || 0)], ['Konzernleitung: Einsparungen und Mehrumsatz', -(c.cxoFx || 0)], ['Konzern: Chefs, Qualität, Fehler, Marktpreise', -(c.konzern || 0)], ['Flughafen-Betreiber: Betrieb', -(c.apo || 0)], ['Hotels: Personal, Betrieb, Pacht', -(c.htl || 0)], ['Technik: Hangar, Mechaniker, Zertifikate', -(c.mro || 0)], ['Leasingfirma: Verwaltung, Versicherung, Ausfälle', -(c.lsg || 0)], ['Bodenabfertigung und Catering', -(c.gnd || 0)], ['Meilen-Einlösungen', -(c.loy || 0)], ['Anfragen-Manager', -(c.reqm || 0)], ['Sonderdividende (Übernahme)', -(c.hostile || 0)], ['Lohnniveau Konzernsitz', -(c.sitz || 0)], ['Gewinnsteuer', -(c.tax || 0)]].filter(r => r[2] || Math.abs(r[1]) > 0.5) : [];
    const rk = S.routes.filter(r => r.last).sort((a, b) => b.last.profit - a.last.profit);
    return `<h1>Finanzen</h1>
    <section class="kpis">
      ${kpi('Kasse', money(S.cash), S.cash < 0 ? 'bad' : '', `Vermögen ${money(S.cash + G.portfolioValue(S) + G.fleetValue(S) - S.debt - G.planLeft(S))}${S.debt ? ` · Schulden ${money(S.debt)}` : ''}`)}
      ${kpi('RASK', L ? L.rask.toFixed(2).replace('.', ',') + ' ¢' : '–', '', 'Umsatz pro Sitzkilometer')}
      ${kpi('CASK', L ? L.cask.toFixed(2).replace('.', ',') + ' ¢' : '–', L ? (L.cask > L.rask ? 'bad' : 'good') : '', 'Kosten pro Sitzkilometer')}
      ${kpi('Yield', L ? L.yield.toFixed(2).replace('.', ',') + ' ¢' : '–', '', 'Umsatz pro Passagierkilometer')}
    </section>
    <div class="grid2">
    <section class="card"><h2>Erfolgsrechnung ${L ? G.weekLabel(S, L.week) : ''}</h2>${L ? `<table class="pl"><tbody>${rows.map(r => `<tr class="${r[2] || ''}"><td>${r[0]}</td><td class="num">${money(r[1])}</td></tr>`).join('')}
      <tr class="total"><td>Ergebnis</td><td class="num ${L.profit >= 0 ? 'good' : 'bad'}">${money(L.profit)}</td></tr>${L.planPaid ? `<tr><td>Ratenzahlungen Flugzeuge (Tilgung, aus der Kasse)</td><td class="num">${money(-L.planPaid)}</td></tr>` : ''}${L.debtPaid ? `<tr><td>Kreditrate (Tilgung, aus der Kasse)</td><td class="num">${money(-L.debtPaid)}</td></tr>` : ''}${L.dividend ? `<tr><td>Dividende an Aktionäre</td><td class="num">${money(-L.dividend)}</td></tr>` : ''}</tbody></table>` : '<p class="empty">Simuliere zuerst eine Woche.</p>'}</section>
    <section class="card"><h2>Kasse</h2>${line(S.hist.slice(-52).map(x => x.cash), { label: 'Kassenstand' })}
      <h2>Umsatz pro Woche</h2>${bars(S.hist.slice(-26).map(x => x.rev), { h: 70, label: 'Umsatz' })}</section>
    </div>
    <section class="card"><div class="cardhead"><h2>Kredit</h2><span class="num price ${S.debt ? 'bad' : ''}">${money(S.debt)}</span></div>
      ${S.mode === 'career' ? `<p class="muted">Im Szenario gilt ein Kreditlimit: zinsfrei, Rückzahlung automatisch in festen Raten über 5 Jahre.</p>
        <section class="kpis small">${kpi('Kreditlimit', money(G.creditLimit(S)), '', `noch frei ${money(Math.max(0, G.creditLimit(S) - S.debt))}`)}${kpi('Rate pro Woche', money(G.loanRate(S)), '', 'Tilgung, keine Zinsen')}</section>`
      : `<p class="muted">Ohne Zinsen, ohne Limit und ohne Rückzahlungspflicht. Du kannst jederzeit zurückzahlen, musst aber nicht. Die Schulden werden vom Vermögen abgezogen.</p>`}
      <label class="field"><span>Betrag in USD</span><input id="loanamt" type="number" min="0" step="10000000" inputmode="numeric" value="50000000"></label>
      <div class="actions"><button class="btn small" data-a="loanamt" data-v="10000000">10 Mio.</button><button class="btn small" data-a="loanamt" data-v="50000000">50 Mio.</button><button class="btn small" data-a="loanamt" data-v="200000000">200 Mio.</button></div>
      <div class="actions"><button class="btn primary" data-a="borrow">Kredit aufnehmen</button><button class="btn" data-a="repay" ${S.debt ? '' : 'disabled'}>Zurückzahlen</button></div></section>
    ${ownStockBlock()}
    <section class="card"><h2>Krisen</h2>
      <p class="muted">Ölpreisschock, gesperrter Luftraum, Pandemie, Unruhen in einem Land oder Fluglotsenstreik. Krisen treffen alle Airlines, auch die Konkurrenz.</p>
      <div class="seg">${[['off', 'Aus'], ['rare', 'Selten'], ['real', 'Realistisch']].map(([k, l]) => `<button data-a="crisisset" data-v="${k}" aria-pressed="${(S.settings.crises || 'rare') === k}">${l}</button>`).join('')}</div>
      ${activeCrises()}</section>
    <section class="card"><h2>Routen nach Ergebnis</h2>${rk.length ? `<div class="tablewrap"><table><thead><tr><th>Route</th><th>Auslastung</th><th>Passagiere</th><th>Umsatz</th><th>Ergebnis</th></tr></thead><tbody>
      ${rk.map(r => `<tr><td><span class="code">${r.a}→${r.b}</span></td><td class="num">${pct(r.last.lf)}</td><td class="num">${fmt(r.last.paxY + r.last.paxJ)}</td><td class="num">${money(r.last.rev)}</td><td class="num ${r.last.profit >= 0 ? 'good' : 'bad'}">${money(r.last.profit)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Noch keine Ergebnisse.</p>'}</section>
    <section class="card"><h2>Spielstand</h2>
      <p class="muted">Der Spielstand wird automatisch in diesem Browser gespeichert. Um ihn auf ein anderes Gerät zu bringen, kopiere den Code und füge ihn dort ein.</p>
      <div class="actions"><button class="btn" data-a="export">Spielstand-Code anzeigen</button><button class="btn" data-a="import">Code einfügen</button></div>
      <h3>Neues Spiel</h3>
      <label class="field"><span>Name deiner Airline</span><input id="newname" type="text" maxlength="40" value="${esc(S.name)}"></label>
      <div class="actions"><button class="btn ghost danger" data-a="newgame">${confirmKey === 'new' ? 'Alles löschen und neu starten?' : 'Neues Spiel: klassisch (Airline)'}</button><button class="btn ghost danger" data-a="newholding">${confirmKey === 'newh' ? 'Alles löschen und neu starten?' : 'Neues Spiel: Konzern mit leerer Holding'}</button></div>
      <p class="muted">Klassisch: Airline mit zwei A320neo in Zürich. Konzern: 150 Mio. Startkapital ohne Flugzeuge – du baust zuerst Flughäfen, Hotels, Leasing oder die Airline auf. Schwierigkeit, Steuern und Regeln stellst du unter Konzern → Sitz & Regeln ein.</p>
      <h3>Szenarien</h3>
      <p class="muted">Freiwillige Herausforderungen nach Fällen aus dem Kurs Aviation Management, ohne Rangliste. Ein Szenario startet ein neues Spiel, dein jetziger Spielstand wird ersetzt. Sichere ihn vorher mit dem Spielstand-Code.</p>
      <div class="types">${Object.entries(G.SCEN).map(([k, d]) => `<article class="type"><h3>${esc(d.name)}</h3><p class="muted">${esc(d.info)}</p><p><b>Ziel:</b> ${esc(d.goal)}</p>
        <div class="actions"><button class="btn small ghost danger" data-a="scen" data-v="${k}">${confirmKey === 'scen' + k ? 'Spielstand ersetzen?' : 'Szenario starten'}</button></div></article>`).join('')}</div></section>`;
  }
  function activeCrises() {
    const L = (S.crises || []).filter(c => c.until >= S.week);
    if (!L.length) return '<p class="muted">Im Moment keine Krise.</p>';
    const N = { oil: 'Ölpreisschock', airspace: 'Luftraum gesperrt', pandemic: 'Pandemie', country: 'Unruhen', atc: 'Fluglotsenstreik' };
    return `<ul class="log">${L.map(c => `<li class="l-bad">${N[c.type]}${c.name ? ' ' + esc(c.name) : ''}${c.cc && typeof c.cc === 'string' ? ' (' + esc(c.cc) + ')' : ''} · bis ${G.weekLabel(S, c.until)}</li>`).join('')}</ul>`;
  }
  // Börsengang, eigene Aktie, GV, Aktivist, Kapital-Modus: ownStockBlock in ui-boerse.js
  // ---------- Drehkreuz (Destination, Stopover, Drehkreuz-Note) ----------
  let hubSel = null;
  function vHub() {
    const bases = Object.keys(S.bases).sort((a, b) => S.routes.filter(r => r.a === b || r.b === b).length - S.routes.filter(r => r.a === a || r.b === a).length);
    if (!hubSel || !S.bases[hubSel]) hubSel = bases[0];
    const b = hubSel, A = AP[b], H = (S.hubx || {})[b] || { lvl: 0, boost: 0, ev: 0, evUntil: 0, evCool: 0, stop: { on: false, price: 99 } };
    const sc = G.hubScore(S, b), red = G.hubRed(sc.score), sz = G.destSize(b), sh = G.destShare(b);
    const tabs = bases.length > 1 ? `<div class="seg">${bases.map(x => `<button data-a="hubsel" data-v="${x}" aria-pressed="${x === b}">${esc(AP[x].city)}</button>`).join('')}</div>` : '';
    let h = `<div class="bar"><h1>Drehkreuz ${esc(A.city)}</h1><span class="muted">Das Emirates-Prinzip: Leute sollen zu dir wollen und gern bei dir umsteigen</span></div>${tabs}`;
    // Drehkreuz-Note
    h += `<section class="card"><h2>Drehkreuz-Note</h2>
      <div class="hubscore"><span class="big num ${sc.score >= 85 ? 'good' : sc.score < 50 ? 'warn' : ''}">${sc.score}</span><span>von 100<br><small class="muted">Umweg-Malus für Umsteiger hier: <b>${red > 0 ? '−' + Math.round(red * 100) + ' %' : 'voll'}</b>${sc.score < 85 ? ` (ab 85: −40 %)` : ''}</small></span></div>
      <div class="share">${sc.parts.map(p => `<div class="sharerow"><span>${esc(p.k)} <small>${p.w} %</small>${p.tip ? `<small class="warn">${esc(p.tip)}</small>` : ''}</span>${meter(p.v, 1, p.v >= 0.7 ? 'good' : p.v < 0.4 ? 'bad' : 'warn')}<b class="num">${Math.round(p.v * 100)}</b></div>`).join('')}</div>
      <p class="muted">Je höher die Note, desto weniger stört Reisende der Umweg über ${esc(A.city)}. Ohne gute Note wählen sie lieber einen Direktflug der Konkurrenz oder ein anderes Drehkreuz.</p></section>`;
    // Volle Zubringer (Engpass für Umsteiger)
    const full = S.routes.filter(r => (r.a === b || r.b === b) && r.last && r.last.spill > 300).sort((x, y) => y.last.spill - x.last.spill).slice(0, 5);
    if (full.length) h += `<section class="card alert"><h2>Engpass: volle Zubringer</h2><p class="muted">Diese Routen weisen Passagiere ab. Mehr Umsteiger kommen erst an, wenn hier mehr Plätze sind (grössere Flugzeuge oder mehr Flüge).</p>
      <div class="aclist">${full.map(r => `<div class="acrow"><span><b>${r.a}–${r.b}</b> · ${r.freq}× pro Woche<small>${pct(r.last.lf)} voll · ${fmt(r.last.spill)} abgewiesen</small></span><button class="btn small" data-a="route" data-id="${r.id}">Öffnen</button></div>`).join('')}</div></section>`;
    // Destination
    const st = n => n <= H.lvl;
    const cost = n => G.DEST[n].capex * sz * (1 - sh), weekly = n => G.DEST[n].weekly * sz * (1 - sh);
    const evActive = S.week <= H.evUntil, evWait = Math.max(0, H.evCool - S.week);
    h += `<section class="card"><h2>Destination ${esc(A.city)}</h2>
      <p class="muted">Mehr Leute, die wirklich nach ${esc(A.city)} wollen. Die Wirkung baut sich über Monate auf und baut sich genauso langsam wieder ab, wenn du aufhörst. Der Staat zahlt hier ${Math.round(sh * 100)} % der Kosten.</p>
      <p class="lever"><b>Wirkt nur auf:</b> Stufe 1–2 im Nachfrage-Trichter (mehr Reisende von und nach ${esc(A.city)}, für alle Airlines). Wer dich wählt, ändert sich nicht.</p>
      <section class="kpis small">${kpi('Mehr Nachfrage jetzt', '+' + Math.round((H.boost + H.ev) * 100) + ' %', H.boost + H.ev > 0.01 ? 'good' : '', `Ziel +${Math.round((H.lvl >= 1 ? 15 : 0) + (H.lvl >= 2 ? 25 : 0))} %${evActive ? ', Mega-Event läuft' : ''}`)}${kpi('Kosten pro Woche', money(S.last && S.last.cost && S.last.cost.hub || 0), '', 'Destination und Stopover-Verluste')}</section>
      <div class="destgrid">${[1, 2, 3].map(n => { const D = G.DEST[n];
        const state = n < 3 ? (st(n) ? '<span class="good">Läuft</span>' : n === H.lvl + 1 ? '' : '<span class="muted">Zuerst die Stufe davor</span>') : (evActive ? `<span class="good">Läuft bis ${G.weekLabel(S, H.evUntil)}</span>` : evWait ? `<span class="muted">Wieder möglich in ${evWait} Wochen</span>` : H.lvl < 2 ? '<span class="muted">Braucht Stufe 2</span>' : '');
        const btn = n < 3 ? (st(n) && n === H.lvl ? `<button class="btn small ghost danger" data-a="deststop" data-v="${b}">Beenden</button>` : n === H.lvl + 1 ? `<button class="btn small primary" data-a="destup" data-v="${b}">Starten${cost(n) ? ' · ' + money(cost(n)) : ''}</button>` : '') : (!evActive && !evWait && H.lvl >= 2 ? `<button class="btn small primary" data-a="destevent" data-v="${b}">Mega-Event · ${money(cost(3))}</button>` : '');
        return `<article class="type${st(n) || (n === 3 && evActive) ? ' on' : ''}"><h3>Stufe ${n}: ${esc(D.name)}</h3><p class="muted">${esc(D.info)}</p>
          <dl class="facts tight"><dt>Wirkung</dt><dd class="num">+${Math.round(D.boost * 100)} % Nachfrage${n === 3 ? ', 13 Wochen' : ''}</dd>${cost(n) ? `<dt>Einmalig</dt><dd class="num">${money(cost(n))}</dd>` : ''}${weekly(n) ? `<dt>Pro Woche</dt><dd class="num">${money(weekly(n))}</dd>` : ''}</dl>
          <div class="actions">${state}${btn}</div></article>`; }).join('')}</div></section>`;
    // Heimatmarkt
    const hl = H.home || 0, loyal = H.loyal || 0;
    h += `<section class="card"><h2>Heimatmarkt ${esc(A.city)}</h2>
      <p class="muted">Investiere in die Region, damit die Einheimischen dich als «ihre» Airline sehen. Wer ab ${esc(A.city)} reist, wählt dann lieber dich als die Konkurrenz, auch wenn du etwas teurer bist, und reist in Krisen eher weiter. Vertrauen wächst langsam (Monate) und geht genauso langsam verloren.</p>
      <p class="lever"><b>Wirkt nur auf:</b> Stufe 3 im Trichter für Reisende, die hier starten, und in Krisen auf Stufe 2 («Heimatmarkt dämpft die Krise»).</p>
      <section class="kpis small">${kpi('Heimat-Treue', Math.round(loyal / 0.7 * 100) + ' %', loyal > 0.2 ? 'good' : '', hl ? `wächst Richtung Stufe ${hl}` : 'noch kein Engagement')}${kpi('Dein Anteil bei Einheimischen', pct(H.homeShare || 0), '', 'auf deinen Strecken ab hier, letzte Woche')}${kpi('Kosten pro Woche', money(hl ? G.HOME[hl].weekly * sz : 0), '', 'laufendes Engagement')}</section>
      <div class="destgrid">${[1, 2, 3, 4].map(n => { const D = G.HOME[n], capex = D.capex * sz;
        const btn = n === hl + 1 ? `<button class="btn small primary" data-a="homeset" data-b="${b}" data-v="${n}">Starten${capex ? ' · ' + money(capex) : ''}</button>` : n === hl ? `<button class="btn small ghost danger" data-a="homeset" data-b="${b}" data-v="${n - 1}">Auf Stufe ${n - 1} reduzieren</button>` : '';
        return `<article class="type${n <= hl ? ' on' : ''}"><h3>Stufe ${n}: ${esc(D.name)}</h3><p class="muted">${esc(D.info)}</p>
          <dl class="facts tight"><dt>Vorliebe der Einheimischen</dt><dd class="num">+${Math.round(D.u * 100)}</dd><dt>Krisenschutz</dt><dd class="num">${Math.round(D.crisis * 100)} % weniger Einbruch</dd>${capex ? `<dt>Einmalig</dt><dd class="num">${money(capex)}</dd>` : ''}<dt>Pro Woche</dt><dd class="num">${money(D.weekly * sz)}</dd></dl>
          <div class="actions">${n <= hl ? '<span class="good">Aktiv</span>' : n > hl + 1 ? '<span class="muted">Zuerst die Stufe davor</span>' : ''}${btn}</div></article>`; }).join('')}</div></section>`;
    // Stopover
    const conv = G.stopConv(H.stop.price) * Math.max(0.5, Math.min(1.5, A.t / 1.2)), margin = H.stop.price - G.stopCost(b);
    h += `<section class="card"><div class="cardhead"><h2>Stopover-Programm</h2><button class="btn small${H.stop.on ? ' primary' : ''}" data-a="stopon" data-v="${b}" ${H.lvl < 2 ? 'disabled' : ''}>${H.stop.on ? 'An' : 'Aus'}</button></div>
      <p class="muted">Umsteiger bleiben 2 Nächte in ${esc(A.city)}, mit Hotel, Transfer und Visum, wie beim Dubai- oder Island-Stopover. Ein günstiges Paket lockt viele und macht deine Verbindungen attraktiver, kostet dich aber pro Gast. Ein teures bringt Marge, aber wenige Gäste.${H.lvl < 2 ? ' <b class="warn">Braucht Destination Stufe 2 (Hotelverträge).</b>' : ''}</p>
      <label class="field"><span>Paketpreis<b id="stop-l">$${H.stop.price}</b></span><input type="range" min="49" max="199" step="5" value="${H.stop.price}" data-stopp="${b}" ${H.lvl < 2 ? 'disabled' : ''}></label>
      <p class="muted" id="stop-i">Rund ${(conv * 100).toFixed(1).replace('.', ',')} % der Umsteiger buchen. Dich kostet ein Gast $${fmt(G.stopCost(b))}, Marge pro Gast <b class="${margin >= 0 ? 'good' : 'bad'}">${margin >= 0 ? '+' : '−'}$${fmt(Math.abs(margin))}</b>.</p>
      ${H.stop.on && S.last ? `<p>Letzte Woche: <b class="num">${fmt(H.stop.guests || 0)}</b> Stopover-Gäste, Ergebnis <b class="num ${(H.stop.net || 0) >= 0 ? 'good' : 'bad'}">${money(H.stop.net || 0)}</b>.</p>` : ''}</section>`;
    return h;
  }

  // ---------- Premium-Luxus ----------
  const luxSel = {};
  const PHASES = [['study', 'Studie'], ['offer', 'Verträge'], ['build', 'Bau'], ['ramp', 'Hochlauf'], ['run', 'Betrieb']];
  function vPremium() {
    const L = S.lux || { projects: [], prestige: 0 }, last = S.last || {};
    const up = Object.values(last.luxUp || {}).reduce((x, y) => x + y, 0), pres = L.prestige || 0;
    const act = L.projects.filter(p => p.phase !== 'closed'), closed = L.projects.filter(p => p.phase === 'closed');
    let h = `<div class="bar"><h1>Premium</h1><span class="muted">Luxus für First und Business: mehr Prestige, höhere Preise, Einnahmen ausserhalb der Tickets</span></div>
      <section class="kpis">
        ${kpi('Prestige', `${Math.round(pres)} / 100`, pres >= 40 ? 'good' : '', `Ziel ${Math.round(L.target || 0)} · First/Business +${Math.round(0.2 * pres)} % Preis`)}
        ${kpi('Mehrerlös Premium-Tickets', money(up), up > 0 ? 'good' : '', 'letzte Woche, durch deine Projekte')}
        ${kpi('Non-Aviation-Umsatz', money(last.luxRev || 0), (last.luxRev || 0) > 0 ? 'good' : '', 'Mall, Lounge-Pässe, VIP-Pakete')}
        ${kpi('Luxus-Kosten', money(last.cost && last.cost.lux || 0), '', 'Betrieb, Abgaben, Garantien')}
      </section>
      <section class="card"><h2>So funktioniert es</h2>
        <p class="muted">Jedes Projekt läuft in Phasen: <b>Studie</b> (misst die Nachfrage an deiner Basis) → <b>Verträge</b> (Grösse und Partner wählen, Angebot gilt 8 Wochen) → <b>Bau</b> → <b>Hochlauf</b> → <b>Betrieb</b> mit bis zu 3 Stufen. Zu klein heisst überfüllt und schlechte Qualität, zu gross heisst hohe Fixkosten für leere Räume. Wer mitten in einer Krise eröffnet, riskiert einen Fehlstart. Prestige wächst mit jedem gut laufenden Projekt und hebt Preise und Nachfrage in First und Business im ganzen Netz.</p></section>`;
    // Neue Projekte
    h += `<section class="card"><h2>Neues Projekt</h2><div class="types">${Object.entries(G.LUX).map(([k, K]) => {
      const bases = K.scope === 'network' ? [null] : Object.keys(S.bases);
      const btns = bases.map(b => { const why = K.req(S, b), busy = L.projects.some(p => p.kind === k && p.base === b && p.phase !== 'closed');
        return `<button class="btn small" data-a="luxstudy" data-k="${k}" data-b="${b || ''}" ${why || busy ? 'disabled' : ''} title="${esc(why || (busy ? 'Läuft schon' : ''))}">${b ? esc(AP[b].city) : 'Ganzes Netz'}${busy ? ' · läuft' : ''}</button>`; }).join('');
      const why0 = bases.map(b => K.req(S, b)).find(Boolean);
      return `<article class="type"><h3>${K.icon} ${esc(K.name)}</h3><p class="muted">${esc(K.info)}</p>
        <dl class="facts tight"><dt>Studie</dt><dd class="num">${money(K.study)}, 3 Wochen</dd><dt>Investition</dt><dd class="num">${money(K.capex[0])} bis ${money(K.capex[2])}</dd><dt>Wirkung Stufe 1–3</dt><dd class="num">${K.fare[2] ? `Preis +${Math.round(K.fare[0] * 100)} bis +${Math.round(K.fare[2] * 100)} %` : 'Non-Aviation-Umsatz'}</dd></dl>
        ${why0 ? `<p class="warn small">${esc(why0)}</p>` : ''}<div class="basebtns">${btns}</div></article>`;
    }).join('')}</div></section>`;
    // Laufende Projekte
    h += `<section class="card"><h2>Deine Projekte</h2>${act.length ? act.map(luxCard).join('') : '<p class="empty">Noch keine. Starte oben mit einer Studie.</p>'}
      ${closed.length ? `<details><summary>${closed.length} beendete Projekte</summary>${closed.map(luxCard).join('')}</details>` : ''}</section>`;
    return h;
  }
  function luxCard(p) {
    const K = G.LUX[p.kind], P = G.PARTNER[p.partner || 'own'], wk = p.until - S.week;
    const ph = PHASES.findIndex(x => x[0] === p.phase);
    const steps = `<div class="luxsteps">${PHASES.map(([k, l], i) => `<span class="${p.phase === 'closed' ? '' : i < ph ? 'done' : i === ph ? 'now' : ''}">${i < ph ? '✓ ' : ''}${l}</span>`).join('')}</div>`;
    const title = `${K.icon} ${esc(K.name)}${p.base ? ' · ' + esc(AP[p.base].city) : ' · ganzes Netz'}`;
    const dots = p.phase !== 'study' && p.phase !== 'offer' ? `<span class="tierdots" title="Stufe">${'●'.repeat(p.tier)}${'○'.repeat(3 - p.tier)}</span>` : '';
    let body = '';
    if (p.phase === 'closed') body = `<p class="muted">Beendet: ${esc(p.closed || '')}.</p>`;
    else if (p.phase === 'study') body = `<p>Die Studie misst die Nachfrage. Ergebnis in <b>${Math.max(0, wk)} ${wk === 1 ? 'Woche' : 'Wochen'}</b>.</p>`;
    else if (p.phase === 'offer') {
      const sel = luxSel[p.id] = luxSel[p.id] || { scale: G.SCALE[p.fc.rec], partner: 'ops' };
      const i = G.SCALE.indexOf(sel.scale), Pp = G.PARTNER[sel.partner];
      body = `<p>Gemessene Nachfrage: <b class="num">${fmt(p.fc.demand)}</b> ${esc(K.unit)} pro Woche (Stand ${G.weekLabel(S, p.fc.week)}). Angebot gilt noch <b>${Math.max(0, wk)} Wochen</b>.${p.fc.crisis ? ' <b class="warn">Achtung: Es läuft eine Krise. Eine Eröffnung jetzt ist riskant.</b>' : ''}</p>
        <table class="fctab"><thead><tr><th>Grösse</th><th>Kapazität</th><th>Erwartete Auslastung</th><th>Bauzeit</th><th></th></tr></thead><tbody>
        ${G.SCALE.map((x, j) => { const u0 = p.fc.util[j]; return `<tr class="${x === sel.scale ? 'pick' : ''}"><td><b>${G.SCALE_NAME[x]}</b>${j === p.fc.rec ? ' <span class="chip good">empfohlen</span>' : ''}</td><td class="num">${fmt(K.cap[j])}</td><td class="num ${u0 > 1.05 ? 'bad' : u0 < 0.5 ? 'warn' : 'good'}">${Math.round(u0 * 100)} %${u0 > 1.05 ? ' · überfüllt' : u0 < 0.5 ? ' · viel leer' : ''}</td><td class="num">${K.build[j]} Wo.</td><td><button class="btn small${x === sel.scale ? ' primary' : ''}" data-a="luxscale" data-id="${p.id}" data-v="${x}">Wählen</button></td></tr>`; }).join('')}</tbody></table>
        <div class="types">${Object.entries(G.PARTNER).map(([k, Q]) => { const nm = k === 'own' ? 'Eigenbetrieb' : (K.partners.find(x => x[0] === k) || [0, Q.label])[1]; return `<article class="type${k === sel.partner ? ' on' : ''}"><h3>${esc(nm)}</h3><p class="muted">${esc(Q.info)}</p>
          <dl class="facts tight"><dt>Investition</dt><dd class="num">${money(K.capex[i] * Q.capex)}</dd><dt>Betrieb</dt><dd class="num">${money(K.opex[i] * Q.opex)}/Wo.</dd><dt>Abgabe</dt><dd class="num">${Math.round(Q.share * 100)} % der Einnahmen</dd><dt>Qualität</dt><dd class="num">${Q.q != null ? Q.q : 'je nach Personal'}</dd>${Q.pres !== 1 ? `<dt>Prestige</dt><dd class="num">×${String(Q.pres).replace('.', ',')}</dd>` : ''}${Q.guar ? `<dt>Mindestauslastung</dt><dd class="num">${Math.round(Q.guar * 100)} %</dd>` : ''}${Q.len ? `<dt>Vertrag</dt><dd class="num">${Q.len / 52} Jahre</dd>` : ''}</dl>
          <div class="actions">${k === sel.partner ? '<span class="good">Gewählt</span>' : `<button class="btn small" data-a="luxpartner" data-id="${p.id}" data-v="${k}">Wählen</button>`}</div></article>`; }).join('')}</div>
        <div class="actions"><button class="btn primary" data-a="luxsign" data-id="${p.id}">Vertrag unterschreiben und bauen · ${money(K.capex[i] * Pp.capex)}</button></div>`;
    } else {
      const L0 = p.last || {}, net = (L0.up || 0) + (L0.rev || 0) - (L0.cost || 0);
      const capT = K.cap[G.SCALE.indexOf(p.scale)] * (1 + 0.35 * ((p.phase === 'build' ? p.tier - 1 : p.tier) - 1));
      const hb = (p.hist || []).map(x => `<i class="${x > 1 ? 'over' : x < 0.5 ? 'low' : ''}" style="height:${Math.min(100, Math.round(x * 80))}%"></i>`).join('');
      body = `<p class="muted">${esc(p.partnerName || 'Eigenbetrieb')} · Grösse ${G.SCALE_NAME[p.scale]}${p.contractUntil ? ` · Vertrag bis ${G.weekLabel(S, p.contractUntil)}` : ''}</p>`;
      if (p.phase === 'build') body += `<p>${p.tier > 1 ? `Ausbau auf Stufe ${p.tier}, der Betrieb läuft weiter. ` : ''}Fertig in <b>${Math.max(0, wk)} ${wk === 1 ? 'Woche' : 'Wochen'}</b>.</p><div class="actions"><button class="btn small" data-a="luxrush" data-id="${p.id}">Beschleunigen (halbe Restzeit)</button></div>`;
      if (p.phase === 'ramp') body += `<p>Hochlauf: Gäste entdecken das Angebot erst nach und nach (${Math.round((p.ramp || 0) * 100)} %).</p>${p.launched ? '' : `<div class="actions"><button class="btn small" data-a="lauxlaunch" data-id="${p.id}">Eröffnungskampagne · $2,0 Mio.</button></div>`}`;
      if (p.phase === 'ramp' || p.phase === 'run' || (p.phase === 'build' && p.tier > 1)) {
        body += `<section class="kpis small">
          ${kpi('Auslastung', pct(p.util || 0), (p.util || 0) > 1.05 ? 'bad' : (p.util || 0) < 0.5 ? 'warn' : 'good', `${fmt(L0.served || 0)} von ${fmt(capT)} ${esc(K.unit)}`)}
          ${kpi('Qualität', String(Math.round(p.q || 0)), (p.q || 0) >= 70 ? 'good' : (p.q || 0) < 50 ? 'bad' : '', (p.util || 0) > 1 ? 'leidet unter Überfüllung' : P.q == null ? 'hängt am Personal' : 'vom Partner')}
          ${kpi('Wirkung pro Woche', money(net), net >= 0 ? 'good' : 'bad', `Ticket-Plus ${money(L0.up || 0)}, Einnahmen ${money(L0.rev || 0)}, Kosten ${money(L0.cost || 0)}${L0.guar ? `, davon Garantie ${money(L0.guar)}` : ''}`)}
        </section>${hb ? `<div class="utilbars" title="Auslastung der letzten Wochen">${hb}</div>` : ''}`;
        if (p.phase === 'run') body += `<div class="actions">${p.tier < 3 ? `<button class="btn small primary" data-a="luxup" data-id="${p.id}">Auf Stufe ${p.tier + 1} ausbauen · ${money(K.capex[G.SCALE.indexOf(p.scale)] * 0.6 * p.tier * P.capex)}</button>` : '<span class="good">Höchste Stufe</span>'}</div>
          <p class="muted small">Ausbau möglich, wenn 6 Wochen im Schnitt mindestens 75 % ausgelastet und Qualität mindestens 50. Jede Stufe: +35 % Kapazität, stärkere Wirkung, höhere Betriebskosten.</p>`;
      }
    }
    const canClose = p.phase !== 'closed';
    const pen = p.partner && G.PARTNER[p.partner].len && p.contractUntil > S.week ? K.opex[Math.max(0, G.SCALE.indexOf(p.scale))] * G.PARTNER[p.partner].opex * G.PARTNER[p.partner].exit : 0;
    return `<div class="luxcard${p.phase === 'closed' ? ' closed' : ''}"><div class="luxhead"><h3>${title}</h3>${dots}</div>${p.phase !== 'closed' ? steps : ''}${body}
      ${canClose ? `<div class="actions"><button class="btn small ghost danger" data-a="luxclose" data-id="${p.id}">${confirmKey === 'lux' + p.id ? `Wirklich beenden?${pen ? ` Ausstieg ${money(pen)}` : ''}` : p.phase === 'study' || p.phase === 'offer' ? 'Verwerfen' : 'Schliessen'}</button></div>` : ''}</div>`;
  }

  // ---------- Marketing ----------
  function vMarketing() {
    const cities = [...new Set(S.routes.flatMap(r => [r.a, r.b]))].sort((a, b) => AP[a].city.localeCompare(AP[b].city));
    if (!mkCity || !AP[mkCity]) mkCity = cities.find(c => c !== S.hub) || S.hub;
    const camp = S.campaigns.filter(c => c.until >= S.week);
    const aw = Object.entries(S.awareness || {}).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]);
    const act = G.activeSponsors(S).map(x => x.id);
    const C = G.CAMP;
    return `<h1>Marketing</h1>
    ${modelCard()}
    <section class="card"><h2>Werbekampagnen</h2>
      <p class="muted">Werbung in einer Stadt macht dich dort bekannter. Mehr Leute wählen deine Flüge, auch bei gleichem Preis. Die Wirkung baut sich in 2 bis 3 Wochen auf und lässt nach dem Ende langsam nach. Wirkt am stärksten in der Stadt selbst und halb so stark für Reisende von der Gegenseite.</p>
      <p class="lever"><b>Wirkt nur auf:</b> Stufe 3 im Nachfrage-Trichter («wählen dich»). Der Markt wird nicht grösser.</p>
      <label class="field"><span>Stadt</span><select id="mkcity">${cities.map(c => `<option value="${c}" ${c === mkCity ? 'selected' : ''}>${esc(AP[c].city)} (${c})</option>`).join('')}</select></label>
      <div class="seg">${Object.entries(C).map(([k, v]) => `<button data-a="mklvl" data-v="${k}" aria-pressed="${k === mkLvl}">${v.name} · ${money(v.cost)}/Wo.</button>`).join('')}</div>
      <div class="seg">${[4, 8, 13, 26].map(w => `<button data-a="mkweeks" data-v="${w}" aria-pressed="${w === mkWeeks}">${w} Wochen</button>`).join('')}</div>
      <div class="actions"><button class="btn primary" data-a="campaign" ${cities.length ? '' : 'disabled'}>Kampagne starten · ${money(C[mkLvl].cost * mkWeeks)} total</button></div>
      ${camp.length ? `<h3>Laufende Kampagnen</h3><div class="share">${camp.map(c => `<div class="sharerow"><span>${esc(AP[c.code].city)}<small>${C[c.lvl].name} · bis ${G.weekLabel(S, c.until)}</small></span>${meter(S.awareness[c.code] || 0, 0.32, 'me')}<button class="btn small ghost" data-a="stopcamp" data-c="${c.code}">Stoppen</button></div>`).join('')}</div>` : ''}
      ${aw.length ? `<h3>Bekanntheit</h3><div class="share">${aw.slice(0, 12).map(([c, v]) => `<div class="sharerow"><span>${esc(AP[c].city)}</span>${meter(v, 0.32, 'me')}<b class="num">+${Math.round(v / 0.32 * 100)}</b></div>`).join('')}</div>` : ''}</section>
    <section class="card"><h2>Sponsoring</h2>
      <p class="muted">Verträge laufen ein Jahr. Sponsoring hebt deinen Ruf und deine Bekanntheit in einer ganzen Region. Auflösen kostet ein Viertel der Restlaufzeit.</p>
      <div class="types">${G.SPONSORS.map(x => { const on = act.includes(x.id), c = (S.sponsors || []).find(y => y.id === x.id && y.until >= S.week); return `<article class="type${on ? ' on' : ''}">
        <h3>${esc(x.name)}</h3><p class="muted">${esc(x.info)}</p>
        <dl class="facts tight"><dt>Kosten</dt><dd class="num">${money(x.cost)} pro Jahr</dd><dt>Ruf</dt><dd class="num">+${x.rep}</dd></dl>
        <div class="actions">${on ? `<span class="good">Läuft bis ${G.weekLabel(S, c.until)}</span><button class="btn small ghost danger" data-a="unsponsor" data-id="${x.id}">Auflösen</button>` : `<button class="btn" data-a="sponsor" data-id="${x.id}">Unterschreiben</button>`}</div></article>`; }).join('')}</div></section>
    <section class="card"><h2>Bordservice</h2>
      <p class="muted">Essen, Getränke, Unterhaltung und Amenity Kits pro Klasse. Besserer Service zieht Passagiere an und hebt den Ruf, kostet aber pro Passagier.</p>
      ${CLS_ORDER.map(c => `<div class="svcrow"><b>${G.CLS_NAME[c]}</b><div class="seg">${Object.entries(G.SERVICE).map(([k, v]) => `<button data-a="service" data-c="${c}" data-v="${k}" aria-pressed="${(S.service[c] || 'std') === k}">${v.name} · $${v.cost[c]}</button>`).join('')}</div></div>`).join('')}
      <p class="muted">Preis pro Passagier und Flug.</p></section>
    ${ancCard()}
    ${tourCard()}
    ${ffpCard()}
    ${rmCard()}`;
  }
  function modelCard() {
    const cur = S.model || 'network', fam = G.fleetFamilies(S);
    const pc = x => (x >= 1 ? '+' : '−') + Math.abs(Math.round((x - 1) * 100)) + ' %';
    return `<section class="card"><h2>Geschäftsmodell</h2>
      <p class="muted">Wofür deine Airline steht, nach dem Airline Business Model Framework. Das Modell verändert Kosten, Sitzdichte, was die Gäste erwarten und wie stark sie Gebühren stört. Ein Wechsel kostet $10 Mio., schadet kurz dem Ruf und ist nur einmal pro Jahr möglich.</p>
      <div class="types">${Object.entries(G.MODELS).map(([k, m]) => `<article class="type${cur === k ? ' on' : ''}"><h3>${esc(m.name)}</h3><p class="muted">${esc(m.info)}</p>
        <dl class="facts tight"><dt>Sitze Economy</dt><dd class="num">${m.dens === 1 ? '±0 %' : pc(m.dens)}</dd><dt>Bodenzeit</dt><dd class="num">${(m.turn || 1) === 1 ? '±0 %' : pc(m.turn)}</dd><dt>Erlös pro Ticket</dt><dd class="num">${(m.yld || 1) === 1 ? '±0 %' : pc(m.yld)}</dd><dt>Personal und Crew</dt><dd class="num">${m.staff === 1 ? '±0 %' : pc(m.staff)}</dd><dt>Verwaltung</dt><dd class="num">${m.ovh === 1 ? '±0 %' : pc(m.ovh)}</dd><dt>Gebühren stören</dt><dd class="num">${Math.round(m.anc * 100)} %</dd>${m.rep ? `<dt>Ruf</dt><dd class="num">${m.rep}</dd>` : ''}</dl>
        <div class="actions">${cur === k ? '<span class="good">Aktuelles Modell</span>' : `<button class="btn small" data-a="setmodel" data-v="${k}">Wechseln</button>`}</div></article>`).join('')}</div>
      <p class="muted">Flottenvielfalt: ${fam.length} Flugzeugfamilien (${fam.map(esc).join(', ')}). Ab der dritten Familie kostet jede weitere $120k pro Woche für Ausbildung, Ersatzteile und Werkzeuge${G.fleetMixCost(S) ? `, zurzeit <b class="num">${money(G.fleetMixCost(S))}</b> pro Woche` : ''}.</p>
    </section>`;
  }
  function tourCard() {
    const T = S.tour || { on: false, margin: 0.15 }, L = S.last, pk = L && L.ancBy ? L.ancBy.pkg || 0 : 0, n = L && L.ancN ? L.ancN.pkg || 0 : 0;
    return `<section class="card"><div class="cardhead"><h2>Pauschalreisen</h2><button class="btn small${T.on ? ' primary' : ''}" data-a="tour" aria-pressed="${T.on}">${T.on ? 'An' : 'Aus'}</button></div>
      <p class="muted">Eine eigene Reiseveranstalter-Sparte wie bei Jet2 oder Edelweiss: Gäste buchen Flug und Hotel zusammen, du verdienst eine Marge auf den Hotelpreis am Ziel. Lohnt sich auf Ferienstrecken, auf Geschäftsstrecken kauft kaum jemand. Ferienziele mit Pauschalangebot werden attraktiver. Das Büro kostet $80k pro Woche.${(S.model || 'network') === 'leisure' ? ' Als Ferienairline verkaufst du deutlich mehr Pakete.' : ''}</p>
      <label class="field"><span>Marge auf den Hotelpreis<b id="tm-l">${Math.round(T.margin * 100)} %</b></span><input type="range" min="5" max="35" step="1" value="${Math.round(T.margin * 100)}" data-tourm="1"></label>
      ${T.on && L ? `<p class="muted">Letzte Woche: <b class="num">${money(pk)}</b> Marge aus etwa ${fmt(n)} Paketen.</p>` : ''}</section>`;
  }
  function ffpCard() {
    const F = S.ffp || { on: false }, L = S.last;
    return `<section class="card"><div class="cardhead"><h2>Vielfliegerprogramm</h2><button class="btn small${F.on ? ' primary' : ''}" data-a="ffp" aria-pressed="${!!F.on}">${F.on ? 'An' : 'Aus'}</button></div>
      <p class="muted">Gäste sammeln Meilen und kommen wieder, besonders Geschäftsreisende. Der Nutzen wächst mit der Zahl der Mitglieder und der Ziele in deinem Netz. Meilen kosten dich pro Passagier etwas, dazu $150k pro Woche für den Betrieb. Aufbau einmalig $15 Mio.</p>
      ${F.on ? `<section class="kpis small">${kpi('Mitglieder', fmt(F.members || 0), '', 'wachsen mit jedem Passagier')}${kpi('Kosten', L && L.cost.ffp ? money(L.cost.ffp) : '–', '', 'pro Woche, inkl. Meilen')}${kpi('Meilenverkauf', L && L.ffpRev ? money(L.ffpRev) : '–', L && L.ffpRev ? 'good' : '', 'an die Kreditkarten-Bank')}</section>` : ''}
      <label class="auto"><input type="checkbox" data-ffpcard="1" ${F.card ? 'checked' : ''} ${F.on ? '' : 'disabled'}><span><b>Co-Branding-Kreditkarte</b> mit einer Bank (Lancierung $5 Mio.): Die Bank kauft laufend Meilen für ihre Kartenkunden, und es kommen mehr Mitglieder dazu. Bei Delta bringt das rund $34 pro Passagier (CarTrawler Yearbook 2024). Rechnet sich nach ein bis zwei Jahren.</span></label></section>`;
  }
  function rmCard() {
    const L = S.last, rm = S.rm || { sys: 'none', ob: 0 };
    return `<section class="card"><h2>Revenue Management</h2>
      <p class="muted">Wie du deine Sitze verkaufst. Ein gutes RM-System holt auf vollen Flügen mehr Geld (späte Buchungsklassen sind teurer) und füllt leere Flüge mit Spartarifen. Es kostet eine feste Gebühr pro Woche.</p>
      <div class="types">${Object.entries(G.RM_SYS).map(([k, v]) => `<article class="type${rm.sys === k ? ' on' : ''}"><h3>${esc(v.name)}</h3><p class="muted">${esc(v.info)}</p><dl class="facts tight"><dt>Kosten</dt><dd class="num">${v.cost ? money(v.cost) + ' pro Woche' : 'keine'}</dd></dl><div class="actions">${rm.sys === k ? '<span class="good">Aktiv</span>' : `<button class="btn small" data-a="rmsys" data-v="${k}">Wählen</button>`}</div></article>`).join('')}</div>
      <h3>Überbuchung</h3>
      <p class="muted">Im Schnitt erscheinen 3 bis 10 % der Gäste nicht (Geschäftsreisende öfter als Ferienreisende). Wer überbucht, verkauft diese Plätze nochmals. Zu viel überbucht: Gäste werden abgewiesen. Das kostet $250 bis $600 Entschädigung pro Person und schadet dem Ruf.</p>
      <label class="field"><span>Überbuchung<b id="rmob-l">${Math.round(rm.ob * 100)} %</b></span><input type="range" min="0" max="15" step="1" value="${Math.round(rm.ob * 100)}" data-rmob="1"></label>
      ${L && L.denied ? `<p class="${L.denied / Math.max(1, L.pax) > 0.005 ? 'warn' : 'muted'}">Letzte Woche abgewiesen: <b class="num">${fmt(L.denied)}</b> Passagiere (${(L.denied / Math.max(1, L.pax) * 100).toFixed(2).replace('.', ',')} %), Entschädigung ${money(L.cost.denied || 0)}.</p>` : ''}
    </section>`;
  }
  // Zusatzverkäufe (Ancillaries)
  function ancLabel(k, v) { const A = G.ANC[k]; return A.unit ? `${v} % vom Preisunterschied` : v > 0 ? `$${v} pro Flug` : 'gratis'; }
  function ancCard() {
    const L = S.last, by = (L && L.ancBy) || {}, nn = (L && L.ancN) || {}, pax = L ? Math.max(1, L.pax) : 1;
    const total = L ? (L.ancRev || 0) - ((L.ancBy || {}).pkg || 0) : 0, ticket = L ? (L.routeRevenue != null ? L.routeRevenue : L.revenue) - (L.cargoRev || 0) - total : 0;
    const rep = G.ancRep(S);
    const rows = Object.entries(G.ANC).map(([k, A]) => {
      const a = S.anc[k], on = a.on;
      const stat = on && L && (by[k] || nn[k]) ? `<small class="ancstat">Letzte Woche: <b class="num">${money(by[k] || 0)}</b>${k === 'upg' ? ` · ${fmt(nn[k] || 0)} Upgrades` : k === 'partner' ? '' : ` · ${Math.round((nn[k] || 0) / pax * 100)} % der Passagiere kaufen`}</small>` : '';
      return `<div class="ancrow${on ? ' on' : ''}">
        <div class="anchead"><span><b>${esc(A.name)}</b><small>${esc(A.cls)}${A.rep ? ` · Ruf ${A.rep}` : ''}</small></span>
          <button class="btn small${on ? ' primary' : ''}" data-a="anc" data-k="${k}" aria-pressed="${on}">${on ? 'An' : 'Aus'}</button></div>
        <p class="muted">${esc(A.info)}</p>
        ${A.noPrice ? '' : `<label class="field"><span>${A.unit ? 'Preis' : 'Preis'}<b id="al-${k}">${ancLabel(k, a.price)}</b></span>
          <input type="range" min="${A.min}" max="${A.max}" step="${A.step}" value="${a.price}" data-anc="${k}"></label>`}
        ${stat}</div>`;
    }).join('');
    return `<section class="card"><h2>Zusatzverkäufe</h2>
      <p class="muted">Gepäck, Sitzplätze, Essen und mehr gegen Aufpreis. Jede Gebühr bringt Umsatz pro Passagier, kann aber Gäste zur Konkurrenz treiben. Auf vollen Strecken stört das kaum, auf Strecken mit viel freier Konkurrenz schon. Die Routen-Schätzung rechnet alles mit.</p>
      ${L ? `<section class="kpis small">
        ${kpi('Zusatzerlös', money(total), total > 0 ? 'good' : '', 'letzte Woche')}
        ${kpi('Pro Passagier', '$' + (total / pax).toFixed(2).replace('.', ','), '', 'pro Flug')}
        ${kpi('Anteil am Umsatz', ticket > 0 ? (total / (ticket + total) * 100).toFixed(1).replace('.', ',') + ' %' : '–', '', 'Tickets plus Zusatz')}
        ${kpi('Wirkung auf Ruf', rep ? String(rep) : '0', rep < 0 ? 'warn' : '', 'durch unbeliebte Gebühren')}
      </section>` : ''}
      <div class="ancs">${rows}</div>
      <p class="muted">Zum Vergleich aus dem CarTrawler Yearbook of Ancillary Revenue 2024 (pro Passagier, inklusive Vielfliegerprogramm): Jet2 $96, Spirit $69, United $58. Bei den aggressivsten Airlines macht das bis etwa die Hälfte vom Umsatz aus.</p>
    </section>`;
  }
  function sheetExport() {
    let code = '';
    try { code = btoa(unescape(encodeURIComponent(JSON.stringify(S, clean)))); } catch (e) { code = ''; }
    return `<h2>Spielstand-Code</h2><p class="muted">Kopiere diesen Code. Auf dem anderen Gerät: Finanzen → Code einfügen.</p>
      <textarea id="exportcode" rows="6" readonly>${code}</textarea>
      <div class="actions"><button class="btn primary" data-a="copy">Kopieren</button></div>`;
  }
  function sheetImport() {
    return `<h2>Spielstand einfügen</h2><textarea id="importcode" rows="6" placeholder="Code hier einfügen"></textarea>
      <div class="actions"><button class="btn primary" data-a="doimport">Laden</button></div>`;
  }
