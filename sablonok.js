/* =========================================================
   VERSENYMOTOR – sablonok.js
   Beépített sablonok. A Karácsonyi Kupa a régi rendszer gépileg
   ellenőrzött menetrendjeit használja (6–9 csapat), ha a játékai
   változatlanok.
   ========================================================= */
(function (g) {
  'use strict';

  var KARACSONY_JATEKOK = [
    { id: 'BOW', nev: 'Bowling', tipus: 'pontgyujto', szint: 'csapat', palyak: 2, hanyszor: 2, egyszerre: false,
      eredmeny: { mod: 'szam', max: 300, cimke: 'Hány fát gurított a csapat összesen? (10 frame, Baker)' },
      beiras: 'sajat', ertek: 'helyezes', maxPont: 12, kiegyenlit: true },
    { id: 'BIL', nev: 'Biliárd', tipus: 'parharc', szint: 'egyseg', palyak: 2, hanyszor: 2, egyszerre: false,
      eredmeny: { mod: 'gyd', szam: { cimke: 'Hány SAJÁT golyótok maradt fent?', max: 7, jobb: 'kevesebb' } },
      beiras: 'sajat', kiegyenlit: true },
    { id: 'DARTS', nev: 'Darts', tipus: 'parharc', szint: 'egyseg', palyak: 1, hanyszor: 1, egyszerre: false,
      eredmeny: { mod: 'cel', cel: 301, irany: 'le', cimke: 'Hány pont maradt nálatok? (301, szimpla be/ki)' },
      beiras: 'sajat', kiegyenlit: true },
    { id: 'CSOCSO', nev: 'Csocsó', tipus: 'parharc', szint: 'egyseg', palyak: 1, hanyszor: 1, egyszerre: false,
      eredmeny: { mod: 'cel', cel: 10, irany: 'fel', cimke: 'Hány gólt rúgtatok? (10 gólig)' },
      beiras: 'sajat', kiegyenlit: true },
    { id: 'SHUF', nev: 'Shuffleboard', tipus: 'parharc', szint: 'egyseg', palyak: 1, hanyszor: 1, egyszerre: false,
      eredmeny: { mod: 'tobb', max: 30, skala: 15, cimke: 'Hány pontotok lett? (3 end)' },
      beiras: 'sajat', kiegyenlit: true }
  ];

  var SABLONOK = [
    // 13. rész: a listában nem látszik (rejtett) – a felállást a program a beállításokból ismeri fel (karacsonyiMegfelel)
    { id: 'karacsony', rejtett: true, nev: 'Karácsonyi Kupa', leiras: '4 fős csapatok párokban · 7 pálya: 2 bowling, 2 biliárd, darts, csocsó, shuffleboard · saját beírás',
      beallit: { jatekosok: 28, meret: 4, maradek: 'nagyobb', bontas: 2, kulonbseg: 'B', osszIdo: 150, valtasPerc: 4 },
      jatekok: KARACSONY_JATEKOK },
    { id: 'kviz', nev: 'Kvízest', leiras: '5 fős csapatok egyben · kvíz, mindenki egyszerre, 6 forduló · versenybíró írja be',
      beallit: { jatekosok: 30, meret: 5, maradek: 'kisebb', bontas: 1, kulonbseg: 'A', osszIdo: 60, valtasPerc: 2 },
      jatekok: [{ id: 'KVIZ', nev: 'Kvíz', tipus: 'pontgyujto', szint: 'egyseg', palyak: 1, hanyszor: 6, egyszerre: true, perc: 8, hol: 'vegen',
        eredmeny: { mod: 'szam', max: 10, cimke: 'Pont ebben a fordulóban' }, beiras: 'biro', ertek: 'osszeg', maxPont: 12, kiegyenlit: false }] },
    { id: 'darts', nev: 'Darts-bajnokság', leiras: 'Egyéni · 2 tábla · mindenki mindenki ellen (8 főnél) · saját beírás',
      beallit: { jatekosok: 8, meret: 1, maradek: 'nagyobb', bontas: 1, kulonbseg: 'B', osszIdo: 120, valtasPerc: 2 },
      jatekok: [{ id: 'DARTS', nev: 'Darts', tipus: 'parharc', szint: 'egyseg', palyak: 2, hanyszor: 7, egyszerre: false,
        eredmeny: { mod: 'cel', cel: 301, irany: 'le', cimke: 'Hány pont maradt nálad? (301)' }, beiras: 'sajat', kiegyenlit: true }] },
    { id: 'ures', nev: 'Üres verseny', leiras: 'Mindent te állítasz be',
      beallit: { jatekosok: 16, meret: 4, maradek: 'nagyobb', bontas: 1, kulonbseg: 'B', osszIdo: 90, valtasPerc: 3 },
      jatekok: [{ id: 'J1', nev: 'Játék 1', tipus: 'parharc', szint: 'egyseg', palyak: 1, hanyszor: 1, egyszerre: false,
        eredmeny: { mod: 'gyd', szam: null }, beiras: 'sajat', kiegyenlit: true }] }
  ];

  // A régi Kupa ellenőrzött menetrendjei (kulcs = csapatszám), régi formátumban
  var KARACSONY_MENETREND = {"6":[{"bowling":[2,4],"meccsek":[{"allomas":"BIL1","a":1,"b":7},{"allomas":"DARTS","a":2,"b":10},{"allomas":"CSOCSO","a":6,"b":11},{"allomas":"SHUF","a":0,"b":3}]},{"bowling":[3,5],"meccsek":[{"allomas":"BIL2","a":2,"b":4},{"allomas":"DARTS","a":0,"b":9},{"allomas":"CSOCSO","a":3,"b":8},{"allomas":"SHUF","a":1,"b":5}]},{"bowling":[1],"meccsek":[{"allomas":"BIL1","a":1,"b":11},{"allomas":"BIL2","a":0,"b":10},{"allomas":"DARTS","a":5,"b":6},{"allomas":"CSOCSO","a":7,"b":9},{"allomas":"SHUF","a":4,"b":8}]},{"bowling":[0,4],"meccsek":[{"allomas":"BIL1","a":3,"b":11},{"allomas":"BIL2","a":4,"b":7},{"allomas":"CSOCSO","a":5,"b":10},{"allomas":"SHUF","a":2,"b":6}]},{"bowling":[2],"meccsek":[{"allomas":"BIL1","a":8,"b":10},{"allomas":"BIL2","a":0,"b":6},{"allomas":"DARTS","a":3,"b":7},{"allomas":"CSOCSO","a":1,"b":2},{"allomas":"SHUF","a":9,"b":11}]},{"bowling":[0,1],"meccsek":[{"allomas":"BIL1","a":6,"b":8},{"allomas":"BIL2","a":5,"b":9},{"allomas":"DARTS","a":4,"b":11},{"allomas":"SHUF","a":7,"b":10}]},{"bowling":[3,5],"meccsek":[{"allomas":"BIL1","a":3,"b":5},{"allomas":"BIL2","a":2,"b":9},{"allomas":"DARTS","a":1,"b":8},{"allomas":"CSOCSO","a":0,"b":4}]}],"7":[{"bowling":[1,4],"meccsek":[{"allomas":"BIL1","a":0,"b":11},{"allomas":"BIL2","a":6,"b":10},{"allomas":"DARTS","a":4,"b":13},{"allomas":"CSOCSO","a":1,"b":5},{"allomas":"SHUF","a":7,"b":12}]},{"bowling":[0,6],"meccsek":[{"allomas":"BIL1","a":4,"b":11},{"allomas":"BIL2","a":8,"b":10},{"allomas":"DARTS","a":2,"b":9},{"allomas":"CSOCSO","a":3,"b":7},{"allomas":"SHUF","a":5,"b":6}]},{"bowling":[3,5],"meccsek":[{"allomas":"BIL1","a":2,"b":13},{"allomas":"BIL2","a":1,"b":9},{"allomas":"DARTS","a":5,"b":12},{"allomas":"CSOCSO","a":0,"b":4},{"allomas":"SHUF","a":3,"b":8}]},{"bowling":[0,1],"meccsek":[{"allomas":"BIL1","a":6,"b":13},{"allomas":"BIL2","a":5,"b":8},{"allomas":"DARTS","a":7,"b":11},{"allomas":"CSOCSO","a":10,"b":12},{"allomas":"SHUF","a":4,"b":9}]},{"bowling":[2,4],"meccsek":[{"allomas":"BIL1","a":1,"b":12},{"allomas":"BIL2","a":0,"b":7},{"allomas":"DARTS","a":3,"b":10},{"allomas":"CSOCSO","a":2,"b":6},{"allomas":"SHUF","a":11,"b":13}]},{"bowling":[3,6],"meccsek":[{"allomas":"BIL1","a":3,"b":4},{"allomas":"BIL2","a":2,"b":5},{"allomas":"DARTS","a":0,"b":8},{"allomas":"CSOCSO","a":9,"b":11},{"allomas":"SHUF","a":1,"b":10}]},{"bowling":[2,5],"meccsek":[{"allomas":"BIL1","a":7,"b":9},{"allomas":"BIL2","a":3,"b":12},{"allomas":"DARTS","a":1,"b":6},{"allomas":"CSOCSO","a":8,"b":13},{"allomas":"SHUF","a":0,"b":2}]}],"8":[{"bowling":[3,5],"meccsek":[{"allomas":"BIL1","a":0,"b":12},{"allomas":"BIL2","a":8,"b":14},{"allomas":"DARTS","a":4,"b":13},{"allomas":"CSOCSO","a":2,"b":9},{"allomas":"SHUF","a":1,"b":5}]},{"bowling":[2,7],"meccsek":[{"allomas":"BIL1","a":1,"b":11},{"allomas":"BIL2","a":6,"b":9},{"allomas":"DARTS","a":0,"b":3},{"allomas":"CSOCSO","a":7,"b":10},{"allomas":"SHUF","a":8,"b":12}]},{"bowling":[3,4],"meccsek":[{"allomas":"BIL1","a":11,"b":15},{"allomas":"BIL2","a":3,"b":4},{"allomas":"DARTS","a":2,"b":14},{"allomas":"CSOCSO","a":1,"b":13},{"allomas":"SHUF","a":0,"b":10}]},{"bowling":[0,6],"meccsek":[{"allomas":"BIL1","a":2,"b":5},{"allomas":"BIL2","a":4,"b":10},{"allomas":"DARTS","a":9,"b":11},{"allomas":"CSOCSO","a":3,"b":15},{"allomas":"SHUF","a":7,"b":14}]},{"bowling":[1,4],"meccsek":[{"allomas":"BIL1","a":5,"b":7},{"allomas":"BIL2","a":0,"b":14},{"allomas":"DARTS","a":10,"b":12},{"allomas":"CSOCSO","a":6,"b":11},{"allomas":"SHUF","a":13,"b":15}]},{"bowling":[0,6],"meccsek":[{"allomas":"BIL1","a":2,"b":7},{"allomas":"BIL2","a":8,"b":10},{"allomas":"DARTS","a":5,"b":15},{"allomas":"CSOCSO","a":4,"b":14},{"allomas":"SHUF","a":3,"b":6}]},{"bowling":[2,7],"meccsek":[{"allomas":"BIL1","a":3,"b":12},{"allomas":"BIL2","a":9,"b":13},{"allomas":"DARTS","a":1,"b":6},{"allomas":"CSOCSO","a":0,"b":8},{"allomas":"SHUF","a":2,"b":11}]},{"bowling":[1,5],"meccsek":[{"allomas":"BIL1","a":1,"b":15},{"allomas":"BIL2","a":6,"b":13},{"allomas":"DARTS","a":7,"b":8},{"allomas":"CSOCSO","a":5,"b":12},{"allomas":"SHUF","a":4,"b":9}]}],"9":[{"bowling":[6,8],"meccsek":[{"allomas":"BIL1","a":0,"b":2},{"allomas":"BIL2","a":1,"b":5},{"allomas":"DARTS","a":4,"b":14},{"allomas":"CSOCSO","a":9,"b":15},{"allomas":"SHUF","a":6,"b":11}]},{"bowling":[4,5],"meccsek":[{"allomas":"BIL1","a":14,"b":16},{"allomas":"BIL2","a":7,"b":15},{"allomas":"DARTS","a":1,"b":12},{"allomas":"CSOCSO","a":4,"b":6},{"allomas":"SHUF","a":3,"b":13}]},{"bowling":[1,8],"meccsek":[{"allomas":"BIL1","a":8,"b":12},{"allomas":"BIL2","a":5,"b":13},{"allomas":"DARTS","a":0,"b":10},{"allomas":"CSOCSO","a":11,"b":14},{"allomas":"SHUF","a":1,"b":7}]},{"bowling":[3,4],"meccsek":[{"allomas":"BIL1","a":3,"b":4},{"allomas":"BIL2","a":11,"b":17},{"allomas":"DARTS","a":5,"b":15},{"allomas":"CSOCSO","a":0,"b":13},{"allomas":"SHUF","a":10,"b":16}]},{"bowling":[1,5],"meccsek":[{"allomas":"BIL1","a":0,"b":14},{"allomas":"BIL2","a":12,"b":16},{"allomas":"DARTS","a":6,"b":8},{"allomas":"CSOCSO","a":1,"b":17},{"allomas":"SHUF","a":4,"b":9}]},{"bowling":[0,2],"meccsek":[{"allomas":"BIL1","a":3,"b":6},{"allomas":"BIL2","a":7,"b":10},{"allomas":"DARTS","a":11,"b":13},{"allomas":"CSOCSO","a":2,"b":8},{"allomas":"SHUF","a":15,"b":17}]},{"bowling":[6,7],"meccsek":[{"allomas":"BIL1","a":1,"b":9},{"allomas":"BIL2","a":8,"b":17},{"allomas":"DARTS","a":7,"b":16},{"allomas":"CSOCSO","a":3,"b":10},{"allomas":"SHUF","a":2,"b":5}]},{"bowling":[0,3],"meccsek":[{"allomas":"BIL1","a":2,"b":15},{"allomas":"BIL2","a":4,"b":11},{"allomas":"DARTS","a":3,"b":9},{"allomas":"CSOCSO","a":5,"b":16},{"allomas":"SHUF","a":12,"b":14}]},{"bowling":[2,7],"meccsek":[{"allomas":"BIL1","a":6,"b":13},{"allomas":"BIL2","a":9,"b":10},{"allomas":"DARTS","a":2,"b":17},{"allomas":"CSOCSO","a":7,"b":12},{"allomas":"SHUF","a":0,"b":8}]}]};

  // „Egy bowling” változat (2026. dec. 1.): körönként EGY csapat bowlingozik (a két pár a két pályán egyszerre),
  // minden csapat egyszer; a többi 5 csapat az 5 párharc-állomáson. 6 csapatra, 6 kör, gépileg keresett és ellenőrzött:
  // minden pár: 1 bowling, 2 biliárd, 1-1 darts / csocsó / shuffleboard; mind az 5 másik csapattal pontosan egyszer játszik.
  var EGYBOWL_JATEKOK = KARACSONY_JATEKOK.map(function (j) { return j.id === 'BOW' ? Object.assign({}, j, { palyak: 1, hanyszor: 1 }) : j; });
  var EGYBOWL_MENETREND = {"6":[{"bowling":[0],"meccsek":[{"allomas":"BIL1","a":9,"b":11},{"allomas":"BIL2","a":10,"b":4},{"allomas":"DARTS","a":8,"b":2},{"allomas":"CSOCSO","a":5,"b":7},{"allomas":"SHUF","a":3,"b":6}]},{"bowling":[1],"meccsek":[{"allomas":"BIL1","a":9,"b":0},{"allomas":"BIL2","a":7,"b":10},{"allomas":"DARTS","a":5,"b":11},{"allomas":"CSOCSO","a":6,"b":8},{"allomas":"SHUF","a":1,"b":4}]},{"bowling":[2],"meccsek":[{"allomas":"BIL1","a":0,"b":6},{"allomas":"BIL2","a":7,"b":2},{"allomas":"DARTS","a":9,"b":3},{"allomas":"CSOCSO","a":11,"b":1},{"allomas":"SHUF","a":10,"b":8}]},{"bowling":[3],"meccsek":[{"allomas":"BIL1","a":8,"b":5},{"allomas":"BIL2","a":3,"b":1},{"allomas":"DARTS","a":0,"b":10},{"allomas":"CSOCSO","a":9,"b":4},{"allomas":"SHUF","a":2,"b":11}]},{"bowling":[4],"meccsek":[{"allomas":"BIL1","a":11,"b":6},{"allomas":"BIL2","a":2,"b":4},{"allomas":"DARTS","a":1,"b":7},{"allomas":"CSOCSO","a":10,"b":3},{"allomas":"SHUF","a":0,"b":5}]},{"bowling":[5],"meccsek":[{"allomas":"BIL1","a":3,"b":5},{"allomas":"BIL2","a":1,"b":8},{"allomas":"DARTS","a":6,"b":4},{"allomas":"CSOCSO","a":2,"b":0},{"allomas":"SHUF","a":7,"b":9}]}]};

  // A menetrendet befolyásoló mezők a karácsonyi felállás melyik változatának felelnek meg: 'alap' | 'egybowl' | null
  // 13. rész: sablon-azonosító nélkül, a beállításokból (4 fős csapatok párokban + a játékok tulajdonságai) –
  // így saját sablonból vagy kézzel összerakva is felismeri. map: sablon-játék → a verseny saját játék-azonosítója.
  function karacsonyiMegfelel(V) {
    if (!V) return null;
    var b = V.beallit || {};
    if (Number(b.meret) !== 4 || Number(b.bontas) !== 2) return null;
    var kulcs = function (j) { return JSON.stringify([j.tipus, j.szint === 'csapat' ? 'csapat' : 'egyseg', Number(j.palyak), Number(j.hanyszor), !!j.egyszerre]); };
    var probal = function (minta, valt) {
      var l = V.jatekok || [];
      if (l.length !== minta.length) return null;
      var hasz = {}, map = {}, ok = true;
      // előbb az azonos azonosítójú (sablonból jövő) játékok, utána a többi a tulajdonságai szerint
      minta.forEach(function (mj) { l.forEach(function (j, i) { if (!map[mj.id] && !hasz[i] && j.id === mj.id && kulcs(j) === kulcs(mj)) { map[mj.id] = j.id; hasz[i] = 1; } }); });
      minta.forEach(function (mj) {
        if (map[mj.id]) return;
        for (var i = 0; i < l.length; i++) if (!hasz[i] && kulcs(l[i]) === kulcs(mj)) { map[mj.id] = l[i].id; hasz[i] = 1; return; }
        ok = false;
      });
      return ok ? { valt: valt, map: map } : null;
    };
    return probal(KARACSONY_JATEKOK, 'alap') || probal(EGYBOWL_JATEKOK, 'egybowl');
  }
  function karacsonyiValtozat(V) { var m = karacsonyiMegfelel(V); return m ? m.valt : null; }
  function karacsonyiE(V) { return karacsonyiValtozat(V) !== null; }
  // 13. rész: Karácsonyi sablon, de az ellenőrzött menetrend nem használható – miért (a közelebbi változathoz mérve).
  // null: nem karácsonyi sablon; []: minden egyezik (az ellenőrzött menetrend jön)
  function karacsonyiElteres(V) {
    if (!V) return null;
    var idk = {}; KARACSONY_JATEKOK.forEach(function (j) { idk[j.id] = 1; });
    var sablonbol = V.sablonId === 'karacsony' || (V.jatekok || []).filter(function (j) { return idk[j.id]; }).length >= 3;   // saját sablonból is
    if (!sablonbol) return null;
    var b = V.beallit || {}, ki = [], T = (V.csapatok || []).length;
    var mf = karacsonyiMegfelel(V);
    if (mf && karacsonyiMenetrend(T, mf.valt)) return [];
    if (Number(b.meret) !== 4) ki.push('csapatméret: ' + b.meret + ' fő (a sablonban 4)');
    if (Number(b.bontas) !== 2) ki.push('a csapatok nem párokban játszanak (a sablonban párokban)');
    var MEZO = [['tipus', 'típus'], ['szint', 'ki játssza'], ['palyak', 'pályák'], ['hanyszor', 'hányszor'], ['egyszerre', 'mindenki egyszerre']];
    var ert = function (j, f) { var v = j[f]; return f === 'egyszerre' ? (v ? 'igen' : 'nem') : f === 'szint' ? (v === 'csapat' ? 'a csapat' : 'az egység') : f === 'tipus' ? (v === 'pontgyujto' ? 'pontgyűjtő' : 'párharc') : String(Number(v)); };
    var elter = function (minta) {
      var l = [], van = {};
      (V.jatekok || []).forEach(function (j) { van[j.id] = j; });
      minta.forEach(function (mj) {
        var j = van[mj.id];
        if (!j) { l.push(mj.nev + ': nincs a játékok között'); return; }
        delete van[mj.id];
        MEZO.forEach(function (f) { if (ert(j, f[0]) !== ert(mj, f[0])) l.push(mj.nev + ' – ' + f[1] + ': ' + ert(j, f[0]) + ' (a sablonban ' + ert(mj, f[0]) + ')'); });
      });
      Object.keys(van).forEach(function (id) { l.push((van[id].nev || id) + ': új játék (a sablonban nincs)'); });
      return l;
    };
    var ea = elter(KARACSONY_JATEKOK), ee = elter(EGYBOWL_JATEKOK), valt = ee.length < ea.length ? 'egybowl' : 'alap';
    ki = ki.concat(valt === 'egybowl' ? ee : ea);
    if (!karacsonyiMenetrend(T, valt)) ki.push(T + ' csapat (ellenőrzött menetrend ' + (valt === 'egybowl' ? '6' : '6–9') + ' csapatra van)');
    return ki;
  }

  // Régi formátum → új menetrend (azonosítók nélkül; a sorsoló számozza); valt: 'alap' (alapból) | 'egybowl'
  function karacsonyiMenetrend(T, valt) {
    var regi = (valt === 'egybowl' ? EGYBOWL_MENETREND : KARACSONY_MENETREND)[String(T)];
    if (!regi) return null;
    return regi.map(function (kor) {
      var meccsek = kor.meccsek.map(function (m) {
        var j = m.allomas === 'BIL1' || m.allomas === 'BIL2' ? 'BIL' : m.allomas;
        return { jatek: j, palya: m.allomas === 'BIL2' ? 1 : 0, oldalak: ['u' + m.a, 'u' + m.b] };
      });
      kor.bowling.forEach(function (t, i) { meccsek.push({ jatek: 'BOW', palya: i, oldalak: ['t' + t] }); });
      return { tipus: 'allomas', meccsek: meccsek };
    });
  }

  var Sablonok = { LISTA: SABLONOK, karacsonyiMegfelel: karacsonyiMegfelel, karacsonyiE: karacsonyiE, karacsonyiValtozat: karacsonyiValtozat, karacsonyiMenetrend: karacsonyiMenetrend, karacsonyiElteres: karacsonyiElteres };
  if (typeof module !== 'undefined' && module.exports) module.exports = Sablonok;
  else g.Sablonok = Sablonok;
})(typeof globalThis !== 'undefined' ? globalThis : this);
