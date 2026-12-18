<div align="center">

# ❄️ METRO
### Platform Pemesanan Digital dan Batch Delivery untuk Metro Frozen Food Surabaya

[![Status Proyek](https://img.shields.io/badge/Status-Dalam%20Pengembangan-yellow?style=for-the-badge)](https://github.com)
[![Capstone](https://img.shields.io/badge/Asah%202026-Capstone%20Project-blue?style=for-the-badge)](https://github.com)
[![Lisensi](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

*Meningkatkan efisiensi distribusi frozen food melalui pengiriman gabungan dan pemesanan digital yang terintegrasi.*

[Gambaran Umum](#-gambaran-umum) • [Teknologi](#-teknologi) • [Struktur Proyek](#-struktur-proyek) • [Panduan Instalasi](#-panduan-instalasi) • [Autentikasi dan API](#-autentikasi-dan-api)

</div>

---

## 📖 Gambaran Umum

**METRO** adalah platform pemesanan dan pengelolaan pengiriman berbasis web yang dirancang untuk **UMKM Metro Frozen Food Surabaya**. Dikembangkan sebagai bagian dari **Capstone Project Asah 2026**, platform ini mengintegrasikan pemesanan digital, pengelolaan inventaris, verifikasi pembayaran, dan koordinasi pengiriman untuk meningkatkan efisiensi distribusi produk frozen food.

### 🎯 Latar Belakang dan Permasalahan

Metro Frozen Food Surabaya menghadapi tantangan dalam mengelola pemesanan pelanggan dan mengoordinasikan pengiriman secara efisien. Pesanan dalam jumlah kecil yang tersebar di berbagai wilayah dapat menyebabkan biaya pengiriman per pesanan relatif tinggi apabila setiap pesanan dikirim secara terpisah, terutama ketika biaya tersebut merupakan bagian yang cukup besar dari nilai pembelian pelanggan.

Selain itu, koordinasi informasi ketersediaan produk di setiap cabang, data pesanan, pembayaran, dan jadwal pengiriman membutuhkan alur kerja yang terstruktur dan terintegrasi. Tanpa koordinasi yang efisien, proses penggabungan pesanan dengan tujuan yang berdekatan serta identifikasi peluang penghematan biaya pengiriman menjadi lebih sulit.

### 💡 Solusi yang Ditawarkan

METRO menghadirkan platform pemesanan digital terpusat yang menghubungkan pelanggan dengan produk dan cabang yang tersedia, sekaligus membantu admin mengelola pesanan dan merencanakan pengiriman.

Platform ini menyediakan tiga metode pemenuhan pesanan:

- **Self Pickup (Ambil di Toko):** Pelanggan mengambil pesanan secara langsung di cabang yang dipilih.
- **Direct Delivery (Pengiriman Langsung):** Pesanan dikirim secara individual ke alamat tujuan pelanggan.
- **Batch Delivery (Pengiriman Gabungan):** Pesanan dengan cabang pemenuhan, wilayah pengiriman, dan slot jadwal yang kompatibel dikelompokkan untuk dikirim bersama setelah melalui pemeriksaan kelayakan dan konfirmasi admin.

Batch Delivery merupakan fitur utama untuk meningkatkan efisiensi distribusi dalam proyek ini. Alih-alih mengirim setiap pesanan kecil secara terpisah, platform membantu admin mengidentifikasi kelompok pesanan yang dapat digabungkan serta membandingkan estimasi biaya operasional pengiriman terpisah dan pengiriman gabungan. Pendekatan ini bertujuan mengurangi perjalanan pengiriman yang tidak diperlukan, meningkatkan koordinasi, dan membuka peluang pemenuhan pesanan yang lebih ekonomis.

Perbandingan biaya tersebut merupakan estimasi pendukung pengambilan keputusan, bukan klaim penghematan aktual. Biaya pengiriman yang dibebankan kepada pelanggan tetap mengikuti kebijakan tarif yang berlaku.

Platform ini juga menyediakan rekomendasi cabang dan asisten belanja berbasis kecerdasan buatan untuk membantu pelanggan mengambil keputusan pembelian. Pendaftaran akun dilanjutkan dengan login secara eksplisit. Saat checkout, pilihan kecamatan berasal dari konfigurasi server; izin lokasi perangkat dan pemilihan titik pada peta dilakukan atas tindakan pelanggan. Rekomendasi cabang membedakan hasil berbasis jarak dari cakupan batch, serta memeriksa status cabang dan kecocokan stok. Kelayakan pemenuhan, jadwal, dan biaya akhir tetap ditentukan saat checkout.

> **📊 Dataset dan Keterbatasan Data:** Dataset historis bersumber dari catatan primer UMKM Metro Frozen Food. Catatan tersebut belum mencakup ID pelanggan maupun koordinat alamat pengiriman historis yang sebenarnya. Lingkungan pengembangan juga menggunakan data demonstrasi yang diberi penanda jelas, termasuk stok simulasi. Estimasi biaya dan penghematan pengiriman bukan merupakan hasil pengukuran operasional aktual.

### ✨ Fitur Utama

- **Halaman Pelanggan:** Penelusuran katalog produk, pemilihan cabang, keranjang belanja, checkout, serta riwayat pesanan.
- **Dashboard Admin:** Pengelolaan inventaris terpusat, manajemen pesanan, verifikasi pembayaran manual, dan analitik berbasis API. Verifikasi regresi dan kesiapan produksi masih terbuka.
- **Batch Delivery dan Estimasi Biaya:** Pengelompokan pesanan yang kompatibel berdasarkan data serta perbandingan estimasi biaya pengiriman. Cakupan dan jadwal pengiriman masih menggunakan konfigurasi demonstrasi; optimasi rute masih dalam pengembangan.
- **Integrasi Kecerdasan Buatan (AI):** Rekomendasi cabang, asisten belanja berbasis AI, dan penyimpanan riwayat percakapan pelanggan yang masih dalam tahap verifikasi.

---

## 🛠 Teknologi

| Bidang | Teknologi |
| :--- | :--- |
| **Frontend** | ![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat&logo=tailwind-css&logoColor=white) |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white) ![Express.js](https://img.shields.io/badge/Express.js-000000?style=flat&logo=express&logoColor=white) |
| **Basis Data dan ORM** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=flat&logo=postgresql&logoColor=white) • ![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white) • Supabase |
| **Data Science** | ![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white) ![Jupyter](https://img.shields.io/badge/Jupyter-F37626?style=flat&logo=jupyter&logoColor=white) |
| **AI Engineering** | ![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white) • API AI |

---

## 📂 Struktur Proyek

```text
metro-frozen-food/
├── client/          # Aplikasi web pelanggan dan admin (React + Vite)
├── server/          # REST API, autentikasi, dan logika bisnis (Express.js)
├── data-science/    # Algoritma Batch Delivery, notebook, dan model estimasi biaya
├── ai-service/      # Microservice untuk fitur dan integrasi berbasis AI
└── docs/            # Diagram arsitektur, spesifikasi API, dan dokumentasi teknis
```

---

## 🚀 Panduan Instalasi

Ikuti panduan berikut untuk menyiapkan dan menjalankan proyek secara lokal.

### Prasyarat

- **Node.js** dengan versi yang kompatibel dengan kebutuhan paket pada client dan server.
- **npm** atau **yarn**.
- **PostgreSQL** untuk konfigurasi basis data.
- **Python 3.10+** untuk Data Science dan layanan AI.

### 1. Konfigurasi Backend dan Basis Data

Masuk ke direktori server, konfigurasi environment variable untuk basis data pengembangan yang telah ditentukan, lalu periksa status migrasi sebelum menjalankan aplikasi.

```bash
cd server

# Salin template environment dan konfigurasi DATABASE_URL, JWT_SECRET, dll.
cp .env.example .env

# Instal dependensi
npm install

# Periksa status migrasi dan buat Prisma Client
npx prisma migrate status
npm run prisma:generate

# Jalankan server pengembangan
npm run dev
```

> **Basis data bersama:** Jika terdapat migrasi yang belum diterapkan, koordinasikan terlebih dahulu dengan penanggung jawab proyek. Gunakan hanya target basis data yang telah disetujui; jalankan migrasi yang tersedia menggunakan `npx prisma migrate deploy` setelah memperoleh persetujuan. Lakukan seeding hanya pada basis data pengembangan atau QA yang telah ditentukan. Jangan melakukan reset atau seeding ulang pada basis data bersama tanpa persetujuan.

### 2. Konfigurasi Frontend

Buka terminal baru, masuk ke direktori client, lalu jalankan server pengembangan Vite.

```bash
cd client

# Instal dependensi
npm install

# Jalankan aplikasi frontend
npm run dev
```

---

## 🔐 Autentikasi dan API

Backend menerapkan kontrol akses berdasarkan peran (*Role-Based Access Control* atau RBAC) menggunakan JWT. Endpoint yang dilindungi menggunakan middleware `authenticate` dan `authorize("ADMIN")` sesuai kebutuhan akses.

### Endpoint Autentikasi Utama

| Metode | Endpoint | Deskripsi | Akses |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Mendaftarkan akun pelanggan baru | Publik |
| `POST` | `/api/auth/login` | Pelanggan dan admin masuk dengan email dan kata sandi. Server menentukan peran akun. | Publik |
| `POST` | `/api/auth/logout` | Mengakhiri sesi atau membatalkan token | Terautentikasi |
| `GET` | `/api/auth/me` | Mengambil profil pengguna yang sedang masuk | Terautentikasi |

Registrasi tidak membuat sesi login. Setelah `POST /api/auth/register` berhasil, pelanggan diarahkan ke halaman login. Kontrak API terkini dan status verifikasi terdapat pada [API_CONTRACT_CURRENT.md](docs/API_CONTRACT_CURRENT.md) dan [PROGRESS.md](docs/PROGRESS.md).

---

## Deployment demo capstone terisolasi

Konfigurasi Objective 30-B disiapkan untuk demonstrasi nonkomersial. Verifikasi runtime **NOT RUN**. Aktifkan hanya setelah penanggung jawab proyek menyetujui target dan memverifikasi isolasi akun, data, serta bucket demo.

| Layanan | Pengaturan |
| --- | --- |
| Vercel | Root `client/`, preset Vite, Node 22.x (minimal 22.13), instalasi `npm ci --include=dev`, build `npm run build`, output `dist/`. Pertahankan `VITE_API_BASE_URL=/api`. Ganti `https://render-api.invalid` di [vercel.json](client/vercel.json) dengan origin HTTPS Express yang telah dikonfirmasi. Rewrite API dijalankan sebelum fallback React Router. Proxy lokal Vite tetap tersedia. |
| Render Express | Gunakan root repositori agar `server/` dan `data-science/` sama-sama tersedia. Sertakan keduanya dalam pemicu deployment. Pin Node 22 LTS yang lolos verifikasi. Build `npm --prefix server ci --include=dev && npm --prefix server run prisma:generate`, start `npm --prefix server start`, health `/api/health`. Gunakan `PORT` dari Render dan `NODE_ENV=production`. |
| Render FastAPI | Root `ai-service/`. Pin versi patch Python 3.13 yang telah diuji. Build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT --no-proxy-headers`, health `/health`. Gunakan snapshot Express melalui `BACKEND_SNAPSHOT_URL=https://render-api.invalid/api/internal/catalog/snapshot` dengan mengganti host placeholder. |

Isi pengaturan melalui [template Express](server/.env.example) dan [template FastAPI](ai-service/.env.example). Atur `CLIENT_URL` ke origin HTTPS Vercel yang persis sama, tanpa path atau garis miring di akhir. Gunakan `AI_SERVICE_URL` untuk origin HTTPS FastAPI dan key acak yang sama pada kedua server. Simpan JWT secret, URL basis data, key Supabase, dan key Gemini di server terkait. Key dan kredensial lain tidak boleh masuk ke variabel `VITE_*`. Endpoint bisnis FastAPI selalu memerlukan `x-internal-key`. Gunakan key pengembangan bersama untuk Express dan FastAPI lokal.

**Batch demo ter-host.** `METRO_HOSTED_DEMO_ENABLED` default nonaktif. Setelah persetujuan lead, opsi ini dapat diaktifkan bersama flag batch dan tarif demo, dua tarif yang valid, daftar teknis kecamatan, peta UUID cabang ke nama zona kanonis DS, serta konfigurasi bank simulasi `METRO_BANK_MODE=DEMO`. Konfigurasi juga memerlukan bucket bukti privat dan kredensial penyimpanan yang valid. Verifikasi status dan akses bucket secara terpisah. Flag menyatakan persetujuan operator atas isolasi data. Kode tidak dapat memastikan asal data hanya dari konfigurasi tersebut. Pakai alamat, rekening, bukti pembayaran, inventaris, dan pesanan sintetis. Jangan melakukan transfer uang.

**Sesi dan pembatasan permintaan.** Gunakan satu origin publik tetap. Verifikasi bahwa rewrite meneruskan `Origin`, cookie, `X-Checkout-Account`, dan unggahan biner. Mutasi autentikasi pada mode produksi memerlukan origin yang persis sesuai, termasuk saat smoke test melalui klien API. Respons API tidak boleh disimpan oleh cache publik. Batas login adalah 12 per email dan 180 per proses per menit. Batas registrasi adalah 5 per email dan 60 per proses per menit. Batas disimpan dalam memori dan direset ketika proses dimulai ulang. Kontrol AI di Express tetap berbasis akun. Biarkan `trust proxy` pada default `false`. Jika kelak perlu IP klien untuk pembatasan di Express, izinkan hanya IP/CIDR ingress yang dikonfirmasi penyedia dan verifikasi bahwa proxy terakhir menimpa header forwarding pada semua jalur, termasuk jalur langsung ke Render. Hindari kepercayaan global atau jumlah hop tetap tanpa verifikasi jalur.

**Akun demo.** Seed admin hanya dijalankan secara manual dengan persetujuan lead pada basis data demo yang telah diperiksa. Wajib isi `ADMIN_EMAIL` dan password acak unik minimal 16 karakter serta maksimal 72 byte, dengan huruf besar, huruf kecil, angka, dan simbol. Seed menolak akun yang sudah ada. Audit akun lama dengan kueri baca saja yang menampilkan ID, email, dan peran, termasuk email fallback lama `admin@metrofrozen.test` dan akun admin yang asalnya belum diketahui. Bandingkan dengan daftar operator yang disetujui. Jangan menampilkan hash, mencoba kredensial lama di layanan publik, atau mengubah akun selama audit. Tunda publikasi jika masih ada akun yang belum dapat diverifikasi, lalu minta persetujuan terpisah untuk remediasi.

## 📌 Status Proyek

- [x] Inisialisasi repository dan arsitektur folder monorepo
- [x] Penyiapan dasar frontend dan backend
- [x] Autentikasi berbasis peran dan seeding basis data
- [x] Integrasi skema PostgreSQL (Supabase) dan Prisma
- [x] Alur utama pemesanan, inventaris, dan pembayaran manual
- [x] Batch Delivery yang dikelola admin dan estimasi biaya berbasis Data Science (konfigurasi demonstrasi)
- [x] Integrasi rekomendasi cabang dan asisten belanja berbasis AI
- [x] Penyimpanan riwayat percakapan AI (telah diimplementasikan; hasil verifikasi dicatat terpisah)
- [x] Optimasi rute pengiriman
- [x] Analitik dan wawasan bisnis (diimplementasikan; verifikasi lanjutan tercatat di PROGRESS.md)
- [x] Pengujian regresi menyeluruh dan deployment production

---

<div align="center">
  <sub>Dikembangkan dengan ❤️ oleh <strong>A26 - CS012 BaGuS Team</strong> — Capstone Project Asah 2026</sub>
</div>
