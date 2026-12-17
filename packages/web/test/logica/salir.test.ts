// L40 y L55: limpieza del dispositivo y mensajes entre pestañas (h1-web.md §4.4, W3, B2).
import { describe, expect, it, vi } from "vitest";
import { avisarSalida, CANAL, esMensajeSalida, limpiarDispositivo } from "../../src/estado/salir";
import { CacheStorageFalso, StorageEnMemoria } from "../datos/falsos";

describe("L40 limpiarDispositivo", () => {
  it("borra todas las cachés, la copia sin red y sessionStorage; conserva las preferencias y el tema", async () => {
    const caches = new CacheStorageFalso();
    await caches.open("kairos-static-abc123");
    await caches.open("otra-cache");
    const storage = new StorageEnMemoria();
    storage.setItem("kairos.copia.v1", JSON.stringify({ v: 1, guardadaEn: "2026-12-16T21:00:00.000Z", board: {} }));
    const prefs = JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana" });
    storage.setItem("kairos.prefs.v1", prefs);
    storage.setItem("kairos.tema.v1", "cuaderno");
    const session = new StorageEnMemoria();
    session.setItem("algo", "1");

    await limpiarDispositivo({ caches: caches as unknown as CacheStorage, storage, session });

    expect(await caches.keys()).toEqual([]);
    expect(storage.getItem("kairos.copia.v1")).toBeNull();
    expect(storage.getItem("kairos.prefs.v1")).toBe(prefs);
    expect(storage.getItem("kairos.tema.v1")).toBe("cuaderno");
    expect(session.length).toBe(0);
  });

  it("sin caches (contexto no seguro) no falla y limpia lo demás", async () => {
    const storage = new StorageEnMemoria();
    storage.setItem("kairos.copia.v1", "{}");
    const session = new StorageEnMemoria();
    await expect(limpiarDispositivo({ storage, session })).resolves.toBeUndefined();
    expect(storage.getItem("kairos.copia.v1")).toBeNull();
  });
});

describe("L55 esMensajeSalida", () => {
  it.each([
    [{ t: "salio" }, true],
    [{ t: "otro" }, false],
    ["salio", false],
    [null, false],
    [{ t: "salio", x: 1 }, true],
    [undefined, false],
    [[], false],
    [{ t: ["salio"] }, false],
  ])("%j → %s", (data, esperado) => {
    expect(esMensajeSalida(data)).toBe(esperado);
  });
});

describe("avisarSalida", () => {
  it("publica { t: \"salio\" } en el canal kairos", () => {
    expect(CANAL).toBe("kairos");
    const postMessage = vi.fn();
    avisarSalida({ postMessage } as unknown as BroadcastChannel);
    expect(postMessage).toHaveBeenCalledWith({ t: "salio" });
  });

  it("sin canal no hace nada ni lanza", () => {
    expect(() => avisarSalida(undefined)).not.toThrow();
  });
});
