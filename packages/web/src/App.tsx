// Raíz de la app (h1-web.md §4). Todo el estado mutable es por instancia (refs), nunca global: dos <App>
// en el mismo documento se comportan como dos pestañas.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { crearClienteApi, type ApiError } from "./api/cliente";
import { CabeceraApp } from "./componentes/tablero/Encabezado";
import { Tablero } from "./componentes/tablero/Tablero";
import { Configuracion, type EstadoSalir } from "./componentes/config/Configuracion";
import { AvisoError } from "./componentes/pantallas/AvisoError";
import { Cargando } from "./componentes/pantallas/Cargando";
import { Detalle } from "./componentes/pantallas/Detalle";
import { Entrada } from "./componentes/pantallas/Entrada";
import { NoEncontrado } from "./componentes/pantallas/NoEncontrado";
import { focoAlVolver, navegar, useRuta } from "./enrutador";
import { ESTADO_INICIAL, reducir } from "./estado/almacen";
import { cargarTodo } from "./estado/cargar";
import { avisarSalida, CANAL, esMensajeSalida, limpiarDispositivo } from "./estado/salir";
import type { Accion, EstadoApp } from "./estado/tipos";
import { hoyLocal } from "./logica/fechas";
import { fechaHora, horaMinuto } from "./logica/formato";
import { guardarCopia, leerCopia, leerPrefs } from "./prefs/prefs";
import { APP, textoErrorApi } from "./textos";
import { Icono } from "./componentes/comunes/Iconos";

const esDeRed = (e: ApiError) => e.kind === "network" || e.kind === "timeout";

/** ?login_error= una sola vez. Repetido, se trata como desconocido (texto genérico): "" no está en la lista. */
function leerLoginError(): string | null {
  try {
    const todos = new URLSearchParams(window.location.search).getAll("login_error");
    if (todos.length === 0) return null;
    return todos.length === 1 ? todos[0]! : "";
  } catch {
    return null;
  }
}

function dispositivo() {
  return {
    ...(typeof caches !== "undefined" ? { caches } : {}),
    storage: localStorage,
    session: sessionStorage,
  };
}

export function App() {
  const [estado, despacharBase] = useReducer(reducir, ESTADO_INICIAL);
  const estadoRef = useRef<EstadoApp>(estado);
  estadoRef.current = estado;
  const ruta = useRuta();

  const [loginError] = useState(leerLoginError);
  const [actualizando, setActualizando] = useState(false);
  const [cargadoEn, setCargadoEn] = useState<string | null>(null);
  const [configAbierta, setConfigAbierta] = useState(false);
  const [estadoSalir, setEstadoSalir] = useState<EstadoSalir>({ k: "listo" });
  const [anuncio, setAnuncio] = useState("");

  const cargaRef = useRef<AbortController | null>(null);
  const canalRef = useRef<BroadcastChannel | null>(null);
  const noAutorizadoRef = useRef<() => void>(() => {});

  const api = useMemo(() => crearClienteApi({ onUnauthorized: () => noAutorizadoRef.current() }), []);

  const despachar = useCallback((a: Accion) => despacharBase(a), []);

  const abortarCarga = useCallback(() => {
    cargaRef.current?.abort();
    cargaRef.current = null;
    setActualizando(false);
  }, []);

  // (W2, M1) Todo 401: se aborta la carga, se pasa a anon y se limpia el dispositivo. El reductor decide si
  // la entrada dice «Tu sesión terminó» (solo si había datos).
  noAutorizadoRef.current = () => {
    abortarCarga();
    despacharBase({ t: "no_autorizado" });
    setConfigAbierta(false);
    void limpiarDispositivo(dispositivo()).then(() => avisarSalida(canalRef.current ?? undefined));
  };

  const cargar = useCallback(() => {
    cargaRef.current?.abort();
    const ctrl = new AbortController();
    cargaRef.current = ctrl;
    setActualizando(true);
    const despacharCarga = (a: Accion) => {
      if (ctrl.signal.aborted) return;
      if (a.t === "board_ok" || a.t === "board_error") setActualizando(false);
      if (a.t === "board_ok") {
        setCargadoEn(new Date().toISOString());
        if (estadoRef.current.board !== null) setAnuncio(APP.actualizado);
      }
      if (a.t === "board_error" && esDeRed(a.error) && estadoRef.current.board === null) {
        // (W25, B4) Sin red al arrancar: la copia guardada, si sigue siendo válida (si no, leerCopia la borra).
        const copia = leerCopia(localStorage, new Date());
        if (copia !== null) {
          despacharBase({ t: "sin_red", board: copia.board, guardadaEn: copia.guardadaEn });
          return;
        }
      }
      despacharBase(a);
    };
    void cargarTodo(api, despacharCarga, ctrl.signal).finally(() => {
      if (cargaRef.current === ctrl) cargaRef.current = null;
    });
  }, [api]);

  // Arranque: una sola carga (sin sondeo, W22). Al desmontar se aborta lo que esté en vuelo.
  useEffect(() => {
    cargar();
    return () => {
      cargaRef.current?.abort();
      cargaRef.current = null;
    };
  }, [cargar]);

  // ?login_error= se lee una vez y se quita de la URL, conservando el resto.
  useEffect(() => {
    if (loginError === null) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("login_error");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  }, [loginError]);

  // (B2) Otras pestañas: si una sale, esta también.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CANAL);
    canalRef.current = c;
    c.onmessage = (e: MessageEvent) => {
      if (!esMensajeSalida(e.data)) return;
      cargaRef.current?.abort();
      cargaRef.current = null;
      setActualizando(false);
      setConfigAbierta(false);
      despacharBase({ t: "salio" });
      navegar("/", { replace: true });
    };
    return () => {
      c.close();
      if (canalRef.current === c) canalRef.current = null;
    };
  }, []);

  // (W25) Copia sin red: solo con sesión vigente y datos frescos del servidor.
  useEffect(() => {
    if (estado.sesion === "dentro" && estado.board !== null) guardarCopia(localStorage, estado.board, new Date());
  }, [estado.sesion, estado.board]);

  // (W13) Foco al cambiar de ruta: la tarjeta de origen al volver, o el h1 de la pantalla nueva.
  const primeraRuta = useRef(true);
  const claveRuta = ruta.nombre === "proyecto" ? ruta.id : ruta.nombre;
  useEffect(() => {
    if (primeraRuta.current) {
      primeraRuta.current = false;
      return;
    }
    const id = focoAlVolver();
    const destino = (id !== null ? document.getElementById(id)?.querySelector("a") : null) ?? document.querySelector<HTMLElement>("main h1");
    destino?.focus();
  }, [claveRuta]);

  // (M1) Primero se pasa a anon (pegajoso): nada que llegue durante la limpieza vuelve a guardar la copia.
  const terminarSalida = async (motivo?: "borrado") => {
    abortarCarga();
    setConfigAbierta(false);
    setEstadoSalir({ k: "listo" });
    despacharBase(motivo === undefined ? { t: "salio" } : { t: "salio", motivo });
    await limpiarDispositivo(dispositivo());
    avisarSalida(canalRef.current ?? undefined);
    navegar("/", { replace: true });
  };

  const salir = async () => {
    setEstadoSalir({ k: "saliendo" });
    const r = await api.logout();
    if (!r.ok) {
      if (r.error.kind === "http" && r.error.status === 401) return; // ya lo resolvió onUnauthorized
      setEstadoSalir({ k: "fallo", sinRed: estadoRef.current.sesion === "sin_red" || esDeRed(r.error) });
      return;
    }
    await terminarSalida();
  };

  // Solo en desarrollo: en producción el bloque desaparece del bundle.
  const entrarDemo = import.meta.env.DEV
    ? async () => {
        const r = await api.devLogin?.();
        if (r === undefined || !r.ok) {
          if (r !== undefined) despacharBase({ t: "aviso", texto: textoErrorApi(r.error) });
          return;
        }
        despacharBase({ t: "reiniciar" });
        cargar();
      }
    : null;

  const ahora = new Date();
  const hoy = hoyLocal(ahora);
  const board = estado.board;
  const prefs = useMemo(() => (board === null ? null : leerPrefs(localStorage, board.user.login)), [board]);

  if (estado.sesion === "comprobando") return <Cargando hoy={hoy} />;

  if (estado.sesion === "anon") {
    return (
      <>
        <Entrada
          ruta={window.location.pathname}
          loginError={loginError}
          salida={estado.salida ?? null}
          {...(entrarDemo === null || api.devLogin === undefined ? {} : { onDemo: () => void entrarDemo() })}
        />
        {estado.aviso !== null ? (
          <p className="wrap status-line" role="status">
            {estado.aviso}
          </p>
        ) : null}
      </>
    );
  }

  if (estado.sesion === "error" || board === null || prefs === null) {
    return <AvisoError hoy={hoy} error={estado.error} onReintentar={cargar} />;
  }

  let pantalla;
  if (ruta.nombre === "tablero") {
    pantalla = (
      <Tablero board={board} historias={estado.historias} prefs={prefs} hoy={hoy} hora={ahora.getHours()} api={api} despachar={despachar} />
    );
  } else if (ruta.nombre === "proyecto") {
    const p = board.projects.find((x) => x.id === ruta.id);
    pantalla = p === undefined ? <NoEncontrado proyecto /> : <Detalle proyecto={p} />;
  } else {
    pantalla = <NoEncontrado proyecto={false} />;
  }

  // (10) También sin red: si «Actualizar» falla sobre la copia guardada, el aviso se ve.
  const errorActualizar =
    estado.error !== null && (estado.sesion === "dentro" || estado.sesion === "sin_red") ? textoErrorApi(estado.error) : "";

  return (
    <>
      <CabeceraApp actualizando={actualizando} onActualizar={cargar} onConfigurar={() => setConfigAbierta(true)} anuncio={anuncio} />
      {estado.sesion === "sin_red" && estado.copiaGuardadaEn !== null ? (
        <p className="wrap strip-note">
          <Icono nombre="info" />
          <span>
            <b>{APP.sinConexion}</b>
            {APP.datosCargados(fechaHora(estado.copiaGuardadaEn))}
          </span>
        </p>
      ) : null}
      {errorActualizar !== "" ? (
        <div className="wrap">
          <div className="notice err" role="alert">
            <Icono nombre="late" />
            <div>
              <p className="t">
                {APP.noActualizo}
                {cargadoEn !== null ? APP.cargadoHoy(horaMinuto(cargadoEn)) : ""}
              </p>
              <p>{errorActualizar}</p>
            </div>
          </div>
        </div>
      ) : null}
      {estado.aviso !== null ? (
        <div className="wrap">
          <div className="notice" role="status">
            <Icono nombre="info" />
            <div>
              <p>{estado.aviso}</p>
              <button type="button" className="linkbtn" onClick={() => despacharBase({ t: "aviso", texto: null })}>
                {APP.cerrarAviso}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {pantalla}
      {configAbierta ? (
        <Configuracion
          board={board}
          api={api}
          despachar={despachar}
          estadoSalir={estadoSalir}
          onSalir={() => void salir()}
          onBorrarDispositivo={() => void terminarSalida("borrado")}
          onCerrar={() => {
            setConfigAbierta(false);
            setEstadoSalir({ k: "listo" });
          }}
        />
      ) : null}
    </>
  );
}

export default App;
