import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // while developing, the browser talks to Vite, and Vite passes /api on to the Express server
    proxy: { "/api": "http://localhost:3000" },
  },
});
