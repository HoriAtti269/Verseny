/* =========================================================
   VERSENYMOTOR – app.js  (telefonos felület + széles Admin nézet)
   Nézetek: Kör · Állás · Menetrend · (admin) Vezérlő · Beállítás
   ========================================================= */
(function () {
  'use strict';
  var L = window.Logika, SB = window.Sablonok, SR = window.Sorsolo;
  var API = (window.KUPA_CONFIG || {}).API_URL || '';
  var $app = document.getElementById('app');
  var FRISSITES_MS = 5000, HATTER_FRISSITES_MS = 15000;

  // ---- Állapot ----
  var A = {
    szerver: null, offset: 0, kapcsolat: true,
    kod: tarOlvas('vm_kod'), en: null, kodHibas: false,
    pin: tarOlvas('vm_pin'), admin: false, pinKell: false,
    nezet: 'kor', allasFul: 'csapat', menetrendKor: null, adminKor: null,
    urlap: null, javit: null, kodok: null, hang: false, wakeLock: null, utolsoFazis: {},
    uzenet: null, kuld: false,
    V: null, lepes: 1, szerkJatek: null, sorsolt: null, sorsolasFut: false, sablonok: null,
    pihenVaz: {}, agSzakasz: null,
    sugo: null, sugoBe: tarOlvas('vm_sugo') !== 'ki', sugoVissza: null,
    idoNyitva: false, T: null,
    megosztott: null, eredmeny: null, eredmenyHiba: null, archiv: null, pdfFut: null, pdfUrl: null, oklMod: 'csapat',
    szelesBe: tarOlvas('vm_szeles') !== 'ki',
    felretett: null, felreValaszt: null
  };

  // ---- Segédek ----
  function tarOlvas(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function tarIr(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function most() { return Date.now() + A.offset; }
  function ido(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); var p = Math.floor(s / 60); s = s % 60; return (p < 10 ? '0' : '') + p + ':' + (s < 10 ? '0' : '') + s; }
  // körhossz kiírva: egész perc „8”, különben perc:mp „0:30”
  function percKi(p) { var mp = Math.round(Number(p) * 60); return mp % 60 ? Math.floor(mp / 60) + ':' + (mp % 60 < 10 ? '0' : '') + mp % 60 : String(mp / 60); }
  function cfg() { return A.szerver ? A.szerver.config : null; }
  function szamF(x) { return String(x).replace('.', ','); }
  function masol(x) { return JSON.parse(JSON.stringify(x)); }
  function K() { return L.egysegSzam(cfg().beallit); }
  function meccsek() { return L.meccsLista(cfg(), A.szerver.beirasok); }
  function keres(id) { return L.meccsKeres(cfg(), id, A.szerver.beirasok); }
  function utolsok() { return L.utolsoBeirasok(A.szerver.beirasok); }
  function jatek(id) { return L.jatekTar(cfg())[id]; }
  // 13. rész: „Párok” / „Hármasok” / „Egységek”
  function egysegTobbes(beallit) { var b = Number(beallit.bontas); return b === 2 ? 'Párok' : b === 3 ? 'Hármasok' : 'Egységek'; }
  function egysegSzo(beallit) { var K2 = L.egysegSzam(beallit); if (K2 === 1) return Number(beallit.meret) === 1 ? 'játékos' : 'csapat'; return Number(beallit.bontas) === 3 ? 'hármas' : 'pár'; }
  function nevTag(o) {
    var t = L.tagNevek(cfg(), o);
    return '<b>' + esc(L.oldalNev(cfg(), o)) + '</b>' + (t && !(Number(cfg().beallit.meret) === 1) ? '<span class="tagok" style="display:block">' + esc(t) + '</span>' : '');
  }
  function palyaSzoveg(m) {
    if (!m.jatek || m.egyszerre || !(Number(m.jatek.palyak) > 1)) return '';
    var c = cfg(), i = c && (c.indulasok || {})[m.id];
    if (i) return ' · ' + (i.p + 1) + '. pálya';
    // saját tempós részben a pályát az „Indulunk” osztja ki
    if (c && L.tempoBlokkok(c).some(function (b) { return b.jid === m.jatekId && m.kor >= b.tol && m.kor <= b.ig; })) return '';
    return ' · ' + (m.palya + 1) + '. pálya';
  }
  function sajatCsapat() { return A.en && A.en.tipus === 'u' ? Math.floor(A.en.azon / K()) : null; }
  function sajatOldalE(o) { return A.en && A.en.tipus === 'u' && (o === 'u' + A.en.azon || o === 't' + sajatCsapat()); }
  // Súgó: „?” egy mező mellett (csak admin módban, bekapcsolt súgónál; több kulcs: 'a|b')
  var SG = window.Sugo || null;
  function sg(kulcs) {
    if (!SG || !A.admin || !A.sugoBe) return '';
    var t = kulcs.split('|').filter(function (k) { return SG.T[k]; });
    if (!t.length) return '';
    return '<span class="sugo-q" role="button" tabindex="0" aria-label="Súgó: ' + esc(SG.T[t[0]].cim) + '" data-akcio="sugo" data-ertek="' + esc(t.join('|')) + '"></span>';
  }

  // ---- 8. rész: széles Admin nézet (laptop, fekvő iPad) – csak Admin módban, legalább SZELES_PX széles képernyőn ----
  var SZELES_PX = 1000, MQ = window.matchMedia ? window.matchMedia('(min-width: ' + SZELES_PX + 'px)') : null;
  // nyomtatás közben (ny-… osztály) a lap keskenyebb lehet 1000 px-nél: a széles nézet akkor is marad, különben üres lap jönne
  function szelesLehet() { return !!(A.admin && MQ && (MQ.matches || /(^| )ny-(mr|qr|kor)( |$)/.test(document.documentElement.className))); }
  function szelesE() { return szelesLehet() && A.szelesBe && !!A.szerver && !A.megosztott && !A.pinKell && vanApi(); }

  // ---- Hálózat ----
  function vanApi() { return API && API.indexOf('IDE_JON') !== 0; }
  function lekeres() {
    if (!vanApi()) { render(true); return Promise.resolve(); }
    if (A.megosztott) return Promise.resolve();   // megosztott végeredmény: nincs élő verseny-lekérés
    var t0 = Date.now();
    var url = API + '?action=state' + (A.kod && !A.en && !A.kodHibas ? '&k=' + encodeURIComponent(A.kod) : '');
    return fetch(url).then(function (r) { return r.json(); }).then(function (v) {
      if (!v.ok) throw new Error(v.hiba || 'Szerverhiba');
      A.offset = v.most - (t0 + Date.now()) / 2;
      if (v.en !== undefined) { if (v.en === null) { if (v.config.allapot === 'fut') A.kodHibas = true; } else A.en = v.en; }
      if (A.en && v.config.allapot !== 'fut') A.en = null;   // törlés után a régi kód érvénytelen
      if (v.config.allapot !== 'fut') A.kodHibas = false;    // félretett verseny folytatásakor a régi kód újra érvényes lehet
      // közben másik verseny került a helyére (félretétel / folytatás): a kódot újra ellenőriztetjük
      var vidValt = A.vid !== undefined && v.config.vid !== A.vid;
      if (vidValt) { A.kodHibas = false; if (v.en === undefined) A.en = null; }
      A.vid = v.config.vid;
      // 13. rész: az Admin körkezelése (visszavonás, törlés, újrakezdés) – minden telefon értesül, a félbehagyott beírás bezárul
      var kv = v.config.korValt || null, kvJelez = !vidValt && A.korValtT !== undefined && !!kv && kv.t !== A.korValtT && kv.t !== A.sajatValt;
      A.korValtT = kv ? kv.t : null;
      A.szerver = { config: v.config, beirasok: v.beirasok };
      A.kapcsolat = true;
      if (kvJelez) korValtJelez(kv);
      render(kvJelez);
    }).catch(function () { A.kapcsolat = false; render(false); });
  }
  // 13. rész: körindítás előtt – ami a már elindult körökben hiányzik / ütközik, és a ki nem jelölt pihenők
  function korHianySzoveg(c) {
    var u = utolsok(), most = { h: 0, u: 0 }, kor = { h: 0, u: 0 }, pih = 0;
    meccsek().forEach(function (m) {
      if (m.kor > c.kor || !L.meccsKesz(m)) return;
      var a = L.meccsAllapot(m, u).allapot, x = m.kor === c.kor ? most : kor;
      if (a === 'ures' || a === 'felig') x.h++; else if (a === 'utkozes') x.u++;
    });
    L.korIgenyek(c, c.kor, A.szerver.beirasok).forEach(function (ig) {
      var v = ig.db > 0 && !ig.plusz ? L.pihenoValasztas(c, A.szerver.beirasok, c.kor, ig.oldal) : null;
      if (v && v.valasztott.length < v.db) pih++;
    });
    var l = [];
    if (most.h || most.u) l.push('a(z) ' + c.kor + '. körben ' + [most.h ? most.h + ' eredmény hiányzik' : '', most.u ? most.u + ' ütközik' : ''].filter(Boolean).join(', '));
    if (kor.h || kor.u) l.push('a korábbi körökben ' + [kor.h ? kor.h + ' hiányzik' : '', kor.u ? kor.u + ' ütközik' : ''].filter(Boolean).join(', '));
    if (pih) l.push('még nincs kijelölve, ki pihen (' + pih + ' helyen)');
    return l.length ? '\n\nFigyelem: ' + l.join('; ') + '. (Később is beírható / javítható.)' : '';
  }
  // ---- 13. rész: körkezelés a telefonokon ----
  function korokSz(k) {
    k = (k || []).slice().sort(function (a, b) { return a - b; });
    var foly = k.every(function (x, i) { return !i || x === k[i - 1] + 1; });
    return k.length === 1 ? k[0] + '.' : foly ? k[0] + '–' + k[k.length - 1] + '.' : k.join('., ') + '.';
  }
  function korValtJelez(kv) {
    var c = cfg(), korok = kv.korok || [], ms = kv.meccsek || [];
    var erintett = function (m) { return !!m && (korok.indexOf(m.kor) >= 0 || ms.indexOf(m.id) >= 0); };
    var sz = kv.tipus === 'vissza' ? 'Az Admin visszavonta a(z) ' + korokSz(korok) + ' kört – ' + (kv.uj ? 'most a(z) ' + kv.uj + '. kör megy.' : 'még egy kör sem indult.') :
      kv.tipus === 'ujraTol' ? (kv.uj ? 'Az Admin újrakezdte a versenyt a(z) ' + kv.uj + '. körtől – az eredmények ettől a körtől törlődtek.' : 'Az Admin újrakezdte a versenyt az elejéről.') :
      kv.tipus === 'ujra' ? 'Az Admin újrakezdte a(z) ' + korokSz(korok) + ' kört – az eredményeket írjátok be újra.' :
      kv.tipus === 'nullaz' ? 'Az Admin törölte a(z) ' + korokSz(korok) + ' kör eredményeit – írjátok be újra.' :
      'Az Admin visszaállított ' + (ms.length > 1 ? ms.length + ' meccset' : 'egy meccset') + ' (' + korokSz(korok) + ' kör) – az eredményt írjátok be újra.';
    var U = A.urlap, urlapE = !!(U && U.tetelek && U.tetelek.some(function (te) { return erintett(te.m); }));
    if (A.javit && erintett(keres(A.javit)) && kv.tipus === 'vissza') A.javit = null;
    if (urlapE) { A.urlap = null; A.uzenet = { tipus: 'hiba', szoveg: sz + ' A félbehagyott beírás nem ment el.' }; return; }
    var latja = A.admin || kv.tipus === 'vissza' || kv.tipus === 'ujraTol' ||
      (A.en && meccsek().some(function (m) { return erintett(m) && (A.en.tipus === 'b' ? m.jatekId === A.en.azon : m.oldalak.some(sajatOldalE)); }));
    if (latja) A.uzenet = { tipus: 'info', szoveg: (A.admin ? 'Egy másik Admin-eszközön: ' : '') + sz };
  }
  // a megadott meccsek közül hánynak van eredménye (beírás vagy Admin döntés), körönként
  function kkTorlendo(ids) {
    var van = {}, be = {}, r = { db: 0, korok: {} };
    Object.keys(utolsok()).forEach(function (k) { van[k.split('|')[0]] = 1; });
    ids.forEach(function (id) { be[id] = 1; });
    meccsek().forEach(function (m) { if (be[m.id] && van[m.id]) { r.db++; r.korok[m.kor] = (r.korok[m.kor] || 0) + 1; } });
    return r;
  }
  // (ha a böngésző még a régi logika.js-t tartja gyorsítótárban, kaszkád nélkül számol – a szerver úgyis a teljeset törli)
  function fuggo(c, ids) { return L.fuggoMeccsek ? L.fuggoMeccsek(c, ids) : ids; }
  function kkKorIds(felt) { return fuggo(cfg(), L.meccsLista(cfg()).filter(felt).map(function (m) { return m.id; })); }
  function kkReszlet(t) {
    var k = Object.keys(t.korok).map(Number).sort(function (a, b) { return a - b; });
    return k.length ? ' (' + k.map(function (x) { return x + '. kör: ' + t.korok[x]; }).join(', ') + ')' : '';
  }
  function kuld(body) {
    A.kuld = true; render(true);
    return fetch(API, { method: 'POST', body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (v) { A.kuld = false; if (!v.ok) throw new Error(v.hiba || 'Szerverhiba'); return v; })
      .catch(function (e) { A.kuld = false; A.uzenet = { tipus: 'hiba', szoveg: e.message || 'Nincs kapcsolat' }; render(true); throw e; });
  }
  function siker(sz) { A.uzenet = { tipus: 'ok', szoveg: sz }; setTimeout(function () { if (A.uzenet && A.uzenet.szoveg === sz) { A.uzenet = null; render(false); } }, 2500); }

  // ---- Hang, rezgés, ébren tartás ----
  var audio = null;
  function hangBe() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {} A.hang = true; ebrenTart(); csipog(880, 0.15, 0); }
  function ebrenTart() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (w) { A.wakeLock = w; w.addEventListener('release', function () { A.wakeLock = null; }); }).catch(function () {});
  }
  function csipog(frek, hossz, kes) {
    if (!audio) return;
    try {
      var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + kes;
      o.frequency.value = frek; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + hossz);
      o.start(t); o.stop(t + hossz + 0.05);
    } catch (e) {}
  }
  function jelez(tipus) {
    if (tipus === 'ket') { csipog(880, 0.2, 0); csipog(880, 0.2, 0.3); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
    else { csipog(660, 0.5, 0); csipog(660, 0.5, 0.7); csipog(440, 0.9, 1.4); if (navigator.vibrate) navigator.vibrate([500, 200, 500, 200, 800]); }
    var o = document.getElementById('ora'); if (o) { o.classList.remove('villan'); void o.offsetWidth; o.classList.add('villan'); }
  }

  // ---- Óra ----
  function oraAllapot() {
    var c = cfg();
    if (!c || c.allapot !== 'fut' || !c.kor) return null;
    if (!idoMeresE(c.beallit)) return null;   // időmérés kikapcsolva: nincs óra
    if (L.tempoBlokk(c)) return null;         // saját tempó: minden meccsnek saját órája van
    var h = L.hatraLevo(c, most()), kor = c.menetrend[c.kor - 1];
    // arany figyelmeztetés: az utolsó 2 perc, de legfeljebb a kör negyede; 2 perces vagy rövidebb körnél nincs
    var figy = kor.perc > 2 ? Math.min(120000, kor.perc * 15000) : 0;
    var fazis = c.korLezarva || h <= 0 ? 'lejart' : h <= figy ? 'ket' : 'fut';
    var cim = kor.tipus === 'egyszerre' ? (jatek(kor.jatek) || {}).nev + ' · ' + c.kor + '. kör' : (kor.szakasz && kor.szakasz !== 'Csoportkör' ? kor.szakasz + ' · ' : '') + c.kor + '. KÖR / ' + c.menetrend.length;
    var felirat = c.korLezarva ? 'A KÖR VÉGET ÉRT' : c.szunetKezd ? 'SZÜNET' : h <= 0 ? 'LEJÁRT AZ IDŐ' : h <= figy ? (figy === 120000 ? 'MÉG 2 PERC!' : 'HAMAROSAN VÉGE!') : cim.toUpperCase();
    // az utolsó 10 másodpercben az óra lüktet
    return { h: h, fazis: fazis, felirat: felirat, arany: Math.max(0, Math.min(1, h / (kor.perc * 60000))), perc: kor.perc, lukt: fazis !== 'lejart' && !c.szunetKezd && h <= 10000 };
  }
  function tick() {
    var c0 = cfg();
    if (c0) {
      // saját tempó: a futó meccsek órái
      Array.prototype.forEach.call(document.querySelectorAll('[data-tora]'), function (el) {
        var r = el.getAttribute('data-tora').split('|'), hh = Number(r[1]) * 60000 - ((c0.szunetKezd || most()) - Number(r[0]));
        el.textContent = hh > 0 ? ido(hh) : 'LEJÁRT'; el.style.color = hh > 0 ? '' : 'var(--hiba-vil)';
      });
      // „Kör vége: Magától” – visszaszámlálás; ha letelt, azonnal rákérdezünk a szerverre (ő indítja a kört)
      var ai = document.getElementById('auto-ido');
      if (ai && c0.autoInd) { var ah = c0.autoInd - most(); ai.textContent = ido(ah); if (ah <= 0 && A.autoKert !== c0.autoInd) { A.autoKert = c0.autoInd; lekeres(); } }
    }
    var o = oraAllapot();
    if (!o) return;
    var c = cfg(), kulcs = String(c.kor), elozo = A.utolsoFazis[kulcs];
    if (elozo && elozo !== o.fazis && !c.szunetKezd) { if (o.fazis === 'ket' && elozo === 'fut') jelez('ket'); if (o.fazis === 'lejart') jelez('vege'); }
    A.utolsoFazis[kulcs] = o.fazis;
    var el = document.getElementById('ora');
    if (!el) return;
    el.className = 'ora' + (o.fazis === 'ket' ? ' figyel' : o.fazis === 'lejart' ? ' lejart' : '') + (o.lukt ? ' lukt' : '') + (el.classList.contains('villan') ? ' villan' : '');
    document.getElementById('ora-ido').textContent = ido(o.h);
    document.getElementById('ora-felirat').textContent = o.felirat;
    document.getElementById('ora-csik').style.width = (o.arany * 100) + '%';
  }
  // Időmérés Be/Ki (a régi beállításoknál nincs mező → bekapcsolva)
  function idoMeresE(b) { return !b || b.idomeres !== false; }
  // Óra nélküli kör-sáv: csak a kör sorszáma, visszaszámlálás nélkül
  function korSavHtml() {
    var c = cfg();
    if (!c || c.allapot !== 'fut' || !c.kor || idoMeresE(c.beallit)) return '';
    var kor = c.menetrend[c.kor - 1];
    var cim = kor.tipus === 'egyszerre' ? (jatek(kor.jatek) || {}).nev + ' · ' + c.kor + '. kör' : (kor.szakasz && kor.szakasz !== 'Csoportkör' ? kor.szakasz + ' · ' : '') + c.kor + '. KÖR / ' + c.menetrend.length;
    return '<div class="ora"><span class="ido" style="font-size:40px;text-align:center">' + esc(cim.toUpperCase()) + '</span>' +
      '<span style="font-size:12px;margin-top:4px">a kört az Admin indítja és zárja</span></div>';
  }
  // „Kör vége” (Gombra / Magától): minden eredmény beérkezett – minden telefonon látszik
  function korVegeHtml() {
    var c = cfg();
    if (!c || c.allapot !== 'fut' || !c.kor || c.korKeszKor !== c.kor) return '';
    var h = '<div class="uzenet ok" style="text-align:center"><b>' + (L.tempoBlokk(c) ? 'EZ A RÉSZ VÉGET ÉRT' : 'A KÖR VÉGET ÉRT') + '</b> – minden eredmény beérkezett.<br>';
    if (c.autoInd) h += 'A következő kör <b id="auto-ido">' + ido(c.autoInd - most()) + '</b> múlva indul.' + (A.admin ? '<br><button class="gomb masod" style="margin-top:8px" data-akcio="kor" data-ertek="var">Várjunk</button>' : '');
    else h += L.kovKor(c) > c.menetrend.length ? 'Ez volt az utolsó kör.' : 'A következő kört az Admin indítja.';
    return h + '</div>';
  }
  // Saját tempós rész sávja az óra helyén
  function tempoSavHtml(tb) {
    var c = cfg(), ta = tempoA(tb);
    return '<div class="ora"><span class="kicsi" style="color:inherit">SAJÁT TEMPÓ' + (c.szunetKezd ? ' · SZÜNET' : ta.stop ? ' · ÚJ MECCS MÁR NEM INDUL' : '') + '</span>' +
      '<span class="ido" style="font-size:34px;text-align:center">' + esc(String(ta.jatek.nev).toUpperCase()) + '</span>' +
      '<span style="font-size:12px;margin-top:4px">' + ta.db.kesz + ' / ' + ta.osszes + ' meccs kész · ' + ta.db.megy + ' játszik · az indulást a játékosok jelzik</span></div>';
  }
  function tempoA(tb) { return L.tempoAllapot(cfg(), meccsek(), utolsok(), most(), tb); }
  function oraHtml() {
    var c = cfg(), tb = c && c.allapot === 'fut' && c.kor ? L.tempoBlokk(c) : null;
    if (tb) return tempoSavHtml(tb) + korVegeHtml();
    var o = oraAllapot();
    if (!o) return korSavHtml() + korVegeHtml();
    return korVegeHtml() + '<div id="ora" class="ora"><span id="ora-felirat" class="kicsi" style="color:inherit">' + esc(o.felirat) + '</span>' +
      '<span id="ora-ido" class="ido">' + ido(o.h) + '</span><div class="csik"><div id="ora-csik" style="width:' + (o.arany * 100) + '%"></div></div>' +
      '<span style="font-size:12px;margin-top:4px">' + (Math.round(o.perc * 60) % 60 ? percKi(o.perc) + ' hosszú kör' : o.perc + ' perces kör') + ' · az Admin indítja</span></div>';
  }

  // ---- Renderelés ----
  function render(kenyszer) {
    var f = document.activeElement;
    if (!kenyszer && f && (f.tagName === 'INPUT' || f.tagName === 'SELECT') && $app.contains(f)) return;
    var szm = szelesE(), gy = document.documentElement;
    if (gy.classList.contains('szeles-mod') !== szm) gy.classList.toggle('szeles-mod', szm);
    $app.innerHTML = nezetHtml();
    tick();
    if (A.nezet === 'vezerlo' && A.kodok) qrRajzol();
  }
  function nezetHtml() {
    if (!vanApi()) return '<div class="uzenet hiba">Nincs beállítva a szerver címe a config.js fájlban.</div>';
    if (A.megosztott) return eredmenyHtml();
    if (!A.szerver) return A.kapcsolat ? '<div class="betolt">Betöltés…</div>' : '<div class="uzenet hiba">Nem érem el a szervert. Újrapróbálom…</div>';
    if (szelesE()) return szelesNezetHtml();
    var h = fejHtml();
    if (!A.kapcsolat) h += '<div class="uzenet hiba">Nincs kapcsolat – újrapróbálom…</div>';
    if (A.uzenet) h += '<div class="uzenet ' + A.uzenet.tipus + '" data-akcio="uzenetBe">' + esc(A.uzenet.szoveg) + '</div>' + javitGombokHtml(A.uzenet.javit) + megosztGombHtml(A.uzenet);
    if (A.pinKell) return h + pinHtml();
    if (A.nezet === 'sugo' && A.admin && SG) return h + sugoOldalHtml() + menuHtml();
    if (A.urlap) return h + urlapHtml();
    if (A.javit) return h + javitHtml() + menuHtml() + sugoPanelHtml();
    if (A.nezet === 'allas') h += allasHtml();
    else if (A.nezet === 'menetrend') h += menetrendHtml();
    else if (A.nezet === 'vezerlo' && A.admin) h += vezerloHtml();
    else if (A.nezet === 'beallitas' && A.admin) h += beallitasHtml();
    else if (A.nezet === 'modosit' && A.admin && A.M) h += modositHtml();
    else h += korHtml();
    return h + menuHtml() + sugoPanelHtml();
  }
  function fejHtml() {
    var c = cfg(), jobb = '';
    if (A.admin) jobb = '<span style="display:flex;gap:6px;align-items:center">' + (szelesLehet() ? szKapcsHtml() : '') + (SG ? '<button class="cimke keret sugo-gomb" data-akcio="sugoOldal">Súgó</button>' : '') + '<span class="cimke arany">ADMIN</span></span>';
    else if (A.en && A.en.tipus === 'b' && jatek(A.en.azon)) jobb = '<span class="cimke keret">BÍRÓ · ' + esc(jatek(A.en.azon).nev) + '</span>';
    else if (A.en && A.en.tipus === 'u' && c.csapatok.length) jobb = '<span class="cimke keret">' + esc(L.oldalRovidNev(c, 'u' + A.en.azon)) + '</span>';
    return '<div class="fej"><div class="logo">' + esc((c.nev || 'Versenymotor').toUpperCase()) + '</div>' + jobb + '</div>';
  }
  function menuHtml() {
    var c = cfg(), g = [['kor', 'Kör'], ['allas', 'Állás'], ['menetrend', 'Menetrend']];
    if (A.admin) { g.push(['vezerlo', 'Vezérlő']); if (c.allapot !== 'fut') g.push(['beallitas', 'Beállítás']); }
    return '<nav class="menu"><div>' + g.map(function (x) { return '<button data-akcio="nezet" data-ertek="' + x[0] + '" class="' + (A.nezet === x[0] ? 'akt' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></nav>';
  }
  function allapotCimke(st, m) {
    if (st.allapot === 'ok') return '<span class="cimke ok">' + (st.admin ? '✓ Admin döntött' : m.jatek.tipus === 'pontgyujto' ? '✓ beírva' : '✓ elfogadva') + '</span>';
    if (st.allapot === 'utkozes') return '<span class="cimke hiba">ütközés</span>';
    if (st.allapot === 'felig') return '<span class="cimke var">1/2 beírva</span>';
    return '<span class="cimke ures">' + (st.fuggo ? 'még nem dőlt el' : 'nincs beírva') + '</span>';
  }

  // ---- 13. rész: ki írta be (csapatszintű oldalnál a csapat melyik egysége) ----
  function forrasNev(f) {
    var c = cfg(), x = /^csapat:u(\d+)$/.exec(String(f || ''));
    if (x) { var tg = L.tagNevek(c, 'u' + x[1]); return L.oldalRovidNev(c, 'u' + x[1]) + (tg ? ' (' + tg + ')' : ''); }
    return f === 'admin' ? 'Admin' : f === 'biro' ? 'versenybíró' : 'a csapat';
  }
  // eltérő beírás doboza (a csapat két egysége mást írt be ugyanarra)
  function elteresHtml(m, st) {
    if (!st || !st.elteres || !st.elteres.length) return '';
    return '<div class="uzenet hiba" data-uj9="1" data-uj13="1">Eltérő beírás ugyanarra: ' + st.elteres.map(function (b) { return esc(forrasNev(b.forras)) + ': ' + esc(adatSzoveg(m.jatek, b.adat)); }).join(' · ') +
      '. Egyeztessetek, és írjátok be újra a helyeset – vagy az Admin dönt.</div>';
  }
  // csapatszintű oldal: ki írta be (ha egység írta)
  function beirtaHtml(m, oldal) {
    if (!/^t\d+$/.test(oldal) || K() < 2) return '';
    var uu = utolsok(), e = uu[L.oldalKulcs(m.id, oldal)];
    if (L.oldalUtkozes && L.oldalUtkozes(uu, L.oldalKulcs(m.id, oldal))) return '';   // ütközésnél a piros doboz mindkettőt mutatja
    return e && /^csapat:u/.test(String(e.forras)) ? '<span class="tagok" data-uj9="1" data-uj13="1">Beírta: ' + esc(forrasNev(e.forras)) + '</span>' : '';
  }

  // ---- Eredmény szövegesen ----
  function adatSzoveg(j, d) {
    if (!d) return '–';
    var e = j.eredmeny || {};
    if (j.tipus === 'pontgyujto') return d.sz + (e.mod === 'helyezes' ? '. hely' : ' pont');
    if (e.mod === 'gyd') return { gy: 'nyert', v: 'vesztett', d: 'döntetlen' }[d.e] + (e.szam ? ', ' + d.sz + ' (' + (e.szam.cimke || 'szám') + ')' : '');
    if (e.mod === 'cel') return e.irany === 'le' ? (d.sz === 0 ? 'kiszállt (0)' : d.sz + ' maradt') : d.sz + ' pont';
    if (e.mod === 'tobb') return d.sz + ' pont, ' + (d.kesz ? 'befejezve' : 'lejárt az idő');
    return '';
  }
  // p: kinek a szemszögéből (oldal), vagy semleges
  function osszegzes(m, st, p) {
    var j = m.jatek;
    if (j.tipus === 'pontgyujto' && st.reszek) return (st.allapot === 'ok' ? st.sz + ' pont = ' : 'Eddig: ') + st.reszek.map(function (x, i) { return L.oldalRovidNev(cfg(), m.paronkent[i]) + ': ' + (x ? x.sz : '–'); }).join(' + ');   // 13. rész: páronként
    if (j.tipus === 'pontgyujto') return st.allapot === 'ok' ? st.sz + ((j.eredmeny || {}).mod === 'helyezes' ? '. hely' : ' pont') : '';
    if (!st.da || !st.db) return st.admin ? (st.gyoztes === 'd' ? 'döntetlen' : L.oldalRovidNev(cfg(), m.oldalak[st.gyoztes === 'a' ? 0 : 1]) + ' nyert') : '';
    var fordit = p !== undefined && p === m.oldalak[1], x = fordit ? st.db : st.da, y = fordit ? st.da : st.db, e = j.eredmeny, s;
    if (e.mod === 'gyd') s = e.szam ? x.sz + ' : ' + y.sz : '';
    else if (e.mod === 'cel' && e.irany === 'le') s = 'maradt ' + x.sz + ' : ' + y.sz;
    else s = x.sz + ' : ' + y.sz + (e.mod === 'tobb' && !(x.kesz && y.kesz) ? ' (idő)' : '');
    if (st.allapot === 'ok') {
      var g = st.gyoztes, t;
      if (g === 'd') t = 'döntetlen';
      else if (p === undefined) t = L.oldalRovidNev(cfg(), m.oldalak[g === 'a' ? 0 : 1]) + ' nyert';
      else t = (g === 'a') !== fordit ? 'győzelem' : 'vereség';
      s = s ? s + ' – ' + t : t;
    }
    return s;
  }

  // =========================================================
  // KÖR nézet
  // =========================================================
  function korHtml() { return korTartalom() + (A.admin ? '' : '<button class="gomb" data-akcio="adminBelep" style="align-self:center;background:transparent;color:var(--halvany);text-decoration:underline;font-family:Inter,sans-serif;font-weight:600;font-size:14px">Admin belépés</button>'); }
  function korTartalom() {
    var c = cfg(), h = '';
    if (c.allapot !== 'fut') return '<div class="sotet"><h2>A verseny még nem kezdődött el</h2><span class="halv">Amint az Admin elindítja, itt látjátok a köröket.</span></div>';
    if (c.lezarva) return lezartKorHtml();
    if (!A.hang) h += '<button class="gomb masod szeles" data-akcio="hangBe">Hang és ébren tartás bekapcsolása</button>';
    h += c.kor ? oraHtml() : '<div class="sotet"><h2>Hamarosan kezdünk</h2><span class="halv">Az 1. kört az Admin indítja.</span></div>';
    if (A.kodHibas) h += '<div class="uzenet hiba">Ez a kód nem érvényes. Írjátok be újra.</div>';
    var r = c.kor || 1, tb = c.kor ? L.tempoBlokk(c) : null;
    if (A.en && A.en.tipus === 'b') return h + biroKorHtml(r);
    if (A.en && A.en.tipus === 'u') return h + (tb ? tempoSajatHtml(tb) : sajatKorHtml(r));
    h += kodBeiroHtml();
    if (A.admin) h += '<span class="halv" style="font-size:13px;text-align:center">Te is játszol? Vezérlő → Linkek és QR-kódok → a nevednél: „Ez vagyok én”.</span>';
    if (tb) h += tempoListaHtml(tempoA(tb), false);
    else if (c.kor) h += korMeccseiHtml(c.kor, false);
    return h;
  }
  function kodBeiroHtml() {
    return '<div class="sotet"><span class="kicsi">Kód</span><span class="halv" style="font-size:14px">A QR-kódból automatikusan bekerül. Ha nem, írjátok be ide:</span>' +
      '<div class="racs2"><input class="mezo" id="kodmezo" autocapitalize="characters" placeholder="pl. K7QM2X"><button class="gomb fo" data-akcio="kodMent">Belépés</button></div></div>';
  }

  function sajatKorHtml(r) {
    var c = cfg(), k = K(), t = sajatCsapat(), u = utolsok(), h = '';
    h += '<div class="kicsi">' + esc(c.csapatok[t].nev) + ' · ' + (c.kor ? c.kor + '. kör' : 'első kör') + '</div>';
    var lista = meccsek().filter(function (m) { return m.kor === r; }), latott = {};
    var egysegek = [A.en.azon]; for (var x = 0; x < k; x++) if (t * k + x !== A.en.azon) egysegek.push(t * k + x);
    egysegek.forEach(function (uu, i) {
      var m = lista.filter(function (mm) { return mm.oldalak.indexOf('u' + uu) >= 0 || mm.oldalak.indexOf('t' + t) >= 0; })[0];
      if (m && latott[m.id]) return;
      if (m) latott[m.id] = 1;
      var oldal = m ? (m.oldalak.indexOf('u' + uu) >= 0 ? 'u' + uu : 't' + t) : 'u' + uu;
      h += sajatKartya(m, oldal, r, u, i === 0 || oldal.charAt(0) === 't');
    });
    return h;
  }
  function sajatKartya(m, oldal, r, u, sajat) {
    var c = cfg(), cim = oldal.charAt(0) === 't' ? 'AZ EGÉSZ CSAPAT' : (K() > 1 ? L.oldalRovidNev(c, oldal).toUpperCase() + (sajat ? ' (TI)' : ' (CSAPATTÁRS)') : 'TI');
    var tg = L.tagNevek(c, oldal);
    var fej = '<div class="sor"><span class="kicsi">' + esc(cim) + '</span>';
    if (!m) return '<div class="kartya">' + fej + '<span class="cimke ures">' + (L.bajnoksagE(c) && L.agrajzFor(c) ? 'nincs meccs' : 'pihenő') + '</span></div>' + (tg && K() > 1 ? '<span class="tagok">' + esc(tg) + '</span>' : '') + '<div class="cim" style="font-size:20px">' + (L.bajnoksagE(c) && L.agrajzFor(c) ? 'Ebben a körben nem játszotok' : 'Ebben a körben pihentek') + '</div></div>';
    var st = L.meccsAllapot(m, u);
    var h = '<div class="kartya">' + fej + allapotCimke(st, m) + '</div>';
    if (tg && Number(c.beallit.meret) > 1) h += '<span class="tagok">' + esc(tg) + '</span>';
    if (m.cimke || m.csoport != null) h += '<span class="kicsi">' + esc(m.cimke || L.csoportNev(m.csoport)) + '</span>';
    h += '<div class="cim" style="font-size:22px">' + esc(m.jatek.nev + palyaSzoveg(m)) + '</div>';
    if (m.jatek.tipus === 'parharc') h += '<div style="font-size:14px">vs. ' + nevTag(m.oldalak[0] === oldal ? m.oldalak[1] : m.oldalak[0]) + '</div>';
    var oss = osszegzes(m, st, oldal); if (oss) h += '<div style="font-size:15px;font-weight:600">' + esc(oss) + '</div>';
    h += beirtaHtml(m, oldal) + elteresHtml(m, st);
    h += kulonbsegHtml(r, oldal, sajat || oldal.charAt(0) === 't');
    if (m.jatek.beiras === 'biro') h += '<span class="tagok">Ezt a versenybíró írja be.</span>';
    else if (sajat && r <= cfg().kor) h += '<button class="gomb sotetg" data-akcio="beir" data-meccs="' + m.id + '" data-oldal="' + oldal + '">' + (st.allapot === 'ures' || st.allapot === 'felig' && !L.utolsoBeirasok(A.szerver.beirasok)[L.oldalKulcs(m.id, m.paronkent && A.en && A.en.tipus === 'u' ? 'u' + A.en.azon : oldal)] ? 'Eredmény beírása' : 'Beírás javítása') + '</button>';
    return h + '</div>';
  }
  // Létszámkülönbség egy oldalra: pihenő-választó (B) vagy plusz (A)
  function kulonbsegHtml(r, oldal, szerk) {
    var c = cfg(), ig = L.korIgenyek(c, r, A.szerver.beirasok).filter(function (x) { return x.oldal === oldal; })[0];
    if (!ig) return '';
    if (ig.plusz) return '<div class="plusz">Kisebb létszám: +' + ig.plusz + ' kör (dobás, gurítás…) jár – ti döntitek el, ki.</div>';
    var v = L.pihenoValasztas(c, A.szerver.beirasok, r, oldal);
    if (!v) return '';
    var nevek = v.jeloltek.filter(function (j) { return v.valasztott.indexOf(j.id) >= 0; }).map(function (j) { return j.nev; });
    if (!szerk || r > c.kor) return '<div class="pihen">' + (nevek.length ? 'Ebben a körben pihen: ' + esc(nevek.join(', ')) : v.db + ' fő pihen – még nincs kiválasztva') + '</div>';
    var kulcs = r + '|' + oldal, vaz = A.pihenVaz[kulcs] || v.valasztott.slice();
    var h = '<div class="pihen" style="display:flex;flex-direction:column;gap:8px"><span>Ki pihen ebben a körben? (' + v.db + ' fő)' + (nevek.length ? ' · most: ' + esc(nevek.join(', ')) : '') + '</span><div class="chipek">';
    v.jeloltek.forEach(function (j) {
      h += '<button class="chip' + (vaz.indexOf(j.id) >= 0 ? ' akt' : '') + '" data-akcio="pihenValaszt" data-kulcs="' + esc(kulcs) + '" data-id="' + esc(j.id) + '" data-db="' + v.db + '"' + (j.tilt ? ' disabled title="Már pihent"' : '') + '>' + esc(j.nev) + '</button>';
    });
    h += '</div>';
    var kesz = vaz.length === v.db && JSON.stringify(vaz.slice().sort()) !== JSON.stringify(v.valasztott.slice().sort());
    if (kesz) h += '<button class="gomb sotetg" data-akcio="pihenMent" data-kor="' + r + '" data-oldal="' + oldal + '">Pihenő mentése</button>';
    return h + '<span style="font-weight:400">Aki már pihent, csak akkor jöhet újra, ha mindenki sorra került.</span></div>';
  }

  // ---- Saját tempó: a játékos képernyője, és a meccsek listája ----
  function tempoOk(s) {
    var c = cfg();
    return s.ok === 'elozo' ? 'a párosítás még nem dőlt el' : s.ok === 'jatszik' ? s.kire.map(function (o) { return L.oldalRovidNev(c, o); }).join(', ') + ' még játszik' :
      s.ok === 'masik' ? 'előbb a korábbi meccs jön' : s.ok === 'palya' ? 'nincs szabad pálya' : s.ok === 'szunet' ? 'szünet' : 'kimarad (új meccs már nem indul)';
  }
  function tempoPalya(s) { return s.palya != null && Number(s.m.jatek.palyak) > 1 ? (s.palya + 1) + '. pálya' : ''; }
  function tempoOra(s, stilus) { return '<b' + (stilus || '') + ' data-tora="' + s.ind.t + '|' + (s.ind.perc || cfg().menetrend[s.m.kor - 1].perc) + '">' + (s.hatra > 0 ? ido(s.hatra) : 'LEJÁRT') + '</b>'; }
  function tempoSorHtml(s, admin) {
    var c = cfg(), m = s.m, resz = m.oldalak.map(function (o) { return L.oldalRovidNev(c, o); }).join(' – '), ido2 = idoMeresE(c.beallit);
    var info = s.all === 'megy' ? [esc(tempoPalya(s)), ido2 ? tempoOra(s) : ''].filter(Boolean).join(' · ') : s.all === 'mehet' ? esc(tempoPalya(s) ? tempoPalya(s) + ' szabad' : 'mehet') :
      s.all === 'var' ? esc(tempoOk(s)) : esc(osszegzes(m, s.st));
    var ny = admin && L.meccsKesz(m);
    return '<div class="meccssor"' + (ny ? ' data-akcio="javit" data-meccs="' + m.id + '" style="cursor:pointer"' : '') + '><div class="bal"><b>' + esc((m.cimke ? m.cimke + ' · ' : m.csoport != null ? L.csoportNev(m.csoport) + ' · ' : '') + m.jatek.nev) + '</b><span>' + esc(resz) + (info ? ' · ' + info : '') + '</span></div>' +
      (admin && s.all === 'mehet' ? '<button class="gomb vilagos" style="min-height:36px" data-akcio="indul" data-admin="1" data-meccs="' + m.id + '">Indít</button>' : allapotCimke(s.st, m)) + '</div>';
  }
  function tempoListaHtml(ta, admin) {
    var h = '<div class="racs3"><div class="cimke var" style="border-radius:12px;padding:10px">' + ta.db.megy + ' játszik</div><div class="cimke ures" style="border-radius:12px;padding:10px">' +
      (ta.db.mehet + ta.db['var'] + ta.db.beir) + ' vár</div><div class="cimke ok" style="border-radius:12px;padding:10px">' + ta.db.kesz + ' / ' + ta.osszes + ' kész</div></div>';
    [['megy', 'Most játszik'], ['beir', 'Eredményre vár'], ['mehet', 'Mehet – még nem indultak el'], ['var', 'Vár'], ['kesz', 'Kész']].forEach(function (x) {
      var l = ta.sorok.filter(function (s) { return s.all === x[0]; });
      if (!l.length) return;
      h += '<span class="kicsi">' + x[1] + ' (' + l.length + ')</span><div class="kartya" style="padding:4px 14px;gap:0">' + l.map(function (s) { return tempoSorHtml(s, admin); }).join('') + '</div>';
    });
    return h;
  }
  function tempoSajatHtml(tb) {
    var c = cfg(), t = sajatCsapat(), ta = tempoA(tb), u = utolsok(), h = '';
    var l = ta.sorok.filter(function (s) { return s.m.oldalak.some(sajatOldalE); }), elso = function (a) { return l.filter(function (s) { return s.all === a; })[0]; };
    h += '<div class="kicsi">' + esc(c.csapatok[t].nev) + ' · ' + esc(ta.jatek.nev) + ' · saját tempó</div>';
    var akt = elso('megy') || elso('beir') || elso('mehet') || elso('var');
    if (!akt) return h + '<div class="sotet"><h2>' + (l.length ? 'Ebben a részben végeztetek' : 'Ebben a részben nem játszotok') + '</h2><span class="halv">Várjatok a következő részre.</span></div>' +
      (l.length ? '<span class="kicsi">A meccseitek</span><div class="kartya" style="padding:4px 14px;gap:0">' + l.map(function (s) { return tempoSorHtml(s, false); }).join('') + '</div>' : '');
    var m = akt.m, oldal = m.oldalak.filter(sajatOldalE)[0], ell = m.oldalak[0] === oldal ? m.oldalak[1] : m.oldalak[0];
    h += '<div class="kartya" style="border:2px solid var(--arany)"><div class="sor"><span class="kicsi">' + { megy: 'MOST JÁTSZOTOK', beir: 'ÍRJÁTOK BE AZ EREDMÉNYT', mehet: 'MEHET!', 'var': 'VÁRTOK' }[akt.all] + '</span>' + allapotCimke(akt.st, m) + '</div>';
    if (m.cimke || m.csoport != null) h += '<span class="kicsi">' + esc(m.cimke || L.csoportNev(m.csoport)) + '</span>';
    h += '<div class="cim" style="font-size:22px">' + esc(m.jatek.nev + (tempoPalya(akt) ? ' · ' + tempoPalya(akt) : '')) + '</div>';
    if (ell) h += '<div style="font-size:14px">vs. ' + (L.valodiOldal(ell) ? nevTag(ell) : '<b>' + esc(L.oldalRovidNev(c, ell)) + '</b>') + '</div>';
    if (akt.all === 'megy' && idoMeresE(c.beallit)) h += '<div class="cim" style="font-size:40px;text-align:center">' + tempoOra(akt) + '</div>';
    var oss = osszegzes(m, akt.st, oldal); if (oss) h += '<div style="font-size:15px;font-weight:600">' + esc(oss) + '</div>';
    if (akt.all === 'mehet') h += '<button class="gomb fo nagy" data-akcio="indul" data-meccs="' + m.id + '">Indulunk</button><span class="tagok">Akkor nyomjátok meg, amikor mindketten a pályánál vagytok – ezzel indul a meccs órája. Elég, ha egyikőtök megnyomja.</span>';
    else if (akt.all === 'var') h += '<span class="tagok">' + esc(tempoOk(akt).charAt(0).toUpperCase() + tempoOk(akt).slice(1)) + '.</span>';
    else if (m.jatek.beiras === 'biro') h += '<span class="tagok">Ezt a versenybíró írja be.</span>';
    else h += '<button class="gomb sotetg" data-akcio="beir" data-meccs="' + m.id + '" data-oldal="' + oldal + '">' + (u[L.oldalKulcs(m.id, oldal)] ? 'Beírás javítása' : 'Eredmény beírása') + '</button>';
    h += '</div>';
    var tobbi = l.filter(function (s) { return s !== akt; });
    if (tobbi.length) h += '<span class="kicsi">A többi meccsetek</span><div class="kartya" style="padding:4px 14px;gap:0">' + tobbi.map(function (s) { return tempoSorHtml(s, false); }).join('') + '</div>';
    return h;
  }

  function biroKorHtml(r) {
    var c = cfg(), j = jatek(A.en.azon), u = utolsok(), h = '';
    var lista = meccsek().filter(function (m) { return m.kor === r && m.jatekId === j.id; });
    if (!lista.length) {
      var kov = meccsek().filter(function (m) { return m.kor > r && m.jatekId === j.id; })[0];
      return h + '<div class="sotet"><h2>Ebben a körben nincs ' + esc(j.nev) + '</h2><span class="halv">' + (kov ? 'Legközelebb: ' + kov.kor + '. kör' : 'A játék fordulói lementek.') + '</span></div>';
    }
    var db = { ok: 0 }; lista.forEach(function (m) { if (L.meccsAllapot(m, u).allapot === 'ok') db.ok++; });
    h += '<div class="sor"><h2>' + esc(j.nev) + ' · ' + r + '. kör</h2><span class="cimke ' + (db.ok === lista.length ? 'ok' : 'var') + '">' + db.ok + ' / ' + lista.length + '</span></div>';
    h += '<div class="kartya" style="padding:4px 14px;gap:0">';
    lista.forEach(function (m) {
      var st = L.meccsAllapot(m, u), resz = m.oldalak.map(function (o) { return L.oldalNev(c, o); }).join(' – ');
      h += '<div class="meccssor"><div class="bal"><b>' + esc(resz) + '</b><span>' + esc(osszegzes(m, st) || 'még nincs') + '</span></div>' + allapotCimke(st, m) + '</div>';
    });
    h += '</div>';
    if (r <= c.kor) h += '<button class="gomb fo nagy" data-akcio="biroBeir" data-kor="' + r + '">Pontok beírása</button>';
    return h;
  }

  function korMeccseiHtml(r, admin) {
    var u = utolsok(), h = '<div class="kartya" style="padding:4px 14px;gap:0">';
    meccsek().filter(function (m) { return m.kor === r; }).forEach(function (m) {
      var st = L.meccsAllapot(m, u), oss = osszegzes(m, st);
      var resz = m.oldalak.map(function (o) { return L.oldalRovidNev(cfg(), o); }).join(' – ');
      var tg = m.oldalak.map(function (o) { return L.tagNevek(cfg(), o); }).filter(Boolean).join(' · ');
      var nyithato = admin && L.meccsKesz(m);
      h += '<div class="meccssor"' + (nyithato ? ' data-akcio="javit" data-meccs="' + m.id + '" style="cursor:pointer"' : '') + '><div class="bal"><b>' + esc((m.cimke ? m.cimke + ' · ' : m.csoport != null ? L.csoportNev(m.csoport) + ' · ' : '') + m.jatek.nev + palyaSzoveg(m)) + '</b><span>' + esc(resz) + (oss ? ' · ' + esc(oss) : '') + '</span>' +
        (tg && Number(cfg().beallit.meret) > 1 ? '<span class="tagok">' + esc(tg) + '</span>' : '') + '</div>' + allapotCimke(st, m) + '</div>';
    });
    return h + '</div>';
  }

  // =========================================================
  // Beírás űrlap (egy vagy több tétel)
  // =========================================================
  function alapAdat(j) {
    var e = j.eredmeny || {};
    if (j.tipus === 'pontgyujto') return { sz: e.mod === 'helyezes' ? 1 : 0 };
    if (e.mod === 'gyd') return e.szam ? { e: 'gy', sz: 0 } : { e: 'gy' };
    if (e.mod === 'cel') return { sz: e.irany === 'le' ? Number(e.cel) : 0 };
    return { sz: 0, kesz: true };
  }
  function tetel(m, oldal) {
    var meg = utolsok()[L.oldalKulcs(m.id, oldal)];
    return { m: m, oldal: oldal, adat: masol(meg && meg.adat ? meg.adat : alapAdat(m.jatek)) };
  }
  function urlapNyit(tetelek, mod) { A.urlap = { tetelek: tetelek, mod: mod }; A.uzenet = null; lekeres(); }

  function lepteto(t, mezo, ertek, min, max, kis) {
    return '<div class="lepteto' + (kis ? ' kis' : '') + '"><button aria-label="Kevesebb" data-akcio="lep" data-t="' + t + '" data-mezo="' + mezo + '" data-d="-1" data-min="' + min + '" data-max="' + max + '">−</button>' +
      '<input class="ertek" inputmode="numeric" aria-label="Érték (beírható)" data-lep="1" data-t="' + t + '" data-mezo="' + mezo + '" data-min="' + min + '" data-max="' + max + '" value="' + ertek + '"><button aria-label="Több" data-akcio="lep" data-t="' + t + '" data-mezo="' + mezo + '" data-d="1" data-min="' + min + '" data-max="' + max + '">+</button></div>';
  }
  function szamMezo(t, mezo, ertek, max, kis, min) {
    if (max <= 30) return lepteto(t, mezo, ertek, min || 0, max, kis);
    return '<input class="szammezo" inputmode="numeric" data-t="' + t + '" data-szam="' + mezo + '" data-max="' + max + '" value="' + ertek + '"' + (kis ? ' style="height:52px;font-size:28px"' : '') + '>';
  }
  function valaszto(t, mezo, aktualis, opciok) {
    return '<div class="racs' + opciok.length + '">' + opciok.map(function (o) {
      return '<button class="gomb ' + (String(aktualis) === String(o[0]) ? 'valasztva' : 'vilagos') + '" data-akcio="valaszt" data-t="' + t + '" data-mezo="' + mezo + '" data-ertek="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function tetelHtml(te, i, sajatSzem, kis) {
    var j = te.m.jatek, e = j.eredmeny || {}, d = te.adat, h = '';
    if (j.tipus === 'pontgyujto' && e.mod === 'helyezes') return h + '<b>' + esc(e.cimke || 'Hányadik helyen végzett?') + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.max), kis, 1);
    if (j.tipus === 'pontgyujto') return h + '<b>' + esc(e.cimke || 'Pont') + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.max), kis);
    if (te.m.kieses) {
      var ell = te.m.oldalak[0] === te.oldal ? te.m.oldalak[1] : te.m.oldalak[0];
      h += '<div style="background:var(--var-h);color:#3D2A00;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;border:2px solid var(--arany2)"><b>Ki jutott tovább?</b>' +
        (sajatSzem ? '<span style="font-size:13px">Kiesésben döntetlen nincs. Ha lejárt az idő, döntsétek el a pályán, és jelöljétek.</span>' : '') +
        valaszto(i, 'tovabb', d.tovabb, sajatSzem ? [['true', 'Mi'], ['false', esc(L.oldalRovidNev(cfg(), ell))]] : [['true', 'Továbbjutott'], ['false', 'Kiesett']]) + '</div>';
      if (e.mod === 'gyd') return h + (e.szam ? '<b>' + esc(e.szam.cimke || 'Szám') + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.szam.max), kis) : '');
    }
    if (e.mod === 'gyd') {
      h += '<b>' + (sajatSzem ? 'Ki nyert?' : 'Eredmény') + '</b>' + valaszto(i, 'e', d.e, sajatSzem ? [['gy', 'Mi'], ['v', 'Ők'], ['d', 'Döntetlen']] : [['gy', 'Nyert'], ['v', 'Vesztett'], ['d', 'Döntetlen']]);
      if (e.szam) h += '<b>' + esc(e.szam.cimke || 'Szám') + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.szam.max), kis);
      return h;
    }
    if (e.mod === 'cel' && e.irany === 'le') {
      return h + '<b>' + esc(e.cimke || 'Maradék') + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.cel), kis) +
        '<button class="gomb ' + (d.sz === 0 ? 'valasztva' : 'vilagos') + '" data-akcio="valaszt" data-t="' + i + '" data-mezo="sz" data-ertek="0">Kiszállt (0)</button>';
    }
    if (e.mod === 'cel') return h + '<b>' + esc(e.cimke || 'Pont') + ' – cél: ' + e.cel + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.cel), kis);
    return h + '<b>' + esc(e.cimke || 'Pont') + '</b>' + szamMezo(i, 'sz', d.sz, Number(e.max), kis) + valaszto(i, 'kesz', d.kesz, [['true', 'Befejeztük'], ['false', 'Lejárt az idő']]);
  }
  function urlapHtml() {
    var U = A.urlap, c = cfg(), te0 = U.tetelek[0], m0 = te0.m, h = '';
    h += '<div class="sor"><button class="gomb masod" data-akcio="urlapBe">← Vissza</button><span class="kicsi">' + m0.kor + '. kör</span></div>';
    var egy = U.tetelek.length === 1 && U.mod === 'csapat';
    h += '<div><div class="kicsi">' + (U.mod === 'admin' ? 'ADMIN JAVÍTÁS' : U.mod === 'biro' ? 'VERSENYBÍRÓ' : '') + '</div><h1>' + esc(m0.jatek.nev + (U.tetelek.length === 1 ? palyaSzoveg(m0) : '')) + '</h1></div>';
    if (egy) {
      if (m0.jatek.tipus === 'parharc') h += '<div class="sotet"><span>' + nevTag(te0.oldal) + '</span><span class="halv">vs.</span><span>' + nevTag(m0.oldalak[0] === te0.oldal ? m0.oldalak[1] : m0.oldalak[0]) + '</span></div>';
      h += '<div class="kartya">' + tetelHtml(te0, 0, true, false) + '</div>';
      h += tarsBeirtaHtml(te0);
      if (m0.jatek.tipus === 'parharc') {
        var masik = m0.oldalak[0] === te0.oldal ? m0.oldalak[1] : m0.oldalak[0], me = utolsok()[L.oldalKulcs(m0.id, masik)];
        if (me) {
          var proba = {}; proba[L.oldalKulcs(m0.id, te0.oldal)] = { adat: te0.adat }; proba[L.oldalKulcs(m0.id, masik)] = me;
          var st = L.ervenyesAdat(m0.jatek, te0.adat, m0.kieses) ? L.meccsAllapot(m0, proba) : { allapot: 'x' };
          h += '<div class="sotet"><span class="kicsi">Az ellenfél beírta</span><span>' + esc(adatSzoveg(m0.jatek, me.adat) + (m0.kieses && typeof me.adat.tovabb === 'boolean' ? ' · továbbjutó: ' + L.oldalRovidNev(cfg(), me.adat.tovabb ? masik : te0.oldal) : '')) + '</span>' +
            (st.allapot === 'ok' ? '<span style="color:#8FD3A8;font-weight:600">✓ Egyezik – elfogadva lesz</span>' : '<span style="color:#F2A08F;font-weight:600">Ütközik – az Admin dönt, ha így küldöd</span>') + '</div>';
        } else h += '<div class="uzenet info">Az ellenfél még nem írta be a sajátját.</div>';
      }
    } else {
      h += '<div class="kartya">';
      U.tetelek.forEach(function (te, i) {
        h += '<div class="tetel"><div class="sor-kicsi"><span>' + nevTag(te.oldal) + '</span>' + (te.m.jatek.tipus === 'parharc' && U.tetelek.length > 1 ? '<span class="tagok">' + esc(te.m.jatek.nev + palyaSzoveg(te.m)) + '</span>' : '') + '</div>' + tetelHtml(te, i, false, true) + '</div>';
      });
      h += '</div>';
    }
    if (U.mod === 'csapat') h += pihenEmlekHtml(U.tetelek);
    h += '<button class="gomb fo nagy" data-akcio="kuldes"' + (A.kuld ? ' disabled' : '') + '>' + (A.kuld ? 'Küldés…' : 'Beküldés') + '</button>';
    return h;
  }
  // 13. rész: csapatszintű oldal – a csapat másik egysége már beírta
  function tarsBeirtaHtml(te) {
    if (!/^t\d+$/.test(te.oldal) || !A.en || A.en.tipus !== 'u') return '';
    var f = (utolsok()._forrasok || {})[L.oldalKulcs(te.m.id, te.oldal)] || {}, sajat = 'csapat:u' + A.en.azon;
    var mas = Object.keys(f).filter(function (k) { return k !== sajat && /^csapat:u/.test(k) && f[k].e.adat != null; });
    if (!mas.length) return '';
    return '<div class="sotet" data-uj9="1" data-uj13="1"><span class="kicsi">A csapattársaitok már beírták</span>' + mas.map(function (k) { return '<span>' + esc(forrasNev(k)) + ': <b>' + esc(adatSzoveg(te.m.jatek, f[k].e.adat)) + '</b></span>'; }).join('') +
      '<span style="font-size:13px;color:var(--szoveg2)">Ha ti mást írtok be, ütközés lesz – egyeztessetek előtte.</span></div>';
  }
  // 13. rész: pihenő-emlékeztető a beírásnál – ha ebben a körben valakinek pihennie kell, és még nincs kijelölve
  function pihenEmlekHtml(tetelek) {
    var c = cfg(), h = '', volt = {};
    tetelek.forEach(function (te) {
      var kulcs = te.m.kor + '|' + te.oldal; if (volt[kulcs]) return; volt[kulcs] = 1;
      var v = L.pihenoValasztas(c, A.szerver.beirasok, te.m.kor, te.oldal);
      if (!v || v.valasztott.length >= v.db) return;
      h += '<div class="uzenet info" data-uj9="1" data-uj13="1" style="display:flex;flex-direction:column;gap:6px;cursor:default"><b>Ne felejtsétek: ebben a körben ' + v.db + ' fő pihen – még nincs kijelölve, ki.</b>' + kulonbsegHtml(te.m.kor, te.oldal, true) + '</div>';
    });
    return h;
  }

  // =========================================================
  // Admin: meccs javítása
  // =========================================================
  function javitHtml() {
    var m = keres(A.javit), u = utolsok(), st = L.meccsAllapot(m, u), h = '';
    h += '<div class="sor"><button class="gomb masod" data-akcio="javitBe">← Vissza</button><span class="kicsi">' + m.kor + '. kör</span></div>';
    h += '<div class="sor"><h1>' + esc(m.jatek.nev + palyaSzoveg(m)) + sg('adat_szerk') + '</h1>' + allapotCimke(st, m) + '</div>';
    // Admin döntésnél az látszik, ami számít: nyert / vesztett / döntetlen (a döntés törlése után újra a beírás)
    var adD = m.jatek.tipus === 'parharc' ? u[L.oldalKulcs(m.id, 'admin')] : null, gyD = adD && adD.adat ? adD.adat.gyoztes : null;
    (m.paronkent || m.oldalak).forEach(function (o, oi) {   // 13. rész: páronként – a párok sorai
      var e = u[L.oldalKulcs(m.id, o)];
      h += '<div class="kartya"><span>' + nevTag(o) + '</span><span>' + esc(gyD ? (gyD === 'd' ? 'döntetlen' : (gyD === 'a') === (oi === 0) ? 'nyert' : 'vesztett') + ' (Admin döntés)' : e ? adatSzoveg(m.jatek, e.adat) + (e.forras === 'admin' ? ' (Admin írta)' : e.forras === 'biro' ? ' (bíró írta)' : '') : 'még nincs beírva') + '</span>' +
        '<button class="gomb vilagos" data-akcio="adminUrlap" data-oldal="' + o + '">Adat szerkesztése</button></div>';
      h += beirtaHtml(m, o);
      h += kulonbsegHtml(m.kor, o, false);
    });
    h += elteresHtml(m, st);
    if (m.jatek.tipus === 'parharc') {
      var ad = u[L.oldalKulcs(m.id, 'admin')];
      h += '<div class="sotet"><span class="kicsi">Admin döntés (felülír mindent)' + (m.kieses ? ' – ki jutott tovább' : '') + sg('admin_dontes') + '</span>' +
        '<button class="gomb fo" data-akcio="dont" data-ertek="a">' + esc(L.oldalRovidNev(cfg(), m.oldalak[0])) + ' nyert</button>' +
        '<button class="gomb fo" data-akcio="dont" data-ertek="b">' + esc(L.oldalRovidNev(cfg(), m.oldalak[1])) + ' nyert</button>' +
        (m.kieses ? '' : '<button class="gomb masod" data-akcio="dont" data-ertek="d">Döntetlen</button>') +
        (ad ? '<button class="gomb vesz" data-akcio="dont" data-ertek="">Döntés törlése</button>' : '') + '</div>';
    }
    // 13. rész: a meccs visszaállítása (minden beírás, döntés és saját tempós indulás törlődik)
    var c = cfg(), ind = c.indulasok && c.indulasok[m.id], vanE = Object.keys(u).some(function (k) { return k.split('|')[0] === m.id; });
    if (c.allapot === 'fut' && !c.lezarva && (vanE || ind)) {
      var tf = kkTorlendo(fuggo(c, [m.id])), tbM = L.tempoBlokk(c, m.kor);
      h += '<div class="sotet" data-uj9="1" data-uj13="1"><span class="kicsi">A meccs visszaállítása' + sg('meccs_vissza') + '</span>' +
        '<button class="gomb vesz" data-akcio="meccsVissza">A meccs visszaállítása</button>' +
        '<span style="font-size:13px;color:var(--szoveg2)">Minden beírás' + (m.jatek.tipus === 'parharc' ? ' és Admin döntés' : '') + ' törlődik' + (tbM ? ', az indulás is: a meccs újra indítható.' : ': a meccs „hiányzik” lesz, és újra beírható.') +
        (tf.db > (vanE ? 1 : 0) ? ' A tőle függő kieséses meccsek eredménye is törlődik (összesen ' + tf.db + ' meccs' + kkReszlet(tf) + ').' : '') + '</span></div>';
    }
    return h;
  }

  // =========================================================
  // Állás
  // =========================================================
  function allasHtml() {
    var c = cfg(), h = '<div class="sor"><h1>Állás</h1><span class="kicsi">' + (c.lezarva ? 'Végeredmény' : c.kor ? c.kor + '. kör' : '') + '</span></div>';
    if (!c.menetrend) return h + '<div class="sotet"><span class="halv">A verseny még nem kezdődött el.</span></div>';
    if (L.bajnoksagE(c)) return h + bajnoksagHtml();
    var a = L.allasSzamol(c, A.szerver.beirasok), egyeni = Number(c.beallit.meret) === 1;
    var fulek = allasFulek(c, a, egyeni);
    if (!fulek.some(function (f) { return f[0] === A.allasFul; })) A.allasFul = 'csapat';
    h += '<div class="fulek" style="overflow-x:auto">' + fulek.map(function (f) { return '<button data-akcio="allasFul" data-ertek="' + esc(f[0]) + '" class="' + (A.allasFul === f[0] ? 'akt' : '') + '">' + esc(f[1]) + '</button>'; }).join('') + '</div>';
    return h + allasFulHtml(c, a, egyeni);
  }
  function allasFulek(c, a, egyeni) {
    var fulek = [['csapat', egyeni ? 'Egyéni' : 'Csapat']];
    if (a.K > 1) fulek.push(['egyseg', egysegSzo(c.beallit) === 'pár' ? 'Párok' : 'Hármasok']);
    a.jatekTablak.forEach(function (t) { fulek.push(['j:' + t.jatekId, t.nev]); });
    return fulek;
  }
  // az éppen kiválasztott fül (A.allasFul) tartalma
  function allasFulHtml(c, a, egyeni) {
    var h = '';
    var hm = a.egyeni && a.osszesites === 'helyezes';
    if (A.allasFul.indexOf('j:') === 0) {
      var t = a.jatekTablak.filter(function (x) { return 'j:' + x.jatekId === A.allasFul; })[0];
      if (t.ko) return h + koFulHtml(t, a);
      if (t.tipus === 'parharc') return h + parharcFulHtml(t, a);
      var hely = t.ertek === 'helyezes' && !hm, bemod = (jatek(t.jatekId).eredmeny || {}).mod === 'helyezes';
      var gr = 'grid-template-columns:26px minmax(0,1fr) 70px' + (hely ? ' 46px' : '');
      h += '<div class="tabla"><div class="tsor fej2" style="' + gr + '"><span>#</span><span>RÉSZTVEVŐ</span><span class="j">' + (bemod ? 'Σ HELY' : 'ÖSSZ') + '</span>' + (hely ? '<span class="j">P</span>' : '') + '</div>';
      t.sorok.forEach(function (s) {
        h += '<div class="tsor" style="' + gr + '"><span class="hely">' + s.hely + '</span><span class="nev">' + esc(s.nev) + '<small>' + esc((s.reszek.length ? s.reszek.join(' + ') : 'még nincs') + (s.tagok && !egyeni ? ' · ' + s.tagok : '')) + '</small></span>' +
          '<span class="j"><b>' + s.ossz + '</b></span>' + (hely ? '<span class="j">' + (t.kesz ? szamF(s.pont) : '–') + '</span>' : '') + '</div>';
      });
      h += '</div><div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">' + t.db + ' / ' + t.ossz + ' beírva. ' + (t.kevesebb ? 'A kisebb a jobb. ' : '') +
        (hm ? 'A játék végső helyezése az utolsó beírás után kerül az összesítettbe.' :
          hely ? 'A helyezés szerinti 0–' + (jatek(t.jatekId).maxPont || 12) + ' pont az utolsó beírás után kerül az összesítettbe' + (a.K > 1 && jatek(t.jatekId).szint === 'csapat' && !t.parok ? ' (az egységek egyenlően osztoznak)' : '') + '.' : 'A pontok közvetlenül az összesítettbe kerülnek.') + '</span></div>';
      // 13. rész: páronként beírt csapatjáték – a párok saját táblája (a Párok versenyébe ez számít)
      if (t.parok) {
        var tp = t.parok;
        h += '<div data-uj9="1" data-uj13="1"><h2 style="margin:14px 0 6px">' + egysegTobbes(cfg().beallit) + sg('paronkent') + '</h2><div class="tabla"><div class="tsor fej2" style="' + gr + '"><span>#</span><span>' + egysegSzo(cfg().beallit).toUpperCase() + '</span><span class="j">ÖSSZ</span>' + (hely ? '<span class="j">P</span>' : '') + '</div>';
        tp.sorok.forEach(function (s) {
          h += '<div class="tsor" style="' + gr + '"><span class="hely">' + s.hely + '</span><span class="nev">' + esc(s.nev) + '<small>' + esc((s.reszek.length ? s.reszek.join(' + ') : 'még nincs') + (s.tagok ? ' · ' + s.tagok : '')) + '</small></span>' +
            '<span class="j"><b>' + s.ossz + '</b></span>' + (hely ? '<span class="j">' + (tp.kesz ? szamF(s.pont) : '–') + '</span>' : '') + '</div>';
        });
        h += '</div><div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">' + tp.db + ' / ' + tp.ossz + ' beírva. A ' + egysegTobbes(cfg().beallit) + ' versenyébe a saját eredmény szerinti ' + (hely ? 'helyezési pont' : 'pont') + ' kerül; a csapatéba a csapat összege.</span></div></div>';
      }
      return h;
    }
    if (a.egyeni) {
      // egyéni összesítés: helyezési pontok vagy helyezési számok
      var gr3 = ' style="grid-template-columns:26px minmax(0,1fr) 60px"';
      h += '<div class="tabla"><div class="tsor fej2"' + gr3 + '><span>#</span><span>JÁTÉKOS</span><span class="j">' + (hm ? 'Σ HELY' : 'P') + '</span></div>';
      a.csapatok.forEach(function (x) {
        var resz = (x.ki ? 'kiszállt · ' : '') + x.reszek.map(function (r) { return r.nev + ' ' + (r.hely ? r.hely + '.' : '–') + (!hm && r.pont != null ? ' (' + szamF(r.pont) + ')' : ''); }).join(' · ');
        h += '<div class="tsor' + (x.hely <= 3 ? ' dobogo' : '') + '"' + gr3 + '><span class="hely">' + x.hely + '</span><span class="nev">' + esc(x.nev) + '<small>' + esc(resz) + '</small></span>' +
          '<span class="j"><b>' + (hm ? x.helyOssz : szamF(x.pont)) + '</b></span></div>';
      });
      h += '</div><span class="kicsi" style="text-transform:none">' + (hm ? 'Σ HELY = a kész játékok helyezéseinek összege, a kisebb a jobb' : 'P = a játékok pontjainak összege (zárójelben játékonként)') +
        ' · ' + a.keszJatek + ' / ' + a.jatekTablak.length + ' játék kész · holtversenyben azonos helyezés</span>';
      return h;
    }
    var lista = A.allasFul === 'egyseg' ? a.egysegek : a.csapatok;
    var parharc = (c.jatekok || []).some(function (j) { return j.tipus === 'parharc'; });
    var gr2 = parharc ? ' style="grid-template-columns:26px minmax(0,1fr) 46px 28px 56px"' : ' style="grid-template-columns:26px minmax(0,1fr) 60px"';
    h += '<div class="tabla"><div class="tsor fej2"' + gr2 + '><span>#</span><span>' + (A.allasFul === 'egyseg' ? egysegSzo(c.beallit).toUpperCase() : egyeni ? 'JÁTÉKOS' : 'CSAPAT') + '</span><span class="j">P</span>' + (parharc ? '<span class="j">GY</span><span class="j">FÖLÉNY</span>' : '') + '</div>';
    lista.forEach(function (x, i) {
      var dob = x.hely <= 3;   // holtversenyben azonos hely (1., 1., 3.)
      h += '<div class="tsor' + (dob ? ' dobogo' : '') + '"' + gr2 + '><span class="hely">' + x.hely + '</span><span class="nev">' + esc(x.nev) +
        (A.allasFul === 'egyseg' ? '<small>' + esc(x.csapatNev + (x.tagok ? ' · ' + x.tagok : '')) + '</small>' : (!egyeni && (x.tagok || x.ki) ? '<small>' + esc((x.ki ? 'kiszállt' + (x.tagok ? ' · ' : '') : '') + x.tagok) + '</small>' : '')) + '</span>' +
        '<span class="j"><b>' + szamF(x.pont) + '</b></span>' + (parharc ? '<span class="j">' + x.gy + '</span><span class="j" style="color:var(--szurke)">' + szamF(x.fol.toFixed(2)) + '</span>' : '') + '</div>';
    });
    h += '</div>';
    if (parharc) h += '<span class="kicsi" style="text-transform:none">P = pont (győzelem 3, döntetlen 1) · GY = győzelem · FÖLÉNY = mennyivel nyertetek vagy kaptatok ki: minden párharc −1 és +1 közötti számot ad (a pontkülönbség a játék legnagyobb pontjához mérve, pl. darts 301-nél 150 pont előny = +0,5), ezek összege · holtversenynél: GY, FÖLÉNY, Buchholz; ha ezután is egyenlők, azonos helyezés' + sg('folenyindex') + '</span>';
    else h += '<span class="kicsi" style="text-transform:none">Egyenlő pontszámnál azonos helyezés (1., 1., 3.)</span>';
    return h;
  }
  // Kieséses / csoportkörös játék füle: helyezések, csoportok, ágrajz
  function koFulHtml(t, a) {
    var c = cfg(), ba = L.bajnoksagAllas(c, A.szerver.beirasok, t.jatekId), gr = 'grid-template-columns:30px minmax(0,1fr)', h = '';
    h += '<div class="tabla"><div class="tsor fej2" style="' + gr + '"><span>#</span><span>' + esc(t.nev.toUpperCase()) + ' – HELYEZÉS</span></div>';
    t.sorok.forEach(function (r) {
      var kis = [];
      if (r.tagok && Number(c.beallit.meret) > 1) kis.push(r.tagok);
      if (a.egyeni && a.osszesites !== 'helyezes' && r.hp != null) kis.push('→ ' + szamF(r.hp) + ' pont az összesítésbe');
      h += '<div class="tsor" style="' + gr + '"><span class="hely">' + (r.hely || '–') + '</span><span class="nev">' + esc(r.nev) + (kis.length ? '<small>' + esc(kis.join(' · ')) + '</small>' : '') + '</span></div>';
    });
    h += '</div>';
    ba.tabellak.forEach(function (tb) {
      h += '<div class="sotet" style="gap:4px"><span class="kicsi">' + esc(tb.nev) + (tb.tovabb ? ' · tovább: ' + tb.tovabb : '') + '</span>' + tb.sorok.map(function (r, i) {
        return '<span style="font-size:14px' + (tb.tovabb && i < tb.tovabb ? ';font-weight:700;color:#8FD3A8' : '') + '">' + (i + 1) + '. ' + esc(r.nev) + ' – ' + r.pont + ' p (' + r.gy + '-' + r.d + '-' + r.v + ')</span>';
      }).join('') + '</div>';
    });
    if (ba.agrajz) h += agrajzHtml(ba.agrajz);
    h += '<div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">' + t.db + ' / ' + t.ossz + ' meccs kész. ' +
      (!a.egyeni ? 'Tájékoztató – az összesítettbe a meccspontok (3-1-0) kerülnek.' : a.osszesites === 'helyezes' ? 'A végső helyezés az utolsó meccs után kerül az összesítettbe.' : 'A helyezés szerinti pont az utolsó meccs után kerül az összesítettbe.') + '</span></div>';
    return h;
  }
  // Egy párharc-játék saját tabellája (a játék fülén)
  function parharcFulHtml(t, a) {
    var c = cfg(), gr = 'grid-template-columns:22px minmax(0,1fr) 30px 58px 46px 42px', h = '';
    h += '<div class="tabla"><div class="tsor fej2" style="' + gr + '"><span>#</span><span>' + esc(t.nev.toUpperCase()) + '</span><span class="j">P</span><span class="j">GY-D-V</span><span class="j">KÜL</span><span class="j">SZ</span></div>';
    t.sorok.forEach(function (r) {
      var kis = [];
      if (r.tagok && Number(c.beallit.meret) > 1) kis.push(r.tagok);
      if (a.egyeni && a.osszesites !== 'helyezes' && r.hp != null) kis.push('→ ' + szamF(r.hp) + ' pont az összesítésbe');
      h += '<div class="tsor" style="' + gr + '"><span class="hely">' + r.hely + '</span><span class="nev">' + esc(r.nev) + (kis.length ? '<small>' + esc(kis.join(' · ')) + '</small>' : '') + '</span>' +
        '<span class="j"><b>' + r.pont + '</b></span><span class="j">' + r.gy + '-' + r.d + '-' + r.v + '</span><span class="j">' + (r.kul > 0 ? '+' : '') + r.kul + '</span><span class="j" style="color:var(--szurke)">' + r.sz + '</span></div>';
    });
    h += '</div>';
    if (t.sorok.some(function (r) { return r.egymasEllen; })) h += '<div class="uzenet info">Holtversenyben az egymás elleni eredmény döntött.</div>';
    h += '<div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">' + t.db + ' / ' + t.ossz + ' meccs kész. ' +
      (!a.egyeni ? 'Tájékoztató tabella – az összesítettbe a meccspontok (3-1-0) kerülnek.' : a.osszesites === 'helyezes' ? 'A végső helyezés az utolsó meccs után kerül az összesítettbe.' : 'A helyezés szerinti pont az utolsó meccs után kerül az összesítettbe.') + '</span></div>';
    return h + '<span class="kicsi" style="text-transform:none">P = pont (3-1-0) · KÜL = pontkülönbség · SZ = szerzett pont · holtversenynél: egymás elleni, KÜL, SZ</span>';
  }

  // =========================================================
  // Menetrend
  // =========================================================
  function menetrendHtml() {
    // 12. rész: Admin-nak telefonon is Nyomtatás / PDF (data-uj9: az összevető teszt nélküle hasonlít)
    var c = cfg(), h = '<h1>Menetrend</h1>';
    if (!c.menetrend) return h + '<div class="sotet"><span class="halv">A menetrend a sorsolás és a start után jelenik meg.</span></div>';
    if (A.admin) h += '<div class="sor" data-uj9="1" style="justify-content:flex-end;gap:6px">' + sg('nyomtatas') + '<button class="gomb masod' + (A.nyMenu ? ' akt' : '') + '" data-akcio="nyMenu">Nyomtatás / PDF</button></div>' +
      (A.nyMenu ? '<div data-uj9="1">' + nyValasztoHtml(c) + '</div>' : '');
    var R = c.menetrend.length, lista = meccsek();
    if (A.en && A.en.tipus === 'u') {
      var t = sajatCsapat(), o = 'u' + A.en.azon;
      h += '<div class="kicsi">' + esc(L.oldalNev(c, o)) + '</div><div class="kartya" style="padding:4px 14px;gap:0">';
      for (var r = 1; r <= R; r++) {
        var m = lista.filter(function (x) { return x.kor === r && (x.oldalak.indexOf(o) >= 0 || x.oldalak.indexOf('t' + t) >= 0); })[0];
        var fuggoKor = !m && lista.some(function (x) { return x.kor === r && !L.meccsKesz(x); });
        var szoveg = !m ? (fuggoKor ? 'Kieséses kör – ha továbbjutsz' : L.bajnoksagE(c) && L.agrajzFor(c) ? 'Nem játszol' : 'Pihenő') : m.jatek.tipus === 'parharc' ? 'vs. ' + L.oldalNev(c, m.oldalak[0] === o || m.oldalak[0] === 't' + t ? m.oldalak[1] : m.oldalak[0]) : (m.oldalak[0].charAt(0) === 't' && K() > 1 ? 'Az egész csapat' : '');
        h += '<div class="meccssor"' + (r === c.kor ? ' style="background:var(--var-h);margin:0 -14px;padding:12px 14px"' : '') + '><div class="bal"><b>' + r + '. kör · ' + esc(m ? m.jatek.nev + palyaSzoveg(m) : '—') + '</b><span>' + esc(szoveg) + '</span></div></div>';
      }
      h += '</div>';
    }
    var k = A.menetrendKor || c.kor || 1;
    h += '<div class="kicsi">Teljes menetrend</div>' + korValaszto('menetrendKor', k, R) + korMeccseiHtml(k, false);
    var pihenok = [], U = c.csapatok.length * K();
    for (var u = 0; u < U; u++) {
      var van = lista.some(function (x) { return x.kor === k && (x.oldalak.indexOf('u' + u) >= 0 || x.oldalak.indexOf('t' + Math.floor(u / K())) >= 0); });
      if (!van && L.aktivE(c, 'u' + u)) pihenok.push(L.oldalNev(c, 'u' + u));   // a kiszállók nem pihennek
    }
    if (pihenok.length) h += '<div class="uzenet info">Ebben a körben nem játszik: ' + esc(pihenok.join(', ')) + '</div>';
    return h;
  }
  function korValaszto(akcio, akt, R) {
    var h = '<div class="korvalaszto">';
    for (var i = 1; i <= R; i++) h += '<button data-akcio="' + akcio + '" data-ertek="' + i + '" class="' + (i === akt ? 'akt' : '') + '">' + i + '</button>';
    return h + '</div>';
  }

  // =========================================================
  // Admin: PIN és Vezérlő
  // =========================================================
  function pinHtml() {
    return '<div class="sotet"><h2>Admin belépés</h2><input class="mezo" id="pinmezo" type="password" inputmode="numeric" placeholder="PIN">' +
      '<div class="racs2"><button class="gomb masod" data-akcio="pinMegse">Mégse</button><button class="gomb fo" data-akcio="pinBe">Belépés</button></div></div>';
  }
  // ---- 13. rész: kézi sorsolás-szerkesztés (csere egy körön belül, kör-sorrend) – a Sorsolás képernyőn és futó versenyben ----
  function mszV() { return A.msz.mod === 'fut' ? cfg() : A.V; }
  function mszKorOk(r) {
    var M = A.msz, k = M.mr[r];
    var tol = M.mod === 'fut' ? Math.max(M.tol, Number(cfg().kor) || 0) : M.tol;   // közben elindulhatott a következő kör
    if (r < tol || !k || k.tipus !== 'allomas') return false;
    if (!k.meccsek.every(function (m) { return m.oldalak.every(function (o) { return /^[ut]\d+$/.test(o); }); })) return false;
    if (M.foglalt && M.foglalt[r]) return false;   // futó versenyben: ebben a körben már van eredmény
    return true;
  }
  function mszJel() { var V = mszV(); try { return SR.ellenor(V, A.msz.mr); } catch (e) { return { hibak: ['Ellenőrzési hiba: ' + e.message], figyelmeztetesek: [], ismetles: { par: 0, csapat: 0 } }; } }
  function mszFutGomb() {
    var c = cfg();
    if (!c || c.allapot !== 'fut' || c.lezarva || c.agrajz || c.agrajzok || L.bajnoksagE(c)) return '';
    var van = c.menetrend.some(function (k, r) { return r >= (c.kor || 0) && k.tipus === 'allomas'; });
    if (!van) return '';
    // a szerver nem enged módosítást, ha egy még el nem kezdett körben már van eredmény (pl. „Megtartom” után)
    var be = {}, db = 0; Object.keys(utolsok()).forEach(function (k) { be[k.split('|')[0]] = 1; });
    c.menetrend.forEach(function (k, r) { if (r >= (c.kor || 0)) k.meccsek.forEach(function (m) { if (be[m.id]) db++; }); });
    return mszGombHtml(true, db);
  }
  function mszGombHtml(fut, foglalt) {
    return '<div class="sotet" data-uj9="1" data-uj13="1"><span class="kicsi">' + (fut ? 'A hátralévő körök kézi szerkesztése' : 'Kézi szerkesztés') + sg('kezi_szerk') + '</span>' +
      '<span style="font-size:13px;color:var(--szoveg2)">' + (foglalt ? 'Egy még el nem kezdett körben már ' + foglalt + ' meccsnek van eredménye – előbb töröld a Körkezelésben (vagy egy meccsre koppintva: A meccs visszaállítása).' :
        'Két résztvevő cseréje egy körön belül, és a körök sorrendje' + (fut ? ' – csak a még el nem kezdett körökben' : '') + '. Minden lépés után azonnal ellenőriz.') + '</span>' +
      '<button class="gomb masod" data-akcio="mszNyit" data-ertek="' + (fut ? 'fut' : 'beallit') + '"' + (foglalt ? ' disabled' : '') + '>Menetrend szerkesztése</button></div>';
  }
  function mszHtml() {
    var M = A.msz, V = mszV(), jel = mszJel(), h = '<h1>Menetrend szerkesztése' + sg('kezi_szerk') + '</h1>', i;
    var jt = L.jatekTar(V);
    h += '<div class="sotet"><span style="font-size:14px">Koppints egy résztvevőre, majd egy másikra <b>ugyanabban a körben</b>: helyet cserélnek. A ↑ ↓ a kört mozgatja. ' + (M.mod === 'fut' ? 'A lejátszott és a folyamatban lévő kör nem változik. ' : '') + '</span></div>';
    var ism = jel.ismetles || {}, ii = (ism.par || 0) + (ism.csapat || 0);
    if (jel.hibak.length) h += '<div class="uzenet hiba" style="cursor:default">' + jel.hibak.slice(0, 6).map(function (x) { return '• ' + esc(x); }).join('<br>') + (jel.hibak.length > 6 ? '<br>… és még ' + (jel.hibak.length - 6) : '') + '<br><b>Amíg hiba van, nem menthető.</b></div>';
    else h += '<div class="uzenet ' + (ii ? 'info' : 'ok') + '" style="cursor:default">Ellenőrzés: rendben' + (ii ? ' – ismétlődő párosítás: ' + ii + (ism.par ? ' (ugyanaz a két fél újra: ' + ism.par + ')' : '') : ', ismétlés nincs') + '.</div>';
    h += '<div class="racs2"><button class="gomb masod" data-akcio="mszVissza"' + (M.tort.length ? '' : ' disabled') + '>Visszavonás</button><button class="gomb masod" data-akcio="mszEredeti"' + (M.tort.length ? '' : ' disabled') + '>Eredeti</button></div>';
    var zarva = [];
    var zarKi = function () { if (zarva.length) { h += '<div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">' + (zarva.length > 1 ? zarva[0] + '–' + zarva[zarva.length - 1] : zarva[0]) + '. kör: nem szerkeszthető' + (M.mod === 'fut' ? ' (lejátszva / folyamatban / van eredménye)' : ' (közös forduló / kieséses)') + '</span></div>'; zarva = []; } };
    M.mr.forEach(function (k, r) {
      if (!mszKorOk(r)) { zarva.push(r + 1); return; }
      zarKi();
      h += '<div class="sotet"><div class="sor"><b>' + (r + 1) + '. kör</b><span>' +
        '<button class="gomb masod" style="padding:6px 12px" data-akcio="mszKor" data-r="' + r + '" data-ertek="-1"' + (mszKorOk(r - 1) ? '' : ' disabled') + ' aria-label="Feljebb">↑</button> ' +
        '<button class="gomb masod" style="padding:6px 12px" data-akcio="mszKor" data-r="' + r + '" data-ertek="1"' + (mszKorOk(r + 1) ? '' : ' disabled') + ' aria-label="Lejjebb">↓</button></span></div>';
      k.meccsek.forEach(function (m, mi) {
        var j = jt[m.jatek] || { nev: m.jatek };
        h += '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span style="font-size:13px;color:var(--szoveg2);min-width:96px">' + esc(j.nev + (Number(j.palyak) > 1 && m.palya != null ? ' ' + (m.palya + 1) + '.' : '')) + '</span>' +
          m.oldalak.map(function (o, oi) {
            var v = M.val && M.val.r === r && M.val.m === mi && M.val.o === oi;
            return '<button class="chip' + (v ? ' akt' : '') + '" data-akcio="mszOldal" data-r="' + r + '" data-m="' + mi + '" data-o="' + oi + '">' + esc(L.oldalRovidNev(V, o)) + '</button>';
          }).join(m.oldalak.length > 1 ? '<span>–</span>' : '') + '</div>';
      });
      h += '</div>';
    });
    zarKi();
    h += '<div class="racs2"><button class="gomb vilagos" data-akcio="mszMegse">Mégse</button><button class="gomb fo" data-akcio="mszKesz"' + (jel.hibak.length ? ' disabled' : '') + '>' + (M.mod === 'fut' ? 'Mentés' : 'Kész') + '</button></div>';
    return h;
  }
  function vezerloHtml() {
    if (A.msz && A.msz.mod === 'fut') return mszHtml();
    var c = cfg(), h = '<h1>Vezérlő' + sg(idoMeresE(c.beallit) ? 'kor_inditas|szunet|kor_lezaras' : 'kor_inditas') + '</h1>';
    if (c.allapot !== 'fut') return h + '<div class="sotet"><span>A verseny még nincs elindítva. Beállítás, sorsolás és Start a <b>Beállítás</b> fülön.</span></div>' + felretettHtml() + korabbiHtml() + veszelyHtml();
    if (c.lezarva) return h + lezartVezerloHtml();
    var R = c.menetrend.length, u = utolsok();
    h += oraHtml();
    var tbV = c.kor ? L.tempoBlokk(c) : null;
    if (!c.kor) h += '<button class="gomb fo nagy" data-akcio="kor" data-ertek="kovetkezo">1. kör indítása</button>';
    else if (tbV) h += tempoVezerloHtml(tbV);
    else h += vezGombokHtml();
    h += idoPanelHtml() + korKezelesHtml() + mszFutGomb();
    var k = A.adminKor || c.kor || 1;
    h += vezSzamlaloHtml(k);
    h += korValaszto('adminKor', k, R) + '<span class="kicsi" style="text-transform:none">Koppints egy meccsre a javításhoz.' + sg('allapotok') + '</span>' + korMeccseiHtml(k, true);
    // 12. rész: telefonon is nyomtatható QR-lista ('tel')
    return h + vezPihenokHtml(k) + vezQrHtml('tel') + lezarasHtml() + felreteszHtml() + visszaHtml() + felretettHtml() + korabbiHtml() + veszelyHtml();
  }
  // Szünet / Kör lezárása / a következő kör indítása (körös rész)
  function vezGombokHtml() {
    var c = cfg(), R = c.menetrend.length, u = utolsok(), h = '';
    {
      // óra nélkül a szünet és a lezárás értelmetlen
      if (idoMeresE(c.beallit)) h += '<div class="racs2">' + (c.szunetKezd ?'<button class="gomb masod" data-akcio="kor" data-ertek="folytat">Folytatás</button>' :
        '<button class="gomb masod" data-akcio="kor" data-ertek="szunet"' + (c.korLezarva ? ' disabled' : '') + '>Szünet</button>') +
        '<button class="gomb vesz" data-akcio="kor" data-ertek="lezar"' + (c.korLezarva ? ' disabled' : '') + '>Kör lezárása</button></div>';
      if (c.kor < R) {
        var hiany = meccsek().filter(function (m) { return m.kor === c.kor && L.meccsAllapot(m, u).allapot !== 'ok'; }).length;
        var fugg = meccsek().some(function (m) { return m.kor === c.kor + 1 && !L.meccsKesz(m); });
        h += fugg ? '<button class="gomb fo nagy" disabled>' + (c.kor + 1) + '. kör – a párosítás még nem dőlt el (' + hiany + ' eredmény hiányzik)</button>'
          : '<button class="gomb fo nagy" data-akcio="kor" data-ertek="kovetkezo">' + (c.kor + 1) + '. kör indítása' + (hiany ? ' (' + hiany + ' eredmény hiányzik)' : '') + '</button>';
      } else h += '<div class="uzenet ok">Ez az utolsó kör. Ha minden beírás kész, a végeredmény az Állás fülön van.</div>';
    }
    return h;
  }
  // a kiválasztott kör számlálói: elfogadva / hiányzik / ütközés
  function vezSzamlaloHtml(k) {
    var u = utolsok(), h = '', db = { ok: 0, felig: 0, ures: 0, utkozes: 0 };
    meccsek().filter(function (m) { return m.kor === k; }).forEach(function (m) { db[L.meccsAllapot(m, u).allapot]++; });
    h += '<div class="racs3"><div class="cimke ok" style="border-radius:12px;padding:10px">' + db.ok + ' elfogadva</div><div class="cimke var" style="border-radius:12px;padding:10px">' +
      (db.felig + db.ures) + ' hiányzik</div><div class="cimke hiba" style="border-radius:12px;padding:10px">' + db.utkozes + ' ütközés</div></div>';
    return h;
  }
  // pihenők áttekintése
  function vezPihenokHtml(k) {
    var c = cfg(), h = '';
    var ig = L.korIgenyek(c, k, A.szerver.beirasok).filter(function (x) { return x.db > 0; });
    if (ig.length) {
      h += '<div class="sotet"><span class="kicsi">Pihenők ebben a körben' + sg('pihenok') + '</span>';
      ig.forEach(function (x) {
        var v = L.pihenoValasztas(c, A.szerver.beirasok, k, x.oldal), nev = v.jeloltek.filter(function (j) { return v.valasztott.indexOf(j.id) >= 0; }).map(function (j) { return j.nev; });
        h += '<span style="font-size:14px">' + esc(L.oldalNev(c, x.oldal)) + ': ' + (nev.length ? esc(nev.join(', ')) : '<span style="color:var(--hiba-vil)">még nincs kiválasztva</span>') + '</span>';
      });
      h += '</div>';
    }
    return h;
  }
  // Linkek és QR-kódok (nyomtat: a széles nézetben „Nyomtatás” gomb is van)
  function vezQrHtml(nyomtat) {
    var c = cfg(), h = '';
    h += '<div class="sotet"><span class="kicsi">Linkek és QR-kódok' + sg('qr|en_vagyok') + '</span>';
    if (!A.kodok) h += '<button class="gomb masod" data-akcio="kodok">Megjelenítés</button>';
    else {
      h += '<div class="qrlista">';
      A.kodok.forEach(function (x, i) {
        var nev = x.tipus === 'b' ? 'Bíró · ' + ((jatek(x.azon) || {}).nev || x.azon) : L.oldalNev(c, 'u' + x.azon);
        var tg = x.tipus === 'u' ? L.tagNevek(c, 'u' + x.azon) : '';
        h += '<div class="qrkartya"><b>' + esc(nev) + '</b>' + (tg ? '<span class="tagok">' + esc(tg) + '</span>' : '') + '<div class="qr" id="qr-' + i + '"></div><span class="kod">' + esc(x.kod) + '</span>' +
          (x.tipus !== 'u' ? '' : A.en && A.en.tipus === 'u' && A.en.azon === Number(x.azon) ? '<span class="cimke ok">✓ Ez vagyok én</span><button class="gomb vilagos" style="min-height:36px" data-akcio="enNem">Mégsem én</button>' :
            '<button class="gomb vilagos" style="min-height:36px" data-akcio="enVagyok" data-ertek="' + esc(x.kod) + '">Ez vagyok én</button>') + '</div>';
      });
      h += '</div>' + (nyomtat === 'tel' ? '<button class="gomb masod" data-uj9="1" data-akcio="nyomtat" data-ertek="qr">Nyomtatás / PDF</button>' : nyomtat ? '<button class="gomb masod" data-akcio="nyomtat" data-ertek="qr">Nyomtatás</button>' : '') + '<button class="gomb masod" data-akcio="kodokBe">Elrejtés</button>';
    }
    return h + '</div>';
  }
  // Saját tempós rész a Vezérlőben: szünet, a következő rész indítása, és minden meccs állapota
  function tempoVezerloHtml(tb) { var ta = tempoA(tb); return tempoVezGombokHtml(tb, ta) + tempoListaHtml(ta, true); }
  function tempoVezGombokHtml(tb, ta) {
    var c = cfg(), R = c.menetrend.length, h = '';
    h += '<span class="kicsi" style="text-transform:none">Saját tempó: a meccseket a játékosok indítják („Indulunk”), a pályát a program osztja ki.' + sg('tempo') + '</span>';
    h += c.szunetKezd ? '<button class="gomb masod" data-akcio="kor" data-ertek="folytat">Folytatás</button>' : '<button class="gomb masod" data-akcio="kor" data-ertek="szunet"' + (c.korLezarva ? ' disabled' : '') + '>Szünet (új meccs nem indul, az órák állnak)</button>';
    if (tb.ig < R) h += '<button class="gomb fo nagy" data-akcio="kor" data-ertek="kovetkezo">' + (tb.ig + 1) + '. kör indítása' + (ta.kesz ? '' : ' (' + (ta.osszes - ta.db.kesz) + ' meccs nincs kész)') + '</button>';
    else h += '<div class="uzenet ok">Ez az utolsó rész. Ha minden meccs kész, a végeredmény az Állás fülön van.</div>';
    return h;
  }
  // ---- 13. rész: Körkezelés (visszavonás, egy kör törlése, újrakezdés egy körtől) ----
  function korKezelesHtml() {
    var c = cfg();
    if (!c || c.allapot !== 'fut' || c.lezarva) return '';
    var R = c.menetrend.length, tort = c.korTort || [], s = tort[tort.length - 1], vissza = !!s && s.kor < c.kor, i;
    if (!c.kor && !vissza) return '';
    var kis = function (t) { return '<span style="font-size:13px;color:var(--szoveg2)">' + t + '</span>'; };
    var h = '<div class="sotet" data-uj9="1" data-uj13="1"><div class="sor"><span class="kicsi">Körkezelés' + sg('kor_kezeles') + '</span><button class="gomb masod" data-akcio="kkPanel">' + (A.kkNyit ? 'Bezár' : 'Megnyit') + '</button></div>';
    if (!A.kkNyit) return h + '</div>';
    if (vissza) {
      var vk = []; for (i = s.kor + 1; i <= c.kor; i++) vk.push(i);
      var tv = kkTorlendo(kkKorIds(function (m) { return vk.indexOf(m.kor) >= 0; }));
      h += '<span class="kicsi">Véletlenül indított kör visszavonása' + sg('kor_vissza') + '</span>';
      if (A.kkVissza && tv.db) {
        h += '<span style="font-size:14px">A(z) ' + korokSz(vk) + ' körben már ' + tv.db + ' meccsnek van eredménye' + kkReszlet(tv) + '. Mi legyen velük?</span>' +
          '<button class="gomb vesz" data-akcio="kkVisszaKuld" data-ertek="torol">Törlöm (' + tv.db + ' meccs eredménye)</button>' +
          '<button class="gomb masod" data-akcio="kkVisszaKuld" data-ertek="megtart">Megtartom – látszani fognak, ha a kör újra elindul</button>' +
          '<button class="gomb vilagos" data-akcio="kkVisszaBe">Mégse</button>';
      } else {
        h += '<button class="gomb vesz" data-akcio="kkVissza">A(z) ' + c.kor + '. kör visszavonása</button>' +
          kis((s.kor ? 'Vissza a(z) ' + s.kor + '. körre: az órája, a szünete és a lezárása olyan lesz, mint az indítás előtt (az óra közben is járt).' : 'Vissza az 1. kör előtti állapotba.') +
            ' A kör később újra elindítható, magától nem indul.' + (tv.db ? ' Ebben a körben már ' + tv.db + ' meccsnek van eredménye – a következő lépésben döntesz róla.' : ''));
      }
    }
    if (c.kor) {
      var mx = Math.min(c.kor, R), k = A.kkKor && A.kkKor <= mx ? A.kkKor : mx, tb = L.tempoBlokk(c, k);
      h += '<span class="kicsi">Egy kör eredményei' + sg('kor_valaszt') + '</span>' + korValaszto('kkKor', k, mx);
      if (tb) h += kis('A(z) ' + k + '. kör saját tempós rész (' + tb.tol + '–' + tb.ig + '. kör): itt egy meccsre koppintva állíthatod vissza a meccset (újraindítható), vagy lent az egész részt kezdheted újra.');
      else {
        var tn = kkTorlendo(kkKorIds(function (m) { return m.kor === k; }));
        h += '<button class="gomb vesz" data-akcio="kkNullaz" data-ertek="' + k + '"' + (tn.db ? '' : ' disabled') + '>A(z) ' + k + '. kör eredményeinek törlése' + (tn.db ? ' (' + tn.db + ')' : '') + '</button>' +
          kis(tn.db ? 'Csak ennek a körnek' + (Object.keys(tn.korok).length > 1 ? ' és a tőle függő kieséses meccseknek' : '') + ' az eredményei és pihenői törlődnek' + kkReszlet(tn) + '. A mostani kör és az óra megy tovább; az eredmények utólag beírhatók.' : 'Ebben a körben még nincs eredmény.');
      }
      var kt = tb ? tb.tol : k, tu = kkTorlendo(kkKorIds(function (m) { return m.kor >= kt; }));
      h += '<button class="gomb vesz" data-akcio="kkUjra" data-ertek="' + kt + '">' + (tb ? 'A saját tempós rész újrakezdése (' + kt + '. körtől)' : 'Újrakezdés a(z) ' + kt + '. körtől') + '</button>' +
        kis('A(z) ' + kt + '. kör és minden későbbi kör eredménye törlődik' + (tu.db ? ' (' + tu.db + ' meccs' + kkReszlet(tu) + ')' : ' (most nincs mit törölni)') + ', és a(z) ' + kt + '. kör ' + (tb ? 'elölről indul: minden meccse újra indítható.' : 'a teljes idővel indul.') + ' A korábbi körök maradnak.');
    }
    return h + '</div>';
  }
  function kkKuld(body, uzenet) {
    var c = cfg();
    body.action = 'korKezel'; body.pin = A.pin; body.varKor = c.kor || 0;
    return kuld(body).then(function (v) { A.sajatValt = v.valt; A.kkVissza = false; if (body.cmd === 'meccs') A.javit = null; A.adminKor = null; A.utolsoFazis = {}; A.pihenVaz = {}; siker(uzenet + ' ✓'); return lekeres(); }).catch(function () { A.kkVissza = false; return lekeres(); });
  }
  // Vissza a beállításhoz: Nem = folytatás módosítással, Igen = újrakezdés az elejéről
  function visszaHtml() {
    return '<div class="sotet"><span class="kicsi">Vissza a beállításhoz' + sg('eredm_torles') + '</span>' +
      '<div class="sor"><span style="font-weight:600">Eredmények törlése</span><button class="gomb ' + (A.eredmTorol ? 'vesz' : 'masod') + '" data-akcio="torlesKapcs">' + (A.eredmTorol ? 'Igen' : 'Nem') + '</button></div>' +
      '<span style="font-size:13px;color:var(--szoveg2)">' + (A.eredmTorol ? 'Újrakezdés az elejéről: az eredmények törlődnek. A nevek, a játékok, a menetrend és a QR-kódok maradnak.' :
        'Folytatás: az eredmények megmaradnak. Neveket és a játékok számait javíthatod, játékot törölhetsz.') + '</span>' +
      '<button class="gomb masod" data-akcio="visszaBeall">Vissza a beállításhoz</button></div>';
  }
  // =========================================================
  // Lezárt verseny: mentés (PDF), megosztás, Korábbi versenyek
  // =========================================================
  function megosztLink(id) { return location.origin + location.pathname + '?e=' + encodeURIComponent(id); }
  // a szerver base64-ben adja a PDF-et: ebből fájl lesz, és letöltődik
  // 13. rész: Megosztás (iPhone / Android: Fájlok, AirDrop, Mail, WhatsApp…) – a kezdőképernyős alkalmazásban is működik
  function pdfFajl(nev, b64) {
    var bin = atob(b64), t = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) t[i] = bin.charCodeAt(i);
    return new File([t], nev, { type: 'application/pdf' });
  }
  function megosztE() {
    try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array(1)], 'proba.pdf', { type: 'application/pdf' })] })); } catch (e) { return false; }
  }
  function megosztGombHtml(u) {
    if (!u || !u.megoszt || !A.pdfUtolso) return '';
    return '<div data-uj9="1" data-uj13="1"><button class="gomb fo" data-akcio="pdfMegoszt">Megosztás / mentés: ' + esc(A.pdfUtolso.nev) + '</button>' + sg('pdf_megosztas') + '</div>';
  }
  function letolt(nev, b64) {
    try {
      var bin = atob(b64), t = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) t[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([t], { type: 'application/pdf' })), a = document.createElement('a');
      a.href = url; a.download = nev; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      return true;
    } catch (e) { return false; }
  }
  function pdfGomb(cimke, tipus, extra, osztaly) {
    return '<button class="gomb ' + (osztaly || 'fo') + '" data-akcio="pdf" data-ertek="' + tipus + '"' + (extra || '') + (A.kuld ? ' disabled' : '') + '>' + (A.pdfFut === tipus + (extra || '') ? 'Készül…' : cimke) + '</button>';
  }
  // Játékosok és bírók: a Kör képernyő lezárt versenynél
  function lezartKorHtml() {
    var h = '<div class="sotet"><h2>A verseny véget ért</h2><span class="halv">A végeredmény az Állás fülön van.</span></div>';
    if (A.en && A.en.tipus === 'u') h += pdfGomb('Saját eredménylap (PDF)', 'sajat', '', 'fo nagy') + '<span class="halv" style="font-size:13px;text-align:center">A helyezésed, a játékonkénti eredményeid és minden meccsed egy lapon. Elkészítése néhány másodperc.</span>';
    else if (!A.en) h += kodBeiroHtml();
    return h;
  }
  // Admin: a Vezérlő lezárt versenynél
  function lezartVezerloHtml() {
    var c = cfg(), R = c.menetrend.length, h = lezartFelsoHtml();
    var k = A.adminKor || c.kor || 1;
    h += korValaszto('adminKor', k, R) + '<span class="kicsi" style="text-transform:none">Koppints egy meccsre a javításhoz.' + sg('allapotok') + '</span>' + korMeccseiHtml(k, true);
    return h + lezartVisszaHtml() + felretettHtml() + korabbiHtml() + veszelyHtml();
  }
  function lezartFelsoHtml() {
    var c = cfg(), egyeni = Number(c.beallit.meret) === 1, h = '';
    h += '<div class="uzenet ok">A verseny le van zárva. Beírás és körléptetés nincs; egy meccsre koppintva az Admin még javíthat.</div>';
    h += '<div class="sotet"><span class="kicsi">Mentés (PDF)' + sg('mentes') + '</span><div class="racs2">' + pdfGomb('Teljes mentés', 'teljes') + pdfGomb('Statisztika', 'stat') + '</div>';
    h += '<span class="kicsi">Játékonként' + sg('mentes_jatek') + '</span><div class="chipek">' + c.jatekok.map(function (j) {
      return '<button class="chip" data-akcio="pdf" data-ertek="jatek" data-jatek="' + esc(j.id) + '"' + (A.kuld ? ' disabled' : '') + '>' + esc(j.nev) + '</button>';
    }).join('') + '</div>';
    h += '<span class="kicsi">Oklevelek az első három helyezettnek' + sg('oklevel') + '</span>';
    // 13. rész: ha a csapat párokra / hármasokra bomlik, azok külön versenye is kaphat oklevelet (egységenként egy)
    var egyF = !egyeni && L.egysegSzam(c.beallit) > 1;
    if (!egyF && A.oklMod === 'egyseg') A.oklMod = 'csapat';
    if (egyF) h += '<div class="chipek" data-uj9="1" data-uj13="1">' + [['csapat', 'Csapatverseny'], ['egyseg', egysegTobbes(c.beallit)]].map(function (o) {
      var akt = (A.oklMod === 'egyseg') === (o[0] === 'egyseg');
      return '<button class="chip' + (akt ? ' akt' : '') + '" data-akcio="oklMod" data-ertek="' + (o[0] === 'egyseg' ? 'egyseg' : 'csapat') + '">' + o[1] + '</button>'; }).join('') + sg('oklevel_egyseg') + '</div>';
    if (A.oklMod === 'egyseg') h += '<span style="font-size:13px;color:var(--szoveg2)" data-uj9="1" data-uj13="1">' + egysegTobbes(c.beallit) + ': az első három ' + egysegSzo(c.beallit) + ' kap oklevelet (' + egysegSzo(c.beallit) + 'onként egy, rajta a tagok nevei és a csapat).</span>';
    else if (!egyeni) h += '<div class="chipek">' + [['csapat', 'Csapatonként egy'], ['tag', 'Tagonként egy']].map(function (o) {
      return '<button class="chip' + ((A.oklMod || 'csapat') === o[0] ? ' akt' : '') + '" data-akcio="oklMod" data-ertek="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    h += pdfGomb('Oklevelek', 'oklevel');
    h += '<span style="font-size:13px;color:var(--szoveg2)">A PDF letöltődik, és a Google Drive „Versenymotor mentések” mappájába is bekerül.</span>';
    if (A.pdfUrl) h += '<a href="' + esc(A.pdfUrl) + '" target="_blank" rel="noopener">Az utolsó mentés megnyitása a Drive-ban</a>';
    h += '</div>';
    if (c.archivId) h += '<div class="sotet"><span class="kicsi">Megosztható végeredmény' + sg('megosztas') + '</span><input class="mezo" readonly aria-label="Megosztható link" value="' + esc(megosztLink(c.archivId)) + '">' +
      '<button class="gomb masod" data-akcio="linkMasol" data-ertek="' + esc(c.archivId) + '">Link másolása</button></div>';
    return h;
  }
  function lezartVisszaHtml() {
    var h = '';
    h += '<div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">Mégis folytatnátok? A visszanyitás után újra lehet beírni és kört indítani.' + sg('visszanyit') + '</span>' +
      '<button class="gomb masod" data-akcio="visszanyit">Verseny visszanyitása</button></div>';
    return h;
  }
  function lezarasHtml() {
    var c = cfg();
    if (!c.kor) return '';
    return '<div class="sotet"><span class="kicsi">Verseny lezárása' + sg('lezaras') + '</span><span style="font-size:13px;color:var(--szoveg2)">Ha vége a versenynek: a beírás leáll, elérhetők a mentések (PDF, oklevelek), és a végeredmény a Korábbi versenyek közé kerül. Visszanyitható.</span>' +
      '<button class="gomb fo" data-akcio="lezar">Verseny lezárása</button></div>';
  }
  // ---- 9. rész: Félretett versenyek ----
  // Vezérlő: a futó (nem lezárt) verseny félretétele
  function felreteszHtml() {
    var c = cfg();
    if (c.allapot !== 'fut' || c.lezarva) return '';
    return '<div class="sotet" data-uj9="1"><span class="kicsi">Verseny félretétele' + sg('felretesz') + '</span><span style="font-size:13px;color:var(--szoveg2)">Ha most abba kell hagyni: a verseny mindenestül elmentődik (eredmények, menetrend, QR-kódok), az óra megáll, és később bármikor innen folytatható. Közben indítható másik verseny.</span>' +
      '<button class="gomb masod" data-akcio="felretesz"' + (A.kuld ? ' disabled' : '') + '>Verseny félretétele</button></div>';
  }
  function felreAllas(x) { return x.tempo ? 'saját tempós rész közben' : x.kor ? x.kor + '. kör / ' + x.korok : 'az 1. kör előtt (' + x.korok + ' kör)'; }
  // Vezérlő: a félretett versenyek listája (Folytatás / Törlés)
  function felretettHtml() {
    var h = '<div class="sotet" data-uj9="1"><span class="kicsi">Félretett versenyek' + sg('felretett') + '</span>';
    if (!A.felretett) return h + '<button class="gomb masod" data-akcio="felretettLista">Megjelenítés</button></div>';
    if (!A.felretett.length) h += '<span class="halv" style="font-size:14px">Nincs félretett verseny.</span>';
    A.felretett.forEach(function (x) {
      h += '<div class="kartya" style="gap:6px"><b>' + esc(x.nev) + '</b><span class="tagok">' + esc(x.datum + ' · ' + felreAllas(x)) + '</span>';
      if (A.felreValaszt === x.id) h += '<span style="font-size:14px;font-weight:600">A félbemaradt ' + x.kor + '. kör eredményei?</span><span class="tagok">A korábbi körök eredményei mindkét esetben megmaradnak. Folytatás után az óra szünetben áll.</span>' +
        '<button class="gomb fo" data-akcio="felretettFolytat" data-ertek="' + esc(x.id) + '" data-mod="megtart">Megtartjuk – onnan megy tovább</button>' +
        '<button class="gomb vesz" data-akcio="felretettFolytat" data-ertek="' + esc(x.id) + '" data-mod="elolrol">Elölről – a ' + x.kor + '. kör újraindul</button>' +
        '<button class="gomb vilagos" style="min-height:40px" data-akcio="felreMegse">Mégse</button>';
      else h += '<div class="racs2"><button class="gomb fo" style="min-height:40px" data-akcio="felretettFolytat" data-ertek="' + esc(x.id) + '"' + (A.kuld ? ' disabled' : '') + '>Folytatás</button>' +
        '<button class="gomb vilagos" style="min-height:40px;color:var(--hiba)" data-akcio="felretettTorol" data-ertek="' + esc(x.id) + '">Törlés</button></div>';
      h += '</div>';
    });
    return h + '<button class="gomb masod" data-akcio="felretettBe">Elrejtés</button></div>';
  }
  // a felajánlott név: a verseny neve + a mai dátum (pl. „Családi kupa – nov. 13.”)
  function felreNev() {
    var d = new Date(most()), ho = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
    return (cfg().nev || 'Verseny') + ' – ' + ho[d.getMonth()] + ' ' + d.getDate() + '.';
  }
  // név bekérése és félretétel; azonos névnél rákérdez a felülírásra. Ígéret: a mentett név, vagy null, ha megszakították.
  function felreteszKuld(kerdes) {
    var n = prompt(kerdes, felreNev());
    if (n === null) return Promise.resolve(null);
    n = n.trim();
    if (!n) { A.uzenet = { tipus: 'hiba', szoveg: 'Adj nevet a félretett versenynek.' }; return Promise.resolve(null); }
    var ment = function (felulir) {
      return kuld({ action: 'felretesz', pin: A.pin, nev: n, felulir: felulir }).then(function (v) {
        if (v.letezik) return confirm('Már van „' + n + '” nevű félretett verseny. Felülírod?') ? ment(true) : null;
        A.felretett = null; A.felreValaszt = null; A.kodok = null; A.javit = null; A.urlap = null; A.adminKor = null; A.utolsoFazis = {};
        return v.nev;
      });
    };
    return ment(false);
  }

  // Admin: Korábbi versenyek (a lezárt versenyek mentett végeredménye)
  function korabbiHtml() {
    var h = '<div class="sotet"><span class="kicsi">Korábbi versenyek' + sg('korabbi') + '</span>';
    if (!A.archiv) return h + '<button class="gomb masod" data-akcio="archiv">Megjelenítés</button></div>';
    if (!A.archiv.length) h += '<span class="halv" style="font-size:14px">Még nincs lezárt verseny.</span>';
    A.archiv.forEach(function (x) {
      h += '<div class="kartya" style="gap:6px"><b>' + esc(x.nev) + '</b><span class="tagok">' + esc(x.datum) + '</span><div class="racs3">' +
        '<a class="gomb vilagos" style="min-height:40px" href="' + esc(megosztLink(x.id)) + '" target="_blank" rel="noopener">Megnyitás</a>' +
        '<button class="gomb vilagos" style="min-height:40px" data-akcio="linkMasol" data-ertek="' + esc(x.id) + '">Link másolása</button>' +
        '<button class="gomb vilagos" style="min-height:40px;color:var(--hiba)" data-akcio="archivTorol" data-ertek="' + esc(x.id) + '">Törlés</button></div></div>';
    });
    return h + '<button class="gomb masod" data-akcio="archivBe">Elrejtés</button></div>';
  }
  // Megosztott link (?e=…): egy korábbi verseny végeredménye, csak olvasható
  function eredmenyHtml() {
    if (A.eredmenyHiba) return '<div class="uzenet hiba">' + esc(A.eredmenyHiba) + '</div>';
    var E = A.eredmeny;
    if (!E) return '<div class="betolt">Betöltés…</div>';
    var h = '<div class="fej"><div class="logo">' + esc(String(E.nev).toUpperCase()) + '</div><span class="cimke arany">VÉGEREDMÉNY</span></div><span class="kicsi" style="text-transform:none">' + esc(E.datum) + '</span>';
    (E.tablak || []).forEach(function (t, ti) {
      h += '<h2>' + esc(t.cim) + '</h2><div class="tabla"><table class="etabla"><tr>' + t.fej.map(function (f, i) { return '<th' + ((t.jobb || []).indexOf(i) >= 0 ? ' class="j"' : '') + '>' + esc(f) + '</th>'; }).join('') + '</tr>' +
        t.sorok.map(function (s) { return '<tr' + (ti === 0 && /^[123]\.$/.test(s[0]) ? ' class="dob"' : '') + '>' + s.map(function (x, i) { return '<td' + ((t.jobb || []).indexOf(i) >= 0 ? ' class="j"' : '') + '>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    });
    if (E.stat && E.stat.length) h += '<h2>Statisztika</h2><div class="sotet">' + E.stat.map(function (s) { return '<span style="font-size:14px"><b>' + esc(s[0]) + ':</b> ' + esc(s[1]) + '</span>'; }).join('') + '</div>';
    return h;
  }

  // =========================================================
  // Admin: Idő és befejezés (futó verseny közben)
  // =========================================================
  function idoT() { return A.T = A.T || { be: {}, ora: '', mulva: '', elhagy: 0, valt: null }; }
  function korJatek(k) { return k.tipus === 'egyszerre' ? k.jatek : (k.meccsek[0] || {}).jatek; }
  // kieséses / csoportkörös játék köre: ezt nem lehet elhagyni (a meccseit az Admin dönti el)
  function formatKorE(k) { return !!L.agrajzFor(cfg(), korJatek(k)) && k.tipus !== 'egyszerre'; }
  function jovoKorok() { var c = cfg(); return c.menetrend.slice(c.kor); }
  function elhagyhato() { return jovoKorok().filter(function (k) { return !formatKorE(k); }).length; }
  function valtErtek() { var T = idoT(); return T.valt == null ? Number(cfg().beallit.valtasPerc) || 0 : T.valt; }
  // perc : mp mezőpár; a beírt érték az A.T.be[kulcs]-ban él, amíg nincs elmentve
  function ppmm(kulcs, alapPerc) {
    var b = idoT().be[kulcs] || {}, amp = alapPerc == null ? null : Math.round(alapPerc * 60);
    var p = b.p != null ? b.p : amp == null ? '' : Math.floor(amp / 60), m = b.m != null ? b.m : amp == null ? '' : amp % 60;
    return '<div class="idopar"><input class="mezo" inputmode="numeric" aria-label="perc" placeholder="perc" data-ido="' + esc(kulcs) + '|p" value="' + esc(p) + '"><b>:</b>' +
      '<input class="mezo" inputmode="numeric" aria-label="másodperc" placeholder="mp" data-ido="' + esc(kulcs) + '|m" value="' + esc(m) + '"></div>';
  }
  // a mezőpár értéke másodpercben (null, ha üres vagy hibás)
  function ppmmMp(kulcs, alapPerc) {
    var b = idoT().be[kulcs] || {}, amp = alapPerc == null ? null : Math.round(alapPerc * 60);
    if (b.p == null && b.m == null && amp == null) return null;
    var p = b.p != null ? b.p : amp == null ? 0 : Math.floor(amp / 60), m = b.m != null ? b.m : amp == null ? 0 : amp % 60;
    if (String(p).trim() === '' && String(m).trim() === '') return null;
    p = String(p).trim() === '' ? 0 : Number(p); m = String(m).trim() === '' ? 0 : Number(m);
    return isNaN(p) || isNaN(m) || p < 0 || m < 0 ? null : Math.round(p * 60 + m);
  }
  // a hátralévő körök fajtái: állomás- (és kieséses) körök közösen, a „mindenki egyszerre” játékok fordulói játékonként
  function korFajtak() {
    var l = [], volt = {};
    jovoKorok().forEach(function (k) {
      var kulcs = k.tipus === 'egyszerre' ? 'j:' + k.jatek : 'allomas';
      if (volt[kulcs]) { volt[kulcs].db++; return; }
      l.push(volt[kulcs] = { kulcs: kulcs, perc: k.perc, db: 1, nev: k.tipus === 'egyszerre' ? ((jatek(k.jatek) || {}).nev || k.jatek) + ' fordulói' : 'Körök' });
    });
    return l;
  }
  // „Befejezés időre”: a hátralévő körök arányosan rövidülnek vagy nyúlnak, hogy a megadott időre vége legyen
  function idoTerv() {
    var T = idoT(), jovo = jovoKorok(), cel = null;
    if (String(T.mulva).trim() !== '' && Number(T.mulva) > 0) cel = Number(T.mulva) * 60000;
    else if (/^\d\d?:\d\d$/.test(T.ora)) { var d = new Date(), r = T.ora.split(':'); d.setHours(Number(r[0]), Number(r[1]), 0, 0); cel = d.getTime() - Date.now(); if (cel <= 0) cel += 86400000; }
    if (cel == null || !jovo.length) return null;
    var o = oraAllapot(), mostH = o ? Math.max(0, o.h) : 0, valt = valtErtek() * 60000;
    var szamol = function (lista) {
      var ossz = lista.reduce(function (s, k) { return s + k.perc * 60000; }, 0), jatszo = cel - mostH - lista.length * valt, f = ossz > 0 ? jatszo / ossz : 0, uj = {}, ok = lista.length > 0;
      lista.forEach(function (k) {
        var kulcs = k.tipus === 'egyszerre' ? 'j:' + k.jatek : 'allomas';
        if (uj[kulcs] != null) return;
        uj[kulcs] = Math.floor(k.perc * 60 * f / 5) * 5;   // 5 másodpercre lefelé
        if (uj[kulcs] < (kulcs === 'allomas' ? 60 : 10) || uj[kulcs] > (kulcs === 'allomas' ? 7200 : 3600)) ok = false;
      });
      return { uj: uj, ok: ok };
    };
    var t = szamol(jovo), ki = { cel: cel, mostH: mostH, uj: t.uj, ok: t.ok, elhagy: 0 };
    if (!t.ok) {
      // nem fér bele (egy kör legalább 1 perc, egy forduló legalább 10 mp): hány kört kellene elhagyni a végéről?
      var lista = jovo.slice(), n = 0;
      for (var i = lista.length - 1; i >= 0; i--) {
        if (formatKorE(lista[i])) continue;
        lista.splice(i, 1); n++;
        if (lista.length && szamol(lista).ok) { ki.elhagy = n; break; }
      }
    }
    return ki;
  }
  function mpKi(mp) { return Math.floor(mp / 60) + ':' + (mp % 60 < 10 ? '0' : '') + mp % 60; }
  function idoPanelHtml() {
    var c = cfg(), T = idoT(), ido2 = idoMeresE(c.beallit), jovo = jovoKorok(), eh = elhagyhato(), h = '';
    h += '<div class="sotet"><div class="sor"><span class="kicsi">Idő és befejezés' + sg('ido_panel') + '</span><button class="gomb masod" data-akcio="idoPanel">' + (A.idoNyitva ? 'Bezár' : 'Megnyit') + '</button></div>';
    if (!A.idoNyitva) return h + '</div>';
    h += '<div class="sor"><span style="font-weight:600">Időmérés (visszaszámláló óra)' + sg('ido_kapcs') + '</span><button class="gomb ' + (ido2 ? 'fo' : 'masod') + '" data-akcio="idoKapcs">' + (ido2 ? 'Be' : 'Ki') + '</button></div>';
    h += korVegeValaszto(c.beallit, 't');
    var tbP = c.kor ? L.tempoBlokk(c) : null;
    if (tbP) return h + tempoPanelHtml(tbP, ido2) + '</div>';
    if (ido2 && c.kor) {
      h += '<span class="kicsi">A mostani kör ideje' + sg('ido_most') + '</span><div class="racs2"><button class="gomb masod" data-akcio="idoDelta" data-ertek="-60">− 1 perc</button><button class="gomb masod" data-akcio="idoDelta" data-ertek="60">+ 1 perc</button></div>' +
        '<div class="idosor">' + ppmm('most', null) + '<button class="gomb fo" data-akcio="idoMost">Beállít</button></div>' +
        '<span style="font-size:13px;color:var(--szoveg2)">Ennyi legyen hátra (perc : mp). A lejárt vagy lezárt kört újra megnyitja.</span>';
    }
    // 9. rész: A kör újrakezdése (körös rész; saját tempós résznél ez az ág nem fut le)
    if (c.kor) h += '<div data-uj9="1" style="display:contents"><span class="kicsi">A kör újrakezdése' + sg('kor_ujra') + '</span><button class="gomb vesz" data-akcio="korUjra">A ' + c.kor + '. kör újrakezdése</button>' +
      '<span style="font-size:13px;color:var(--szoveg2)">A mostani kör beírt eredményei törlődnek, a kör a teljes idővel újraindul. A korábbi körök eredményei maradnak.</span></div>';
    if (ido2 && jovo.length) {
      h += '<span class="kicsi">A hátralévő körök hossza (' + jovo.length + ' kör)' + sg('ido_korok') + '</span>';
      korFajtak().forEach(function (f) {
        h += '<div class="idosor" style="grid-template-columns:minmax(0,1fr) 150px"><span style="font-size:14px">' + esc(f.nev) + ' (' + f.db + ')</span>' + ppmm('k:' + f.kulcs, f.perc) + '</div>';
      });
      h += '<button class="gomb fo" data-akcio="idoKorok">Körhossz mentése</button>';
      h += '<span class="kicsi">Befejezés időre' + sg('ido_vege') + '</span><div class="racs2"><label class="mezocim" style="color:var(--halvany)">EKKORRA LEGYEN VÉGE<input class="mezo" type="time" data-ido="ora" value="' + esc(T.ora) + '"></label>' +
        '<label class="mezocim" style="color:var(--halvany)">VAGY ENNYI PERC MÚLVA<input class="mezo" inputmode="numeric" data-ido="mulva" value="' + esc(T.mulva) + '"></label></div>' +
        '<span class="kicsi">Váltás a körök között (perc)' + sg('ido_valt') + '</span>' + lepteto('ido', 'valt', valtErtek(), 0, 15, true);
      var t = idoTerv();
      if (t) {
        var veg = new Date(Date.now() + t.cel), sorok = korFajtak().map(function (f) { return f.nev + ': ' + (t.uj[f.kulcs] > 0 ? mpKi(t.uj[f.kulcs]) : '–'); });
        h += '<div class="uzenet ' + (t.ok ? 'info' : 'hiba') + '">Vége: ' + (veg.getHours() < 10 ? '0' : '') + veg.getHours() + ':' + (veg.getMinutes() < 10 ? '0' : '') + veg.getMinutes() + ' · hátra ' + jovo.length + ' kör' +
          (t.mostH > 0 ? ' (a mostaniból még ' + ido(t.mostH) + ')' : '') + '<br>' + esc(sorok.join(' · ')) +
          (t.ok ? '' : '<br><b>Így nem fér bele' + (t.cel <= t.mostH ? ': a mostani körből is több van hátra – előbb azt rövidítsd (fent).' : t.elhagy ? ': hagyj el legalább ' + t.elhagy + ' kört a végéről, vagy adj több időt.' : ' – adj több időt' + (eh ? ', vagy hagyj el köröket.' : '.')) + '</b>') + '</div>';
      }
      h += '<button class="gomb fo" data-akcio="idoTervMent"' + (t && t.ok ? '' : ' disabled') + '>Alkalmaz</button>';
    }
    if (c.kor && jovo.length) {
      h += '<span class="kicsi">Körök elhagyása a végéről' + sg('ido_elhagy') + '</span>';
      if (eh) h += lepteto('ido', 'elhagy', Math.min(T.elhagy, eh), 0, eh, true) + '<button class="gomb vesz" data-akcio="elhagy"' + (Math.min(T.elhagy, eh) > 0 ? '' : ' disabled') + '>' + Math.min(T.elhagy, eh) + ' kör elhagyása</button>';
      if (jovo.length > eh) h += '<span style="font-size:13px;color:var(--szoveg2)">' + (jovo.length - eh) + ' kieséses / csoportkörös kör nem hagyható el: játsszátok le, vagy a kör indítása után a meccsre koppintva döntsd el (Admin döntés).</span>';
      if (eh) h += '<button class="gomb vesz" data-akcio="befejez">Verseny befejezése most</button><span style="font-size:13px;color:var(--szoveg2)">A mostani kör az utolsó, a hátralévő körök kimaradnak. A végeredmény a lejátszott meccsekből számolódik.' + sg('befejez') + '</span>';
    }
    return h + '</div>';
  }
  // „Kör vége” választó: hol = 'v' (Beállítás 2. lépés, a vázlatba ír) | 't' (Idő panel, azonnal ment)
  function korVegeValaszto(b, hol) {
    var mod = b.korVege === 'gombra' || b.korVege === 'magatol' ? b.korVege : 'ki', mp = hol === 't' && idoT().kv != null ? idoT().kv : Number(b.korVegeMp) || 15;
    var h = '<span class="kicsi">Kör vége – ha minden eredmény beérkezett' + sg('kor_vege') + '</span><div class="chipek">' + [['ki', 'Ki'], ['gombra', 'Gombra'], ['magatol', 'Magától']].map(function (o) {
      return '<button class="chip' + (mod === o[0] ? ' akt' : '') + '" data-akcio="' + (hol === 'v' ? 'vset" data-mezo="korVege' : 'korVegeSet') + '" data-ertek="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    h += '<span style="font-size:13px;color:var(--szoveg2)">' + { ki: 'Ki: megy tovább az óra, a következő kört az Admin indítja.', gombra: 'Gombra: az óra megáll, minden telefonon „A KÖR VÉGET ÉRT” látszik; a következő kört az Admin indítja.',
      magatol: 'Magától: a következő kör a beállított várakozás után magától indul. Nem indul hiányos körnél, szünetben és az utolsó kör után.' }[mod] + '</span>';
    if (mod === 'magatol') h += '<span class="kicsi">Várakozás a következő kör előtt (perc : mp)' + sg('kor_vege_mp') + '</span><div class="idosor"><div class="idopar"><input class="mezo" inputmode="numeric" aria-label="perc" data-kv="' + hol + '|p" value="' + Math.floor(mp / 60) + '"><b>:</b>' +
      '<input class="mezo" inputmode="numeric" aria-label="másodperc" data-kv="' + hol + '|m" value="' + mp % 60 + '"></div>' + (hol === 't' ? '<button class="gomb fo" data-akcio="korVegeMp">Beállít</button>' : '<span></span>') + '</div>';
    return h;
  }
  // Idő és befejezés saját tempós részben
  function tempoPanelHtml(tb, ido2) {
    var c = cfg(), stop = L.tempoStopE(c, most()), h = '';
    if (ido2) {
      h += '<span class="kicsi">A futó meccsek ideje' + sg('tempo_ido') + '</span><div class="racs2"><button class="gomb masod" data-akcio="idoDelta" data-ertek="-60">− 1 perc</button><button class="gomb masod" data-akcio="idoDelta" data-ertek="60">+ 1 perc</button></div>';
      h += '<span class="kicsi">A még el nem indult meccsek hossza (perc : mp)' + sg('tempo_hossz') + '</span><div class="idosor">' + ppmm('tempo', c.menetrend[tb.ig - 1].perc) + '<button class="gomb fo" data-akcio="tempoPerc">Beállít</button></div>';
    }
    h += '<span class="kicsi">Befejezés' + sg('tempo_vege') + '</span>';
    if (stop) h += '<div class="uzenet info">Új meccs már nem indul; a futó meccsek befejeződnek, a többi kimarad.</div><button class="gomb masod" data-akcio="tempoStop" data-ertek="0">Mégis folytatjuk</button>';
    else {
      if (c.tempoVege) { var d = new Date(c.tempoVege - A.offset); h += '<div class="uzenet info">Új meccs ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes() + '-ig indulhat.</div>'; }
      h += '<div class="idosor"><input class="mezo" inputmode="numeric" aria-label="perc múlva" placeholder="perc múlva" data-ido="tmulva" value="' + esc(idoT().tmulva || '') + '"><button class="gomb fo" data-akcio="tempoVege">Befejezés időre</button></div>' +
        (c.tempoVege ? '<button class="gomb masod" data-akcio="tempoVege" data-ertek="0">Időpont törlése</button>' : '') +
        '<button class="gomb vesz" data-akcio="tempoStop" data-ertek="1">Befejezés most</button><span style="font-size:13px;color:var(--szoveg2)">Befejezés: új meccs nem indul, a futók befejeződnek, a többi kimarad. Utána indítható a következő rész, vagy lezárható a verseny.</span>';
    }
    return h;
  }
  // a végéről K kör elhagyása: a lejátszott körök és az eredmények maradnak
  function elhagyMent(K, uzenet) {
    A.uzenet = { tipus: 'info', szoveg: 'A menetrend átalakul…' }; render(true);
    return lekeres().then(function () {
      var c = cfg(), V = { nev: c.nev, beallit: masol(c.beallit), jatekok: masol(c.jatekok), csapatok: masol(c.csapatok), formatum: masol(c.formatum || { tipus: 'kor' }) }, f;
      try { f = SR.folytatas(c, V, A.szerver.beirasok, { helye: 'vegen', ido: 2500, elhagy: K }); } catch (e) { f = { hiba: 'Hiba: ' + e.message }; }
      A.uzenet = null;
      if (!f.hiba && f.jelentes.hibak.length) f.hiba = f.jelentes.hibak[0];
      if (!f.hiba && !f.elhagyva) f.hiba = 'Nincs elhagyható kör.';
      if (f.hiba) { A.uzenet = { tipus: 'hiba', szoveg: f.hiba }; render(true); return; }
      return kuld({ action: 'modosit', pin: A.pin, vazlat: V, menetrend: f.menetrend, agrajzok: f.agrajzok, rovidit: f.rovidit })
        .then(function () { idoT().elhagy = 0; A.adminKor = null; siker(uzenet.replace('%', f.elhagyva)); return lekeres(); }).catch(function () {});
    });
  }

  // Futó verseny módosítása (nevek, játékok számai, játék törlése)
  function mmezo(cimke, ut, ertek, szamE, sk) {
    return '<label class="mezocim">' + (sk ? '<span class="sugo-cimsor">' + cimke + sg(sk) + '</span>' : cimke) + '<input class="mezo" data-mod="' + esc(ut) + '"' + (szamE ? ' inputmode="numeric"' : '') + ' value="' + esc(ertek == null ? '' : ertek) + '"></label>';
  }
  function modositHtml() {
    var M2 = A.M, V = A.V, K2 = L.egysegSzam(V.beallit), egyeni = Number(V.beallit.meret) === 1, h = '';
    h += '<div class="sor"><button class="gomb masod" data-akcio="modositBe">← Mégse</button><span class="kicsi">' + (M2.ujra ? 'Újrakezdés' : 'Folytatás') + '</span></div>';
    h += '<h1>Módosítás' + sg('mod_mentes') + '</h1><div class="uzenet info">' + (M2.ujra ? 'Az eredmények törölve, a verseny az 1. körtől indul. A QR-kódok maradnak.' :
      'Az eredmények megmaradnak, a verseny folytatódik. Játékos cseréjénél csak írd át a nevét.') + '</div>';
    h += mmezo('A VERSENY NEVE', 'nev', V.nev, false, 'verseny_nev');
    h += '<div class="kicsi">Játékok' + sg('mod_jatekok|jatek_lista|uj_jatek') + '</div><span style="font-size:13px;color:var(--szoveg2)">Új játék, több kör („hányszor”), pályák, szabályok – minden állítható. A lejátszott és a folyamatban lévő kör marad, a hátralévő köröket a program állítja össze.</span>';
    h += jatekListaHtml(V, K2);
    if (L.bajnoksagE(V) && !A.szerkJatek) h += formatumHtml();
    if (!A.szerkJatek) {
      h += '<div class="kicsi">Az új körök helye (új játék, több kör)' + sg('helye') + '</div><div class="chipek">' +
        [['most', 'Most következnek'], ['vegen', 'A végén']].map(function (o) { return '<button class="chip' + (M2.helye === o[0] ? ' akt' : '') + '" data-akcio="helye" data-ertek="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    }
    h += '<div class="kicsi">' + (egyeni ? 'Játékosok' : 'Csapatok') + sg(egyeni ? 'jatekosnevek|kiszall|uj_resztvevo' : 'nevek|kiszall|uj_resztvevo|tag_pm') + '</div><span style="font-size:13px;color:var(--szoveg2)">Beszállás és kiszállás menet közben is: az új ' + (egyeni ? 'játékos' : 'csapat') + ' új QR-kódot kap, a többieké marad. A kiszálló eredményei megmaradnak, új meccse nem lesz.</span>';
    var kiGomb = function (c, t) { return '<button class="gomb ' + (c.ki ? 'vilagos' : 'vesz') + '" style="min-height:44px" data-akcio="modKi" data-ertek="' + t + '">' + (c.ki ? 'Visszavesz' : 'Kiszáll') + '</button>'; };
    if (egyeni) {
      h += '<div class="kartya">';
      V.csapatok.forEach(function (c, t) {
        h += '<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center"><input class="mezo" aria-label="' + (t + 1) + '. játékos" placeholder="Új játékos neve" data-mod="c.' + t + '.egyeni" value="' + esc(c.nev) + '" maxlength="30"' + (c.ki ? ' style="text-decoration:line-through;opacity:.6"' : '') + '>' + kiGomb(c, t) + '</div>';
      });
      h += '</div><button class="gomb masod" data-akcio="modUj" style="border-style:dashed;color:var(--arany);border-color:var(--arany)">+ Új játékos</button>';
    } else {
      V.csapatok.forEach(function (c, t) {
        h += '<div class="kartya csapatkartya"' + (c.ki ? ' style="opacity:.6"' : '') + '><div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end"><label class="mezocim">' + (t + 1) + '. CSAPAT NEVE' + (c.ki ? ' · KISZÁLLT' : '') + '<input class="mezo" data-mod="c.' + t + '.nev" value="' + esc(c.nev) + '" maxlength="30"></label>' + kiGomb(c, t) + '</div><div class="' + (K2 > 1 ? 'racs2' : '') + '">';
        c.egysegek.forEach(function (e, k) {
          h += '<div class="parblokk">';
          if (K2 > 1) h += '<label class="mezocim">' + (k + 1) + '. ' + egysegSzo(V.beallit).toUpperCase() + ' NEVE<input class="mezo" data-mod="c.' + t + '.e' + k + '.nev" value="' + esc(e.nev) + '" maxlength="30"></label>';
          e.tagok.forEach(function (tg, i) { h += '<input class="mezo" aria-label="' + (i + 1) + '. tag" data-mod="c.' + t + '.e' + k + '.t' + i + '" value="' + esc(tg) + '" maxlength="40">'; });
          h += '<div class="racs2"><button class="gomb vilagos" style="min-height:40px" data-akcio="modTag" data-ertek="' + t + '|' + k + '|1"' + (e.tagok.length >= 8 ? ' disabled' : '') + '>+ tag</button><button class="gomb vilagos" style="min-height:40px" data-akcio="modTag" data-ertek="' + t + '|' + k + '|-1"' + (e.tagok.length <= 1 ? ' disabled' : '') + '>− tag</button></div>';
          h += '</div>';
        });
        h += '</div></div>';
      });
      h += '<button class="gomb masod" data-akcio="modUj" style="border-style:dashed;color:var(--arany);border-color:var(--arany)">+ Új csapat</button>';
    }
    h += '<div class="racs2"><button class="gomb masod" data-akcio="modositBe">Mégse</button><button class="gomb fo" data-akcio="modositMent"' + (A.kuld || A.szerkJatek ? ' disabled' : '') + '>Mentés</button></div>';
    if (A.szerkJatek) h += '<span style="font-size:13px;color:var(--szoveg2);text-align:center">Mentés előtt zárd le a játék szerkesztését (Kész).</span>';
    if (M2.ujra) h += '<div class="sotet"><span style="font-size:13px;color:var(--szoveg2)">Létszám is változik? Ehhez új sorsolás és új QR-kódok kellenek.' + sg('teljes_ujra') + '</span>' +
      '<button class="gomb vesz" data-akcio="teljesUjra">Teljes újrabeállítás (új sorsolás)</button></div>';
    return h;
  }
  function modNyit(ujra) {
    var c = cfg();
    // a vázlat az A.V-be kerül, így a beállítás játékszerkesztője változatlanul használható
    A.M = { ujra: ujra, helye: 'vegen' };
    A.V = { nev: c.nev, sablonId: c.sablonId, beallit: masol(c.beallit), jatekok: masol(c.jatekok), csapatok: masol(c.csapatok), formatum: masol(c.formatum || { tipus: 'kor' }) };
    A.szerkJatek = null; A.nezet = 'modosit'; A.javit = null; window.scrollTo(0, 0);
  }
  function modBeir(ut, el) {
    var r = ut.split('.'), V = A.V, v = el.value;
    if (r[0] === 'nev') { V.nev = v; return; }
    var c = V.csapatok[Number(r[1])];
    if (r[2] === 'egyeni') { c.nev = v; c.egysegek[0].tagok[0] = v; return; }
    if (r[2] === 'nev') { c.nev = v; return; }
    var e = c.egysegek[Number(r[2].slice(1))];
    if (r[3] === 'nev') e.nev = v; else e.tagok[Number(r[3].slice(1))] = v;
  }
  function veszelyHtml() {
    return '<div class="sotet" style="border:1px dashed var(--piros)"><span class="kicsi" style="color:var(--hiba-vil)">Veszélyes zóna' + sg('minden_torles|kilepes') + '</span>' +
      '<span style="font-size:13px;color:var(--szoveg2)">Minden törlése: csapatok, menetrend, eredmények, kódok (a mentett sablonok megmaradnak). Teszt után ezzel indulsz tiszta lappal.</span>' +
      '<button class="gomb vesz" data-akcio="torles">Minden törlése</button><button class="gomb masod" data-akcio="kilep">Kilépés az admin módból</button></div>';
  }
  function qrRajzol() {
    if (!window.QRCode) return;
    A.kodok.forEach(function (k, i) {
      var el = document.getElementById('qr-' + i);
      if (el && !el.firstChild) new window.QRCode(el, { text: location.origin + location.pathname + '?k=' + encodeURIComponent(k.kod), width: 130, height: 130, correctLevel: window.QRCode.CorrectLevel.M });
    });
  }

  // =========================================================
  // Súgó: alsó panel („?”) és a teljes Súgó oldal (szövegek: sugo.js)
  // =========================================================
  function sugoTetelHtml(cim, sz, bezar) {
    return '<div class="sugo-tetel"><div class="sor"><b>' + esc(cim) + '</b>' + (bezar ? '<button class="sugo-x" data-akcio="sugoZar" aria-label="Bezárás">✕</button>' : '') + '</div><span>' + esc(sz) + '</span></div>';
  }
  function sugoPanelHtml() {
    if (!A.sugo || !SG || !A.admin) return '';
    var t = A.sugo.split('|').filter(function (k) { return SG.T[k]; });
    if (!t.length) return '';
    return '<div class="sugo-hatter" data-akcio="sugoZar"></div><div class="sugo-panel" role="dialog" aria-modal="true" aria-label="Súgó"><div class="sugo-fogo"></div>' +
      t.map(function (k, i) { return sugoTetelHtml(SG.T[k].cim, SG.T[k].sz, i === 0); }).join('') + '</div>';
  }
  function sugoOldalHtml() {
    var h = '<div class="sor"><button class="gomb masod" data-akcio="sugoVissza">← Vissza</button><span class="kicsi">Admin</span></div><h1>Súgó</h1>';
    h += '<div class="sotet"><div class="sor"><span style="font-weight:600">„?” a mezők mellett</span><button class="gomb ' + (A.sugoBe ? 'fo' : 'masod') + '" data-akcio="sugoKapcs">' + (A.sugoBe ? 'Be' : 'Ki') + '</button></div>' +
      '<span style="font-size:13px;color:var(--szoveg2)">' + esc(SG.T.sugo_be.sz) + ' A beállítás ezen a telefonon marad meg.</span></div>';
    SG.CSOPORTOK.forEach(function (cs) {
      h += '<h2>' + esc(cs[0]) + '</h2><div class="kartya sugo-lista">' + cs[1].map(function (t) { return sugoTetelHtml(t[1], t[2], false); }).join('') + '</div>';
    });
    return h;
  }

  // =========================================================
  // Egyjátékos bajnokság: tabellák és ágrajz
  // =========================================================
  function bajnoksagHtml() {
    var c = cfg(), a = L.bajnoksagAllas(c, A.szerver.beirasok), fulek = [], h = '';
    a.tabellak.forEach(function (t, i) { fulek.push(['t' + i, L.agrajzFor(c) ? t.nev.replace(' csoport', ' csop.') : 'Tabella']); });
    if (a.agrajz) fulek.push(['ag', 'Ágrajz']);
    if (!fulek.some(function (f) { return f[0] === A.allasFul; })) A.allasFul = a.agrajz && (a.agrajz.csoportKesz || !a.agrajz.csoportos) ? 'ag' : fulek[0][0];
    if (fulek.length > 1) h += '<div class="fulek" style="overflow-x:auto">' + fulek.map(function (f) { return '<button data-akcio="allasFul" data-ertek="' + f[0] + '" class="' + (A.allasFul === f[0] ? 'akt' : '') + '">' + esc(f[1]) + '</button>'; }).join('') + '</div>';
    return h + bajnoksagFulHtml(c, a);
  }
  function bajnoksagFulHtml(c, a) {
    var h = '';
    if (A.allasFul === 'ag') return h + agrajzHtml(a.agrajz);
    var t = a.tabellak[Number(A.allasFul.slice(1))], gr = 'grid-template-columns:22px minmax(0,1fr) 30px 58px 46px 42px';
    h += '<div class="tabla"><div class="tsor fej2" style="' + gr + '"><span>#</span><span>' + esc(t.nev.toUpperCase()) + '</span><span class="j">P</span><span class="j">GY-D-V</span><span class="j">KÜL</span><span class="j">SZ</span></div>';
    t.sorok.forEach(function (r, i) {
      var tov = t.tovabb && i < t.tovabb;
      h += '<div class="tsor" style="' + gr + (tov ? ';background:var(--ok-h);margin:0 -12px;padding-left:12px;padding-right:12px' : '') + '"><span class="hely">' + (i + 1) + '</span><span class="nev">' + esc(r.nev) +
        (r.tagok && Number(c.beallit.meret) > 1 ? '<small>' + esc(r.tagok) + '</small>' : '') + '</span><span class="j"><b>' + r.pont + '</b></span><span class="j">' + r.gy + '-' + r.d + '-' + r.v + '</span>' +
        '<span class="j">' + (r.kul > 0 ? '+' : '') + r.kul + '</span><span class="j" style="color:var(--szurke)">' + r.sz + '</span></div>';
    });
    h += '</div>';
    if (t.sorok.some(function (r) { return r.egymasEllen; })) h += '<div class="uzenet info">Holtversenyben az egymás elleni eredmény döntött.</div>';
    if (t.tovabb) h += '<span class="kicsi" style="text-transform:none;color:#8FD3A8">Zöld = továbbjutó helyen · ' + t.db + ' / ' + t.ossz + ' meccs kész</span>';
    h += '<span class="kicsi" style="text-transform:none">P = pont (3-1-0) · KÜL = pontkülönbség · SZ = szerzett pont · holtversenynél: egymás elleni, KÜL, SZ</span>';
    return h;
  }
  function agrajzHtml(ag) {
    var c = cfg(), h = '';
    if (ag.vegeredmeny.length) {
      h += '<div class="kartya" style="border:2px solid var(--arany)"><span class="kicsi">Végeredmény</span>';
      ag.vegeredmeny.forEach(function (v) { h += '<div class="sor"><span class="cim" style="font-size:' + (v.hely === 1 ? 22 : 17) + 'px">' + v.hely + '. ' + esc(L.oldalNev(c, v.oldal)) + '</span></div>'; });
      h += '</div>';
    }
    if (ag.csoportos && !ag.csoportKesz) h += '<div class="uzenet info">A párosítás a csoportkör végén dől el.</div>';
    if (!ag.szakaszok.length) return h;
    var nevek = ag.szakaszok.map(function (x) { return x.nev; });
    if (nevek.indexOf(A.agSzakasz) < 0) {
      var aktiv = ag.szakaszok.filter(function (x) { return x.tetelek.some(function (t) { return !t.bye && t.st.allapot !== 'ok'; }); })[0];
      A.agSzakasz = (aktiv || ag.szakaszok[ag.szakaszok.length - 1]).nev;
    }
    h += '<div class="chipek">' + nevek.map(function (n) { return '<button class="chip' + (n === A.agSzakasz ? ' akt' : '') + '" data-akcio="agSzakasz" data-ertek="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>';
    var sz = ag.szakaszok.filter(function (x) { return x.nev === A.agSzakasz; })[0];
    sz.tetelek.forEach(function (t) {
      if (t.bye) {
        h += '<div class="kartya" style="gap:6px"><div class="sor"><span class="kicsi">Erőnyerő</span><span class="cimke ok">✓ tovább</span></div><b>' + esc(L.oldalNev(c, t.oldal)) + '</b><span class="tagok" style="font-style:italic">ebben a körben nincs ellenfele</span></div>';
        return;
      }
      var m = t.m, st = t.st, gy = st.allapot === 'ok' ? (st.gyoztes === 'a' ? 0 : 1) : -1;
      h += '<div class="kartya" style="gap:6px' + (m.kor === c.kor && st.allapot !== 'ok' ? ';border:2px solid var(--arany)' : '') + '"><div class="sor"><span class="kicsi">' + esc(m.cimke + palyaSzoveg(m)) + ' · ' + m.kor + '. kör</span>' + allapotCimke(st, m) + '</div>';
      m.oldalak.forEach(function (o, i) {
        var d = i === 0 ? st.da : st.db;
        h += '<div class="sor" style="' + (gy === i ? 'font-weight:700' : gy >= 0 ? 'color:var(--szurke)' : '') + '"><span>' + esc(L.oldalNev(c, o)) + '</span><span>' + (d ? esc(adatSzoveg(m.jatek, d)) : '') + (gy === i ? ' ✓' : '') + '</span></div>';
      });
      h += '</div>';
    });
    return h;
  }

  // =========================================================
  // Admin: Beállítás (5 lépés)
  // =========================================================
  var LEPESEK = ['Sablon', 'Létszám', 'Játékok', 'Csapatok', 'Sorsolás'];
  function vazBetolt() {
    var c = cfg();
    if (c.jatekok && c.jatekok.length) { A.V = { nev: c.nev, sablonId: c.sablonId, beallit: masol(c.beallit), jatekok: masol(c.jatekok), csapatok: masol(c.csapatok), formatum: masol(c.formatum || { tipus: 'kor' }) }; if (!A.lepes || A.lepes === 1) A.lepes = 2; }
    else { A.V = null; A.lepes = 1; }
    vazMeretez(false);
  }
  function sablonBetolt(s, sajat) {
    A.V = { nev: s.nev || '', sablonId: sajat ? 'sajat' : s.id, beallit: masol(s.beallit), jatekok: masol(s.jatekok), csapatok: [], formatum: masol(s.formatum || { tipus: 'kor' }) };
    A.sorsolt = null; A.lepes = 2; A.sablonNev = null; vazMeretez(true);
  }
  // A csapatok szerkezetét a létszámhoz igazítja (nevek megmaradnak)
  // 13. rész: névmegőrző újraelosztás – a párok / egységek együtt maradnak; kevesebb csapatnál először az üres csapatok
  // esnek ki; a több nevet tartalmazó csapat / egység kapja a nagyobb létszámot; a fölösleg a csapaton belül az üres
  // helyekre kerül. Vissza: a kieső nevek listája („Név (Csapat)”) – ezekről a hívó megerősítést kér.
  function vazMeretez(ujra) {
    var V = A.V; if (!V) return [];
    var be = L.csapatBeosztas(V.beallit.jatekosok, V.beallit.meret, V.beallit.maradek); if (!be) return [];
    var K2 = L.egysegSzam(V.beallit), regi = V.csapatok || [];
    var aktualis = regi.map(function (c) { return (c.egysegek || []).reduce(function (s, e) { return s + (e.tagok || []).length; }, 0); });
    var egyezik = !ujra && regi.length === be.csapat && regi.every(function (c) { return (c.egysegek || []).length === K2; }) &&
      aktualis.slice().sort().join() === be.meretek.slice().sort().join();
    if (egyezik) return [];
    var vanNev = function (x) { return !!(x && String(x).trim()); };
    var tagLista = function (c) { var l = []; (c.egysegek || []).forEach(function (e) { (e.tagok || []).forEach(function (t) { l.push(t); }); }); return l; };
    var tagDb = function (c) { return tagLista(c).filter(vanNev).length; };
    var nevDb = function (c) { return tagDb(c) + (vanNev(c.nev) ? 1 : 0) + (c.egysegek || []).filter(function (e) { return vanNev(e.nev); }).length; };
    var csNev = function (c, i) { return vanNev(c.nev) ? String(c.nev).trim() : (i + 1) + '. csapat'; };
    var kiesik = [], idx = regi.map(function (c, i) { return i; }), marad = idx;
    if (regi.length > be.csapat) {
      // kevesebb csapat: először az üresek (hátulról), utána a legkevesebb nevet tartalmazók (hátulról)
      var ki = idx.slice().sort(function (a, b) { return (nevDb(regi[a]) - nevDb(regi[b])) || (b - a); }).slice(0, regi.length - be.csapat);
      marad = idx.filter(function (i) { return ki.indexOf(i) < 0; });
      ki.sort(function (a, b) { return a - b; }).forEach(function (i) { tagLista(regi[i]).filter(vanNev).forEach(function (n) { kiesik.push(n + ' (' + csNev(regi[i], i) + ')'); }); if (!tagDb(regi[i]) && vanNev(regi[i].nev)) kiesik.push('„' + String(regi[i].nev).trim() + '” csapat neve'); });
    }
    var lista = marad.map(function (i) { return { r: regi[i], i: i }; });
    while (lista.length < be.csapat) lista.push({ r: {}, i: regi.length + lista.length });
    // létszámok: a több taggal rendelkező csapat kapja a nagyobbat (egyenlőnél a sorrend marad)
    var meretek = be.meretek.slice().sort(function (a, b) { return b - a; }), meretOf = [];
    lista.map(function (x, i) { return i; }).sort(function (a, b) { return (tagDb(lista[b].r) - tagDb(lista[a].r)) || (a - b); }).forEach(function (ci, k) { meretOf[ci] = meretek[k]; });
    V.csapatok = lista.map(function (x, t) {
      var r = x.r, re = r.egysegek || [], us = L.eloszt(meretOf[t], K2), ue = [], k, keszlet = [];
      for (k = 0; k < K2; k++) ue.push({ nev: (re[k] || {}).nev || '', tagok: ((re[k] || {}).tagok || []).slice() });
      re.slice(K2).forEach(function (e) { (e.tagok || []).forEach(function (n) { if (vanNev(n)) keszlet.push(n); }); });   // megszűnő egység tagjai
      var usOf = [];
      ue.map(function (e, i) { return i; }).sort(function (a, b) { return (ue[b].tagok.filter(vanNev).length - ue[a].tagok.filter(vanNev).length) || (a - b); }).forEach(function (ei, i) { usOf[ei] = us[i]; });
      ue.forEach(function (e, i) {
        while (e.tagok.length > usOf[i]) {   // szűkül: előbb az üres helyek mennek, utána a hátsó név a csapat készletébe
          var ur = -1; for (var q = e.tagok.length - 1; q >= 0; q--) if (!vanNev(e.tagok[q])) { ur = q; break; }
          if (ur >= 0) e.tagok.splice(ur, 1); else keszlet.push(e.tagok.pop());
        }
        while (e.tagok.length < usOf[i]) e.tagok.push('');
      });
      // a készlet a csapat üres helyeire kerül; ami nem fér el, kiesik
      ue.forEach(function (e) { for (var q = 0; q < e.tagok.length && keszlet.length; q++) if (!vanNev(e.tagok[q])) e.tagok[q] = keszlet.shift(); });
      keszlet.forEach(function (n) { kiesik.push(n + ' (' + csNev(r, x.i) + ')'); });
      return { nev: r.nev || '', egysegek: ue };
    });
    A.sorsolt = null;
    return kiesik;
  }
  // 13. rész: létszám / csapatméret / maradék / bontás változtatása – ha nevek esnének ki, előbb megerősítés (Mégse = minden marad)
  function meretezBiztos(valtoztat) {
    var elotte = masol(A.V);
    valtoztat();
    var ki = vazMeretez(false);
    if (ki.length && !confirm('A változás miatt ' + (ki.length === 1 ? 'ez a név kiesik' : 'ez a ' + ki.length + ' név kiesik') + ' a beosztásból:\n\n' + ki.join('\n') + '\n\nMehet? (Mégse: minden marad a régiben.)')) { A.V = elotte; return false; }
    return true;
  }
  function vazMent() {
    var V = A.V;
    return kuld({ action: 'beallitas', pin: A.pin, vazlat: V }).then(function () { return lekeres(); });
  }

  function beallitasHtml() {
    if (!A.V && A.lepes !== 1) vazBetolt();
    var h = '<div class="lepesek">' + LEPESEK.map(function (n, i) {
      return '<button data-akcio="lepes" data-ertek="' + (i + 1) + '" class="' + (A.lepes === i + 1 ? 'akt' : A.lepes > i + 1 ? 'kesz' : '') + '"' + (!A.V && i > 0 ? ' disabled' : '') + '>' + (i + 1) + '. ' + n + '</button>';
    }).join('') + '</div>';
    if (A.lepes === 1) return h + lepes1();
    if (A.lepes === 2) return h + lepes2();
    if (A.lepes === 3) return h + lepes3();
    if (A.lepes === 4) return h + lepes4();
    return h + lepes5();
  }
  function tovabbGomb(cimke) {
    return '<div class="racs2"><button class="gomb masod" data-akcio="lepes" data-ertek="' + (A.lepes - 1) + '">← Vissza</button><button class="gomb fo" data-akcio="tovabb">' + (cimke || 'Tovább →') + '</button></div>' +
      sablonMentGomb();
  }
  // a „?” a gomb mellé kerül, a gomb maga változatlan
  function sablonMentGomb() {
    var g = '<button class="gomb masod" data-akcio="sablonMent">Mentés saját sablonként</button>', s = sg('sablon_ment');
    return s ? '<div class="sugo-gombsor">' + g + s + '</div>' : g;
  }

  function lepes1() {
    var h = '<h1>Miből induljunk?' + (A.V ? sg('folytatas') : '') + '</h1>';
    if (A.V) h += '<button class="opcio akt" data-akcio="lepes" data-ertek="2"><span class="cim" style="font-size:18px">Folytatás: ' + esc(A.V.nev || 'mentett beállítás') + '</span><span class="kicsi">Az eddig beállítottak megmaradnak</span></button>';
    h += '<div class="kicsi">Beépített sablonok' + sg('beepitett') + '</div>';
    SB.LISTA.forEach(function (s) {
      if (s.rejtett) return;   // 13. rész: a Karácsonyi Kupa nem látszik – a felállást a program a beállításokból ismeri fel
      h += '<button class="opcio" data-akcio="sablon" data-ertek="' + s.id + '"><span class="cim" style="font-size:18px">' + esc(s.nev) + '</span><span class="kicsi" style="text-transform:none;font-weight:500">' + esc(s.leiras) + '</span></button>';
    });
    h += '<div class="kicsi">Saját sablonok' + sg('sajat') + '</div>';
    if (A.sablonok === null) { h += '<span class="halv">Betöltés…</span>'; sablonokLeker(); }
    else if (!A.sablonok.length) h += '<span class="halv" style="font-size:14px">Még nincs. A 2–5. lépésben bármely beállítást elmentheted sablonként.</span>';
    else A.sablonok.forEach(function (s, i) {
      h += '<div class="racs2" style="grid-template-columns:minmax(0,1fr) auto auto"><button class="opcio" data-akcio="sajatSablon" data-ertek="' + i + '"><span class="cim" style="font-size:18px">' + esc(s.nev) + '</span><span class="kicsi" style="text-transform:none;font-weight:500">' +
        esc(s.adat.jatekok.map(function (j) { return j.nev; }).join(', ')) + '</span></button><button class="gomb masod" data-akcio="sablonSzerk" data-ertek="' + i + '">Szerkesztés</button><button class="gomb vesz" data-akcio="sablonTorol" data-ertek="' + i + '" aria-label="Sablon törlése">Törlés</button></div>';
    });
    return h;
  }
  function sablonokLeker() {
    if (A._sabLek) return; A._sabLek = true;
    fetch(API + '?action=sablonok').then(function (r) { return r.json(); }).then(function (v) { A.sablonok = v.ok ? v.sablonok : []; A._sabLek = false; render(true); })
      .catch(function () { A.sablonok = []; A._sabLek = false; render(true); });
  }

  // Minden csapat ÉS minden egység (pár, hármas) egyforma-e – egyéninél mindig igen
  function egyformaE(V) {
    var be = L.csapatBeosztas(V.beallit.jatekosok, V.beallit.meret, V.beallit.maradek);
    if (!be) return false;
    var K2 = L.egysegSzam(V.beallit), us = [];
    be.meretek.forEach(function (m) { us = us.concat(L.eloszt(m, K2)); });
    var egy = function (l) { return l.every(function (x) { return x === l[0]; }); };
    return egy(be.meretek) && egy(us);
  }
  // „Mindenki mindenki ellen”: hány meccs jut egy résztvevőre (a csapattárs nem lehet ellenfél)
  function mindenkiSzam(V, j) {
    var db = csapatDb(V);
    if (!db) return 1;
    var K2 = L.egysegSzam(V.beallit);
    return Math.max(1, L.hatekonySzint(j, K2) === 'csapat' ? db - 1 : (db - 1) * K2);
  }
  // Aktív csapatok (játékosok) száma: a tényleges lista (menet közben is), különben a létszámból
  function csapatDb(V) {
    if (V.csapatok && V.csapatok.length) return V.csapatok.filter(function (c) { return !c.ki; }).length;
    var be = L.csapatBeosztas(V.beallit.jatekosok, V.beallit.meret, V.beallit.maradek);
    return be ? be.csapat : 0;
  }

  function lepes2() {
    var V = A.V, b = V.beallit, n = Number(b.jatekosok), h = '<h1>Létszám és csapatok</h1>';
    h += '<label class="mezocim" style="color:var(--halvany)"><span class="sugo-cimsor">A VERSENY NEVE' + sg('verseny_nev') + '</span><input class="mezo" data-v="nev" value="' + esc(V.nev) + '" maxlength="40" placeholder="pl. Karácsonyi Kupa"></label>';
    h += '<div class="sotet"><span class="kicsi">Hány játékos van?' + sg('jatekosok') + '</span>' + lepteto('v', 'jatekosok', n, L.MIN_JATEKOS, L.MAX_JATEKOS) + '<span class="halv" style="font-size:13px;text-align:center">2–48 fő</span></div>';
    h += '<div class="kicsi">Csapatméret' + sg('meret') + '</div><div class="chipek">';
    for (var m = 1; m <= 7; m++) h += '<button class="chip' + (Number(b.meret) === m ? ' akt' : '') + '" data-akcio="vset" data-mezo="meret" data-ertek="' + m + '"' + (m === 1 && n > L.MAX_EGYENI ? ' disabled' : '') + '>' + (m === 1 ? 'Egyéni' : m + ' fő') + '</button>';
    h += '</div>';
    if (Number(b.meret) === 1 && n > L.MAX_EGYENI) h += '<div class="uzenet hiba">Egyéni versenyhez legfeljebb 15 fő lehet.</div>';
    var vv = L.valtozatok(n, b.meret);
    if (Number(b.meret) > 1) {
      if (!vv.kisebb && !vv.nagyobb) h += '<div class="uzenet hiba">Ebből a létszámból nem jön ki legalább 2 csapat.</div>';
      else if (vv.egyforma) h += '<div class="uzenet info">' + vv.kisebb.csapat + ' csapat × ' + b.meret + ' fő – nincs maradék.</div>';
      else {
        var leir = function (x) { if (!x) return 'nem lehetséges'; var db = {}; x.meretek.forEach(function (s) { db[s] = (db[s] || 0) + 1; }); return Object.keys(db).sort(function (a, c) { return c - a; }).map(function (s) { return db[s] + ' × ' + s + ' fő'; }).join('<br>'); };
        h += '<div class="kicsi">A maradék ' + (n % b.meret) + ' fő – válassz' + sg('maradek') + '</div><div class="racs2">';
        [['kisebb', 'KISEBB CSAPATOK', vv.kisebb], ['nagyobb', 'NAGYOBB CSAPATOK', vv.nagyobb]].forEach(function (o) {
          h += '<button class="opcio' + (b.maradek === o[0] ? ' akt' : '') + '" data-akcio="vset" data-mezo="maradek" data-ertek="' + o[0] + '"' + (o[2] ? '' : ' disabled') + '><span class="kicsi">' + o[1] + '</span><span class="cim" style="font-size:24px">' + (o[2] ? o[2].csapat + ' csapat' : '–') + '</span><span style="font-size:13px">' + leir(o[2]) + '</span></button>';
        });
        h += '</div>';
      }
      var bontasok = [[1, 'Egyben']];
      if (Math.floor(b.meret / 2) >= 2) bontasok.push([2, 'Párokban']);
      if (Math.floor(b.meret / 3) >= 2) bontasok.push([3, 'Hármasokban']);
      if (!bontasok.some(function (x) { return x[0] === Number(b.bontas); })) b.bontas = 1;
      if (bontasok.length > 1) {
        h += '<div class="kicsi">Hogyan játszik a csapat?' + sg('bontas') + '</div><div class="chipek">' + bontasok.map(function (x) {
          return '<button class="chip' + (Number(b.bontas) === x[0] ? ' akt' : '') + '" data-akcio="vset" data-mezo="bontas" data-ertek="' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>';
        if (Number(b.bontas) > 1) h += '<span style="font-size:13px;color:var(--szoveg2)">A csapat ' + L.egysegSzam(b) + ' ' + (Number(b.bontas) === 2 ? 'párra' : 'hármasra') + ' bomlik, külön ranglistával. A maradék tag a meglévő egységeket bővíti.</span>';
      }
    }
    if (Number(b.meret) === 1) {
      // egyéni verseny: hogyan adódnak össze a játékok
      h += '<div class="kicsi">Összesítés' + sg('osszesites') + '</div>';
      [['pont', 'Pontok', 'Minden játék helyezése pontot ér (1. hely = a játéknál megadott pont, utolsó = 0). A több pont nyer.'], ['helyezes', 'Helyezési számok', 'A játékokban elért helyezések összeadódnak. A kisebb összeg nyer.']].forEach(function (o) {
        h += '<button class="opcio' + ((b.osszesites === 'helyezes' ? 'helyezes' : 'pont') === o[0] ? ' akt' : '') + '" data-akcio="vset" data-mezo="osszesites" data-ertek="' + o[0] + '"><span style="font-weight:700">' + o[1] + '</span><span style="font-size:13px">' + o[2] + '</span></button>';
      });
      h += '<span style="font-size:13px;color:var(--szoveg2)">Holtversenyben az egyenlők ugyanazt a helyezést kapják (1., 1., 3.). Egy játék csak akkor számít, ha minden eredménye kész.</span>';
    }
    // egyéninél, és ha minden csapat és egység egyforma, nincs mit kiegyenlíteni
    if (!egyformaE(V)) {
      h += '<div class="kicsi">Létszámkülönbség (ha nem egyformák a csapatok vagy egységek)' + sg('kulonbseg') + '</div>';
      [['A', 'A) A kisebb dupláz', 'Pl. „+1 dobás jár” – a csapat dönti el, ki dobja.'], ['B', 'B) A nagyobbikból valaki pihen', 'A csapat választja ki; mindenki csak egyszer, amíg mindenki sorra nem került.']].forEach(function (o) {
        h += '<button class="opcio' + (b.kulonbseg === o[0] ? ' akt' : '') + '" data-akcio="vset" data-mezo="kulonbseg" data-ertek="' + o[0] + '"><span style="font-weight:700">' + o[1] + '</span><span style="font-size:13px">' + o[2] + '</span></button>';
      });
    }
    var ido2 = idoMeresE(b);
    h += '<div class="sotet"><div class="sor"><span style="font-weight:600">Időmérés (visszaszámláló óra)' + sg('idomeres') + '</span><button class="gomb ' + (ido2 ? 'fo' : 'masod') + '" data-akcio="vset" data-mezo="idomeres" data-ertek="' + (ido2 ? 'false' : 'true') + '">' + (ido2 ? 'Be' : 'Ki') + '</button></div>';
    if (ido2) h += '<span class="kicsi">Teljes időkeret (perc)' + sg('osszIdo') + '</span>' + lepteto('v', 'osszIdo', b.osszIdo, 10, 600) +
      '<span class="kicsi">Váltás körönként (perc)' + sg('valtasPerc') + '</span>' + lepteto('v', 'valtasPerc', b.valtasPerc, 0, 15) +
      '<span style="font-size:13px;color:var(--szoveg2)">A körök számát és hosszát a Sorsolás számolja ki.</span></div>';
    else h += '<span style="font-size:13px;color:var(--szoveg2)">Nincs óra: a köröket az Admin indítja és lépteti, visszaszámlálás nélkül.</span></div>';
    h += '<div class="sotet">' + korVegeValaszto(b, 'v') + '</div>';
    return h + tovabbGomb();
  }

  function lepes3() {
    var V = A.V, K2 = L.egysegSzam(V.beallit), h = '<h1>Játékok' + sg('jatek_lista|uj_jatek') + '</h1>';
    h += jatekListaHtml(V, K2);
    if (L.bajnoksagE(V) && !A.szerkJatek) h += formatumHtml();
    return h + tovabbGomb();
  }
  // Sorrend-választó (egyéni) + játéklista ↑↓-vel + Új játék – a beállításnál és a futó verseny módosításánál is
  function jatekListaHtml(V, K2) {
    var h = '';
    // egyéni versenynél választható: a program sorsolja a sorrendet, vagy a lista sorrendje szerint mennek egymás után
    if (Number(V.beallit.meret) === 1 && V.jatekok.length > 1 && !A.szerkJatek) {
      h += '<div class="kicsi">A játékok sorrendje' + sg('sorrend') + '</div>';
      [['program', 'A program sorsolja', 'A játékok keverve, párhuzamosan futnak; a kvízfordulókat a program helyezi el.'], ['beirt', 'Ahogy beírtam', 'A játékok egymás után jönnek, a lista sorrendjében (↑↓). Egy játékon belül a párosítást a program csinálja.']].forEach(function (o) {
        h += '<button class="opcio' + ((V.beallit.sorrend === 'beirt' ? 'beirt' : 'program') === o[0] ? ' akt' : '') + '" data-akcio="vset" data-mezo="sorrend" data-ertek="' + o[0] + '"><span style="font-weight:700">' + o[1] + '</span><span style="font-size:13px">' + o[2] + '</span></button>';
      });
    }
    V.jatekok.forEach(function (j, i) {
      var szM = szelesE();   // széles nézet: a szerkesztő a lista mellett van, a sor a listában marad
      if (A.szerkJatek === j.id && !szM) { h += jatekSzerk(j, K2); return; }
      var leir = [j.tipus === 'parharc' ? 'párharc' : 'pontgyűjtő', j.egyszerre ? 'mindenki egyszerre, ' + j.hanyszor + ' forduló' : j.palyak + ' pálya, ' + (jatekFormatum(j) ? (jatekFormatum(j).tipus === 'csoport' ? 'csoport + kiesés' : 'kiesés') + (jatekFormatum(j).bronz ? ' + bronz' : '') : j.hanyszor + '×'), K2 > 1 ? (j.szint === 'csapat' ? 'egész csapat' : egysegSzo(V.beallit)) : '', j.beiras === 'biro' ? 'bíró' : 'saját beírás'].filter(Boolean).join(' · ');
      h += '<div style="display:grid;grid-template-columns:minmax(0,1fr) 44px 44px;gap:6px">';
      h += '<button class="opcio' + (szM && A.szerkJatek === j.id ? ' akt' : '') + '" data-akcio="szerk" data-ertek="' + esc(j.id) + '"><span class="sor" style="width:100%"><span style="font-weight:700">' + esc(j.nev) + '</span><span style="color:var(--arany);font-size:13px">Szerk.</span></span><span style="font-size:12px;color:var(--halvany)">' + esc(leir) + '</span></button>';
      h += '<button class="gomb masod" style="padding:0" data-akcio="jatekMozgat" data-ertek="' + i + '|-1" aria-label="Feljebb"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="gomb masod" style="padding:0" data-akcio="jatekMozgat" data-ertek="' + i + '|1" aria-label="Lejjebb"' + (i === V.jatekok.length - 1 ? ' disabled' : '') + '>↓</button></div>';
    });
    h += '<button class="gomb masod" data-akcio="ujJatek" style="border-style:dashed;color:var(--arany);border-color:var(--arany)">+ Új játék</button>';
    return h;
  }
  function formatumHtml() {
    var V = A.V, f = V.formatum = V.formatum || { tipus: 'kor' }, N = L.resztvevoOldalak(V).length, h = '<h2>Formátum' + sg('formatum') + '</h2>';
    h += '<span style="font-size:13px;color:var(--szoveg2)">Egyjátékos versenynél választható. ' + N + ' résztvevő.</span>';
    [['kor', 'Körmérkőzés', 'Közös tabella, a „hányszor játsszák” szerint'], ['kieses', 'Egyenes kiesés', 'Ágrajz, sorsolt párok, erőnyerőkkel'], ['csoport', 'Csoportkör + kiesés', 'Csoportokban mindenki mindenki ellen, a legjobbak ágrajzba kerülnek']].forEach(function (o) {
      h += '<button class="opcio' + (f.tipus === o[0] ? ' akt' : '') + '" data-akcio="fset" data-mezo="tipus" data-ertek="' + o[0] + '"><span style="font-weight:700">' + o[1] + '</span><span style="font-size:13px">' + o[2] + '</span></button>';
    });
    if (f.tipus === 'kor') return h + '<span style="font-size:13px;color:var(--szoveg2)">Mindenki mindenki ellen: a „hányszor játsszák” legyen ' + (N - 1) + '.</span>';
    h += '<div class="sotet">';
    if (f.tipus === 'csoport') {
      h += '<span class="kicsi">Csoportok száma' + sg('csoportok') + '</span>' + lepteto('f', 'csoportok', f.csoportok, 1, 16) + '<span class="kicsi">Továbbjutó csoportonként' + sg('tovabb') + '</span>' + lepteto('f', 'tovabb', f.tovabb, 1, 8);
    }
    h += '<div class="sor"><span style="font-weight:600">Bronzmeccs a 3. helyért' + sg('bronz') + '</span><button class="gomb ' + (f.bronz ? 'fo' : 'masod') + '" data-akcio="fset" data-mezo="bronz" data-ertek="' + (f.bronz ? 'false' : 'true') + '">' + (f.bronz ? 'Be' : 'Ki') + '</button></div>';
    h += haladasHtml(f, 'fset" data-mezo="haladas') + '</div>';
    var t = SR.bajnoksagTerv(N, f);
    if (t.hiba) return h + '<div class="uzenet hiba">' + esc(t.hiba) + '</div>';
    var sor = [];
    if (t.G) { var db = {}; t.meretek.forEach(function (m) { db[m] = (db[m] || 0) + 1; }); sor.push(Object.keys(db).sort(function (a, b) { return b - a; }).map(function (m) { return db[m] + ' csoport × ' + m + ' fő'; }).join(', ') + ' → ' + t.Q + ' továbbjutó'); sor.push('Csoportkör: ' + t.csoportKorok + ' forduló (pályánként szétosztva)'); }
    sor.push('Ágrajz: ' + t.B + '-as, ' + t.koKorok + ' kieséses kör' + (t.eronyerok ? ', ' + t.eronyerok + ' erőnyerő' : ''));
    if (f.bronz && t.B < 4) sor.push('Bronzmeccs ennyi továbbjutónál nincs.');
    return h + '<div class="kartya" style="gap:4px">' + sor.map(function (x) { return '<span style="font-size:14px">' + esc(x) + '</span>'; }).join('') + '</div>';
  }
  // „Haladás”: Saját tempó (a játékosok indítják a meccseiket) / Körönként (az Admin indítja a köröket); a mező hiánya = Körönként
  function haladasHtml(f, akcio) {
    var sajat = f.haladas === 'sajat';
    return '<span class="kicsi">Haladás' + sg('haladas') + '</span><div class="chipek">' + [['sajat', 'Saját tempó'], ['kor', 'Körönként']].map(function (o) {
      return '<button class="chip' + (sajat === (o[0] === 'sajat') ? ' akt' : '') + '" data-akcio="' + akcio + '" data-ertek="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<span style="font-size:13px;color:var(--szoveg2)">' + (sajat ? 'Saját tempó: nincs kör – ha egy meccs mindkét fele ráér, mehet. A játékosok az „Indulunk” gombbal indítják a meccs óráját, a pályát a program osztja ki.' :
        'Körönként: az Admin indítja a köröket, mindenki a kiírt pályán játszik.') + '</span>';
  }
  // 13. rész: „Ha lejár az idő” – döntetlen (alap) vagy a vezető nyer (Célig és Több pont módban)
  function lejartHtml(e) {
    return '<div data-uj9="1" data-uj13="1" style="display:flex;flex-direction:column;gap:6px"><span class="kicsi">HA LEJÁR AZ IDŐ' + sg('lejart') + '</span><div class="racs2">' +
      jv('lejart', 'dontetlen', 'Döntetlen', e.lejart !== 'vezeto') + jv('lejart', 'vezeto', 'A vezető nyer', e.lejart === 'vezeto') + '</div></div>';
  }
  function jv(mezo, ertek, cimke, akt) { return '<button class="gomb ' + (akt ? 'valasztva' : 'vilagos') + '" data-akcio="jset" data-mezo="' + mezo + '" data-ertek="' + ertek + '">' + cimke + '</button>'; }
  function jmezo(cimke, ut, ertek, tipus, sk) {
    return '<label class="mezocim">' + (sk ? '<span class="sugo-cimsor">' + cimke + sg(sk) + '</span>' : cimke) + '<input class="mezo" data-jm="' + ut + '"' + (tipus === 'szam' ? ' inputmode="numeric"' : '') + ' value="' + esc(ertek == null ? '' : ertek) + '"></label>';
  }
  function jidoMezo(cimke, resz, ertek, sk) {
    return '<label class="mezocim"><span class="sugo-cimsor">' + cimke + sg(sk) + '</span><input class="mezo" data-jido="' + resz + '" inputmode="numeric" value="' + esc(ertek) + '"></label>';
  }
  var KERDES = 'KÉRDÉS A BEÍRÁSNÁL (NEM KÖTELEZŐ)';
  // Többjátékos versenyben a párharc-játék saját formátuma (egyjátékosnál a verseny formátuma: formatumHtml)
  function jatekFormatum(j) { return A.V.jatekok.length > 1 && j.tipus === 'parharc' && !j.egyszerre && j.formatum && (j.formatum.tipus === 'kieses' || j.formatum.tipus === 'csoport') ? j.formatum : null; }
  function jatekFormatumHtml(j) {
    var f = jatekFormatum(j), h = '<span class="kicsi">FORMÁTUM' + sg('j_formatum') + '</span><div class="racs3">' + jv('ftipus', 'kor', 'Körmérkőzés', !f) + jv('ftipus', 'kieses', 'Kiesés', f && f.tipus === 'kieses') + jv('ftipus', 'csoport', 'Csoport + kiesés', f && f.tipus === 'csoport') + '</div>';
    if (!f) return h;
    if (f.tipus === 'csoport') h += '<span class="kicsi">CSOPORTOK SZÁMA' + sg('csoportok') + '</span>' + lepteto('jf', 'csoportok', f.csoportok, 1, 16) + '<span class="kicsi">TOVÁBBJUTÓ CSOPORTONKÉNT' + sg('tovabb') + '</span>' + lepteto('jf', 'tovabb', f.tovabb, 1, 8);
    h += '<div class="sor"><span style="font-weight:600">Bronzmeccs a 3. helyért' + sg('bronz') + '</span>' + jv('fbronz', f.bronz ? 'false' : 'true', f.bronz ? 'Be' : 'Ki', !!f.bronz) + '</div>';
    h += haladasHtml(f, 'jset" data-mezo="fhaladas');
    var db = csapatDb(A.V), K2 = L.egysegSzam(A.V.beallit);
    var N = L.hatekonySzint(j, K2) === 'csapat' ? db : db * K2, t = SR.bajnoksagTerv(N, f);
    if (t.hiba) return h + '<div class="uzenet hiba">' + esc(t.hiba) + '</div>';
    var sor = [N + ' résztvevő'];
    if (t.G) sor.push(t.G + ' csoport → ' + t.Q + ' továbbjutó');
    sor.push('Ágrajz: ' + t.B + '-as, ' + t.koKorok + ' kieséses kör' + (t.eronyerok ? ', ' + t.eronyerok + ' erőnyerő' : ''));
    return h + '<span class="tagok">' + esc(sor.join(' · ')) + '. A játék külön körökben megy, mert a továbbjutók előre nem ismertek. Helyezés: döntő 1–2., bronz 3–4., a kiesők a körük szerint.</span>';
  }
  function jatekSzerk(j, K2) {
    var e = j.eredmeny || {}, h = '<div class="kartya" style="border:2px solid var(--arany)">';
    h += jmezo('JÁTÉK NEVE', 'nev', j.nev, null, 'j_nev|jatek_torles');
    h += '<span class="kicsi">TÍPUS' + sg('j_tipus') + '</span><div class="racs2">' + jv('tipus', 'parharc', 'Párharc', j.tipus === 'parharc') + jv('tipus', 'pontgyujto', 'Pontgyűjtő', j.tipus === 'pontgyujto') + '</div>';
    h += '<span class="tagok">' + (j.tipus === 'parharc' ? 'Két fél egymás ellen (darts, csocsó, biliárd).' : 'Mindenki a saját pontját gyűjti (bowling, kvíz, célba dobás).') + '</span>';
    if (K2 > 1) h += '<span class="kicsi">KI JÁTSSZA' + sg('j_szint') + '</span><div class="racs2">' + jv('szint', 'egyseg', 'Az egység (' + egysegSzo(A.V.beallit) + ')', j.szint !== 'csapat') + jv('szint', 'csapat', 'Az egész csapat', j.szint === 'csapat') + '</div>';
    if (j.tipus === 'pontgyujto') h += '<div class="sor"><span style="font-weight:600">Mindenki egyszerre játszik (pl. kvíz)' + sg('j_egyszerre') + '</span>' + jv('egyszerre', j.egyszerre ? 'false' : 'true', j.egyszerre ? 'Be' : 'Ki', j.egyszerre) + '</div>';
    if (j.egyszerre) {
      // időmérés nélkül nincs „Perc / forduló” (a perc a háttérben marad, a szerver kéri)
      h += idoMeresE(A.V.beallit) ? '<div class="racs2">' + jmezo('FORDULÓK', 'hanyszor', j.hanyszor, 'szam', 'j_fordulok') + jidoMezo('PERC / FORDULÓ', 'p', Math.floor(Math.round((Number(j.perc) || 0) * 60) / 60), 'j_perc') + '</div>' + jidoMezo('ÉS MÁSODPERC (VILLÁMKVÍZHEZ)', 'm', Math.round((Number(j.perc) || 0) * 60) % 60, 'j_mp') : jmezo('FORDULÓK', 'hanyszor', j.hanyszor, 'szam', 'j_fordulok');
    } else {
      // kieséses / csoportkörös játéknál a meccsek számát az ágrajz adja: nincs „hányszor”
      if (jatekFormatum(j)) h += jmezo('PÁLYÁK SZÁMA', 'palyak', j.palyak, 'szam', 'j_palyak');
      else {
        h += '<div class="racs2">' + jmezo('PÁLYÁK SZÁMA', 'palyak', j.palyak, 'szam', 'j_palyak') + jmezo('HÁNYSZOR JÁTSSZÁK', 'hanyszor', j.hanyszor, 'szam', j.tipus === 'parharc' ? 'j_hanyszor|mindenki' : 'j_hanyszor') + '</div>';
        if (j.tipus === 'parharc') h += '<button class="gomb vilagos" data-akcio="mindenki">Mindenki mindenki ellen (' + mindenkiSzam(A.V, j) + '×)</button>';
      }
      if (j.tipus === 'parharc' && A.V.jatekok.length > 1) h += jatekFormatumHtml(j);
    }
    h += '<span class="kicsi">MIT ÍRNAK BE' + sg(j.tipus === 'pontgyujto' ? 'pg_mit' : 'ph_mit') + '</span>';
    var egy = Number(A.V.beallit.meret) === 1, hm = egy && A.V.beallit.osszesites === 'helyezes';
    if (j.tipus === 'pontgyujto') {
      var helyBe = e.mod === 'helyezes', kev = L.kevesebbJobb(j);
      h += '<div class="racs2">' + jv('pmod', 'szam', 'Pontot / számot', !helyBe) + jv('pmod', 'helyezes', 'Helyezést (1., 2., 3. …)', helyBe) + '</div>';
      if (helyBe) h += '<span class="tagok">1-től a résztvevők számáig írható be. Több fordulónál a helyezések összeadódnak, a kisebb összeg a jobb.</span>' + jmezo(KERDES, 'eredmeny.cimke', e.cimke, null, 'kerdes');
      else {
        h += jmezo('LEGNAGYOBB BEÍRHATÓ SZÁM', 'eredmeny.max', e.max, 'szam', 'max|pjobb') + jmezo(KERDES, 'eredmeny.cimke', e.cimke, null, 'kerdes');
        h += '<div class="racs2">' + jv('pjobb', 'tobb', 'Több a jobb', !kev) + jv('pjobb', 'kevesebb', 'Kevesebb a jobb', kev) + '</div>';
      }
      if (hm) h += '<span class="tagok">Az összesítésbe a játék végső helyezése kerül.</span>';
      else {
        h += '<span class="kicsi">MENNYIT ÉR A VERSENYBEN' + sg('ertek') + '</span>';
        if (kev) h += '<span class="tagok">Ha a kisebb a jobb, csak helyezés szerint számolható: Helyezés → pont.</span>';
        else h += '<div class="racs2">' + jv('ertek', 'osszeg', 'Pontok összege', j.ertek !== 'helyezes') + jv('ertek', 'helyezes', 'Helyezés → pont', j.ertek === 'helyezes') + '</div>';
        if (kev || j.ertek === 'helyezes') h += jmezo('AZ 1. HELYEZETT PONTJA (az utolsó 0)', 'maxPont', j.maxPont || 12, 'szam', 'maxPont');
      }
    } else {
      h += '<div class="racs3">' + jv('mod', 'gyd', 'Ki nyert', e.mod === 'gyd') + jv('mod', 'cel', 'Célig', e.mod === 'cel') + jv('mod', 'tobb', 'Több pont', e.mod === 'tobb') + '</div>';
      if (e.mod === 'gyd') {
        h += '<span class="tagok">Győzelem / döntetlen / vereség.</span><div class="sor"><span style="font-weight:600">Plusz szám a holtversenyhez' + sg('plusz_szam') + '</span>' + jv('gydSzam', e.szam ? 'false' : 'true', e.szam ? 'Be' : 'Ki', !!e.szam) + '</div>';
        if (e.szam) h += '<div class="racs2">' + jmezo('MI A SZÁM', 'eredmeny.szam.cimke', e.szam.cimke, null, 'szam_mi') + jmezo('MAX.', 'eredmeny.szam.max', e.szam.max, 'szam') + '</div><div class="racs2">' + jv('jobb', 'kevesebb', 'Kevesebb a jobb', e.szam.jobb === 'kevesebb') + jv('jobb', 'tobb', 'Több a jobb', e.szam.jobb !== 'kevesebb') + '</div>';
      } else if (e.mod === 'cel') {
        h += '<span class="tagok">Aki eléri a célt, nyer. Ha lejár az idő: ' + (e.lejart === 'vezeto' ? 'aki közelebb jár a célhoz, nyer (egyenlőnél döntetlen).' : 'döntetlen.') + '</span>' + lejartHtml(e) + '<div class="racs2">' + jv('irany', 'fel', 'Felfelé (gólok)', e.irany !== 'le') + jv('irany', 'le', 'Lefelé (darts 301)', e.irany === 'le') + '</div>';
        h += jmezo(e.irany === 'le' ? 'KEZDŐPONT' : 'CÉL', 'eredmeny.cel', e.cel, 'szam', 'cel|irany') + jmezo(KERDES, 'eredmeny.cimke', e.cimke, null, 'kerdes');
      } else {
        h += '<span class="tagok">A több pont nyer. Ha lejár az idő: ' + (e.lejart === 'vezeto' ? 'a több pont nyer (egyenlőnél döntetlen).' : 'döntetlen.') + '</span>' + lejartHtml(e) + jmezo('LEGNAGYOBB BEÍRHATÓ SZÁM', 'eredmeny.max', e.max, 'szam', 'max') + jmezo(KERDES, 'eredmeny.cimke', e.cimke, null, 'kerdes');
      }
      // egyéni, többjátékos verseny: a játék saját tabellája szerinti helyezés kerül az összesítésbe
      if (egy && !L.bajnoksagE(A.V)) {
        h += '<span class="kicsi">MENNYIT ÉR A VERSENYBEN</span>';
        if (hm) h += '<span class="tagok">Az összesítésbe a játék saját tabellája szerinti helyezés kerül.</span>';
        else h += '<span class="tagok">A játék saját tabellája szerinti helyezés pontot ér.</span>' + jmezo('AZ 1. HELYEZETT PONTJA (az utolsó 0)', 'maxPont', j.maxPont || 12, 'szam', 'maxPont');
      }
    }
    h += '<span class="kicsi">KI ÍRJA BE' + sg('beiras') + '</span><div class="racs2">' + jv('beiras', 'sajat', 'A résztvevők', j.beiras !== 'biro') + jv('beiras', 'biro', 'Versenybíró', j.beiras === 'biro') + '</div>';
    // 13. rész: csapatszintű pontgyűjtő – a párok külön írják be (a csapaté az összeg; a Párok versenyében a saját eredményük számít)
    if (j.tipus === 'pontgyujto' && K2 > 1 && j.szint === 'csapat' && !j.egyszerre && (j.eredmeny || {}).mod !== 'helyezes' && j.beiras !== 'biro') {
      var esz = egysegSzo(A.V.beallit);
      h += '<div data-uj9="1" data-uj13="1" style="display:flex;flex-direction:column;gap:6px"><span class="kicsi">A CSAPAT EREDMÉNYE' + sg('paronkent') + '</span><div class="racs2">' +
        jv('paronkent', 'nem', 'Egy szám a csapatnak', !j.paronkent) + jv('paronkent', 'igen', esz.charAt(0).toUpperCase() + esz.slice(1) + 'onként, összeadva', !!j.paronkent) + '</div>' +
        (j.paronkent ? '<span class="tagok">Minden ' + esz + ' a saját eredményét írja be; a csapaté a(z) ' + esz + 'ok összege. A ' + egysegTobbes(A.V.beallit) + ' versenyében a saját eredmény számít.</span>' : '') + '</div>';
    }
    if (!egyformaE(A.V)) h += '<div class="sor"><span style="font-weight:600">Létszámkülönbség kiegyenlítése' + sg('kiegyenlit') + '</span>' + jv('kiegyenlit', j.kiegyenlit === false ? 'true' : 'false', j.kiegyenlit === false ? 'Ki' : 'Be', j.kiegyenlit !== false) + '</div>';
    h += '<div class="racs2"><button class="gomb vesz" data-akcio="jatekTorol"' + (A.V.jatekok.length < 2 ? ' disabled' : '') + '>Játék törlése</button><button class="gomb sotetg" data-akcio="szerk" data-ertek="">Kész</button></div>';
    return h + '</div>';
  }
  function jatekBeallit(j, mezo, ertek) {
    var e = j.eredmeny = j.eredmeny || {};
    switch (mezo) {
      case 'tipus':
        if (j.tipus === ertek) return;
        j.tipus = ertek;
        if (ertek === 'pontgyujto') { j.eredmeny = { mod: 'szam', max: 100, cimke: '', jobb: 'tobb' }; j.ertek = j.ertek || 'osszeg'; }
        else { j.eredmeny = { mod: 'gyd', szam: null }; j.egyszerre = false; }
        return;
      case 'egyszerre': j.egyszerre = ertek === 'true'; if (j.egyszerre) { j.perc = j.perc || 8; j.hol = j.hol || 'vegen'; } return;
      case 'lejart': if (ertek === 'vezeto') e.lejart = 'vezeto'; else delete e.lejart; return;
      case 'paronkent': if (ertek === 'igen') j.paronkent = true; else delete j.paronkent; return;
      case 'mod':
        if (e.mod === ertek) return;
        j.eredmeny = ertek === 'cel' ? { mod: 'cel', cel: 10, irany: 'fel', cimke: '' } : ertek === 'tobb' ? { mod: 'tobb', max: 30, cimke: '' } : { mod: 'gyd', szam: null };
        return;
      case 'gydSzam': e.szam = ertek === 'true' ? { cimke: '', max: 10, jobb: 'tobb' } : null; return;
      case 'jobb': if (e.szam) e.szam.jobb = ertek; return;
      case 'pmod': e.mod = ertek === 'helyezes' ? 'helyezes' : 'szam'; if (e.mod === 'szam' && !(Number(e.max) > 0)) e.max = 100; return;
      case 'pjobb': e.jobb = ertek === 'kevesebb' ? 'kevesebb' : 'tobb'; return;
      case 'irany': e.irany = ertek; if (ertek === 'le' && Number(e.cel) < 31) e.cel = 301; return;
      case 'kiegyenlit': j.kiegyenlit = ertek === 'true'; return;
      // új kieséses / csoportkörös formátum: alapból Saját tempó; a meglévőé megmarad
      case 'ftipus': j.formatum = ertek === 'kor' ? { tipus: 'kor' } : { tipus: ertek, bronz: !!(j.formatum || {}).bronz, csoportok: (j.formatum || {}).csoportok || 2, tovabb: (j.formatum || {}).tovabb || 2,
        haladas: j.formatum && j.formatum.tipus && j.formatum.tipus !== 'kor' ? (j.formatum.haladas === 'sajat' ? 'sajat' : 'kor') : 'sajat' }; return;
      case 'fhaladas': j.formatum.haladas = ertek === 'sajat' ? 'sajat' : 'kor'; return;
      case 'fbronz': j.formatum.bronz = ertek === 'true'; return;
      default: j[mezo] = ertek;
    }
  }

  function lepes4() {
    var V = A.V, K2 = L.egysegSzam(V.beallit), egyeni = Number(V.beallit.meret) === 1, h = '<h1>' + (egyeni ? 'Játékosok' : 'Csapatok') + sg(egyeni ? 'jatekosnevek' : 'nevek') + '</h1>';
    h += nevEllenorHtml(V);
    if (egyeni) {
      h += '<div class="kartya">';
      V.csapatok.forEach(function (c, t) { h += '<input class="mezo" aria-label="' + (t + 1) + '. játékos" placeholder="' + (t + 1) + '. játékos" data-vaz="' + t + '.egyeni" value="' + esc(c.nev) + '" maxlength="30">'; });
      return h + '</div>' + tovabbGomb();
    }
    V.csapatok.forEach(function (c, t) {
      var db = c.egysegek.reduce(function (s, e) { return s + e.tagok.length; }, 0);
      h += '<div class="kartya csapatkartya"><label class="mezocim">' + (t + 1) + '. CSAPAT NEVE · ' + db + ' FŐ<input class="mezo" data-vaz="' + t + '.nev" value="' + esc(c.nev) + '" maxlength="30"></label><div class="' + (K2 > 1 ? 'racs2' : '') + '">';
      c.egysegek.forEach(function (e, k) {
        h += '<div class="parblokk">';
        if (K2 > 1) h += '<label class="mezocim">' + (k + 1) + '. ' + egysegSzo(V.beallit).toUpperCase() + ' NEVE' + (e.tagok.length !== Number(V.beallit.bontas) ? ' · ' + e.tagok.length + ' FŐ' : '') + '<input class="mezo" data-vaz="' + t + '.e' + k + '.nev" value="' + esc(e.nev) + '" maxlength="30"></label>';
        e.tagok.forEach(function (tg, i) { h += '<input class="mezo" aria-label="' + (i + 1) + '. tag" placeholder="' + (i + 1) + '. tag" data-vaz="' + t + '.e' + k + '.t' + i + '" value="' + esc(tg) + '" maxlength="40">'; });
        h += '</div>';
      });
      h += '</div></div>';
    });
    return h + tovabbGomb();
  }
  // 13. rész: üres tagnév, azonos csapat- / egység- / játékosnév – figyelmeztetés (nem tiltás)
  function nevEllenor(V) {
    var ki = [], egyeni = Number(V.beallit.meret) === 1, K2 = L.egysegSzam(V.beallit), ures = function (x) { return !String(x || '').trim(); };
    var kis = function (x) { return String(x || '').trim().toLowerCase(); }, csN = {}, szemely = {};
    (V.csapatok || []).forEach(function (c, t) {
      if (c.ki) return;
      if (egyeni) { if (ures(c.nev)) ki.push((t + 1) + '. játékos: nincs neve'); }
      else {
        var cn = String(c.nev || '').trim() || (t + 1) + '. csapat';
        (csN[kis(cn)] = csN[kis(cn)] || []).push(cn);
        var eN = {};
        (c.egysegek || []).forEach(function (e, k) {
          var hol = cn + (K2 > 1 ? ' · ' + (String(e.nev || '').trim() || (k + 1) + '. ' + egysegSzo(V.beallit)) : '');
          if (K2 > 1 && !ures(e.nev)) { if (eN[kis(e.nev)]) ki.push(cn + ': két ' + egysegSzo(V.beallit) + ' neve is „' + String(e.nev).trim() + '”'); eN[kis(e.nev)] = 1; }
          (e.tagok || []).forEach(function (tg, i) { if (ures(tg)) ki.push(hol + ': a(z) ' + (i + 1) + '. tag neve üres'); else (szemely[kis(tg)] = szemely[kis(tg)] || []).push(String(tg).trim()); });
        });
      }
      if (egyeni && !ures(c.nev)) (szemely[kis(c.nev)] = szemely[kis(c.nev)] || []).push(String(c.nev).trim());
    });
    Object.keys(csN).forEach(function (k) { if (csN[k].length > 1) ki.push(csN[k].length + ' csapat neve is „' + csN[k][0] + '”'); });
    Object.keys(szemely).forEach(function (k) { if (szemely[k].length > 1) ki.push('„' + szemely[k][0] + '” ' + (szemely[k].length === 2 ? 'kétszer' : szemely[k].length + ' alkalommal') + ' szerepel'); });
    return ki;
  }
  function nevEllenorHtml(V) {
    var l = nevEllenor(V);
    if (!l.length) return '';
    return '<div class="uzenet info" data-uj9="1" data-uj13="1" style="cursor:default;display:flex;flex-direction:column;gap:4px"><b>Ellenőrizd a neveket' + sg('nev_ellenor') + '</b>' +
      l.slice(0, 12).map(function (x) { return '<span>• ' + esc(x) + '</span>'; }).join('') + (l.length > 12 ? '<span>… és még ' + (l.length - 12) + '</span>' : '') +
      '<span style="font-size:13px">Üres név a QR-kártyán és az Állásban üres sorként látszik; az egyforma nevek összekeverhetők. Így is tovább lehet lépni.</span></div>';
  }
  function vazBeir(ut, ertek) {
    var r = ut.split('.'), c = A.V.csapatok[Number(r[0])];
    if (r[1] === 'egyeni') { c.nev = ertek; c.egysegek[0].tagok[0] = ertek; return; }
    if (r[1] === 'nev') { c.nev = ertek; return; }
    var e = c.egysegek[Number(r[1].slice(1))];
    if (r[2] === 'nev') e.nev = ertek; else e.tagok[Number(r[2].slice(1))] = ertek;
  }

  // 13. rész: ismétlődő párosítások a sorsolás után – kik és hányszor, elkerülhetetlen-e; Keress tovább / Sorsolj újra / Elfogadom így
  function ismSzam(S2) { var i = S2 && S2.jelentes && S2.jelentes.ismetles; return i ? (i.par || 0) + (i.csapat || 0) : 0; }
  function ismetlesHtml(S2) {
    if (!S2 || S2.hiba || !S2.jelentes || !S2.jelentes.ismetles || !ismSzam(S2) || S2.forras === 'bajnoksag') return '';
    var i = S2.jelentes.ismetles, V = A.V, kor = i.korlat || { par: 0, csapat: 0 }, h = '';
    var nv = function (o) { return L.oldalNev(V, o); }, csn = function (t) { return (V.csapatok[t] && String(V.csapatok[t].nev || '').trim()) || (t + 1) + '. csapat'; };
    h += '<div class="uzenet ' + (S2.elfogadva ? 'info' : 'hiba') + '" data-uj9="1" data-uj13="1" style="cursor:default;display:flex;flex-direction:column;gap:4px"><b>Ismétlődő párosítás' + sg('ismetles') + '</b>';
    if (i.par) h += '<span>Ugyanaz a két fél újra: <b>' + i.par + '</b></span>' + i.lista.slice(0, 6).map(function (x) { return '<span>• ' + esc(nv(x.a)) + ' – ' + esc(nv(x.b)) + ': ' + x.db + '×</span>'; }).join('') + (i.lista.length > 6 ? '<span>… és még ' + (i.lista.length - 6) + '</span>' : '');
    if (i.csapat) h += '<span>Ugyanazzal az ellenfél-csapattal többször: <b>' + i.csapat + '</b></span>' + i.csapatLista.slice(0, 6).map(function (x) { return '<span>• ' + esc(nv(x.u)) + ' ↔ ' + esc(csn(x.t)) + ': ' + x.db + '×</span>'; }).join('') + (i.csapatLista.length > 6 ? '<span>… és még ' + (i.csapatLista.length - 6) + '</span>' : '');
    var elk = (kor.par || 0) + (kor.csapat || 0);
    h += '<span style="font-size:13px">' + (elk >= ismSzam(S2) ? 'Ennyi meccshez kevés a lehetséges ellenfél: ennyi ismétlés elkerülhetetlen.' :
      (elk ? 'Legalább ' + elk + ' elkerülhetetlen; ' : 'A számok szerint ismétlés nélkül is kijöhetne; ') + 'a „Keress tovább” tovább próbálkozik (kb. 10 mp).') + '</span>';
    if (S2.elfogadva) h += '<span style="font-weight:700">✓ Elfogadva – a Start indítható.</span>';
    h += '</div><div class="racs3" data-uj9="1" data-uj13="1"><button class="gomb masod" data-akcio="sorsolTovabb"' + (elk >= ismSzam(S2) ? ' disabled' : '') + '>Keress tovább</button><button class="gomb masod" data-akcio="sorsol">Sorsolj újra</button>' +
      '<button class="gomb ' + (S2.elfogadva ? 'valasztva' : 'fo') + '" data-akcio="ismElfogad"' + (S2.elfogadva ? ' disabled' : '') + '>Elfogadom így</button></div>';
    return h;
  }
  // 13. rész: „Javítsd N-re” – páratlan meccsszámnál a „hányszor” egy kattintással javítható
  function javitGombokHtml(jv2) {
    if (!jv2 || !jv2.ertekek || !jv2.ertekek.length) return '';
    return '<div class="racs2" data-uj9="1" data-uj13="1">' + jv2.ertekek.map(function (n) { return '<button class="gomb fo" data-akcio="hanyszorJavit" data-jatek="' + esc(jv2.jatekId) + '" data-ertek="' + n + '">' + esc(jv2.nev) + ': javítsd ' + n + '-re</button>'; }).join('') + sg('hanyszor_javit') + '</div>';
  }
  // 13. rész: Karácsonyi sablon, de nem az ellenőrzött menetrend készül → miért
  function karacsonyElteresHtml(S2) {
    if (!SB.karacsonyiElteres || (S2 && (S2.hiba || S2.forras === 'sablon'))) return '';
    var el = SB.karacsonyiElteres(A.V);
    if (!el || !el.length) return '';
    return '<div class="uzenet hiba" data-uj9="1" data-uj13="1" style="cursor:default;display:flex;flex-direction:column;gap:4px"><b>Karácsonyi Kupa sablon – de NEM az előre ellenőrzött menetrend ' + (S2 ? 'készült' : 'fog készülni') + sg('karacsony_elteres') + '</b>' +
      el.map(function (x) { return '<span>• ' + esc(x) + '</span>'; }).join('') + '<span style="font-size:13px">Helyette az általános sorsoló dolgozik: ismétlődő párosítások lehetnek. Ha az ellenőrzött menetrendet szeretnéd, állítsd vissza ezeket a sablon szerint.</span></div>';
  }
  function lepes5() {
    if (A.msz && A.msz.mod === 'beallit' && A.sorsolt) return mszHtml();
    var h = '<h1>Sorsolás' + sg('sorsolas|start') + '</h1>', S2 = A.sorsolt;
    if (A.sorsolasFut) return h + '<div class="sotet"><h2>Sorsolás…</h2><span class="halv">A menetrend készül és ellenőrződik (néhány másodperc).</span></div>';
    if (!S2) h += karacsonyElteresHtml(null);
    if (!S2) h += '<div class="sotet"><span>A Sorsolás véletlenszerűen osztja a csapatokat a helyekre, elkészíti a menetrendet, és automatikusan ellenőrzi.</span></div>';
    else if (S2.hiba) h += '<div class="uzenet hiba">' + esc(S2.hiba) + '</div>' + javitGombokHtml(S2.javit);
    else {
      var j = S2.jelentes;
      // időmérés nélkül csak a körök száma látszik, idő és időtúllépés nincs
      if (!idoMeresE(A.V.beallit)) h += '<div class="sotet" style="padding:10px"><span class="cim" style="font-size:24px">' + j.korok + '</span><span class="kicsi">kör</span></div>';
      else h += '<div class="racs3"><div class="sotet" style="padding:10px"><span class="cim" style="font-size:24px">' + j.korok + '</span><span class="kicsi">kör</span></div>' +
        '<div class="sotet" style="padding:10px"><span class="cim" style="font-size:24px">' + (S2.menetrend.filter(function (k) { return k.tipus === 'allomas'; })[0] || S2.menetrend[0]).perc + '\'</span><span class="kicsi">játék / kör</span></div>' +
        '<div class="sotet" style="padding:10px"><span class="cim" style="font-size:24px">' + szamF(Math.round(j.osszPerc * 10) / 10) + '\'</span><span class="kicsi">összesen</span></div></div>';
      if (idoMeresE(A.V.beallit) && j.osszPerc > Number(A.V.beallit.osszIdo) + 2) h += '<div class="uzenet hiba">Az idő több, mint a megadott ' + A.V.beallit.osszIdo + ' perc – növeld az időkeretet, vagy csökkentsd a játékok számát.</div>';
      h += '<div class="kartya"><span class="kicsi">AUTOMATIKUS ELLENŐRZÉS' + (S2.forras === 'sablon' ? ' · a karácsonyi, előre ellenőrzött menetrend' : '') + sg('ellenorzes') + '</span><div class="ellista">';
      j.hibak.forEach(function (x) { h += '<div><span style="color:var(--hiba);font-weight:800">✗</span><span>' + esc(x) + '</span></div>'; });
      if (!j.hibak.length) (S2.forras === 'bajnoksag' ? ['Csoportokban mindenki mindenki ellen, egyszer', 'Senki nincs egy körben két helyen', 'Az ágrajzban minden továbbjutó pontosan egyszer szerepel', 'Minden pályán egyszerre egy meccs'] :
        ['Mindenki minden játékot a megadott számban játszik', 'Senki nincs egy körben két helyen', 'Egy csapaton belül senki nem játszik egymás ellen', 'Minden pályán egyszerre egy meccs']).forEach(function (x) {
        h += '<div><span style="color:var(--ok);font-weight:800">✓</span><span>' + x + '</span></div>';
      });
      j.figyelmeztetesek.forEach(function (x) { h += '<div><span style="color:var(--var);font-weight:800">!</span><span>' + esc(x) + ' – megengedett, újrasorsolással javulhat</span></div>'; });
      h += '</div></div>';
      if (S2.agrajz && S2.agrajz.csoportok) {
        var vcfg = { beallit: A.V.beallit, jatekok: A.V.jatekok, csapatok: A.V.csapatok };
        h += '<div class="kicsi">Csoportok</div><div class="sotet" style="gap:4px">' + S2.agrajz.csoportok.map(function (cs, g) { return '<span style="font-size:14px"><b>' + L.csoportNev(g) + ':</b> ' + esc(cs.map(function (o) { return L.oldalNev(vcfg, o); }).join(', ')) + '</span>'; }).join('') + '</div>';
      } else h += '<div class="kicsi">Csapatok a sorsolás után</div><div class="sotet" style="gap:4px">' + A.V.csapatok.map(function (c, t) { return '<span style="font-size:14px">' + (t + 1) + '. ' + esc(c.nev || '(név nélkül)') + '</span>'; }).join('') + '</div>';
    }
    h += karacsonyElteresHtml(S2) + ismetlesHtml(S2);
    if (S2 && !S2.hiba && !S2.agrajz && !S2.agrajzok && S2.forras !== 'bajnoksag') h += mszGombHtml(false);
    var startOk = S2 && !S2.hiba && !S2.jelentes.hibak.length;
    h += '<div class="racs2"><button class="gomb masod" data-akcio="sorsol" style="color:var(--arany);border-color:var(--arany)">' + (S2 ? 'Újrasorsolás' : 'Sorsolás') + '</button><button class="gomb fo" data-akcio="start"' + (startOk ? '' : ' disabled') + '>Start (zárol)</button></div>';
    h += sablonMentGomb();
    h += '<button class="gomb masod" data-akcio="lepes" data-ertek="4">← Vissza</button>';
    return h;
  }

  // =========================================================
  // 8. rész – SZÉLES ADMIN NÉZET (laptop, fekvő iPad)
  // Csak Admin módban és legalább SZELES_PX széles képernyőn kapcsol be (kikapcsolható: „Széles nézet: Be/Ki”).
  // A telefonos nézet függvényeit használja – a telefonos kimenet változatlan.
  // =========================================================
  function szKapcsHtml() {
    return '<button class="cimke keret sugo-gomb" data-akcio="szelesKapcs" aria-pressed="' + (A.szelesBe ? 'true' : 'false') + '">Széles nézet: ' + (A.szelesBe ? 'Be' : 'Ki') + '</button>';
  }
  function szelesNezetHtml() {
    var c = cfg(), fo = '';
    if (!A.kapcsolat) fo += '<div class="uzenet hiba">Nincs kapcsolat – újrapróbálom…</div>';
    if (A.uzenet) fo += '<div class="uzenet ' + A.uzenet.tipus + '" data-akcio="uzenetBe">' + esc(A.uzenet.szoveg) + '</div>' + javitGombokHtml(A.uzenet.javit) + megosztGombHtml(A.uzenet);
    if (A.nezet === 'sugo' && SG) fo += '<div class="sz-sugo">' + sugoOldalHtml() + '</div>';
    else if (A.nezet === 'allas') fo += szAllasHtml();
    else if (A.nezet === 'menetrend') fo += szMenetrendHtml();
    else if (A.nezet === 'vezerlo') fo += szVezerloHtml();
    else if (A.nezet === 'beallitas') fo += szBeallitasHtml();
    else if (A.nezet === 'modosit' && A.M) fo += szModositHtml();
    else fo += szKorHtml();
    // beírás / meccs javítása: oldalpanelben, a lista végig látszik
    var oldal = A.urlap ? urlapHtml() : A.javit ? javitHtml() : '';
    return '<div class="fej sz-fej"><div class="logo">' + esc((c.nev || 'Versenymotor').toUpperCase()) + '</div><span style="display:flex;gap:6px;align-items:center">' + szKapcsHtml() + sg('szeles') +
      (SG ? '<button class="cimke keret sugo-gomb" data-akcio="sugoOldal">Súgó</button>' : '') + '<span class="cimke arany">ADMIN</span></span></div>' +
      '<div class="sz-test' + (oldal ? ' panel' : '') + '">' + szMenuHtml() + '<main class="sz-fo">' + fo + '</main>' +
      (oldal ? '<aside class="sz-oldal' + (A.urlap ? '' : ' javit') + '">' + (A.urlap ? '' : '<button class="sugo-x" data-akcio="javitBe" aria-label="Bezárás">✕</button>') + oldal + '</aside>' : '') + '</div>' + sugoPanelHtml();
  }
  // bal oldali menü (a telefonos alsó menü helyett) + „Te is játszol” doboz
  function szMenuHtml() {
    var c = cfg(), g = [['kor', 'Kör'], ['allas', 'Állás'], ['menetrend', 'Menetrend'], ['vezerlo', 'Vezérlő']];
    if (c.allapot !== 'fut') g.push(['beallitas', 'Beállítás']);
    var akt = A.nezet === 'modosit' ? 'vezerlo' : A.nezet;
    var h = '<nav class="sz-menu" aria-label="Menü">' + g.map(function (x) { return '<button data-akcio="nezet" data-ertek="' + x[0] + '" class="' + (akt === x[0] ? 'akt' : '') + '">' + x[1] + '</button>'; }).join('');
    if (SG) h += '<button data-akcio="sugoOldal" class="' + (akt === 'sugo' ? 'akt' : '') + '">Súgó</button>';
    return h + szEnHtml() + '</nav>';
  }
  // „Te is játszol”: az Admin saját egysége és a mostani játéka (csak ha „Ez vagyok én” be van állítva)
  function szEnHtml() {
    var c = cfg();
    if (!A.en || A.en.tipus !== 'u' || c.allapot !== 'fut' || !c.csapatok.length) return '';
    var sor = 'A verseny még nem indult el', m = null, all = '';
    if (c.lezarva) sor = 'A verseny véget ért';
    else if (c.kor) {
      var tb = L.tempoBlokk(c);
      if (tb) {
        var l = tempoA(tb).sorok.filter(function (s) { return s.m.oldalak.some(sajatOldalE); }), elso = function (a) { return l.filter(function (s) { return s.all === a; })[0]; };
        var akt = elso('megy') || elso('beir') || elso('mehet') || elso('var');
        if (akt) { m = akt.m; all = { megy: 'most játszol', beir: 'eredményre vár', mehet: 'mehet!', 'var': 'vársz' }[akt.all]; }
        else sor = l.length ? 'Ebben a részben végeztél' : 'Ebben a részben nem játszol';
      } else {
        m = meccsek().filter(function (x) { return x.kor === c.kor && x.oldalak.some(sajatOldalE); })[0];
        if (!m) sor = c.kor + '. kör: ' + (L.bajnoksagE(c) && L.agrajzFor(c) ? 'nincs meccsed' : 'pihenő');
      }
      if (m) {
        var ell = m.oldalak.filter(function (o) { return !sajatOldalE(o); })[0];
        sor = m.jatek.nev + palyaSzoveg(m) + (m.jatek.tipus === 'parharc' && ell ? ' · vs. ' + L.oldalRovidNev(c, ell) : '') + (all ? ' · ' + all : '');
      }
    }
    return '<button class="sz-en" data-akcio="nezet" data-ertek="kor"><span class="kicsi">Te is játszol</span><b>' + esc(L.oldalNev(c, 'u' + A.en.azon)) + '</b><span>' + esc(sor) + '</span></button>';
  }
  // egy kör meccsei táblázatban: Játék · pálya | Résztvevők | Eredmény | Állapot
  function szMeccsTablaHtml(k, admin) {
    var c = cfg(), u = utolsok(), l = meccsek().filter(function (m) { return m.kor === k; });
    if (!l.length) return '<div class="sotet"><span class="halv">Ebben a körben nincs meccs.</span></div>';
    var h = '<div class="tabla"><table class="etabla sz-meccsek"><tr><th>Játék · pálya</th><th>Résztvevők</th><th>Eredmény</th><th class="j">Állapot</th></tr>';
    l.forEach(function (m) {
      var st = L.meccsAllapot(m, u), oss = osszegzes(m, st), ny = admin && L.meccsKesz(m);
      var resz = m.oldalak.map(function (o) { return L.oldalRovidNev(c, o); }).join(' – ');
      var tg = m.oldalak.map(function (o) { return L.tagNevek(c, o); }).filter(Boolean).join(' · ');
      h += '<tr' + (ny ? ' data-akcio="javit" data-meccs="' + m.id + '" class="kattint' + (A.javit === m.id ? ' akt' : '') + '"' : '') + '><td><b>' +
        esc((m.cimke ? m.cimke + ' · ' : m.csoport != null ? L.csoportNev(m.csoport) + ' · ' : '') + m.jatek.nev + palyaSzoveg(m)) + '</b></td><td>' + esc(resz) +
        (tg && Number(c.beallit.meret) > 1 ? '<span class="tagok" style="display:block">' + esc(tg) + '</span>' : '') + '</td><td>' + esc(oss || '–') + '</td><td class="j">' + allapotCimke(st, m) + '</td></tr>';
    });
    return h + '</table></div>';
  }
  // ---- Kör ----
  function szKorHtml() {
    var c = cfg(), bal = korTartalom();
    if (!(A.en && c.allapot === 'fut' && !c.lezarva && c.kor)) return '<div class="sz-egy">' + bal + '</div>';
    var tb = L.tempoBlokk(c);
    return '<div class="sz-ketto"><div class="sz-oszlop">' + bal + '</div><div class="sz-oszlop"><span class="kicsi">' + (tb ? 'A rész meccsei' : 'A ' + c.kor + '. kör meccsei') + '</span>' +
      (tb ? tempoListaHtml(tempoA(tb), true) : szMeccsTablaHtml(c.kor, true)) + '</div></div>';
  }
  // ---- Vezérlő három hasábban ----
  function szVezerloHtml() {
    if (A.msz && A.msz.mod === 'fut') return '<div style="max-width:760px">' + mszHtml() + '</div>';
    var c = cfg(), h = '<h1>Vezérlő' + sg(idoMeresE(c.beallit) ? 'kor_inditas|szunet|kor_lezaras' : 'kor_inditas') + '</h1>';
    var oszlop = function (t, o) { return '<div class="sz-oszlop' + (o || '') + '">' + t + '</div>'; };
    if (c.allapot !== 'fut') return h + '<div class="sz-racs"><div class="sotet"><span>A verseny még nincs elindítva. Beállítás, sorsolás és Start a <b>Beállítás</b> fülön.</span></div>' + felretettHtml() + korabbiHtml() + veszelyHtml() + '</div>';
    var R = c.menetrend.length, k = A.adminKor || c.kor || 1;
    var valaszto = korValaszto('adminKor', k, R) + '<span class="kicsi" style="text-transform:none">Kattints egy meccsre a javításhoz.' + sg('allapotok') + '</span>' + szMeccsTablaHtml(k, true);
    if (c.lezarva) return h + '<div class="sz-vez">' + oszlop(lezartFelsoHtml()) + oszlop(valaszto) + oszlop(lezartVisszaHtml() + felretettHtml() + korabbiHtml() + veszelyHtml(), ' c3') + '</div>';
    var tb = c.kor ? L.tempoBlokk(c) : null;
    if (tb) return h + szTempoHtml(tb);
    return h + '<div class="sz-vez">' +
      oszlop(oraHtml() + (!c.kor ? '<button class="gomb fo nagy" data-akcio="kor" data-ertek="kovetkezo">1. kör indítása</button>' : vezGombokHtml()) + idoPanelHtml() + korKezelesHtml() + mszFutGomb()) +
      oszlop(vezSzamlaloHtml(k) + valaszto + vezPihenokHtml(k)) +
      oszlop(vezQrHtml(true) + lezarasHtml() + felreteszHtml() + visszaHtml() + felretettHtml() + korabbiHtml() + veszelyHtml(), ' c3') + '</div>';
  }
  // ---- Saját tempó öt oszlopban ----
  function szTempoHtml(tb) {
    var ta = tempoA(tb), h = '';
    h += '<div class="sz-tfelso"><div class="sz-oszlop">' + oraHtml() + '</div><div class="sz-oszlop">' + tempoVezGombokHtml(tb, ta) + '</div><div class="sz-oszlop">' + idoPanelHtml() + korKezelesHtml() + '</div></div>';
    h += '<div class="sz-tempo">' + [['megy', 'Most játszik'], ['beir', 'Eredményre vár'], ['mehet', 'Mehet'], ['var', 'Vár'], ['kesz', 'Kész']].map(function (x) {
      var l = ta.sorok.filter(function (s) { return s.all === x[0]; });
      return '<div class="sz-oszlop"><span class="kicsi">' + x[1] + ' (' + l.length + ')</span>' +
        (l.length ? '<div class="kartya" style="padding:4px 14px;gap:0">' + l.map(function (s) { return tempoSorHtml(s, true); }).join('') + '</div>' : '<span class="halv sz-ures">–</span>') + '</div>';
    }).join('') + '</div>';
    return h + '<div class="sz-racs">' + vezQrHtml(true) + lezarasHtml() + felreteszHtml() + visszaHtml() + felretettHtml() + korabbiHtml() + veszelyHtml() + '</div>';
  }
  // ---- Menetrend rácsban: sor = kör, oszlop = játék + pálya, a végén „Nem játszik” ----
  function szMenetrendHtml() {
    var c = cfg(), h = '<div class="sor"><h1>Menetrend</h1>' + (c.menetrend ? '<span style="display:flex;align-items:center;gap:6px">' + sg('nyomtatas') + '<button class="gomb masod' + (A.nyMenu ? ' akt' : '') + '" data-akcio="nyMenu">Nyomtatás</button></span>' : '') + '</div>';
    if (c.menetrend && A.nyMenu) h += nyValasztoHtml(c);
    if (!c.menetrend) return h + '<div class="sotet"><span class="halv">A menetrend a sorsolás és a start után jelenik meg.</span></div>';
    var lista = meccsek(), u = utolsok(), R = c.menetrend.length, Kx = K(), U = c.csapatok.length * Kx, oszl = [], ido2 = idoMeresE(c.beallit);
    c.jatekok.forEach(function (j) {
      var p = {};
      lista.forEach(function (m) { if (m.jatekId === j.id && !m.egyszerre) p[m.palya] = 1; });
      var pl = Object.keys(p).map(Number).sort(function (a, b) { return a - b; });
      pl.forEach(function (x) { oszl.push({ jid: j.id, palya: x, nev: j.nev + (pl.length > 1 ? ' · ' + (x + 1) + '.' : '') }); });
    });
    var cella = function (m) {
      var st = L.meccsAllapot(m, u), ny = L.meccsKesz(m), jel = { ok: '✓', felig: '½', utkozes: '!', ures: '' }[st.allapot];
      return '<span class="sz-cella ' + st.allapot + (ny ? ' kattint' : '') + (A.javit === m.id ? ' akt' : '') + '"' + (ny ? ' data-akcio="javit" data-meccs="' + m.id + '"' : '') + '>' +
        (m.cimke ? '<small>' + esc(m.cimke) + '</small>' : m.csoport != null ? '<small>' + esc(L.csoportNev(m.csoport)) + '</small>' : '') +
        esc(m.oldalak.map(function (o) { return L.oldalRovidNev(c, o); }).join(' – ')) + (jel ? ' <b>' + jel + '</b>' : '') + '</span>';
    };
    h += '<div class="sz-nyomtat-mr"><div class="sz-csaknyomt"><b>' + esc(c.nev || 'Versenymotor') + '</b> – menetrend</div><div class="sz-mrkeret"><table class="sz-mr"><tr><th>Kör</th>' +
      oszl.map(function (o) { return '<th>' + esc(o.nev) + '</th>'; }).join('') + '<th>Nem játszik</th></tr>';
    for (var r = 1; r <= R; r++) {
      var kor = c.menetrend[r - 1], sor = lista.filter(function (m) { return m.kor === r; });
      h += '<tr class="' + (r === c.kor && !c.lezarva ? 'akt' : r < (c.kor || 0) ? 'volt' : '') + '"><td class="sz-korfej" data-akcio="szKor" data-ertek="' + r + '"><b>' + r + '. kör</b>' +
        '<small>' + esc([kor.szakasz && kor.szakasz !== 'Csoportkör' ? kor.szakasz : '', ido2 ? percKi(kor.perc) + (Math.round(kor.perc * 60) % 60 ? '' : ' perc') : ''].filter(Boolean).join(' · ')) + '</small></td>';
      if (kor.tipus === 'egyszerre') {
        var okDb = sor.filter(function (m) { return L.meccsAllapot(m, u).allapot === 'ok'; }).length;
        h += '<td colspan="' + (oszl.length + 1) + '"><span class="sz-cella kattint ' + (sor.length && okDb === sor.length ? 'ok' : okDb ? 'felig' : 'ures') + '" data-akcio="szKor" data-ertek="' + r + '">' +
          esc(((jatek(kor.jatek) || {}).nev || '') + ' · mindenki egyszerre · ' + okDb + ' / ' + sor.length + ' beírva') + '</span></td></tr>';
        continue;
      }
      oszl.forEach(function (o) {
        h += '<td>' + sor.filter(function (m) { return m.jatekId === o.jid && m.palya === o.palya; }).map(cella).join('') + '</td>';
      });
      // nem játszik: az aktív egységek, akiknek ebben a körben nincs meccsük (el nem dőlt kieséses körnél nem tudható)
      var pih = [], fuggo = sor.some(function (m) { return !L.meccsKesz(m); });
      if (!fuggo) for (var e = 0; e < U; e++) {
        var van = sor.some(function (m) { return m.oldalak.indexOf('u' + e) >= 0 || m.oldalak.indexOf('t' + Math.floor(e / Kx)) >= 0; });
        if (!van && L.aktivE(c, 'u' + e)) pih.push(L.oldalRovidNev(c, 'u' + e));
      }
      h += '<td class="sz-pih">' + (fuggo ? 'még nem dőlt el' : esc(pih.join(', ')) || '–') + '</td></tr>';
    }
    h += '</table></div><span class="kicsi" style="text-transform:none">✓ elfogadva · ½ fél beírás · ! ütközés · a futó kör kiemelve' + sg('sz_menetrend') + '</span></div>';
    return h + szKorLapokHtml() + '<span class="kicsi" style="text-transform:none">Kattints egy meccsre a javításhoz, a kör nevére a Vezérlőhöz.</span>';
  }
  // ---- Nyomtatás-választó (széles és telefonos nézet közös) ----
  function nyValasztoHtml(c) {
    return '<div class="chipek sz-nymenu"><button class="chip" data-akcio="nyomtat" data-ertek="mr">Teljes menetrend</button>' +
      c.menetrend.map(function (x, i) { return '<button class="chip" data-akcio="nyomtat" data-ertek="k' + (i + 1) + '">' + (i + 1) + '. kör</button>'; }).join('') +
      '<button class="chip" data-akcio="nyomtat" data-ertek="kmind">Minden kör külön lapon</button></div>';
  }
  // ---- Kör-lapok nyomtatáshoz: körönként egy lap, pályánként a párok és a tagok nevével (képernyőn rejtve) ----
  function szKorLapokHtml() {
    var c = cfg(); if (!A.nyKor || !c.menetrend) return '';
    var lista = meccsek(), Kx = K(), U = c.csapatok.length * Kx, ido2 = idoMeresE(c.beallit), sorsz = {};
    c.jatekok.forEach(function (j, i) { sorsz[j.id] = i; });
    var korok = A.nyKor === 'mind' ? c.menetrend.map(function (x, i) { return i + 1; }) : [A.nyKor];
    var oldalHtml = function (o, kesz) {
      var t = kesz ? L.tagNevek(c, o) : '';
      return '<b>' + esc(L.oldalRovidNev(c, o)) + '</b>' + (t ? '<small>' + esc(t) + '</small>' : '');
    };
    var h = '<div class="sz-nyomtat-kor">';
    korok.forEach(function (r) {
      var kor = c.menetrend[r - 1]; if (!kor) return;
      var sor = lista.filter(function (m) { return m.kor === r; }).sort(function (a, b) { return (sorsz[a.jatekId] - sorsz[b.jatekId]) || (a.palya - b.palya); });
      h += '<section class="ny-lap"><div class="ny-cim"><b>' + esc(c.nev || 'Versenymotor') + '</b><span>' + r + '. kör' +
        (kor.szakasz && kor.szakasz !== 'Csoportkör' ? ' · ' + esc(kor.szakasz) : '') + (ido2 ? ' · ' + percKi(kor.perc) + (Math.round(kor.perc * 60) % 60 ? '' : ' perc') : '') + '</span></div>';
      if (kor.tipus === 'egyszerre') {
        h += '<table class="ny-kortabla"><tr><td class="ny-palya">' + esc((jatek(kor.jatek) || {}).nev || '') + '</td><td>Mindenki egyszerre játszik.</td></tr></table></section>';
        return;
      }
      h += '<table class="ny-kortabla">';
      sor.forEach(function (m) {
        var j = m.jatek || {}, kesz = L.meccsKesz(m);
        h += '<tr><td class="ny-palya">' + esc(j.nev || '') + (Number(j.palyak) > 1 ? ' · ' + (m.palya + 1) + '.' : '') + (m.cimke ? '<small>' + esc(m.cimke) + '</small>' : '') + '</td>';
        if (m.oldalak.length === 2) h += '<td class="ny-o">' + oldalHtml(m.oldalak[0], kesz) + '</td><td class="ny-vs">–</td><td class="ny-o">' + oldalHtml(m.oldalak[1], kesz) + '</td>';
        else h += '<td class="ny-o" colspan="3">' + m.oldalak.map(function (o) { return oldalHtml(o, kesz); }).join('<br>') + '</td>';
        h += '</tr>';
      });
      // nem játszik: ugyanaz a számolás, mint a rácsban
      var pih = [];
      if (!sor.some(function (m) { return !L.meccsKesz(m); })) for (var e = 0; e < U; e++) {
        var van = sor.some(function (m) { return m.oldalak.indexOf('u' + e) >= 0 || m.oldalak.indexOf('t' + Math.floor(e / Kx)) >= 0; });
        if (!van && L.aktivE(c, 'u' + e)) pih.push(L.oldalRovidNev(c, 'u' + e));
      }
      h += '</table>' + (pih.length ? '<div class="ny-pih">Nem játszik: ' + esc(pih.join(', ')) + '</div>' : '') + '</section>';
    });
    return h + '</div>';
  }
  // ---- Állás: minden tabella egymás mellett ----
  function szAllasHtml() {
    var c = cfg(), h = '<div class="sor"><h1>Állás</h1><span class="kicsi">' + (c.lezarva ? 'Végeredmény' : c.kor ? c.kor + '. kör' : '') + '</span></div>';
    if (!c.menetrend) return h + '<div class="sotet"><span class="halv">A verseny még nem kezdődött el.</span></div>';
    var mentett = A.allasFul, fulek, tart;
    if (L.bajnoksagE(c)) {
      var b = L.bajnoksagAllas(c, A.szerver.beirasok);
      fulek = b.tabellak.map(function (t, i) { return ['t' + i, L.agrajzFor(c) ? t.nev : 'Tabella']; });
      if (b.agrajz) fulek.push(['ag', 'Ágrajz']);
      tart = function () { return bajnoksagFulHtml(c, b); };
    } else {
      var a = L.allasSzamol(c, A.szerver.beirasok), egyeni = Number(c.beallit.meret) === 1;
      fulek = allasFulek(c, a, egyeni);
      fulek[0][1] = 'Összesített';
      tart = function () { return allasFulHtml(c, a, egyeni); };
    }
    h += '<div class="sz-allas">' + fulek.map(function (f) { A.allasFul = f[0]; return '<div class="sz-oszlop"><h2>' + esc(f[1]) + '</h2>' + tart() + '</div>'; }).join('') + '</div>';
    A.allasFul = mentett;
    return h;
  }
  // ---- Beállítás és Módosítás: a játékszerkesztő a lista mellett ----
  function szSzerkHtml() {
    var j = A.V && A.szerkJatek ? A.V.jatekok.filter(function (x) { return x.id === A.szerkJatek; })[0] : null;
    return j ? '<div class="sz-oszlop sz-szerk">' + jatekSzerk(j, L.egysegSzam(A.V.beallit)) + '</div>' : '';
  }
  function szBeallitasHtml() {
    var h = beallitasHtml(), sz = A.lepes === 3 ? szSzerkHtml() : '';
    return sz ? '<div class="sz-ketto"><div class="sz-oszlop">' + h + '</div>' + sz + '</div>' : '<div class="sz-oszlop sz-lepes sz-l' + A.lepes + '">' + h + '</div>';
  }
  function szModositHtml() {
    var h = modositHtml(), sz = szSzerkHtml();
    return sz ? '<div class="sz-ketto"><div class="sz-oszlop">' + h + '</div>' + sz + '</div>' : '<div class="sz-oszlop sz-lepes sz-mod">' + h + '</div>';
  }

  // =========================================================
  // Események
  // =========================================================
  var AKCIO = {
    nezet: function (d) { A.nezet = d.ertek; A.javit = null; A.urlap = null; if (d.ertek === 'beallitas' && !A.V) vazBetolt(); else lekeres(); },
    uzenetBe: function () { A.uzenet = null; },
    adminBelep: function () { A.pinKell = true; },
    agSzakasz: function (d) { A.agSzakasz = d.ertek; },
    // ---- súgó ----
    sugo: function (d) { A.sugo = A.sugo === d.ertek ? null : d.ertek; },
    sugoZar: function () { A.sugo = null; },
    sugoOldal: function () { if (A.nezet !== 'sugo') A.sugoVissza = A.nezet; A.nezet = 'sugo'; window.scrollTo(0, 0); },
    sugoVissza: function () { A.nezet = A.sugoVissza || 'vezerlo'; A.sugoVissza = null; window.scrollTo(0, 0); },
    sugoKapcs: function () { A.sugoBe = !A.sugoBe; tarIr('vm_sugo', A.sugoBe ? '' : 'ki'); },
    // ---- 8. rész: széles nézet ----
    szelesKapcs: function () { A.szelesBe = !A.szelesBe; tarIr('vm_szeles', A.szelesBe ? '' : 'ki'); window.scrollTo(0, 0); },
    szKor: function (d) { A.adminKor = Number(d.ertek); A.nezet = 'vezerlo'; A.javit = null; A.urlap = null; window.scrollTo(0, 0); },
    // böngésző-nyomtatás: csak a QR-kódok (qr), a menetrend-rács (mr) vagy a kör-lapok (k3 = 3. kör, kmind = mind) kerülnek a lapra (app.css, @media print)
    // a menetrend és a kör-lapok fekvő lapra mennek; nyomtatás közben a széles nézet marad (szelesLehet)
    nyMenu: function () { A.nyMenu = !A.nyMenu; },
    // 12. rész: telefonról / álló iPadről is – a ny-… osztály idejére a széles nézet rajzolódik (szelesLehet), utána vissza.
    // Ha a böngésző nem jelzi a nyomtatás végét (afterprint / print média), keskeny képernyőn a „Vissza” sáv állítja vissza.
    nyomtat: function (d) {
      var e = String(d.ertek), kor = e.charAt(0) === 'k', oszt = e === 'qr' ? 'ny-qr' : kor ? 'ny-kor' : 'ny-mr', gy = document.documentElement, st = null, sav = null, kesz = false;
      var pm = window.matchMedia ? window.matchMedia('print') : null;
      var pmVolt = false, pmFigy = function (ev) { if (!ev) return; if (ev.matches) pmVolt = true; else if (pmVolt) le(); };   // csak ha előbb nyomtatásba váltott
      var le = function () {
        if (kesz) return; kesz = true;
        gy.classList.remove(oszt); window.removeEventListener('afterprint', le);
        if (pm) { try { pm.removeEventListener ? pm.removeEventListener('change', pmFigy) : pm.removeListener(pmFigy); } catch (x) {} }
        if (st && st.parentNode) st.parentNode.removeChild(st);
        if (sav && sav.parentNode) sav.parentNode.removeChild(sav);
        A.nyKor = null; render(true);
      };
      A.nyMenu = false;
      gy.classList.add(oszt);
      if (kor) A.nyKor = e === 'kmind' ? 'mind' : Number(e.slice(1));
      render(true);
      if (e !== 'qr') { st = document.createElement('style'); st.textContent = '@page { size: landscape; margin: 10mm; }'; document.head.appendChild(st); }
      if (MQ && !MQ.matches) {
        sav = document.createElement('button'); sav.className = 'gomb sz-nyvissza'; sav.type = 'button'; sav.textContent = '✕ Vissza (nyomtatás vége)';
        sav.addEventListener('click', le); document.body.appendChild(sav);
      }
      window.addEventListener('afterprint', le);
      if (pm) { try { pm.addEventListener ? pm.addEventListener('change', pmFigy) : pm.addListener(pmFigy); } catch (x) {} }
      setTimeout(function () { try { window.print(); } catch (x) { le(); } }, 100);
    },
    fset: function (d) {
      var f = A.V.formatum, v = d.ertek === 'true' ? true : d.ertek === 'false' ? false : d.ertek;
      if (d.mezo === 'tipus' && v !== 'kor' && (f.tipus || 'kor') === 'kor') f.haladas = 'sajat';   // új formátum: alapból Saját tempó
      f[d.mezo] = v;
      if (d.mezo === 'tipus' && v === 'csoport') { f.csoportok = f.csoportok || 2; f.tovabb = f.tovabb || 2; }
      A.sorsolt = null;
    },
    hangBe: hangBe,
    allasFul: function (d) { A.allasFul = d.ertek; },
    menetrendKor: function (d) { A.menetrendKor = Number(d.ertek); },
    adminKor: function (d) { A.adminKor = Number(d.ertek); },
    beir: function (d) {
      var m = keres(d.meccs), o = d.oldal;
      if (m.paronkent && /^t/.test(o) && A.en && A.en.tipus === 'u') o = 'u' + A.en.azon;   // 13. rész: páronként – a saját párotok eredménye
      urlapNyit([tetel(m, o)], 'csapat');
    },
    biroBeir: function (d) {
      var l = meccsek().filter(function (m) { return m.kor === Number(d.kor) && m.jatekId === A.en.azon && L.meccsKesz(m); }), t = [];
      l.forEach(function (m) { m.oldalak.forEach(function (o) { t.push(tetel(m, o)); }); });
      urlapNyit(t, 'biro');
    },
    urlapBe: function () { A.urlap = null; },
    lep: function (d) { var dd = Number(d.d); lepAllit(d, function (r) { return r + dd; }); },
    // ---- lezárás, mentés, korábbi versenyek ----
    lezar: function () {
      var c = cfg(), hiany = meccsek().filter(function (m) { return L.meccsKesz(m) && L.meccsAllapot(m, utolsok()).allapot !== 'ok'; }).length, hatra = c.menetrend.length - c.kor;
      if (!confirm('Lezárod a versenyt? A beírás leáll, a végeredmény a Korábbi versenyek közé kerül.' + (hatra ? '\nFigyelem: még ' + hatra + ' kör hátravan.' : '') + (hiany ? '\nFigyelem: ' + hiany + ' meccsnek nincs elfogadott eredménye.' : '') + '\nKésőbb visszanyitható.')) return;
      kuld({ action: 'lezar', pin: A.pin }).then(function () { A.archiv = null; A.pdfUrl = null; siker('A verseny lezárva ✓'); return lekeres(); }).catch(function () {});
    },
    visszanyit: function () {
      if (!confirm('Visszanyitod a versenyt? Újra lehet beírni és kört indítani.')) return;
      kuld({ action: 'lezar', pin: A.pin, vissza: true }).then(function () { siker('A verseny visszanyitva ✓'); return lekeres(); }).catch(function () {});
    },
    oklMod: function (d) { A.oklMod = d.ertek; },
    pdf: function (d) {
      var t = d.ertek, b = { action: 'pdf', tipus: t };
      if (t === 'sajat') b.k = A.kod; else b.pin = A.pin;
      if (t === 'jatek') b.jatek = d.jatek;
      if (t === 'oklevel') b.mod = A.oklMod || 'csapat';
      A.pdfFut = t;
      kuld(b).then(function (v) {
        A.pdfFut = null;
        if (v.url) A.pdfUrl = v.url;
        A.pdfUtolso = { nev: v.nev, b64: v.b64 };
        var me = megosztE(), le = letolt(v.nev, v.b64);
        if (v.driveHiba) A.uzenet = { tipus: 'info', szoveg: 'A PDF elkészült, de a Drive-ba nem sikerült menteni: ' + v.driveHiba };
        else if (me) A.uzenet = { tipus: 'ok', szoveg: 'PDF kész: ' + v.nev + (le ? '' : ' – a letöltés helyett használd a Megosztás gombot.'), megoszt: true };
        else if (!le) A.uzenet = { tipus: 'info', szoveg: v.url ? 'A PDF a Drive-ban van (a letöltés ezen a készüléken nem indult el).' : 'A letöltés ezen a készüléken nem indult el.' };
        else siker('PDF kész: ' + v.nev);
        render(true);
      }).catch(function () { A.pdfFut = null; render(true); });
    },
    pdfMegoszt: function () {
      var p2 = A.pdfUtolso; if (!p2) return;
      try { navigator.share({ files: [pdfFajl(p2.nev, p2.b64)], title: p2.nev }).catch(function () {}); }
      catch (e) { A.uzenet = { tipus: 'info', szoveg: 'A megosztás ezen a készüléken nem indult el.' }; }
    },
    mszNyit: function (d) {
      if (d.ertek === 'fut') {
        var c = cfg(), van = {}, fog = {};
        Object.keys(utolsok()).forEach(function (k) { van[k.split('|')[0]] = 1; });
        c.menetrend.forEach(function (k, r) { if (k.meccsek.some(function (m) { return van[m.id]; })) fog[r] = 1; });
        A.msz = { mod: 'fut', mr: masol(c.menetrend), eredeti: masol(c.menetrend), tort: [], val: null, tol: c.kor || 0, foglalt: fog };
      } else A.msz = { mod: 'beallit', mr: masol(A.sorsolt.menetrend), eredeti: masol(A.sorsolt.menetrend), tort: [], val: null, tol: 0, foglalt: null };
      window.scrollTo(0, 0);
    },
    mszOldal: function (d) {
      var M = A.msz, r = Number(d.r), mi = Number(d.m), oi = Number(d.o), v = M.val;
      if (!v || v.r !== r) { M.val = { r: r, m: mi, o: oi }; return; }
      if (v.m === mi) { M.val = v.o === oi ? null : { r: r, m: mi, o: oi }; return; }
      var k = M.mr[r], a = k.meccsek[v.m].oldalak[v.o], b = k.meccsek[mi].oldalak[oi];
      if (a.charAt(0) !== b.charAt(0)) { A.uzenet = { tipus: 'hiba', szoveg: 'Egység csak egységgel, csapat csak csapattal cserélhető.' }; M.val = null; return; }
      M.tort.push(masol(M.mr));
      k.meccsek[v.m].oldalak[v.o] = b; k.meccsek[mi].oldalak[oi] = a; M.val = null;
    },
    mszKor: function (d) {
      var M = A.msz, r = Number(d.r), q = r + Number(d.ertek);
      if (!mszKorOk(r) || !mszKorOk(q)) return;
      M.tort.push(masol(M.mr));
      var x = M.mr[r]; M.mr[r] = M.mr[q]; M.mr[q] = x;
      [r, q].forEach(function (i) { M.mr[i].meccsek.forEach(function (m) { m.id = (i + 1) + m.id.slice(m.id.indexOf('-')); }); });   // az azonosító a kör sorszámával kezdődik
      M.val = null;
    },
    mszVissza: function () { var M = A.msz; if (M.tort.length) { M.mr = M.tort.pop(); M.val = null; } },
    mszEredeti: function () { var M = A.msz; if (M.tort.length && confirm('Minden kézi módosítás elvész. Vissza az eredetihez?')) { M.mr = masol(M.eredeti); M.tort = []; M.val = null; } },
    mszMegse: function () { if (!A.msz.tort.length || confirm('Kilépsz mentés nélkül? A kézi módosítások elvesznek.')) A.msz = null; },
    mszKesz: function () {
      var M = A.msz, jel = mszJel();
      if (jel.hibak.length) return;
      if (M.mod === 'beallit') {
        if (jel.ismetles && A.sorsolt.jelentes.ismetles) jel.ismetles.korlat = A.sorsolt.jelentes.ismetles.korlat;
        A.sorsolt.menetrend = M.mr; A.sorsolt.jelentes = jel; A.sorsolt.kezi = true; A.sorsolt.elfogadva = false; A.msz = null;
        if (M.tort.length) siker('A kézi módosítások átvéve ✓');
        return;
      }
      if (!M.tort.length) { A.msz = null; return; }
      if (!confirm('Mented a hátralévő körök új beosztását? A telefonok pár másodpercen belül az újat látják.')) return;
      var c = cfg();
      kuld({ action: 'modosit', pin: A.pin, vazlat: { nev: c.nev, beallit: c.beallit, jatekok: c.jatekok, csapatok: c.csapatok, formatum: c.formatum }, menetrend: M.mr, agrajzok: null, rovidit: !!c.rovidit })
        .then(function () { A.msz = null; siker('A menetrend mentve ✓'); return lekeres(); })
        .catch(function () { return lekeres(); });
    },
    linkMasol: function (d) {
      var link = megosztLink(d.ertek);
      try { navigator.clipboard.writeText(link).then(function () { siker('Link a vágólapon ✓'); render(false); }, function () {}); } catch (e) {}
      A.uzenet = { tipus: 'info', szoveg: 'Megosztható link: ' + link };
    },
    archiv: function () { kuld({ action: 'archivLista', pin: A.pin }).then(function (v) { A.archiv = v.lista; render(true); }).catch(function () {}); },
    archivBe: function () { A.archiv = null; },
    // ---- 9. rész: félretett versenyek, a kör újrakezdése ----
    felretesz: function () {
      felreteszKuld('Milyen néven tegyem félre a versenyt?').then(function (nev) {
        if (!nev) { render(true); return; }
        A.nezet = 'vezerlo'; siker('Félretéve: „' + nev + '”. Folytatás: Vezérlő → Félretett versenyek.');
        return lekeres().then(function () { return AKCIO.felretettLista(); });
      }).catch(function () {});
    },
    felretettLista: function () { return kuld({ action: 'felretettLista', pin: A.pin }).then(function (v) { A.felretett = v.lista; render(true); }).catch(function () {}); },
    felretettBe: function () { A.felretett = null; A.felreValaszt = null; },
    felreMegse: function () { A.felreValaszt = null; },
    felretettTorol: function (d) {
      var x = (A.felretett || []).filter(function (r) { return r.id === d.ertek; })[0];
      if (!x || !confirm('Törlöd a(z) „' + x.nev + '” félretett versenyt? Minden eredménye elvész, és nem lesz folytatható.')) return;
      kuld({ action: 'felretettTorol', pin: A.pin, id: x.id }).then(function () { return AKCIO.felretettLista(); }).catch(function () {});
    },
    felretettFolytat: function (d) {
      var x = (A.felretett || []).filter(function (r) { return r.id === d.ertek; })[0], c = cfg();
      if (!x) return;
      // körös verseny félbemaradt körrel: előbb a kérdés (Megtartjuk / Elölről)
      if (x.kerdes && !d.mod) { A.felreValaszt = x.id; return; }
      var elotte = Promise.resolve(true), eldob = false;
      if (c.allapot === 'fut' && c.lezarva) {
        if (!confirm('A mostani verseny le van zárva (a végeredménye megvan a Korábbi versenyek között). A folytatáshoz a mostani verseny lekerül. Mehet?')) return;
        eldob = true;
      } else if (c.allapot === 'fut') elotte = felreteszKuld('Most fut egy verseny – előbb félreteszem. Milyen néven?');
      else if ((c.jatekok || []).length && !confirm('A most beállítás alatt álló verseny vázlata elvész (sablonként előbb elmenthető). Mehet a folytatás?')) return;
      elotte.then(function (rendben) {
        if (!rendben) { render(true); return; }
        return kuld({ action: 'felretettFolytat', pin: A.pin, id: x.id, mod: d.mod || 'megtart', eldob: eldob }).then(function (v) {
          A.felretett = null; A.felreValaszt = null; A.kodok = null; A.V = null; A.M = null; A.sorsolt = null; A.javit = null; A.urlap = null; A.adminKor = null; A.utolsoFazis = {}; A.nezet = 'vezerlo';
          siker('Folytatódik: „' + v.nev + '”. Az óra szünetben áll – a Folytatás gombbal indul.');
          return lekeres();
        });
      }).catch(function () {});
    },
    // ---- 13. rész: körkezelés ----
    kkPanel: function () { A.kkNyit = !A.kkNyit; A.kkVissza = false; },
    kkKor: function (d) { A.kkKor = Number(d.ertek); },
    kkVisszaBe: function () { A.kkVissza = false; },
    kkVissza: function () {
      var c = cfg(), tort = c.korTort || [], s = tort[tort.length - 1], vk = [], i;
      if (!s) return;
      for (i = s.kor + 1; i <= c.kor; i++) vk.push(i);
      if (kkTorlendo(kkKorIds(function (m) { return vk.indexOf(m.kor) >= 0; })).db) { A.kkVissza = true; return; }   // van eredmény: Törlöm / Megtartom
      if (!confirm('Visszavonod a(z) ' + c.kor + '. kört? ' + (s.kor ? 'Visszaáll a(z) ' + s.kor + '. kör.' : 'Visszaáll az 1. kör előtti állapot.'))) return;
      kkKuld({ cmd: 'vissza', torol: true }, 'A(z) ' + c.kor + '. kör visszavonva');
    },
    kkVisszaKuld: function (d) {
      var c = cfg();
      if (d.ertek === 'torol' && !confirm('Visszavonod a(z) ' + c.kor + '. kört, és törlöd a benne beírt eredményeket? Ez nem vonható vissza.')) return;
      kkKuld({ cmd: 'vissza', torol: d.ertek === 'torol' }, 'A(z) ' + c.kor + '. kör visszavonva' + (d.ertek === 'torol' ? ', az eredményei törölve' : ', az eredményei megmaradtak'));
    },
    kkNullaz: function (d) {
      var k = Number(d.ertek), t = kkTorlendo(kkKorIds(function (m) { return m.kor === k; }));
      if (!confirm('Törlöd a(z) ' + k + '. kör eredményeit? ' + t.db + ' meccs eredménye törlődik' + kkReszlet(t) + ', a pihenő-választásokkal együtt. A mostani kör és az óra megy tovább. Ez nem vonható vissza.')) return;
      kkKuld({ cmd: 'nullaz', kor: k }, 'A(z) ' + k + '. kör eredményei törölve');
    },
    kkUjra: function (d) {
      var k = Number(d.ertek), t = kkTorlendo(kkKorIds(function (m) { return m.kor >= k; }));
      if (!confirm('Újrakezditek a versenyt a(z) ' + k + '. körtől? A(z) ' + k + '. és minden későbbi kör eredménye törlődik (' + t.db + ' meccs' + kkReszlet(t) + '), és a(z) ' + k + '. kör most újraindul. A korábbi körök maradnak. Ez nem vonható vissza.')) return;
      kkKuld({ cmd: 'ujraTol', kor: k }, 'Újrakezdve a(z) ' + k + '. körtől');
    },
    meccsVissza: function () {
      var c = cfg(), m = keres(A.javit), t = kkTorlendo(fuggo(c, [m.id]));
      if (!confirm('Visszaállítod ezt a meccset? Minden beírása törlődik' + (t.db > 1 ? ', a tőle függő kieséses meccsekével együtt (' + t.db + ' meccs)' : '') + '. Ez nem vonható vissza.')) return;
      kkKuld({ cmd: 'meccs', meccs: m.id }, 'A meccs visszaállítva');
    },
    korUjra: function () {
      var c = cfg();
      if (!confirm('Újrakezditek a(z) ' + c.kor + '. kört? A kör eddig beírt eredményei törlődnek, az óra a teljes idővel újraindul. A korábbi körök eredményei maradnak.')) return;
      kuld({ action: 'korUjra', pin: A.pin, varKor: c.kor }).then(function (v) { A.sajatValt = v.valt; A.utolsoFazis = {}; A.pihenVaz = {}; siker('A ' + c.kor + '. kör újraindult ✓'); return lekeres(); }).catch(function () { return lekeres(); });
    },
    archivTorol: function (d) {
      var x = (A.archiv || []).filter(function (r) { return r.id === d.ertek; })[0];
      if (!x || !confirm('Törlöd a(z) „' + x.nev + '” mentett végeredményét? A megosztott linkje sem fog működni.')) return;
      kuld({ action: 'archivTorol', pin: A.pin, id: x.id }).then(function () { return AKCIO.archiv(); }).catch(function () {});
    },
    // ---- idő és befejezés ----
    idoPanel: function () { A.idoNyitva = !A.idoNyitva; },
    idoKapcs: function () { kuld({ action: 'ido', pin: A.pin, idomeres: !idoMeresE(cfg().beallit) }).then(function () { A.utolsoFazis = {}; return lekeres(); }).catch(function () {}); },
    idoDelta: function (d) { kuld({ action: 'ido', pin: A.pin, deltaMp: Number(d.ertek) }).then(function () { return lekeres(); }).catch(function () {}); },
    idoMost: function () {
      var mp = ppmmMp('most', null);
      if (mp == null) { A.uzenet = { tipus: 'hiba', szoveg: 'Írd be, mennyi idő legyen hátra (perc : mp).' }; return; }
      kuld({ action: 'ido', pin: A.pin, hatraMp: mp }).then(function () { delete idoT().be.most; siker('A kör ideje beállítva ✓'); return lekeres(); }).catch(function () {});
    },
    idoKorok: function () {
      var korok = { jatek: {} }, hiba = null;
      korFajtak().forEach(function (f) {
        var mp = ppmmMp('k:' + f.kulcs, f.perc);
        if (mp == null || mp < 10) { hiba = f.nev + ': legalább 10 mp kell.'; return; }
        if (f.kulcs === 'allomas') korok.allomas = mp / 60; else korok.jatek[f.kulcs.slice(2)] = mp / 60;
      });
      if (hiba) { A.uzenet = { tipus: 'hiba', szoveg: hiba }; return; }
      kuld({ action: 'ido', pin: A.pin, korok: korok }).then(function () { var be = idoT().be; Object.keys(be).forEach(function (k) { if (k.indexOf('k:') === 0) delete be[k]; }); siker('Körhossz mentve ✓'); return lekeres(); }).catch(function () {});
    },
    idoTervMent: function () {
      var t = idoTerv();
      if (!t || !t.ok) return;
      var korok = { jatek: {} };
      Object.keys(t.uj).forEach(function (k) { if (k === 'allomas') korok.allomas = t.uj[k] / 60; else korok.jatek[k.slice(2)] = t.uj[k] / 60; });
      kuld({ action: 'ido', pin: A.pin, korok: korok, valtasPerc: valtErtek() }).then(function () { var T = idoT(); T.be = {}; T.ora = ''; T.mulva = ''; T.valt = null; siker('Időterv mentve ✓'); return lekeres(); }).catch(function () {});
    },
    elhagy: function () {
      var K2 = Math.min(idoT().elhagy, elhagyhato());
      if (K2 < 1 || !confirm('Az utolsó ' + K2 + ' kör kimarad a versenyből. A lejátszott körök és az eredmények maradnak. Mehet?')) return;
      elhagyMent(K2, '% kör elhagyva ✓');
    },
    befejez: function () {
      var c = cfg(), eh = elhagyhato(), marad = jovoKorok().length - eh;
      if (!eh || !confirm('A verseny a mostani (' + c.kor + '.) körrel véget ér: ' + eh + ' hátralévő kör kimarad.' + (marad ? '\n' + marad + ' kieséses / csoportkörös kör megmarad: játsszátok le, vagy az Admin döntéssel zárd le.' : '') + '\nA végeredmény a lejátszott meccsekből számolódik. Mehet?')) return;
      elhagyMent(eh, 'A verseny lezárva: % kör kimaradt.');
    },
    valaszt: function (d) {
      var v = d.ertek === 'true' ? true : d.ertek === 'false' ? false : /^\d+$/.test(d.ertek) ? Number(d.ertek) : d.ertek;
      var te = A.urlap.tetelek[Number(d.t)];
      te.adat[d.mezo] = v;
      if (d.mezo === 'tovabb' && (te.m.jatek.eredmeny || {}).mod === 'gyd') te.adat.e = v ? 'gy' : 'v';
    },
    kuldes: function () {
      var U = A.urlap;
      for (var i = 0; i < U.tetelek.length; i++) {
        var t0 = U.tetelek[i];
        if (!L.ervenyesAdat(t0.m.jatek, t0.adat, t0.m.kieses)) {
          A.uzenet = { tipus: 'hiba', szoveg: t0.m.kieses && typeof t0.adat.tovabb !== 'boolean' ? 'Jelöljétek meg, ki jutott tovább.' : 'Hibás érték: ' + L.oldalNev(cfg(), t0.oldal) + ' – nézd át.' };
          return;
        }
      }
      var tl = U.tetelek.map(function (te) { return { meccs: te.m.id, oldal: te.oldal, adat: te.adat }; });
      kuld(U.mod === 'admin' ? { action: 'adminBeir', pin: A.pin, tetelek: tl } : { action: 'beir', k: A.kod, tetelek: tl, kv: A.korValtT || 0 })
        .then(function () { A.urlap = null; siker('Elküldve ✓'); return lekeres(); })
        .catch(function (e) { if (/^Közben az Admin/.test(e && e.message || '')) { A.urlap = null; lekeres(); } });
    },
    pihenValaszt: function (d) {
      var v = A.pihenVaz[d.kulcs], r = d.kulcs.split('|');
      if (!v) { var pv = L.pihenoValasztas(cfg(), A.szerver.beirasok, Number(r[0]), r[1]); v = A.pihenVaz[d.kulcs] = pv ? pv.valasztott.slice() : []; }
      var i = v.indexOf(d.id);
      if (i >= 0) v.splice(i, 1); else { v.push(d.id); while (v.length > Number(d.db)) v.shift(); }
    },
    pihenMent: function (d) {
      var kulcs = d.kor + '|' + d.oldal;
      kuld({ action: 'beir', k: A.kod, kv: A.korValtT || 0, tetelek: [{ meccs: L.pihenoKulcs(Number(d.kor)), oldal: d.oldal, adat: { pihen: A.pihenVaz[kulcs] } }] })
        .then(function () { delete A.pihenVaz[kulcs]; siker('Pihenő mentve ✓'); return lekeres(); });
    },
    kodMent: function () {
      var v = (document.getElementById('kodmezo').value || '').trim().toUpperCase();
      if (!v) return;
      A.kod = v; A.en = null; A.kodHibas = false; tarIr('vm_kod', v); lekeres();
    },
    pinBe: function () {
      var v = document.getElementById('pinmezo').value;
      A.pin = v;
      kuld({ action: 'pin', pin: v }).then(function () {
        A.admin = true; A.pinKell = false; tarIr('vm_pin', v);
        A.nezet = cfg().allapot === 'fut' ? 'vezerlo' : 'beallitas'; if (A.nezet === 'beallitas') vazBetolt(); render(true);
      }).catch(function () { A.pin = ''; });
    },
    pinMegse: function () { A.pinKell = false; },
    kilep: function () { A.admin = false; A.pin = ''; tarIr('vm_pin', ''); A.nezet = 'kor'; A.kodok = null; },
    // ---- 7. rész: Admin-játékos, saját tempó, Kör vége ----
    enVagyok: function (d) { A.kod = d.ertek; A.en = null; A.kodHibas = false; tarIr('vm_kod', A.kod); siker('Mostantól a Kör fülön a saját meccsed is látszik ✓'); lekeres(); },
    enNem: function () { A.kod = ''; A.en = null; A.kodHibas = false; tarIr('vm_kod', ''); },
    indul: function (d) {
      kuld(d.admin ? { action: 'indul', pin: A.pin, meccs: d.meccs } : { action: 'indul', k: A.kod, meccs: d.meccs }).then(function () { return lekeres(); }).catch(function () { lekeres(); });
    },
    korVegeSet: function (d) { kuld({ action: 'ido', pin: A.pin, korVege: d.ertek }).then(function () { return lekeres(); }).catch(function () {}); },
    korVegeMp: function () {
      var mp = idoT().kv;
      if (mp == null) return;
      if (mp < 5 || mp > 600) { A.uzenet = { tipus: 'hiba', szoveg: 'A várakozás 5 mp és 10 perc között lehet.' }; return; }
      kuld({ action: 'ido', pin: A.pin, korVegeMp: mp }).then(function () { idoT().kv = null; siker('Várakozás beállítva ✓'); return lekeres(); }).catch(function () {});
    },
    tempoPerc: function () {
      var mp = ppmmMp('tempo', null);
      if (mp == null || mp < 10) { A.uzenet = { tipus: 'hiba', szoveg: 'Írd be a meccs hosszát (perc : mp, legalább 10 mp).' }; return; }
      kuld({ action: 'ido', pin: A.pin, tempoPerc: mp / 60 }).then(function () { delete idoT().be.tempo; siker('Meccshossz beállítva ✓'); return lekeres(); }).catch(function () {});
    },
    tempoStop: function (d) {
      if (d.ertek === '1' && !confirm('Befejezés most: új meccs nem indul, a futó meccsek befejeződnek, a többi kimarad. Mehet?')) return;
      kuld({ action: 'ido', pin: A.pin, tempoStop: d.ertek === '1' }).then(function () { return lekeres(); }).catch(function () {});
    },
    tempoVege: function (d) {
      var p = d.ertek === '0' ? 0 : Number(idoT().tmulva);
      if (d.ertek !== '0' && !(p > 0)) { A.uzenet = { tipus: 'hiba', szoveg: 'Írd be, hány perc múlva legyen vége.' }; return; }
      kuld({ action: 'ido', pin: A.pin, tempoVegeMp: Math.round(p * 60) }).then(function () { idoT().tmulva = ''; return lekeres(); }).catch(function () {});
    },
    kor: function (d) {
      var c = cfg();
      if (d.ertek === 'kovetkezo' && c.kor && !confirm((L.tempoBlokk(c) ? 'Indul a(z) ' + L.kovKor(c) + '. kör? A saját tempós rész be nem fejezett meccsei később is beírhatók.' : (c.kor + 1) + '. kör indítása?') + korHianySzoveg(c))) return;
      if (d.ertek === 'lezar' && !confirm('Lezárod a kört? Az óra 0-ra áll.')) return;
      kuld({ action: 'kor', pin: A.pin, cmd: d.ertek, varKor: c.kor || 0 }).then(function () { A.adminKor = null; return lekeres(); }).catch(function () { return lekeres(); });
    },
    javit: function (d) { A.javit = d.meccs; },
    // 13. rész: „Javítsd N-re” (páratlan meccsszám) – beállításnál újrasorsol, futó verseny módosításánál újra ment
    hanyszorJavit: function (d) {
      var j = (A.V && A.V.jatekok || []).filter(function (x) { return x.id === d.jatek; })[0];
      if (!j) return;
      j.hanyszor = Number(d.ertek); A.uzenet = null; A.sorsolt = null;
      if (A.M) AKCIO.modositMent(); else if (A.lepes === 5) AKCIO.sorsol();
    },
    torlesKapcs: function () { A.eredmTorol = !A.eredmTorol; },
    visszaBeall: function () {
      if (!A.eredmTorol) { modNyit(false); return; }
      var v = prompt('Az eredmények törlődnek, a verseny az 1. körtől indul. Ha biztos vagy, írd be: TÖRLÉS');
      if (v === null) return;
      kuld({ action: 'ujrakezd', pin: A.pin, megerosites: v.trim().toUpperCase(), teljes: false })
        .then(function () { A.eredmTorol = false; A.utolsoFazis = {}; return lekeres(); }).then(function () { modNyit(true); render(true); }).catch(function () {});   // a hibát a kuld már kiírta
    },
    helye: function (d) { A.M.helye = d.ertek; },
    modKi: function (d) { var c = A.V.csapatok[Number(d.ertek)]; if (c.ki) delete c.ki; else c.ki = true; },
    modUj: function () {
      var K2 = L.egysegSzam(A.V.beallit), egyeni = Number(A.V.beallit.meret) === 1, db = egyeni ? 1 : K2 > 1 ? Number(A.V.beallit.bontas) : Number(A.V.beallit.meret), uj = { nev: '', egysegek: [] };
      for (var k = 0; k < K2; k++) { var tg = []; for (var i = 0; i < db; i++) tg.push(''); uj.egysegek.push({ nev: '', tagok: tg }); }
      A.V.csapatok.push(uj);
    },
    modTag: function (d) {
      var r = d.ertek.split('|'), e = A.V.csapatok[Number(r[0])].egysegek[Number(r[1])];
      if (r[2] === '1') e.tagok.push(''); else if (e.tagok.length > 1) e.tagok.pop();
    },
    modositBe: function () { A.M = null; A.V = null; A.szerkJatek = null; A.nezet = 'vezerlo'; },
    modositMent: function () {
      var c = cfg(), V = A.V, M2 = A.M, van = {}, K2 = L.egysegSzam(V.beallit);
      var ujKod = V.csapatok.reduce(function (n, x, t) { var o = c.csapatok[t]; return n + (!x.ki && (!o || o.ki) ? K2 : 0); }, 0);
      V.jatekok.forEach(function (j) { van[j.id] = 1; });
      var torolt = c.jatekok.filter(function (j) { return !van[j.id]; }).map(function (j) { return j.nev; });
      A.uzenet = { tipus: 'info', szoveg: 'A menetrend készül és ellenőrződik…' }; render(true);
      // előbb friss állapot: közben indulhatott új kör (a lejátszott körök nem változhatnak)
      lekeres().then(function () { setTimeout(function () {
        var f;
        c = cfg();
        try { f = SR.folytatas(c, V, A.szerver.beirasok, { helye: M2.helye, ido: 2500 }); } catch (e) { f = { hiba: 'Sorsolási hiba: ' + e.message }; }
        A.uzenet = null;
        if (!f.hiba && f.jelentes.hibak.length) f.hiba = f.jelentes.hibak[0];
        if (f.hiba) { A.uzenet = { tipus: 'hiba', szoveg: f.hiba, javit: f.javit || null }; render(true); return; }
        var sz = (torolt.length ? 'Törlődik: ' + torolt.join(', ') + ' – a meccseivel és az eredményeivel együtt.\n' : '') +
          (f.maradt ? '' : 'A hátralévő körök újrasorsolódnak.\n') +
          (f.extraKorok ? f.extraKorok + ' új kör ' + (M2.helye === 'most' ? 'jön most.' : 'kerül a végére.') + '\n' : '') +
          (ujKod ? ujKod + ' új QR-kód kell (Vezérlő → Linkek és QR-kódok).\n' : '') +
          (f.jelentes.figyelmeztetesek.length ? f.jelentes.figyelmeztetesek.join('\n') + '\n' : '') +
          'A verseny ' + f.menetrend.length + ' körös lesz. Mehet?';
        var ne3 = nevEllenor(V);
        if (ne3.length) sz = 'Figyelem, a nevekkel gond lehet:\n' + ne3.slice(0, 10).join('\n') + (ne3.length > 10 ? '\n… és még ' + (ne3.length - 10) : '') + '\n\n' + sz;
        if (!confirm(sz)) { render(true); return; }
        kuld({ action: 'modosit', pin: A.pin, vazlat: { nev: V.nev, beallit: V.beallit, jatekok: V.jatekok, csapatok: V.csapatok, formatum: V.formatum }, menetrend: f.menetrend, agrajzok: f.agrajzok, rovidit: f.rovidit })
          .then(function () { A.M = null; A.V = null; A.szerkJatek = null; A.nezet = 'vezerlo'; siker('Módosítás mentve ✓'); return lekeres(); }).catch(function () {});
      }, 50); });
    },
    teljesUjra: function () {
      if (!confirm('Új sorsolás és új QR-kódok kellenek – a régi kódok érvénytelenek lesznek. Mehet?')) return;
      kuld({ action: 'ujrakezd', pin: A.pin, megerosites: 'TÖRLÉS', teljes: true })
        .then(function () { A.M = null; A.V = null; A.kodok = null; A.sorsolt = null; A.nezet = 'beallitas'; return lekeres(); })
        .then(function () { A.lepes = 2; vazBetolt(); render(true); }).catch(function () {});
    },
    javitBe: function () { A.javit = null; },
    adminUrlap: function (d) { urlapNyit([tetel(keres(A.javit), d.oldal)], 'admin'); },
    dont: function (d) { kuld({ action: 'adminBeir', pin: A.pin, tetelek: [{ meccs: A.javit, oldal: 'admin', adat: d.ertek ? { gyoztes: d.ertek } : null }] }).then(function () { return lekeres(); }); },
    kodok: function () { kuld({ action: 'kodok', pin: A.pin }).then(function (v) { A.kodok = v.kodok; render(true); }); },
    kodokBe: function () { A.kodok = null; },
    torles: function () {
      var v = prompt('Minden adat törlődik (a saját sablonok maradnak). Ha biztos vagy, írd be: TÖRLÉS');
      if (v === null) return;
      kuld({ action: 'torles', pin: A.pin, megerosites: v.trim().toUpperCase() }).then(function () {
        A.kodok = null; A.V = null; A.en = null; A.sorsolt = null; A.lepes = 1; A.nezet = 'beallitas'; siker('Minden törölve.'); return lekeres();
      });
    },
    // ---- beállítás ----
    lepes: function (d) { var n = Number(d.ertek); if (n < 1) return; if (n > 1 && !A.V) return; A.lepes = n; A.szerkJatek = null; window.scrollTo(0, 0); },
    tovabb: function () {
      if (A.lepes === 2 && !L.csapatBeosztas(A.V.beallit.jatekosok, A.V.beallit.meret, A.V.beallit.maradek)) { A.uzenet = { tipus: 'hiba', szoveg: 'Ebből a létszámból nem jön ki érvényes beosztás.' }; return; }
      if (A.lepes === 4) { var ne = nevEllenor(A.V); if (ne.length && !confirm('Ellenőrizd a neveket:\n\n' + ne.slice(0, 15).join('\n') + (ne.length > 15 ? '\n… és még ' + (ne.length - 15) : '') + '\n\nÍgy is továbblépsz?')) return; }
      vazMent().then(function () { A.lepes++; A.szerkJatek = null; A.uzenet = null; window.scrollTo(0, 0); render(true); });
    },
    sablon: function (d) { sablonBetolt(SB.LISTA.filter(function (s) { return s.id === d.ertek; })[0], false); },
    sajatSablon: function (d) { var s = A.sablonok[Number(d.ertek)]; sablonBetolt({ nev: s.adat.nev || s.nev, beallit: s.adat.beallit, jatekok: s.adat.jatekok, formatum: s.adat.formatum }, true); },
    // sablon szerkesztése: betöltés, és a mentés ugyanezt a nevet ajánlja fel
    sablonSzerk: function (d) { var s = A.sablonok[Number(d.ertek)]; AKCIO.sajatSablon(d); A.sablonNev = s.nev; siker('Szerkesztés: „' + s.nev + '” – a Mentés saját sablonként felülírja'); },
    sablonTorol: function (d) {
      var s = A.sablonok[Number(d.ertek)];
      if (!confirm('Törlöd a(z) „' + s.nev + '” sablont?')) return;
      kuld({ action: 'sablonTorol', pin: A.pin, nev: s.nev }).then(function () { A.sablonok = null; render(true); });
    },
    sablonMent: function () {
      var n = prompt('A sablon neve:', A.sablonNev || A.V.nev || '');
      if (!n) return;
      n = n.trim();
      // azonos név: a szerver előbb jelzi, felülírás csak megerősítés után
      var ment = function (felulir) {
        return kuld({ action: 'sablonMent', pin: A.pin, nev: n, vazlat: A.V, felulir: felulir }).then(function (v) {
          if (v.letezik) { if (confirm('Már van „' + n + '” nevű sablon. Felülírod?')) return ment(true); return; }
          A.sablonok = null; A.sablonNev = n; siker('Sablon mentve ✓');
        });
      };
      ment(false).catch(function () {});
    },
    vset: function (d) {
      var b = A.V.beallit, v = /^\d+$/.test(d.ertek) ? Number(d.ertek) : d.ertek === 'true' ? true : d.ertek === 'false' ? false : d.ertek;
      var allit = function () {
        b = A.V.beallit; b[d.mezo] = v;
        if (d.mezo === 'meret') { if (v === 1) b.bontas = 1; else if (Math.floor(v / Number(b.bontas || 1)) < 2) b.bontas = 1; }
      };
      if (['meret', 'maradek', 'bontas'].indexOf(d.mezo) >= 0) { if (!meretezBiztos(allit)) return; }
      else allit();
      A.sorsolt = null;
    },
    szerk: function (d) { A.szerkJatek = d.ertek || null; },
    // játék fel/le a listában (= a lejátszás sorrendje „Ahogy beírtam” módban, és az Állás fülek sorrendje)
    jatekMozgat: function (d) {
      var r = d.ertek.split('|'), i = Number(r[0]), c = i + Number(r[1]), l = A.V.jatekok;
      if (c < 0 || c >= l.length) return;
      var x = l[i]; l[i] = l[c]; l[c] = x; A.sorsolt = null;
    },
    mindenki: function () {
      var j = A.V.jatekok.filter(function (x) { return x.id === A.szerkJatek; })[0];
      j.hanyszor = mindenkiSzam(A.V, j); A.sorsolt = null;
    },
    ujJatek: function () {
      var id; do { id = 'J' + Math.floor(Math.random() * 1e6); } while (A.V.jatekok.some(function (j) { return j.id === id; }));
      A.V.jatekok.push({ id: id, nev: 'Új játék', tipus: 'parharc', szint: 'egyseg', palyak: 1, hanyszor: 1, egyszerre: false, eredmeny: { mod: 'gyd', szam: null }, beiras: 'sajat', ertek: 'osszeg', maxPont: 12, kiegyenlit: true });
      A.szerkJatek = id; A.sorsolt = null;
    },
    jatekTorol: function () {
      if (!confirm('Törlöd ezt a játékot?')) return;
      A.V.jatekok = A.V.jatekok.filter(function (j) { return j.id !== A.szerkJatek; }); A.szerkJatek = null; A.sorsolt = null;
    },
    jset: function (d) {
      var j = A.V.jatekok.filter(function (x) { return x.id === A.szerkJatek; })[0];
      jatekBeallit(j, d.mezo, d.ertek); A.sorsolt = null;
    },
    // 13. rész: ugyanazokkal a csapat-helyekkel tovább keres (kb. 10 mp); csak a jobbat tartja meg
    sorsolTovabb: function () {
      var regi = A.sorsolt;
      A.sorsolasFut = true; render(true);
      setTimeout(function () {
        var uj = null;
        try { uj = SR.general(A.V, { ido: 12000, tovabb: true }); } catch (e) { uj = null; }
        var pont = function (x) { var i = x.jelentes.ismetles || {}; return 10 * (i.par || 0) + 3 * (i.csapat || 0); };
        var jobb = uj && !uj.hiba && !uj.jelentes.hibak.length && ((uj.jelentes.korok <= regi.jelentes.korok && pont(uj) < pont(regi)) || (uj.jelentes.korok < regi.jelentes.korok && pont(uj) <= pont(regi)));
        A.sorsolasFut = false;
        if (jobb) { A.sorsolt = uj; siker('Jobbat találtam ✓'); vazMent().catch(function () {}); }
        else { A.sorsolt = regi; A.uzenet = { tipus: 'info', szoveg: 'Nem találtam jobbat – a mostani menetrend maradt.' }; }
        render(true);
      }, 50);
    },
    ismElfogad: function () { if (A.sorsolt) A.sorsolt.elfogadva = true; },
    sorsol: function () {
      A.sorsolasFut = true; A.sorsolt = null; render(true);
      setTimeout(function () {
        try {
          A.V.csapatok = SR.csapatSorsolas(A.V.csapatok);
          A.sorsolt = SR.general(A.V, { ido: 3000 });
        } catch (e) { A.sorsolt = { hiba: 'Sorsolási hiba: ' + e.message }; }
        A.sorsolasFut = false; render(true);
        vazMent().catch(function () {});
      }, 50);
    },
    start: function () {
      var isz = ismSzam(A.sorsolt);
      if (isz && !A.sorsolt.elfogadva && !confirm('A menetrendben ' + isz + ' ismétlődő párosítás van (lásd fent). Így indítod?')) return;
      var ne2 = nevEllenor(A.V);
      if (!confirm((ne2.length ? 'Figyelem, a nevekkel gond lehet:\n' + ne2.slice(0, 10).join('\n') + (ne2.length > 10 ? '\n… és még ' + (ne2.length - 10) : '') + '\n\n' : '') + 'START: a csapatok és a menetrend zárolva lesznek, és elkészülnek a kódok. Mehet?')) return;
      vazMent().then(function () { return kuld({ action: 'start', pin: A.pin, menetrend: A.sorsolt.menetrend, agrajz: A.sorsolt.agrajz || null, agrajzok: A.sorsolt.agrajzok || null }); })
        .then(function () { A.nezet = 'vezerlo'; A.V = null; A.sorsolt = null; siker('A verseny elindult. Oszd ki a QR-kódokat, majd indítsd az 1. kört.'); return lekeres(); });
    }
  };

  // léptető: a ± gomb és a kézzel beírt szám ugyanide fut (uj: a régi értékből az új)
  function lepAllit(d, uj) {
    var min = Number(d.min), max = Number(d.max);
    if (d.t === 'ido') { var T = idoT(); T[d.mezo] = Math.max(min, Math.min(max, uj(d.mezo === 'valt' ? valtErtek() : Number(T[d.mezo]) || 0))); return; }
    if (d.t === 'f') { A.V.formatum[d.mezo] = Math.max(min, Math.min(max, uj(Number(A.V.formatum[d.mezo]) || 0))); A.sorsolt = null; return; }
    if (d.t === 'jf') { var jj = A.V.jatekok.filter(function (x) { return x.id === A.szerkJatek; })[0]; jj.formatum[d.mezo] = Math.max(min, Math.min(max, uj(Number(jj.formatum[d.mezo]) || 0))); A.sorsolt = null; return; }
    if (d.t === 'v') {
      var allit = function () {
        var b = A.V.beallit;
        b[d.mezo] = Math.max(min, Math.min(max, uj(Number(b[d.mezo]))));
        if (d.mezo === 'jatekosok' && Number(b.meret) === 1 && b.jatekosok > L.MAX_EGYENI) b.meret = 2;
      };
      if (d.mezo === 'jatekosok') { if (!meretezBiztos(allit)) return; }
      else allit();
      A.sorsolt = null;
      return;
    }
    var te = A.urlap.tetelek[Number(d.t)];
    te.adat[d.mezo] = Math.max(min, Math.min(max, uj(Number(te.adat[d.mezo]) || 0)));
  }

  $app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-akcio]');
    if (!el || el.disabled) return;
    var fn = AKCIO[el.getAttribute('data-akcio')];
    if (!fn) return;
    e.preventDefault();
    if (el.getAttribute('data-akcio') !== 'sugo') A.sugo = null;   // bármely más gomb bezárja a súgót
    fn(el.dataset);
    render(true);
  });
  // a „?” billentyűzettel is nyitható (Enter / szóköz)
  $app.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('sugo-q')) { e.preventDefault(); e.target.click(); }
  });
  $app.addEventListener('input', function (e) {
    var el = e.target, d = el.dataset;
    if (d.mod && A.M) modBeir(d.mod, el);
    else if (d.vaz) vazBeir(d.vaz, el.value);
    else if (d.v) A.V[d.v] = el.value;
    else if (d.jm) {
      var j = A.V.jatekok.filter(function (x) { return x.id === A.szerkJatek; })[0], ut = d.jm.split('.'), o = j;
      for (var i = 0; i < ut.length - 1; i++) o = o[ut[i]] = o[ut[i]] || {};
      o[ut[ut.length - 1]] = el.getAttribute('inputmode') === 'numeric' ? (parseInt(el.value, 10) || 0) : el.value;
      A.sorsolt = null;
    } else if (d.jido) {
      // „mindenki egyszerre” forduló hossza: perc + másodperc, legalább 10 mp
      var jq = A.V.jatekok.filter(function (x) { return x.id === A.szerkJatek; })[0], regiMp = Math.round((Number(jq.perc) || 0) * 60), n2 = Math.max(0, parseInt(el.value, 10) || 0);
      var ujMp = d.jido === 'p' ? n2 * 60 + regiMp % 60 : Math.floor(regiMp / 60) * 60 + Math.min(59, n2);
      jq.perc = Math.max(10, Math.min(3600, ujMp)) / 60;
      A.sorsolt = null;
    } else if (d.kv) {
      // Kör vége várakozás: perc + mp → másodperc (v: a vázlatba, t: az Idő panelen marad a Beállít gombig)
      var kr = d.kv.split('|'), par = el.parentNode.querySelectorAll('input'), kmp = (parseInt(par[0].value, 10) || 0) * 60 + (parseInt(par[1].value, 10) || 0);
      if (kr[0] === 'v') A.V.beallit.korVegeMp = Math.max(5, Math.min(600, kmp)); else idoT().kv = kmp;
    } else if (d.ido) {
      var T = idoT(), r = d.ido.split('|');
      if (r[0] === 'tmulva') { T.tmulva = el.value; return; }
      if (r[0] === 'ora') { T.ora = el.value; T.mulva = ''; }
      else if (r[0] === 'mulva') { T.mulva = el.value; T.ora = ''; }
      else { T.be[r[0]] = T.be[r[0]] || {}; T.be[r[0]][r[1]] = el.value; }
    } else if (d.szam && A.urlap) {
      var n = parseInt(el.value, 10);
      A.urlap.tetelek[Number(d.t)].adat[d.szam] = isNaN(n) ? -1 : n;
    }
  });
  $app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.szam) render(true);
    // léptető kézzel beírt száma: a határok közé igazítva kerül be; a rajzolás késik, hogy a következő koppintás ne vesszen el
    if (el.dataset.lep) {
      var n = parseInt(el.value, 10);
      if (!isNaN(n)) lepAllit(el.dataset, function () { return n; });
      setTimeout(function () { render(false); }, 300);
    }
    // idő-mezők: a „Befejezés időre” előnézete a beírás után frissül
    if (el.dataset.ido) setTimeout(function () { render(false); }, 300);
    // 13. rész: név-mező elhagyása után a név-ellenőrzés doboza frissül (ha épp nem ír senki)
    if (el.dataset.vaz && A.lepes === 4) setTimeout(function () { render(false); }, 300);
  });

  // ---- Indulás ----
  (function () {
    var q = new URLSearchParams(location.search), k = q.get('k'), e = q.get('e');
    // megosztott végeredmény (?e=…): csak olvasható nézet, a link megmarad
    if (e && vanApi()) {
      A.megosztott = e.trim().toUpperCase();
      fetch(API + '?action=eredmeny&e=' + encodeURIComponent(A.megosztott)).then(function (r) { return r.json(); })
        .then(function (v) { if (v.ok) A.eredmeny = v.eredmeny; else A.eredmenyHiba = v.hiba || 'Nincs ilyen mentett verseny.'; render(true); })
        .catch(function () { A.eredmenyHiba = 'Nem érem el a szervert.'; render(true); });
      return;
    }
    if (k) { A.kod = k.trim().toUpperCase(); tarIr('vm_kod', A.kod); }
    if (q.has('admin') && !A.pin) A.pinKell = true;
    if (k || q.has('admin')) history.replaceState(null, '', location.pathname);
    if (A.pin && vanApi()) {
      kuld({ action: 'pin', pin: A.pin }).then(function () { A.admin = true; A.nezet = 'vezerlo'; render(true); })
        .catch(function () { A.pin = ''; tarIr('vm_pin', ''); A.uzenet = null; });
    }
  })();
  // széles ↔ telefonos váltás átméretezéskor / elforgatáskor
  if (MQ) { var mqValt = function () { render(false); }; if (MQ.addEventListener) MQ.addEventListener('change', mqValt); else if (MQ.addListener) MQ.addListener(mqValt); }
  lekeres();
  setInterval(tick, 250);
  var utolso = 0;
  setInterval(function () {
    var kell = document.hidden ? HATTER_FRISSITES_MS : FRISSITES_MS;
    if (Date.now() - utolso >= kell && !A.kuld && !A.sorsolasFut) { utolso = Date.now(); lekeres(); }
  }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { lekeres(); if (A.hang && !A.wakeLock) ebrenTart(); } });
})();
