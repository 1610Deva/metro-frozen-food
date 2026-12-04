import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Request /api diteruskan ke backend, jadi cookie login aman (same-origin).
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
