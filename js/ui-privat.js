// Airlinespieli – Oberfläche Nachtrag 4 D und E: Privatvermögen und Konzern-Führung (C-Level)
'use strict';

  const optSeg = (who, cur) => `<span class="seg" title="Aktienoptionen: mehr Wirkung und weniger Fehler, kosten dich aber jedes Quartal Anteile an der Holding">${G.OPT.map((o, i) => `<button data-a="cxopt" data-w="${who}" data-v="${i}" aria-pressed="${(cur || 0) === i}">${o.n}</button>`).join('')}</span>`;
  const starsTxt = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  function vPrivat() {
    const P = G.privInit(S), fr = G.myFrac(S), hv = G.holdValue(S), dv = G.depValue(S), nw = G.netWorth(S), pay = G.payoutOf(S);
    let h = `<div class="bar"><h1>Privat & Führung</h1><span class="muted">Du als Person, getrennt vom Konzern</span></div>
      <section class="kpis">${kpi('Privatvermögen', money(nw), 'good', 'Konto + Depot + Anteil Holding')}${kpi('Privatkonto', money(P.cash), '', 'nur hier verfügbar')}
        ${kpi('Anteil Holding', (fr * 100).toFixed(1).replace('.', ',') + ' %', fr < 0.5 ? 'warn' : '', `Wert ${money(fr * hv)}${S.ipo ? ' (Börsenkurs)' : ' (geschätzt)'}`)}${kpi('Konzernkasse', money(S.cash), S.cash < 0 ? 'bad' : '', 'gehört dem Konzern, nicht dir')}</section>
      <section class="card"><h2>Verlauf Privatvermögen</h2>${line(P.hist.map(x => x.nw), { label: 'Privatvermögen' })}</section>
      <section class="card"><h2>Einkommen</h2>
        <p class="muted">Gehalt und Ausschüttung gehen vom Konzern auf dein Privatkonto. Für den Konzern sind sie Kosten bzw. weniger Geld in der Kasse.</p>
        <div class="frow"><label class="field"><span>Dein Gehalt pro Woche</span><input type="number" min="0" max="${G.PRIV.salMax}" step="5000" value="${P.sal}" id="pvsal"></label>
        <label class="field"><span>Ausschüttung vom Wochengewinn${S.ipo ? ' (an alle Aktionäre)' : ''}</span><select id="pvpay">${[0, 0.05, 0.1, 0.2, 0.3, 0.5].map(v => `<option value="${v}" ${Math.abs(pay - v) < 0.001 ? 'selected' : ''}>${Math.round(v * 100)} %</option>`).join('')}</select></label></div>
        <div class="actions"><button class="btn small" data-a="pvsave">Speichern</button></div>
        <dl class="facts tight"><dt>Gehalt total</dt><dd class="num">${money(P.salTot)}</dd><dt>Dividenden total</dt><dd class="num">${money(P.divs)}</dd><dt>Letzte Ausschüttung</dt><dd class="num">${money(P.lastDiv || 0)}</dd></dl></section>`;
    // Depot
    const ids = Object.keys(S.stocks).filter(id => G.STOCK && G.STOCK[id]);
    h += `<section class="card"><h2>Privatdepot</h2><p class="muted">Mit deinem eigenen Geld. Gebühr ${G.PRIV.fee * 100} % pro Kauf/Verkauf. Dividenden kommen jedes Quartal aufs Privatkonto.</p>
      ${Object.keys(P.dep).length ? `<div class="tablewrap"><table><thead><tr><th>Aktie</th><th>Stück</th><th>Wert</th><th></th></tr></thead><tbody>${Object.entries(P.dep).map(([id, n]) => `<tr><td>${esc(G.STOCK[id] ? G.STOCK[id].name : id)}</td><td class="num">${fmt(n)}</td><td class="num">${money(n * S.stocks[id].p)}</td><td><button class="btn small ghost" data-a="pvsell" data-id="${id}">Verkaufen</button></td></tr>`).join('')}</tbody></table></div><p class="muted">Depotwert ${money(dv)}</p>` : '<p class="empty">Noch keine Aktien privat.</p>'}
      <div class="frow"><label class="field"><span>Aktie</span><select id="pvid">${ids.map(id => `<option value="${id}">${esc(G.STOCK[id].name)} · $${S.stocks[id].p.toFixed(2)}</option>`).join('')}</select></label>
        <label class="field"><span>Betrag</span><input type="number" min="0" step="100000" id="pvusd" value="${Math.max(0, Math.min(P.cash, 1e6)) | 0}"></label></div>
      <div class="actions"><button class="btn small primary" data-a="pvbuy">Privat kaufen</button></div>
      ${S.ipo ? `<h3>Eigene Holding-Aktien</h3><p class="muted">Kurs $${S.ipo.price.toFixed(2)} · im Publikum ${fmt(S.ipo.outside)} von ${fmt(S.ipo.shares)} Aktien. Mehr Anteil = mehr Dividende und Schutz vor Übernahme.</p>
        <div class="actions"><button class="btn small" data-a="pvown" data-m="buy">Für den Betrag eigene Aktien kaufen</button><button class="btn small ghost" data-a="pvown" data-m="sell">Für den Betrag eigene Aktien verkaufen</button></div>` : ''}
      <h3>Privatgeld einlegen</h3><p class="muted">Privatgeld in die Konzernkasse geben (ohne neue Aktien). Umgekehrt geht es nur über Gehalt und Ausschüttung.</p>
      <div class="actions"><button class="btn small ghost" data-a="pvinvest">Betrag in den Konzern einlegen</button></div></section>`;
    // C-Level
    h += `<section class="card"><h2>Konzernleitung (C-Level)</h2><p class="muted">Gute Manager (mehr Sterne) verbessern ihren Bereich messbar, schlechte machen Fehler. Lohn pro Woche, Antrittsprämie 4 Wochenlöhne, Abfindung 12. Die Tochter-Chefs (Auto-Manager) stellst du unter Konzern → Cockpit ein.</p>`;
    for (const k of G.CX_KEYS) {
      const C = G.CX[k], m = S.mgr[k];
      h += `<div class="cxrow"><h3>${C.name} · ${esc(C.t)}</h3><p class="muted small">${esc(C.info)} Bereich: ${esc(C.area)}.</p>`;
      if (m) {
        const L = m.last;
        h += `<p><b>${esc(m.name)}</b> ${starsTxt(m.stars)} · ${money(G.CX_PAY(m.stars))}/Woche · seit ${G.weekLabel(S, m.since)}</p>
          ${L ? `<p>Letzte Woche: <b class="num ${L.gain >= 0 ? 'good' : 'bad'}">${L.gain >= 0 ? '+' : '−'}${money(Math.abs(L.gain))}</b> ${C.rev ? 'Umsatz' : 'gespart'}${L.err ? ` · <span class="bad">Fehler ${money(L.err)}</span>` : ''} · Lohn ${money(L.pay)}</p>` : '<p class="muted">Wirkung ab der nächsten Woche.</p>'}
          <p>Aktienoptionen ${optSeg(k, m.opt)}</p>
          <div class="actions"><button class="btn small ghost" data-a="cxfire" data-k="${k}">Entlassen (${money(G.CX_PAY(m.stars) * 12)})</button></div>`;
      } else {
        const Cs = S.mgrCands && S.mgrCands.role === k ? S.mgrCands.list : null;
        h += Cs ? `<div class="tablewrap"><table><tbody>${Cs.map((c, i) => `<tr><td><b>${esc(c.name)}</b></td><td>${starsTxt(c.stars)}</td><td class="num">${money(c.pay)}/Woche</td><td><button class="btn small primary" data-a="cxhire" data-k="${k}" data-i="${i}">Einstellen</button></td></tr>`).join('')}</tbody></table></div>`
          : `<div class="actions"><button class="btn small" data-a="cxcand" data-k="${k}">${C.name} suchen</button></div>`;
      }
      h += '</div>';
    }
    return h + '</section>';
  }
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-a]'); if (!el || !S) return;
    const v = id => { const x = document.getElementById(id); return x ? x.value : ''; };
    switch (el.dataset.a) {
      case 'pvsave': { const a = G.pv.sal(S, +v('pvsal')), b = G.pv.payout(S, +v('pvpay')); result(a.ok ? b : a); break; }
      case 'pvbuy': result(G.pv.buy(S, v('pvid'), +v('pvusd'))); break;
      case 'pvsell': result(G.pv.sell(S, el.dataset.id, 1)); break;
      case 'pvown': result(el.dataset.m === 'buy' ? G.pv.buyOwn(S, +v('pvusd')) : G.pv.sellOwn(S, +v('pvusd'))); break;
      case 'pvinvest': result(G.pv.invest(S, +v('pvusd'))); break;
      case 'cxcand': result(G.cx.cands(S, el.dataset.k)); break;
      case 'cxhire': result(G.cx.hire(S, el.dataset.k, +el.dataset.i)); break;
      case 'cxfire': result(G.cx.fire(S, el.dataset.k)); break;
      case 'cxopt': result(G.cx.opt(S, el.dataset.w, +el.dataset.v)); break;
      default: return;
    }
  });
