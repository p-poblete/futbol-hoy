import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "futbol-hoy",
    compatibilityDate: "2026-12-01",
    // Solo lo que registra el código (errores): los registros por petición guardarían la IP del visitante.
    observability: { logs: { enabled: true, invocationLogs: false } },
    env: {
      // Workers AI no tiene simulación local: va en remoto (sesión de Cloudflare y cuota diaria).
      // En `astro dev` solo con CF_AI_REMOTO=1; sin ella, la portada funciona y el chat no está disponible.
      // En build y despliegue siempre está.
      ...(process.argv.includes("dev") && process.env.CF_AI_REMOTO !== "1" ? {} : { AI: bindings.ai({ dev: { remote: true } }) }),
      // 10 preguntas por minuto y por IP; la clave es CF-Connecting-IP.
      LIMITADOR: bindings.rateLimit({ namespace: "1001", simple: { limit: 10, period: 60 } }),
    },
  },
});
