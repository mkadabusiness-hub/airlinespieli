// Airlinespieli – Phase 4b: eigener Börsengang und Leben als börsenkotierter Konzern
// Bookbuilding mit Preisspanne und Zeichnungsquote, erster Handelstag, eigene Quartalsberichte,
// aktivistische Investoren (Nachtrag 4 F: keine Generalversammlung/Abstimmungen mehr),
// Töchter an die Börse, Schalter «Konzern-Modus mit echtem Kapitalbedarf».
// Lädt nach uebernahme.js. Zustand: s.bx.book (Bookbuilding), s.bx.act, s.ipo (wie bisher, plus qExp, qs, p52).
'use strict';

  const IPO = {
    shares: 100e6, range: 0.1, weeks: 2, fee: 0.03, minPx: 0.8,
    fightWeeks: 26, // Aktivist kritisiert höchstens so lange öffentlich, dann verkauft er
    bonus: { none: { name: 'Verzicht', cost: 0, y: 0.06 }, normal: { name: 'Normal', cost: 2e6, y: 0 }, high: { name: 'Hoch', cost: 6e6, y: -0.15 } },
    actNames: ['Helvetic Value Partners', 'Nordlicht Capital', 'Seeblick Activist Fund'],
    actGap: 0.15, actWeeks: 13, prestige: 0.15,
    subFee: 0.03,
  };
  const ACT_DEM = {
    payout: { t: 'Ausschüttung auf mindestens 25 % erhöhen' },
    buyback: { t: 'Aktien für mindestens 2 % des Börsenwerts zurückkaufen' },
    sell: { t: 'die schwächste Tochter verkaufen' },
  };
  const pc4 = (x, d) => (x * 100).toFixed(d == null ? 0 : d).replace('.', ',') + ' %';
  const usd4 = x => '$' + (+x).toFixed(2);

  function ownInit(s) {
    const B = s.bx;
    if (B.book === undefined) B.book = null;
    delete B.gv; // Nachtrag 4 F: Generalversammlung gestrichen
    if (B.act === undefined) B.act = null;
    if (B.capMode == null) B.capMode = false;
    if (s.ipo && s.ipo.qExp == null) { s.ipo.qExp = ownQProfit(s); s.ipo.qs = []; s.ipo.bb = 0; }
  }
  const ownQProfit = s => (s.hist || []).slice(-13).reduce((a, h) => a + h.profit, 0);
  function ownTsr(s) { const I = s.ipo, h = I.hist, p0 = h[Math.max(0, h.length - 53)]; return I.price / p0 - 1; }
  function idxTsr(s) { const h = s.bx.idx.hist, p0 = h[Math.max(0, h.length - 53)]; return s.bx.idx.p / p0 - 1; }

  // ---------- Bookbuilding ----------
  function ipoPrep(s, pct) {
    if (s.ipo) return err('Deine Airline ist schon an der Börse.');
    if (s.bx.book) return err('Das Bookbuilding läuft schon.');
    const c = ipoCheck(s); if (!c.ok) return err('Noch nicht börsenreif: ' + c.why.join(', ') + '.');
    if (![0.15, 0.25, 0.4, 0.49].includes(pct)) return err('Ungültiger Anteil');
    const mid = valuation(s) / IPO.shares * Math.exp(0.2 * s.bx.mood);
    const h = s.hist.slice(-26), a = h.slice(0, 13).reduce((x, y) => x + y.profit, 0), b = h.slice(-13).reduce((x, y) => x + y.profit, 0);
    const trend = b > a ? 0.15 : -0.1;
    const dem = clamp(1.5 * Math.exp(0.8 * s.bx.mood) * (1 + trend) * (0.8 + (s.rep - 50) / 100), 0.4, 4);
    s.bx.book = { pct, lo: mid * (1 - IPO.range), hi: mid * (1 + IPO.range), mid, dem, w0: s.week, end: s.week + IPO.weeks };
    s.log.unshift({ w: s.week, t: 'info', m: `Bookbuilding gestartet: Banken bieten ${pc4(pct)} deiner Aktien zu ${usd4(mid * (1 - IPO.range))}–${usd4(mid * (1 + IPO.range))} an. In ${IPO.weeks} Wochen legst du den Preis fest.` });
    return ok(`Bookbuilding läuft ${IPO.weeks} Wochen. Beobachte die Zeichnungsquote.`);
  }
  const bookDemand = (bk, px) => bk.dem * Math.pow(bk.mid / px, 3); // Zeichnungsquote beim Preis px
  function ipoPrice(s, px) {
    const bk = s.bx.book; if (!bk) return err('Kein Bookbuilding offen.');
    if (s.week < bk.end) return err(`Den Preis legst du ab ${weekLabel(s, bk.end)} fest.`);
    px = Math.round(+px * 100) / 100;
    if (!(px >= bk.lo * IPO.minPx && px <= bk.hi)) return err(`Preis zwischen ${usd4(bk.lo * IPO.minPx)} und ${usd4(bk.hi)}.`);
    const q = bookDemand(bk, px);
    if (q < 1) return err(`Beim Preis ${usd4(px)} wäre das Angebot nur zu ${pc4(q)} gezeichnet. Senke den Preis oder brich ab.`);
    const sold = IPO.shares * bk.pct, raised = sold * px, cash = raised * (1 - IPO.fee);
    const r = rngFrom(s.week * 271 + Math.round(px * 100))();
    const pop = clamp(0.12 * (q - 1.3) + (r - 0.5) * 0.06, -0.12, 0.45);
    s.cash += cash;
    s.ipo = { shares: IPO.shares, outside: sold, price: px * (1 + pop), hist: [px, Math.round(px * (1 + pop) * 100) / 100], listed: s.week, payout: 0, raised: cash, px0: px, sub: q, pop, qExp: ownQProfit(s), qs: [], bb: 0 };
    s.bx.book = null;
    const m = `Börsengang! ${pc4(bk.pct)} zu ${usd4(px)} verkauft, ${q.toFixed(1).replace('.', ',')}-fach überzeichnet. Erlös ${money(cash)} (nach ${pc4(IPO.fee)} Bankgebühren). Erster Handelstag: ${pop >= 0 ? '+' : ''}${pc4(pop, 1)}.`;
    s.log.unshift({ w: s.week, t: 'good', m }); s.bx.news.unshift({ w: s.week, id: null, t: 'good', m });
    return ok(m + (pop > 0.15 ? ' Du hättest teurer verkaufen können.' : pop < 0 ? ' Zu teuer: die Aktie fällt am ersten Tag.' : ''));
  }
  function ipoCancel(s) {
    if (!s.bx.book) return err('Kein Bookbuilding offen.');
    s.bx.book = null; s.cash -= 1e6; s.rep = Math.max(0, s.rep - 2);
    s.log.unshift({ w: s.week, t: 'bad', m: 'Börsengang abgesagt. Bankkosten $1 Mio., der Ruf leidet leicht.' });
    return ok('Börsengang abgesagt (Kosten $1 Mio., Ruf −2).');
  }

  // ---------- Aktivist ----------
  function actAnswer(s, yes) {
    const A = s.bx.act; if (!A || A.state !== 'demand') return err('Keine offene Forderung.');
    if (!yes) { A.state = 'fight'; A.fightFrom = s.week; s.log.unshift({ w: s.week, t: 'bad', m: `${A.name}: Forderung abgelehnt. Der Investor kritisiert dich ein halbes Jahr lang öffentlich.` }); return ok('Abgelehnt: der Aktivist macht ein halbes Jahr Druck in den Medien (Kurs und Ruf leiden leicht).'); }
    A.state = 'promise';
    return ok(`Zugesagt: erfülle bis ${weekLabel(s, A.until)}: ${ACT_DEM[A.dem].t}.`);
  }
  function actMet(s, A) {
    if (A.dem === 'payout') return s.ipo.payout >= 0.25;
    if (A.dem === 'buyback') return (s.ipo.bb || 0) - (A.bb0 || 0) >= A.need;
    if (A.dem === 'sell') { const t = s.konzern.subs[A.sub]; return !t || !!t.sold; }
    return false;
  }

  // ---------- Wöchentlich (aus bxWeek) ----------
  function ownWeek(s, rb, qEnd, tick) {
    ownInit(s);
    const B = s.bx, w = s.week, wy = ((w - 1) % 52) + 1;
    if (B.book) {
      B.book.dem = clamp(B.book.dem * Math.exp(gauss(rb) * 0.12 + 0.3 * (B.mood - (B.book.m0 == null ? B.mood : B.book.m0))), 0.3, 5);
      B.book.m0 = B.mood;
    }
    // Töchter an der Börse: Börsenwert folgt dem Firmenwert und der Stimmung
    for (const k in s.konzern.subs) {
      const t = s.konzern.subs[k];
      if (t.minor && t.minor.listed && !t.sold) { const L = t.minor.listed; L.cap = subValue(s, k) * Math.exp(0.25 * B.mood) * (1 + gauss(rb) * 0.03); L.hist.push(Math.round(L.cap / 1e5) / 10); if (L.hist.length > 104) L.hist.shift(); }
    }
    const I = s.ipo; if (!I) return;
    // Quartalsbericht der eigenen Aktie
    if (qEnd && w - I.listed >= 6) {
      const act = ownQProfit(s), floor = Math.max(2e6, Math.abs(I.qExp) * 0.2), sr = (act - I.qExp) / Math.max(Math.abs(I.qExp), floor);
      const jump = clamp(0.15 * sr, -0.12, 0.12);
      I.price *= Math.exp(jump);
      I.qs.push({ q: qLabel(s, w), prof: Math.round(act), exp: Math.round(I.qExp) }); if (I.qs.length > 8) I.qs.shift();
      tick(null, act >= I.qExp ? 'good' : 'bad', `Dein Quartalsbericht ${qLabel(s, w)}: Gewinn ${money(act)}, erwartet ${money(I.qExp)}. Deine Aktie ${jump >= 0 ? '+' : ''}${pc4(jump, 1)}.`, true);
      I.qExp = act * 1.02;
    }
    // Aktivist: bei schwacher Aktie nach mindestens 26 Wochen Börse
    const A = B.act;
    if (!A && qEnd && w - I.listed >= 26 && I.outside / I.shares >= 0.2 && ownTsr(s) < idxTsr(s) - IPO.actGap && rb() < 0.5) {
      const name = IPO.actNames[Math.floor(rb() * IPO.actNames.length)];
      const subs = Object.keys(s.konzern.subs).filter(k => k !== 'airline' && !s.konzern.subs[k].sold && subActive(s, k));
      const weak = subs.sort((a, b) => (s.konzern.subs[a].last ? s.konzern.subs[a].last.profit : 0) - (s.konzern.subs[b].last ? s.konzern.subs[b].last.profit : 0))[0];
      const opts = ['payout', 'buyback'].concat(weak ? ['sell'] : []), dem = opts[Math.floor(rb() * opts.length)];
      B.act = { name, dem, sub: weak, state: 'demand', w, until: w + IPO.actWeeks, need: dem === 'buyback' ? 0.02 * I.price * I.shares : 0, bb0: I.bb || 0, pct: 0.03 + rb() * 0.02 };
      I.price *= 1.03;
      tick(null, 'bad', `Aktivist ${name} kauft ${pc4(B.act.pct)} deiner Aktien und fordert: ${ACT_DEM[dem].t}${dem === 'sell' ? ` (${s.konzern.subs[weak].name})` : ''}. Antwort unter Finanzen.`, true);
    } else if (A && A.state !== 'gone') {
      if (A.state === 'fight' && w % 4 === 0) { I.price *= 0.98; s.rep = Math.max(0, s.rep - 0.3); tick(null, 'bad', `${A.name} kritisiert dein Management öffentlich. Deine Aktie gibt nach.`, true); }
      if ((A.state === 'promise' || A.state === 'demand') && w >= A.until) {
        if (actMet(s, A)) { A.state = 'gone'; I.price *= 1.05; tick(null, 'good', `${A.name} ist zufrieden und verkauft mit Gewinn. Deine Aktie +5 %.`, true); }
        else { A.state = 'fight'; A.fightFrom = w; tick(null, 'bad', `${A.name}: Forderung nicht erfüllt. Er kritisiert dich ein halbes Jahr lang öffentlich.`, true); }
      }
    }
    // Nachtrag 4 F: statt Generalversammlung endet der öffentliche Streit nach einem halben Jahr
    if (B.act && B.act.state === 'fight' && w - (B.act.fightFrom || B.act.until || w) >= IPO.fightWeeks) { B.act.state = 'gone'; I.price *= 0.98; tick(null, 'info', `${B.act.name} gibt auf und verkauft seine Aktien.`, true); }
    if (B.act && B.act.state === 'gone' && w - B.act.w > 52) B.act = null;
  }

  // ---------- Rückkauf zählt für den Aktivisten ----------
  const buybackOld = A_.buyback;
  A_.buyback = function (s, usd) { const r = buybackOld(s, usd); if (r.ok && s.ipo) s.ipo.bb = (s.ipo.bb || 0) + Math.min(+usd, Infinity); return r; };

  // ---------- Tochter an die Börse ----------
  function subIpo(s, k, pct) {
    const K = konzInit(s), t = K.subs[k];
    if (!t || !SUBS[k].sell || t.sold) return err('Diese Tochter kann nicht an die Börse.');
    if (![0.25, 0.49].includes(pct)) return err('Ungültiger Anteil');
    if (t.minor) return err(`${t.minor.to} hält schon ${Math.round(t.minor.pct * 100)} %.`);
    if (t.price === 'vorzug') return err('An die Börse nur mit Marktpreisen in der Konzern-Verrechnung (Vorzugspreis aufheben).');
    const h = t.hist.slice(-13), avg = h.length ? h.reduce((a, x) => a + x.profit, 0) / h.length : 0;
    if (t.hist.length < 13 || avg <= 0) return err('Die Börse will mindestens 13 Wochen Zahlen mit Gewinn sehen.');
    const v = subValue(s, k); if (v < 10e6) return err(`${t.name} ist zu klein für die Börse (Wert ${money(v)}, mindestens $10 Mio.).`);
    const mood = Math.exp(0.25 * s.bx.mood), price = Math.round(v * pct * mood * (1 - IPO.subFee) / 1e5) * 1e5;
    s.cash += price;
    t.minor = { pct, to: 'Publikum (Börse)', price, w: s.week, paid: 0, listed: { cap0: v * mood, cap: v * mood, hist: [Math.round(v * mood / 1e5) / 10] } };
    const m = `${t.name} an der Börse: ${pc4(pct)} verkauft für ${money(price)} (Bewertung ${money(v * mood)}, Börsenstimmung ${s.bx.mood >= 0 ? 'hilft' : 'drückt'}). Die Publikumsaktionäre bekommen ihren Anteil am Gewinn, Vorzugspreise sind gesperrt.`;
    K.log.unshift({ w: s.week, t: 'good', m }); s.log.unshift({ w: s.week, t: 'good', m });
    return ok(m);
  }
  // ---------- Konzern-Modus mit echtem Kapitalbedarf ----------
  function setCapMode(s, on) {
    s.bx.capMode = !!on;
    return ok(on ? `Konzern-Modus mit Kapitalbedarf: Kredit nur noch bis ${money(creditLimit(s))}. Grosse Schritte brauchen jetzt Gewinne, Börsengang, Kapitalerhöhung oder eigene Aktien.` : 'Kredit wieder ohne Limit.');
  }

  Object.assign(BXA, { ipoPrep, ipoPrice, ipoCancel, actAnswer, subIpo, capMode: setCapMode });
  Object.assign(root.Game, { IPO, ACT_DEM, bookDemand, ownTsr, idxTsr });
