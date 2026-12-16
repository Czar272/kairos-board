// Pruebas de template.ts (diseño cli-h0 §1.6 y §3.4).
import { parseRoadmap } from "@kairos-board/roadmap";
import { describe, expect, it } from "vitest";
import { roadmapTemplate, validateProjectName } from "../src/template.js";

// Texto de §1.6 sin la línea «<!-- Formato: … -->», cuya URL pone el programador (o la quita).
const ESPERADO_SIN_FORMATO = `---
proyecto: Mi proyecto
estado: activo
alcance: borrador
actualizado: 2026-12-16
---

# ROADMAP — Mi proyecto

> **Meta (100 %):** describe qué significa terminar este proyecto.

<!-- Fecha límite opcional en un hito: ## H1 — Entrega [límite 2027-03-15] -->

## H0 — Primer hito
- [ ] Primera tarea
- [ ] Una tarea que pesa el doble (peso 2)
- [ ] Algo que depende de otra persona [externo]

## H1 — Segundo hito
- [ ] Otra tarea

## Fuera del alcance
- Lo que no cuenta para el avance.

## Radar
<!-- - **Tecnologías:** React, Cloudflare Workers -->
`;

const sinLineaFormato = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.startsWith("<!-- Formato:"))
    .join("\n");

describe("roadmapTemplate (§1.6)", () => {
  it("texto exacto, salvo la línea del enlace al formato", () => {
    expect(sinLineaFormato(roadmapTemplate("Mi proyecto", "2026-12-16"))).toBe(ESPERADO_SIN_FORMATO);
  });

  it("si existe la línea del enlace, no deja el marcador <org> y apunta a spec/roadmap-v1.md", () => {
    const linea = roadmapTemplate("Mi proyecto", "2026-12-16").split("\n").find((l) => l.startsWith("<!-- Formato:"));
    if (linea !== undefined) {
      expect(linea).not.toContain("<org>");
      expect(linea).toMatch(/^<!-- Formato: https:\/\/\S+\/spec\/roadmap-v1\.md -->$/);
    }
  });

  it("termina en un solo salto de línea y usa LF", () => {
    const t = roadmapTemplate("x", "2026-12-16");
    expect(t.endsWith("\n")).toBe(true);
    expect(t.endsWith("\n\n")).toBe(false);
    expect(t).not.toContain("\r");
  });

  it("el lector la lee sin avisos y con los valores de §1.6", () => {
    const p = parseRoadmap(roadmapTemplate("Mi proyecto", "2026-12-16"));
    expect(p.warnings).toEqual([]);
    expect(p.frontmatter).toEqual({ project: "Mi proyecto", track: null, status: "active", scope: "draft", updated: "2026-12-16" });
    expect(p.goal).toBe("describe qué significa terminar este proyecto.");
    expect(p.milestones.map((m) => [m.id, m.name, m.deadline, m.tasks.length])).toEqual([
      ["H0", "H0 — Primer hito", null, 3],
      ["H1", "H1 — Segundo hito", null, 1],
    ]);
    expect(p.radar).toEqual([]);
  });

  it.each(["Mi proyecto", "Año ñandú — 2027", "Proyecto: con dos puntos", "x", "a".repeat(200)])(
    "el nombre «%s» sobrevive la ida y vuelta por el frontmatter",
    (nombre) => {
      const p = parseRoadmap(roadmapTemplate(nombre, "2028-02-29"));
      expect(p.frontmatter.project).toBe(nombre);
      expect(p.frontmatter.updated).toBe("2028-02-29");
      expect(p.warnings).toEqual([]);
    },
  );
});

describe("validateProjectName (§3.4)", () => {
  it.each(["Mi proyecto", "  Mi proyecto  ", "Año ñandú — 2027", "a".repeat(200), "Proyecto: con dos puntos"])(
    "«%s» es válido",
    (n) => {
      expect(validateProjectName(n)).toBeNull();
    },
  );

  it.each(["", "   ", "\t"])("%j está vacío", (n) => {
    expect(validateProjectName(n)).toBe("el nombre del proyecto está vacío; usa --project <nombre>.");
  });

  it.each(["C# tools", "#", "a#b"])("«%s» lleva #", (n) => {
    expect(validateProjectName(n)).toBe(
      "el nombre del proyecto no puede llevar «#»: en el frontmatter empieza un comentario. Usa --project <nombre>.",
    );
  });

  it("201 caracteres no es válido; 200 con espacios a los lados sí", () => {
    expect(validateProjectName("a".repeat(201))).not.toBeNull();
    expect(validateProjectName("  " + "a".repeat(200) + "  ")).toBeNull();
  });

  it.each(["a\nb", "a\r\nb", "a\rb"])("%j tiene salto de línea", (n) => {
    expect(validateProjectName(n)).not.toBeNull();
  });
});
