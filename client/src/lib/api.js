// // Pembungkus fetch sederhana. Cookie login ikut terkirim otomatis.
// export class ApiError extends Error {
//   constructor(message, status, errors = {}) {
//     super(message);
//     this.status = status;
//     this.errors = errors; // { namaField: "pesan" }
//   }
// }

// export async function api(path, { method = "GET", body } = {}) {
//   let res;
//   try {
//     res = await fetch(`/api${path}`, {
//       method,
//       credentials: "include",
//       headers: body ? { "Content-Type": "application/json" } : undefined,
//       body: body ? JSON.stringify(body) : undefined,
//     });
//   } catch {
//     throw new ApiError("Tidak dapat terhubung ke server.", 0);
//   }

//   const data = await res.json().catch(() => ({}));
//   if (!res.ok) {
//     throw new ApiError(data.message || "Terjadi kesalahan.", res.status, data.errors);
//   }
//   return data;
// }


import axios from "axios";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  withCredentials: true,
  timeout: 15000,
  headers: {
    Accept: "application/json",
  },
});

export class ApiError extends Error {
  constructor(message, status = 0, errors = {}) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

export async function api(
  path,
  {
    method = "GET",
    body,
    params,
    signal,
    timeout,
  } = {},
) {
  try {
    const response = await apiClient.request({
      url: path,
      method,
      data: body,
      params,
      signal,
      ...(timeout !== undefined ? { timeout } : {}),
    });

    return response.data;
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw error;
    }

    if (axios.isCancel(error)) {
      throw error;
    }

    if (
      error.code === "ECONNABORTED" ||
      error.code === "ETIMEDOUT"
    ) {
      throw new ApiError(
        "Waktu koneksi ke server habis. Silakan coba lagi.",
        0,
      );
    }

    if (error.response) {
      const { status, data } = error.response;

      throw new ApiError(
        data?.message || "Terjadi kesalahan.",
        status,
        data?.errors ?? {},
      );
    }

    throw new ApiError(
      "Tidak dapat terhubung ke server.",
      0,
    );
  }
}
