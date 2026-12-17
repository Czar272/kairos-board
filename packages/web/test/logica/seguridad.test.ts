// L29–L33: rutas seguras, entrada, comando de enlace y errores de login (h1-web.md §3.2, §4.7, §5.12; h1-api.md §3.5).
import { describe, expect, it } from "vitest";
import { comandoLink, SERVIDOR_POR_DEFECTO } from "../../src/logica/comando";
import { avatarSeguro, safeHref, safeNextCliente, urlEntrar } from "../../src/logica/seguridad";
import { resolverRuta } from "../../src/enrutador";
import { loginErrorTexto } from "../../src/textos";

describe("L29 safeNextCliente (mismas reglas que safeNext de la API)", () => {
  it.each([
    [null, "/"],
    ["/proyecto/p_abcdefghijklmnop", "/proyecto/p_abcdefghijklmnop"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["/api/v1/board", "/"],
    ["/a b", "/"],
    // bordes derivados de §3.5: controles, longitud y vacío
    ["/a\tb", "/"],
    ["/a\u0000", "/"],
    ["", "/"],
    ["proyecto/p_abcdefghijklmnop", "/"],
    ["/" + "a".repeat(199), "/" + "a".repeat(199)], // 200 caracteres: vale
    ["/" + "a".repeat(200), "/"], // 201: no
    ["/", "/"],
  ])("%j → %j", (entrada, salida) => {
    expect(safeNextCliente(entrada)).toBe(salida);
  });
});

describe("L30 urlEntrar", () => {
  it("lleva la ruta actual codificada", () => {
    expect(urlEntrar("/proyecto/p_abcdefghijklmnop")).toBe("/api/v1/auth/github/login?next=%2Fproyecto%2Fp_abcdefghijklmnop");
  });
  it("desde la raíz", () => {
    expect(urlEntrar("/")).toBe("/api/v1/auth/github/login?next=%2F");
  });
  it("una ruta peligrosa se reduce a /", () => {
    expect(urlEntrar("//evil.example")).toBe("/api/v1/auth/github/login?next=%2F");
  });
});

describe("L31 safeHref: solo rutas internas (B8)", () => {
  it.each(["/", "/proyecto/p_abcdefghijklmnop", "/proyecto/p_abcdefghijklmnop/", "/?x=1", "/#arriba"])("acepta %j", (h) => {
    expect(safeHref(h)).toBe(h);
  });

  it.each([
    "https://ejemplo.com",
    "http://ejemplo.com",
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "\tjavascript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,hola",
    "vbscript:msgbox",
    "mailto:ana@example.com",
    "//evil",
    "/\\evil",
    "/a\\b",
    "proyecto/p_abc",
    "./proyecto",
    "",
    "/a b",
    "/a\nb",
    "/a\u0000",
  ])("rechaza %j", (h) => {
    expect(safeHref(h)).toBeNull();
  });
});

describe("avatarSeguro", () => {
  it("solo avatars.githubusercontent.com por https", () => {
    expect(avatarSeguro("https://avatars.githubusercontent.com/u/1?v=4")).toBe("https://avatars.githubusercontent.com/u/1?v=4");
    expect(avatarSeguro(null)).toBeNull();
    expect(avatarSeguro("http://avatars.githubusercontent.com/u/1")).toBeNull();
    expect(avatarSeguro("https://avatars.githubusercontent.com.evil.example/u/1")).toBeNull();
    expect(avatarSeguro("javascript:alert(1)")).toBeNull();
  });
});

describe("L32 comandoLink", () => {
  it("servidor por defecto → sin --server", () => {
    expect(SERVIDOR_POR_DEFECTO).toBe("https://kairos-board.pages.dev/api");
    expect(comandoLink("p_abcdefghijklmnop", "https://kairos-board.pages.dev/api")).toBe("kairos link p_abcdefghijklmnop");
  });
  it("otro servidor → con --server", () => {
    expect(comandoLink("p_abcdefghijklmnop", "http://localhost:5173/api")).toBe(
      "kairos link p_abcdefghijklmnop --server http://localhost:5173/api",
    );
  });
  it("nunca enseña echo ni <<<", () => {
    for (const s of ["https://kairos-board.pages.dev/api", "http://localhost:5173/api"]) {
      const c = comandoLink("p_abcdefghijklmnop", s);
      expect(c).not.toMatch(/echo|<<<|\|/);
    }
  });
});

describe("L33 loginErrorTexto", () => {
  // Los textos de h1-web.md §3.2 y de ux-tablero.md §12.1 difieren en la redacción; las expresiones
  // aceptan las dos versiones y fijan lo que ambas comparten (ver ambigüedades en el informe).
  it.each([
    ["github_denied", /Cancelaste .*GitHub.*Entrar con GitHub/s],
    ["state_mismatch", /caducó o se abrió en otra pestaña/],
    ["github_error", /GitHub no respondió como/],
    ["not_invited", /beta cerrada/],
  ])("%s → su texto", (codigo, re) => {
    const t = loginErrorTexto(codigo);
    expect(t).not.toBeNull();
    expect(t!).toMatch(re);
  });

  it.each(["x", "", "<script>", "github_denied github_denied", "GITHUB_DENIED", "toString", "__proto__"])(
    "desconocido o vacío (%j) → texto genérico",
    (raw) => {
      const t = loginErrorTexto(raw);
      expect(t).toMatch(/No se pudo (completar la entrada|iniciar sesión)/);
    },
  );

  it("null → null", () => {
    expect(loginErrorTexto(null)).toBeNull();
  });

  it("nunca contiene el valor crudo", () => {
    for (const raw of ["<script>", "<b>hola</b>", "ana-dev-malicioso", "x\"onerror=1"]) {
      expect(loginErrorTexto(raw)).not.toContain(raw);
    }
  });

  it("los 4 códigos dan textos distintos entre sí y del genérico", () => {
    const textos = ["github_denied", "state_mismatch", "github_error", "not_invited", "x"].map(loginErrorTexto);
    expect(new Set(textos).size).toBe(5);
  });

  it("sin signos de exclamación", () => {
    for (const c of ["github_denied", "state_mismatch", "github_error", "not_invited", "x"]) {
      expect(loginErrorTexto(c)).not.toMatch(/[!¡]/);
    }
  });
});

describe("resolverRuta (§4.7, pura)", () => {
  it.each([
    ["/", { nombre: "tablero" }],
    ["/proyecto/p_abcdefghijklmnop", { nombre: "proyecto", id: "p_abcdefghijklmnop" }],
    ["/proyecto/p_abcdefghijklmnop/", { nombre: "proyecto", id: "p_abcdefghijklmnop" }],
    ["/proyecto/P_ABC", { nombre: "no_encontrada" }],
    ["/proyecto/x", { nombre: "no_encontrada" }],
    ["/proyecto/", { nombre: "no_encontrada" }],
    ["/proyecto/p_abcdefghijklmno1", { nombre: "no_encontrada" }], // el 1 no está en base32 [a-z2-7]
    ["/otra", { nombre: "no_encontrada" }],
  ])("%s", (ruta, esperado) => {
    expect(resolverRuta(ruta)).toEqual(esperado);
  });
});
