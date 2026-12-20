import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "futbol-hoy",
    compatibilityDate: "2026-12-01",
    env: {
      // Workers AI no tiene simulación local: en desarrollo y en `astro build` va en remoto
      // (hace falta sesión de Cloudflare y gasta la cuota diaria).
      AI: bindings.ai({ dev: { remote: true } }),
      // 10 preguntas por minuto y por IP; la clave es CF-Connecting-IP.
      LIMITADOR: bindings.rateLimit({ namespace: "1001", simple: { limit: 10, period: 60 } }),
    },
  },
});
