// L2: saludo por hora local (h1-web.md §5.2, W8).
import { describe, expect, it } from "vitest";
import { saludo } from "../../src/logica/saludo";

describe("L2 saludo", () => {
  it.each([
    [0, "Buenos días, ana-dev."],
    [11, "Buenos días, ana-dev."],
    [12, "Buenas tardes, ana-dev."],
    [15, "Buenas tardes, ana-dev."],
    [18, "Buenas tardes, ana-dev."],
    [19, "Buenas noches, ana-dev."],
    [23, "Buenas noches, ana-dev."],
  ])("sin nombre elegido, a las %i usa el login", (hora, texto) => {
    expect(saludo(hora, null, "ana-dev")).toBe(texto);
  });

  it.each([
    [0, "Buenos días, Ana."],
    [11, "Buenos días, Ana."],
    [12, "Buenas tardes, Ana."],
    [18, "Buenas tardes, Ana."],
    [19, "Buenas noches, Ana."],
    [23, "Buenas noches, Ana."],
  ])("con nombre elegido, a las %i usa el nombre", (hora, texto) => {
    expect(saludo(hora, "Ana", "ana-dev")).toBe(texto);
  });

  it("acepta Unicode en el nombre", () => {
    expect(saludo(15, "Zoë Núñez", "ana-dev")).toBe("Buenas tardes, Zoë Núñez.");
  });

  it("nunca lleva signos de exclamación", () => {
    for (let h = 0; h < 24; h++) expect(saludo(h, null, "ana-dev")).not.toMatch(/[!¡]/);
  });
});
