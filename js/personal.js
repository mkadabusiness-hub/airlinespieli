// Airlinespieli – Personal, Faktoren-Übersicht, Gebühren, Export als window.Game
// Teil von Spiellogik/Oberfläche, klassisches Skript (gemeinsamer globaler Bereich, Reihenfolge siehe index.html).
'use strict';

  // ---------- Personal ----------
  function staffFx(s) {
    const g = s.staff;
    const service = (g.cab.sat * 0.6 + g.gnd.sat * 0.4) / 100;
    const punct = (g.pil.sat * 0.3 + g.gnd.sat * 0.4 + g.tech.sat * 0.3) / 100;
    const mxMult = 1.25 - 0.5 * g.tech.sat / 100;
    return { service, punct, mxMult, uService: 0.5 * (service - 0.55), uPunct: 0.3 * (punct - 0.55) };
  }
  function staffNeed(s, paxWeek) {
    let pilH = 0, cabH = 0;
    for (const r of s.routes) {
      const d = dist(r.a, r.b);
      for (const id in (r.alloc || {})) {
        const a = acById(s, id); if (!a) continue;
        const t = AC[a.type], b = blockHours(a.type, d), bh = 2 * r.alloc[id] * b;
        pilH += bh * (b > 10 ? 4 : t.wide ? 3 : 2);
        const st = seatsOf(a);
        cabH += st.tot ? bh * Math.max(2, Math.ceil(st.tot / 50)) : 0;
      }
    }
    const n = {
      pil: pilH / 15, cab: cabH / 15,
      tech: s.fleet.reduce((x, a) => x + (AC[a.type].wide ? 14 : 8), 0),
      gnd: (paxWeek || 0) / 250 + 6 * s.routes.length + 10 * (Object.keys(s.bases).length - 1),
    };
    for (const k of ['pil', 'cab', 'tech', 'gnd']) n[k] = Math.ceil(n[k] * prodOf(s.staff[k].sat));
    n.adm = Math.ceil((20 + 0.06 * (n.pil + n.cab + n.tech + n.gnd)) * prodOf(s.staff.adm.sat));
    return n;
  }
  function staffCost(s) {
    let c = 0; syncModel(s);
    for (const k in STAFF) c += s.staff[k].head * STAFF[k].wage * s.staff[k].wage / 52;
    return c * mAvg(s, 'staff');
  }
  function strikeRisk(sat) { return sat < 35 ? (35 - sat) / 35 * 0.35 : 0; }

  function portfolioValue(s) {
    let v = 0;
    for (const id in s.port) if (s.stocks[id]) v += s.port[id].sh * s.stocks[id].p;
    return v + fundValue(s) + shortValue(s); // Leerverkäufe: Sicherheit minus Rückkaufwert (boerse.js)
  }
  function fleetValue(s) {
    return s.fleet.filter(a => a.mode === 'own').reduce((x, a) => x + AC[a.type].price * 1e6 * 0.85 * Math.pow(0.93, a.age / 52), 0);
  }

  // Alle Einflussfaktoren auf einen Blick
  function factors(s) {
    const fx = staffFx(s);
    const out = [];
    const net = s.routes;
    const seas = net.length ? net.reduce((x, r) => x + seasonFactor(s.week, r.a, r.b), 0) / net.length : seasonFactor(s.week, 'ZRH', 'BCN');
    const booms = s.events.filter(e => e.type === 'boom' && e.until >= s.week);
    out.push({ group: 'Nachfrage', items: [
      { name: 'Saison', v: seas, txt: (seas > 1.03 ? 'Hochsaison' : seas < 0.97 ? 'Nebensaison' : 'Normale Saison') + (() => { const n = [...new Set(net.flatMap(r => specialSeason(s.week, r.a, r.b).names))]; return n.length ? ': ' + n.join(', ') : ''; })() },
      { name: 'Ruf', v: Math.exp((s.rep - 50) / 50 * 0.4), txt: `Ruf ${Math.round(s.rep)} von 100. Guter Ruf zieht Passagiere von der Konkurrenz ab.` },
      { name: 'Service', v: Math.exp(fx.uService), txt: `Freundlichkeit von Kabine und Boden (${Math.round(fx.service * 100)} von 100)` },
      { name: 'Pünktlichkeit', v: Math.exp(fx.uPunct), txt: `Cockpit, Boden und Technik zusammen (${Math.round(fx.punct * 100)} von 100)` },
      { name: 'Grossanlässe', v: booms.length ? 1.4 : 1, txt: booms.length ? booms.map(b => AP[b.ap].city).join(', ') + ': +40 % Nachfrage' : 'Zurzeit keine' },
    ] });
    // Konkurrenz
    let pr = 0, n = 0, entr = 0, gone = 0, cut = 0;
    for (const r of net) {
      const k = pairKey(r.a, r.b), cm = s.cmp[k] || {};
      for (const c in cm) { pr += cm[c].pf / cm[c].pf0; n++; if (cm[c].pf < cm[c].pf0 * 0.95) cut++; }
      entr += (s.compExtra[k] || []).length;
      gone += (s.cmpOut[k] || []).length;
    }
    const partners = STOCKS.list.filter(st => stakeOf(s, st.id) >= 0.03);
    out.push({ group: 'Konkurrenz', items: [
      { name: 'Preisdruck', v: n ? pr / n : 1, txt: cut ? `${cut} Airlines sind billiger als sonst, weil du ihnen Kunden abnimmst` : n ? 'Die Konkurrenz hält ihre normalen Preise' : 'Keine Konkurrenz auf deinen Routen' },
      { name: 'Verdrängt', v: 1, raw: String(gone), txt: gone ? `${gone} Airlines haben eine Strecke wegen dir eingestellt` : 'Noch keine Airline hat aufgegeben' },
      { name: 'Neue Konkurrenten', v: 1, raw: String(entr), txt: entr ? `${entr} Airlines sind wegen dir neu eingestiegen` : 'Niemand ist bisher neu eingestiegen' },
      { name: 'Partner-Airlines', v: 1, raw: String(partners.length), txt: partners.length ? partners.map(p => p.name).join(', ') + ' (ab 3 %: kein Preiskampf)' : 'Ab 3 % Aktienanteil führt eine Airline keinen Preiskampf gegen dich' },
    ] });
    // Personal
    const sats = Object.keys(STAFF).map(k => s.staff[k].sat);
    const avgSat = sats.reduce((x, y) => x + y, 0) / sats.length;
    const heads = Object.keys(STAFF).reduce((x, k) => x + s.staff[k].head, 0);
    const prodAvg = heads ? Object.keys(STAFF).reduce((x, k) => x + s.staff[k].head * prodOf(s.staff[k].sat), 0) / heads : prodOf(avgSat);
    const worst = Object.keys(STAFF).reduce((a, k) => s.staff[k].sat < s.staff[a].sat ? k : a, 'pil');
    out.push({ group: 'Personal', items: [
      { name: 'Zufriedenheit', v: avgSat / 60, raw: Math.round(avgSat) + '/100', txt: `Am unzufriedensten: ${STAFF[worst].name} (${Math.round(s.staff[worst].sat)})` },
      { name: 'Produktivität', v: 1 / prodAvg, txt: 'Zufriedene Leute schaffen mehr, du brauchst weniger Personal' },
      { name: 'Wartungskosten', v: fx.mxMult, inv: true, txt: 'Motivierte Technik arbeitet sorgfältiger und günstiger' },
      { name: 'Streikrisiko', v: 1, raw: Math.round(Math.max(...sats.map(strikeRisk)) * 100) + ' %', bad: Math.max(...sats.map(strikeRisk)) > 0, txt: 'Unter 35 Zufriedenheit drohen Streiks' },
    ] });
    // Netz und Flugplan
    let cw = 0, cn = 0;
    for (const r of net) for (const c of connections(s, r)) { cn++; if (Math.min(c.waitOut, c.waitBack) <= 3) cw++; }
    out.push({ group: 'Netz', items: [
      { name: 'Basen', v: 1, raw: String(Object.keys(s.bases).length), txt: Object.keys(s.bases).map(c => AP[c].city).join(', ') },
      { name: 'Gute Anschlüsse', v: 1, raw: cn ? Math.round(cw / cn * 100) + ' %' : '–', bad: cn > 2 && cw / cn < 0.5, txt: 'Anteil der Umsteigeverbindungen mit höchstens 3 Stunden Wartezeit' },
    ] });
    out.push({ group: 'Kosten', items: [
      { name: 'Kerosinpreis', v: s.market.fuel / 780, inv: true, txt: `$${fmt(s.market.fuel)} pro Tonne, Durchschnitt $780` },
      { name: 'CO₂-Preis', v: s.market.co2 / 85, inv: true, txt: `$${fmt(s.market.co2)} pro Tonne, Durchschnitt $85` },
      { name: 'Lohnniveau', v: heads ? Object.keys(STAFF).reduce((x, k) => x + s.staff[k].head * s.staff[k].wage, 0) / heads : Object.keys(STAFF).reduce((x, k) => x + s.staff[k].wage, 0) / Object.keys(STAFF).length, inv: true, txt: 'Durchschnitt deiner Löhne im Vergleich zum Markt' },
    ] });
    return out;
  }

  function fee(code, units) {
    const A = AP[code];
    return (600 + 8 * units) * [1, 1.25, 1.6, 2.2][A.slot] * (0.7 + 0.3 * A.w) * (EFF.feeMult[code] || 1);
  }


  root.Game = {
    AP, CODES, AC, ETS, RWY, rwyNeed, cantFly, canFly, CURFEW, WIN, WIN_KEYS, TYPES, HUB_OF, dist, pairKey, baseDemand, refFare, jShare, carriersOn, cmpGet, compConnections, competitionLevel,
    seatsOf, blockHours, rotation, sched, routeRt, suggestFreq, capFor, freeHours, usedHours, busyOf, acById, tzOff, WEEK_H, newGame, simulateWeek, analyze, connections, timeline,
    routeLegs, slotNeeds, slotsUsedWin, slotsUsed, slotsOwned, fee, relation, baseCost, inCurfew, windowOf, mctOf, tzOff, hm, dur, mod24, routeName,
    act: A_, fmt, money, weekLabel, clamp, estimateRoute, routeAdvice, STAFF, STOCKS, STOCK, GROUP_OF, stakeOf, sharesOut, staffFx, staffNeed, staffCost,
    slotQuote, depStrip, nearFree, autoPlan, strikeRisk, prodOf, portfolioValue, fleetValue, factors, upgrade, PLANS, planLeft, checkInfo, isDown, bellyOf, cargoDemand, cargoYield, cargoFlow, routeCargoCap, CAMP, SPONSORS, activeSponsors, SERVICE, valuation, ipoCheck, crisisDemand, CLS, CLS_NAME, classShares, space, defaultCab, classSet, priceOf, ALLIANCES, allianceOf, allianceMembers, isAllied, joinChance, inviteCandidates, inviteChance, hubConflicts, RULES, MODULES, regionOf, moduleOffer, newAirportOffer, rushPrice, curfewOf, airportIncome, carrierType, bestDeparture, slotCheck, recommend, optimizeBase, GOALS, suitableType, slotPool, slotPrice, compSlotUse, compDeps, BANDS, withDep, ownDeps, fitsAnywhere, compact, typeAdvice, routesFor, needFor, ANC, ancPax, ancUpgrade, ancRep, feedNodes, creditLimit, loanRate, fareMarket, specialSeason, islamPhase, RM_SYS, noShow, MODELS, syncModel, ffpU, SCEN, newScenario, LUX, SCALE, SCALE_NAME, PARTNER, luxDemand, luxTier, luxSync, FUND_TIER, ccName, fundCap, fundUnits, fundStake, fundTier, fundCountries, fundDrivers, fundIdx, fundValue, fundAps, DEST, destSize, destShare, hubScore, hubRed, stopConv, stopCost, hubOf, HOME, fleetFamilies, fleetMixCost, FAMILY,
    SUBS, SUB_KEYS, STRAT, CHEF_PAY, konzInit, konzFx, subActive, subValue, subBalance, konzernView, synergies, rebuyPrice, kz: KZ,
    funnel, funnelWhy, meParts, genericU, demandLight, weekProblems, newSevere, options, netCtx,
  };
