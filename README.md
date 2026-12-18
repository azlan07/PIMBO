# PIMBO

*pitih ambo untuk ambo* · Dibuat oleh **utiedev**

Aplikasi web untuk mencatat transaksi, menyusun anggaran, dan mengelola beberapa buku kas dalam Rupiah. Data disimpan di browser, dan aplikasi dapat dibuka offline setelah kunjungan pertama.

## Preview

![Ringkasan PIMBO di desktop dalam mode gelap dengan transaksi contoh](docs/preview-desktop.jpg)

<img src="docs/preview-mobile.jpg" width="320" alt="Popup Pengaturan PIMBO di HP dalam mode gelap">

## Menjalankan dan mengedit

Memerlukan Python 3, tanpa pemasangan paket npm:

```bash
python3 -m http.server 5173 --bind 127.0.0.1 --directory dist
```

Buka http://127.0.0.1:5173. `npm start` menjalankan perintah yang sama. Untuk hosting statis, unggah seluruh isi `dist/`. Gunakan HTTPS di luar localhost agar cache offline berfungsi. Jangan membuka `index.html` langsung melalui `file://`.

| Berkas | Isi |
|---|---|
| `dist/finance.mjs` | Validasi/migrasi data, saldo, laporan, anggaran, utang, jadwal, parser CSV dan pemeriksaan impor |
| `dist/ui.mjs` | Halaman, formulir, penyimpanan, impor/ekspor dan interaksi |
| `dist/style.css`, `dist/extended.css` | Tampilan desktop/HP dan mode terang/gelap |
| `dist/sw.js` | Cache offline aplikasi dan pustaka Excel |
| `dist/vendor/xlsx.mjs` | SheetJS CE 0.20.3 untuk pemrosesan Excel lokal |
| `test/finance.test.mjs` | Tes logika keuangan dan pertukaran data |

## Deploy ke Vercel

Impor repositori ini dan biarkan **Root Directory** di akar repositori. `vercel.json` memilih preset **Other**, melewati build, dan menerbitkan isi `dist/` sehingga PIMBO terbuka langsung di `/`. Untuk proyek yang sudah ada, deploy commit terbaru dari branch produksi agar konfigurasi ini terpakai.

## Fitur

- Buku kas pribadi, usaha, proyek, dan lainnya. Rekening/transaksi/anggaran/jadwal/utang terpisah per buku; laporan dapat digabung.
- Rekening tunai, bank, e-wallet, kartu, pinjaman, dan lainnya; saldo awal, saldo berjalan, ikon, dan limit kartu.
- Pemasukan, pengeluaran, transfer pokok dan biaya transfer. Edit, pencarian, filter, periode pilihan, hapus dengan urungkan dan salinan pemulihan.
- Kategori dan subkategori dua tingkat, ikon dan warna. Kategori dipakai bersama semua buku kas. Kategori biaya transfer dan bunga dipertahankan untuk perhitungan sistem.
- Anggaran total dan kategori, rentang tanggal fleksibel, awal siklus berdasarkan tanggal gajian, sisa/pemakaian dan proyeksi rata-rata akhir periode. Anggaran induk mencakup subkategori.
- Kalender bulanan untuk transaksi aktual, rencana jadwal rutin, dan jatuh tempo utang/piutang. Klik hari untuk mencatat transaksi pada tanggal tersebut.
- Jadwal harian, mingguan, dua mingguan, bulanan, tahunan; otomatis atau perlu konfirmasi. Jadwal dapat dijeda, dilewati satu kali, atau diberi tanggal akhir. Tanggal akhir bulan dan tahun kabisat dipertahankan tanpa duplikasi.
- Utang/piutang: pihak terkait, pokok awal, jatuh tempo, pembayaran sebagian, riwayat, dan bunga. Boleh membayar bunga saja. Dana awal dapat dicatat ke rekening atau dianggap sudah tercakup dalam saldo awal.
- Laporan per bulan, tahun, siklus gajian atau rentang tanggal; seluruh kategori, arus kas harian, grafik enam bulan, pembanding periode dengan jumlah hari sama, dan posisi bersih.
- Impor CSV/XLS/XLSX dengan pilihan sheet, pemetaan kolom, format angka, pratinjau, pemeriksaan baris invalid dan duplikat. Tidak menyimpan sebelum tombol impor ditekan. Maksimum file 15 MB dan 10.000 baris per sheet.
- Ekspor CSV/Excel dengan rincian transaksi; Excel juga mempunyai sheet ringkasan. Ekspor periode atau semua buku.
- Backup/pemulihan JSON lengkap, konfirmasi sebelum penggantian, satu salinan pemulihan lokal sebelumnya. Cadangan v1 dimigrasikan ke v2 dengan saldo dan transaksi tetap dipertahankan.
- Navigasi ikon saat jendela menyempit, popup Pengaturan di HP, mode terang/gelap, dan cache offline setelah kunjungan pertama. Ganti buku aktif melalui menu Buku kas.

## Aturan perhitungan

- Pokok transfer hanya berpindah antar rekening pada buku yang sama; biaya transfer adalah pengeluaran.
- Pencairan pinjaman dan pembayaran pokok memengaruhi kas dan sisa kewajiban/piutang, bukan pendapatan/pengeluaran. Bunga utang adalah pengeluaran; bunga piutang adalah pendapatan.
- Posisi bersih = saldo seluruh rekening + sisa piutang − sisa utang. Hindari mencatat kewajiban yang sama sebagai saldo negatif rekening sekaligus catatan utang.
- Saldo rekening/posisi bersih meliputi seluruh transaksi yang tersimpan. Ringkasan pendapatan dan pengeluaran memakai periode yang dipilih.
- Anggaran total dan kategori merupakan batas yang saling melengkapi; nilainya tidak dijumlahkan. Setiap kartu memakai rentang tanggal kartunya sendiri.
- Nominal menggunakan integer Rupiah, maksimum satu nominal Rp1 triliun. Saldo negatif diperbolehkan.

## Jadwal dan offline

Tidak ada server, pekerjaan latar belakang atau push notification. Jadwal diproses saat aplikasi dibuka, kembali aktif, dan setiap menit ketika terbuka. Maksimum 500 kejadian otomatis diproses per putaran; kejadian berikutnya diproses pada putaran berikutnya. Mode konfirmasi tersedia agar transaksi rutin tidak masuk tanpa diperiksa. Tanggal awal/frekuensi jadwal lama dikunci; buat jadwal baru untuk mengganti pola. Transaksi yang sudah dihasilkan tetap ada ketika jadwal dihapus.

Aplikasi beserta pustaka Excel disimpan dalam cache service worker. Perangkat harus sempat selesai memuat aplikasi saat online. Tidak ada sinkronisasi antar browser/perangkat. Menutup browser menghentikan pengingat dan pemrosesan jadwal sampai aplikasi dibuka kembali.

## Impor dan cadangan

Baris pertama CSV/Excel harus berupa nama kolom. Kolom minimum: tanggal, jenis, nominal, kategori; rekening dapat dipilih sebagai default. Jenis yang diterima: pemasukan, pengeluaran, transfer. Format tanggal YYYY-MM-DD atau DD/MM/YYYY; format angka dipilih pada pratinjau. Nama kategori/rekening harus sudah dibuat. Semua baris invalid harus diperbaiki sebelum impor; baris yang sudah tersimpan (tanggal, jenis, nominal, catatan, rekening, kategori dan biaya sama) dilewati sebanyak jumlah yang ada; baris kembar dalam satu berkas tetap diimpor. Nominal dengan pemisah yang tidak sesuai format angka ditolak.

Transaksi utang/piutang tidak diimpor dari tabel karena memerlukan hubungan data pokok/pembayaran. Gunakan JSON untuk memindahkan seluruh data termasuk hubungan tersebut. Format JSON PITIHDEN dan Catatu asli tidak langsung kompatibel dengan cadangan mandiri ini.

`localStorage` menggunakan kunci lama `catatu-mandiri-v1` agar data v1 ditemukan, dengan schema `version: 2`. Satu snapshot sebelum migrasi/impor/pemulihan/penghapusan disimpan pada `catatu-mandiri-v1-recovery`. Bila penyimpanan penuh, aplikasi meminta persetujuan, mengunduh data lama sebagai berkas, lalu menyimpan tanpa snapshot. Snapshot bukan pengganti backup berkala. Semua JSON/CSV/Excel berupa data keuangan teks biasa, tanpa enkripsi file.

Menghapus data browser, memakai mode privat, mengganti browser atau domain dapat menghilangkan akses ke catatan. Unduh JSON secara berkala. Tidak ada data pengguna maupun data uji yang disertakan dalam aplikasi.

## Cakupan yang dikeluarkan

Sesuai permintaan: tidak ada scan struk/gambar/PDF, suara, insight/layanan AI, kurs/multi-mata uang, investasi, login aplikasi, keluarga/anggota, patungan, maupun sinkronisasi.

## Pengujian

```bash
npm test
node --check dist/ui.mjs
node --check dist/finance.mjs
node --check dist/sw.js
```

Rincian pemeriksaan browser dan batas pengujian ada di `VERIFICATION.md`.

## Dependensi

SheetJS Community Edition 0.20.3 diunduh dari sumber resmi https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs dan disertakan lokal agar data tidak dikirim ke layanan konversi. Lisensi Apache-2.0 ada di `dist/vendor/LICENSE.txt`. Tidak ada dependensi runtime lain atau pemasangan paket yang diperlukan.
