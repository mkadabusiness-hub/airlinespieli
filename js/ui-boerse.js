// Airlinespieli – Oberfläche Phase 4a: Börse, Depot & Aufträge, Absicherung, Aktien-Fenster
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  const bxP = (x, d) => (x * 100).toFixed(d == null ? 1 : d).replace('.', ',') + ' %';
  const bxSign = (x, d) => (x >= 0 ? '+' : '') + bxP(x, d);
  const usd2 = x => '$' + (+x).toFixed(2);
  const RCLS = { buy: 'good', hold: '', sell: 'bad' };
  function moodTxt(m) { return m < -0.45 ? 'Panik' : m < -0.15 ? 'vorsichtig' : m < 0.15 ? 'neutral' : m < 0.45 ? 'zuversichtlich' : 'euphorisch'; }
  function weekChg(h, p) { const prev = h.length > 1 ? h[h.length - 2] : p; return p / prev - 1; }

  // ---------- Börse ----------
  function vBoerse() {
    const B = S.bx, I = B.idx, ich = weekChg(I.hist, I.p), y0 = I.hist[Math.max(0, I.hist.length - 53)];
    const diff = S.quotesAsOf !== G.STOCKS.asof;
    let h = `<div class="bar"><h1>Börse</h1><span class="muted">Airline-Aktien mit Quartalsberichten, Analysten und Markttiefe</span></div>${bidBanner()}
      <div class="grid2"><section class="card"><div class="cardhead"><h2>Branchenindex Airlines</h2><span class="price num">${fmt(Math.round(I.p))}<small class="${ich >= 0 ? 'good' : 'bad'}"> ${bxSign(ich)}</small></span></div>
        ${line(I.hist, { label: 'Branchenindex' })}
        <dl class="facts"><dt>Seit einem Jahr</dt><dd class="num ${I.p >= y0 ? 'good' : 'bad'}">${bxSign(I.p / y0 - 1)}</dd>
        <dt>Börsenstimmung</dt><dd>${meter(B.mood + 1, 2, B.mood < -0.15 ? 'bad' : B.mood > 0.15 ? 'good' : 'warn')} ${moodTxt(B.mood)}</dd>
        <dt>Kerosin</dt><dd class="num">$${fmt(S.market.fuel)}/t</dd>
        <dt>Nächste Quartalsberichte</dt><dd>in ${G.stockView(S, G.STOCKS.list[0].id).nextQ} Wochen (KW 13, 26, 39, 52)</dd></dl>
        <p class="lever"><b>So bewegen sich die Kurse:</b> Gewinn, Schulden und Wachstum jeder Airline (Quartal für Quartal), Kerosinpreis, Krisen, Börsenstimmung, deine Konkurrenz auf ihren Strecken – und deine eigenen grossen Käufe.</p></section>
      <section class="card"><div class="cardhead"><h2>Nachrichten</h2></div>
        <ul class="log">${B.news.slice(0, 12).map(n => `<li class="${n.t}"><small>${G.weekLabel(S, n.w)}</small> ${esc(n.m)}</li>`).join('') || '<li>Noch keine Nachrichten. Fliege eine Woche.</li>'}</ul></section></div>
      <section class="card"><div class="cardhead"><h2>Echte Kurse</h2><span class="muted">Stand ${esc(G.STOCKS.asofLabel)}</span></div>
        <p class="muted">Die Kurse kommen aus <code>werkzeuge/kurse_holen.py</code> (echte Schlusskurse). Wähle, was mit neuen echten Kursen passiert:</p>
        <div class="seg"><button data-a="bxreal" data-v="start" aria-pressed="${B.real === 'start'}">Nur als Start, danach simuliert</button><button data-a="bxreal" data-v="follow" aria-pressed="${B.real === 'follow'}">Echte Kurse folgen</button></div>
        ${diff && B.real === 'start' ? `<div class="actions"><button class="btn primary" data-a="syncq">Neue echte Kurse sofort übernehmen (${esc(G.STOCKS.asofLabel)})</button></div>` : ''}
        ${diff && B.real === 'follow' ? '<p class="muted">Neue Kurse sind da: ab der nächsten Woche ziehen sie die Spielkurse in 6 Wochen sanft mit.</p>' : ''}</section>
      <div class="strips">`;
    for (const st of G.STOCKS.list) {
      const V = G.stockView(S, st.id), q = V.q, ch = weekChg(q.hist, q.p), an = q.f.an || {};
      const tag = V.short ? ' · <b class="bad">leerverkauft</b>' : V.stake ? ` · dein Anteil ${bxP(V.stake, 2)}${V.board ? ' · Verwaltungsrat' : V.stake >= 0.1 ? ' · Grossaktionär' : V.stake >= 0.03 ? ' · Partner' : ''}` : '';
      h += `<button class="strip stock" data-a="stock" data-id="${st.id}">
        <span class="code">${st.ticker}</span>
        <span class="city">${esc(st.name)}<small><span class="${RCLS[an.r] || ''}">${G.RATING[an.r] || '–'}</span> · Ziel ${usd2(an.tgt || q.p)} · KGV ${V.pe ? V.pe.toFixed(1).replace('.', ',') : '–'}${tag}</small></span>
        <span class="lf">${spark(q.hist.slice(-52))}</span>
        <span class="pr num">${usd2(q.p)}<small class="${ch >= 0 ? 'good' : 'bad'}">${bxSign(ch)}</small></span></button>`;
    }
    return h + `</div>` + fundTeaser();
  }

  // ---------- Aktien-Fenster ----------
  function sheetStock(id) {
    const V = G.stockView(S, id), st = V.st, q = V.q, f = q.f, an = f.an || { buy: 0, hold: 0, sell: 0, tgt: q.p };
    const h = S.port[id], val = h ? h.sh * q.p : 0, SH = V.short;
    const mine = S.routes.filter(r => G.carriersOn(S, r.a, r.b).some(c => G.GROUP_OF[c] === id)).map(r => `${r.a}–${r.b}`);
    const mode = draft.bxMode || 'buy', ch = weekChg(q.hist, q.p);
    const qs = f.qs.slice(-4).reverse();
    const step = (x, lbl, txt) => `<div class="${V.stake >= x ? 'good' : ''}"><b>${lbl}${V.stake >= x ? ' ✓' : ''}</b><small>${txt}</small></div>`;
    let x = `<div class="routehead"><span class="code big">${st.ticker}</span><span>${esc(st.name)}</span></div>
      <div class="cardhead"><span class="price num">${usd2(q.p)} <small class="${ch >= 0 ? 'good' : 'bad'}">${bxSign(ch)}</small></span><span class="muted">echter Startkurs ${usd2(st.price)} (${esc(G.STOCKS.asofLabel)})</span></div>
      ${line(q.hist, { label: 'Kursverlauf' })}
      <h3>Zahlen</h3>
      <dl class="facts"><dt>Börsenwert</dt><dd class="num">${st.capEst ? '≈ ' : ''}${money(V.cap)}</dd>
      <dt>Umsatz pro Jahr</dt><dd class="num">${money(V.revY)}</dd>
      <dt>Gewinn (4 Quartale)</dt><dd class="num ${V.ttm >= 0 ? 'good' : 'bad'}">${money(V.ttm)} · Marge ${bxP(V.margin)}</dd>
      <dt>Kurs-Gewinn-Verhältnis</dt><dd class="num">${V.pe ? V.pe.toFixed(1).replace('.', ',') : 'Verlust'}</dd>
      <dt>Auslastung</dt><dd class="num">${bxP(f.lf, 0)}</dd>
      <dt>Nettoschulden</dt><dd class="num">${f.debt < 0 ? 'Nettokasse ' + money(-f.debt) : money(f.debt)}</dd>
      <dt>Wachstum</dt><dd class="num">${bxP(f.g)} pro Jahr</dd>
      <dt>Kerosin abgesichert</dt><dd class="num">${bxP(st.hedge, 0)}${st.hedge ? '' : ' (Ölpreis wirkt voll)'}</dd>
      <dt>Dividende</dt><dd class="num">${bxP(st.div)} pro Jahr</dd>
      <dt>Gegen dich auf</dt><dd>${mine.length ? mine.join(', ') + (f.lost ? ` · du nimmst ihr ${money(f.lost)} Umsatz pro Woche ab` : '') : 'keiner deiner Routen'}</dd></dl>
      <h3>Quartalsberichte</h3>
      <p class="muted">Nächster Bericht in ${V.nextQ} ${V.nextQ === 1 ? 'Woche' : 'Wochen'}. Erwartung der Analysten: <b>${money(f.exp)}</b> Gewinn. Liegt das Ergebnis darüber, springt der Kurs, darunter fällt er. Zeichnet sich mitten im Quartal eine grosse Abweichung ab, kommt eine Gewinnwarnung.</p>
      ${qs.length ? `<div class="tablewrap"><table><thead><tr><th>Quartal</th><th>Umsatz</th><th>Gewinn</th><th>erwartet</th><th>Abweichung</th></tr></thead><tbody>${qs.map(r => `<tr><td>${r.q}</td><td class="num">${money(r.rev)}</td><td class="num ${r.prof >= 0 ? 'good' : 'bad'}">${money(r.prof)}</td><td class="num">${money(r.exp)}</td><td class="num ${r.prof >= r.exp ? 'good' : 'bad'}">${r.prof >= r.exp ? 'über' : 'unter'} ${money(Math.abs(r.prof - r.exp))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Der erste Bericht kommt am Quartalsende.</p>'}
      <h3>Analysten</h3>
      <p>${G.BX.analysts} Analysten: <b class="good">${an.buy} Kaufen</b> · ${an.hold} Halten · <b class="bad">${an.sell} Verkaufen</b> – Urteil <b class="${RCLS[an.r] || ''}">${G.RATING[an.r] || '–'}</b>, Kursziel <b>${usd2(an.tgt)}</b> (${bxSign(an.tgt / q.p - 1)}).</p>
      <h3>Beteiligung</h3>
      <div class="tiers">${step(0.03, 'Ab 3 %', 'meldepflichtig · Partnerin: kein Preiskampf gegen dich')}${step(0.10, 'Ab 10 %', 'Grossaktionär: steigt nicht neu auf deinen Routen ein')}${step(0.20, 'Ab 20 %', 'Verwaltungsrat: Codeshare mit allen Airlines der Gruppe, Slot-Tausch, Allianz-Einfluss')}<div><b>Ab 33⅓ %</b><small>nur mit Pflichtangebot an alle Aktionäre</small></div><div class="${S.bx.ctrl[id] ? 'good' : ''}"><b>Ab 50 %${S.bx.ctrl[id] ? ' ✓' : ''}</b><small>Kontrolle: Gruppe wird Teil deines Konzerns</small></div></div>
      <p>${h ? `Du hast ${fmt(h.sh)} Aktien = <b>${bxP(V.stake, 2)}</b>, Wert ${money(val)}, ${val - h.cost >= 0 ? 'Gewinn' : 'Verlust'} <b class="${val - h.cost >= 0 ? 'good' : 'bad'}">${money(val - h.cost)}</b>.` : SH ? `Leerverkauf: ${fmt(SH.sh)} Aktien zu Ø ${usd2(SH.entry)}, Rückkauf heute ${money(SH.sh * q.p)}, ${SH.sh * (SH.entry - q.p) >= 0 ? 'Gewinn' : 'Verlust'} <b class="${SH.entry >= q.p ? 'good' : 'bad'}">${money(SH.sh * (SH.entry - q.p))}</b>. Sicherheit ${money(SH.coll)} – genutzt ${meter(SH.sh * q.p, SH.coll * G.BX.callAt, SH.sh * q.p > SH.coll * G.BX.warnAt ? 'bad' : 'warn')} ${bxP(SH.sh * q.p / SH.coll, 0)} (Zwangseindeckung bei ${bxP(G.BX.callAt, 0)}).` : 'Du besitzt keine Aktien.'}</p>
      ${V.board ? swapBlock(id, V) : ''}
      ${tkBlock(id)}
      <h3>Handeln</h3>
      <div class="seg">${[['buy', 'Kaufen'], ['sell', 'Verkaufen'], ['limit', 'Limit'], ['stop', 'Stop-Loss'], ['short', 'Leerverkauf']].map(([k, l]) => `<button data-a="bxmode" data-v="${k}" aria-pressed="${k === mode}">${l}</button>`).join('')}</div>`;
    const amtField = (lbl, v) => `<label class="field"><span>${lbl}</span><input id="stockamt" type="number" min="0" step="1000000" inputmode="numeric" value="${v}"></label>
      <div class="actions"><button class="btn small" data-a="amt" data-v="1000000">1 Mio.</button><button class="btn small" data-a="amt" data-v="10000000">10 Mio.</button><button class="btn small" data-a="amt" data-v="100000000">100 Mio.</button><button class="btn small" data-a="amt" data-v="${Math.ceil(Math.max(0, V.cap * 0.03 - val) / 1e5) * 1e5}">bis 3 %</button></div>`;
    const defAmt = Math.max(0, Math.min(Math.floor(S.cash / 1e6) * 1e6, 10e6));
    const imp = v => bxP(G.impactOf(S, id, v));
    const depth = `<p class="muted">Markttiefe: 10 Mio. bewegen den Kurs um ca. ${imp(10e6)}, 100 Mio. um ${imp(100e6)} (pro Woche zusammengezählt). Gebühr 0,1 %, mindestens $50.</p>`;
    const fracSel = `<label class="field"><span>Anteil deiner Position</span><select id="bxfrac"><option value="0.25">25 %</option><option value="0.5">50 %</option><option value="1" selected>alles</option></select></label>`;
    const pxField = (lbl, v) => `<label class="field"><span>${lbl}</span><input id="bxpx" type="number" min="0" step="0.01" value="${v.toFixed(2)}"></label>`;
    if (mode === 'buy') x += amtField('Betrag in USD', defAmt) + `<div class="actions"><button class="btn primary" data-a="buystock" data-id="${id}" ${SH ? 'disabled' : ''}>Zum Marktpreis kaufen</button></div>` + depth;
    else if (mode === 'sell') x += h ? `<div class="actions"><button class="btn" data-a="sellstock" data-id="${id}" data-f="0.25">25 % verkaufen</button><button class="btn" data-a="sellstock" data-id="${id}" data-f="0.5">Hälfte verkaufen</button><button class="btn ghost danger" data-a="sellstock" data-id="${id}" data-f="1">Alles verkaufen</button></div>` + depth
      : SH ? `<div class="actions"><button class="btn primary" data-a="bxcover" data-id="${id}" data-f="1">Leerverkauf ganz eindecken</button><button class="btn" data-a="bxcover" data-id="${id}" data-f="0.5">Hälfte eindecken</button></div>` : '<p class="empty">Nichts zu verkaufen.</p>';
    else if (mode === 'limit') x += `<p class="muted">Ein Limit wird am Wochenende ausgeführt, sobald der Schlusskurs die Grenze erreicht. Gültig ${G.BX.orderWeeks} Wochen.</p>` +
      pxField('Kursgrenze in USD', q.p * (h ? 1.1 : 0.9)) + amtField('Betrag in USD (nur Kauf)', defAmt) + (h || SH ? fracSel : '') +
      `<div class="actions"><button class="btn primary" data-a="bxorder" data-k="buyLim" data-id="${id}" ${SH ? 'disabled' : ''}>Kaufen, wenn Kurs ≤ Grenze</button>${h ? `<button class="btn" data-a="bxorder" data-k="sellLim" data-id="${id}">Verkaufen, wenn Kurs ≥ Grenze</button>` : ''}${SH ? `<button class="btn" data-a="bxorder" data-k="coverLim" data-id="${id}">Eindecken, wenn Kurs ≤ Grenze</button>` : ''}</div>`;
    else if (mode === 'stop') x += h || SH ? `<p class="muted">Stop-Loss begrenzt den Verlust: ${h ? 'fällt der Schlusskurs unter die Grenze, wird verkauft' : 'steigt der Schlusskurs über die Grenze, wird eingedeckt'}. Nachteil: Nach einem kurzen Einbruch bist du draussen.</p>` +
      pxField('Stop-Grenze in USD', q.p * (h ? 0.85 : 1.15)) + fracSel + `<div class="actions"><button class="btn primary" data-a="bxorder" data-k="${h ? 'stop' : 'coverStop'}" data-id="${id}">Stop setzen</button></div>` : '<p class="empty">Stop-Loss gibt es nur für eine offene Position.</p>';
    else x += h ? '<p class="empty">Verkaufe zuerst deine Aktien, bevor du leerverkaufst.</p>' : `<p class="muted">Leerverkauf: Du leihst Aktien (ohne Zinsen) und verkaufst sie sofort. Fällt der Kurs, kaufst du billiger zurück und behältst die Differenz. Gesperrt wird eine Sicherheit von ${bxP(G.BX.coll, 0)} des Verkaufswerts (Erlös plus ${bxP(G.BX.coll - 1, 0)} aus der Kasse). Steigt der Kurs um rund ${bxP(G.BX.coll * G.BX.callAt - 1, 0)}, wird zwangsweise eingedeckt. Du zahlst die Dividenden an den Verleiher. Höchstens ${bxP(G.BX.maxShort, 0)} der Aktien.</p>` +
      amtField('Verkaufswert in USD', Math.min(defAmt, 5e6)) + `<div class="actions"><button class="btn primary" data-a="bxshort" data-id="${id}">Leerverkaufen</button>${SH ? `<button class="btn" data-a="bxcoll" data-id="${id}">Betrag als Sicherheit nachschiessen</button>` : ''}</div>`;
    const ords = S.bx.orders.filter(o => o.id === id);
    if (ords.length) x += `<h3>Offene Aufträge</h3>` + orderTable(ords);
    return x;
  }
  function swapBlock(id, V) {
    const last = S.bx.swap[id], next = last == null ? 0 : last + G.BX.swapEvery;
    if (!V.hubs.length) return '';
    return `<h3>Slot-Tausch (Verwaltungsrat)</h3>
      <p class="muted">Alle ${G.BX.swapEvery} Wochen übernimmst du bis zu ${G.BX.swapN} Slots an einem Drehkreuz der Gruppe zum halben Marktpreis. ${next > S.week ? `Nächster Tausch ab ${G.weekLabel(S, next)}.` : ''}</p>
      <div class="frow"><label class="field"><span>Flughafen</span><select id="bxhub">${V.hubs.map(c => `<option value="${c}">${c} ${esc(AP[c].city)}</option>`).join('')}</select></label>
      <label class="field"><span>Zeitfenster</span><select id="bxwin"><option value="M">Morgen</option><option value="T">Tag</option><option value="A">Abend</option><option value="N">Nacht</option></select></label>
      <label class="field"><span>Slots</span><input id="bxn" type="number" min="1" max="${G.BX.swapN}" value="${G.BX.swapN}"></label></div>
      <div class="actions"><button class="btn" data-a="bxswap" data-id="${id}" ${next > S.week ? 'disabled' : ''}>Slots übernehmen</button></div>`;
  }
  function orderTable(list) {
    return `<div class="tablewrap"><table><thead><tr><th>Auftrag</th><th>Aktie</th><th>Grenze</th><th>Kurs jetzt</th><th>Menge</th><th>gültig bis</th><th></th></tr></thead><tbody>
      ${list.map(o => { const st = G.STOCK[o.id], p = S.stocks[o.id].p; return `<tr><td>${G.ORDER[o.kind].name}</td><td>${st.ticker}</td><td class="num">${usd2(o.px)}</td><td class="num">${usd2(p)} <small class="muted">(${bxSign(o.px / p - 1)})</small></td><td class="num">${o.kind === 'buyLim' ? money(o.amt) : bxP(o.amt, 0)}</td><td>${G.weekLabel(S, o.until)}</td><td><button class="btn small ghost" data-a="bxcancel" data-n="${o.n}">Löschen</button></td></tr>`; }).join('')}
      </tbody></table></div>`;
  }

  // ---------- Depot ----------
  function vDepot() {
    const B = S.bx;
    let lv = 0, lc = 0; for (const id in S.port) { lv += S.port[id].sh * S.stocks[id].p; lc += S.port[id].cost; }
    const sv = G.shortValue(S);
    let h = `<div class="bar"><h1>Depot & Aufträge</h1></div>
      <section class="card"><div class="kpis">
        <div class="kpi"><small>Aktien</small><b class="num">${money(lv)}</b><small class="${lv - lc >= 0 ? 'good' : 'bad'}">${lv ? (lv - lc >= 0 ? '+' : '') + money(lv - lc) + ' offen' : 'keine'}</small></div>
        <div class="kpi"><small>Leerverkäufe (Sicherheit − Rückkauf)</small><b class="num">${money(sv)}</b></div>
        <div class="kpi"><small>Realisiert</small><b class="num ${B.pl >= 0 ? 'good' : 'bad'}">${money(B.pl)}</b><small>Gebühren ${money(B.fees)}</small></div>
        <div class="kpi"><small>Dividenden erhalten</small><b class="num">${money(S.divs)}</b></div></div></section>`;
    const ids = Object.keys(S.port);
    h += `<section class="card"><h2>Aktien</h2>${ids.length ? `<div class="tablewrap"><table><thead><tr><th>Aktie</th><th>Anteil</th><th>Wert</th><th>Einstand</th><th>Gewinn/Verlust</th><th>Stellung</th><th></th></tr></thead><tbody>
      ${ids.map(id => { const p = S.port[id], v = p.sh * S.stocks[id].p, k = G.stakeOf(S, id); return `<tr><td><b>${G.STOCK[id].ticker}</b> ${esc(G.STOCK[id].name)}</td><td class="num">${bxP(k, 2)}</td><td class="num">${money(v)}</td><td class="num">${money(p.cost)}</td><td class="num ${v >= p.cost ? 'good' : 'bad'}">${money(v - p.cost)}</td><td>${k >= 0.2 ? 'Verwaltungsrat' : k >= 0.1 ? 'Grossaktionär' : k >= 0.03 ? 'Partner' : '–'}</td><td><button class="btn small" data-a="stock" data-id="${id}">Öffnen</button></td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="empty">Keine Aktien. Kaufen kannst du unter Börse.</p>'}</section>`;
    const sids = Object.keys(B.short);
    h += `<section class="card"><h2>Leerverkäufe</h2>${sids.length ? `<div class="tablewrap"><table><thead><tr><th>Aktie</th><th>Einstieg</th><th>Kurs</th><th>Rückkauf</th><th>Sicherheit genutzt</th><th>Gewinn/Verlust</th><th></th></tr></thead><tbody>
      ${sids.map(id => { const x = B.short[id], p = S.stocks[id].p, use = x.sh * p / x.coll; return `<tr><td><b>${G.STOCK[id].ticker}</b></td><td class="num">${usd2(x.entry)}</td><td class="num">${usd2(p)}</td><td class="num">${money(x.sh * p)}</td><td>${meter(use, G.BX.callAt, use > G.BX.warnAt ? 'bad' : 'warn')} ${bxP(use, 0)}</td><td class="num ${x.entry >= p ? 'good' : 'bad'}">${money(x.sh * (x.entry - p))}</td><td><button class="btn small" data-a="stock" data-id="${id}">Öffnen</button></td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="empty">Keine Leerverkäufe offen.</p>'}</section>`;
    h += `<section class="card"><h2>Offene Aufträge</h2>${B.orders.length ? orderTable(B.orders) : '<p class="empty">Keine Aufträge. Limit und Stop-Loss setzt du im Fenster einer Aktie.</p>'}</section>
      <section class="card"><h2>Regeln</h2><ul class="tips"><li>Gebühr 0,1 % pro Handel. Grosse Käufe treiben den Kurs, grosse Verkäufe drücken ihn (Markttiefe, pro Woche zusammengezählt).</li>
      <li>Ab 3 %, 5 %, 10 %, 15 %, 20 %, 25 % und 30 % wird deine Beteiligung gemeldet; der Kurs reagiert. Mehr als 33⅓ % nur mit Übernahmeangebot an alle.</li>
      <li>Aufträge werden am Wochenende zum Schlusskurs geprüft.</li><li>Leerverkäufe sperren eine Sicherheit; steigt der Kurs zu stark, wird zwangsweise zurückgekauft.</li></ul></section>`;
    return h;
  }

  // ---------- Absicherung ----------
  function vHedge() {
    const B = S.bx, X = B.fx, need = G.fuelNeed(S), ht = G.hedgedT(S), L = X.last;
    const fw = [13, 26, 52].map(n => [n, G.fwdFuel(S, n)]);
    let h = `<div class="bar"><h1>Absicherung</h1><span class="muted">Kerosin und Währungen</span></div>
      <section class="card"><div class="cardhead"><h2>Kerosin-Termingeschäfte</h2><span class="price num">$${fmt(S.market.fuel)}<small>/t heute</small></span></div>
      <p class="muted">Du legst einen Preis für eine feste Menge pro Woche fest. Jede Woche rechnet die Bank ab: Ist Kerosin teurer als dein Preis, bekommst du die Differenz, ist es billiger, zahlst du. Anders als das Lager braucht das keinen Tank und kein Geld im Voraus.</p>
      <p class="lever"><b>Wirkt auf:</b> Zeile «Kerosin-Absicherung» in der Erfolgsrechnung. <b>Nachteil:</b> Der Terminpreis enthält ${bxP(G.BX.fuelPrem, 0)} Aufschlag, und fällt der Preis, zahlst du drauf.</p>
      <dl class="facts"><dt>Dein Verbrauch</dt><dd class="num">${need ? fmt(need) + ' t pro Woche' : 'noch unbekannt'}</dd><dt>Abgesichert</dt><dd class="num">${fmt(ht)} t pro Woche${need ? ' (' + bxP(ht / need, 0) + ')' : ''}</dd>
      ${fw.map(([n, p]) => `<dt>Terminpreis ${n} Wochen</dt><dd class="num">$${fmt(p)}/t</dd>`).join('')}<dt>Ergebnis bisher</dt><dd class="num ${B.hedgePL >= 0 ? 'good' : 'bad'}">${money(B.hedgePL)}</dd></dl>
      <div class="tablewrap"><table><thead><tr><th>Anteil Verbrauch</th>${fw.map(([n]) => `<th>${n} Wochen</th>`).join('')}</tr></thead><tbody>
      ${[0.25, 0.5, 0.75].map(sh => `<tr><td>${bxP(sh, 0)}${need ? ` · ${fmt(Math.round(need * sh))} t` : ''}</td>${fw.map(([n, p]) => `<td><button class="btn small" data-a="bxfuel" data-sh="${sh}" data-n="${n}" ${need ? '' : 'disabled'}>zu $${fmt(p)}</button></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      ${B.fh.length ? `<h3>Laufende Geschäfte</h3><div class="tablewrap"><table><thead><tr><th>Menge</th><th>Preis</th><th>bis</th><th>Ergebnis bisher</th></tr></thead><tbody>${B.fh.map(c => `<tr><td class="num">${fmt(c.t)} t/Woche</td><td class="num">$${fmt(c.px)}</td><td>${G.weekLabel(S, c.until)}</td><td class="num ${c.pl >= 0 ? 'good' : 'bad'}">${money(c.pl)}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
    const fxRow = (k, name, rate, base, unit) => {
      const H = X.h[k];
      return `<div class="card"><div class="cardhead"><h3>${name}</h3><span class="price num">${rate.toFixed(4)}<small> ${unit}</small></span></div>
        ${line(k === 'chf' ? X.chfH : X.eurH, { label: name })}
        <p class="muted">Planungskurs ${base.toFixed(2)}. ${H ? `Abgesichert: ${bxP(H.share, 0)} zu ${H.rate.toFixed(4)} bis ${G.weekLabel(S, H.until)}.` : 'Nicht abgesichert.'}</p>
        <div class="actions">${[0.5, 1].map(sh => [26, 52].map(n => `<button class="btn small" data-a="bxfx" data-k="${k}" data-sh="${sh}" data-n="${n}">${bxP(sh, 0)} · ${n} Wo.</button>`).join('')).join('')}${H ? `<button class="btn small ghost" data-a="bxfx" data-k="${k}" data-sh="0" data-n="26">aufheben</button>` : ''}</div></div>`;
    };
    h += `<section class="card"><div class="cardhead"><h2>Währungen</h2></div>
      <p class="muted">Das Spiel rechnet in Dollar. Löhne und Verwaltung an Schweizer Basen zahlst du aber in Franken, und Tickets in den Euro-Raum werden zur Hälfte in Euro verkauft. Wird der Franken stärker, steigen deine Kosten; wird der Euro schwächer, sinken deine Erlöse.</p>
      <p class="lever"><b>Wirkt auf:</b> Zeile «Währungseffekt» in der Erfolgsrechnung. <b>Nachteil:</b> ${bxP(G.BX.fxFee)} schlechterer Kurs, und du verpasst günstige Bewegungen.</p>
      ${L ? `<dl class="facts"><dt>Kosten in Franken</dt><dd class="num">${money(L.chfCost)} pro Woche</dd><dt>Erlöse in Euro</dt><dd class="num">${money(L.eurRev)} pro Woche</dd>
      <dt>Währungseffekt letzte Woche</dt><dd class="num ${L.eff <= 0 ? 'good' : 'bad'}">${L.eff <= 0 ? '+' : '−'}${money(Math.abs(L.eff))}${Math.abs(L.raw - L.eff) > 1 ? ` (ohne Absicherung ${L.raw <= 0 ? '+' : '−'}${money(Math.abs(L.raw))})` : ''}</dd></dl>` : '<p class="empty">Fliege eine Woche, dann siehst du deine Währungsrisiken.</p>'}
      <div class="grid2">${fxRow('chf', 'Franken pro Dollar', X.chf, G.BX.chf0, 'CHF/USD')}${fxRow('eur', 'Dollar pro Euro', X.eur, G.BX.eur0, 'USD/EUR')}</div></section>`;
    return h;
  }

  // ---------- Übernahme (Phase 4b) ----------
  function bidBanner() {
    const b = S.bx.bid; if (!b) return '';
    const st = G.STOCK[b.id], R = b.rival && !b.rival.out ? b.rival : null;
    return `<section class="card"><div class="cardhead"><h2>Dein Übernahmeangebot: ${esc(st.name)}</h2><button class="btn small" data-a="stock" data-id="${b.id}">Öffnen</button></div>
      <p>${usd2(b.px)} pro Aktie · Annahme bisher ${bxP(b.acc, 0)} der freien Aktien · Frist bis ${G.weekLabel(S, b.end)}${R ? ` · <b class="bad">Gegenangebot ${esc(R.name)} ${usd2(R.px)}</b>` : ''}</p></section>`;
  }
  function tkBlock(id) {
    const st = G.STOCK[id], b = S.bx.bid, so = G.sharesOut(id), q = S.stocks[id];
    let h = `<h3>Übernahme</h3>`;
    if (S.bx.ctrl[id]) return h + `<p class="good">Du kontrollierst ${esc(st.name)}. Strategie und Dividende steuerst du unter <button class="btn small" data-a="go" data-v="konzern">Konzern</button>.</p>`;
    if (b && b.id === id) {
      const R = b.rival && !b.rival.out ? b.rival : null, my = G.stakeOf(S, id), est = my + b.acc * Math.max(0, 1 - my - (st.anchor || 0));
      h += `<p>Dein Angebot: <b>${usd2(b.px)}</b> pro Aktie (${b.pay === 'shares' ? 'mit eigenen Aktien' : 'bar'}${b.cond50 ? ', nur wenn 50 % erreicht' : ''}). Frist bis <b>${G.weekLabel(S, b.end)}</b>. ${b.hostile ? 'Der Verwaltungsrat ist dagegen (feindlich).' : 'Der Verwaltungsrat empfiehlt dein Angebot.'}</p>
        <p>Angedient: ${meter(b.acc, 1, b.acc > 0.5 ? 'good' : 'warn')} ${bxP(b.acc, 0)} der freien Aktien → du kämst auf etwa <b>${bxP(est, 0)}</b>${st.anchor ? ` (${esc(st.anchorName)} mit ${bxP(st.anchor, 0)} ${st.anchorType === 'state' ? 'verkauft nicht' : `verkauft erst ab ${bxP(st.anchorMin || 0.4, 0)} Prämie`})` : ''}.</p>
        ${R ? `<p class="bad"><b>${esc(R.name)}</b> bietet ${usd2(R.px)}. Solange das Gegenangebot höher ist, dient kaum jemand bei dir an.</p>` : ''}
        <div class="actions"><button class="btn" data-a="bxraise" data-v="${(b.px * 1.05).toFixed(2)}">Auf ${usd2(b.px * 1.05)} erhöhen (+5 %)</button>${R ? `<button class="btn primary" data-a="bxraise" data-v="${(R.px * 1.03).toFixed(2)}">Gegenangebot überbieten: ${usd2(R.px * 1.03)}</button><button class="btn ghost" data-a="bxwithdraw">Zurückziehen</button>` : ''}</div>
        <p class="muted">Höchstens dreimal erhöhen; jede Erhöhung kurz vor Fristende verlängert die Frist um 2 Wochen.</p>`;
      return h;
    }
    const c = G.tkCheck(S, id);
    if (!c.ok) return h + `<p class="muted">${c.why.map(esc).join(' ')}</p>`;
    const prem = draft.tkPrem != null ? draft.tkPrem : 0.3, pay = draft.tkPay || 'cash', cond = draft.tkCond !== false;
    const px = Math.max(c.minPx, q.p) * (1 + prem), cost50 = Math.max(0, 0.5 - c.my) * so * px;
    h += `<p class="muted">Ab 33⅓ % verlangt das Gesetz ein öffentliches Angebot an <b>alle</b> Aktionäre. Die Prämie gilt auf den heutigen Kurs; Mindestpreis ${usd2(c.minPx)} (Durchschnitt der letzten 8 Wochen oder dein höchster Kaufpreis im letzten Jahr). Die Aktionäre haben ${G.TK.weeks} Wochen Zeit; je höher die Prämie, desto mehr dienen an. Andere Bieter können dazwischenfunken.</p>
      <dl class="facts"><dt>Du hältst</dt><dd class="num">${bxP(c.my, 1)}</dd><dt>Freie Aktien</dt><dd class="num">${bxP(c.free, 0)}</dd>
      ${st.anchor ? `<dt>Ankeraktionär</dt><dd>${esc(st.anchorName)} ${bxP(st.anchor, 0)} – ${st.anchorType === 'state' ? 'verkauft nie' : `verkauft ab ${bxP(st.anchorMin || 0.4, 0)} Prämie auf den fairen Wert`}</dd>` : ''}
      <dt>Wettbewerbsbehörde</dt><dd>${c.auth.rem.length ? `Auflage: ${c.auth.rem.map(R => `${esc(R.who)} bekommt Slots auf ${R.a}–${R.b}`).join(', ')}` : 'keine Einwände'}</dd>
      <dt>Verwaltungsrat</dt><dd>${G.stakeOf(S, id) >= 0.2 ? 'freundlich (du sitzt drin)' : 'feindlich: kann einen weissen Ritter rufen'}</dd></dl>
      <div class="seg">${G.TK.prems.map(p => `<button data-a="tkprem" data-v="${p}" aria-pressed="${Math.abs(prem - p) < 1e-9}">+${bxP(p, 0)}</button>`).join('')}</div>
      <div class="seg"><button data-a="tkpay" data-v="cash" aria-pressed="${pay === 'cash'}">Bar</button><button data-a="tkpay" data-v="shares" aria-pressed="${pay === 'shares'}" ${S.ipo ? '' : 'disabled'}>Mit eigenen Aktien${S.ipo ? '' : ' (nach Börsengang)'}</button>
      <button data-a="tkcond" aria-pressed="${cond}">Nur wenn 50 % erreicht</button></div>
      <p>Angebot <b>${usd2(px)}</b> pro Aktie (Kurs heute ${usd2(q.p)}). Für 50 % brauchst du rund <b>${money(cost50).replace(/\.$/, '')}</b>${pay === 'shares' && S.ipo ? `, bezahlt so weit möglich in eigenen Aktien (du behältst mindestens 51 % deiner Airline)` : ''}. Fehlendes Geld kommt aus dem Kredit${S.bx.capMode ? ` (Kapital-Modus: nur bis zum Limit)` : ''}.</p>
      <div class="actions"><button class="btn primary${confirmKey === 'tk' + id ? ' danger' : ''}" data-a="bxbid" data-id="${id}">${confirmKey === 'tk' + id ? 'Wirklich veröffentlichen?' : 'Übernahmeangebot veröffentlichen'}</button></div>`;
    return h;
  }
  function ctrlCard() {
    const L = G.ctrlView(S); if (!L.length) return '';
    return `<section class="card"><div class="cardhead"><h2>Kontrollierte Börsen-Gruppen</h2><span class="muted">über 50 %, Airlines fliegen unter eigenem Namen</span></div>
      ${L.map(x => `<div class="card"><div class="cardhead"><h3>${esc(x.st.name)}</h3><button class="btn small" data-a="stock" data-id="${x.id}">Aktie</button></div>
        <dl class="facts"><dt>Dein Anteil</dt><dd class="num">${bxP(x.stake, 1)} · Wert ${money(x.value)}</dd><dt>Letztes Quartal</dt><dd class="num ${x.last && x.last.prof >= 0 ? 'good' : 'bad'}">${x.last ? `${x.last.q}: ${money(x.last.prof)}` : 'noch kein Bericht'}</dd>
        <dt>Dividenden an die Holding</dt><dd class="num">${money(x.C.divs || 0)}</dd><dt>Wirkung</dt><dd>${x.carriers === 1 ? "Die Airline der Gruppe greift dich nicht an und ist Codeshare-Partner" : x.carriers + " Airlines der Gruppe greifen dich nicht an und sind Codeshare-Partner"}</dd></dl>
        <div class="seg">${Object.keys(G.KSTRAT).map(k => `<button data-a="bxctrl" data-id="${x.id}" data-k="strat" data-v="${k}" aria-pressed="${x.C.strat === k}" title="${esc(G.KSTRAT[k].info)}">${G.KSTRAT[k].name}</button>`).join('')}</div>
        <p class="muted">${esc(G.KSTRAT[x.C.strat].info)} Änderung alle 13 Wochen.</p>
        <div class="seg">${[0, 0.3, 0.5, 0.8].map(p => `<button data-a="bxctrl" data-id="${x.id}" data-k="payout" data-v="${p}" aria-pressed="${Math.abs(x.C.payout - p) < 1e-9}">Ausschüttung ${bxP(p, 0)}</button>`).join('')}</div>
        <p class="muted">Ausschüttung bringt der Holding Geld; einbehaltene Gewinne bauen Schulden ab und stützen den Kurs.</p></div>`).join('')}</section>`;
  }

  // ---------- Eigene Aktie: Börsengang, Aktivist, Kapital-Modus ----------
  function ownStockBlock() {
    const I = S.ipo, B = S.bx;
    let h = '';
    if (!I && !B.book) {
      const c = G.ipoCheck(S), V = G.valuation(S);
      h += `<section class="card"><div class="cardhead"><h2>Börsengang</h2><span class="num price">Wert ≈ ${money(V)}</span></div>
        <p class="muted">Banken sammeln ${G.IPO.weeks} Wochen lang Aufträge von Investoren (Bookbuilding) in einer Preisspanne. Danach setzt du den Preis: tief = sicher überzeichnet und Kurssprung am ersten Tag (aber weniger Geld), hoch = mehr Geld, aber Risiko eines Fehlstarts. Bankgebühr ${bxP(G.IPO.fee, 0)}. Du behältst immer mindestens 51 %.</p>
        <p class="lever"><b>Warum, wenn der Kredit unbegrenzt ist?</b> Eigene Aktien sind Übernahme-Währung, machen dich für Allianzen attraktiver (+15 % Beitrittschance) und zeigen deinen Firmenwert. Nachteil: Quartalsdruck, Generalversammlung, Aktivisten.</p>
        ${c.ok ? '' : `<p class="warn">Noch nicht börsenreif. Nötig: ${esc(c.why.join(', '))}.</p>`}
        <div class="actions">${[0.15, 0.25, 0.4, 0.49].map(p => `<button class="btn ${p === 0.25 ? 'primary' : ''}" data-a="bxipoprep" data-v="${p}" ${c.ok ? '' : 'disabled'}>${bxP(p, 0)} anbieten</button>`).join('')}</div></section>`;
    } else if (!I) {
      const bk = B.book, ready = S.week >= bk.end, pxs = [bk.lo * 0.9, bk.lo, bk.mid, bk.hi];
      h += `<section class="card"><div class="cardhead"><h2>Bookbuilding</h2><span class="muted">${bxP(bk.pct, 0)} deiner Aktien</span></div>
        <p>Preisspanne <b>${usd2(bk.lo)} – ${usd2(bk.hi)}</b>. ${ready ? 'Die Bücher sind geschlossen: lege jetzt den Preis fest.' : `Preis festlegen ab ${G.weekLabel(S, bk.end)}.`}</p>
        <div class="tablewrap"><table><thead><tr><th>Preis</th><th>Zeichnungsquote</th><th>Erlös</th></tr></thead><tbody>
        ${pxs.map(p => { const d = G.bookDemand(bk, p); return `<tr><td class="num">${usd2(p)}</td><td class="num ${d >= 1.3 ? 'good' : d < 1 ? 'bad' : ''}">${d.toFixed(1).replace('.', ',')}-fach</td><td class="num">${money(p * G.IPO.shares * bk.pct * (1 - G.IPO.fee))}</td></tr>`; }).join('')}</tbody></table></div>
        <p class="muted">Unter 1-fach ist das Angebot nicht gedeckt. Die Quote schwankt mit der Börsenstimmung.</p>
        <label class="field"><span>Preis pro Aktie</span><input id="ipopx" type="number" step="0.01" value="${bk.mid.toFixed(2)}"></label>
        <div class="actions"><button class="btn primary" data-a="bxipoprice" ${ready ? '' : 'disabled'}>Preis festlegen und an die Börse</button><button class="btn ghost danger" data-a="bxipocancel">Absagen ($1 Mio.)</button></div></section>`;
    } else {
      const mc = I.price * I.shares, ch = I.hist.length > 1 ? I.price / I.hist[Math.max(0, I.hist.length - 5)] - 1 : 0, own = 1 - I.outside / I.shares;
      h += `<section class="card"><div class="cardhead"><h2>Deine Aktie</h2><span class="num price">${usd2(I.price)} <small class="${ch >= 0 ? 'good' : 'bad'}">${bxSign(ch)} in 4 Wochen</small></span></div>
        ${line(I.hist, { label: 'Kurs deiner Aktie' })}
        <dl class="facts tight"><dt>Börsenwert</dt><dd class="num">${money(mc)}</dd><dt>Dein Anteil</dt><dd class="num">${bxP(own, 1)} · ${money(mc * own)}</dd>
        <dt>Seit einem Jahr</dt><dd class="num">${bxSign(G.ownTsr(S))} (Branchenindex ${bxSign(G.idxTsr(S))})</dd>
        ${I.px0 ? `<dt>Ausgabepreis</dt><dd class="num">${usd2(I.px0)} · ${(I.sub || 0).toFixed(1).replace('.', ',')}-fach gezeichnet</dd>` : ''}
        <dt>Ausschüttung</dt><dd>${bxP(I.payout, 0)} des Wochengewinns</dd></dl>
        ${(I.qs || []).length ? `<h3>Deine Quartalsberichte</h3><div class="tablewrap"><table><thead><tr><th>Quartal</th><th>Gewinn</th><th>erwartet</th></tr></thead><tbody>${I.qs.slice(-4).reverse().map(r => `<tr><td>${r.q}</td><td class="num ${r.prof >= r.exp ? 'good' : 'bad'}">${money(r.prof)}</td><td class="num">${money(r.exp)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Alle 13 Wochen vergleicht die Börse deinen Quartalsgewinn mit der Erwartung (= letztes Quartal).</p>'}
        <h3>Kapital</h3>
        <div class="actions"><button class="btn" data-a="issue" data-v="0.05">5 % neue Aktien · ${money(I.shares * 0.05 * I.price * 0.95)}</button><button class="btn" data-a="issue" data-v="0.1">10 % neue Aktien</button></div>
        <div class="actions"><button class="btn small" data-a="buyback" data-v="10000000">Rückkauf 10 Mio.</button><button class="btn small" data-a="buyback" data-v="50000000">Rückkauf 50 Mio.</button></div>
        <h3>Dividende</h3>
        <div class="seg">${[0, 0.1, 0.25, 0.4].map(p => `<button data-a="payout" data-v="${p}" aria-pressed="${Math.abs(I.payout - p) < 0.001}">${p ? bxP(p, 0) : 'Keine'}</button>`).join('')}</div>
        <p class="muted">Eigene Aktien kannst du bei Übernahmen als Bezahlung einsetzen (im Fenster einer Airline-Aktie).</p></section>`;
      const A = B.act;
      if (A && A.state !== 'gone') {
        h += `<section class="card"><div class="cardhead"><h2>Aktivist: ${esc(A.name)}</h2><span class="muted">${bxP(A.pct, 1)} deiner Aktien</span></div>
          <p>Forderung: <b>${esc(G.ACT_DEM[A.dem].t)}</b>${A.dem === 'sell' && S.konzern.subs[A.sub] ? ` (${esc(S.konzern.subs[A.sub].name)})` : ''}${A.dem === 'buyback' ? ` (${money(A.need)})` : ''}, bis ${G.weekLabel(S, A.until)}.</p>
          ${A.state === 'demand' ? `<p class="muted">Zusagen: erfüllst du die Forderung bis zur Frist, verkauft er zufrieden und die Aktie steigt. Ablehnen: er kritisiert dich öffentlich (Kurs und Ruf leiden) ein halbes Jahr lang.</p>
          <div class="actions"><button class="btn primary" data-a="bxact" data-v="1">Zusagen</button><button class="btn ghost" data-a="bxact" data-v="0">Ablehnen</button></div>` : A.state === 'promise' ? '<p class="muted">Zugesagt. Erfülle die Forderung bis zur Frist.</p>' : '<p class="bad">Er kämpft öffentlich gegen dich bis zur nächsten Generalversammlung.</p>'}</section>`;
      }
    }
    h += `<section class="card"><div class="cardhead"><h2>Konzern-Modus mit echtem Kapitalbedarf</h2></div>
      <p class="muted">Schaltet ein Kreditlimit ein (abhängig von Flotte, Depot, Kasse und Gewinn). Dann brauchst du für grosse Übernahmen Gewinne, einen Börsengang, Kapitalerhöhungen oder eigene Aktien. Zinsen gibt es weiterhin keine.</p>
      <div class="seg"><button data-a="bxcap" data-v="0" aria-pressed="${!B.capMode}">Aus (Kredit ohne Limit)</button><button data-a="bxcap" data-v="1" aria-pressed="${!!B.capMode}">An${B.capMode ? ` · Limit ${money(G.creditLimit(S))}` : ''}</button></div></section>`;
    return h;
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || !S) return;
    const a = el.dataset.a, id = el.dataset.id, re = () => { if (sheetFn) $('#sheetbody').innerHTML = sheetFn(); };
    const amt = () => +(($('#stockamt') || {}).value || 0), frac = () => +(($('#bxfrac') || {}).value || 1);
    switch (a) {
      case 'bxmode': draft.bxMode = el.dataset.v; re(); break;
      case 'bxshort': result(G.bx.short(S, id, amt())); break;
      case 'bxcover': result(G.bx.cover(S, id, +el.dataset.f)); break;
      case 'bxcoll': result(G.bx.addColl(S, id, amt())); break;
      case 'bxorder': { const k = el.dataset.k; result(G.bx.order(S, id, k, +$('#bxpx').value, k === 'buyLim' ? amt() : frac())); break; }
      case 'bxcancel': result(G.bx.cancel(S, +el.dataset.n)); break;
      case 'bxreal': result(G.bx.real(S, el.dataset.v)); break;
      case 'bxswap': result(G.bx.slotSwap(S, id, $('#bxhub').value, $('#bxwin').value, +$('#bxn').value)); break;
      case 'bxfuel': result(G.bx.hedgeFuel(S, +el.dataset.sh, +el.dataset.n)); break;
      case 'bxfx': result(G.bx.hedgeFx(S, el.dataset.k, +el.dataset.sh, +el.dataset.n)); break;
      case 'tkprem': draft.tkPrem = +el.dataset.v; re(); break;
      case 'tkpay': draft.tkPay = el.dataset.v; re(); break;
      case 'tkcond': draft.tkCond = draft.tkCond === false; re(); break;
      case 'bxbid': if (confirmKey !== 'tk' + id) { confirmKey = 'tk' + id; re(); break; } confirmKey = null; result(G.bx.bid(S, id, draft.tkPrem != null ? draft.tkPrem : 0.3, draft.tkPay || 'cash', draft.tkCond !== false)); break;
      case 'bxraise': result(G.bx.raise(S, +el.dataset.v)); break;
      case 'bxwithdraw': result(G.bx.withdraw(S)); break;
      case 'bxctrl': result(G.bx.ctrl(S, id, el.dataset.k, el.dataset.k === 'payout' ? +el.dataset.v : el.dataset.v)); break;
      case 'bxipoprep': result(G.bx.ipoPrep(S, +el.dataset.v)); break;
      case 'bxipoprice': result(G.bx.ipoPrice(S, +$('#ipopx').value)); break;
      case 'bxipocancel': if (confirmKey !== 'ipoc') { confirmKey = 'ipoc'; toast('Nochmals tippen: Börsengang absagen kostet $1 Mio. und etwas Ruf.'); break; } confirmKey = null; result(G.bx.ipoCancel(S)); break;
      case 'bxact': result(G.bx.actAnswer(S, el.dataset.v === '1')); break;
      case 'bxsubipo': result(G.bx.subIpo(S, el.dataset.k, +el.dataset.v)); break;
      case 'bxcap': result(G.bx.capMode(S, el.dataset.v === '1')); break;
    }
  });
