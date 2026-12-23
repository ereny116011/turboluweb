# Turbolu API — Wasmer Edge sürümü

Cloudflare Worker kodunun (`../worker/src/`) Wasmer Edge WinterJS üzerinde
çalışan hâli. Kod `src/worker.js` + `src/oauth.js` olarak aynen kopyalanır;
`env.MC_DB` (KV) volume'un S3 API'si üzerine yazılmış katmanla karşılanır
(`src/kv.js`). `TURBOLU_LOCK` yoktur, kilit süreç içinde çalışır.

## Bilinen kritik sınır: PBKDF2

WinterJS `crypto.subtle` yalnızca HMAC/MD5/SHA destekler; PBKDF2 yoktur.
`src/crypto-polyfill.js` saf JS PBKDF2 sağlar ama 600.000 tur SpiderMonkey
(WASM) üzerinde dakikalar sürer — giriş/kayıt pratikte kullanılamaz.
Bu paket bu yüzden **hazırlık/deney** durumundadır; canlıya alınmadan önce
şu yollardan biri seçilmelidir:

1. API'yi Wasmer PHP veya Python uygulamasına çevirmek (yerel
   `hash_pbkdf2`/`hashlib.pbkdf2_hmac`, MySQL veya volume'da SQLite).
2. Parola özetini düşük turlu yeni biçime taşımak (güvenlik ödünü).

## Kurulum (deney amaçlı)

1. Wasmer panelinde `turbolu-api` uygulaması oluştur (bölge <bölge>),
   `data` volume'unu ekle ve S3 erişimini aç
   (`wasmer app volume enable-s3`, kimlikler `wasmer app volume credentials`).
2. Ortam değişkenleri / secret'lar (değerler Cloudflare ile aynı):
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`
   - `<gizli-değer>`, `ADMIN_GOOGLE_EMAIL`
   - `GOOGLE_CLIENT_ID`, `<gizli-değer>`
   - `GITHUB_CLIENT_ID`, `<gizli-değer>`
   - `MICROSOFT_CLIENT_ID`, `<gizli-değer>`
   - `XBOX_CLIENT_ID`, `<gizli-değer>`
   - `<gizli-değer>`, `RESEND_FROM` (varsa)
   - `<gizli-değer>`, `OPENMAIL_INBOX_ID`
   - `MAIL_WEBHOOK_URL`, `<gizli-değer>` (varsa)
   - `OAUTH_ALLOWED_ORIGINS`, `OAUTH_DEFAULT_REDIRECT` (varsa)
3. Veri taşıma: `CF_ACCOUNT_ID=... CF_NAMESPACE_ID=... CF_API_TOKEN=... S3_... node migrate.mjs`
4. Deploy: bu klasörden `wasmer deploy`.
5. OAuth callback adreslerini yeni alan adına güncelle
   (`https://turbolu-api-<hesap>.wasmer.app/api/auth/oauth/<sağlayıcı>/callback`).
6. Site/TFORUM/TChat API adresini yeni adrese çevir.

## Yerel test

S3 değişkenleri yoksa bellek içi depolama kullanılır:
`wasmer run . --net --env ADMIN_PASSWORD=...` sonra
`curl http://127.0.0.1:8080/api/items`
