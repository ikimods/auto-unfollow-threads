// Bot unfollow Threads: (1) yang tidak follback, (2) semua following
// Pakai: npm install playwright   lalu   node unfoll-threads.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const CONFIG = {
  MY_USERNAME: 'ikimods',        // akun utama (tanpa @)
  DRY_RUN: false,                 // true = hanya cek & catat, TIDAK unfollow
  MAX_UNFOLLOW: 50,              // batas unfollow per sekali jalan
  WHITELIST: [],                 // contoh: ['aidanmirza', 'jakarta.keras']
  JEDA_SETELAH_UNFOLLOW: [1, 10], // MENIT, acak setiap selesai unfollow
  DELAY_ANTAR_AKUN: [10, 30],    // detik, setelah akun yang tidak di-unfollow
  ISTIRAHAT_SETIAP: 15,          // istirahat panjang tiap sekian akun
  ISTIRAHAT_LAMA: [100, 250],    // detik
};

const BASE = 'https://www.threads.com';
const PROFILE_DIR = path.join(__dirname, 'chrome-profile'); // login tersimpan di sini
const STATE_FILE = path.join(__dirname, 'hasil-cek.json');

const RE_FOLLOWERS = /[\d.,]+\s*[KMrbjt]*\s*(followers|pengikut)/i;
const RE_TAB_FOLLOWING = /^(Following|Mengikuti)$/;
const RE_BADGE = /^(Follows you|Mengikuti Anda)$/;
const RE_UNFOLLOW = /^(Unfollow|Berhenti mengikuti)$/;

const acak = (a, b) => a + Math.random() * (b - a);
const jeda = (a, b = a) => new Promise(r => setTimeout(r, acak(a, b) * 1000));
const log = (...x) => console.log(`[${new Date().toLocaleTimeString('id-ID')}]`, ...x);
const tanya = q => new Promise(r => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(q, a => { rl.close(); r(a); });
});

const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
const simpan = (user, status) => {
  state[user] = { status, waktu: new Date().toISOString() };
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
};

const userDariHref = href => (href || '').match(/^(?:https?:\/\/[^/]+)?\/@([^/?#]+)\/?$/)?.[1];

// Popup daftar Followers / Following
const popupDaftar = page => page.locator('[role="dialog"]')
  .filter({ hasText: /Followers|Pengikut/ })
  .filter({ hasText: /Following|Mengikuti/ })
  .first();

async function cekPembatasan(page) {
  const kena = await page.getByText(/Try again later|Coba lagi nanti|We limit how often|Kami membatasi/i)
    .first().isVisible().catch(() => false);
  if (kena) throw new Error('STOP: Threads membatasi aktivitas. Hentikan dulu 1-2 hari.');
}

// Ambil username yang sedang tampil di daftar Following (Tab 1)
async function ambilDaftar(tab1) {
  const hrefs = await popupDaftar(tab1).locator('a[href*="/@"]')
    .evaluateAll(els => els.map(e => e.getAttribute('href')));
  return [...new Set(hrefs.map(userDariHref).filter(Boolean))]
    .filter(u => u.toLowerCase() !== CONFIG.MY_USERNAME.toLowerCase());
}

async function scrollDaftar(tab1) {
  const link = popupDaftar(tab1).locator('a[href*="/@"]').last();
  await link.scrollIntoViewIfNeeded().catch(() => {});
  await link.hover().catch(() => {});
  await tab1.mouse.wheel(0, acak(400, 700));
  await jeda(2, 4);
}

// true = follback, false = tidak follback, null = tidak yakin (dilewati)
async function cekFollback(tab2) {
  // 1. Tanda "Follows you" di profil
  if (await tab2.getByText(RE_BADGE).first().isVisible().catch(() => false)) return true;

  // 2. Pastikan lagi lewat daftar Following milik target
  await tab2.getByText(RE_FOLLOWERS).first().click();
  const popup = popupDaftar(tab2);
  await popup.waitFor({ timeout: 15000 });
  await jeda(1.5, 3);
  await popup.getByText(RE_TAB_FOLLOWING).first().click();
  await jeda(3, 5);

  const hrefs = await popup.locator('a[href*="/@"]')
    .evaluateAll(els => els.map(e => e.getAttribute('href')));
  if (hrefs.length === 0) return null; // daftar kosong / gagal dimuat / privat

  // Akun kita selalu muncul paling atas kalau dia follow kita
  const atas = hrefs.map(userDariHref).filter(Boolean).slice(0, 5).map(u => u.toLowerCase());
  return atas.includes(CONFIG.MY_USERNAME.toLowerCase());
}

async function unfollow(tab2, mode) {
  await tab2.reload({ waitUntil: 'domcontentloaded' });
  await jeda(4, 7);

  // Cek ulang setelah refresh supaya tidak salah unfollow
  if (mode === '1' && await tab2.getByText(RE_BADGE).first().isVisible().catch(() => false)) return false;

  await tab2.getByRole('button', { name: RE_TAB_FOLLOWING }).first().click();
  await jeda(1.5, 3);
  await tab2.locator('[role="dialog"]').getByText(RE_UNFOLLOW).first().click();
  await jeda(3, 5);
  await cekPembatasan(tab2);

  // Berhasil kalau tombol berubah jadi Follow / Follow back
  return tab2.getByRole('button', { name: /^(Follow|Follow back|Ikuti|Ikuti balik)$/ })
    .first().isVisible().catch(() => false);
}

async function prosesAkun(context, user, mode) {
  const tab2 = await context.newPage(); // sama seperti "open link in new tab"
  try {
    await tab2.goto(`${BASE}/@${user}`, { waitUntil: 'domcontentloaded' });
    await tab2.getByText(RE_FOLLOWERS).first().waitFor({ timeout: 20000 });
    await jeda(3, 6);
    await cekPembatasan(tab2);

    let alasan = 'unfollow all';
    if (mode === '1') {
      const hasil = await cekFollback(tab2);
      if (hasil === null) { log(`@${user}: tidak yakin, dilewati`); return 'skip'; }
      if (hasil) { log(`@${user}: follback ✔`); simpan(user, 'follback'); return 'follback'; }
      alasan = 'tidak follback';
    }

    if (CONFIG.DRY_RUN) {
      log(`@${user}: ${alasan} (mode tes, tidak di-unfollow)`);
      if (mode === '1') simpan(user, 'tidak-follback');
      return 'tes';
    }
    if (await unfollow(tab2, mode)) {
      log(`@${user}: ${alasan} → UNFOLLOW ✔`);
      simpan(user, 'unfollowed');
      return 'unfollowed';
    }
    log(`@${user}: unfollow tidak terkonfirmasi, dilewati`);
    return 'skip';
  } finally {
    await jeda(1, 3);
    await tab2.close();
  }
}

// Akun yang tidak perlu diproses lagi
function dilewati(user, mode) {
  if (CONFIG.WHITELIST.includes(user)) return true;
  const status = state[user]?.status;
  if (status === 'unfollowed') return true;
  if (mode === '2') return false;
  return status === 'follback' || (CONFIG.DRY_RUN && status === 'tidak-follback');
}

async function pilihMode() {
  console.log('\n=== BOT UNFOLLOW THREADS ===');
  console.log('1. Unfoll not Follback');
  console.log('2. Unfoll All Following');
  let mode;
  do { mode = (await tanya('Pilih (1/2): ')).trim(); } while (mode !== '1' && mode !== '2');

  if (mode === '2' && !CONFIG.DRY_RUN) {
    const ya = await tanya('Semua following akan di-unfollow (kecuali WHITELIST). Ketik YA untuk lanjut: ');
    if (ya.trim().toUpperCase() !== 'YA') process.exit(0);
  }
  return mode;
}

(async () => {
  const mode = await pilihMode();
  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    channel: 'chrome',
    headless: false,
    viewport: null,
  });
  const tab1 = context.pages()[0] || await context.newPage();
  await tab1.goto(`${BASE}/@${CONFIG.MY_USERNAME}`, { waitUntil: 'domcontentloaded' });

  console.log('\nDi Chrome yang terbuka:');
  console.log('1. Login Threads (cukup sekali)');
  console.log('2. Buka profil Anda, klik "followers", lalu pilih tab "Following"');
  await tanya('3. Kalau daftar Following sudah tampil, tekan ENTER di sini... ');
  await popupDaftar(tab1).waitFor({ timeout: 10000 });

  const sudah = new Set();
  let jumlahCek = 0, jumlahUnfollow = 0, kosong = 0, gagal = 0;

  try {
    while (kosong < 6 && jumlahUnfollow < CONFIG.MAX_UNFOLLOW) {
      await tab1.bringToFront();
      const target = (await ambilDaftar(tab1))
        .find(u => !sudah.has(u) && !dilewati(u, mode));

      if (!target) { kosong++; await scrollDaftar(tab1); continue; }
      kosong = 0;
      sudah.add(target);

      let hasil;
      try {
        hasil = await prosesAkun(context, target, mode);
        if (hasil === 'unfollowed') jumlahUnfollow++;
        gagal = 0;
      } catch (e) {
        if (e.message.startsWith('STOP')) throw e;
        log(`@${target}: gagal (${e.message.split('\n')[0]})`);
        if (++gagal >= 5) throw new Error('STOP: 5 kali gagal berturut-turut, cek tampilan Chrome.');
      }

      jumlahCek++;
      if (hasil === 'unfollowed') {
        if (jumlahUnfollow >= CONFIG.MAX_UNFOLLOW) break;
        const menit = acak(...CONFIG.JEDA_SETELAH_UNFOLLOW);
        const lanjut = new Date(Date.now() + menit * 60000).toLocaleTimeString('id-ID');
        log(`Jeda ${menit.toFixed(1)} menit, lanjut sekitar ${lanjut}`);
        await jeda(menit * 60);
      } else if (jumlahCek % CONFIG.ISTIRAHAT_SETIAP === 0) {
        log('Istirahat sebentar...');
        await jeda(...CONFIG.ISTIRAHAT_LAMA);
      } else {
        await jeda(...CONFIG.DELAY_ANTAR_AKUN);
      }
    }
  } catch (e) {
    log(e.message);
  }

  log(`Selesai. Dicek: ${jumlahCek}, di-unfollow: ${jumlahUnfollow}`);
  await tanya('Tekan ENTER untuk menutup Chrome... ');
  await context.close();
})();
