import { describe, expect, it } from "vitest";
import { suavizar } from "../src/lib/colores";

describe("suavizar", () => {
  it("baja la saturación de los azules puros de ESPN", () => {
    expect(suavizar("#0000ff")).toBe("#2929d6");
    expect(suavizar("#0000dd")).toBe("#2323ba");
  });
  it("no toca colores fuera del azul ni azules ya moderados", () => {
    expect(suavizar("#e20520")).toBe("#e20520");
    expect(suavizar("#3366cc")).toBe("#3366cc");
    expect(suavizar("#111111")).toBe("#111111");
  });
});
