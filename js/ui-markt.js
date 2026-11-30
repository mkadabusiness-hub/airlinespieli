// Airlinespieli – Oberfläche: Personal, Börse, Länderfonds, Flughäfen, Markt
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Personal ----------
  function vStaff() {
    const need = G.staffNeed(S, S.last ? S.last.pax : 0);
    const total = Object.keys(G.STAFF).reduce((x, k) => x + S.staff[k].head, 0);
    let h = `<div class="bar"><h1>Personal</h1><span class="muted">${fmt(total)} Mitarbeitende · ${money(G.staffCost(S))} Löhne pro Woche</span></div>
      <section class="card"><p>Der Lohn bestimmt die Zufriedenheit. Zufriedene Leute arbeiten produktiver (du brauchst weniger), die Kabine macht freundlicheren Service, die Technik spart Wartungskosten. Unter 35 drohen Streiks. Eingestellt oder abgebaut wird automatisch nach Flugplan; Abbau kostet 8 Wochenlöhne Abfindung und drückt die Stimmung.</p></section>
      <div class="staffgrid">`;
    for (const k in G.STAFF) {
      const g = S.staff[k], d = G.STAFF[k];
      const wk = g.head * d.wage * g.wage / 52;
      const risk = G.strikeRisk(g.sat);
      const trend = g.target > g.sat + 1 ? '↑ steigt' : g.target < g.sat - 1 ? '↓ sinkt' : '→ stabil';
      h += `<section class="card staff ${risk ? 'risk' : ''}">
        <div class="cardhead"><h2>${d.name}</h2><span class="num">${fmt(g.head)} Leute</span></div>
        <p class="muted">${d.info}. Bedarf nächste Woche: ${fmt(need[k])}.</p>
        <div class="satrow"><span>Zufriedenheit</span>${meter(g.sat, 100, g.sat >= 60 ? 'good' : g.sat >= 40 ? 'warn' : 'bad')}<b class="num">${Math.round(g.sat)}</b></div>
        <p class="muted">Ziel ${Math.round(g.target)} · ${trend}${risk ? ` · <span class="bad">Streikrisiko ${Math.round(risk * 100)} % pro Woche</span>` : ''}</p>
        <label class="field"><span>Lohn<b id="wl-${k}">${Math.round(g.wage * 100)} % · ${money(d.wage * g.wage)}/Jahr</b></span>
          <input type="range" id="wage-${k}" min="70" max="140" step="5" value="${Math.round(g.wage * 100)}" data-wage="${k}"></label>
        <div class="actions"><span class="muted">${money(wk)} pro Woche</span><button class="btn small" data-a="bonus" data-k="${k}">Bonus (2 Wochenlöhne)</button></div>
      </section>`;
    }
    return h + `</div>`;
  }

  // ---------- Börse ----------
  // Börse: vBoerse, sheetStock siehe ui-boerse.js
  function spark(v) {
    if (v.length < 2) return '<small>Verlauf ab nächster Woche</small>';
    const W = 110, H = 28, lo = Math.min(...v), hi = Math.max(...v), sp = hi - lo || 1;
    const pts = v.map((x, i) => `${(i / (v.length - 1) * W).toFixed(1)},${(H - 3 - (x - lo) / sp * (H - 6)).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" class="${v[v.length - 1] >= v[0] ? 'up' : 'down'}"/></svg>`;
  }
  // ---------- Länderfonds ----------
  const fpct = (x, d) => (x * 100).toFixed(d == null ? 1 : d).replace('.', ',') + ' %';
  function fundTeaser() {
    const v = G.fundValue(S), n = Object.keys(S.funds || {}).length;
    return `<section class="card"><div class="cardhead"><h2>Länderfonds</h2><span class="num price">${money(v)}</span></div>
      <p class="muted">${n ? `Du bist an ${n} Länderfonds beteiligt.` : 'Investiere direkt in Tourismus und Infrastruktur der Länder, in die du fliegst.'} Ab 5 % bekommst du Mitsprache, ab 15 % wirst du Staatspartner.</p>
      <div class="actions"><button class="btn" data-a="go" data-v="funds">Zu den Länderfonds</button></div></section>`;
  }
  function vFunds() {
    const ccs = G.fundCountries(S);
    const home = Object.keys(S.bases).map(b => AP[b].cc);
    ccs.sort((a, b) => (home.includes(b) - home.includes(a)) || (G.fundStake(S, b) - G.fundStake(S, a)) || G.fundDrivers(S, b).pax - G.fundDrivers(S, a).pax);
    const v = G.fundValue(S); let cost = 0; for (const cc in S.funds) cost += S.funds[cc].cost;
    let h = `<div class="bar"><h1>Länderfonds</h1><span class="muted">Beteilige dich am Tourismus der Länder, in die du fliegst</span></div>
      <section class="card"><div class="cardhead"><h2>Deine Fonds</h2><span class="num price">${money(v)}</span></div>
      <p class="muted">${v ? `Einstand ${money(cost)} · ${v - cost >= 0 ? 'Gewinn' : 'Verlust'} <b class="${v - cost >= 0 ? 'good' : 'bad'}">${money(v - cost)}</b> · Ausschüttungen bisher ${money(S.fundDivs || 0)}` : 'Noch keine Beteiligung.'}</p>
      <p class="muted">So funktioniert es: Der Kurs steigt, wenn du viele Leute ins Land bringst und die Destination ausbaust. Unruhen, Pandemien und teures Kerosin drücken ihn. Alle 13 Wochen gibt es rund 4,5 % pro Jahr Ausschüttung.</p>
      <p class="lever"><b>Wirkt nur auf:</b> Kosten (Gebühren, Hotels, Slots) und ab 15 % auf Unruhen im Land (im Trichter «Länderfonds dämpft die Unruhen»). Keine zusätzliche Nachfrage.</p>
      <div class="tiers"><div><b>Ab 5 %: ${G.FUND_TIER[1].name}</b><small>${esc(G.FUND_TIER[1].info)}</small></div><div><b>Ab 15 %: ${G.FUND_TIER[2].name}</b><small>${esc(G.FUND_TIER[2].info)}</small></div></div></section>
      <div class="strips">`;
    for (const cc of ccs) {
      const q = G.fundIdx(S, cc), hs = q.hist, prev = hs.length > 1 ? hs[hs.length - 2] : q.p, ch = q.p / prev - 1;
      const k = G.fundStake(S, cc), t = G.fundTier(S, cc), D = G.fundDrivers(S, cc);
      h += `<button class="strip stock" data-a="fund" data-id="${cc}">
        <span class="code">${cc}</span>
        <span class="city">${esc(G.ccName(cc))}<small>${home.includes(cc) ? '<b>Basisland</b> · ' : ''}${k ? `dein Anteil ${fpct(k)}${t ? ' · ' + G.FUND_TIER[t].name : ''}` : `Fonds ${money(G.fundCap(cc) * q.p / 100)} · deine Passagiere ${fmt(D.pax)}/Woche`}${D.why.length ? ` · <span class="bad">${esc(D.why.join(', '))}</span>` : ''}</small></span>
        <span class="lf">${spark(hs)}</span>
        <span class="pr num">${q.p.toFixed(1).replace('.', ',')}<small class="${ch >= 0 ? 'good' : 'bad'}">${ch >= 0 ? '+' : ''}${(ch * 100).toFixed(1).replace('.', ',')} %</small></span></button>`;
    }
    return h + `</div>`;
  }
  function sheetFund(cc) {
    const q = G.fundIdx(S, cc), h = (S.funds || {})[cc], k = G.fundStake(S, cc), t = G.fundTier(S, cc), D = G.fundDrivers(S, cc);
    const val = h ? h.u * q.p : 0, unitsAll = G.fundUnits(cc);
    const need = x => Math.max(0, Math.ceil((x * unitsAll - (h ? h.u : 0)) * q.p / 1e5) * 1e5);
    const row = (l, x, cls) => `<div class="sharerow"><span>${l}</span><b class="num ${cls || ''}">${x}</b></div>`;
    const aps = G.fundAps(cc).filter(c => !AP[c].custom || S.bases[c]).map(c => AP[c].city);
    return `<div class="routehead"><span class="code big">${cc}</span><span>Länderfonds ${esc(G.ccName(cc))}</span></div>
      <div class="cardhead"><span class="price num">${q.p.toFixed(1).replace('.', ',')}</span><span class="muted">fairer Wert jetzt ${D.fair.toFixed(1).replace('.', ',')} · der Kurs nähert sich ihm langsam</span></div>
      ${line(q.hist, { label: 'Kursverlauf' })}
      <h3>Was den Kurs treibt</h3>
      <div class="share">
        ${row(`Dein Verkehr ins Land <small>${fmt(D.pax)} Passagiere pro Woche</small>`, '+' + fpct(D.traffic, 0), D.traffic > 0.05 ? 'good' : '')}
        ${row('Deine Destination und Heimatmarkt', '+' + fpct(D.dest + D.home, 0), D.dest + D.home > 0 ? 'good' : '')}
        ${row(`Krisen${D.why.length ? ' <small>' + esc(D.why.join(', ')) + '</small>' : ''}`, D.crisis < 1 ? '−' + fpct(1 - D.crisis, 0) : D.crisis > 1 ? '+' + fpct(D.crisis - 1, 0) : '0 %', D.crisis < 1 ? 'bad' : '')}
        ${row('Kerosinpreis', D.fuel < 1 ? '−' + fpct(1 - D.fuel, 0) : '+' + fpct(D.fuel - 1, 0), D.fuel < 0.97 ? 'bad' : '')}
      </div>
      <dl class="facts"><dt>Fondsvolumen</dt><dd class="num">${money(unitsAll * q.p)}</dd>
      <dt>Flughäfen im Land</dt><dd>${esc(aps.slice(0, 8).join(', '))}${aps.length > 8 ? ' …' : ''}</dd>
      <dt>5 % kosten</dt><dd class="num">${money(0.05 * unitsAll * q.p)}</dd>
      <dt>15 % kosten</dt><dd class="num">${money(0.15 * unitsAll * q.p)}</dd></dl>
      <h3>Dein Anteil</h3>
      <p>${h ? `<b>${fpct(k)}</b>, Wert ${money(val)}, ${val - h.cost >= 0 ? 'Gewinn' : 'Verlust'} ${money(val - h.cost)}.` : 'Du bist nicht beteiligt.'}
      ${t ? ` <b class="good">${G.FUND_TIER[t].name}:</b> ${esc(G.FUND_TIER[t].info)}` : ''}</p>
      <label class="field"><span>Betrag in USD</span><input id="stockamt" type="number" min="0" step="1000000" inputmode="numeric" value="${need(t >= 1 ? 0.15 : 0.05) || 10e6}"></label>
      <div class="actions"><button class="btn small" data-a="amt" data-v="10000000">10 Mio.</button>${k < 0.05 ? `<button class="btn small" data-a="amt" data-v="${need(0.05)}">bis 5 %</button>` : ''}${k < 0.15 ? `<button class="btn small" data-a="amt" data-v="${need(0.15)}">bis 15 %</button>` : ''}</div>
      <div class="actions"><button class="btn primary" data-a="fundbuy" data-id="${cc}">Investieren</button>
      ${h ? `<button class="btn" data-a="fundsell" data-id="${cc}" data-f="0.5">Hälfte verkaufen</button><button class="btn ghost danger" data-a="fundsell" data-id="${cc}" data-f="1">Alles verkaufen</button>` : ''}</div>
      <p class="muted">Gebühr 1 % pro Handel. Höchstens 40 % des Fonds. Wer verkauft und unter 5 % oder 15 % fällt, verliert die Vorteile sofort.</p>`;
  }

  // ---------- Flughäfen ----------
  function ruleChip(code) { const k = G.regionOf(code); return `<span class="chip reg-${k}">${esc(G.RULES[k].label)}</span>`; }
  function vInfra() {
    let h = `<div class="bar"><h1>Ausbau</h1><span class="muted">Flughäfen an deinen Basen ausbauen oder eigene bauen</span></div>`;
    // Projekte
    h += `<section class="card"><h2>Baustellen</h2>${S.projects.length ? `<div class="projects">${S.projects.slice().sort((a, b) => a.done - b.done).map(p => {
      const name = p.kind === 'airport' ? `Neuer Flughafen ${esc(S.ownAirports[p.code].name)}` : `${G.MODULES[p.kind].name} in ${esc(G.AP[p.code].city)}`;
      const left = Math.max(0, p.done - S.week), prog = 1 - left / p.weeks;
      return `<div class="proj"><div><b>${name}</b><small>${left} Wochen bis ${G.weekLabel(S, p.done)} · investiert ${money(p.cost)}</small>${meter(prog, 1, 'me')}</div>
        <button class="btn" data-a="rush" data-id="${p.id}">Sofortbau · ${money(G.rushPrice(p, S.week))}</button></div>`;
    }).join('')}</div>` : '<p class="muted">Keine laufenden Bauprojekte.</p>'}</section>`;
    // Ausbau je Basis
    h += `<h2 class="sec">Ausbau an deinen Basen</h2><div class="grid2">`;
    for (const code of Object.keys(S.bases)) {
      const A = G.AP[code], inf = S.infra[code] || {}, own = S.ownAirports[code];
      const cf = G.curfewOf(code);
      h += `<section class="card"><div class="cardhead"><h2><span class="code">${code}</span> ${esc(A.city)}</h2>${ruleChip(code)}</div>
        <p class="muted">${own ? 'Dein eigener Flughafen. ' : ''}Umsteigezeit ${G.dur(G.mctOf(code))}${cf ? ` · Nachtflugverbot ${G.hm(cf[0])}–${G.hm(cf[1])}` : ' · kein Nachtflugverbot'}${A.slot ? ` · ${G.slotsOwned(S, code)} eigene Slots` : ' · keine Slot-Pflicht'}</p>
        <div class="mods">${Object.keys(G.MODULES).map(k => {
          const M = G.MODULES[k], o = G.moduleOffer(S, code, k), lvl = inf[k] || 0, inProg = S.projects.some(p => p.code === code && p.kind === k);
          return `<div class="mod"><div><b>${M.name}</b> <span class="lvl">${lvl}/${M.max}</span>${inProg ? ' <span class="chip">im Bau</span>' : ''}<small>${M.info}</small>
            ${o.ok ? `<small class="num">${money(o.cost)} · ${o.weeks} Wochen${o.approve < 1 ? ` · Zustimmung ${pct(o.approve)} wahrscheinlich` : ''}</small>` : `<small class="muted">${esc(o.why)}</small>`}</div>
            ${o.ok ? `<button class="btn small" data-a="build" data-c="${code}" data-k="${k}">Bauen</button>` : ''}</div>`;
        }).join('')}</div></section>`;
    }
    h += `</div>`;
    // Neubau
    const q = infraQ.trim().toLowerCase();
    const rows = G.CODES.filter(c => !G.AP[c].custom).map(c => ({ c, A: G.AP[c], o: G.newAirportOffer(S, c), v: G.AP[c].pop * G.AP[c].w }))
      .filter(r => !q || r.c.toLowerCase().includes(q) || r.A.city.toLowerCase().includes(q)).sort((a, b) => b.v - a.v).slice(0, q ? 40 : 15);
    h += `<section class="card"><h2>Neuen Flughafen bauen</h2>
      <p class="muted">Ein eigener Flughafen neben einer Stadt übernimmt 40 % ihrer Nachfrage. Er hat keine Slot-Pflicht, du zahlst nur 30 % der Gebühren und bist anfangs allein. Später kommen andere Airlines dazu und zahlen dir Gebühren. Nach der Eröffnung ist er automatisch deine Basis.</p>
      <label class="field"><span>Stadt suchen</span><input id="apq" type="search" placeholder="z. B. Dubai, Istanbul, Lagos" value="${esc(infraQ)}" data-search="infra" autocomplete="off"></label>
      <div class="tablewrap"><table class="ctab"><thead><tr><th>Stadt</th><th>Regeln</th><th>Kosten</th><th>Bauzeit</th><th>Zustimmung</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><span class="code">${r.c}</span> ${esc(r.A.city)}</td><td>${ruleChip(r.c)}</td>
        ${r.o.ok ? `<td class="num">${money(r.o.cost)}</td><td class="num">${r.o.weeks} Wo.</td><td class="num">${pct(r.o.approve)}</td><td><button class="btn small" data-a="buildap" data-c="${r.c}">Bauen</button></td>` : `<td colspan="4" class="muted">${esc(r.o.why)}</td>`}</tr>`).join('')}</tbody></table></div></section>`;
    // Regeln
    h += `<section class="card"><h2>Länderregeln</h2><div class="rules">${Object.entries(G.RULES).map(([k, R]) => `<div class="rule"><b class="chip reg-${k}">${esc(R.label)}</b><small>${esc(R.info)}</small><p>${esc(R.text)}</p>
      <small class="num">Kosten ×${R.cost.toFixed(1).replace('.', ',')} · Bauzeit ×${R.time.toFixed(1).replace('.', ',')}${R.subsidy ? ` · Staat zahlt ${pct(R.subsidy)}` : ''}${R.risk ? ` · Gebührenrisiko ${pct(R.risk)} pro Jahr` : ''}</small></div>`).join('')}</div></section>`;
    return h;
  }

  // ---------- Markt ----------
  function vMarket() {
    const L = S.last;
    const fUse = L ? L.fuelT : 0, cUse = L ? L.co2T : 0;
    const slotRows = G.CODES.filter(c => AP[c].slot > 0).sort((a, b) => (G.slotsOwned(S, b) - G.slotsOwned(S, a)) || AP[b].slot - AP[a].slot || a.localeCompare(b)).map(c => {
      const own = G.slotsOwned(S, c), used = G.slotsUsed(S, c);
      const avail = G.WIN_KEYS.reduce((x, w) => x + ((S.slotMarket[c] || {})[w] || { avail: 0 }).avail, 0);
      return `<button class="destrow" data-a="slotap" data-c="${c}"><span class="code">${c}</span><span class="city">${esc(AP[c].city)}<small>${own ? `du nutzt ${used} von ${own}` : 'noch keine eigenen'} · Angebot ${avail}</small></span><span class="chips">${chipSlot(c)}${S.bases[c] ? '<span class="chip rel">Basis</span>' : ''}</span></button>`;
    }).join('');
    const tabs = `<div class="seg">${[['fuel', 'Kerosin & CO₂'], ['slots', 'Slots']].map(([k, l]) => `<button data-a="mtab" data-t="${k}" aria-pressed="${k === marketTab}">${l}</button>`).join('')}</div>`;
    if (marketTab === 'slots') return `<h1>Markt</h1>${tabs}<section class="card"><h2>Slots</h2><p class="muted">Slots gelten für ein Zeitfenster: Morgen 06–10, Tag 10–16, Abend 16–23, Nacht 23–06. Morgen und Abend sind begehrt und teuer. Tippe auf einen Flughafen.</p>
      <div class="destlist">${slotRows}</div></section>`;
    return `<h1>Markt</h1>${tabs}
    <div class="grid2">
    <section class="card"><div class="cardhead"><h2>Kerosin</h2><span class="price num">$${fmt(S.market.fuel)}<small>/t</small></span></div>
      ${line(S.market.fuelHist, { label: 'Kerosinpreis' })}
      <dl class="facts"><dt>Lager</dt><dd class="num">${fmt(S.fuel.stock)} von ${fmt(S.fuel.tank)} t ${meter(S.fuel.stock, S.fuel.tank)}</dd>
      <dt>Ø Einkaufspreis</dt><dd class="num">$${fmt(S.fuel.avg)}/t</dd><dt>Verbrauch letzte Woche</dt><dd class="num">${fmt(fUse)} t</dd></dl>
      <label class="field"><span>Menge in Tonnen</span><input id="fuelq" type="number" min="0" step="100" inputmode="numeric" value="${Math.max(0, Math.min(S.fuel.tank - S.fuel.stock, Math.round(fUse * 2 / 100) * 100 || 1000))}"></label>
      <div class="actions"><button class="btn primary" data-a="buyfuel">Kerosin kaufen</button><button class="btn" data-a="fillfuel">Tank füllen</button><button class="btn ghost" data-a="tank">Tank +5000 t · $2 Mio.</button></div>
      <label class="auto"><input type="checkbox" data-auto="fuel" ${S.auto.fuel ? 'checked' : ''}><span>Tank automatisch füllen, wenn der Preis unter <input type="number" class="mini" data-automax="fuelMax" value="${S.auto.fuelMax}" min="300" max="1500" step="10"> $/t liegt</span></label>
      <p class="muted">Fehlt Kerosin, wird es zum Tagespreis plus 12 % Zuschlag gekauft. Kaufe, wenn der Preis tief ist.</p></section>
    <section class="card"><div class="cardhead"><h2>CO₂-Zertifikate</h2><span class="price num">$${fmt(S.market.co2)}<small>/t</small></span></div>
      ${line(S.market.co2Hist, { label: 'CO₂-Preis' })}
      <dl class="facts"><dt>Bestand</dt><dd class="num">${fmt(S.co2.stock)} t</dd><dt>Ø Einkaufspreis</dt><dd class="num">$${fmt(S.co2.avg)}/t</dd>
      <dt>Bedarf letzte Woche</dt><dd class="num">${fmt(cUse)} t</dd></dl>
      <label class="field"><span>Menge in Tonnen</span><input id="co2q" type="number" min="0" step="100" inputmode="numeric" value="${Math.max(500, Math.round(cUse * 4 / 100) * 100)}"></label>
      <div class="actions"><button class="btn primary" data-a="buyco2">Zertifikate kaufen</button></div>
      <label class="auto"><input type="checkbox" data-auto="co2" ${S.auto.co2 ? 'checked' : ''}><span>Vorrat für 4 Wochen automatisch kaufen, wenn der Preis unter <input type="number" class="mini" data-automax="co2Max" value="${S.auto.co2Max}" min="20" max="200" step="1"> $/t liegt</span></label>
      <p class="muted">Nur Flüge innerhalb Europas brauchen Zertifikate: 3,16 t CO₂ pro Tonne Kerosin.</p></section>
    </div>`;
  }
