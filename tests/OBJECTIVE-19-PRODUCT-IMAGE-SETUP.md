# Setup gambar produk Objective 19-F.1

Di proyek Supabase QA, buat bucket publik dengan ID persis `metro-product-images`. Izinkan `image/webp` untuk objek tersimpan dan batas penyimpanan minimal 5 MiB. Akses publik digunakan untuk membaca gambar katalog melalui URL objek. Periksa seluruh policy `storage.objects` agar `anon` dan `authenticated` tidak diizinkan mengunggah, mengganti, atau menghapus objek bucket tersebut. Backend tepercaya menulis melalui kredensial server. Bucket `metro-payment-proofs` atau bucket bukti pembayaran yang dikonfigurasi tetap privat dan terpisah.

| Variabel server | Nilai |
|---|---|
| `METRO_PRODUCT_IMAGE_BUCKET` | `metro-product-images` |
| `METRO_PROOF_STORAGE_URL` | Origin HTTPS proyek Supabase yang sama, tanpa path. Gunakan konfigurasi server yang sudah ada. |
| `METRO_PROOF_SERVICE_KEY` | Kredensial REST Storage yang sudah ada, hanya di secret manager server. |
| `CLIENT_URL` | Origin tepercaya frontend admin, tanpa slash akhir. Default `http://localhost:5173`. |

`METRO_PROOF_BUCKET` tetap menunjuk bucket bukti pembayaran privat yang sudah digunakan. Backend menolak konfigurasi jika nilainya sama dengan bucket produk. Hindari kredensial Storage di konfigurasi `VITE_*`, koleksi Postman, atau log. Jika proxy membatasi request, izinkan payload gambar hingga 5 MiB pada rute upload admin dan pertahankan pembatasan lalu lintas operasional.

## API dan penyimpanan

`POST /api/admin/products/image` menerima byte mentah `image/jpeg`, `image/png`, atau `image/webp`. Rute memakai cookie sesi ADMIN, `Origin` tepercaya, `X-Checkout-Account`, dan respons `Cache-Control: no-store`. Respons 200 berbentuk `{"success":true,"data":{"imageUrl":"https://<project>/storage/v1/object/public/metro-product-images/v1/<sha256>.webp"}}`.

Ukuran input maksimal 5 MiB. Server memeriksa signature, tipe hasil decode, animasi, dan batas 16.000.000 piksel. Sharp menerapkan orientasi EXIF, menghapus metadata asal, menyesuaikan sisi hingga 1200 × 1200 tanpa memperbesar gambar, dan mengodekan WebP kualitas 85. Server menggunakan hash SHA-256 atas hasil normalisasi dan menonaktifkan overwrite. Bila Storage melaporkan duplikat, server memeriksa bahwa byte objek tersimpan benar-benar sama sebelum mengembalikan URL.

| HTTP | Kode / kondisi |
|---|---|
| 400 | `IMAGE_INVALID`, `IMAGE_ANIMATED`, atau `IMAGE_PIXELS` |
| 401, 403 | Sesi hilang, bukan ADMIN, origin tidak sesuai, atau akun aktif berbeda |
| 413 | `IMAGE_TOO_LARGE` |
| 415 | `IMAGE_TYPE` atau `IMAGE_ENCODING` |
| 503 | `IMAGE_PROCESSING_UNAVAILABLE`, `IMAGE_STORAGE_CONFIG`, `IMAGE_STORAGE_UNAVAILABLE`, atau `DATABASE_UNAVAILABLE` pada autentikasi |

Upload dan mutasi produk adalah dua operasi. URL publik baru disimpan ke `Product.imageUrl` lewat CRUD yang sudah ada. Jika simpan ditolak, URL hasil upload masih bisa digunakan dalam form yang sama. Jika hasil simpan belum pasti, periksa produk pada daftar sebelum mencoba perubahan lagi.

## Verifikasi Supabase aktual di lingkungan QA

1. Sebelum memasang gambar, buka panel Supabase dan periksa ID dan flag publik kedua bucket. Di Postman, gunakan cookie admin QA dan isi `adminAccountId` dari `GET /api/auth/me`. Pada API QA lokal, aktifkan `allowCatalogWrites=DISPOSABLE_QA_ONLY` dan `allowQaImageUpload=YES`. Di folder **QA product images**, pilih file kecil asli pada Body → binary. Atur `qaImageType=image/png` untuk PNG, lalu jalankan **Upload one local QA fixture and record URL** dua kali. Harapkan 200, URL identik, satu objek WebP berdasarkan digest, dan tidak ada produk yang dibuat dari upload saja.
2. Buka URL hasil upload di jendela privat tanpa cookie. Harapkan 200 dan `Content-Type: image/webp`. Bukti pembayaran yang sudah tersedia di QA tetap hanya dapat diakses melalui alur privat. Periksa policy dari dashboard dan pastikan sesi publik/customer tidak memperoleh izin tulis pada bucket produk.
3. Pada proyek QA terisolasi, uji konfigurasi kosong serta bucket produk yang dibuat privat sementara. Harapkan 503 `IMAGE_STORAGE_CONFIG`, termasuk bila metadata bucket berbeda. Pulihkan pengaturan QA yang benar sebelum mengulang. Saat verifikasi selesai, matikan kembali opt-in Postman.

## Rekonsiliasi manual objek yang tidak dirujuk

Jeda penulis katalog, unggahan, dan form admin yang sedang berjalan. Tunggu sampai hasil mutasi yang belum pasti dapat direkonsiliasi. Bandingkan daftar objek `v1/<sha256>.webp` pada bucket produk dengan semua URL gambar yang tersimpan, termasuk produk nonaktif dan sistem lain yang mungkin berbagi bucket. Pertahankan objek jika referensi belum dapat dipastikan. Hapus hanya objek yang benar-benar tidak dirujuk melalui Supabase Storage Dashboard atau API Storage sesuai izin operasi. Jangan menghapus metadata Storage melalui SQL, URL eksternal, atau objek pada bucket bukti pembayaran. Lanjutkan penulisan setelah verifikasi selesai.
