/// <reference types="astro/client" />

/** Bindings del Worker (ver `cloudflare.config.ts`). Solo existen en el servidor. */
declare module "cloudflare:workers" {
  export const env: {
    AI?: import("./lib/agente").ClienteIA;
    LIMITADOR: import("./lib/peticion").Limitador;
  };
}
