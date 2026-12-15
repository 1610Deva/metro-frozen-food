# Data Science Metro Frozen Food Surabaya

## 1. Tujuan analisis

Mengantar pesanan kecil satu per satu ke lokasi yang jauh menyita waktu dan biaya. [Notebook analisis](notebooks/Metro_Frozen_Food_Surabaya.ipynb) membantu admin memperkirakan berapa banyak pesanan yang dapat diantar bersama dan berapa ongkir yang bisa dihemat dengan jadwal pengiriman setiap dua hari.

## 2. Struktur folder

| Lokasi di dalam `data-science/` | Fungsi |
|---|---|
| `notebooks/` | Analisis, simulasi, pengujian, dan ekspor CSV |
| `src/` | Modul pengiriman gabungan, analitik penjualan, dan pengujian sintetis |
| `data/raw/` | File Excel asli dari UMKM |
| `data/processed/` | Tiga CSV yang dibuat dan diperiksa oleh notebook |

## 3. Data dan privasi

Notebook menggunakan rincian penjualan Oktober 2025–September 2026 dari lembar `Data Sumber`. Setiap baris mewakili rincian produk. Lembar `Master Product` digunakan untuk memeriksa `KunciBarang`. Data penjualan menentukan pilihan produk dan harga acuan dalam simulasi. Status transaksi November 2025–September 2026 masih perlu dikonfirmasi kepada UMKM.

**Data asli UMKM bersifat rahasia.** Folder data mentah dan hasil pengolahan diabaikan oleh Git. Gunakan salinan Excel yang diperoleh dengan izin UMKM. Jangan unggah data asli atau identitas pelanggan. Bersihkan output notebook sebelum melakukan commit.

## 4. Cara menjalankan

1. Siapkan lingkungan Python dengan `numpy`, `pandas`, `openpyxl`, `matplotlib`, `ipython`, dan `ipykernel`.
2. Buat folder `data/raw/` jika belum ada. Letakkan file `Penjualan Metrofrozen Food 2 Tahun - Kategori Produk.xlsx` di dalamnya.
3. Buka [notebook](notebooks/Metro_Frozen_Food_Surabaya.ipynb) di VS Code dengan ekstensi Jupyter. Pilih kernel Python yang sudah disiapkan. Pastikan direktori kerja kernel adalah `data-science/notebooks/` karena notebook membaca `../data/raw/`.
4. Pilih **Restart Kernel**, lalu **Run All**. Sel terakhir membuat folder `data/processed/` bila diperlukan, menimpa ketiga CSV, lalu membacanya kembali. Pesan **CSV terverifikasi** menandakan pemeriksaan berhasil.

## 5. Aturan pengiriman gabungan

- Kandidat adalah pesanan yang memilih pengiriman gabungan (*batch*) dan berstatus **Belum Dikirim**.
- Pesanan dikumpulkan selama dua hari kalender WIB mulai 1 September 2026. Pesanan 1–2 September dikirim 3 September. Pesanan 29–30 September dikirim 1 Oktober.
- Semua kandidat dengan tanggal kirim, cabang, dan kecamatan yang sama masuk satu perjalanan. Dua pesanan atau lebih membentuk satu batch. Pesanan tanpa pasangan tetap dikirim sendiri sesuai jadwal.
- Ongkir tunggal sebesar Rp15.000. Ongkir satu batch sebesar Rp15.000 + Rp3.000 × jumlah tujuan. Setiap pesanan dianggap satu tujuan. Dua pesanan dalam satu batch menghabiskan Rp21.000, sehingga menghemat Rp9.000 dari biaya terpisah Rp30.000.

## 6. Hasil simulasi

Simulasi 1–30 September 2026 menggunakan 24 pesanan per hari dan seed `12026`. Dari 720 pesanan, 452 memenuhi syarat. Perhitungan ongkir mencakup **452 kandidat yang sama**, termasuk 163 pesanan yang tetap dikirim sendiri.

| Indikator | Hasil |
|---|---:|
| Pesanan tergabung | 289 dari 452 (63,94%) |
| Batch terbentuk | 120 |
| Jumlah perjalanan | 452 menjadi 283 |
| Pengurangan perjalanan | 169 (37,39%) |
| Total ongkir | Rp6.780.000 menjadi Rp5.112.000 |
| Potensi penghematan | Rp1.668.000 (24,60%) |
| Rata-rata penghematan per kandidat | Rp3.690 |

## 7. Cara menggunakan CSV

| File | Satu baris mewakili | Kolom penting |
|---|---|---|
| `zona_surabaya.csv` | Satu kecamatan (31 baris) | `kecamatan`, `cabang` |
| `pesanan_surabaya.csv` | Satu kandidat (452 baris) | `id`, `kecamatan`, `cabang`, `tanggal_kirim`, `perjalanan`, `ukuran` |
| `ongkir_surabaya.csv` | Satu perjalanan (283 baris) | `perjalanan`, `anggota`, `jumlah`, `terpisah`, `skenario`, `selisih`, `per_pesanan` |

Untuk melihat usulan batch, pilih pesanan dengan `ukuran` minimal 2 dan kelompokkan berdasarkan `perjalanan`. Cocokkan cabang dengan tabel zona melalui `kecamatan`. Gunakan `perjalanan` untuk mengambil biaya dari tabel ongkir.

**Hitung total biaya langsung dari tabel ongkir.** Setiap perjalanan memiliki biaya terpisah (`terpisah`), biaya sesuai jadwal simulasi (`skenario`), dan penghematan (`selisih`) dalam rupiah. Menjumlahkan biaya perjalanan setelah menggabungkan tabel dengan pesanan akan menghitung biaya yang sama beberapa kali.

## 8. Keterbatasan dan penggunaan di lapangan

Jumlah, waktu, tujuan, metode, dan status pesanan berasal dari asumsi. Pemetaan 31 kecamatan ke tujuh cabang serta tarif juga bersifat simulasi. **Penghematan 24,60% merupakan estimasi.**

Kapasitas kurir belum diketahui, sehingga simulasi tidak membatasi ukuran batch. Batch terbesar berisi tujuh pesanan. Sebelum menyetujui pengiriman, admin perlu memeriksa kapasitas kendaraan, jarak antaralamat, dan kesediaan pelanggan mengikuti jadwal. Konfirmasikan cakupan cabang dan tarif aktual dengan UMKM sebelum menampilkan estimasi kepada pelanggan.

## 9. Integrasi dengan aplikasi

[Modul JavaScript](src/batchDelivery.js) dapat diimpor oleh backend Node.js tanpa dependensi tambahan. Contoh berikut memakai jalur relatif dari `server/src/`. Backend perlu menyediakan `orders` dari [Prisma](../server/prisma/schema.prisma) serta satu slot operasional per pemanggilan. Jam berikut hanya contoh.

```js
import { generateBatches, calculateDeliveryCost, validateBatch } from "../../data-science/src/batchDelivery.js";

const { batches, singleOrderIds, reviewOrderIds } = generateBatches({
  orders,
  slotStart: "2026-09-03T15:00:00+07:00",
  slotEnd: "2026-09-03T17:00:00+07:00",
});
```

- **Input.** Kandidat harus memiliki `fulfillmentMethod = BATCH_DELIVERY`, `status = WAITING_FOR_BATCH`, dan `batchId = null`. Gunakan `id` unik, `branchId` cabang pemroses, `deliveryZone` berupa nama kecamatan, serta `createdAt` untuk menentukan periode WIB. Gunakan objek `Date` atau waktu ISO dengan zona waktu.
- **Jadwal.** Kirim pesanan untuk periode yang sesuai. Slot harus jatuh pada tanggal kirim dan sepenuhnya berada dalam rentang `requestedSlotStart` hingga `requestedSlotEnd`. Pesanan dengan cabang, zona, atau jadwal yang belum valid masuk `reviewOrderIds`.
- **Hasil.** Setiap entri `batches` berisi `orderIds`, `branchId`, `zoneCode`, batas slot dalam ISO UTC, serta `estimatedCost`, `separateEstimatedCost`, dan `costBreakdown`. Untuk setiap ID di `singleOrderIds`, gunakan `calculateDeliveryCost(1)`. Tarif simulasi berbeda dari [tarif contoh AI](../ai-service/data/delivery_rules.json). Sepakati tarif sebelum mengisi `Order.shippingFee`.
- **Persetujuan.** [AI Service](../ai-service/docs/INTEGRASI.md) mengurutkan maksimal 25 tujuan per permintaan. Tinjau kelompok yang lebih besar. Saat admin menyetujui, backend perlu memanggil `validateBatch(batch, currentOrders)` dengan usulan asli dan kandidat terbaru untuk slot tersebut. Jika hasilnya `false`, hitung ulang. Backend bertanggung jawab menyimpan batch dan memperbarui pesanan dalam satu transaksi.

Modul belum terhubung ke endpoint web. Jalankan [pengujian sintetis](src/batchDelivery.test.js) dari root repository dengan `node --test data-science/src/batchDelivery.test.js`. Excel dan database tidak diperlukan.

## 10. Side Quest — Dashboard Penjualan

Admin dapat memantau tren omzet, melihat produk terlaris, dan membandingkan kontribusi omzet serta volume penjualan tiap kategori. Filter periode, kategori, jenis produk, dan produk berlaku untuk seluruh dashboard. Pencarian di tabel hanya menyaring baris tabel.

### Menjalankan pratinjau

Dari root repository, jalankan `npm --prefix client ci` saat pertama kali menyiapkan frontend, lalu `npm --prefix client run dev`. Buka alamat lokal yang ditampilkan Vite dengan tambahan `/sales-dashboard.html`, misalnya [localhost:5173/sales-dashboard.html](http://localhost:5173/sales-dashboard.html).

- **Penjualan Website (contoh)** memakai [data sintetis](../client/src/data/mockSales.js). Dashboard mengambil ulang data setiap 30 detik atau saat admin menekan **Perbarui**. Angka contoh tetap sama.
- **Penjualan Historis (Excel)** membaca file pada bagian 4 langsung di browser. Pilih **Unggah Excel** atau **Ganti file Excel** untuk memperbarui data. Setelah halaman dimuat ulang, pilih kembali file. Kedua sumber dihitung terpisah.

### Cara membaca KPI

[Modul analitik](src/salesAnalytics.js) menjumlahkan omzet setelah diskon dan unit terjual, lalu menghitung produk unik berdasarkan `productKey` (`KunciBarang` pada Excel). Rerata omzet bulanan membagi omzet dengan jumlah bulan yang datanya tersedia dalam periode terpilih. Bulan tanpa penjualan produk terpilih tetap dihitung nol. Bulan yang tidak ada di sumber dikeluarkan dari pembagi.

### Integrasi admin dan evaluasi

Tim Full-stack dapat memasang [SalesDashboard](../client/src/components/sales-dashboard/SalesDashboard.jsx) di halaman khusus admin. Setelah `GET /api/admin/sales` tersedia dan dibatasi untuk admin, atur `VITE_SALES_SOURCE=api` di `client/.env` lalu mulai ulang Vite. [Layanan frontend](../client/src/services/sales.service.js) mengharapkan objek berisi array `data` dengan kolom `period` (YYYY-MM), `productKey`, `productName`, `category`, `productType` (opsional), `quantity` dan `revenue` (angka dalam rupiah).

| Checklist Side Quest | Hasil pemeriksaan |
|---|---|
| Dasbor interaktif | Empat grafik React dan Recharts serta tabel interaktif tersedia di pratinjau. |
| Indikator dan filter | Empat KPI sesuai hasil audit Excel. Filter periode dan reset berhasil diuji. |
| Pembaruan data | Unggah Excel dan pembaruan otomatis data contoh berhasil diuji. |
| Data primer UMKM | Excel UMKM dapat dibaca. Status transaksi November 2025–September 2026 masih perlu dikonfirmasi. |
| Integrasi web | Menunggu pemasangan di `/admin` dan pengujian dengan API aktual bersama tim Full-stack. |

Jalankan `npm --prefix data-science test` dari root repository untuk mengulang pengujian logika. Seluruh 8 pengujian analitik penjualan dan 9 pengujian pengiriman gabungan lulus.
