// Airlinespieli – Phase 5a: Vertriebskanäle der Airline
// Direkt (Website/App), fremde Reiseportale (OTA), GDS und Reisebüros, Firmenkunden, eigenes Reiseportal.
// Jeder Kanal hat Kosten (Anteil am Umsatz) und erreicht andere Kunden. Standard-Mix = genau 4 % wie bisher,
// ohne Eingriff ändert sich keine Zahl. Zustand: s.vt = { app, gds, ota, corp }.
'use strict';

  const VT = {
    base: { direct: 0.30, ota: 0.25, gds: 0.35, corp: 0.10 },
    cost: { direct: 0.015, ota: 0.06, gds: 0.05, gdsSur: 0.03, corp: 0.03, portal: 0.015 },
    app: [
      { name: 'Standard-Website', cost: 0, sh: 0, u: 0 },
      { name: 'Gute App', cost: 40000, sh: 0.05, u: 0.02 },
      { name: 'Top-App mit Bordkarte und Umbuchen', cost: 100000, sh: 0.10, u: 0.04 },
      { name: 'Beste der Branche', cost: 220000, sh: 0.15, u: 0.06 },
    ],
    gds: {
      voll: { name: 'Volle Teilnahme', keep: 1, toDirect: 0, u: { F: 0, J: 0, W: 0, Y: 0 }, info: 'Reisebüros und Firmen-Reisestellen finden alle deine Tarife. Teuerster Kanal nach den OTAs.' },
      aufpreis: { name: 'Aufpreis auf GDS-Buchungen', keep: 0.6, toDirect: 0.7, u: { F: -0.12, J: -0.12, W: -0.04, Y: 0 }, info: 'Wie die grossen Netzwerk-Airlines: $15 Zuschlag pro Reisebüro-Buchung. 40 % der Buchungen wandern zu dir direkt, aber Firmenkunden ärgern sich.' },
      raus: { name: 'Raus aus den GDS', keep: 0, toDirect: 0.5, u: { F: -0.4, J: -0.4, W: -0.12, Y: -0.05 }, info: 'Keine GDS-Gebühren mehr, aber Reisebüros und Firmen-Reisestellen sehen dich nicht. Business-Nachfrage bricht ein.' },
    },
    ota: {
      gelistet: { name: 'Bei fremden Portalen gelistet', toDirect: 0, u: { F: 0, J: 0, W: 0, Y: 0 }, info: 'Fremde Portale verkaufen deine Flüge gegen Provision und bringen Ferien- und Preisvergleichs-Kunden.' },
      raus: { name: 'Nur eigene Kanäle', toDirect: 0.4, u: { F: 0, J: -0.02, W: -0.1, Y: -0.15 }, info: 'Keine Provision an fremde Portale, aber viele Ferienreisende finden dich nicht mehr – ausser über dein eigenes Reiseportal.' },
    },
    corp: [0, 0.05, 0.10], corpU: 0.12, corpShare: 1.2,
  };
  const vtOf = s => s.vt || (s.vt = { app: 0, gds: 'voll', ota: 'gelistet', corp: 0 });
  const ptlCap = s => (s.portal && s.portal.on && s.week >= s.portal.ready && s.portal.capture) || 0;
  function vtDefault(s) {
    const v = s.vt;
    return !v || (!v.app && v.gds === 'voll' && v.ota === 'gelistet' && !v.corp && !ptlCap(s) && !ptlPush(s));
  }
  // Anteile am Umsatz je Kanal und Vertriebskosten-Satz
  function vtShares(s) {
    const v = vtOf(s), B = VT.base;
    let d = B.direct, o = B.ota, g = B.gds, c = B.corp, p = 0, lost = 0;
    const cs = v.corp * VT.corpShare; c += cs; g -= cs;
    const a = VT.app[v.app].sh, fo = a * o / (o + g); d += a; o -= fo; g -= a - fo;
    const G = VT.gds[v.gds];
    if (G.keep < 1) { const rm = g * (1 - G.keep); g -= rm; d += rm * G.toDirect; lost += rm * (1 - G.toDirect); }
    const cap = ptlCap(s);
    if (v.ota === 'raus') { const rm = o; o = 0; p = rm * cap; d += (rm - p) * VT.ota.raus.toDirect; lost += (rm - p) * (1 - VT.ota.raus.toDirect); }
    else { p = o * cap; o -= p; }
    const tot = d + o + g + c + p, C = VT.cost;
    const rate = (d * C.direct + o * C.ota + g * (v.gds === 'aufpreis' ? C.gdsSur : C.gds) + c * (C.corp + v.corp) + p * C.portal) / tot;
    return { direct: d / tot, ota: o / tot, gds: g / tot, corp: c / tot, portal: p / tot, lost, rate };
  }
  const salesRate = s => vtDefault(s) ? 0.04 : vtShares(s).rate;
  const vtFixed = s => VT.app[vtOf(s).app].cost;
  // Nutzen-Wirkung im Passagier-Entscheid (im Trichter als «Vertrieb» sichtbar)
  function vtU(s, x, y, cls) {
    if (vtDefault(s)) return 0;
    const v = vtOf(s), cap = ptlCap(s);
    let u = VT.gds[v.gds].u[cls] + VT.ota[v.ota].u[cls] * (1 - cap);
    if (cls === 'Y' || cls === 'W') u += VT.app[v.app].u + ptlPush(s);
    if (cls === 'J' || cls === 'F') u += v.corp / 0.05 * VT.corpU;
    return u;
  }
  function vtSet(s, k, val) {
    const v = vtOf(s);
    if (k === 'app') { val = +val; if (!VT.app[val]) return err('Ungültig'); v.app = val; return ok(`${VT.app[val].name}${VT.app[val].cost ? ` (${money(VT.app[val].cost)} pro Woche)` : ''}.`); }
    if (k === 'gds') { if (!VT.gds[val]) return err('Ungültig'); v.gds = val; return ok(VT.gds[val].name + '.'); }
    if (k === 'ota') { if (!VT.ota[val]) return err('Ungültig'); v.ota = val; return ok(VT.ota[val].name + '.'); }
    if (k === 'corp') { val = +val; if (!VT.corp.includes(val)) return err('Ungültig'); v.corp = val; return ok(val ? `Firmenrabatt ${Math.round(val * 100)} % auf Business: mehr Firmenkunden, aber weniger Erlös pro Ticket.` : 'Kein Firmenrabatt.'); }
    return err('Ungültig');
  }
  function vtView(s) {
    const sh = vtShares(s), rev = s.last ? s.last.routeRevenue || s.last.revenue || 0 : 0, C = VT.cost, v = vtOf(s);
    const cost = { direct: C.direct, ota: C.ota, gds: v.gds === 'aufpreis' ? C.gdsSur : C.gds, corp: C.corp + v.corp, portal: C.portal };
    const rows = ['direct', 'portal', 'ota', 'gds', 'corp'].map(k => ({ k, share: sh[k], cost: cost[k], amount: rev * sh[k] * cost[k] }));
    return { sh, rows, rate: salesRate(s), rev, fixed: vtFixed(s), def: vtDefault(s) };
  }

  Object.assign(root.Game, { VT, vtShares, salesRate, vtU, vtView, vtDefault });
