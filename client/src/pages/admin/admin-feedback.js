const duplicates = {
  products: ["sku", "SKU Sudah Digunakan", "SKU", "Perbaiki SKU"],
  categories: ["name", "Nama Kategori Sudah Digunakan", "Nama kategori", "Perbaiki Nama"],
  branches: ["code", "Kode Cabang Sudah Digunakan", "Kode cabang", "Perbaiki Kode"],
};
const labels = {
  sku: "SKU", name: "Nama", code: "Kode cabang", price: "Harga", categoryId: "Kategori",
  latitude: "Lintang", longitude: "Bujur", imageUrl: "Gambar produk",
};

export function normalizeAdminError(error, { resource, input, stage = "save" } = {}) {
  const status = error.status;
  const code = error.errors?.code;
  const fields = error.errors?.fields ?? {};
  const field = Object.keys(fields).find((key) => key !== "form");
  const info = (title, description, resolution, extra = {}) => ({
    title, description, resolution, fields, field, action: "Kembali", ...extra,
  });
  const review = { review: true, action: "Periksa Data Terbaru" };

  if (status === 401) return info("Sesi Telah Berakhir", "Sesi admin sudah tidak berlaku.", "Masuk kembali sebelum melanjutkan.", { blocked: true });
  if (status === 403) {
    if (code === "ACCOUNT_CHANGED") return info("Akun Aktif Berubah", "Sesi di server berbeda dari akun pada halaman ini.", "Buka kembali halaman dengan akun admin yang sesuai.", { blocked: true });
    if (code === "ORIGIN_DENIED") return info("Asal Permintaan Ditolak", "Server tidak mengenali alamat halaman sebagai aplikasi tepercaya.", "Buka panel admin dari alamat aplikasi yang telah dikonfigurasi.");
    return info("Akses Ditolak", "Akun ini tidak berwenang menjalankan tindakan tersebut.", "Gunakan akun dengan akses administrator.");
  }
  if (code === "DUPLICATE" && duplicates[resource]) {
    const [key, title, label, action] = duplicates[resource];
    if (Object.hasOwn(fields, key)) return info(title,
      `${label} yang dimasukkan sudah dipakai oleh data lain.`, `Gunakan ${label.toLowerCase()} yang unik, lalu simpan kembali.`,
      { field: key, action, detail: typeof input?.[key] === "string" ? `${label} yang bermasalah: ${input[key].slice(0, 150)}` : undefined });
  }
  if (code === "CATEGORY_UNAVAILABLE") return info("Kategori Tidak Tersedia", "Kategori yang dipilih tidak dapat digunakan untuk menyimpan produk.",
    "Pilih kategori yang masih tersedia, lalu simpan kembali.", { field: "categoryId", action: "Pilih Kategori" });
  if (code === "CATEGORY_DELETE_CHANGED") return info("Data Kategori Berubah",
    "Penghapusan dibatalkan karena data kategori atau produk terdampak berubah.",
    "Muat ulang dan tinjau kembali daftar produk terdampak.", review);
  if (code === "SYSTEM_CATEGORY_PROTECTED") return info("Kategori Sistem Dilindungi",
    "Belum Dikategorikan menampung produk yang perlu dikelompokkan kembali.", "Kelola kategorinya dari Manajemen Produk.", review);
  if (code === "SYSTEM_CATEGORY_NAME_RESERVED") return info("Nama Kategori Dikhususkan",
    "Belum Dikategorikan digunakan oleh sistem.", "Pilih nama lain untuk kategori reguler.", { action: "Ganti Nama" });
  if (code === "SYSTEM_CATEGORY_CONFLICT") return info("Kategori Sistem Tidak Tersedia",
    "Nama atau identitas kategori sistem berbenturan dengan data yang sudah ada.",
    "Jika nama tersebut dipakai kategori toko, ubah nama kategori toko lalu tinjau ulang penghapusan. Untuk benturan identitas, hubungi pengelola.", review);
  if (code === "RESOURCE_IN_USE") return info("Cabang Masih Digunakan",
    "Cabang memiliki stok, pesanan, atau batch yang tersimpan.", "Pertimbangkan penonaktifan jika cabang tidak memiliki pekerjaan terbuka.");
  if (code === "BRANCH_HAS_OPEN_WORK") return info("Cabang Masih Beroperasi", "Masih ada pesanan atau batch yang belum berstatus terminal.",
    "Tunggu hingga pesanan dan batch tersebut selesai atau mencapai status terminal sebelum menonaktifkan cabang.");
  if (status === 404 && resource !== "stock") return info(resource === "products" ? "Produk Tidak Ditemukan" :
    resource === "branches" ? "Cabang Tidak Ditemukan" : "Kategori Tidak Ditemukan",
  "Data yang dipilih tidak lagi tersedia.", "Periksa daftar terbaru sebelum melanjutkan.", review);
  if (code === "CONCURRENT_CHANGE") return info("Data Berubah Saat Diproses", "Perubahan berbenturan dengan operasi lain.",
    "Periksa data terbaru sebelum mengulangi tindakan.", review);

  if (code === "STOCK_CHANGED") return info("Stok Sudah Berubah",
    "Saldo atau versi stok berbeda dari data yang Anda tinjau. Stok awal mungkin sudah dikonfigurasi.",
    "Muat stok terbaru dan tinjau kembali sebelum mengirim perubahan.", { ...review, action: "Muat Stok Terbaru" });
  if (code === "STOCK_NOT_CONFIGURED") return info("Stok Belum Dikonfigurasi", "Pasangan produk dan cabang belum memiliki stok tercatat.",
    "Muat data terbaru lalu gunakan Tambah Stok.", { ...review, action: "Muat Stok Terbaru" });
  if (code === "INSUFFICIENT_STOCK") return info("Stok Tidak Mencukupi", "Jumlah pengurangan melebihi saldo stok.",
    "Periksa stok tercatat dan ubah jumlah pengurangan.");
  if (code === "STOCK_OVERFLOW" || code === "NO_STOCK_CHANGE") return info("Jumlah Stok Tidak Valid",
    code === "STOCK_OVERFLOW" ? "Hasil melewati batas stok." : "Target sama dengan stok yang tercatat.",
    "Masukkan jumlah atau target yang berbeda.");
  if (code === "INVENTORY_INACTIVE" || code === "PRODUCT_NOT_FOUND" || code === "BRANCH_NOT_FOUND") {
    return info("Perubahan Stok Tidak Tersedia", "Produk atau cabang sudah nonaktif atau tidak tersedia.",
      "Periksa kembali status produk dan cabang.", review);
  }
  if (code === "MUTATION_KEY_MISMATCH") return info("Kunci Pergerakan Tidak Cocok",
    "Kunci telah dipakai untuk intent lain atau belum bisa dipastikan untuk akun ini.",
    "Periksa status dengan kunci yang sama. Hubungi pengelola jika belum ditemukan.");
  if (code === "STOCK_RECOVERY_UNAVAILABLE") return info("Pemulihan Stok Tidak Tersedia",
    "Browser tidak dapat menjaga identitas perubahan stok secara aman.",
    "Gunakan HTTPS atau localhost dan pastikan penyimpanan lokal serta Web Locks tersedia.");
  if (code === "MOVEMENT_NOT_FOUND" || code === "STOCK_OUTCOME_UNRESOLVED") return info("Status Perubahan Stok Belum Diketahui",
    "Pergerakan belum dapat dipastikan. Permintaan sebelumnya mungkin masih diproses.",
    "Periksa kembali dengan kunci yang sama. Hubungi pengelola jika status tetap tidak ditemukan.");

  if (stage === "upload") {
    const next = "Pilih JPEG, PNG, atau WebP statis dengan ukuran maksimal 5 MiB.";
    if (code === "IMAGE_TOO_LARGE" || status === 413) return info("Gambar Terlalu Besar", "Ukuran file melebihi 5 MiB.", next, { field: "imageUrl", action: "Pilih Gambar" });
    if (code === "IMAGE_PIXELS") return info("Resolusi Gambar Terlalu Besar", "Resolusi input melebihi 16 megapiksel.", "Perkecil resolusi lalu pilih kembali gambar.", { field: "imageUrl" });
    if (code === "IMAGE_ANIMATED") return info("Gambar Animasi Tidak Didukung", "File memuat lebih dari satu bingkai.", next, { field: "imageUrl" });
    if (code === "IMAGE_TYPE" || status === 415) return info("Format Gambar Tidak Didukung", "Jenis file atau encoding permintaan tidak didukung.", next, { field: "imageUrl" });
    if (code === "IMAGE_INVALID" || status === 400) return info("Gambar Tidak Dapat Dibaca", "Isi file rusak atau berbeda dari format gambar yang dinyatakan.", next, { field: "imageUrl" });
    if (code === "IMAGE_STORAGE_CONFIG") return info("Penyimpanan Gambar Belum Siap", "Konfigurasi bucket gambar produk belum sesuai.", "Minta pengelola memeriksa konfigurasi server dan bucket publik khusus produk.");
    if (code === "IMAGE_PROCESSING_UNAVAILABLE") return info("Pemrosesan Gambar Belum Tersedia", "Server belum bisa memproses file gambar.",
      "Coba kembali setelah pengelola memulihkan pemroses gambar.");
    if (code === "DATABASE_UNAVAILABLE") return info("Database Tidak Tersedia", "Server belum bisa memeriksa sesi admin. Penyimpanan produk belum dimulai.",
      "Tunggu hingga database tersedia sebelum melanjutkan.");
    return info(code === "IMAGE_STORAGE_UNAVAILABLE" ? "Penyimpanan Gambar Tidak Tersedia" :
      status ? "Layanan Unggah Tidak Tersedia" : "Koneksi Unggah Terputus",
      "URL gambar belum diterima. Penyimpanan produk belum dimulai.",
      "Periksa koneksi atau layanan penyimpanan, lalu simpan kembali. File yang sama dapat memakai objek yang sudah tersimpan.");
  }
  if (!status || status >= 500) return info("Status Penyimpanan Belum Diketahui",
    code === "DATABASE_UNAVAILABLE"
      ? "Database sedang tidak dapat diakses. Perubahan mungkin sudah tersimpan."
      : "Server tidak mengonfirmasi hasilnya. Perubahan mungkin sudah tersimpan.",
    "Periksa data terbaru sebelum mencoba lagi.", review);
  if (status === 400) {
    if (field === "price") return info("Harga Tidak Valid", "Harga harus berupa nominal nonnegatif dengan maksimal dua angka desimal.", "Perbaiki harga lalu simpan kembali.", { action: "Perbaiki Harga" });
    if (field === "latitude" || field === "longitude") return info("Koordinat Tidak Valid", "Lintang harus berada antara −90 dan 90, serta bujur antara −180 dan 180.",
      "Gunakan paling banyak tujuh angka setelah titik desimal.", { action: "Perbaiki Koordinat" });
    return info("Periksa Isian", "Beberapa isian perlu diperbaiki.", "Periksa petunjuk pada field yang ditandai.",
      { detail: field && labels[field] ? `Field yang perlu diperiksa: ${labels[field]}` : undefined, action: "Perbaiki Isian" });
  }
  if (status === 409) return info("Perubahan Berbenturan", "Server menolak perubahan, tetapi tidak memberikan penyebab yang lebih terperinci.",
    "Periksa data terbaru sebelum melanjutkan.", review);
  return info("Tindakan Tidak Dapat Diselesaikan", "Server tidak menerima tindakan ini.", "Periksa data dan akses akun sebelum melanjutkan.");
}

export function focusAdminField(form, name) {
  if (!form || !name) return;
  const field = [...form.querySelectorAll("[data-admin-field]")].find((element) => element.dataset.adminField === name);
  if (!field) return;
  const details = field.closest("details");
  if (details) details.open = true;
  field.querySelector("input:not([type=hidden]), select, textarea, button")?.focus();
}

export function invalidAdminFields(form) {
  return Object.fromEntries([...form.elements].filter((control) => control.name && control.willValidate && !control.validity.valid)
    .map((control) => [control.name, control.validationMessage]));
}
