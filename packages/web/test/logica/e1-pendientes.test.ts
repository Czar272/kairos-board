// Pruebas que faltaron en E1 (h1-web-e1-correcciones.md, punto 9 y decisiones del 2026-12-17):
// - mini resumen: cuenta las FECHAS vencidas, no los proyectos, y los terminados no cuentan como «en pausa»;
// - motivo con dato viejo: «H1 vencía el ‹fecha› (datos del ‹fecha›)».
// Los snapshots salen del lector real, con su «hoy» propio; la web usa hoy = 2026-12-16.
import { describe, expect, it } from "vitest";
import { resumir } from "../../src/logica/resumen";
import { planificar } from "../../src/logica/urgencia";
import { motivoTexto, resumenTexto } from "../../src/textos";
import { HOY, hito, idDe, pista, proyecto, snapshot, vistoHace } from "../datos/fabricas";
import { snapshotDeRoadmaps } from "../datos/lector";

const rm = (nombre: string, cuerpo: string, estado = "activo") => `---\nproyecto: ${nombre}\nestado: ${estado}\n---\n\n# ROADMAP — ${nombre}\n\n${cuerpo}`;
const deRoadmap = (id: string, nombre: string, texto: string, today = "2026-12-15") =>
  proyecto({ id: idDe(id), name: nombre, snapshot: snapshotDeRoadmaps(nombre, [{ file: "ROADMAP.md", texto }], { today, detail: "summary" }) });

// Riego Fino, con hoy del snapshot = 15 dic (spec §5, en orden):
//   H1 [5 dic]  → 15 > 5  → overdue
//   H2 [10 dic] → 15 > 10 → overdue (vencido se evalúa antes que en riesgo)
//   H3 [10 ene] → un hito anterior está vencido → at_risk
// Fechas vencidas = 2 (en un solo proyecto); arrastra 1 hito en riesgo.
const riego = deRoadmap(
  "riego",
  "Riego Fino",
  rm(
    "Riego Fino",
    "## H1 — Sensores [límite 2026-12-05]\n- [ ] Calibrar\n\n## H2 — Panel [límite 2026-12-10]\n- [ ] Pantalla\n\n## H3 — Alertas [límite 2027-01-10]\n- [ ] Avisos\n",
  ),
);
// Tienda Ceiba: activa, una fecha a tiempo.
const tienda = deRoadmap("tienda", "Tienda Ceiba", rm("Tienda Ceiba", "## H0 — Pasarela [límite 2027-01-30]\n- [x] Cuenta\n- [ ] Webhook\n"));
// Bitácora Local: en pausa.
const bitacora = deRoadmap("bitacora", "Bitácora Local", rm("Bitácora Local", "## H1 — Exportar\n- [ ] CSV\n", "pausado"));
// Huerto Urbano: terminado (pista con estado terminado y todo hecho).
const huerto = deRoadmap("huerto", "Huerto Urbano", rm("Huerto Urbano", "## H0 — Semillero\n- [x] Semillas\n", "terminado"));
// Tesis Sismo: activa con UNA fecha vencida.
const tesis = deRoadmap("tesis", "Tesis Sismo", rm("Tesis Sismo", "## H2 — Capítulo 3 [límite 2026-12-01]\n- [ ] Borrador\n"));

describe("mini resumen: fechas vencidas contadas por fecha (corrección 9)", () => {
  it("los datos son los esperados: Riego Fino con 2 vencidas y 1 en riesgo", () => {
    expect(riego.snapshot!.tracks[0]!.milestones.map((m) => m.deadline?.status)).toEqual(["overdue", "overdue", "at_risk"]);
    expect(huerto.snapshot!.tracks[0]!.status).toBe("done");
    expect(bitacora.snapshot!.tracks[0]!.status).toBe("paused");
  });

  it("un proyecto con 2 fechas vencidas → fechasVencidas 2 y «2 fechas vencidas, en Riego Fino», nunca «Una fecha vencida»", () => {
    const r = resumir(planificar([tienda, riego, bitacora], HOY), {}, HOY);
    expect(r.fechasVencidas).toBe(2);
    expect(r.vencidas.proyectos).toEqual(["Riego Fino"]);
    expect(r.vencidas.arrastrados).toBe(1);
    const t = resumenTexto(r);
    expect(t).toMatch(/\b2 fechas vencidas, en Riego Fino\b/);
    expect(t).not.toContain("Una fecha vencida");
    expect(t).toContain("1 hito");
    expect(t).not.toMatch(/[!¡]/);
  });

  it("dos proyectos con una vencida cada uno → 2 fechas, en los dos (orden de urgencia)", () => {
    // Tesis venció el 1 dic (15 días) y Riego el 5 dic (11 días) → Tesis va primero (C13: más días de retraso)
    const soloH1 = deRoadmap("riego", "Riego Fino", rm("Riego Fino", "## H1 — Sensores [límite 2026-12-05]\n- [ ] Calibrar\n"));
    const r = resumir(planificar([soloH1, tesis], HOY), {}, HOY);
    expect(r.fechasVencidas).toBe(2);
    expect(r.vencidas.proyectos).toEqual(["Tesis Sismo", "Riego Fino"]);
    const t = resumenTexto(r);
    expect(t).toMatch(/\b2 fechas vencidas\b/);
    expect(t).toContain("Tesis Sismo");
    expect(t).toContain("Riego Fino");
  });

  it("3 fechas en 2 proyectos → «3 fechas vencidas»", () => {
    const r = resumir(planificar([riego, tesis], HOY), {}, HOY);
    expect(r.fechasVencidas).toBe(3);
    expect(resumenTexto(r)).toMatch(/\b3 fechas vencidas\b/);
  });

  it("una vencida en una pista pausada de un proyecto activo no cuenta", () => {
    const p = proyecto({
      id: idDe("mixto"),
      name: "Proyecto Mixto",
      snapshot: snapshot({
        tracks: [
          pista({ name: "Activa", milestones: [hito({ id: "H0", fecha: "2027-01-30" })] }),
          pista({ name: "Pausada", status: "paused", milestones: [hito({ id: "H1", fecha: "2026-12-01", status: "overdue" })] }),
        ],
      }),
    });
    const r = resumir(planificar([p], HOY), {}, HOY);
    expect(r.fechasVencidas).toBe(0);
    expect(resumenTexto(r)).not.toMatch(/fechas? vencidas?,/);
  });
});

describe("mini resumen: los terminados no cuentan como «en pausa» (corrección 9)", () => {
  it("2 activos, 1 en pausa y 1 terminado → inactivos 1 y «2 proyectos activos y 1 en pausa.»", () => {
    const r = resumir(planificar([tienda, riego, bitacora, huerto], HOY), {}, HOY);
    expect(r.activos).toBe(2);
    expect(r.inactivos).toBe(1);
    expect(resumenTexto(r).startsWith("2 proyectos activos y 1 en pausa.")).toBe(true);
  });

  it("solo un terminado además de los activos → el texto no dice «en pausa»", () => {
    const r = resumir(planificar([tienda, riego, huerto], HOY), {}, HOY);
    expect(r.inactivos).toBe(0);
    const t = resumenTexto(r);
    expect(t.startsWith("2 proyectos activos")).toBe(true);
    expect(t).not.toMatch(/en pausa/);
  });

  it("un proyecto con una pista pausada y otra terminada sigue siendo «en pausa» (§5.3: inactivo, no todas done)", () => {
    const p = proyecto({
      id: idDe("medio"),
      name: "Proyecto Medio",
      snapshot: snapshot({
        tracks: [
          pista({ status: "paused", milestones: [hito({ id: "H0" })] }),
          pista({ status: "done", milestones: [hito({ id: "H1", complete: true })] }),
        ],
      }),
    });
    const r = resumir(planificar([tienda, p], HOY), {}, HOY);
    expect(r.inactivos).toBe(1);
    expect(resumenTexto(r)).toContain("1 en pausa");
  });
});

describe("motivo con dato viejo (decisión del 2026-12-17)", () => {
  // Formato de ‹fecha›: el diseño no lo fija (corta «10 dic» o larga «10 de diciembre»); se aceptan las dos.
  const FECHA = (d: number) => `${d} (dic|de diciembre)`;

  it("upcoming on_time con fecha pasada: «H1 vencía el 10 … (datos del 1 …)», grupo 2", () => {
    // Snapshot del 1 dic: H1 vence el 10 dic → on_time ese día. Hoy 16 dic: dleft = −6.
    const p = proyecto({
      id: idDe("viejo"),
      name: "Proyecto Viejo",
      last_seen_at: vistoHace(15),
      snapshot: snapshotDeRoadmaps("Proyecto Viejo", [{ file: "ROADMAP.md", texto: rm("Proyecto Viejo", "## H1 — Entrega [límite 2026-12-10]\n- [ ] Algo\n") }], {
        today: "2026-12-01",
        detail: "summary",
      }),
    });
    expect(p.snapshot!.tracks[0]!.milestones[0]!.deadline?.status).toBe("on_time");
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(2);
    const t = motivoTexto(f.motivo, false).replace(/[  ]/g, " ");
    expect(t).toMatch(new RegExp(`^H1 vencía el ${FECHA(10)} \\(datos del ${FECHA(1)}\\)$`));
    expect(t).not.toMatch(/venció|vencido|[!¡]/);
  });

  it("at_risk con fecha pasada (dato viejo): «H2 vencía el 12 … (datos del 1 …)»", () => {
    const p = proyecto({
      id: idDe("riesgo"),
      name: "Proyecto Riesgo",
      last_seen_at: vistoHace(15),
      snapshot: snapshot({
        today: "2026-12-01",
        tracks: [pista({ milestones: [hito({ id: "H2", name: "Panel", fecha: "2026-12-12", status: "at_risk" })] })],
      }),
    });
    // generated_at del snapshot de la fábrica es del 15 dic; se alinea con today para que «datos del» sea inequívoco
    p.snapshot!.generated_at = "2026-12-01T10:00:00-06:00";
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(1);
    const t = motivoTexto(f.motivo, false).replace(/[  ]/g, " ");
    expect(t).toMatch(new RegExp(`^H2 vencía el ${FECHA(12)} \\(datos del ${FECHA(1)}\\)$`));
  });

  it("una fecha que vence hoy no es dato viejo: «… vence hoy»", () => {
    const p = proyecto({
      id: idDe("hoy"),
      name: "Proyecto Hoy",
      snapshot: snapshot({ tracks: [pista({ milestones: [hito({ id: "H1", fecha: HOY })] })] }),
    });
    const t = motivoTexto(planificar([p], HOY).activos[0]!.motivo, false);
    expect(t).not.toMatch(/vencía/);
    expect(t).toMatch(/hoy/);
  });
});
