# Kamus Data (Data Dictionary) — Dataset Model AI Metro Frozen Food Surabaya

## 1. Informasi Umum Dataset
- **Nama File:** `data-science/data/processed/katalog_produk_ai.csv`
- **Sumber Data:** 100% Data Primer UMKM Metro Frozen Food Surabaya (`Penjualan Metrofrozen Food 2 Tahun - Kategori Produk_clean.xlsx`, periode 12 bulan: Oktober 2025 – September 2026)
- **Format & Encoding:** CSV (pemisah koma `,`), UTF-8
- **Dimensi Data:** 1.006 baris produk unik × 17 kolom (0 nilai kosong / *missing values*)
- **Aturan Pembersihan:** 2 item berkategori `Nonproduk` (*Ongkir* dan *Air Panas*) telah disaring keluar agar tidak direkomendasikan sebagai produk makanan.

---

## 2. Deskripsi Kolom (17 Variabel)

| No | Nama Kolom | Tipe Data | Rentang / Kategori Nilai | Deskripsi & Cara Penggunaan |
| :- | :--- | :--- | :--- | :--- |
| 1 | `Kode` | String | 983 kode unik (Contoh: `AAA kecap inggris 140ml`) | Kode barang asli dari pencatatan kasir UMKM. |
| 2 | `Barang` | String | 1.006 nama unik (Contoh: `AAA Kecap Inggris 140ml`) | Nama tampilan produk yang ramah dibaca pengguna (*display name*). |
| 3 | `KunciBarang` | String | 1.006 kunci unik (Contoh: `aaa kecap inggris 140ml`) | **Primary Key** produk (huruf kecil & tanpa spasi berlebih) untuk menggabungkan tabel. |
| 4 | `Kategori` | String | 22 kategori (Contoh: `Saus & bumbu`, `Olahan siap masak`) | Pengelompokan utama produk untuk filter pencarian atau rekomendasi berbasis kategori. |
| 5 | `Jenis Produk` | String | 223 jenis (Contoh: `Kecap`, `Nugget`, `Sosis`) | Sub-kategori spesifik produk untuk pencocokan kebutuhan bahan masakan. |
| 6 | `frekuensi_transaksi` | Integer | `1` – `83` | Jumlah kemunculan baris transaksi produk selama 12 bulan pengamatan. |
| 7 | `bulan_aktif` | Integer | `1` – `12` bulan | Banyaknya bulan di mana produk tercatat memiliki penjualan (> 0 unit). |
| 8 | `total_terjual` | Integer | `1` – `70.476` unit | Akumulasi total kuantitas unit produk yang terjual selama 12 bulan. |
| 9 | `total_omzet` | Integer | `Rp2.000` – `Rp258.777.550` | Akumulasi total nilai penjualan kotor dikurangi diskon (dalam Rupiah). |
| 10 | `total_diskon` | Integer | `0` | Akumulasi potongan harga per baris transaksi (seluruh catatan sumber bernilai `0`). |
| 11 | `harga_min` | Integer | `Rp300` – `Rp108.000` | Harga jual satuan terendah yang pernah tercatat untuk produk tersebut. |
| 12 | `harga_max` | Integer | `Rp500` – `Rp108.000` | Harga jual satuan tertinggi yang pernah tercatat untuk produk tersebut. |
| 13 | `harga_acuan` | Integer | `Rp399` – `Rp108.000` | **Fitur turunan:** Rata-rata harga jual bersih per unit (`round(total_omzet / total_terjual)`). |
| 14 | `rata_unit_per_bulan` | Float | `1,00` – `5.873,00` unit/bulan | **Fitur turunan:** Kecepatan rata-rata penjualan per bulan aktif (`total_terjual / bulan_aktif`). |
| 15 | `segmen_harga` | String | `Ekonomis`, `Menengah`, `Premium` | **Fitur turunan (kuantil):** `Ekonomis` (≤ Rp8.987), `Menengah` (Rp8.988 – Rp20.171), `Premium` (> Rp20.171). |
| 16 | `label_popularitas` | String | `Best Seller`, `Reguler`, `Slow Moving` | **Label target:** `Best Seller` (top 20%, ≥ 329 unit), `Reguler` (23 – 328 unit), `Slow Moving` (bottom 30%, ≤ 22 unit). |
| 17 | `teks_konteks` | String | 1.006 kalimat deskriptif unik | **Fitur Gen AI / RAG:** Ringkasan teks terstruktur berisi nama, kategori, harga, segmen, dan status popularitas siap pakai untuk *prompt* atau *embedding*. |

---

## 3. Panduan Singkat Penggunaan oleh Tim AI (`ai-service`)
- **Untuk Chatbot / Rekomendasi Berbasis Teks (RAG):** Gunakan kolom `KunciBarang` sebagai ID dokumen dan kolom `teks_konteks` sebagai konten utama pencarian semantik (*retrieval*), disertai filter metadata `Kategori`, `segmen_harga`, dan `label_popularitas`.
- **Untuk Model Klasifikasi / Prediksi Popularitas:** Gunakan `label_popularitas` sebagai variabel target (`y`), dengan fitur numerik dan kategorikal (`Kategori`, `Jenis Produk`, `harga_acuan`, `bulan_aktif`, `frekuensi_transaksi`) sebagai input (`X`) — **jangan** memasukkan `total_terjual` atau `total_omzet` sebagai fitur input jika memprediksi `label_popularitas` karena label tersebut diturunkan langsung dari `total_terjual` (*data leakage*).