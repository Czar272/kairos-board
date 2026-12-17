// Build provisional de la web mientras no exista la app de Vite: copia public/ a dist/ y, si public/ no trae
// index.html, escribe una página mínima. Cuando llegue Vite, el script «build» pasa a «vite build» (que también
// copia public/, incluido _headers) y este archivo se borra.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(raiz, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(raiz, "public"), dist, { recursive: true });

if (!existsSync(join(dist, "index.html"))) {
  // Sin <style> ni <script> en línea: la CSP de _headers los bloquearía.
  writeFileSync(
    join(dist, "index.html"),
    `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Kairos Board</title>
</head>
<body>
<h1>Kairos Board</h1>
<p>La web todavía está en construcción.</p>
</body>
</html>
`,
  );
}
