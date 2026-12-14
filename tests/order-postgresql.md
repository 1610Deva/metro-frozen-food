# Objective 15 — verifikasi PostgreSQL terisolasi

## Persiapan oleh project lead

Gunakan PostgreSQL disposable dengan migration proyek dan aplikasi yang hanya terhubung ke database tersebut. Jangan memakai Supabase bersama, akun nyata, atau stok toko. Buat dua CUSTOMER dan satu ADMIN sintetis, cabang aktif, satu cabang nonaktif, dan beberapa produk. Siapkan produk aktif dengan stok 1 pada cabang aktif, produk dengan stok tambahan untuk rollback multi-item, produk nonaktif, dan produk tanpa baris stok. Catat stok awal, jumlah pesanan serta jumlah `SALE` dan histori status sebelum setiap skenario. Gunakan fixture terpisah per skenario dan jangan memulihkan stok dengan endpoint generik.

Postman memakai cookie jar untuk satu hostname. Isi variabel kredensial lokal, UUID fixture dan `baseUrl` di koleksi Objective 15. Aktifkan `allowOrderWrites=YES` hanya setelah memastikan koneksi ke database disposable. Jalankan urutan login, quote, create, replay, recovery, dan penolakan lintas akun. Saat selesai, logout dan hapus database disposable melalui prosedur QA. Jangan ekspor cookie atau kredensial.

## Matriks integrasi nyata

| Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- |
| Pickup dan direct | Buat satu pesanan valid dari quote terkini. Untuk direct, aktifkan konfigurasi demo yang sah dan kirim alamat sintetis. | HTTP 201, status PENDING, jumlah dan harga snapshot tepat, ongkir beku sesuai quote, tidak ada batch; pickup nol. |
| Batch | Gunakan quote provisional yang valid dan konfirmasi lewat API. | HTTP 409 `BATCH_POLICY_UNAVAILABLE`; tidak ada perubahan. |
| Konflik input dan stock | Gunakan branch/produk nonaktif atau produk tanpa stok/missing stock; ubah harga atau konfigurasi demo setelah quote dan sebelum POST. | HTTP 409 dengan kode yang sesuai, tidak ada pesanan, audit, atau pengurangan. |
| Replay setelah perubahan | Sesudah 201, ubah harga atau konfigurasi pada fixture, sehingga permintaan awal tidak lagi bisa membuat pesanan baru. Kirim request asli dengan key sama. | HTTP 200, `replayed: true`, ID dan nilai asli, stok tidak berkurang lagi. Gunakan nama penerima berbeda dengan key sama dan periksa 409. |
| Dua request satu key | Kirim dua POST dengan payload dan key identik secara bersamaan pada sesi CUSTOMER yang sama. | Satu pesanan dan satu `SALE` per baris. Respons normal 201 dan 200 replay. Jika retry transaksi habis, jalankan recovery dan cocokkan ID yang sama. |
| Dua pembeli berebut stok terakhir | Dapatkan quote untuk kedua CUSTOMER ketika stok SKU bernilai 1. Kirim kedua POST pada saat yang sama dari dua sesi cookie terpisah, masing-masing satu unit dan key sendiri. | Satu pesanan berhasil, request lain konflik stok setelah retry atau dapat dipastikan dengan recovery. Stok akhir 0 dan hanya satu `SALE`. |
| Rollback kegagalan audit terlambat | Di database disposable, pasang trigger pengujian yang melempar exception pada `INSERT` ke `order_status_history` dengan `new_status = 'PENDING'` dan `previous_status IS NULL`. Gunakan payload dengan minimal dua produk dan pastikan keduanya tersedia. Jalankan POST dan hapus trigger pengujian sebelum mengulang. | API tidak melaporkan sukses. Tidak ada order, item, movement, atau perubahan pada kedua stok. Sesudah trigger dilepas, ulangi kunci asli dan verifikasi satu pesanan valid. |
| Database tidak tersedia | Hentikan database disposable selama request, lalu pulihkan. Simulasikan hilangnya respons setelah commit secara terpisah, misalnya putuskan jalur respons pada proxy pengujian. | 503 aman jika kegagalan koneksi teridentifikasi; klien menyimpan key dan keranjang. Setelah pulih, GET key yang sudah commit menunjukkan order yang sama. GET 404 sementara tidak membuka key baru. |
| Otorisasi | Guest dan ADMIN mencoba create/get; CUSTOMER B mencoba key CUSTOMER A. Kirim juga POST dengan Origin yang berbeda dari CLIENT_URL. | HTTP 401/403 dan 404 milik akun lain, atau 403 untuk origin silang. Tidak ada write atau data penerima bocor. |

Browser checkout harus mendukung Web Locks dan Web Crypto di HTTPS atau localhost, serta dapat menulis localStorage. Jika syarat gagal, pembuatan dan pemulihan melalui halaman checkout diblokir sebelum mutasi.

Periksa di DB bahwa satu histori awal berisi `previous_status IS NULL`, `new_status = 'PENDING'` dan aktor CUSTOMER. Untuk setiap baris, cocokkan `stock_after = stock_before + quantity_change`, jumlah permintaan negatif, ID stok cabang yang tepat, dan penurunan aktual dari stok sebelum request. Jangan membuktikan isolasi database menggunakan hasil mocked test.

## Verifikasi frontend pada lingkungan tersebut

1. Login sebagai CUSTOMER A dan buat quote pickup. Tombol aktif hanya setelah meninjau quote. Batalkan dialog lalu cek stok dan histori tetap.
2. Konfirmasi dan klik cepat berulang. Catat kode, status PENDING dan total server. Kuantitas identik yang terbeli hilang, item baru, kuantitas yang diedit, dan keranjang cabang berbeda dipertahankan.
3. Putuskan respons setelah server commit, refresh checkout dan pulihkan pesanan dari key yang sama. Ulangi pemulihan tanpa pengurangan kedua. Pada GET 404, pastikan UI menahan key dan meminta detail asli untuk retry. Periksa localStorage hanya mengandung metadata pemulihan yang diizinkan.
4. Logout atau ganti akun ketika POST/GET tertunda. Pastikan kartu pesanan dan data penerima sesi lama tidak tampil, cart akun lain tetap sama, dan recovery baru terlihat setelah login sebagai akun A. Ulangi pada sesi kedaluwarsa.
5. Ganti harga atau tarif sesudah acknowledgement. Pastikan 409 meminta quote dan review ulang. Untuk batch, quote tetap terlihat dan tombol create tetap nonaktif. Uji keyboard, lebar 320/360 px, serta regresi keranjang, checkout validate/quote, dan login return route.

Seluruh eksekusi Objective 15 oleh agen: NOT RUN.
