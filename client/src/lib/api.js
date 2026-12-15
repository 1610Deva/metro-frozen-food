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
  { method = "GET", body, params, signal, timeout, headers, onUploadProgress, responseType } = {},
) {
  try {
    const response = await apiClient.request({
      url: path,
      method,
      data: body,
      onUploadProgress,
      params,
      signal,
      headers,
      responseType,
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

    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      throw new ApiError(
        "Waktu koneksi ke server habis. Silakan coba lagi.",
        0,
      );
    }

    if (error.response) {
      const { status, data } = error.response;

      let message =
        typeof data?.message === "string" && data.message.trim()
          ? data.message
          : "Terjadi kesalahan. Silakan coba lagi.";

      if (status === 502 || status === 503) {
        message = "Layanan sedang tidak tersedia. Silakan coba lagi.";
      } else if (status === 504) {
        message = "Waktu koneksi ke server habis. Silakan coba lagi.";
      } else if (status >= 500) {
        message = "Layanan sedang mengalami gangguan. Silakan coba lagi.";
      }

      throw new ApiError(message, status, data?.errors ?? {});
    }

    throw new ApiError("Tidak dapat terhubung ke server.", 0);
  }
}
