// Airlinespieli – Oberfläche Phase 6: Routen → Fracht (Richtungen, Frachtarten, Terminal, Verträge, Ereignisse)
'use strict';

  const cgT = x => fmt(Math.round(x || 0)) + ' t';
  const cgP = x => Math.round(x * 100) + ' %';
  function cgDirCell(d, code1, code2) {
    if (!d) return '–';
    const lf = d.cap ? d.t / d.cap : 0;
    return `${meter(d.t, d.cap || 1, lf > 0.9 ? 'good' : lf < 0.5 ? 'bad' : 'warn')} <span class="num">${cgT(d.t)} / ${cgT(d.cap)}</span>
      <br><small>${code1}→${code2} · Markt ${cgT(d.D)}${d.ct ? ` · Vertrag ${cgT(d.ct)}` : ''}${d.short ? ` · <span class="bad">fehlt ${cgT(d.short)}</span>` : ''}</small>`;
  }
  function cgCardBlock(c) {
    const st = { open: 'offen', won: 'angenommen', lost: 'abgelehnt', done: 'erledigt' }[c.state] || c.state;
    let h = `<div class="card"><div class="cardhead"><h3>${{ gross: 'Grossauftrag', zoll: 'Zollproblem', hilfe: 'Hilfsflug' }[c.type]}</h3><span class="muted">${st}${c.state === 'open' ? ' · Antwort bis ' + G.weekLabel(S, c.until) : ''}</span></div><p>${esc(c.m)}</p>`;
    if (c.state !== 'open') return h + '</div>';
    const b = (v, l, p) => `<button class="btn small${p ? ' primary' : ' ghost'}" data-a="cgcard" data-i="${c.id}" data-v="${v}">${l}</button>`;
    if (c.type === 'gross') h += `<p class="muted">Mit eigenem Frachtraum verdienst du alles, aber was nicht hineinpasst, kostet die Hälfte des Preises als Strafe – und dieser Platz fehlt dem Spotmarkt. Ein Charter-Frachter kostet ${money(c.cost)}, dafür ohne Risiko.</p>
      <div class="actions">${b('eigen', `Eigener Frachtraum · ${money(c.t * c.price)}`, c.cap >= c.t)}${b('charter', `Frachter chartern · ${money(c.t * c.price - c.cost)} Gewinn`, c.cap < c.t && c.t * c.price > c.cost)}${b('nein', 'Ablehnen')}</div>`;
    if (c.type === 'zoll') h += `<p class="muted">Ein Zollagent löst das sofort. Abwarten ist gratis, aber in 4 von 10 Fällen bleibt die Fracht hängen: Schaden${c.ph ? ' (Pharma verdirbt)' : ''} und weniger Zuverlässigkeit.</p>
      <div class="actions">${b('agent', `Zollagent · ${money(c.fee)}`, true)}${b('warten', 'Abwarten')}</div>`;
    if (c.type === 'hilfe') h += `<p class="muted">Gratis kostet ${money(c.cost)} und bringt viel Ruf. Zum Selbstkostenpreis kostet es nichts, bringt aber nur wenig.</p>
      <div class="actions">${b('gratis', `Gratis fliegen · ${money(c.cost)}, Ruf +1,5`, true)}${b('selbst', 'Selbstkostenpreis · Ruf +0,4')}${b('nein', 'Ablehnen')}</div>`;
    return h + '</div>';
  }
  function vCargo() {
    const V = G.cargoView(S), C = V.C, L = C.last || {}, CG = G.CG, name = S.konzern.subs.cargo.name;
    const lock = V.sold ? `<p class="bad">Cargo gehört ${esc(V.sold.to)}. Verträge, Terminal und Zertifikate steuert jetzt der Käufer; deine Airline erhält die Miete für den Frachtraum.</p>` : '';
    const capAll = V.routes.reduce((x, r) => x + (r.L ? r.L.cap : 0), 0);
    const ctrOn = C.ctr.filter(c => !c.one);
    let h = `<div class="bar"><h1>Fracht</h1><span class="muted">Tochter ${esc(name)} · Leitung im <a href="#" data-a="go" data-v="konzern">Konzern</a></span></div>${lock}
      <section class="kpis">${kpi('Fracht letzte Woche', cgT(L.t), '', `${cgP(capAll ? (L.t || 0) / capAll : 0)} des Frachtraums`)}${kpi('Frachtumsatz', money(L.rev || 0), '', `davon Verträge ${cgT(L.ct)}`)}
        ${kpi('Spotpreis-Index', (C.spot || 1).toFixed(2).replace('.', ','), C.spot > 1.05 ? 'good' : C.spot < 0.95 ? 'bad' : '', 'Marktpreis heute, 1,00 = normal')}${kpi('Zuverlässigkeit', Math.round(C.rel), C.rel >= 70 ? 'good' : C.rel < 50 ? 'bad' : 'warn', 'mehr Marktanteil, bessere Verträge')}</section>`;
    // Richtungen
    h += `<section class="card"><h2>Richtungen</h2><p class="muted">Fracht fliesst nicht gleich in beide Richtungen: Asien → Europa ist voll, zurück bleibt Platz. Dazu kommt die Spitze vor Weihnachten (KW 40–50, +22 % Markt, E-Commerce +60 %) und das Loch im Januar.</p>
      <div class="tablewrap"><table><thead><tr><th>Strecke</th><th>Hin</th><th>Zurück</th><th>Umsatz</th></tr></thead><tbody>
      ${V.routes.length ? V.routes.map(({ rt, L, capFr }) => `<tr><td><b>${rt.a}–${rt.b}</b><br><small>${esc(G.REG_NAME[G.cgReg(rt.a)])} ↔ ${esc(G.REG_NAME[G.cgReg(rt.b)])}${capFr ? ` · Frachter ${cgT(capFr)}` : ''} · Preis ${Math.round((rt.pC || 1) * 100)} %</small></td>
        <td>${L && L.ab ? cgDirCell(L.ab, rt.a, rt.b) : '–'}</td><td>${L && L.ba ? cgDirCell(L.ba, rt.b, rt.a) : '–'}</td><td class="num">${L ? money(L.rev) : '–'}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">Keine Strecken.</td></tr>'}
      </tbody></table></div>
      <p class="muted">Saison der nächsten 26 Wochen: ${V.season.map(x => `<span class="meter ${x > 1.1 ? 'good' : x < 0.95 ? 'bad' : ''}" style="width:8px;display:inline-block" title="${x.toFixed(2)}"><i style="width:${Math.round(x / 1.3 * 100)}%"></i></span>`).join('')} · Den Frachtpreis pro Strecke setzt du im Routen-Fenster unter «Preise und Fracht».</p></section>`;
    // Frachtarten
    h += `<section class="card"><h2>Frachtarten</h2><p class="muted">Ist der Platz knapp, lädst du die teure Ware zuerst. «Verpasst» ist Fracht, die du mit der nötigen Bedingung zusätzlich bekommen hättest.</p>
      <div class="tablewrap"><table><thead><tr><th>Art</th><th>Preis</th><th>letzte Woche</th><th>verpasst</th><th>Bedingung</th><th></th></tr></thead><tbody>
      ${V.kinds.map(x => `<tr><td><b>${esc(x.d.name)}</b><br><small>${esc(x.d.info)}</small></td><td class="num">×${x.d.y.toFixed(1).replace('.', ',')}${x.d.h ? `<br><small>+$${x.d.h}/t Abfertigung</small>` : ''}</td>
        <td class="num">${cgT(x.t)}</td><td class="num ${x.miss > 0.5 ? 'warn' : ''}">${x.miss > 0.5 ? cgT(x.miss) : '–'}</td><td><small>${esc(x.why || 'keine')}</small></td>
        <td><button class="btn small ${x.acc ? 'primary' : 'ghost'}" data-a="cgacc" data-k="${x.k}" data-v="${x.acc ? 0 : 1}" ${V.sold ? 'disabled' : ''}>${x.acc ? 'wird geladen' : 'abgelehnt'}</button></td></tr>`).join('')}</tbody></table></div>
      <h3>Zertifikate</h3><div class="tablewrap"><table><tbody>${Object.keys(CG.certs).map(c => { const D = CG.certs[c], have = C.certs[c]; return `<tr><td><b>${esc(D.name)}</b><br><small>${money(D.cost)} einmalig, ${money(D.wk)} pro Woche, ${D.weeks} Wochen bis gültig</small></td>
        <td>${have ? (have.ready <= S.week ? '<span class="good">gültig</span>' : `ab ${G.weekLabel(S, have.ready)}`) : '–'}</td><td>${V.sold ? '' : have ? `<button class="btn small ghost" data-a="cgcert" data-k="${c}" data-v="0">Aufgeben</button>` : `<button class="btn small" data-a="cgcert" data-k="${c}" data-v="1">Erwerben</button>`}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    // Terminal
    const T = CG.term[V.lvl], nx = CG.term[V.lvl + 1], B = C.term.build;
    h += `<section class="card"><h2>Frachtterminal ${esc(AP[S.hub].city)}</h2><p><b>${esc(T.name)}</b>. ${esc(T.info)}</p>
      ${Number.isFinite(T.cap) ? `<p>${meter(L.hubT || 0, T.cap, (L.hubT || 0) > T.cap ? 'bad' : 'good')} ${cgT(L.hubT)} von ${cgT(T.cap)} pro Woche${(L.hubT || 0) > T.cap ? ' – <span class="bad">überlastet: Abfertigung +40 %, mehr Schäden</span>' : ''}</p>` : `<p class="muted">Über dein Drehkreuz liefen letzte Woche ${cgT(L.hubT)}.</p>`}
      ${B ? `<p>Im Bau: ${esc(CG.term[B.lvl].name)}, fertig ${G.weekLabel(S, B.ready)}.</p>` : nx && !V.sold ? `<p class="muted">Nächste Stufe: ${esc(nx.name)} – ${esc(nx.info)} Unterhalt ${money(nx.wk)} pro Woche.</p><div class="actions"><button class="btn" data-a="cgterm">Bauen · ${money(nx.capex - T.capex)}, ${nx.weeks} Wochen</button></div>` : ''}</section>`;
    // Verträge
    h += `<section class="card"><h2>Verträge mit Spediteuren</h2><p class="muted">Ein Vertrag reserviert Platz zum Garantiepreis: sicher, wenn der Spotmarkt fällt, aber im Q4-Hoch verschenkst du Geld. Kannst du die Tonnen nicht fliegen (Flugzeug in der Werft, Route geschlossen), zahlst du Strafe und verlierst Zuverlässigkeit. Kündigen kostet 4 Wochen Vertragswert.</p>
      ${ctrOn.length ? `<div class="tablewrap"><table><thead><tr><th>Spediteur</th><th>Richtung</th><th>Menge</th><th>Preis</th><th>bis</th><th></th></tr></thead><tbody>${ctrOn.map(c => { return `<tr><td>${esc(c.who)}<br><small>${esc(CG.kinds[c.kind].name)}</small></td><td>${c.a}→${c.b}</td><td class="num">${cgT(c.t)}/Woche</td><td class="num">$${fmt(c.price)}/t<br><small>Strafe $${fmt(c.pen)}/t</small></td><td>${G.weekLabel(S, c.until)}</td><td>${V.sold ? '' : `<button class="btn small ghost" data-a="cgcancel" data-i="${c.id}">Kündigen</button>`}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">Keine laufenden Verträge.</p>'}
      <h3>Angebote</h3>${C.offers.length ? C.offers.map(o => `<div class="card"><div class="cardhead"><h3>${esc(o.who)}</h3><span class="muted">gültig bis ${G.weekLabel(S, o.until)}</span></div>
        <p>${cgT(o.t)} ${esc(CG.kinds[o.kind].name)} pro Woche ${esc(AP[o.a].city)} → ${esc(AP[o.b].city)}, ${o.weeks} Wochen, <b>$${fmt(o.price)} pro Tonne</b> (heute am Spotmarkt etwa $${fmt(G.cargoYield(o.a, o.b) * CG.kinds[o.kind].y * C.spot)}). Strafe bei Fehlmenge $${fmt(o.pen)} pro Tonne.</p>
        <div class="actions"><button class="btn small primary" data-a="cgoffer" data-i="${o.id}" data-v="ja">Annehmen · ${money(o.t * o.price)}/Woche</button>${o.haggled ? '' : `<button class="btn small" data-a="cgoffer" data-i="${o.id}" data-v="feilschen">Nachverhandeln (+6 %)</button>`}<button class="btn small ghost" data-a="cgoffer" data-i="${o.id}" data-v="nein">Ablehnen</button></div></div>`).join('') : '<p class="empty">Keine Angebote. Spediteure melden sich alle paar Wochen, wenn du Fracht fliegst.</p>'}</section>`;
    // Ereignisse
    const cards = (S.cards || []).filter(c => c.kind === 'cg');
    h += `<section class="card"><h2>Aufträge und Zwischenfälle</h2>${cards.length ? cards.slice().reverse().map(cgCardBlock).join('') : '<p class="empty">Nichts offen.</p>'}
      ${C.log.length ? `<h3>Verlauf</h3><ul class="log">${C.log.slice(0, 10).map(x => `<li class="${x.t}">${G.weekLabel(S, x.w)}: ${esc(x.m)}</li>`).join('')}</ul>` : ''}</section>`;
    return h;
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !S) return;
    switch (el.dataset.a) {
      case 'cgacc': result(G.cg.accept(S, el.dataset.k, el.dataset.v === '1')); break;
      case 'cgcert': result(G.cg.cert(S, el.dataset.k, el.dataset.v === '1')); break;
      case 'cgterm': result(G.cg.term(S)); break;
      case 'cgoffer': result(G.cg.offer(S, +el.dataset.i, el.dataset.v)); break;
      case 'cgcancel': result(G.cg.cancel(S, +el.dataset.i)); break;
      case 'cgcard': result(G.cg.card(S, +el.dataset.i, el.dataset.v)); break;
    }
  });
