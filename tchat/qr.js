/* TChat web için küçük QR kod üretici.
   Harici kütüphane/CDN kullanılmaz; bu dosya proje için yazılmıştır ve
   deponun geri kalanıyla aynı lisansla (GPL v3) dağıtılır.
   Kapsam: bayt kipi, hata düzeltme düzeyi M, sürüm 1-6 (en fazla 106 bayt).
   Eşleştirme kodu 43 karakter olduğu için bu aralık fazlasıyla yeterlidir.
   Maske deseni sabit 0'dır; okuyucular biçim bilgisindeki maskeyi uygular,
   desen seçimi yalnızca estetik/ceza puanıyla ilgilidir. */
(function (global) {
  'use strict';

  /* Sürüm tablosu (M düzeyi): toplam veri kodu, blok başına hata düzeltme
     kodu, blok sayısı, hizalama merkezleri, kalan bit sayısı. */
  var SURUMLER = [
    null,
    { veri: 16, ec: 10, blok: 1, hiza: [], kalan: 0 },
    { veri: 28, ec: 16, blok: 1, hiza: [6, 18], kalan: 7 },
    { veri: 44, ec: 26, blok: 1, hiza: [6, 22], kalan: 7 },
    { veri: 64, ec: 18, blok: 2, hiza: [6, 26], kalan: 7 },
    { veri: 86, ec: 24, blok: 2, hiza: [6, 30], kalan: 7 },
    { veri: 108, ec: 16, blok: 4, hiza: [6, 34], kalan: 7 }
  ];

  /* GF(256) üstel/log tabloları (ilkel polinom x^8+x^4+x^3+x^2+1). */
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function gfCarp(a, b) {
    return a && b ? EXP[LOG[a] + LOG[b]] : 0;
  }

  /* Reed-Solomon üretici polinomu ve hata düzeltme kodları. */
  function rsUretec(derece) {
    var pol = [1];
    for (var i = 0; i < derece; i++) {
      var yeni = new Array(pol.length + 1).fill(0);
      for (var j = 0; j < pol.length; j++) {
        yeni[j] ^= gfCarp(pol[j], EXP[i]);
        yeni[j + 1] ^= pol[j];
      }
      pol = yeni;
    }
    return pol;
  }

  function rsKodlari(veri, ecSayisi) {
    var uretec = rsUretec(ecSayisi);
    var kalan = new Array(ecSayisi).fill(0);
    for (var i = 0; i < veri.length; i++) {
      var carpan = veri[i] ^ kalan.shift();
      kalan.push(0);
      if (carpan) {
        for (var j = 0; j < ecSayisi; j++) {
          kalan[j] ^= gfCarp(uretec[ecSayisi - 1 - j], carpan);
        }
      }
    }
    return kalan;
  }

  function utf8Baytlari(metin) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(metin));
    }
    var kodlu = unescape(encodeURIComponent(metin));
    var baytlar = [];
    for (var i = 0; i < kodlu.length; i++) baytlar.push(kodlu.charCodeAt(i));
    return baytlar;
  }

  function veriKodlari(baytlar, surum) {
    var bilgi = SURUMLER[surum];
    var bitler = [];
    function ekle(deger, uzunluk) {
      for (var i = uzunluk - 1; i >= 0; i--) bitler.push((deger >>> i) & 1);
    }
    ekle(0x4, 4); /* bayt kipi */
    ekle(baytlar.length, 8);
    baytlar.forEach(function (b) { ekle(b, 8); });
    var kapasite = bilgi.veri * 8;
    var sonlandirici = Math.min(4, kapasite - bitler.length);
    for (var i = 0; i < sonlandirici; i++) bitler.push(0);
    while (bitler.length % 8) bitler.push(0);
    var kodlar = [];
    for (var k = 0; k < bitler.length; k += 8) {
      var kod = 0;
      for (var m = 0; m < 8; m++) kod = (kod << 1) | bitler[k + m];
      kodlar.push(kod);
    }
    var dolgular = [0xec, 0x11];
    var d = 0;
    while (kodlar.length < bilgi.veri) kodlar.push(dolgular[d++ % 2]);
    return kodlar;
  }

  function sonKodlar(baytlar, surum) {
    var bilgi = SURUMLER[surum];
    var veri = veriKodlari(baytlar, surum);
    var blokBoyu = bilgi.veri / bilgi.blok;
    var bloklar = [];
    var ecBloklar = [];
    for (var b = 0; b < bilgi.blok; b++) {
      var blok = veri.slice(b * blokBoyu, (b + 1) * blokBoyu);
      bloklar.push(blok);
      ecBloklar.push(rsKodlari(blok, bilgi.ec));
    }
    var sonuc = [];
    var i, j;
    for (i = 0; i < blokBoyu; i++) {
      for (j = 0; j < bilgi.blok; j++) sonuc.push(bloklar[j][i]);
    }
    for (i = 0; i < bilgi.ec; i++) {
      for (j = 0; j < bilgi.blok; j++) sonuc.push(ecBloklar[j][i]);
    }
    return sonuc;
  }

  /* Biçim bilgisi: M düzeyi (00) + maske 0 (000), BCH(15,5), maske 0x5412. */
  function bicimBitleri() {
    var veri = 0; /* 00 000 */
    var kalan = veri;
    for (var i = 0; i < 10; i++) {
      kalan = (kalan << 1) ^ (((kalan >>> 9) & 1) ? 0x537 : 0);
    }
    return ((veri << 10) | (kalan & 0x3ff)) ^ 0x5412;
  }

  function matris(metin) {
    var baytlar = utf8Baytlari(String(metin));
    var surum = 0;
    for (var s = 1; s < SURUMLER.length; s++) {
      if (4 + 8 + baytlar.length * 8 <= SURUMLER[s].veri * 8) { surum = s; break; }
    }
    if (!surum) throw new Error('QR içeriği çok uzun.');
    var bilgi = SURUMLER[surum];
    var boyut = surum * 4 + 17;
    var modul = [];
    var islev = [];
    for (var y = 0; y < boyut; y++) {
      modul.push(new Array(boyut).fill(0));
      islev.push(new Array(boyut).fill(false));
    }
    function koy(x, yy, deger) {
      if (x < 0 || yy < 0 || x >= boyut || yy >= boyut) return;
      modul[yy][x] = deger;
      islev[yy][x] = true;
    }
    function bulucu(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var uzak = Math.max(Math.abs(dx), Math.abs(dy));
          koy(cx + dx, cy + dy, uzak !== 2 && uzak !== 4 ? 1 : 0);
        }
      }
    }
    bulucu(3, 3);
    bulucu(boyut - 4, 3);
    bulucu(3, boyut - 4);
    /* Zamanlama desenleri */
    for (var i = 8; i < boyut - 8; i++) {
      koy(i, 6, i % 2 === 0 ? 1 : 0);
      koy(6, i, i % 2 === 0 ? 1 : 0);
    }
    /* Hizalama desenleri (bulucularla çakışanlar atlanır) */
    bilgi.hiza.forEach(function (cy) {
      bilgi.hiza.forEach(function (cx) {
        if (islev[cy][cx]) return;
        for (var dy = -2; dy <= 2; dy++) {
          for (var dx = -2; dx <= 2; dx++) {
            koy(cx + dx, cy + dy,
              Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
          }
        }
      });
    });
    /* Biçim bilgisi alanlarını ayır + her zaman koyu modül */
    for (var f = 0; f < 9; f++) {
      if (!islev[8][f]) koy(f, 8, 0);
      if (!islev[f][8]) koy(8, f, 0);
    }
    for (var g = 0; g < 8; g++) {
      koy(boyut - 1 - g, 8, 0);
      koy(8, boyut - 1 - g, 0);
    }
    koy(8, boyut - 8, 1);

    /* Veri bitleri + kalan bitler */
    var kodlar = sonKodlar(baytlar, surum);
    var bitler = [];
    kodlar.forEach(function (kod) {
      for (var b = 7; b >= 0; b--) bitler.push((kod >>> b) & 1);
    });
    for (var r = 0; r < bilgi.kalan; r++) bitler.push(0);

    var bit = 0;
    var yukari = true;
    for (var x = boyut - 1; x > 0; x -= 2) {
      if (x === 6) x = 5; /* dikey zamanlama sütunu atlanır */
      for (var adim = 0; adim < boyut; adim++) {
        var yy = yukari ? boyut - 1 - adim : adim;
        for (var dx2 = 0; dx2 < 2; dx2++) {
          var xx = x - dx2;
          if (islev[yy][xx]) continue;
          var deger = bit < bitler.length ? bitler[bit++] : 0;
          if ((xx + yy) % 2 === 0) deger ^= 1; /* maske 0 */
          modul[yy][xx] = deger;
        }
      }
      yukari = !yukari;
    }

    /* Biçim bilgisini yerleştir (iki kopya, en anlamsız bit önce) */
    var bicim = bicimBitleri();
    function bicimBiti(i2) { return (bicim >>> i2) & 1; }
    var k;
    for (k = 0; k <= 5; k++) modul[k][8] = bicimBiti(k);
    modul[7][8] = bicimBiti(6);
    modul[8][8] = bicimBiti(7);
    modul[8][7] = bicimBiti(8);
    for (k = 9; k < 15; k++) modul[8][14 - k] = bicimBiti(k);
    for (k = 0; k < 8; k++) modul[8][boyut - 1 - k] = bicimBiti(k);
    for (k = 8; k < 15; k++) modul[boyut - 15 + k][8] = bicimBiti(k);
    modul[boyut - 8][8] = 1;
    return modul;
  }

  /* Tuvale beyaz zemin + sessiz alan ile çizer. */
  function ciz(canvas, metin) {
    var modul = matris(metin);
    var boyut = modul.length;
    var sessiz = 4;
    var olcek = Math.max(1, Math.floor(canvas.width / (boyut + sessiz * 2)));
    var toplam = (boyut + sessiz * 2) * olcek;
    canvas.width = toplam;
    canvas.height = toplam;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, toplam, toplam);
    ctx.fillStyle = '#111418';
    for (var y = 0; y < boyut; y++) {
      for (var x = 0; x < boyut; x++) {
        if (modul[y][x]) {
          ctx.fillRect((x + sessiz) * olcek, (y + sessiz) * olcek, olcek, olcek);
        }
      }
    }
    return modul;
  }

  var api = { matris: matris, ciz: ciz };
  global.TurboluQR = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
