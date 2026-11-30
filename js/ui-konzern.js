// Airlinespieli – Oberfläche: Konzern-Cockpit und Fenster einer Tochter (Phase 3a)
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  function subStatus(x) {
    if (x.t.sold) return `<span class="chip">verkauft an ${esc(x.t.sold.to)}</span>`;
    if (!x.active) return `<span class="chip">noch kein Geschäft</span>`;
    if (x.k === 'airline') return `<span class="chip good">du führst selbst</span>`;
    if (x.t.chef) return `<span class="chip good">delegiert · ${esc(x.t.chef.name)} ${stars(x.t.chef.stars)} · ${G.STRAT[x.t.strat].name}</span>`;
    return `<span class="chip">Holding führt direkt</span>`;
  }

  // ---------- Cockpit ----------
  function vKonzern() {
    const V = G.konzernView(S), K = V.K, L = S.last;
    let h = `<div class="bar"><h1>${esc(K.name)}</h1><button class="btn small ghost" data-a="sub" data-k="holding">Umbenennen</button></div>
      <section class="kpis">
        ${kpi('Konzernwert', money(V.total), '', `Töchter + Kasse + Depot${V.stakeVal ? ' + Beteiligungen' : ''} − Kredit`)}
        ${kpi('Firmenwert der Töchter', money(V.sumVal), '', `${V.subs.filter(x => x.owned && x.active).length} aktive Töchter`)}
        ${kpi('Konzernergebnis letzte Woche', L ? money(L.profit) : '–', L ? (L.profit >= 0 ? 'good' : 'bad') : '')}
        ${kpi('Mitarbeitende', fmt(V.subs.reduce((a, x) => a + x.staff, 0)), '', 'alle Töchter, ohne Chefs')}
      </section>
      <section class="card"><div class="cardhead"><h2>Töchter</h2><span class="muted">Ergebnis letzte 13 Wochen, inkl. Konzern-Verrechnung</span></div>
      <div class="tablewrap"><table><thead><tr><th>Tochter</th><th>Führung</th><th>Umsatz 13 W.</th><th>Ergebnis 13 W.</th><th>Firmenwert</th><th>Personal</th><th></th></tr></thead><tbody>
      ${V.subs.map(x => `<tr${!x.active || !x.owned ? ' class="muted"' : ''}><td><b>${esc(x.t.name)}</b><br><span class="muted">${esc(x.def.kind)}</span></td><td>${subStatus(x)}</td>
        <td class="num">${x.owned ? money(x.r13) : '–'}</td><td class="num ${x.p13 >= 0 ? 'good' : 'bad'}">${x.owned ? money(x.p13) : '–'}</td><td class="num">${x.owned ? money(x.value) : '–'}</td><td class="num">${x.owned ? fmt(x.staff) : '–'}</td>
        <td><button class="btn small" data-a="sub" data-k="${x.k}">Öffnen</button></td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted">Töchter ohne Geschäft werden aktiv, sobald du das Geschäft einschaltest (z. B. Pauschalreisen unter Marketing). Mit einem Chef läuft eine Tochter allein und meldet nur Fehler und schlechte Quartale.</p></section>`;
    h += brandCard() + stakeCard() + ctrlCard(); // ctrlCard: ui-boerse.js
    h += `<section class="card"><h2>Synergien</h2>${V.syn.length ? `<ul class="log">${V.syn.map(r => `<li class="l-${r.bad ? 'bad' : r.good ? 'good' : 'info'}">${esc(r.m)}</li>`).join('')}</ul>` : '<p class="empty">Noch keine Verbindungen. Sie entstehen, sobald mehrere Töchter Geschäft haben.</p>'}</section>`;
    h += `<section class="card"><h2>Konzern-Verrechnung</h2>
      <p class="muted">Töchter verrechnen sich ihre Leistungen. <b>Marktpreis</b>: die Tochter verdient normal, ihr Firmenwert steigt. <b>Vorzugspreis</b>: die Abnehmerin spart und bekommt Vorrang (sichtbar unter Synergien), aber die Tochter verliert Geld und Qualität (Kosten steigen langsam). Im Konzern heben sich die Zahlungen auf.</p>
      ${V.ic.length ? `<div class="tablewrap"><table><thead><tr><th>Leistung</th><th>von → an</th><th>Preis</th><th>letzte Woche</th></tr></thead><tbody>
      ${V.ic.map(r => `<tr><td>${esc(r.what)}</td><td>${esc(r.from)} → ${esc(r.to)}</td><td>${r.fixed ? `fest ${Math.round(r.mk * 100)} % des Frachtumsatzes` : r.sold ? 'Marktpreis (extern)' : `<button class="btn small${r.price === 'markt' ? ' primary' : ''}" data-a="kzprice" data-k="${r.k}" data-v="markt">Markt ${r.mk > 0 ? '+' : ''}${Math.round(r.mk * 100)} %</button> <button class="btn small${r.price === 'vorzug' ? ' primary' : ''}" data-a="kzprice" data-k="${r.k}" data-v="vorzug">Vorzug ${r.vz > 0 ? '+' : '−'}${Math.round(Math.abs(r.vz) * 100)} %</button>`}</td><td class="num">${money(r.amount)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">Noch keine Verrechnung. Sie beginnt, sobald Technik, Vielfliegerprogramm oder Hotels aktiv sind.</p>'}</section>`;
    if (K.log.length) h += `<section class="card"><h2>Meldungen der Töchter</h2><ul class="log">${K.log.slice(0, 12).map(l => `<li class="l-${l.t}"><span class="lw">${G.weekLabel(S, l.w).replace('KW ', 'KW')}</span>${esc(l.m)}</li>`).join('')}</ul></section>`;
    return h;
  }

  // ---------- Fenster einer Tochter ----------
  function sheetSub(k) {
    return () => {
      const V = G.konzernView(S), K = V.K;
      if (k === 'holding') return `<h2>Holding umbenennen</h2>
        <label class="field"><span>Name</span><input type="text" id="kzname" maxlength="40" value="${esc(K.name)}"></label>
        <div class="actions"><button class="btn primary" data-a="kzrename" data-k="holding">Speichern</button></div>`;
      const x = V.subs.find(q => q.k === k), t = x.t, D = x.def, l = x.last;
      let h = `<h2>${esc(t.name)}</h2><p class="muted">${esc(D.kind)} · ${esc(D.info)}</p><p>${subStatus(x)}</p>`;
      if (t.sold) {
        const rp = G.rebuyPrice(S, k), wait = 13 - (S.week - t.sold.w);
        return h + `<section class="card"><p>Verkauft in ${G.weekLabel(S, t.sold.w)} für ${money(t.sold.price)}. Ihr Gewinn gehört ${esc(t.sold.to)}; du bezahlst ihre Leistungen zum Marktpreis.</p>
          <div class="actions"><button class="btn${confirmKey === 'rb' + k ? ' danger' : ''}" data-a="kzrebuy" data-k="${k}" ${wait > 0 ? 'disabled' : ''}>${wait > 0 ? `Rückkauf frühestens in ${wait} Wochen` : confirmKey === 'rb' + k ? `Wirklich für ${money(rp)} zurückkaufen?` : `Zurückkaufen (${money(rp)})`}</button></div></section>`;
      }
      // Erfolgsrechnung
      h += `<section class="card"><h3>Erfolgsrechnung letzte Woche</h3>${l ? `<table class="pl"><tbody>
        <tr class="in"><td>Umsatz mit Dritten</td><td class="num">${money(l.ext)}</td></tr>
        ${l.icIn ? `<tr class="in"><td>Umsatz im Konzern (Verrechnung)</td><td class="num">${money(l.icIn)}</td></tr>` : ''}
        <tr><td>Eigene Kosten</td><td class="num">${money(-l.cost)}</td></tr>
        ${l.icOut ? `<tr><td>Leistungen anderer Töchter</td><td class="num">${money(-l.icOut)}</td></tr>` : ''}
        ${l.chef ? `<tr><td>Lohn Chef</td><td class="num">${money(-l.chef)}</td></tr>` : ''}
        ${l.fx ? `<tr><td>${l.fx > 0 ? 'Qualität, Fehler, Strategie, Marktpreise' : 'Strategie und Effizienz'}</td><td class="num">${money(-l.fx)}</td></tr>` : ''}
        <tr class="sum"><td><b>Ergebnis</b></td><td class="num ${l.profit >= 0 ? 'good' : 'bad'}"><b>${money(l.profit)}</b></td></tr></tbody></table>` : '<p class="empty">Zahlen nach der nächsten Woche.</p>'}
        ${t.hist.length > 1 ? bars(t.hist.slice(-26).map(q => q.profit), { label: 'Ergebnis pro Woche' }) : ''}</section>`;
      // Bilanz light
      h += `<section class="card"><h3>Bilanz und Wert</h3><section class="kpis small">
        ${kpi('Vermögen', money(x.bal.assets))}${kpi('Schulden', money(x.bal.debts), x.bal.debts ? 'warn' : '', k === 'loyalty' ? 'offene Meilen der Mitglieder' : k === 'tour' ? 'Anzahlungen der Kunden' : k === 'airline' ? 'offene Raten' : '')}
        ${kpi('Firmenwert', money(x.value), '', `${D.mult}× Jahresgewinn${t.chef && t.strat === 'wachstum' ? ', +15 % Wachstum' : ''}`)}${kpi('Qualität', Math.round(t.q * 100) + ' %', t.q < 0.97 ? 'bad' : t.q > 1.02 ? 'good' : '', t.q < 1 ? `Kosten +${Math.round((1 - t.q) * 50)} %` : t.q > 1 ? `Kosten −${Math.round((t.q - 1) * 50)} %` : 'normal')}
        </section><p class="muted">Personal: ca. ${fmt(x.staff)}. Steuerung im Bereich <a href="#" data-a="go" data-v="${D.area}">${esc(D.areaL)}</a>.</p></section>`;
      if (k === 'airline') return h + `<section class="card"><p>Die Airline ist das Herz des Konzerns: Du führst sie selbst über Routen, Flotte und Preise.${S.name !== t.name ? '' : ''}</p>${renameBox(k, t.name)}</section>`;
      // Chef und Strategie
      h += `<section class="card"><h3>Führung</h3>`;
      if (t.chef) {
        h += `<p><b>${esc(t.chef.name)}</b> ${stars(t.chef.stars)} · seit ${G.weekLabel(S, t.chef.since)} · Lohn ${money(G.CHEF_PAY(t.chef.stars))}/Woche</p>
          <p class="muted">Fehlerrisiko ${Math.round((0.03 * (5 - t.chef.stars) / 4 + (t.strat === 'sanieren' ? 0.012 : 0)) * 1000) / 10} % pro Woche. Volumen ${Math.round((t.vol - 1) * 1000) / 10} %, Kosten je Einheit ${Math.round((t.eff - 1) * 1000) / 10} %.</p>
          <div class="actions">${Object.keys(G.STRAT).map(st => `<button class="btn small${t.strat === st ? ' primary' : ''}" data-a="kzstrat" data-k="${k}" data-v="${st}" title="${esc(G.STRAT[st].info)}">${G.STRAT[st].name}</button>`).join('')}</div>
          <p class="muted">${esc(G.STRAT[t.strat].info)}</p>
          <div class="actions"><button class="btn small${confirmKey === 'fire' + k ? ' danger' : ' ghost'}" data-a="kzfire" data-k="${k}">${confirmKey === 'fire' + k ? `Wirklich entlassen? Abfindung ${money(G.CHEF_PAY(t.chef.stars) * 12)}` : 'Chef entlassen'}</button></div>
          <p><b>Auto-Manager</b> <span class="seg"><button data-a="kzauto" data-k="${k}" data-v="true" aria-pressed="${t.auto !== false}">an</button><button data-a="kzauto" data-k="${k}" data-v="false" aria-pressed="${t.auto === false}">aus</button></span>
          <small class="muted">${t.auto === false ? `${esc(t.chef.name)} meldet nur, du entscheidest Angebote, Preise und Ausbauten selbst.` : `${esc(t.chef.name)} entscheidet Angebote, Preise und Ausbauten selbst.`}</small></p>
          <p><b>Aktienoptionen</b> ${optSeg('sub:' + k, t.chef.opt)} <small class="muted">Mehr Wirkung, weniger Fehler; kostet dich jedes Quartal Anteile an der Holding.</small></p>`;
      } else {
        h += `<p class="muted">Die Holding führt ${esc(t.name)} direkt: kein Chef-Lohn, keine Fehler, aber auch keine Strategie. Ein Chef lässt die Tochter allein laufen; gute Chefs (mehr Sterne) kosten mehr und machen weniger Fehler. Antrittsprämie: 4 Wochenlöhne.</p>`;
        const C = K.cands && K.cands.k === k ? K.cands.list : null;
        if (C) h += `<div class="tablewrap"><table><tbody>${C.map((c, i) => `<tr><td><b>${esc(c.name)}</b></td><td>${stars(c.stars)}</td><td class="num">${money(c.pay)}/Woche</td><td><button class="btn small primary" data-a="kzhire" data-k="${k}" data-i="${i}">Einstellen</button></td></tr>`).join('')}</tbody></table></div>`;
        else h += `<div class="actions"><button class="btn" data-a="kzcand" data-k="${k}" ${x.active ? '' : 'disabled'}>Chef suchen</button></div>`;
      }
      h += `</section>`;
      // Minderheitsaktionär (Investor)
      if (D.sell) {
        const M = t.minor;
        h += `<section class="card"><h3>Investor aufnehmen</h3>`;
        if (M && M.listed) h += `<p>${Math.round(M.pct * 100)} % sind an der Börse (seit ${G.weekLabel(S, M.w)}, Erlös ${money(M.price)}). Börsenwert heute <b>${money(M.listed.cap)}</b> (beim Börsengang ${money(M.listed.cap0)}). An die Publikumsaktionäre ausgeschüttet: ${money(M.paid || 0)}.</p>${spark(M.listed.hist)}
          <div class="actions"><button class="btn small${confirmKey === 'mb' + k ? ' danger' : ''}" data-a="kzminorbuy" data-k="${k}">${confirmKey === 'mb' + k ? 'Wirklich zurückkaufen?' : 'Von der Börse nehmen (Aktien zurückkaufen, +15 %)'}</button></div>`;
        else if (M) h += `<p>${esc(M.to)} hält <b>${Math.round(M.pct * 100)} %</b> seit ${G.weekLabel(S, M.w)} (bezahlt ${money(M.price)}). Bisher an ihn ausgeschüttet: ${money(M.paid || 0)}. Vorzugspreise sind gesperrt.</p>
          <div class="actions"><button class="btn small${confirmKey === 'mb' + k ? ' danger' : ''}" data-a="kzminorbuy" data-k="${k}">${confirmKey === 'mb' + k ? 'Wirklich zurückkaufen?' : 'Anteil zurückkaufen (+15 % auf den Wert)'}</button></div>`;
        else h += `<p class="muted">Ein Investor kauft einen Teil der Tochter: sofort Geld (90 % des anteiligen Firmenwerts), danach bekommt er seinen Anteil am Gewinn, und Vorzugspreise sind nicht mehr erlaubt. Die Tochter bleibt unter deiner Kontrolle.</p>
          <div class="actions">${G.MINOR.steps.map(p => `<button class="btn small" data-a="kzminor" data-k="${k}" data-v="${p}">${Math.round(p * 100)} % verkaufen (ca. ${money(x.value * p * G.MINOR.cut)})</button>`).join('')}</div>
          <p class="muted"><b>Oder an die Börse:</b> Publikumsaktionäre zahlen den vollen Firmenwert mal Börsenstimmung (heute ${S.bx.mood >= 0 ? 'gut' : 'schwach'}), minus 3 % Bankkosten. Braucht 13 Wochen Gewinn und mindestens $10 Mio. Wert.</p>
          <div class="actions">${[0.25, 0.49].map(p => `<button class="btn small" data-a="bxsubipo" data-k="${k}" data-v="${p}">${Math.round(p * 100)} % an die Börse (ca. ${money(x.value * p * Math.exp(0.25 * S.bx.mood) * 0.97)})</button>`).join('')}</div>`;
        h += `</section>`;
      }
      // Verkauf
      if (D.sell) {
        const O = K.offers && K.offers.k === k ? K.offers : null;
        h += `<section class="card"><h3>Verkaufen</h3>`;
        if (O) h += `<p class="muted">Firmenwert ${money(O.value)}. Angebote gültig bis ${G.weekLabel(S, O.until)}. Nachverhandeln bringt 3–8 % mehr, aber der Käufer kann aussteigen.</p>
          <div class="tablewrap"><table><tbody>${O.bids.map((b, i) => `<tr><td>${esc(b.who)}</td><td class="num">${money(b.price)}</td><td><button class="btn small" data-a="kzhaggle" data-i="${i}">Nachverhandeln</button>
          <button class="btn small${confirmKey === 'sell' + i ? ' danger' : ' primary'}" data-a="kzsell" data-i="${i}">${confirmKey === 'sell' + i ? 'Wirklich verkaufen?' : 'Annehmen'}</button></td></tr>`).join('') || '<tr><td>Alle Käufer sind abgesprungen.</td></tr>'}</tbody></table></div>`;
        else h += `<p class="muted">Käufer bieten rund um den Firmenwert. Nach dem Verkauf gehört der Gewinn dem Käufer, ihre Leistungen bezahlst du zum Marktpreis, und die Synergie fällt weg. Rückkauf frühestens nach 13 Wochen, mit Aufpreis.</p>
          <div class="actions"><button class="btn" data-a="kzoffers" data-k="${k}">Käufer suchen</button></div>`;
        h += `</section>`;
      }
      return h + `<section class="card">${renameBox(k, t.name)}</section>`;
    };
  }
  const renameBox = (k, n) => `<label class="field"><span>Name der Tochter</span><input type="text" id="kzname" maxlength="40" value="${esc(n)}"></label>
    <div class="actions"><button class="btn small" data-a="kzrename" data-k="${k}">Umbenennen</button></div>`;

  // ---------- Phase 3b: Marken ----------
  const mName = m => (G.MODELS[m] || G.MODELS.network).name;
  function brandCard() {
    const B = G.brandView(S), free = (S.brands || []).length < G.BRAND.max;
    return `<section class="card"><div class="cardhead"><h2>Airline-Marken</h2><span class="muted">letzte Woche, Routenergebnis inkl. verteilter Kosten</span></div>
      <div class="tablewrap"><table><thead><tr><th>Marke</th><th>Modell</th><th>Stationen</th><th>Routen</th><th>Flotte</th><th>Umsatz</th><th>Ergebnis</th><th>an eigene Marke verloren</th><th></th></tr></thead><tbody>
      ${B.map(x => `<tr${x.ready ? '' : ' class="muted"'}><td><b>${esc(x.b.name)}</b>${x.b.main ? '<br><span class="muted">Hauptmarke</span>' : x.b.how === 'gekauft' ? '<br><span class="muted">gekauft</span>' : ''}</td><td>${esc(x.model.name)}</td>
        <td>${x.b.bases.map(c => `<span class="code">${c}</span>`).join(' ')}</td><td class="num">${x.routes}</td><td class="num">${x.fleet}</td><td class="num">${money(x.rev)}</td>
        <td class="num ${x.profit >= 0 ? 'good' : 'bad'}">${x.ready ? money(x.profit) : `Bewilligung ab ${G.weekLabel(S, x.b.ready)}`}</td><td class="num ${x.cannib >= 1 ? 'warn' : ''}">${x.cannib >= 1 ? fmt(x.cannib) + ' Pass.' : '–'}</td>
        <td><button class="btn small" data-a="brand" data-v="${x.b.id}">Öffnen</button></td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted">Jede Marke fliegt mit ihrem eigenen Geschäftsmodell: Billigmarken haben mehr Sitze und tiefere Kosten, schrecken aber Geschäftsreisende ab. Fliegen zwei eigene Marken dieselbe Strecke, nehmen sie sich gegenseitig Passagiere weg (Spalte rechts). Jede weitere Marke kostet ${money(G.BRAND.fix)} pro Woche Führung und Bewilligung.</p>
      <div class="actions"><button class="btn" data-a="brandfound" ${free ? '' : 'disabled'}>Neue Marke gründen</button><button class="btn" data-a="brandbuy" ${free ? '' : 'disabled'}>Airline kaufen</button>${free ? '' : `<span class="muted">Höchstens ${G.BRAND.max + 1} Marken.</span>`}</div></section>`;
  }
  function sheetFound() {
    const m = draft.bm || 'lcc', base = draft.bb || S.hub;
    return `<h2>Neue Airline-Marke gründen</h2>
      <label class="field"><span>Name der Marke</span><input type="text" id="brandname" maxlength="40" value="${esc(draft.bn || '')}" placeholder="z. B. Alpen Low"></label>
      <h3>Geschäftsmodell</h3><div class="types">${Object.keys(G.MODELS).map(k => `<article class="type${m === k ? ' on' : ''}"><h3>${esc(G.MODELS[k].name)}</h3><p class="muted">${esc(G.MODELS[k].info)}</p>
        <p>Gründung <b>${money(G.BRAND.found[k] || 15e6)}</b></p><button class="btn small${m === k ? ' primary' : ''}" data-a="bfm" data-v="${k}">${m === k ? 'Gewählt' : 'Wählen'}</button></article>`).join('')}</div>
      <h3>Heimatbasis</h3><div class="actions">${Object.keys(S.bases).map(c => `<button class="btn small${base === c ? ' primary' : ''}" data-a="bfb" data-v="${c}">${c} ${esc(AP[c].city)}</button>`).join('')}</div>
      <p class="muted">Die Betriebsbewilligung (AOC) dauert ${G.BRAND.aoc} Wochen. Danach legst du Routen an und wählst dabei die Marke. Weitere Stationen an deinen Basen kosten je ${money(G.BRAND.base)}.</p>
      <div class="actions"><button class="btn primary" data-a="bfgo">Gründen für ${money(G.BRAND.found[m] || 15e6)}</button></div>`;
  }
  function sheetBuyBrand() {
    const O = S.brandOffers && S.week <= S.brandOffers.until ? S.brandOffers : null;
    let h = `<h2>Airline kaufen</h2><p class="muted">Kleine, nicht börsenkotierte Airlines, die zu deinen Basen fliegen. Du übernimmst die Marke, eine Flotte (gebraucht, im Eigentum), ihre Strecken ab ihrer Heimat samt Slots und ihre Kunden. Die Heimat wird deine Basis. Die Marke behält ihr Geschäftsmodell.</p>`;
    if (!O) return h + `<div class="actions"><button class="btn primary" data-a="bboffers">Angebote einholen</button></div>`;
    return h + `<p class="muted">Angebote gültig bis ${G.weekLabel(S, O.until)}. Der Preis gilt für alle Strecken; was sich nicht übernehmen lässt (volle Slots, Nachtsperre), wird abgezogen.</p>
      <div class="tablewrap"><table><thead><tr><th>Airline</th><th>Heimat</th><th>Modell</th><th>Strecken</th><th>Preis</th><th></th></tr></thead><tbody>
      ${O.list.map((o, i) => `<tr><td><b>${esc(o.name)}</b></td><td>${o.hub} ${esc(AP[o.hub].city)}${S.bases[o.hub] ? '' : ' <span class="chip">neue Basis</span>'}</td><td>${esc(mName(o.model))}</td><td>${o.dests.map(c => `<span class="code">${c}</span>`).join(' ')}</td><td class="num">${money(o.price)}</td>
        <td><button class="btn small${confirmKey === 'bb' + i ? ' danger' : ' primary'}" data-a="bbgo" data-i="${i}">${confirmKey === 'bb' + i ? 'Wirklich kaufen?' : 'Kaufen'}</button></td></tr>`).join('')}</tbody></table></div>`;
  }
  function sheetBrand(id) {
    return () => {
      const x = G.brandView(S).find(q => q.b.id === id); if (!x) return '<p>Marke nicht mehr da.</p>';
      const b = x.b;
      let h = `<h2>${esc(b.name)}</h2><p class="muted">${esc(x.model.name)} · ${esc(x.model.info)}</p>
        <section class="kpis small">${kpi('Routen', fmt(x.routes))}${kpi('Flotte', fmt(x.fleet))}${kpi('Ergebnis letzte Woche', money(x.profit), x.profit >= 0 ? 'good' : 'bad', b.main ? '' : `inkl. ${money(G.BRAND.fix)} Führung`)}${kpi('An eigene Marke verloren', fmt(x.cannib) + ' Pass.', x.cannib >= 1 ? 'warn' : '')}</section>`;
      const rts = S.routes.filter(r => (r.brand || 'main') === id);
      if (rts.length) h += `<section class="card"><h3>Routen</h3><div class="chips">${rts.map(r => `<button class="basechip" data-a="route" data-id="${r.id}"><span class="code">${r.a}–${r.b}</span>${r.last ? ` <small class="${r.last.profit >= 0 ? 'good' : 'bad'}">${money(r.last.profit)}</small>` : ''}</button>`).join('')}</div></section>`;
      if (b.main) return h + `<section class="card"><p>Die Hauptmarke fliegt an allen Basen. Ihr Geschäftsmodell änderst du unter <a href="#" data-a="go" data-v="marketing">Marketing</a>.</p>
        <label class="field"><span>Name</span><input type="text" id="brandname" maxlength="40" value="${esc(b.name)}"></label><div class="actions"><button class="btn small" data-a="brename" data-v="main">Umbenennen</button></div></section>`;
      const cool = 52 - (S.week - (b.modelSince || b.since));
      h += `<section class="card"><h3>Stationen</h3><p>${b.bases.map(c => `<span class="code">${c}</span> ${esc(AP[c].city)}`).join(', ')}</p>
        ${Object.keys(S.bases).filter(c => !b.bases.includes(c)).length ? `<div class="actions">${Object.keys(S.bases).filter(c => !b.bases.includes(c)).map(c => `<button class="btn small" data-a="bbase" data-v="${id}" data-c="${c}">+ ${c} (${money(G.BRAND.base)})</button>`).join('')}</div>` : '<p class="muted">An allen deinen Basen vertreten. Neue Basen eröffnest du unter Basis & Land.</p>'}</section>
        <section class="card"><h3>Geschäftsmodell</h3><div class="actions">${Object.keys(G.MODELS).map(k => `<button class="btn small${b.model === k ? ' primary' : ''}" data-a="bmodel" data-v="${id}" data-m="${k}" ${b.model === k || cool > 0 ? 'disabled' : ''} title="${esc(G.MODELS[k].info)}">${esc(G.MODELS[k].name)}</button>`).join('')}</div>
        <p class="muted">${cool > 0 ? `Nächster Wechsel in ${cool} Wochen möglich.` : `Umbau kostet ${Math.round(G.BRAND.remodel * 100)} % der Gründungskosten des neuen Modells.`}</p></section>
        <section class="card"><label class="field"><span>Name</span><input type="text" id="brandname" maxlength="40" value="${esc(b.name)}"></label>
        <div class="actions"><button class="btn small" data-a="brename" data-v="${id}">Umbenennen</button>
        <button class="btn small${confirmKey === 'bm' + id ? ' danger' : ' ghost'}" data-a="bmerge" data-v="${id}">${confirmKey === 'bm' + id ? `Wirklich in ${esc(S.name)} integrieren?` : `In ${esc(S.name)} integrieren`}</button></div>
        <p class="muted">Integrieren: Routen und Flugzeuge wechseln zur Hauptmarke (Umlackieren ${money(G.BRAND.repaint)} pro geflogenes Flugzeug), doppelte Strecken werden geschlossen, die Fixkosten der Marke fallen weg.</p></section>`;
      return h;
    };
  }

  // ---------- Phase 3b: Beteiligungen und Joint Ventures ----------
  function stakeCard() {
    const st = Object.entries(S.stakes || {}), jv = S.jv || [];
    const minors = Object.entries(S.konzern.subs).filter(([k, t]) => t.minor && !t.sold);
    return `<section class="card"><div class="cardhead"><h2>Beteiligungen und Joint Ventures</h2></div>
      ${st.length ? `<div class="tablewrap"><table><thead><tr><th>Airline</th><th>Anteil</th><th>Wert deines Anteils</th><th>bezahlt</th><th>Dividenden</th><th></th></tr></thead><tbody>
      ${st.map(([n, x]) => `<tr${x.bust ? ' class="muted"' : ''}><td><b>${esc(n)}</b>${G.codeshare(S, n) ? ' <span class="chip good">Codeshare</span>' : ''}${x.bust ? ' <span class="chip bad">pleite</span>' : ''}</td><td class="num">${Math.round(x.pct * 100)} %</td>
        <td class="num">${x.bust ? '–' : money(x.pct * x.val)}</td><td class="num">${money(x.paid)}</td><td class="num">${money(x.divs || 0)}</td>
        <td><button class="btn small${confirmKey === 'ss' + n ? ' danger' : ''}" data-a="stsell" data-v="${esc(n)}">${confirmKey === 'ss' + n ? 'Wirklich?' : x.bust ? 'Ausbuchen' : 'Verkaufen'}</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Noch keine Beteiligung an anderen Airlines.</p>'}
      ${minors.length ? `<p>Investoren in deinen Töchtern: ${minors.map(([k, t]) => `${esc(t.minor.to)} hält ${Math.round(t.minor.pct * 100)} % an ${esc(t.name)}`).join('; ')}.</p>` : ''}
      ${jv.length ? `<div class="tablewrap"><table><thead><tr><th>Joint Venture</th><th>Korridor</th><th>Dein Kapazitätsanteil</th><th>Ausgleich letzte Woche</th><th></th></tr></thead><tbody>
      ${jv.map(j => `<tr><td><b>${esc(j.name)}</b>${j.cond ? `<br><span class="muted">Auflage: ${esc(j.cond)}</span>` : ''}</td><td>${esc(G.REGION_NAME[G.homeRegion(S)])} ↔ ${esc(G.REGION_NAME[j.region])}</td>
        <td class="num">${j.last ? Math.round(j.last.share * 100) + ' %' : '–'}</td><td class="num ${j.last && j.last.settle < 0 ? 'bad' : 'good'}">${j.last ? money(j.last.settle) : '–'}</td>
        <td><button class="btn small${confirmKey === 'je' + j.name ? ' danger' : ' ghost'}" data-a="jvend" data-v="${esc(j.name)}">${confirmKey === 'je' + j.name ? 'Wirklich beenden?' : 'Beenden'}</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="muted">Beteiligung an einer nicht börsenkotierten Airline: Dividende in guten Quartalen, ab ${Math.round(G.STAKE.codeshare * 100)} % Codeshare (ihre Strecken als Anschluss über deine Basen, sie greift dich nicht mehr an). Selten kauft die Airline deinen Anteil zum Marktwert zurück (dann endet der Codeshare). Börsenkotierte Airlines kaufst du an der Börse.<br>
      Joint Venture: mit einem Allianz- oder Codeshare-Partner auf einem Korridor (deine Region ↔ seine Region). Abgestimmte Flugpläne und Meilen machen dich dort beliebter, der Partner greift nicht an. Dafür teilt ihr die Erlöse nach Kapazität: Wer mehr Sitze stellt, bekommt Geld vom anderen. Die Wettbewerbsbehörde kann Auflagen machen. Aufbau ${money(G.JV.setup)}, ${money(G.JV.fix)} pro Woche.</p>
      <div class="actions"><button class="btn" data-a="stakes">Beteiligung suchen</button><button class="btn" data-a="jv">Joint Venture prüfen</button></div></section>`;
  }
  function sheetStakes() {
    const C = G.stakeCands(S);
    return `<h2>Beteiligung an einer Airline</h2><p class="muted">Nicht börsenkotierte Airlines in deinem Netz, sortiert nach Überschneidung mit deinen Strecken. Preis: Anteil × Firmenwert + ${Math.round((G.STAKE.premium - 1) * 100)} % Aufpreis. Ab ${Math.round(G.STAKE.codeshare * 100)} % Codeshare.</p>
      <div class="tablewrap"><table><thead><tr><th>Airline</th><th>Heimat</th><th>Typ</th><th>Firmenwert</th><th>dein Anteil</th><th>kaufen bis</th></tr></thead><tbody>
      ${C.map(c => `<tr><td><b>${esc(c.name)}</b></td><td>${c.hub ? `<span class="code">${c.hub}</span>` : ''}</td><td>${({ lcc: 'Billig', leisure: 'Ferien', premium: 'Premium', full: 'Netzwerk' })[c.type] || ''}</td><td class="num">${money(c.value)}</td><td class="num">${c.pct ? Math.round(c.pct * 100) + ' %' : '–'}</td>
        <td>${G.STAKE.steps.filter(p => p > c.pct).map(p => `<button class="btn small" data-a="stbuy" data-v="${esc(c.name)}" data-p="${p}">${Math.round(p * 100)} % (${money((p - c.pct) * c.value * G.STAKE.premium)})</button>`).join(' ')}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function sheetJV() {
    const A = S.jvAsk && S.week - S.jvAsk.w <= 4 ? S.jvAsk : null;
    const allies = [...new Set([...(S.alliance ? G.allianceMembers(S) : []), ...Object.keys(S.stakes || {}).filter(n => G.codeshare(S, n))])].filter(n => !(S.jv || []).some(j => j.name === n));
    let h = `<h2>Joint Venture</h2><p class="muted">Partner: Allianz-Mitglieder und Airlines mit Codeshare (Beteiligung ab ${Math.round(G.STAKE.codeshare * 100)} %). Korridor = deine Region (${esc(G.REGION_NAME[G.homeRegion(S)])}) ↔ Region des Partners. Zuerst entscheidet die Wettbewerbsbehörde.</p>`;
    if (A) h += `<section class="card"><h3>Entscheid zu ${esc(A.name)}</h3><p>${A.cond ? `<span class="warn">Genehmigung nur mit Auflage:</span> ${esc(A.cond.who)} bekommt Slots und fliegt neu ${A.cond.a}–${A.cond.b} (gemeinsam hättet ihr dort ${Math.round(A.cond.sh * 100)} % der Flüge).` : 'Genehmigt ohne Auflagen.'} Gültig bis ${G.weekLabel(S, A.w + 4)}.</p>
      <div class="actions"><button class="btn primary" data-a="jvsign">Unterschreiben (${money(G.JV.setup)})</button></div></section>`;
    h += allies.length ? `<div class="tablewrap"><table><tbody>${allies.map(n => `<tr><td><b>${esc(n)}</b></td><td>${esc(G.REGION_NAME[G.jvRegion(n, G.homeRegion(S))])}</td><td><button class="btn small" data-a="jvask" data-v="${esc(n)}">Antrag stellen</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="empty">Kein möglicher Partner. Tritt einer Allianz bei oder kaufe mindestens 25 % an einer Airline.</p>';
    return h;
  }

  // ---------- Klicks ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !S) return;
    const a = el.dataset.a, k = el.dataset.k, re = () => { if (sheetFn) $('#sheetbody').innerHTML = sheetFn(); };
    switch (a) {
      case 'sub': openSheet(sheetSub(k)); break;
      case 'kzrename': if (result(G.kz.rename(S, k, $('#kzname').value))) re(); break;
      case 'kzcand': if (result(G.kz.candidates(S, k))) re(); break;
      case 'kzhire': result(G.kz.hire(S, k, +el.dataset.i)); break;
      case 'kzfire': if (confirmKey !== 'fire' + k) { confirmKey = 'fire' + k; re(); break; } confirmKey = null; result(G.kz.fire(S, k)); break;
      case 'kzstrat': result(G.kz.strategy(S, k, el.dataset.v)); break;
      case 'kzprice': result(G.kz.price(S, k, el.dataset.v)); break;
      case 'kzoffers': result(G.kz.offers(S, k)); break;
      case 'kzhaggle': { const r = G.kz.haggle(S, +el.dataset.i); toast(r.msg, !r.ok); save(); render(); break; }
      case 'kzsell': { const i = +el.dataset.i; if (confirmKey !== 'sell' + i) { confirmKey = 'sell' + i; re(); break; } confirmKey = null; result(G.kz.sell(S, i)); break; }
      case 'kzminor': result(G.mk.minorSell(S, k, +el.dataset.v)); break;
      case 'kzminorbuy': if (confirmKey !== 'mb' + k) { confirmKey = 'mb' + k; re(); break; } confirmKey = null; result(G.mk.minorBuy(S, k)); break;
      case 'brand': openSheet(sheetBrand(el.dataset.v)); break;
      case 'brandfound': draft = {}; openSheet(sheetFound); break;
      case 'bfm': draft.bn = $('#brandname').value; draft.bm = el.dataset.v; re(); break;
      case 'bfb': draft.bn = $('#brandname').value; draft.bb = el.dataset.v; re(); break;
      case 'bfgo': if (result(G.mk.found(S, draft.bm || 'lcc', $('#brandname').value, draft.bb || S.hub))) closeSheet(); break;
      case 'brandbuy': openSheet(sheetBuyBrand); break;
      case 'bboffers': if (result(G.mk.offers(S))) re(); break;
      case 'bbgo': { const i = +el.dataset.i; if (confirmKey !== 'bb' + i) { confirmKey = 'bb' + i; re(); break; } confirmKey = null; if (result(G.mk.buy(S, i))) closeSheet(); break; }
      case 'brename': result(G.mk.rename(S, el.dataset.v, $('#brandname').value)); break;
      case 'bbase': result(G.mk.addBase(S, el.dataset.v, el.dataset.c)); break;
      case 'bmodel': result(G.mk.model(S, el.dataset.v, el.dataset.m)); break;
      case 'bmerge': { const v = el.dataset.v; if (confirmKey !== 'bm' + v) { confirmKey = 'bm' + v; re(); break; } confirmKey = null; if (result(G.mk.merge(S, v))) closeSheet(); break; }
      case 'brandpick': draft.brand = el.dataset.v; draft.ac = []; draft.auto = false; re(); break;
      case 'brandopen': draft = { from: el.dataset.f, dest: el.dataset.c, ac: [], freq: 0, pY: 100, pJ: 100, pW: 100, pF: 100, dep: 8, brand: el.dataset.v }; openSheet(sheetOpen); break;
      case 'stakes': openSheet(sheetStakes); break;
      case 'stbuy': result(G.mk.stakeBuy(S, el.dataset.v, +el.dataset.p)); break;
      case 'stsell': { const v = el.dataset.v; if (confirmKey !== 'ss' + v) { confirmKey = 'ss' + v; render(); break; } confirmKey = null; result(G.mk.stakeSell(S, v)); break; }
      case 'jv': openSheet(sheetJV); break;
      case 'jvask': { const r = G.mk.jvAsk(S, el.dataset.v); toast(r.msg, !r.ok); save(); re(); break; }
      case 'jvsign': if (result(G.mk.jvSign(S))) closeSheet(); break;
      case 'jvend': { const v = el.dataset.v; if (confirmKey !== 'je' + v) { confirmKey = 'je' + v; render(); break; } confirmKey = null; result(G.mk.jvEnd(S, v)); break; }
      case 'kzrebuy': if (confirmKey !== 'rb' + k) { confirmKey = 'rb' + k; re(); break; } confirmKey = null; result(G.kz.rebuy(S, k)); break;
    }
  });
