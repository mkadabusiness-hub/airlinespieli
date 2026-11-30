// Airlinespieli – Phase 4b: Übernahme börsenkotierter Airlines
// Pflichtangebot ab 33⅓ % (Schweizer Regel: Mindestpreis), Annahmefrist, Gegenbieter und weisser Ritter,
// Ankeraktionäre und Staaten, Wettbewerbsbehörde mit Auflagen, Kontrolle ab 50 % mit Strategie und Dividende.
// Lädt nach boerse.js. Zustand in s.bx: bid (laufendes Angebot), ctrl (kontrollierte Gruppen), tendered, owner, maxPaid, lastBid.
'use strict';

  const TK = {
    weeks: 4, fee: 0.01, prems: [0.1, 0.2, 0.3, 0.4, 0.5],
    rivalP: 0.1, knightP: 0.35, block: 104,
    dominant: 0.5, maxRemedy: 3, forbid: 7,
    capAfter: 0.98,
  };
  const RIVALS = ['Emirates', 'Qatar Airways', 'Private-Equity-Konsortium', 'Staatsfonds aus dem Golf'];
  const KSTRAT = {
    halten: { name: 'Halten', g: 0, m: 1, info: 'Geschäft wie bisher.' },
    wachstum: { name: 'Wachstum', g: 0.04, m: 0.85, info: '+4 % Wachstum pro Jahr, aber 15 % tiefere Marge.' },
    gewinn: { name: 'Gewinn', g: -0.01, m: 1.15, info: '15 % höhere Marge, schrumpft 1 % pro Jahr.' },
    sanieren: { name: 'Sanieren', g: 0, m: 1.3, info: '13 Wochen teurer Umbau (Marge −40 %), danach 30 % höhere Marge.' },
  };
  const bxPct = (x, d) => (x * 100).toFixed(d == null ? 0 : d).replace('.', ',') + ' %';

  function tkInit(s) {
    const B = s.bx;
    if (!B.ctrl) B.ctrl = {};
    if (!B.tendered) B.tendered = {};
    if (!B.owner) B.owner = {};
    if (!B.maxPaid) B.maxPaid = {};
    if (B.bid === undefined) B.bid = null;
  }
  // Höchster erlaubter Anteil über die Börse
  function longCap(s, id) {
    const st = STOCK[id], B = s.bx;
    const legal = st.maxForeign || 1;
    if (B.tendered && B.tendered[id]) return Math.min(legal, TK.capAfter, 1 - (st.anchorType === 'state' ? st.anchor || 0 : 0));
    return Math.min(legal, BX.maxLong);
  }
  function minPrice(s, id) {
    const q = s.stocks[id], h = q.hist.slice(-8), avg = h.length ? h.reduce((a, b) => a + b, 0) / h.length : q.p;
    const mp = (s.bx.maxPaid || {})[id];
    return Math.max(avg, q.p * 0.9, mp && s.week - mp.w <= 52 ? mp.px : 0);
  }
  // Wettbewerbsbehörde: Strecken, auf denen du mit der Gruppe zusammen mehr als die Hälfte der Flüge hättest
  function tkAuthority(s, id) {
    const st = STOCK[id], list = [];
    for (const r of s.routes) {
      const cm = cmpGet(s, r.a, r.b);
      const gF = st.carriers.reduce((x, c) => x + (cm[c] ? cm[c].f : 0), 0); if (!gF) continue;
      const tot = Object.values(cm).reduce((x, c) => x + c.f, 0) + r.freq, sh = (gF + r.freq) / tot;
      if (sh > TK.dominant) list.push({ a: r.a, b: r.b, sh, k: pairKey(r.a, r.b) });
    }
    list.sort((x, y) => y.sh - x.sh);
    const seen = new Set(), rem = [];
    for (const d of list) {
      if (seen.has(d.k) || rem.length >= TK.maxRemedy) continue; seen.add(d.k);
      const pool = entrantPool(s, d.a, d.b, cmpGet(s, d.a, d.b)).filter(n => !st.carriers.includes(n));
      rem.push(Object.assign(d, { who: pool[0] || 'easyJet' }));
    }
    return { n: new Set(list.map(d => d.k)).size, forbid: new Set(list.map(d => d.k)).size >= TK.forbid, rem };
  }
  function tkCheck(s, id) {
    tkInit(s);
    const st = STOCK[id], B = s.bx, why = [];
    if (st.veto) why.push(st.veto);
    const ow = B.owner[id];
    if (ow && ow.until > s.week) why.push(`${ow.name} kontrolliert ${st.name} seit kurzem. Neues Angebot frühestens ${weekLabel(s, ow.until)}.`);
    if (B.bid) why.push(B.bid.id === id ? 'Dein Angebot läuft schon.' : 'Es läuft schon ein Übernahmeangebot von dir.');
    if (B.ctrl[id]) why.push('Du kontrollierst diese Gruppe schon.');
    const A = tkAuthority(s, id);
    if (A.forbid) why.push(`Die Wettbewerbsbehörde würde verbieten: auf ${A.n} Strecken hättet ihr zusammen mehr als die Hälfte der Flüge.`);
    const my = stakeOf(s, id), anchor = st.anchor || 0;
    return { ok: !why.length, why, my, anchor, anchorName: st.anchorName || '', anchorType: st.anchorType || '', minPx: minPrice(s, id), auth: A, free: Math.max(0, 1 - my - anchor) };
  }
  function tkTick(s, id, t, m) {
    s.bx.news.unshift({ w: s.week, id, t, m }); if (s.bx.news.length > 40) s.bx.news.length = 40;
    s.log.unshift({ w: s.week, t, m });
  }
  function bidLaunch(s, id, prem, pay, cond50) {
    const st = STOCK[id]; if (!st) return err('Unbekannt');
    const c = tkCheck(s, id); if (!c.ok) return err(c.why.join(' '));
    prem = clamp(+prem || 0, 0, 1);
    if (pay !== 'cash' && pay !== 'shares') return err('Bezahlung wählen');
    if (pay === 'shares' && !s.ipo) return err('Mit eigenen Aktien bezahlen geht erst nach deinem Börsengang.');
    const px = Math.round(Math.max(c.minPx, s.stocks[id].p) * (1 + prem) * 100) / 100, so = sharesOut(id); // Prämie auf den heutigen Kurs, nie unter dem Mindestpreis
    const need = Math.max(0, 0.5 - c.my) * so * px;
    if (pay === 'cash' && s.bx.capMode && need > s.cash + Math.max(0, creditLimit(s) - (s.debt || 0))) return err(`Finanzierungsnachweis fehlt: für 50 % brauchst du rund ${money(need)} (Kasse plus freier Kredit).`);
    const q = s.stocks[id], hostile = stakeOf(s, id) < BX.board;
    s.bx.bid = { id, px, prem, pay, cond50: !!cond50, w0: s.week, end: s.week + TK.weeks, acc: 0, p0: q.p, rival: null, hostile, knight: hostile && rngFrom(s.week * 911 + so % 1000)() < TK.knightP, raised: 0, auth: c.auth.rem };
    q.p = Math.max(q.p, px * 0.95);
    tkTick(s, id, 'info', `Öffentliches Übernahmeangebot von ${s.name} für ${st.name}: ${usd(px)} pro Aktie (${bxPct(prem)} Prämie), ${pay === 'shares' ? 'bezahlt mit eigenen Aktien' : 'in bar'}, Frist ${TK.weeks} Wochen.${cond50 ? ' Bedingung: mindestens 50 %.' : ''}`);
    if (hostile) tkTick(s, id, 'bad', `Der Verwaltungsrat von ${st.name} empfiehlt, das Angebot abzulehnen (feindliche Übernahme).`);
    else tkTick(s, id, 'good', `Der Verwaltungsrat von ${st.name} (mit deinem Sitz) empfiehlt das Angebot.`);
    return ok(`Angebot veröffentlicht: ${usd(px)} pro Aktie. Annahmefrist bis ${weekLabel(s, s.bx.bid.end)}.`);
  }
  const usd = x => '$' + (+x).toFixed(2);
  function bidRaise(s, px) {
    const b = s.bx.bid; if (!b) return err('Kein Angebot offen.');
    px = Math.round(+px * 100) / 100;
    if (!(px > b.px)) return err(`Das neue Angebot muss über ${usd(b.px)} liegen.`);
    if (b.raised >= 3) return err('Du hast schon dreimal erhöht.');
    b.px = px; b.raised++;
    if (b.end - s.week < 2) b.end = s.week + 2; // Frist verlängert sich
    tkTick(s, b.id, 'info', `${s.name} erhöht das Angebot für ${STOCK[b.id].name} auf ${usd(px)}.`);
    return ok(`Angebot auf ${usd(px)} erhöht. Frist bis ${weekLabel(s, b.end)}.`);
  }
  function bidWithdraw(s) {
    const b = s.bx.bid; if (!b) return err('Kein Angebot offen.');
    if (!(b.rival && b.rival.px > b.px)) return err('Zurückziehen darfst du nur, wenn ein höheres Gegenangebot vorliegt.');
    const st = STOCK[b.id];
    s.bx.lastBid = { id: b.id, w: s.week, res: 'zurückgezogen' };
    s.bx.bid = null;
    tkTick(s, b.id, 'info', `${s.name} zieht das Angebot für ${st.name} zurück.`);
    return ok('Angebot zurückgezogen. Du kannst deine Aktien dem Gegenbieter andienen oder behalten.');
  }
  // Wöchentlich (aus bxWeek): Annahme, Gegenbieter, Abschluss, Kontrolle
  function tkWeek(s, rb, qEnd) {
    tkInit(s);
    const B = s.bx, w = s.week, b = B.bid;
    if (b) {
      const st = STOCK[b.id], q = s.stocks[b.id];
      const ref = Math.max(b.p0, q.fair || b.p0), prem = b.px / ref - 1;
      let A = 1 / (1 + Math.exp(-(prem - 0.18) / 0.07)) + (b.hostile ? -0.08 : 0.08) + (b.pay === 'shares' ? -0.05 : 0) + 0.05 * B.mood;
      if (b.rival && !b.rival.out && b.rival.px > b.px) A = 0.03;
      A = clamp(A, 0, 0.97);
      b.acc = clamp(b.acc + (A - b.acc) * 0.45 + gauss(rb) * 0.02, 0, 0.97);
      // Gegenbieter oder weisser Ritter
      if (!b.rival && w < b.end) {
        const attr = clamp((q.fair || q.p) / b.px, 0.5, 1.6);
        if (rb() < (b.knight && w - b.w0 >= 1 ? 0.6 : TK.rivalP * attr)) {
          const name = b.knight ? 'Weisser Ritter ' + RIVALS[Math.floor(rb() * RIVALS.length)] : RIVALS[Math.floor(rb() * RIVALS.length)];
          b.rival = { name, px: Math.round(b.px * (1.06 + 0.06 * rb()) * 100) / 100, max: (q.fair || q.p) * (1.25 + 0.4 * rb()), out: false };
          b.end = Math.max(b.end, w + 3);
          tkTick(s, b.id, 'bad', `Gegenangebot für ${st.name}: ${b.rival.name} bietet ${usd(b.rival.px)}${b.knight ? ' – vom Verwaltungsrat gerufen und empfohlen' : ''}.`);
        }
      } else if (b.rival && !b.rival.out && b.px >= b.rival.px) {
        if (b.rival.px * 1.05 <= b.rival.max && rb() < 0.55) {
          b.rival.px = Math.round(Math.min(b.rival.max, b.px * (1.04 + 0.04 * rb())) * 100) / 100; b.end = Math.max(b.end, w + 2);
          tkTick(s, b.id, 'bad', `${b.rival.name} erhöht auf ${usd(b.rival.px)} für ${st.name}.`);
        } else { b.rival.out = true; tkTick(s, b.id, 'good', `${b.rival.name} gibt auf und zieht das Gegenangebot für ${st.name} zurück.`); }
      }
      const best = Math.max(b.px, b.rival && !b.rival.out ? b.rival.px : 0);
      q.p = best * 0.98;
      if (w >= b.end) tkFinish(s);
    }
    // Kontrollierte Gruppen: Strategie, Dividende, Verlust der Kontrolle
    for (const id in B.ctrl) {
      const C = B.ctrl[id], st = STOCK[id], f = s.stocks[id].f, k = KSTRAT[C.strat] || KSTRAT.halten;
      if (stakeOf(s, id) < 0.5) { delete B.ctrl[id]; f.gAdj = 0; f.mAdj = 1; f.mLong = 1; tkTick(s, id, 'bad', `Du hältst weniger als 50 % an ${st.name} und verlierst die Kontrolle.`); continue; }
      f.gAdj = k.g; f.mLong = k.m; f.mAdj = C.strat === 'sanieren' && w < (C.sanUntil || 0) ? 0.6 : k.m;
      f.X = (f.X || 1) * Math.pow(1 + k.g, 1 / 52);
      if (qEnd && f.qs.length) {
        const last = f.qs[f.qs.length - 1], d = stakeOf(s, id) * Math.max(0, last.prof) * C.payout;
        if (d > 0) { s.cash += d; C.divs = (C.divs || 0) + d; s.log.unshift({ w, t: 'good', m: `${st.name} zahlt der Holding ${money(d)} Dividende (${bxPct(C.payout)} des Quartalsgewinns).` }); }
        else s.log.unshift({ w, t: 'bad', m: `${st.name}: ${last.prof < 0 ? 'Quartalsverlust, keine Dividende.' : 'keine Dividende (Ausschüttung 0 %).'}` });
      }
    }
  }
  function tkFinish(s) {
    const B = s.bx, b = B.bid, st = STOCK[b.id], q = s.stocks[b.id], so = sharesOut(b.id), w = s.week;
    B.bid = null;
    if (b.rival && !b.rival.out && b.rival.px > b.px) {
      // Gegenbieter gewinnt; du dienst deine Aktien zum höheren Preis an
      const h = s.port[b.id]; let got = 0;
      if (h) { got = h.sh * b.rival.px; s.cash += got; B.pl += got - h.cost; delete s.port[b.id]; }
      B.owner[b.id] = { name: b.rival.name, until: w + TK.block };
      q.p = b.rival.px;
      B.lastBid = { id: b.id, w, res: `${b.rival.name} gewinnt` };
      tkTick(s, b.id, 'bad', `${b.rival.name} übernimmt ${st.name} zu ${usd(b.rival.px)}.${got ? ` Du dienst deine Aktien an und erhältst ${money(got)}.` : ''}`);
      return;
    }
    const my = stakeOf(s, b.id), anchor = st.anchor || 0, ref = Math.max(b.p0, q.fair || b.p0);
    let bought = b.acc * Math.max(0, 1 - my - anchor) * so;
    const anchorIn = anchor && st.anchorType !== 'state' && b.px / ref - 1 >= (st.anchorMin || 0.4);
    if (anchorIn) bought += anchor * so;
    const after = my + bought / so;
    if (b.cond50 && after < 0.5) {
      q.p = b.p0 * 1.02; B.lastBid = { id: b.id, w, res: `gescheitert (${bxPct(after)})` };
      tkTick(s, b.id, 'bad', `Übernahmeangebot für ${st.name} gescheitert: nur ${bxPct(after)} statt 50 %. Nichts wird gekauft.`);
      return;
    }
    let cost = bought * b.px, newSh = 0, shPay = 0, loan = 0, cut = '';
    if (b.pay === 'shares' && s.ipo) {
      const I = s.ipo, room = Math.max(0, (0.49 * I.shares - I.outside) / 0.51); // eigene Kontrolle bleibt über 51 %
      newSh = Math.min(cost / I.price, room); shPay = newSh * I.price;
    }
    // Barteil: fehlendes Geld kommt automatisch aus dem zinslosen Kredit (im Kapital-Modus nur bis zum Limit)
    let cashPart = (cost - shPay) * (1 + TK.fee);
    const short = cashPart - Math.max(0, s.cash), room = Math.max(0, creditLimit(s) - (s.debt || 0));
    if (short > 0) {
      loan = Math.min(short, room);
      if (short > room && cashPart > 0) {
        const f = clamp((Math.max(0, s.cash) + room) / cashPart, 0, 1);
        bought = (shPay + (cost - shPay) * f) / b.px; cost = bought * b.px; cashPart *= f; loan = room;
        cut = ` Die Finanzierung reicht nur für einen Teil der angedienten Aktien.`;
      }
      s.debt = (s.debt || 0) + loan; s.cash += loan;
    }
    if (newSh) { s.ipo.shares += newSh; s.ipo.outside += newSh; }
    s.cash -= cashPart;
    const after2 = my + bought / so;
    const h = s.port[b.id] || { sh: 0, cost: 0 }; h.sh += bought; h.cost += cost; s.port[b.id] = h;
    B.tendered[b.id] = true; B.maxPaid[b.id] = { px: b.px, w };
    q.p = b.px * 0.99;
    let m = `Übernahmeangebot ${st.name} abgeschlossen: ${bxPct(b.acc)} der freien Aktien angedient${anchorIn ? `, auch ${st.anchorName}` : ''}. Du hältst jetzt ${bxPct(after2)} (Kosten ${money(cost)}${newSh ? `, davon ${money(newSh * s.ipo.price)} in ${fmt(newSh)} eigenen neuen Aktien` : ''}${loan ? `, ${money(loan)} über Kredit` : ''}).${cut}`;
    if (after2 >= 0.5) {
      B.ctrl[b.id] = { since: w, strat: 'halten', payout: 0.3, divs: 0 };
      for (const R of b.auth || []) { s.compExtra[R.k] = s.compExtra[R.k] || []; if (!s.compExtra[R.k].includes(R.who)) s.compExtra[R.k].push(R.who); if (s.cmpOut[R.k]) s.cmpOut[R.k] = s.cmpOut[R.k].filter(x => x !== R.who); }
      m += ` Kontrolle! ${st.name} ist jetzt Teil deines Konzerns (Strategie und Dividende unter Konzern).${(b.auth || []).length ? ` Auflage der Wettbewerbsbehörde: ${b.auth.map(R => `${R.who} bekommt Slots auf ${R.a}–${R.b}`).join(', ')}.` : ''}`;
    }
    B.lastBid = { id: b.id, w, res: after2 >= 0.5 ? 'Kontrolle' : `${bxPct(after2)} gehalten` };
    tkTick(s, b.id, 'good', m);
  }
  function ctrlSet(s, id, key, v) {
    const C = s.bx.ctrl && s.bx.ctrl[id]; if (!C) return err('Du kontrollierst diese Gruppe nicht.');
    if (key === 'strat') {
      if (!KSTRAT[v]) return err('Ungültig');
      if (C.strat === v) return ok('Unverändert.');
      if (s.week - (C.stratW || -99) < 13) return err('Die Strategie lässt sich nur alle 13 Wochen ändern.');
      C.strat = v; C.stratW = s.week; if (v === 'sanieren') C.sanUntil = s.week + 13;
      return ok(`${STOCK[id].name}: Strategie ${KSTRAT[v].name}. ${KSTRAT[v].info}`);
    }
    if (key === 'payout') { C.payout = clamp(+v, 0, 0.8); return ok(`${STOCK[id].name} schüttet ${bxPct(C.payout)} des Quartalsgewinns aus.`); }
    return err('Ungültig');
  }
  function ctrlView(s) {
    tkInit(s);
    return Object.keys(s.bx.ctrl).map(id => {
      const V = stockView(s, id), C = s.bx.ctrl[id];
      return { id, st: V.st, C, stake: V.stake, value: V.stake * V.cap, ttm: V.ttm, last: V.f.qs[V.f.qs.length - 1] || null, carriers: V.st.carriers.length };
    });
  }

  Object.assign(BXA, { bid: bidLaunch, raise: bidRaise, withdraw: bidWithdraw, ctrl: ctrlSet });
  Object.assign(root.Game, { TK, KSTRAT, tkCheck, longCap, minPrice, ctrlView });
