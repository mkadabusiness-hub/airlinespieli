// Airlinespieli – Phase 5a: eigenes Reiseportal (OTA) als Konzern-Tochter, Hotels
// Besucher aus Suchmaschinen/Metasuche (Budget, Klickpreis) und Bekanntheit, Konversion nach Bewertungen,
// Servicegebühr und Ranking. Verkauft eigene UND fremde Flüge: fremde bringen Provision, eigene bevorzugen
// hilft der Airline, schadet Konversion und Bewertungen. Hotels: Agentur, Händler oder Kontingente,
// Hotelpartner verhandeln. Konkurrenz-Portal mit Preiskrieg. Zustand s.portal (null, bis gegründet).
'use strict';

  const PT = {
    setup: 8e6, weeks: 8, tech: 80000,
    svc: [{ name: 'Minimal', cost: 20000 }, { name: 'Standard', cost: 60000 }, { name: 'Gut', cost: 120000 }, { name: 'Erstklassig', cost: 200000 }],
    fees: [0, 5, 10, 20], mkts: [50000, 100000, 200000, 400000, 800000],
    conv: 0.025, organic: 600000, comm: 18, perPax: 1.8,
    bias: {
      neutral: { name: 'Neutral (beste Treffer zuerst)', own: 1, conv: 1, rev: 0, push: 0 },
      bevorzugt: { name: 'Eigene Flüge bevorzugt', own: 1.6, conv: 0.92, rev: -0.2, push: 0.05 },
      exklusiv: { name: 'Eigene Flüge zuoberst, fremde versteckt', own: 2.6, conv: 0.7, rev: -0.6, push: 0.1 },
    },
    hotel: {
      agentur: { name: 'Agentur', info: 'Du vermittelst und bekommst Provision vom Hotel. Kein Risiko, kleine Marge.' },
      haendler: { name: 'Händler', info: 'Du kaufst Zimmer zum Nettopreis und setzt den Verkaufspreis selbst. Höhere Marge, aber zu teuer = weniger Buchungen.' },
      kontingent: { name: 'Kontingent', info: 'Du kaufst feste Zimmer pro Woche sehr billig. Leere Zimmer bezahlst du trotzdem.' },
    },
    attach: 0.25, nights: 3, room: 120, netF: 0.75, allotF: 0.6, allotSell: 0.9,
    rivals: ['Reisefuchs', 'Bookwelt', 'FlyCompare'],
  };
  const PARTNERS = [
    { name: 'Alpenhof Hotels', w: 0.25, comm: 0.15, disc: 0.25 },
    { name: 'Riviera Collection', w: 0.2, comm: 0.14, disc: 0.24 },
    { name: 'Gulf Pearl Hotels', w: 0.2, comm: 0.16, disc: 0.26 },
    { name: 'City Lodge Group', w: 0.2, comm: 0.12, disc: 0.22 },
    { name: 'Sahara Resorts', w: 0.15, comm: 0.17, disc: 0.27 },
  ];
  const pOn = s => !!(s.portal && s.portal.on && s.week >= s.portal.ready);
  function ptlPush(s) { const P = s.portal; return pOn(s) ? (P.push || 0) : 0; }

  function portalFound(s, name) {
    if (s.portal && s.portal.on) return err('Du hast schon ein Reiseportal.');
    if (s.cash < PT.setup) return err(`Zu wenig Geld (Aufbau ${money(PT.setup)}).`);
    name = String(name || '').trim().replace(/[<>]/g, '').slice(0, 30) || (String(s.name).split(' ')[0] + ' Reisen');
    s.cash -= PT.setup;
    s.portal = {
      on: true, ready: s.week + PT.weeks, aw: 0.05, rev: 3.5, mkt: 200000, fee: 10, svc: 1, bias: 'neutral',
      hotel: { model: 'agentur', markup: 0.25, allot: 0 },
      partners: PARTNERS.map(p => ({ name: p.name, comm: p.comm, disc: p.disc, rel: 0.6, angry: 0, gone: 0 })),
      rival: { name: PT.rivals[s.week % PT.rivals.length], war: 0 }, capture: 0, push: 0, last: null, hist: [],
    };
    const t = konzInit(s).subs.portal; t.name = name;
    const m = `Reiseportal «${name}» gegründet (${money(PT.setup)}). Online ab ${weekLabel(s, s.portal.ready)}.`;
    s.log.unshift({ w: s.week, t: 'good', m }); konzInit(s).log.unshift({ w: s.week, t: 'good', m });
    return ok(m);
  }
  function portalSet(s, k, v) {
    const P = s.portal; if (!P || !P.on) return err('Zuerst ein Reiseportal gründen.');
    if (k === 'mkt') { v = +v; if (!PT.mkts.includes(v)) return err('Ungültig'); P.mkt = v; return ok(`Suchmaschinen-Budget ${money(v)} pro Woche.`); }
    if (k === 'fee') { v = +v; if (!PT.fees.includes(v)) return err('Ungültig'); P.fee = v; return ok(`Servicegebühr $${v} pro Buchung.`); }
    if (k === 'svc') { v = +v; if (!PT.svc[v]) return err('Ungültig'); P.svc = v; return ok(`Kundenservice ${PT.svc[v].name}.`); }
    if (k === 'pkg') { P.pkg = v === true || v === '1' || v === 1; return ok(P.pkg ? 'Dynamische Pakete an: Flug, Hotel, Transfer und Ausflug zu einem Paketpreis.' : 'Dynamische Pakete aus.'); }
    if (k === 'bias') { if (!PT.bias[v]) return err('Ungültig'); P.bias = v; return ok(PT.bias[v].name + '.'); }
    if (k === 'model') { if (!PT.hotel[v]) return err('Ungültig'); P.hotel.model = v; if (v !== 'kontingent') P.hotel.allot = 0; return ok(`Hotels im ${PT.hotel[v].name}-Modell.`); }
    if (k === 'markup') { v = +v; if (![0.15, 0.25, 0.35].includes(v)) return err('Ungültig'); P.hotel.markup = v; return ok(`Aufschlag ${Math.round(v * 100)} % auf den Nettopreis.`); }
    if (k === 'allot') { v = Math.round(+v); if (!(v >= 0 && v <= 50000)) return err('0 bis 50 000 Zimmernächte'); if (P.hotel.model !== 'kontingent') return err('Nur im Kontingent-Modell.'); P.hotel.allot = v; return ok(`Kontingent ${fmt(v)} Zimmernächte pro Woche.`); }
    return err('Ungültig');
  }
  // Hotelpartner nachverhandeln: Erfolg hängt von deinem Volumen und der Beziehung ab
  function portalHaggle(s, i) {
    const P = s.portal; if (!pOn(s)) return err('Das Portal ist noch nicht online.');
    const p = P.partners[i]; if (!p || p.gone > s.week) return err('Kein aktiver Partner.');
    if (p.angry > s.week) return err(`${p.name} ist verärgert und verhandelt erst ab ${weekLabel(s, p.angry)}.`);
    if (p.lastAsk && s.week - p.lastAsk < 13) return err('Pro Partner nur alle 13 Wochen.');
    const vol = P.last ? P.last.hotelBk : 0, chance = clamp(0.2 + 0.45 * Math.min(1, vol / 3000) + 0.3 * (p.rel - 0.5), 0.05, 0.85);
    const r = rngFrom(s.week * 433 + i * 97 + Math.round(vol))();
    p.lastAsk = s.week;
    if (r < chance) {
      p.comm = Math.min(0.22, p.comm + 0.015); p.disc = Math.min(0.32, p.disc + 0.015); p.rel = Math.max(0.2, p.rel - 0.05);
      return ok(`${p.name} gibt nach: Provision ${Math.round(p.comm * 1000) / 10} %, Nettorabatt ${Math.round(p.disc * 1000) / 10} % (Chance war ${Math.round(chance * 100)} %).`);
    }
    p.rel -= 0.3; p.angry = s.week + 13;
    if (p.rel < 0) { p.gone = s.week + 26; p.rel = 0.3; return err(`${p.name} bricht die Zusammenarbeit ab (26 Wochen). Weniger Hotelauswahl im Portal.`); }
    return err(`${p.name} lehnt ab und ist 13 Wochen verärgert (halb so viele Zimmer im Angebot). Chance war ${Math.round(chance * 100)} %.`);
  }

  // ---------- Woche (aus simulateWeek, vor der Konzern-Rechnung) ----------
  function portalWeek(s, news) {
    const P = s.portal;
    if (!P || !P.on) return { rev: 0, cost: 0 };
    const w = s.week;
    if (w < P.ready) { P.last = null; return { rev: 0, cost: 0 }; }
    if (w === P.ready) news.push({ t: 'good', m: `Dein Reiseportal ist online. Steuere es unter Marketing → Reiseportal.` });
    const r = rngFrom(w * 6007 + 13), wy = ((w - 1) % 52) + 1, B = PT.bias[P.bias];
    // Konkurrenz-Portal: Preiskrieg
    if (P.rival.war <= w && r() < 0.025) { P.rival.war = w + 8; news.push({ t: 'bad', m: `Preiskrieg: ${P.rival.name} streicht 8 Wochen lang alle Servicegebühren und kauft teure Suchanzeigen. Deine Konversion sinkt, Klicks werden teurer – ausser du verzichtest auch auf Gebühren.` }); }
    const war = P.rival.war > w;
    const cpc = 0.6 * Math.sqrt(1 + P.mkt / 2e6) * (war ? 1.3 : 1);
    const paid = P.mkt / cpc, organic = PT.organic * P.aw, V = paid + organic;
    const season = 1 + 0.12 * Math.cos(2 * Math.PI * (wy - 28) / 52);
    const loy = subActive(s, 'loyalty') && owned(s, 'loyalty') ? 1.05 : 1;
    const conv = (P.pkg ? 0.98 : 1) * PT.conv * Math.pow(P.rev / 4, 1.5) * Math.exp(-(P.fee - 10) / 25) * B.conv * (war ? (P.fee === 0 ? 0.95 : 0.8) : 1) * loy * (1 + 0.03 * (vtOf(s).app || 0));
    const bk = V * conv * season * (1 + (r() - 0.5) * 0.06);
    const ownSh = clamp(clamp(s.routes.length / 60, 0.02, 0.35) * B.own, 0, 0.8);
    const bOwn = bk * ownSh, bFor = bk - bOwn;
    const commRev = bFor * PT.comm, feeRev = bk * P.fee;
    // Hotels
    const act = P.partners.filter(p => !(p.gone > w)), wAll = PARTNERS.reduce((a, p) => a + p.w, 0);
    const wAct = act.reduce((a, p) => a + PARTNERS.find(q => q.name === p.name).w * (p.angry > w ? 0.5 : 1), 0);
    const avg = k => wAct ? act.reduce((a, p) => a + PARTNERS.find(q => q.name === p.name).w * (p.angry > w ? 0.5 : 1) * p[k], 0) / wAct : 0;
    const H = P.hotel, val = PT.nights * PT.room * season;
    let att = PT.attach * (wAct / wAll) * (P.pkg ? 1.35 : 1), hotelRev = 0, hotelCost = 0, empty = 0; // Pakete: mehr Hotels
    if (H.model === 'agentur') hotelRev = bk * att * val * avg('comm');
    else if (H.model === 'haendler') {
      const net = PT.netF - (avg('disc') - 0.25), idx = net * (1 + H.markup);
      att *= Math.exp(-(idx - 0.9) * (P.pkg ? 2 : 4)); // im Paket sieht der Kunde den Hotelpreis nicht
      hotelRev = bk * att * val * (idx - net);
    } else {
      const dem = bk * att * 1.1 * PT.nights * season, sold = Math.min(H.allot, dem), price = PT.room * (PT.allotF - (avg('disc') - 0.25));
      hotelRev = sold * PT.room * PT.allotSell + (dem - sold) * PT.room * avg('comm'); // Überhang als Agentur
      hotelCost = H.allot * price; empty = H.allot - sold; att *= 1.1;
    }
    const hotelBk = bk * att, pkgRev = P.pkg ? hotelBk * 22 : 0; // Transfer und Ausflug im Paket
    const svcCost = PT.svc[P.svc].cost, cost = PT.tech + svcCost + P.mkt + hotelCost, rev = commRev + feeRev + hotelRev + pkgRev;
    // Bewertungen und Bekanntheit
    const revT = clamp(2.6 + P.svc * 0.6 + B.rev - (war ? 0.1 : 0), 1, 5);
    P.rev = clamp(P.rev + (revT - P.rev) * 0.05, 1, 5);
    P.aw = clamp(P.aw + 0.006 * Math.sqrt(P.mkt / 200000) - 0.008 * P.aw + 0.002 * (P.rev - 3.5), 0.02, 1); // Bekanntheit wächst langsam (Halbwertszeit ~1,5 Jahre)
    // Wirkung auf die Airline (nächste Woche): Anteil des OTA-Kanals über das eigene Portal, Schub für eigene Flüge
    const pax = s.last ? s.last.pax || 0 : 0;
    P.capture = pax > 0 ? clamp(bOwn * PT.perPax / (pax * VT.base.ota), 0, 0.8) : 0;
    P.push = clamp(V / 1.5e6, 0, 1) * B.push;
    P.last = { V, paid, organic, cpc, conv, bk, bOwn, bFor, commRev, feeRev, hotelRev, pkgRev, hotelCost, hotelBk, empty, svcCost, mkt: P.mkt, tech: PT.tech, rev, cost, profit: rev - cost, war };
    P.hist.push({ w, rev: Math.round(rev), profit: Math.round(rev - cost), bk: Math.round(bk) }); if (P.hist.length > 52) P.hist.shift();
    return { rev, cost };
  }

  Object.assign(root.Game, { PT, PARTNERS, vt: { set: vtSet, found: portalFound, portal: portalSet, haggle: portalHaggle } });
