# Verifikasi Catatu mandiri 2.0

24 November 2026

## Tes otomatis

Delapan tes lulus: migrasi schema v1; transfer dengan biaya dan pemisahan buku; validasi tanggal/nominal/referensi; anggaran subkategori dan periode khusus; utang/piutang dengan pokok, bunga dan pembayaran bunga saja; jadwal tanpa duplikasi dengan tanggal akhir bulan/kabisat; parser/impor CSV dan deteksi duplikat; baca-tulis Excel dengan teks formula tetap literal.

Pemeriksaan sintaks app, UI, finance, service worker dan `git diff --check` lulus.

## Uji browser

- Membuat buku Usaha dengan siklus tanggal 25 dan rekening terpisah; buku Pribadi tetap bersaldo nol.
- Membuat subkategori Kopi; pengeluaran Rp20.000 masuk ke anggaran induk Makan & minum dengan tepat.
- Transfer Rp50.000 dengan biaya Rp2.500 memindahkan pokok; biaya masuk pengeluaran.
- Mencatat utang Rp300.000 dan pembayaran pokok Rp100.000 + bunga Rp5.000. Sisa utang Rp200.000; hanya bunga masuk biaya.
- Jadwal perlu konfirmasi mencatat satu transaksi Rp10.000, lalu tanggal berikutnya maju ke bulan berikutnya; reload tidak mencatat ulang.
- Kalender memperlihatkan tanggal dan transaksi; laporan menampilkan seluruh kategori dan perbedaan arus kas dengan pendapatan/pengeluaran.
- Impor XLSX melalui pemilih file, pemetaan otomatis, pratinjau: 2 valid + 1 duplikat. Tombol impor menyimpan tepat 2 transaksi. Ekspor Excel dari laporan berhasil diunduh.
- Halaman dimuat ulang setelah server preview dimatikan: aplikasi v2 dan navigasi tetap bekerja dari cache offline.
- Pemulihan JSON menampilkan jumlah data, meminta checkbox konfirmasi, dan berhasil mengembalikan keadaan kosong. Data uji tidak disertakan dalam sumber.
- Ringkasan diperiksa pada lebar 1440, 1024, 768, 390, dan 320 piksel: tidak ada overflow horizontal halaman. Kalender dan navigasi Lainnya diperiksa pada 320 piksel.

## Batas pemeriksaan

`GATE: ERROR` — pemeriksa desain otomatis taste-skill tidak dapat menjalankan subproses Node/Chrome dalam sandbox (`EPERM`). Tidak dinyatakan lulus dan tidak diulang. Pemeriksaan browser langsung dilakukan secara terpisah.

Belum dilakukan audit aksesibilitas/performa formal atau uji semua kombinasi perangkat/browser. Tidak ada janji pemrosesan jadwal saat browser tertutup. Parser Excel dan pengamanan file memakai pustaka lokal SheetJS; impor dibatasi ukuran dan jumlah baris, tanpa mengeksekusi rumus spreadsheet.
