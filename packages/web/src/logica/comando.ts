// Instrucción de enlace para el CLI (h1-web.md §5.12; H1-13: nunca enseña echo ni <<<).
export const SERVIDOR_POR_DEFECTO = "https://kairos-board.pages.dev/api";

export function comandoLink(projectId: string, server: string): string {
  return server === SERVIDOR_POR_DEFECTO ? `kairos link ${projectId}` : `kairos link ${projectId} --server ${server}`;
}
