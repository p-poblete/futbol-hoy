/// <reference types="astro/client" />

/** Secretos del Worker (en local, `.dev.vars`). Solo se leen en el servidor. */
declare module "cloudflare:workers" {
  export const env: { ANTHROPIC_API_KEY?: string };
}
