// Airlinespieli – Konzernsitz, Steuern, Regeln, Schwierigkeit, Auto-Manager, Anfragen-Manager, feindliche Übernahmen
// Offene Punkte aus den Entscheidungen von Marwen (21.11.2026).
// Zustand: s.seat = { code, move, q (Gewinn des Quartals), lq (Leasing-Gewinn), paid, hist }, s.settings.{tax, rules, diff, req, reqLine, reqAuto}
// Feindliche Übernahme: Karten kind 'hb'. Alles in den Einstellungen abschalt- oder dosierbar.
'use strict';

  const SEATS = {
    ZRH: { name: 'Zürich', tax: 0.12, staff: 1, info: 'Stabil, angesehen, mittlere Steuern. Strenge Regeln für Bauten in Europa.', perk: 'Keine Besonderheit – der sichere Hafen.' },
    DXB: { name: 'Dubai', tax: 0.09, staff: 0.97, gulf: 1, info: 'Tiefe Steuern, der Staat ist Partner.', perk: 'Flughäfen am Golf bis 100 % kaufen (sonst 49 %). Personal 3 % günstiger.' },
    DOH: { name: 'Doha', tax: 0.10, staff: 0.98, gulf: 1, info: 'Tiefe Steuern, Staatsfonds als Partner.', perk: 'Flughäfen am Golf bis 100 % kaufen. Personal 2 % günstiger.' },
    SIN: { name: 'Singapur', tax: 0.17, staff: 1, asia: 1, info: 'Finanzplatz Asiens.', perk: 'Leasing-Gewinne nur mit 8 % besteuert. Nähe zu Asien.' },
    DUB: { name: 'Dublin', tax: 0.125, staff: 1.02, lease: 0.06, info: 'Hauptstadt der Flugzeug-Leasingfirmen.', perk: 'Leasing-Gewinne nur mit 6 % besteuert. Personal 2 % teurer.' },
    AMS: { name: 'Amsterdam', tax: 0.258, staff: 1.04, na: 1, info: 'Hohe Steuern, strenges Arbeitsrecht.', perk: 'Abkommen mit Nordamerika: Flughäfen in den USA/Kanada bis 100 % (sonst 49 %). Personal 4 % teurer.' },
    LHR: { name: 'London', tax: 0.25, staff: 1.03, info: 'Grösster Finanzplatz Europas.', perk: 'Börsengang und Übernahmen: Abwehr 20 % erfolgreicher. Personal 3 % teurer.' },
  };
  SEATS.SIN.lease = 0.08;
  const DIFF = { entspannt: { name: 'Entspannt', k: 0.6, hb: 0.5 }, normal: { name: 'Normal', k: 1, hb: 1 }, hart: { name: 'Hart', k: 1.5, hb: 1.8 } };
  const REQF = { aus: 0, selten: 0.5, normal: 1, oft: 2 };
  const REQLINE = { grosszuegig: { name: 'grosszügig', p: 0.9, reb: 1, acc: 0.12 }, normal: { name: 'normal', p: 1.0, reb: 0.75, acc: 0.05 }, hart: { name: 'hart', p: 1.12, reb: 0.5, acc: -1 } };
  const SEAT_MOVE = { cost: 15e6, weeks: 26 };

  const setOf = s => s.settings || (s.settings = { crises: 'rare' });
  // Bezahlen: fehlt Geld, wird automatisch ein zinsloser Kredit aufgenommen (wie der Kredit-Knopf). false = nicht möglich
  function payAuto(s, amt) {
    amt = Math.max(0, amt || 0);
    if (s.cash >= amt) { s.cash -= amt; return true; }
    const need = Math.ceil((amt - Math.max(0, s.cash)) / 1e6) * 1e6;
    const r = A_.borrow(s, need); if (!r || !r.ok) return false;
    s.cash -= amt; return true;
  }
  const noMoney = () => err('Nicht genug Geld, und die Bank leiht dir nicht mehr.');
  const diffK = s => (DIFF[setOf(s).diff] || DIFF.entspannt).k;
  const reqF = s => REQF[setOf(s).req || 'normal'];
  // Chef entscheidet nur, wenn er eingestellt ist UND der Auto-Manager an ist
  function autoChefOf(s, k) {
    const t = s.konzern && s.konzern.subs[k];
    return t && !t.sold && t.chef && t.auto !== false ? t.chef : null;
  }
  function seatInit(s) {
    const S0 = s.seat = s.seat || {};
    if (!S0.code) S0.code = 'ZRH';
    if (S0.move === undefined) S0.move = null;
    if (S0.q == null) S0.q = 0; if (S0.lq == null) S0.lq = 0; if (S0.paid == null) S0.paid = 0;
    if (!S0.hist) S0.hist = [];
    return S0;
  }
  const seatOf = s => SEATS[(s.seat && s.seat.code) || 'ZRH'] || SEATS.ZRH;
  const rulesOn = s => setOf(s).rules !== 'off';
  const taxOn = s => setOf(s).tax === 'on';
  // Eigentumsgrenze für Flughäfen (flughafen.js)
  function seatAllows(s, code, m) {
    if (!rulesOn(s)) return 1;
    const S1 = seatOf(s), reg = regionOf(code);
    if (reg === 'gulf' && S1.gulf) return 1;
    if (reg === 'na' && S1.na) return 1;
    return m;
  }
  const seatStaff = s => rulesOn(s) ? seatOf(s).staff : 1;

  // Woche: Personal-Aufschlag des Sitzes, Steuern im Quartal. pre = Gewinn vor Steuern dieser Woche
  function sitzWeek(s, news, pre, leaseProfit) {
    const S0 = seatInit(s), w = s.week, out = { tax: 0, staff: 0, move: 0 };
    if (S0.move && S0.move.ready <= w) { S0.code = S0.move.to; S0.move = null; const m = `Konzernsitz ist jetzt in ${SEATS[S0.code].name}.`; news.push({ t: 'good', m }); }
    const sf = seatStaff(s); if (sf !== 1) out.staff = staffCost(s) * (sf - 1);
    S0.q += pre - out.staff; S0.lq += leaseProfit || 0;
    if (w % 13 === 0) {
      const S1 = seatOf(s);
      if (taxOn(s) && S0.q > 0) {
        const lp = Math.max(0, Math.min(S0.lq, S0.q));
        let t = (S0.q - lp) * S1.tax + lp * (S1.lease != null ? S1.lease : S1.tax);
        out.tax = Math.round(t);
        S0.paid += out.tax;
        news.push({ t: 'info', m: `Gewinnsteuer ${S1.name} (${Math.round(S1.tax * 1000) / 10} %) für das Quartal: ${money(out.tax)}.` });
      }
      S0.hist.push({ w, q: Math.round(S0.q), tax: out.tax }); if (S0.hist.length > 12) S0.hist.shift();
      S0.q = 0; S0.lq = 0;
    }
    return out;
  }
  function seatMove(s, to) {
    const S0 = seatInit(s);
    if (!SEATS[to]) return err('Unbekannter Sitz');
    if (S0.code === to) return err('Dort bist du schon.');
    if (S0.move) return err(`Umzug nach ${SEATS[S0.move.to].name} läuft schon.`);
    if (!payAuto(s, SEAT_MOVE.cost)) return noMoney(); S0.move = { to, ready: s.week + SEAT_MOVE.weeks };
    return ok(`Umzug nach ${SEATS[to].name}: ${money(SEAT_MOVE.cost)} (Anwälte, Behörden, Büros), fertig in ${SEAT_MOVE.weeks} Wochen.`);
  }

  // ---------- Anfragen-Manager (Reiseveranstalter) ----------
  function reqManager(s, news) {
    const st = setOf(s); if (!st.reqAuto) return 0;
    const L = REQLINE[st.reqLine || 'normal'];
    for (const R of (s.cards || []).filter(c => c.kind === 'req')) {
      if (R.state === 'open') {
        if (R.type === 'firma') reqOffer(s, R.id, Math.round(R.ask * L.reb * 100) / 100);
        else reqOffer(s, R.id, Math.round(R.budget * L.p / 10) * 10, R.pref || 4);
      } else if (R.state === 'counter') {
        const my = R.type === 'firma' ? R.offer.reb : R.offer.price, gap = R.type === 'firma' ? (R.counter - my) / Math.max(0.01, my) : (my - R.counter) / my;
        reqCounter(s, R.id, gap <= L.acc);
      }
    }
    return 2500; // Lohn Anfragen-Manager pro Woche
  }

  // ---------- Feindliche Übernahme gegen Marwen ----------
  const RAIDERS = ['Blue Harbor Capital', 'Gulf Sky Holding', 'Euro Aviation Partners', 'Pacific Wings Group', 'Nordic Air Invest'];
  const capOf = s => s.ipo ? s.ipo.price * s.ipo.shares : 0;
  function hbTargets(s) {
    const T = [];
    if (s.ipo && s.ipo.outside / s.ipo.shares > 0.3) T.push({ k: 'holding', name: (s.konzern && s.konzern.name) || 'Holding', val: capOf(s) });
    if (s.konzern) for (const k in s.konzern.subs) { const t = s.konzern.subs[k]; if (!t.sold && t.minor && t.minor.listed && t.minor.pct >= 0.3) T.push({ k, name: t.name, val: subValue(s, k) }); }
    return T.filter(x => x.val > 0);
  }
  function hostileWeek(s, news) {
    if (setOf(s).hostile === 'off') return 0;
    const w = s.week, r = rngFrom(w * 3571 + 77);
    if (!s.cards) s.cards = []; if (s.cardN == null) s.cardN = 1;
    let cost = 0;
    for (const R of s.cards.filter(c => c.kind === 'hb' && c.state !== 'done' && c.until <= w)) cost += hbResolve(s, R, news, r);
    const D = DIFF[setOf(s).diff] || DIFF.entspannt;
    if (!s.cards.some(c => c.kind === 'hb' && c.state !== 'done') && r() < 0.0025 * D.hb) {
      const T = hbTargets(s); if (!T.length) return cost;
      const t = T[Math.floor(r() * T.length)], prem = Math.round((0.2 + r() * 0.25) * 100) / 100;
      const R = { id: s.cardN++, kind: 'hb', who: RAIDERS[Math.floor(r() * RAIDERS.length)], target: t.k, name: t.name, prem, val: Math.round(t.val), until: w + 5, state: 'open', def: null, m: '' };
      R.m = `${R.who} bietet den Aktionären von ${t.name} ${Math.round(prem * 100)} % über dem Kurs. Ohne Abwehr übernimmt ${R.who} die Kontrolle in 5 Wochen. Abwehr unter Konzern → Konzernsitz.`;
      s.cards.push(R); news.push({ t: 'bad', m: R.m });
    }
    return cost;
  }
  function hbDefend(s, id, v) {
    const R = (s.cards || []).find(c => c.id === id && c.kind === 'hb'); if (!R || R.state !== 'open') return err('Kein offenes Angebot.');
    if (v === 'rueckkauf') { const c = Math.round(R.val * 0.05 / 1e5) * 1e5; if (!payAuto(s, c)) return noMoney(); R.def = 'rueckkauf'; R.state = 'def'; return ok(`Aktienrückkauf: ${money(c)}. Der Kurs steigt, das Angebot wird unattraktiver.`); }
    if (v === 'ritter') { const c = Math.round(R.val * 0.02 / 1e5) * 1e5; if (!payAuto(s, c)) return noMoney(); R.def = 'ritter'; R.state = 'def'; return ok(`Ein befreundeter Ankeraktionär kauft zu (Gebühren ${money(c)}). Sehr wahrscheinlich gerettet.`); }
    if (v === 'annehmen' && R.target !== 'holding') { R.def = 'annehmen'; R.state = 'def'; return ok('Du nimmst das Angebot an: Verkauf zum Angebotspreis in wenigen Wochen.'); }
    if (v === 'nichts') { R.def = null; R.state = 'def'; return ok('Du wartest ab.'); }
    return err('?');
  }
  function hbResolve(s, R, news, r) {
    R.state = 'done'; R.done = s.week;
    const london = rulesOn(s) && seatOf(s).name === 'London' ? 0.2 : 0;
    const pDef = { rueckkauf: 0.6, ritter: 0.85, null: 0.35 }[R.def] + london;
    if (R.def !== 'annehmen' && r() < pDef) { news.push({ t: 'good', m: `Übernahme abgewehrt: ${R.who} zieht das Angebot für ${R.name} zurück.` }); return 0; }
    if (R.target === 'holding') {
      const c = Math.round(capOf(s) * 0.03 / 1e5) * 1e5;
      news.push({ t: 'bad', m: `${R.who} hält jetzt 29 % deiner Holding und erzwingt eine Sonderdividende von ${money(c)}. Danach verkauft er wieder.` });
      return c;
    }
    const t = s.konzern.subs[R.target]; if (!t || t.sold) return 0;
    const price = Math.round(R.val * (1 + R.prem) * (1 - (t.minor ? t.minor.pct : 0)) / 1e5) * 1e5;
    s.cash += price; t.sold = { w: s.week, price, to: R.who }; t.chef = null; t.price = 'markt'; t.q = 1; t.vol = 1; t.eff = 1; delete s.ancSig;
    news.push({ t: R.def === 'annehmen' ? 'info' : 'bad', m: `${R.who} übernimmt ${t.name}. Dein Anteil bringt ${money(price)}.` });
    return 0;
  }

  // ---------- Einstellungen ----------
  const SET_OK = { tax: ['on', 'off'], rules: ['on', 'off'], diff: Object.keys(DIFF), req: Object.keys(REQF), reqLine: Object.keys(REQLINE), reqAuto: [true, false], hostile: ['on', 'off'] };
  function setOpt(s, k, v) {
    if (k === 'reqAuto') v = v === true || v === 'true' || v === '1';
    if (!SET_OK[k] || !SET_OK[k].includes(v)) return err('Ungültige Einstellung');
    setOf(s)[k] = v; return ok('Einstellung gespeichert.');
  }
  function autoSet(s, k, on) {
    const t = s.konzern && s.konzern.subs[k]; if (!t) return err('?');
    if (!t.chef) return err('Zuerst einen Chef einstellen.');
    t.auto = !!on; return ok(on ? `Auto-Manager ${t.name}: an. ${t.chef.name} entscheidet selbst.` : `Auto-Manager ${t.name}: aus. ${t.chef.name} meldet nur, du entscheidest.`);
  }
  function sitzView(s) {
    const S0 = seatInit(s), st = setOf(s);
    return { S0, seat: seatOf(s), SEATS, DIFF, REQF, REQLINE, st, move: SEAT_MOVE, cards: (s.cards || []).filter(c => c.kind === 'hb'), targets: hbTargets(s) };
  }

  Object.assign(root.Game, { SEATS, DIFF, REQF, REQLINE, sitzView, seatOf, diffK,
    sz: { move: seatMove, set: setOpt, auto: autoSet, hb: hbDefend } });
