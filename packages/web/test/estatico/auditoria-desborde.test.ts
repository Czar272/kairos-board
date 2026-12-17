// Auditoría W10 / W22: «sin scroll horizontal en móvil». happy-dom no calcula el layout, así que se comprueba
// en el CSS que todo elemento que muestra textos del snapshot o del usuario (nombres de hasta 100 caracteres
// sin espacios, logins, waiting_on) pueda partir palabras largas: overflow-wrap anywhere/break-word o word-break,
// en su regla o en body/html (que se hereda).
import { describe, expect, it } from "vitest";
import { hojasCss, leer } from "./fuente";

const css = hojasCss().map(leer).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");

/** Declaraciones de todas las reglas cuyo selector (en cualquier punto de la lista) termina en `sufijo`. */
function declaracionesDe(sufijo: string): string {
  const out: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    const selectores = m[1]!.split(",").map((s) => s.trim().replace(/\s+/g, " "));
    if (selectores.some((s) => s === sufijo || s.endsWith(" " + sufijo))) out.push(m[2]!);
  }
  return out.join(";");
}

const PARTE = /overflow-wrap:\s*(anywhere|break-word)|word-break:\s*break-(all|word)/;
const heredado = PARTE.test(declaracionesDe("body")) || PARTE.test(declaracionesDe("html"));

describe("auditoría · textos largos no ensanchan la página en móvil (W10)", () => {
  it.each([
    [".ftask .where", "«Para hoy»: proyecto · pista · hito (nombre del proyecto hasta 100 caracteres)"],
    [".hello .greet", "saludo con el login o el nombre elegido (hasta 40 sin espacios)"],
    [".hello .lede", "mini resumen con nombres de proyecto"],
    [".card .waiting", "«Esperando: …» con los nombres de waiting_on"],
  ])("%s (%s) puede partir palabras largas", (sel) => {
    expect(heredado || PARTE.test(declaracionesDe(sel))).toBe(true);
  });
});
