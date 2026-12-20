/** Caché pequeña (spec §6): `caches.default` en Workers y memoria como respaldo. */
export interface CacheTexto {
  get(clave: string): Promise<string | undefined>;
  put(clave: string, valor: string, ttlSegundos: number): Promise<void>;
}

export function crearCacheMemoria(ahora: () => number = Date.now): CacheTexto {
  const mapa = new Map<string, { valor: string; vence: number }>();
  return {
    async get(clave) {
      const e = mapa.get(clave);
      if (!e) return undefined;
      if (e.vence <= ahora()) {
        mapa.delete(clave);
        return undefined;
      }
      return e.valor;
    },
    async put(clave, valor, ttl) {
      mapa.set(clave, { valor, vence: ahora() + ttl * 1000 });
    },
  };
}

interface CacheWorkers {
  match(req: string): Promise<Response | undefined>;
  put(req: string, res: Response): Promise<void>;
}

const respaldo = crearCacheMemoria();

/** `caches.default` si existe; si no (p. ej. local sin workerd), memoria del proceso. */
export function crearCache(): CacheTexto {
  const cf = (globalThis as { caches?: { default?: CacheWorkers } }).caches?.default;
  if (!cf) return respaldo;
  const url = (clave: string) => `https://cache.futbol-hoy.invalid/${clave}`;
  return {
    async get(clave) {
      const r = await cf.match(url(clave));
      return r ? await r.text() : undefined;
    },
    async put(clave, valor, ttl) {
      await cf.put(url(clave), new Response(valor, { headers: { "Cache-Control": `max-age=${ttl}` } }));
    },
  };
}
