# Multi-Account Switcher

Ekstensi peramban (Manifest V3) untuk berpindah antar akun tersimpan di sebuah
situs dengan satu klik — isi otomatis **dan** submit. Dibangun dengan WXT +
React + TanStack. Password dienkripsi (AES-GCM) di perangkat.

## Pengembangan

```bash
npm install
npm run dev            # Chrome (load otomatis)
npm run dev:firefox    # Firefox
npm test               # unit test (vitest)
```

## Build

```bash
npm run build          # → .output/chrome-mv3
npm run build:firefox  # → .output/firefox-mv3
npm run zip            # paket untuk diunggah ke store
```

## Memuat manual (Chrome/Brave)

1. `npm run build`
2. Buka `chrome://extensions`, aktifkan **Developer mode**.
3. **Load unpacked** → pilih folder `.output/chrome-mv3`.

## Fitur (v1)

- Impor CSV ekspor Chrome (Pengaturan → Impor).
- Badge angka jumlah akun untuk domain aktif.
- Klik akun di popup → isi form + auto-submit.
- Deteksi kredensial baru saat login manual → tawaran simpan.
- Kelola akun (cari, edit, hapus, hapus massal).
- Tema terang/gelap/sistem.

Sinkronisasi antar perangkat direncanakan untuk v2 (lihat
`docs/superpowers/specs`).
