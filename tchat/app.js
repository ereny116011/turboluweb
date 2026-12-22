/* TChat Web — WhatsApp Web tarzı tarayıcı istemcisi.
   Oturum, sitenin geri kalanıyla aynı anahtarlarda tutulur (token/user);
   turboluweb'de giriş yapmış kullanıcı burada da giriş yapmış sayılır.
   Web'de uçtan uca şifreleme yoktur: e2ee1: ile başlayan mesajlar
   okunamaz diye gösterilir, buradan gönderilenler düz metindir. */
(function () {
  'use strict';

  var API = 'https://turbolu-api.vercel.app';

  /* ---------- Küçük yardımcılar ---------- */

  function esc(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* Yalnızca data:image, http(s) ve yerel yol kabul eder; yoksa boş döner. */
  function safeImageSrc(value) {
    var v = String(value || '').trim();
    if (!v) return '';
    if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(v)) return v;
    if (/^(https?:\/\/|\/(?!\/)|\.{0,2}\/)/i.test(v)) return v;
    return '';
  }

  function el(id) { return document.getElementById(id); }

  function saatMetni(zaman) {
    var t = Number(zaman) || 0;
    if (!t) return '';
    var d = new Date(t);
    var bugun = new Date();
    var ayniGun = d.toDateString() === bugun.toDateString();
    var dun = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - 1);
    if (ayniGun) {
      return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    }
    if (d.toDateString() === dun.toDateString()) return 'Dün';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function gunMetni(zaman) {
    var d = new Date(Number(zaman) || 0);
    var bugun = new Date();
    if (d.toDateString() === bugun.toDateString()) return 'Bugün';
    var dun = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - 1);
    if (d.toDateString() === dun.toDateString()) return 'Dün';
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function sonGorulenMetni(presence, durumYazisi) {
    if (presence && presence.online) return 'çevrimiçi';
    if (presence && Number(presence.lastSeen) > 0) {
      var t = Number(presence.lastSeen);
      var saat = new Date(t)
        .toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      var gun = gunMetni(t);
      return 'son görülme ' + (gun === 'Bugün' ? 'bugün' : gun.toLocaleLowerCase('tr-TR')) +
        ' ' + saat;
    }
    return durumYazisi || '';
  }

  /* ---------- Tema ---------- */

  function temaSimgeleriniGuncelle() {
    var acik = document.documentElement.classList.contains('light');
    ['temaDugmesi', 'temaDugmesi2'].forEach(function (id) {
      var dugme = el(id);
      if (!dugme) return;
      dugme.innerHTML = '<i class="fa-solid ' + (acik ? 'fa-sun' : 'fa-moon') +
        '" aria-hidden="true"></i>';
      dugme.setAttribute('aria-label', acik ? 'Koyu temaya geç' : 'Açık temaya geç');
      dugme.title = acik ? 'Koyu temaya geç' : 'Açık temaya geç';
    });
  }

  function temaDegistir() {
    var acik = document.documentElement.classList.toggle('light');
    document.documentElement.style.colorScheme = acik ? 'light' : 'dark';
    try { localStorage.setItem('theme', acik ? 'light' : 'dark'); } catch (_) { /* yoksay */ }
    temaSimgeleriniGuncelle();
  }

  /* ---------- Oturum ---------- */

  var token = '';
  var ben = '';

  function tokenOku() {
    try {
      return localStorage.getItem('token') || sessionStorage.getItem('token') || '';
    } catch (_) { return ''; }
  }

  function oturumKaydet(yeniToken, kullanici, hatirla) {
    token = yeniToken;
    ben = (kullanici && kullanici.username) || '';
    try {
      var hedef = hatirla ? localStorage : sessionStorage;
      var diger = hatirla ? sessionStorage : localStorage;
      hedef.setItem('token', yeniToken);
      hedef.setItem('user', JSON.stringify(kullanici || {}));
      diger.removeItem('token');
      diger.removeItem('user');
    } catch (_) { /* gizli mod: oturum yalnızca bu sayfada yaşar */ }
  }

  function oturumTemizle() {
    token = '';
    ben = '';
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
    } catch (_) { /* yoksay */ }
  }

  function kayitliKullanici() {
    try {
      var ham = localStorage.getItem('user') || sessionStorage.getItem('user');
      var veri = ham ? JSON.parse(ham) : null;
      return veri && typeof veri.username === 'string' ? veri.username : '';
    } catch (_) { return ''; }
  }

  /* ---------- API ---------- */

  function apiIstek(yol, secenekler) {
    secenekler = secenekler || {};
    var basliklar = { 'Content-Type': 'application/json' };
    if (token && !secenekler.oturumsuz) {
      basliklar.Authorization = 'Bearer ' + token;
    }
    return fetch(API + yol, {
      method: secenekler.method || 'GET',
      headers: basliklar,
      body: secenekler.body !== undefined ? JSON.stringify(secenekler.body) : undefined
    }).then(function (yanit) {
      return yanit.json().catch(function () { return {}; }).then(function (veri) {
        if (!yanit.ok) {
          var hata = new Error(
            (veri && veri.error) || ('İstek başarısız oldu (' + yanit.status + ').'));
          hata.durum = yanit.status;
          throw hata;
        }
        return veri;
      });
    }, function () {
      throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
    });
  }

  /* Oturum düşmüşse giriş ekranına dön; çağıran akış sessizce durur. */
  function oturumDustuMu(hata) {
    if (hata && hata.durum === 401 && token) {
      girisEkraniniGoster('Oturumun sona ermiş. Tekrar giriş yap.');
      return true;
    }
    return false;
  }

  /* ---------- Durum ---------- */

  var konusmalar = [];
  var aktifHedef = '';        /* kullanıcı adı ya da group:<id> */
  var aktifBilgi = null;      /* aktif konuşmanın liste kaydı */
  var mesajlar = new Map();   /* id -> mesaj */
  var mesajImzasi = '';
  var sonGuncelleme = 0;      /* mesaj yoklamasında after değeri */
  var karsiOkudu = 0;
  var karsiTeslim = 0;
  var medyaOnbellegi = new Map();
  var zamanlayicilar = [];
  var qrZamanlayicilari = [];
  var qrKodu = '';
  var qrBitis = 0;
  var gonderiliyor = false;
  var sonYaziyorBildirimi = 0;

  function zamanlayiciEkle(liste, id) { liste.push(id); }
  function zamanlayicilariTemizle(liste) {
    liste.forEach(function (id) { clearInterval(id); });
    liste.length = 0;
  }

  /* ---------- Giriş ekranı / QR ---------- */

  function qrDurumYaz(metin) { el('qrDurum').textContent = metin; }

  function qrKatmaniGoster(metin, dugmeMetni) {
    el('qrKatmanMetni').textContent = metin;
    el('qrYeniDugme').innerHTML =
      '<i class="fa-solid fa-rotate-right" aria-hidden="true"></i> ' + esc(dugmeMetni);
    el('qrKatman').hidden = false;
  }

  function qrDurdur() {
    zamanlayicilariTemizle(qrZamanlayicilari);
    qrKodu = '';
    var kodMetni = el('qrKodMetni');
    if (kodMetni) { kodMetni.textContent = ''; kodMetni.hidden = true; }
  }

  function qrBaslat() {
    qrDurdur();
    el('qrKatman').hidden = true;
    qrDurumYaz('Kod alınıyor…');
    apiIstek('/api/chat/qr/start', { method: 'POST', body: {}, oturumsuz: true })
      .then(function (veri) {
        if (!veri || !veri.code) throw new Error('Kod alınamadı.');
        qrKodu = String(veri.code);
        el('qrKodMetni').textContent =
          'Kamera yoksa telefonda kodu elle gir: ' + qrKodu;
        el('qrKodMetni').hidden = false;
        var sure = Number(veri.expiresIn) > 0 ? Number(veri.expiresIn) : 120;
        qrBitis = Date.now() + sure * 1000;
        try {
          window.TurboluQR.ciz(el('qrTuval'), qrKodu);
        } catch (_) {
          qrKatmaniGoster('QR kod çizilemedi.', 'Tekrar dene');
          qrDurumYaz('');
          return;
        }
        qrDurumGuncelle();
        zamanlayiciEkle(qrZamanlayicilari, setInterval(qrDurumGuncelle, 1000));
        zamanlayiciEkle(qrZamanlayicilari, setInterval(qrYokla, 2000));
      })
      .catch(function (hata) {
        /* Uç henüz yayında değilse ya da sunucu cevap vermiyorsa parola
           girişi çalışmaya devam eder; yoklama sürdürülmez. */
        qrKatmaniGoster('QR ile giriş şu an kullanılamıyor.', 'Tekrar dene');
        qrDurumYaz((hata && hata.message) ||
          'QR kodu alınamadı; kullanıcı adı ve parolanla giriş yapabilirsin.');
      });
  }

  function qrDurumGuncelle() {
    if (!qrKodu) return;
    var kalan = Math.ceil((qrBitis - Date.now()) / 1000);
    if (kalan <= 0) {
      qrDurdur();
      qrKatmaniGoster('Kodun süresi doldu.', 'Yeni kod al');
      qrDurumYaz('Yeni kod almak için düğmeye bas.');
      return;
    }
    qrDurumYaz('Kod ' + kalan + ' saniye geçerli. Telefonda TChat > Ayarlar > ' +
      'Web\'de kullan ile okut.');
  }

  function qrYokla() {
    if (!qrKodu || document.hidden) return;
    var kod = qrKodu;
    apiIstek('/api/chat/qr/status?code=' + encodeURIComponent(kod),
      { oturumsuz: true })
      .then(function (veri) {
        if (kod !== qrKodu) return; /* bu arada yeni kod alındı/çıkış yapıldı */
        if (veri && veri.status === 'approved' && veri.token) {
          qrDurdur();
          /* QR oturumu sunucuda 30 günlük açılır. */
          oturumKaydet(String(veri.token),
            { username: String(veri.username || '') }, true);
          sohbetEkraniniGoster();
        } else if (veri && veri.status === 'expired') {
          qrDurdur();
          qrKatmaniGoster('Kodun süresi doldu.', 'Yeni kod al');
          qrDurumYaz('Yeni kod almak için düğmeye bas.');
        }
      })
      .catch(function () { /* geçici ağ hatasında yoklamaya devam */ });
  }

  function parolaIleGiris(olay) {
    olay.preventDefault();
    var kullaniciAdi = el('kullaniciAdi').value.trim();
    var parola = el('parola').value;
    var hatirla = el('beniHatirla').checked;
    var dugme = el('girisDugmesi');
    var hataAlani = el('girisHata');
    hataAlani.hidden = true;
    if (!kullaniciAdi || !parola) return;
    dugme.disabled = true;
    dugme.textContent = 'Giriş yapılıyor…';
    apiIstek('/api/login', {
      method: 'POST',
      oturumsuz: true,
      body: { username: kullaniciAdi, password: parola, remember: hatirla }
    }).then(function (veri) {
      if (!veri || !veri.token) throw new Error('Giriş tamamlanamadı.');
      var bilgi = {};
      Object.keys(veri).forEach(function (anahtar) {
        if (anahtar !== 'token') bilgi[anahtar] = veri[anahtar];
      });
      el('parola').value = '';
      oturumKaydet(String(veri.token), bilgi, hatirla);
      sohbetEkraniniGoster();
    }).catch(function (hata) {
      hataAlani.textContent = (hata && hata.message) || 'Giriş yapılamadı.';
      hataAlani.hidden = false;
    }).then(function () {
      dugme.disabled = false;
      dugme.textContent = 'Giriş yap';
    });
  }

  function girisEkraniniGoster(uyari) {
    zamanlayicilariTemizle(zamanlayicilar);
    oturumTemizle();
    aktifHedef = '';
    aktifBilgi = null;
    konusmalar = [];
    mesajlar.clear();
    el('sohbetEkrani').hidden = true;
    el('sohbetEkrani').classList.remove('sohbet-acik-mobil');
    el('girisEkrani').hidden = false;
    var hataAlani = el('girisHata');
    if (uyari) {
      hataAlani.textContent = uyari;
      hataAlani.hidden = false;
    }
    qrBaslat();
  }

  function cikisYap() {
    var eskiToken = token;
    zamanlayicilariTemizle(zamanlayicilar);
    /* Oturumu sunucuda da iptal et; cevap beklenmeden ekran değişir. */
    if (eskiToken) {
      fetch(API + '/api/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + eskiToken
        },
        body: '{}'
      }).catch(function () { /* yoksay */ });
    }
    girisEkraniniGoster('');
  }

  /* ---------- Avatar ve liste ---------- */

  function avatarDoldur(kapsayici, ad, foto, grupMu) {
    kapsayici.textContent = '';
    var kaynak = safeImageSrc(foto);
    if (kaynak && !grupMu) {
      var img = document.createElement('img');
      img.src = kaynak;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', function () {
        kapsayici.textContent = '';
        avatarHarfi(kapsayici, ad, grupMu);
      });
      kapsayici.appendChild(img);
      return;
    }
    avatarHarfi(kapsayici, ad, grupMu);
  }

  function avatarHarfi(kapsayici, ad, grupMu) {
    if (grupMu) {
      kapsayici.innerHTML = '<i class="fa-solid fa-user-group" aria-hidden="true"></i>';
      return;
    }
    var harf = String(ad || '?').trim().charAt(0).toLocaleUpperCase('tr-TR');
    kapsayici.textContent = harf || '?';
  }

  function onizlemeMetni(konusma) {
    var metin = String(konusma.lastText || '');
    if (metin.indexOf('e2ee1:') === 0) metin = 'Şifreli mesaj';
    if (!metin) return '';
    if (konusma.lastFrom && konusma.lastFrom === ben) return 'Sen: ' + metin;
    if (konusma.isGroup && konusma.lastFrom) return konusma.lastFrom + ': ' + metin;
    return metin;
  }

  function konusmaAdi(konusma) {
    return konusma.isGroup
      ? String(konusma.name || 'Grup')
      : String(konusma.with || '');
  }

  function listeCiz() {
    var liste = el('sohbetListesi');
    var arama = el('listeArama').value.trim().toLocaleLowerCase('tr-TR');
    liste.textContent = '';
    var gorunen = konusmalar.filter(function (k) {
      return !arama ||
        konusmaAdi(k).toLocaleLowerCase('tr-TR').indexOf(arama) >= 0;
    });
    if (!konusmalar.length) {
      el('listeDurum').textContent =
        'Henüz sohbet yok. Sağ üstteki düğmeden arkadaşlarınla sohbet başlat.';
      return;
    }
    el('listeDurum').textContent = gorunen.length ? '' : 'Aramana uyan sohbet yok.';
    gorunen.forEach(function (k) {
      var satir = document.createElement('button');
      satir.type = 'button';
      satir.className = 'sohbet-satiri' + (k.with === aktifHedef ? ' aktif' : '');
      var okunmamis = Number(k.unread) || 0;
      var cevrimici = !k.isGroup && k.presence && k.presence.online;
      satir.innerHTML =
        '<span class="avatar" aria-hidden="true"></span>' +
        '<span class="satir-govde">' +
          '<span class="satir-ust">' +
            '<span class="satir-ad">' + esc(konusmaAdi(k)) + '</span>' +
            (cevrimici ? '<span class="cevrimici-nokta" title="çevrimiçi"></span>' : '') +
            '<span class="satir-saat' + (okunmamis ? ' okunmamis-saat' : '') + '">' +
              esc(saatMetni(k.lastAt)) + '</span>' +
          '</span>' +
          '<span class="satir-alt">' +
            '<span class="satir-onizleme">' + esc(onizlemeMetni(k)) + '</span>' +
            (okunmamis
              ? '<span class="okunmamis" aria-label="' + okunmamis +
                ' okunmamış mesaj">' + (okunmamis > 99 ? '99+' : okunmamis) + '</span>'
              : '') +
          '</span>' +
        '</span>';
      avatarDoldur(satir.querySelector('.avatar'), konusmaAdi(k),
        k.photo || k.icon, Boolean(k.isGroup));
      satir.addEventListener('click', function () { sohbetAc(k); });
      liste.appendChild(satir);
    });
  }

  function konusmalariYukle() {
    return apiIstek('/api/chat/conversations').then(function (veri) {
      konusmalar = Array.isArray(veri) ? veri : [];
      listeCiz();
      if (aktifHedef) {
        var guncel = konusmalar.filter(function (k) {
          return k.with === aktifHedef;
        })[0];
        if (guncel) {
          aktifBilgi = guncel;
          baslikGuncelle();
        }
      }
    }).catch(function (hata) {
      if (oturumDustuMu(hata)) return;
      if (!konusmalar.length) {
        el('listeDurum').textContent =
          (hata && hata.message) || 'Sohbetler yüklenemedi.';
      }
    });
  }

  /* ---------- Yeni sohbet (arkadaşlar) ---------- */

  function arkadasPaneliniAc() {
    el('arkadasPaneli').hidden = false;
    el('arkadasDurum').textContent = 'Arkadaşlar yükleniyor…';
    el('arkadasListesi').textContent = '';
    apiIstek('/api/chat/friends').then(function (veri) {
      var arkadaslar = (veri && Array.isArray(veri.friends)) ? veri.friends : [];
      var gelen = (veri && Array.isArray(veri.incoming)) ? veri.incoming : [];
      var liste = el('arkadasListesi');
      liste.textContent = '';
      if (!arkadaslar.length && !gelen.length) {
        el('arkadasDurum').textContent =
          'Henüz arkadaşın yok. Arkadaş ekleme şimdilik TChat uygulamasından yapılıyor.';
        return;
      }
      el('arkadasDurum').textContent = gelen.length
        ? gelen.length + ' bekleyen arkadaşlık isteğin var (uygulamadan onaylayabilirsin).'
        : '';
      arkadaslar.forEach(function (a) {
        var satir = document.createElement('button');
        satir.type = 'button';
        satir.className = 'sohbet-satiri';
        satir.innerHTML =
          '<span class="avatar" aria-hidden="true"></span>' +
          '<span class="satir-govde">' +
            '<span class="satir-ust"><span class="satir-ad">' +
              esc(a.username) + '</span>' +
              (a.presence && a.presence.online
                ? '<span class="cevrimici-nokta" title="çevrimiçi"></span>' : '') +
            '</span>' +
            '<span class="satir-alt"><span class="satir-onizleme">' +
              esc(sonGorulenMetni(a.presence, a.status)) + '</span></span>' +
          '</span>';
        avatarDoldur(satir.querySelector('.avatar'), a.username,
          a.photo || a.icon, false);
        satir.addEventListener('click', function () {
          el('arkadasPaneli').hidden = true;
          var mevcut = konusmalar.filter(function (k) {
            return k.with === a.username;
          })[0];
          sohbetAc(mevcut || {
            with: a.username, isGroup: false, photo: a.photo, icon: a.icon,
            status: a.status, presence: a.presence, unread: 0
          });
        });
        liste.appendChild(satir);
      });
    }).catch(function (hata) {
      if (oturumDustuMu(hata)) return;
      el('arkadasDurum').textContent =
        (hata && hata.message) || 'Arkadaşlar yüklenemedi.';
    });
  }

  /* ---------- Açık sohbet ---------- */

  function baslikGuncelle() {
    if (!aktifBilgi) return;
    el('karsiAdi').textContent = konusmaAdi(aktifBilgi);
    avatarDoldur(el('karsiAvatar'), konusmaAdi(aktifBilgi),
      aktifBilgi.photo || aktifBilgi.icon, Boolean(aktifBilgi.isGroup));
    var durum;
    if (aktifBilgi.isGroup) {
      durum = (Number(aktifBilgi.memberCount) || 0) + ' üye';
    } else if (aktifBilgi.presence && aktifBilgi.presence.typingWith === ben) {
      durum = 'yazıyor…';
    } else {
      durum = sonGorulenMetni(aktifBilgi.presence, aktifBilgi.status);
    }
    el('karsiDurum').textContent = durum;
  }

  function sohbetAc(konusma) {
    aktifHedef = String(konusma.with || '');
    aktifBilgi = konusma;
    mesajlar.clear();
    mesajImzasi = '';
    sonGuncelleme = 0;
    karsiOkudu = 0;
    karsiTeslim = 0;
    el('sohbetSecilmedi').hidden = true;
    el('sohbetAcik').hidden = false;
    el('sohbetEkrani').classList.add('sohbet-acik-mobil');
    el('mesajlar').textContent = '';
    el('mesajDurum').hidden = false;
    el('mesajDurum').textContent = 'Mesajlar yükleniyor…';
    baslikGuncelle();
    listeCiz();
    mesajlariYukle(true);
    okunduIsaretle();
    el('mesajKutusu').focus();
  }

  function okunduIsaretle() {
    if (!aktifHedef) return;
    var hedef = aktifHedef;
    apiIstek('/api/chat/read', { method: 'POST', body: { with: hedef } })
      .then(function () {
        var k = konusmalar.filter(function (x) { return x.with === hedef; })[0];
        if (k && k.unread) { k.unread = 0; listeCiz(); }
      })
      .catch(function () { /* okundu işareti kritik değil */ });
  }

  function mesajlariYukle(ilk) {
    if (!aktifHedef) return Promise.resolve();
    var hedef = aktifHedef;
    var yol = '/api/chat/messages?with=' + encodeURIComponent(hedef) +
      '&after=' + (ilk ? 0 : sonGuncelleme) + '&receipts=1';
    return apiIstek(yol).then(function (veri) {
      if (hedef !== aktifHedef) return;
      var gelenler = (veri && Array.isArray(veri.messages)) ? veri.messages : [];
      var yeniVar = false;
      gelenler.forEach(function (m) {
        if (!m || !m.id || m.type === 'signal') return;
        if (!mesajlar.has(m.id)) yeniVar = true;
        mesajlar.set(m.id, m);
        var guncel = Math.max(Number(m.createdAt) || 0, Number(m.editedAt) || 0,
          Number(m.deletedAt) || 0, Number(m.reactionsUpdatedAt) || 0);
        if (guncel > sonGuncelleme) sonGuncelleme = guncel;
      });
      karsiOkudu = Number(veri && veri.peerReadAt) || 0;
      karsiTeslim = Number(veri && veri.peerDeliveredAt) || 0;
      if (aktifBilgi && !aktifBilgi.isGroup) {
        if (veri && veri.presence) aktifBilgi.presence = veri.presence;
        if (veri && veri.profile) {
          aktifBilgi.status = veri.profile.status;
          aktifBilgi.photo = veri.profile.photo;
        }
        baslikGuncelle();
      }
      if (aktifBilgi && aktifBilgi.isGroup && veri && veri.group) {
        aktifBilgi.name = veri.group.name;
        aktifBilgi.memberCount = Array.isArray(veri.group.members)
          ? veri.group.members.length : aktifBilgi.memberCount;
        baslikGuncelle();
      }
      mesajlariCiz(ilk);
      if (yeniVar && !ilk && !document.hidden) okunduIsaretle();
    }).catch(function (hata) {
      if (hedef !== aktifHedef || oturumDustuMu(hata)) return;
      if (ilk) {
        el('mesajDurum').hidden = false;
        el('mesajDurum').textContent =
          (hata && hata.message) || 'Mesajlar yüklenemedi.';
      }
    });
  }

  function medyaYukle(kapsayici, mesaj) {
    var id = String(mesaj.mediaId || '');
    if (!/^[a-z0-9]{10,28}$/.test(id)) {
      kapsayici.textContent = 'Medya gösterilemiyor.';
      return;
    }
    function yerlestir(veri) {
      var mime = String((veri && veri.mime) || '');
      var data = String((veri && veri.data) || '');
      var izinli = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime)|audio\/[a-z0-9.+-]+)$/i;
      if (!izinli.test(mime) || !/^[A-Za-z0-9+/=]+$/.test(data)) {
        kapsayici.textContent = 'Medya gösterilemiyor.';
        return;
      }
      var kaynak = 'data:' + mime + ';base64,' + data;
      kapsayici.textContent = '';
      var oge;
      if (mesaj.type === 'image') {
        oge = document.createElement('img');
        oge.alt = 'Fotoğraf';
        oge.loading = 'lazy';
      } else if (mesaj.type === 'video') {
        oge = document.createElement('video');
        oge.controls = true;
        oge.preload = 'metadata';
      } else {
        oge = document.createElement('audio');
        oge.controls = true;
        oge.preload = 'metadata';
      }
      oge.className = 'mesaj-medya';
      oge.src = kaynak;
      kapsayici.appendChild(oge);
    }
    if (medyaOnbellegi.has(id)) {
      yerlestir(medyaOnbellegi.get(id));
      return;
    }
    kapsayici.innerHTML = '<span class="medya-yukleniyor">' +
      (mesaj.type === 'image' ? 'Fotoğraf' :
        mesaj.type === 'video' ? 'Video' : 'Sesli mesaj') + ' yükleniyor…</span>';
    apiIstek('/api/chat/media?id=' + encodeURIComponent(id))
      .then(function (veri) {
        medyaOnbellegi.set(id, veri);
        if (kapsayici.isConnected) yerlestir(veri);
      })
      .catch(function () {
        if (kapsayici.isConnected) kapsayici.textContent = 'Medya yüklenemedi.';
      });
  }

  function balonCiz(mesaj) {
    var benim = mesaj.from === ben;
    var satir = document.createElement('div');
    satir.className = 'balon-satiri' + (benim ? ' benim' : '');
    var balon = document.createElement('div');
    balon.className = 'balon';

    if (aktifBilgi && aktifBilgi.isGroup && !benim) {
      var gonderen = document.createElement('span');
      gonderen.className = 'gonderen';
      gonderen.textContent = String(mesaj.from || '');
      balon.appendChild(gonderen);
    }

    if (mesaj.replyTo && mesaj.replyTo.text) {
      var alinti = document.createElement('span');
      alinti.className = 'alinti';
      var alintiMetni = String(mesaj.replyTo.text);
      alinti.textContent = (mesaj.replyTo.from ? mesaj.replyTo.from + ': ' : '') +
        (alintiMetni.indexOf('e2ee1:') === 0
          ? 'Şifreli mesaj'
          : alintiMetni.slice(0, 160));
      balon.appendChild(alinti);
    }

    var govde = document.createElement('span');
    if (mesaj.deleted) {
      govde.className = 'sifreli';
      govde.textContent = 'Bu mesaj silindi.';
    } else if (mesaj.type === 'image' || mesaj.type === 'video' ||
        mesaj.type === 'audio') {
      medyaYukle(govde, mesaj);
    } else if (String(mesaj.body || '').indexOf('e2ee1:') === 0) {
      govde.className = 'sifreli';
      govde.innerHTML = '<i class="fa-solid fa-lock" aria-hidden="true"></i> ' +
        'Bu mesaj uçtan uca şifreli, web\'de okunamaz.';
    } else {
      govde.textContent = String(mesaj.body || '');
    }
    balon.appendChild(govde);

    if (mesaj.reactions && typeof mesaj.reactions === 'object') {
      var sayilar = {};
      Object.keys(mesaj.reactions).forEach(function (kisi) {
        var emoji = String(mesaj.reactions[kisi] || '');
        if (emoji) sayilar[emoji] = (sayilar[emoji] || 0) + 1;
      });
      Object.keys(sayilar).forEach(function (emoji) {
        var tepki = document.createElement('span');
        tepki.className = 'tepki';
        tepki.textContent = emoji + (sayilar[emoji] > 1 ? ' ' + sayilar[emoji] : '');
        balon.appendChild(tepki);
      });
    }

    var meta = document.createElement('span');
    meta.className = 'balon-meta';
    var metaMetni = new Date(Number(mesaj.createdAt) || 0)
      .toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    if (mesaj.editedAt && !mesaj.deleted) metaMetni += ' · düzenlendi';
    meta.textContent = metaMetni;
    if (benim && !(aktifBilgi && aktifBilgi.isGroup)) {
      var tik = document.createElement('span');
      var okundu = karsiOkudu >= (Number(mesaj.createdAt) || 0);
      var teslim = karsiTeslim >= (Number(mesaj.createdAt) || 0);
      tik.className = 'tik' + (okundu ? ' okundu' : '');
      tik.textContent = (okundu || teslim) ? '✓✓' : '✓';
      tik.title = okundu ? 'Okundu' : teslim ? 'Teslim edildi' : 'Gönderildi';
      meta.appendChild(tik);
    }
    balon.appendChild(meta);
    satir.appendChild(balon);
    return satir;
  }

  function mesajlariCiz(ilk) {
    var sirali = Array.from(mesajlar.values())
      .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    /* Değişiklik yoksa yeniden çizme (medya/seçim korunur). */
    var imza = sirali.map(function (m) {
      return m.id + ':' + (m.editedAt || 0) + ':' + (m.deletedAt || 0) + ':' +
        (m.reactionsUpdatedAt || 0);
    }).join('|') + '#' + karsiOkudu + '#' + karsiTeslim;
    var kapsayici = el('mesajlar');
    var alttaMi = kapsayici.scrollHeight - kapsayici.scrollTop -
      kapsayici.clientHeight < 120;
    if (imza === mesajImzasi && !ilk) return;
    mesajImzasi = imza;
    kapsayici.textContent = '';
    if (!sirali.length) {
      el('mesajDurum').hidden = false;
      el('mesajDurum').textContent = 'Henüz mesaj yok. İlk mesajı sen gönder.';
      return;
    }
    el('mesajDurum').hidden = true;
    var sonGun = '';
    sirali.forEach(function (mesaj) {
      var gun = gunMetni(mesaj.createdAt);
      if (gun !== sonGun) {
        sonGun = gun;
        var ayrac = document.createElement('div');
        ayrac.className = 'gun-ayraci';
        ayrac.textContent = gun;
        kapsayici.appendChild(ayrac);
      }
      kapsayici.appendChild(balonCiz(mesaj));
    });
    if (ilk || alttaMi) kapsayici.scrollTop = kapsayici.scrollHeight;
  }

  /* ---------- Gönderme ve varlık ---------- */

  function mesajGonder(olay) {
    olay.preventDefault();
    var kutu = el('mesajKutusu');
    var hamMetin = kutu.value;
    var metin = hamMetin.trim();
    if (!metin || !aktifHedef || gonderiliyor) return;
    gonderiliyor = true;
    el('gonderDugmesi').disabled = true;
    var hedef = aktifHedef;
    apiIstek('/api/chat/message', {
      method: 'POST',
      body: { to: hedef, type: 'text', body: metin }
    }).then(function (veri) {
      if (veri && veri.message && veri.message.id && hedef === aktifHedef) {
        mesajlar.set(veri.message.id, veri.message);
        var guncel = Number(veri.message.createdAt) || 0;
        if (guncel > sonGuncelleme) sonGuncelleme = guncel;
        mesajImzasi = '';
        mesajlariCiz(false);
        var kapsayici = el('mesajlar');
        kapsayici.scrollTop = kapsayici.scrollHeight;
      }
      if (kutu.value === hamMetin) {
        kutu.value = '';
        kutu.style.height = 'auto';
      }
      konusmalariYukle();
    }).catch(function (hata) {
      if (oturumDustuMu(hata)) return;
      el('mesajDurum').hidden = false;
      el('mesajDurum').textContent =
        (hata && hata.message) || 'Mesaj gönderilemedi.';
    }).then(function () {
      gonderiliyor = false;
      el('gonderDugmesi').disabled = false;
      kutu.focus();
    });
  }

  function varlikBildir(yaziyorHedefi) {
    if (!token || document.hidden) return;
    apiIstek('/api/chat/presence', {
      method: 'POST',
      body: { typingWith: yaziyorHedefi || null }
    }).catch(function () { /* varlık bildirimi kritik değil */ });
  }

  /* ---------- Sohbet ekranı ---------- */

  function sohbetEkraniniGoster() {
    qrDurdur();
    el('girisEkrani').hidden = true;
    el('sohbetEkrani').hidden = false;
    el('benAdi').textContent = ben || 'TChat';
    avatarDoldur(el('benAvatar'), ben || 'T', '', false);
    el('listeDurum').textContent = 'Sohbetler yükleniyor…';
    konusmalariYukle();
    varlikBildir(null);

    zamanlayicilariTemizle(zamanlayicilar);
    /* Liste 5 sn, açık sohbet 2,5 sn, varlık 15 sn; sekme gizliyken durur. */
    zamanlayiciEkle(zamanlayicilar, setInterval(function () {
      if (!document.hidden && token) konusmalariYukle();
    }, 5000));
    zamanlayiciEkle(zamanlayicilar, setInterval(function () {
      if (!document.hidden && token && aktifHedef) mesajlariYukle(false);
    }, 2500));
    zamanlayiciEkle(zamanlayicilar, setInterval(function () {
      varlikBildir(null);
    }, 15000));
  }

  function baslangic() {
    temaSimgeleriniGuncelle();
    el('temaDugmesi').addEventListener('click', temaDegistir);
    el('temaDugmesi2').addEventListener('click', temaDegistir);
    el('qrYeniDugme').addEventListener('click', qrBaslat);
    el('girisFormu').addEventListener('submit', parolaIleGiris);
    el('cikisDugmesi').addEventListener('click', cikisYap);
    el('yeniSohbetDugmesi').addEventListener('click', arkadasPaneliniAc);
    el('arkadasKapat').addEventListener('click', function () {
      el('arkadasPaneli').hidden = true;
    });
    el('listeArama').addEventListener('input', listeCiz);
    el('geriDugmesi').addEventListener('click', function () {
      el('sohbetEkrani').classList.remove('sohbet-acik-mobil');
    });
    el('gonderFormu').addEventListener('submit', mesajGonder);

    var kutu = el('mesajKutusu');
    kutu.addEventListener('keydown', function (olay) {
      if (olay.key === 'Enter' && !olay.shiftKey) {
        olay.preventDefault();
        mesajGonder(olay);
      }
    });
    kutu.addEventListener('input', function () {
      kutu.style.height = 'auto';
      kutu.style.height = Math.min(kutu.scrollHeight, 140) + 'px';
      var simdi = Date.now();
      if (aktifHedef && simdi - sonYaziyorBildirimi > 4000) {
        sonYaziyorBildirimi = simdi;
        varlikBildir(aktifHedef);
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden || !token) return;
      konusmalariYukle();
      if (aktifHedef) {
        mesajlariYukle(false);
        okunduIsaretle();
      }
      varlikBildir(null);
    });

    /* Sitede zaten giriş yapılmışsa doğrudan sohbete gir; token
       geçersizse ilk istek 401 döner ve giriş ekranı açılır. */
    token = tokenOku();
    if (token) {
      ben = kayitliKullanici();
      if (ben) {
        sohbetEkraniniGoster();
      } else {
        apiIstek('/api/profile').then(function (profil) {
          ben = String((profil && profil.username) || '');
          sohbetEkraniniGoster();
        }).catch(function (hata) {
          if (!oturumDustuMu(hata)) girisEkraniniGoster('');
        });
      }
    } else {
      qrBaslat();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', baslangic);
  } else {
    baslangic();
  }
})();
