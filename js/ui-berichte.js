// Airlinespieli – Oberfläche Nachtrag 6: Finanzberichte (Erfolgsrechnung, Bilanz, Geldfluss) wie Coffee Inc 2
'use strict';

  const finUi = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem('ah-fin') || '{}'); } catch (e) { v = {}; } return Object.assign({ rep: 'is', per: 'w', unit: 'konzern', chart: null }, v, { chart: null }); })();
  const finSave = () => { try { localStorage.setItem('ah-fin', JSON.stringify({ rep: finUi.rep, per: finUi.per, unit: finUi.unit })); } catch (e) { /* privat */ } };
  const SUB_ROWS = [['ext', 'Umsatz mit Kunden', 'Umsatz mit fremden Kunden.'], ['icIn', 'Umsatz mit Schwester-Töchtern', 'Interne Verrechnung: im Konzern-Bericht herausgerechnet.'],
    ['cost', 'Betriebskosten', 'Eigene Kosten der Tochter.'], ['icOut', 'Bezug von Schwester-Töchtern', 'Interne Verrechnung: im Konzern-Bericht herausgerechnet.'],
    ['chef', 'Chef-Lohn', 'Lohn des Chefs (Auto-Manager).'], ['fx', 'Strategie und Fehler', 'Wirkung der Strategie des Chefs und Kosten seiner Fehler (positiv = Kosten).']];
  function vBerichte() {
    const P = G.finPeriods(S, finUi.per, 6), F = G.finInit(S);
    const seg = (k, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-a="finset" data-k="${k}" data-v="${v}" aria-pressed="${finUi[k] === v}">${l}</button>`).join('')}</span>`;
    const subs = S.konzern && S.konzern.subs ? Object.keys(S.konzern.subs).filter(k => !S.konzern.subs[k].sold) : [];
    let h = `<div class="bar"><h1>Finanzberichte</h1><span class="muted">Spalten = Perioden, neueste rechts. Zahl anklicken: Verlauf.</span></div>
      <div class="finbar">${finUi.unit === 'konzern' ? seg('rep', [['is', 'Erfolgsrechnung'], ['bs', 'Bilanz'], ['cf', 'Geldfluss']]) : ''}${seg('per', [['w', 'Woche'], ['q', 'Quartal'], ['y', 'Jahr']])}
        <label class="field inline"><span>Bericht für</span><select data-finunit="1"><option value="konzern" ${finUi.unit === 'konzern' ? 'selected' : ''}>Konzern (gesamt)</option>${subs.map(k => `<option value="${k}" ${finUi.unit === k ? 'selected' : ''}>Tochter: ${esc(S.konzern.subs[k].name)}</option>`).join('')}<option value="privat" ${finUi.unit === 'privat' ? 'selected' : ''}>Privat (du)</option></select></label></div>`;
    if (!P.length) return h + '<section class="card"><p class="empty">Die Berichte erscheinen nach der ersten simulierten Woche.</p></section>';
    const head = `<tr><th></th>${P.map(p => `<th class="num">${esc(p.label)}${p.part && finUi.per !== 'w' && p.part < (finUi.per === 'q' ? 13 : 52) ? `<small class="muted"> (${p.part} Wo.)</small>` : ''}</th>`).join('')}</tr>`;
    const cell = (v, sec, key, cls) => `<td class="num finv${v < 0 ? ' bad' : ''}${cls ? ' ' + cls : ''}" data-a="finchart" data-s="${sec}" data-k="${esc(key)}">${fmt(v || 0)}</td>`;
    const row = (label, tip, vals, sec, key, cls) => `<tr class="${cls || ''}"><td title="${esc(tip || '')}">${esc(label)}${tip ? ' <small class="muted">ⓘ</small>' : ''}</td>${vals.map(v => cell(v, sec, key, '')).join('')}</tr>`;
    const tot = (label, vals, cls) => `<tr class="total ${cls || ''}"><td>${esc(label)}</td>${vals.map(v => `<td class="num${v < 0 ? ' bad' : ''}">${fmt(v)}</td>`).join('')}</tr>`;
    const nz = (get, keys) => keys.filter(k => P.some(p => Math.abs(get(p, k) || 0) >= 1));
    const N = G.FIN_NAME, T = G.FIN_TIP;
    let t = '';
    if (finUi.unit === 'privat') {
      t += row('Privatvermögen (Ende)', 'Privatkonto + Privatdepot + dein Anteil an der Holding.', P.map(p => p.pv ? p.pv.nw : 0), 'pv', 'nw');
      t += row('Privatkonto (Ende)', 'Geld, das nur dir gehört.', P.map(p => p.pv ? p.pv.cash : 0), 'pv', 'cash');
      t += row('Gehalt', 'Dein Gehalt vom Konzern.', P.map(p => p.pv ? p.pv.sal : 0), 'pv', 'sal');
      t += row('Ausschüttung an dich', 'Dein Anteil an der Gewinn-Ausschüttung.', P.map(p => p.pv ? p.pv.div : 0), 'pv', 'div');
    } else if (finUi.unit !== 'konzern') {
      const k = finUi.unit, v = (p, j) => ((p.t || {})[k] || [0, 0, 0, 0, 0, 0])[j];
      SUB_ROWS.forEach(([, l, tip], j) => { t += row(l, tip, P.map(p => v(p, j)), 't', k + '|' + j); });
      t += tot('Gewinn der Tochter', P.map(p => v(p, 0) + v(p, 1) - v(p, 2) - v(p, 3) - v(p, 4) - v(p, 5)));
      const B = (() => { try { return G.subBalance(S, k); } catch (e) { return null; } })();
      if (B) t += `<tr><td colspan="${P.length + 1}" class="muted">Bilanz heute: Anlagen ${money(B.assets)}${B.debts ? `, Schulden ${money(B.debts)}` : ''}. Geldfluss der Tochter = ihr Gewinn (die Kasse führt die Holding).</td></tr>`;
    } else if (finUi.rep === 'is') {
      const ik = nz((p, k) => p.i[k], G.I_KEYS), ek = nz((p, k) => p.e[k], G.E_KEYS);
      t += `<tr class="sec"><td colspan="${P.length + 1}">Erträge</td></tr>` + ik.map(k => row(N[k], T[k], P.map(p => p.i[k] || 0), 'i', k)).join('');
      t += tot('Total Erträge', P.map(p => G.I_KEYS.reduce((x, k) => x + (p.i[k] || 0), 0)));
      t += `<tr class="sec"><td colspan="${P.length + 1}">Aufwand</td></tr>` + ek.map(k => row(N[k], T[k], P.map(p => p.e[k] || 0), 'e', k)).join('');
      t += tot('Total Aufwand', P.map(p => G.E_KEYS.reduce((x, k) => x + (p.e[k] || 0), 0)));
      t += tot('Gewinn', P.map(p => p.p), 'big');
      t += `<tr><td colspan="${P.length + 1}" class="muted small">Konzern-Gesamtsicht: Verrechnungen zwischen den Töchtern sind herausgerechnet.</td></tr>`;
    } else if (finUi.rep === 'bs') {
      const ak = nz((p, k) => p.a[k], G.A_KEYS), lk = nz((p, k) => p.l[k], G.L_KEYS);
      t += `<tr class="sec"><td colspan="${P.length + 1}">Aktiven (Stand Periodenende)</td></tr>` + ak.map(k => row(N[k], T[k], P.map(p => p.a[k] || 0), 'a', k)).join('');
      t += tot('Total Aktiven', P.map(p => G.A_KEYS.reduce((x, k) => x + (p.a[k] || 0), 0)));
      t += `<tr class="sec"><td colspan="${P.length + 1}">Passiven</td></tr>` + lk.map(k => row(N[k], T[k], P.map(p => p.l[k] || 0), 'l', k)).join('');
      t += tot('Total Passiven', P.map(p => G.L_KEYS.reduce((x, k) => x + (p.l[k] || 0), 0)));
    } else {
      const sec = (id, title) => {
        const keys = [...new Set(P.flatMap(p => Object.keys(p.c[id] || {})))].filter(k => P.some(p => Math.abs(p.c[id][k] || 0) >= 1));
        const nm = k => N[id + ':' + k] || N[k] || k, tp = k => T[k] || '';
        return `<tr class="sec"><td colspan="${P.length + 1}">${title}</td></tr>` + keys.map(k => row(nm(k), tp(k), P.map(p => p.c[id][k] || 0), id, k)).join('')
          + tot(`Total ${title}`, P.map(p => Object.values(p.c[id] || {}).reduce((x, y) => x + y, 0)));
      };
      t += tot('Kasse am Anfang', P.map(p => p.c0));
      t += sec('op', 'Betrieb') + sec('inv', 'Investitionen') + sec('fin', 'Finanzierung');
      t += tot('Kasse am Ende', P.map(p => p.c1), 'big');
    }
    h += `<section class="card"><div class="tablewrap finwrap"><table class="fin">${head}${t}</table></div></section>`;
    setTimeout(() => document.querySelectorAll('.finwrap').forEach(x => { x.scrollLeft = x.scrollWidth; }), 0); // neueste Periode rechts sichtbar
    if (finUi.chart) {
      const C = finUi.chart, vals = G.finSeries(S, C.s, C.k);
      h += `<section class="card"><div class="cardhead"><h3>Verlauf: ${esc(C.l)} <small class="muted">pro Woche, letzte ${vals.length} Wochen</small></h3><button class="btn small ghost" data-a="finchartx">✕</button></div>${line(vals, { label: C.l })}</section>`;
    }
    h += `<p class="muted small">Gespeichert: ${F.w.length} Wochen einzeln${F.q.length ? `, davor ${F.q.length} Quartale zusammengefasst` : ''}. Kredit ohne Zinsen und ohne Rückzahlung steht in der Bilanz als Kredit.</p>`;
    return h;
  }
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-a]'); if (!el || !S) return;
    switch (el.dataset.a) {
      case 'finset': finUi[el.dataset.k] = el.dataset.v; finUi.chart = null; finSave(); render(); break;
      case 'finchart': { const tr = el.closest('tr'), l = tr && tr.firstElementChild ? tr.firstElementChild.textContent.replace('ⓘ', '').trim() : ''; finUi.chart = { s: el.dataset.s, k: el.dataset.k, l }; render(); setTimeout(() => { const c = document.querySelector('.linewrap'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30); break; }
      case 'finchartx': finUi.chart = null; render(); break;
      default: return;
    }
  });
  document.addEventListener('change', e => {
    if (e.target && e.target.dataset && e.target.dataset.finunit) { finUi.unit = e.target.value; finUi.chart = null; finSave(); render(); }
  });
