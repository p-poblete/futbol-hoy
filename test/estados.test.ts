import { describe, expect, it } from "vitest";
import { clasificarEstado } from "../src/lib/estados";

const ap = (c: string, d = "") => clasificarEstado(c, d);

describe("tabla de estados ESPN", () => {
  it("en juego, descanso, prórroga y penales → vivo", () => {
    for (const c of ["STATUS_IN_PROGRESS", "STATUS_FIRST_HALF", "STATUS_SECOND_HALF", "STATUS_HALFTIME", "STATUS_OVERTIME", "STATUS_SHOOTOUT"]) {
      expect(ap(c).apartado).toBe("vivo");
    }
  });
  it("programado y retrasado → por jugar; solo el retrasado lleva etiqueta", () => {
    expect(ap("STATUS_SCHEDULED")).toEqual({ codigo: "STATUS_SCHEDULED", apartado: "porJugar" });
    expect(ap("STATUS_DELAYED")).toMatchObject({ apartado: "porJugar", etiqueta: "Retrasado" });
  });
  it("finalizado → finalizado", () => {
    for (const c of ["STATUS_FULL_TIME", "STATUS_FINAL", "STATUS_FINAL_AET", "STATUS_FINAL_PEN"]) {
      expect(ap(c)).toEqual({ codigo: c, apartado: "finalizado" });
    }
  });
  it("aplazado, suspendido y cancelado → finalizado con etiqueta", () => {
    expect(ap("STATUS_POSTPONED")).toMatchObject({ apartado: "finalizado", etiqueta: "Aplazado" });
    expect(ap("STATUS_SUSPENDED")).toMatchObject({ apartado: "finalizado", etiqueta: "Suspendido" });
    expect(ap("STATUS_CANCELED")).toMatchObject({ apartado: "finalizado", etiqueta: "Cancelado" });
  });
  it("desconocido → desconocido con la descripción de ESPN", () => {
    expect(ap("STATUS_RARO", "Algo raro")).toEqual({ codigo: "STATUS_RARO", apartado: "desconocido", etiqueta: "Algo raro" });
  });
});
