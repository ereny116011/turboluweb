# Turboluweb API — Deno Deploy

Cloudflare Worker kodu (`../worker/src/`) aynen çalışır; bu klasör yalnızca
Deno girişini ve veri katmanını sağlar:

- `main.ts` — `Deno.serve` ile Worker'ın `fetch` işleyicisini çalıştırır.
  Ortam değişkenleri `Deno.env`'den, `MC_DB` Deno KV'den gelir.
- `kv.ts` — Cloudflare KV arayüzünü (`get`/`put`/`delete`/`list`) Deno KV
  üzerinde sağlayan katman. Anahtarlar `["kv", key]` olarak saklanır.
- `migrate.ts` — Cloudflare KV'deki tüm veriyi Deno KV'ye taşır.

`TURBOLU_LOCK` (Durable Object) Deno'da yoktur; kod bağlama yoksa yerel
kilide düşer. Deno Deploy tek süreçte çalıştığı için bakiye/talep kilidi
yerelde de doğru çalışır.

## Kurulum

1. https://dash.deno.com adresinden Deno Deploy hesabı aç (GitHub ile giriş
   yapılabilir).
2. **New Project** → bu repoyu bağla veya `deployctl` ile yayınla (aşağıda).
   Giriş dosyası: `deno/main.ts`. Deno KV projede otomatik açıktır
   (`Deno.openKv()` üretimde projenin KV'sine bağlanır).
3. Proje ayarlarından **Environment Variables** bölümüne aşağıdaki
   değişkenleri gir (değerler Cloudflare Worker'ın mevcut secret'larıyla
   aynı olmalı).

### Ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `<gizli-değer>` | TurboluMC admin hesabının parolası |
| `ADMIN_GOOGLE_EMAIL` | Admin yetkisi verilen doğrulanmış Google e-postası |
| `GOOGLE_CLIENT_ID` / `<gizli-değer>` | Google OAuth |
| `GITHUB_CLIENT_ID` / `<gizli-değer>` | GitHub OAuth |
| `MICROSOFT_CLIENT_ID` / `<gizli-değer>` | Microsoft OAuth |
| `XBOX_CLIENT_ID` / `<gizli-değer>` | Xbox OAuth |
| `<gizli-değer>` | Parola sıfırlama e-postası (Resend) |
| `RESEND_FROM` | Gönderen adresi (opsiyonel) |
| `<gizli-değer>` / `OPENMAIL_INBOX_ID` | E-posta köprüsü |
| `MAIL_WEBHOOK_URL` / `<gizli-değer>` | Gmail köprüsü (opsiyonel) |
| `OAUTH_ALLOWED_ORIGINS` | Ek izinli origin'ler, virgülle (opsiyonel) |
| `OAUTH_DEFAULT_REDIRECT` | OAuth varsayılan dönüş adresi (opsiyonel) |

`MC_DB` ve `TURBOLU_LOCK` değişken olarak girilmez; kodda kurulur/boş bırakılır.

4. OAuth sağlayıcılarının panelinde callback adresini yeni alan adına
   güncelle: `https://<proje>.deno.dev/api/auth/oauth/callback`
   (Google/GitHub/Microsoft/Xbox uygulama ayarları).
5. Site ve uygulamaların API adresini yeni adrese çevir
   (`https://<proje>.deno.dev`).

## Veri taşıma

Cloudflare KV'deki hesaplar, forum, sohbet vb. tüm veri `migrate.ts` ile
taşınır. Cloudflare panelinden KV okuma yetkili bir API token oluştur:

```sh
cd deno
CF_ACCOUNT_ID=<hesap-id> CF_NAMESPACE_ID=<kv-namespace-id> CF_API_TOKEN=<token> \
  deno run --unstable-kv --allow-net --allow-env --allow-read --allow-write \
  migrate.ts <deno-kv-baglanti-url>
```

Deno Deploy üretim KV'sinin bağlantı URL'si ve erişim token'ı proje
ayarlarındaki **KV** bölümünden alınır (`DENO_KV_ACCESS_TOKEN` ortam
değişkeni olarak verilir). URL verilmezse yerel KV'ye yazar (test için).
Süreli anahtarlar (oturum, sıfırlama) kalan süreleriyle taşınır.

Taşıma sırasında eski Worker'ın yazmayı durdurması (kısa bakım) önerilir;
aksi hâlde taşıma anından sonraki yazılar yeni tarafta olmaz.

## deployctl ile yayınlama

```sh
deno install -Arf jsr:@deno/deployctl
cd deno
deployctl deploy --project=<proje-adi> --entrypoint=main.ts
```

Not: `main.ts`, `../worker/src/index.js` dosyasını import eder; yayın
kapsamına repo kökünün girmesi için komutu repo kökünden çalıştırmak
gerekebilir:

```sh
deployctl deploy --project=<proje-adi> --entrypoint=deno/main.ts
```

## Yerel çalıştırma

```sh
cd deno
deno task start   # http://localhost:8000
```

Yerelde KV, Deno'nun yerel veritabanı dosyasında tutulur.
