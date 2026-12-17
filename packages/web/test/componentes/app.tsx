// Monta la app completa. El diseño no fija si App se exporta con nombre o por defecto; se aceptan las dos.
import { render } from "@testing-library/react";
import type { ComponentType } from "react";
import * as ModApp from "../../src/App";

const mod = ModApp as unknown as { App?: ComponentType; default?: ComponentType };
export const App: ComponentType = (mod.App ?? mod.default)!;

export function montarApp(contenedor?: HTMLElement) {
  return render(<App />, contenedor ? { container: contenedor } : undefined);
}
