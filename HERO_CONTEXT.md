# Hero – mimari (video tabanlı, v3)

Dosya: `src/app/AppleHero.tsx` · Stil: `src/index.css` sonundaki "HERO v3" bloğu · Config: `public/assets/hero/config.json`
Eski sürüm (still görsel/cutout): `src/app/AppleHero.stills.bak.tsx` (kullanılmıyor; `public/hero/*` ve index.css'teki eski tray/spotlight kuralları artık ölü kod).

## Sahne
Antika sandık üstünde tepsi, 4 cüzdan (soldan sağa: Lodos Pro, Lodos, Garbi, Etezyen). Klipler 1920x1080, 24fps, 3.88 sn.
- `open_N.(webm|mp4)`: N. cüzdan tepsiden kalkar ve açılır. `close_N`: aynı klibin tersi.
- `s0.webp`: dinlenme karesi (tüm open klip­lerinin 1. karesi) ve LCP görseli. `o1-o4.webp`: açık poz posterleri (yalnızca yedek mod).
- `intro` klibi bilerek oynatılmıyor.

## Durum makinesi (AppleHero.tsx)
Fazlar: idle → opening → open → closing → idle. Kullanıcının istediği cüzdan `targetRef`, ekrandaki `curRef`.
- idle'da seçim: open_N oynar (hız 1.15), %68'inde kart görünür.
- Açıkken başka cüzdan: önce close_cur (hız 1.6), bitince open_yeni.
- Açılırken başka cüzdan: close klibine ters-zaman ile geçilir (t → D−t), kesintisiz geri kapanır.
- Kapanırken aynı cüzdan: open klibine D−t ile geri dönülür.
- Aynı cüzdana/Esc/"Tüm modeller": kapat. Klipler 220 ms crossfade; görünmeyen klipler duraklatılır.
- Klipler `preload="none"`; boşta sırayla ısıtılır, hover/focus'ta ilgili klip yüklenir.
- Yedek mod (`prefers-reduced-motion`, saveData veya video hatası): video yok, s0 üzerine o_N posteri fade ile gelir.
- Auto-open: `autoOpenFirst` true ise 0.9 sn sonra Lodos Pro açılır (kullanıcı dokunmadıysa).

## Hotspot ve kart
- Hotspot'lar config'teki `hotspot` (16:9 sahnenin %'si) ile sahne kutusuna oturur; alt "tablist" de aynı işi yapar (klavye: ok tuşları + Enter/Space).
- Kart verisi `data/products.json`'dan türetilir (config'teki fiyat/renk alanları güvenilir değil). Fiyat = en düşük varyant ("'den" ile). Özellik satırı: boyut + kart kapasitesi, ikisi de TODO ise "Hakiki deri · El yapımı".
- Kart tarafı: `CARD_SIDES` (Garbi solda, diğerleri sağda); masaüstünde kart tepsinin üstünde durur (`top:19%`), mobilde sahnenin altında akar.
- SSR güvenli: render sırasında `window` kullanılmaz.

## Test kancası
`window.__hero.state` → `{phase, motion, current, target}` (1 tabanlı); `__hero.select(n)`, `__hero.close()`.

## Yeni klip/cüzdan eklemek
`config.json`'a klipleri ve `products[]` kaydını (slug + hotspot) ekleyin. Hotspot'u s0.webp üzerinde ölçün (kutular o karedeki kapalı cüzdanı sarmalı). Klip 1. karesi s0 ile eşleşmeli.
