import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRoadmap, summarizeProject, summarizeTrack } from "../src/index.js";

const spec = (path: string) => readFileSync(new URL(`../../../spec/${path}`, import.meta.url), "utf8");

/** El ROADMAP de ejemplo de la sección 2 de spec/roadmap-v1.md. */
function specExample(): string {
  const md = spec("roadmap-v1.md");
  const block = /```markdown\n([\s\S]*?)\n```/.exec(md);
  if (!block) throw new Error("No se encontró el ejemplo en spec/roadmap-v1.md");
  return block[1]!;
}

describe("conformidad con spec/ejemplos", () => {
  it.each(["full", "summary"] as const)("el ejemplo del spec produce snapshot-%s.json", (detail) => {
    const expected = JSON.parse(spec(`ejemplos/snapshot-${detail}.json`));
    const parsed = parseRoadmap(specExample());
    const track = summarizeTrack(parsed, { file: "ROADMAP.md", today: expected.today, detail });

    expect(track).toEqual(expected.tracks[0]);
    expect(summarizeProject(parsed.frontmatter.project!, [track])).toEqual(expected.project);
    expect(parsed.warnings).toEqual(expected.warnings);
  });
});
