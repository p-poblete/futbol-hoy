import { horaLocal, resolverZona } from "../lib/dia";
import { CLAVE_LIGAS, leerLigas } from "../lib/preferencias";
import type { MensajeHistorial } from "../lib/agente";
import type { Partido } from "../lib/tipos";
import { cartel, revisarEscudos } from "./app";

interface RespuestaChat {
  texto: string;
  partidos: Partido[];
  total: number;
  actualizado: string | null;
}

const panel = document.getElementById("chat")!;
const abrir = document.getElementById("abrir-chat") as HTMLButtonElement;
const form = document.getElementById("chat-form") as HTMLFormElement;
const entrada = document.getElementById("chat-pregunta") as HTMLInputElement;
const enviar = form.querySelector<HTMLButtonElement>("button")!;
const salida = document.getElementById("chat-salida")!;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const zona = () => resolverZona(Intl.DateTimeFormat().resolvedOptions().timeZone).zona;
let historial: MensajeHistorial[] = [];

abrir.addEventListener("click", () => {
  const abierto = panel.hidden;
  panel.hidden = !abierto;
  abrir.setAttribute("aria-expanded", String(abierto));
  if (abierto) entrada.focus();
});

function mostrar(pregunta: string, r: RespuestaChat): void {
  const ahora = Date.now();
  const fuente = r.actualizado
    ? `Fuente: ESPN · actualizado ${horaLocal(Date.parse(r.actualizado), zona())}`
    : "Sin consulta a ESPN: esta respuesta no usa datos de partidos";
  const resto = r.total > r.partidos.length ? `<a class="ver-todos" href="#panel">Ver los ${r.total} partidos en la portada</a>` : "";
  salida.innerHTML =
    `<p class="sub">${esc(pregunta)}</p><p class="resp">${esc(r.texto)}</p>` +
    r.partidos.map((p) => cartel({ partido: p, favorito: false, propio: true, empezoAyer: false }, ahora)).join("") +
    resto +
    `<p class="pie-chat">${esc(fuente)}</p>`;
  revisarEscudos(salida);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const pregunta = entrada.value.trim();
  if (!pregunta || enviar.disabled) return;
  enviar.disabled = true;
  salida.setAttribute("aria-busy", "true");
  salida.innerHTML = `<p class="sub">${esc(pregunta)}</p><p class="resp" role="status">Consultando…</p>`;
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pregunta,
        historial,
        misLigas: leerLigas(localStorage.getItem(CLAVE_LIGAS)),
        zona: zona(),
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok || typeof datos.texto !== "string" || !Array.isArray(datos.partidos)) {
      throw new Error(typeof datos.error === "string" ? datos.error : "No se pudo obtener la respuesta.");
    }
    historial = [...historial, { rol: "user" as const, texto: pregunta }, { rol: "assistant" as const, texto: datos.texto }].slice(-6);
    mostrar(pregunta, datos);
    entrada.value = "";
  } catch (err) {
    const msg = err instanceof Error && err.name === "Error" ? err.message : "No se pudo contactar con el asistente. Inténtalo de nuevo.";
    salida.innerHTML = `<p class="sub">${esc(pregunta)}</p><div class="error" role="alert"><p>${esc(msg)}</p></div>`;
  } finally {
    enviar.disabled = false;
    salida.setAttribute("aria-busy", "false");
  }
});
