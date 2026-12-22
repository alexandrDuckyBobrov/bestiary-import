import { defineConfig } from "vite";

export default defineConfig({
  base: "/имя-вашего-репозитория/",
  server: {
    cors: true,
  },
});
