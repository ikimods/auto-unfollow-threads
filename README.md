# Bot Unfollow Threads

Bot Node.js dengan 2 mode:

1. **Unfoll not Follback**: unfollow akun yang tidak follow Anda balik.
2. **Unfoll All Following**: unfollow semua akun yang Anda follow.

> Threads tidak mengizinkan otomatisasi seperti ini. Akun bisa dibatasi walaupun sudah diberi jeda.

## Instalasi

Butuh Node.js dan Google Chrome. Jalankan di folder tempat `unfoll-threads.js`:

```bash
npm install playwright
```

## Cara pakai

1. Jalankan `node unfoll-threads.js`.
2. Pilih mode `1` atau `2`. Mode 2 dengan `DRY_RUN: false` meminta Anda mengetik `YA`.
3. Di Chrome yang terbuka, login Threads (cukup sekali).
4. Buka profil Anda, klik **followers**, lalu pilih tab **Following**.
5. Tekan **ENTER** di terminal.

Untuk berhenti, tekan `Ctrl + C` di terminal.

## Setting

Semua ada di bagian `CONFIG` di awal `unfoll-threads.js`. Simpan file, lalu jalankan ulang bot setiap kali mengubahnya.

| Setting | Bawaan | Arti |
|---|---|---|
| `MY_USERNAME` | `'ikimods'` | Username akun utama, tanpa `@`. |
| `DRY_RUN` | `true` | `true` = mode tes, tidak unfollow. `false` = unfollow sungguhan. |
| `MAX_UNFOLLOW` | `30` | Batas unfollow sekali jalan (bukan per hari). |
| `WHITELIST` | `[]` | Akun yang tidak boleh di-unfollow. |
| `JEDA_SETELAH_UNFOLLOW` | `[1, 35]` | Jeda acak setelah unfollow, dalam **menit**. |
| `DELAY_ANTAR_AKUN` | `[20, 45]` | Jeda acak setelah akun yang tidak di-unfollow, dalam **detik**. |
| `ISTIRAHAT_SETIAP` | `15` | Istirahat panjang tiap kelipatan jumlah akun yang dicek. Dilewati kalau akun itu baru di-unfollow. |
| `ISTIRAHAT_LAMA` | `[180, 360]` | Lama istirahat panjang, dalam **detik**. |

Contoh `WHITELIST` (tanpa `@`, huruf sama persis dengan username):

```js
WHITELIST: ['ciptosquare', 'sammyleonata'],
```

## File yang dibuat bot

- `hasil-cek.json`: catatan akun yang sudah dicek. Hapus file ini untuk mengecek ulang dari awal.
- `chrome-profile/`: sesi login Threads. **Jangan dibagikan ke orang lain.** Hapus folder ini untuk logout atau ganti akun.

## Masalah umum

| Gejala | Solusi |
|---|---|
| Muncul "Threads membatasi aktivitas" | Hentikan 1–2 hari, lalu kecilkan `MAX_UNFOLLOW`. |
| "5 kali gagal berturut-turut" | Lihat tampilan Chrome. Bisa jadi logout, internet putus, atau tampilan Threads berubah. |
| Error setelah menekan ENTER | Pastikan popup daftar **Following** sedang terbuka. |
| Akun "tidak yakin, dilewati" | Daftarnya kosong, privat, atau gagal dimuat. Akun tidak di-unfollow di mode 1. |
| Chrome tidak mau terbuka | Tutup jendela Chrome bot yang masih terbuka, lalu jalankan lagi. |
