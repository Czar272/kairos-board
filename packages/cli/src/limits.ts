// Revisa los límites del schema que los tipos no garantizan, puro (diseño §1.9, §3.2 y D8).
// Fuente: spec/snapshot-v1.schema.json (shortText 1–200, text ≤ 500, path, date, commit y maxItems).
import { isValidDate, type Snapshot } from "@kairos-board/roadmap";
import { codePointLength } from "./text.js";

export interface LimitProblem {
  path: string;
  file?: string;
  message: string;
}

const PATH = /^(?!\/)(?!.*\.\.)[^\\]+$/;
const COMMIT = /^[0-9a-f]{7,40}$/;

/** Recolector de problemas con la pista actual, para no repetir `file` en cada llamada. */
class Revision {
  readonly problems: LimitProblem[] = [];
  file: string | undefined;

  private add(path: string, message: string): void {
    this.problems.push(this.file === undefined ? { path, message } : { path, file: this.file, message });
  }

  shortText(path: string, v: string): void {
    const n = codePointLength(v);
    if (n === 0) this.add(path, "no puede estar vacío.");
    else if (n > 200) this.add(path, `tiene ${n} caracteres; el máximo es 200.`);
  }

  text(path: string, v: string): void {
    const n = codePointLength(v);
    if (n > 500) this.add(path, `tiene ${n} caracteres; el máximo es 500.`);
  }

  path(path: string, v: string): void {
    if (codePointLength(v) < 1 || codePointLength(v) > 300 || !PATH.test(v)) this.add(path, "no es una ruta válida.");
  }

  date(path: string, v: string): void {
    if (!isValidDate(v)) this.add(path, "no es una fecha AAAA-MM-DD válida.");
  }

  commit(path: string, v: string): void {
    if (!COMMIT.test(v)) this.add(path, "no es un SHA de commit válido.");
  }

  /** maxItems; devuelve la lista para recorrerla igual (se reportan todos los problemas, decisión 14). */
  items<T>(path: string, list: T[], max: number): T[] {
    if (list.length > max) this.add(path, `tiene ${list.length} elementos; el máximo es ${max}.`);
    return list;
  }

  empty(path: string): void {
    this.add(path, "no puede estar vacío.");
  }
}

/** Lista de problemas en el orden de recorrido del objeto; vacía si el snapshot cumple los límites. */
export function checkSnapshot(s: Snapshot): LimitProblem[] {
  const r = new Revision();

  r.date("today", s.today);
  r.shortText("reader.name", s.reader.name);
  r.shortText("reader.version", s.reader.version);
  if (s.commit !== undefined) r.commit("commit", s.commit);
  r.shortText("project.name", s.project.name);

  if (s.tracks.length === 0) r.empty("tracks");
  r.items("tracks", s.tracks, 20).forEach((t, i) => {
    const p = `tracks[${i}]`;
    r.file = t.file;
    if (t.name !== null) r.shortText(`${p}.name`, t.name);
    r.path(`${p}.file`, t.file);
    if (t.updated !== null) r.date(`${p}.updated`, t.updated);
    if (t.goal !== null) r.text(`${p}.goal`, t.goal);

    r.items(`${p}.milestones`, t.milestones, 100).forEach((m, j) => {
      const pm = `${p}.milestones[${j}]`;
      r.shortText(`${pm}.name`, m.name);
      if (m.deadline !== null) r.date(`${pm}.deadline.date`, m.deadline.date);
      if (m.tasks !== undefined) {
        r.items(`${pm}.tasks`, m.tasks, 1000).forEach((task, k) => r.text(`${pm}.tasks[${k}].text`, task.text));
      }
    });

    if (t.next.milestone !== null) r.shortText(`${p}.next.milestone`, t.next.milestone);
    if (t.next.task !== null) r.text(`${p}.next.task`, t.next.task);
    r.items(`${p}.next.waiting_on`, t.next.waiting_on, 200).forEach((w, k) => r.text(`${p}.next.waiting_on[${k}]`, w));
    if (t.next.meanwhile !== null) {
      r.shortText(`${p}.next.meanwhile.milestone`, t.next.meanwhile.milestone);
      r.text(`${p}.next.meanwhile.task`, t.next.meanwhile.task);
    }

    r.items(`${p}.external_pending`, t.external_pending, 200).forEach((e, k) => r.text(`${p}.external_pending[${k}]`, e));

    r.items(`${p}.radar`, t.radar, 50).forEach((item, k) => {
      r.shortText(`${p}.radar[${k}].key`, item.key);
      r.text(`${p}.radar[${k}].value`, item.value);
    });
  });
  r.file = undefined;

  r.items("warnings", s.warnings, 100).forEach((w, i) => {
    r.path(`warnings[${i}].file`, w.file);
    r.text(`warnings[${i}].message`, w.message);
  });

  return r.problems;
}
