// Tablero de ejemplo con 5 proyectos ficticios (4 activos y 1 en pausa) para las pruebas de componentes.
// Orden esperado por urgencia (hoy 2026-12-16), calculado a mano con la tabla de h1-web.md §5.3:
//   1. Riego Fino     grupo 0 (H1 vencido el 5 dic, 11 días)
//   2. Tienda Ceiba   grupo 2 (Pagos H0 el 30 dic, dleft 14, firme, 33 %)
//   3. Tesis Sismo    grupo 2 (H2 el 15 feb, dleft 61; espera a terceros con «mientras tanto»)
//   4. Huerto Urbano  grupo 3 (sin fechas)
//   En pausa: Bitácora Local.
// El orden del board (servidor) es otro a propósito: Tesis, Huerto, Tienda, Riego, Bitácora.
import { board, hito, idDe, pista, proyecto, snapshot, vistoHace } from "./fabricas";

export const ID = {
  riego: idDe("riego"),
  tienda: idDe("tienda"),
  tesis: idDe("tesis"),
  huerto: idDe("huerto"),
  bitacora: idDe("bitacora"),
};

export const riego = proyecto({
  id: ID.riego,
  name: "Riego Fino",
  last_seen_at: vistoHace(3),
  created_at: "2026-11-04T15:00:00.000Z",
  snapshot: snapshot({
    name: "Riego Fino",
    percent: 40,
    tracks: [
      pista({
        milestones: [
          hito({ id: "H1", name: "H1 Sensores", fecha: "2026-12-05", status: "overdue", percent: 50 }),
          hito({ id: "H2", name: "H2 Panel", fecha: "2026-12-20", status: "at_risk" }),
        ],
        task: "Calibrar el sensor de humedad",
      }),
    ],
  }),
});

// percent 55 con weight_done 1 de 3 a propósito: la web debe mostrar 55 (del snapshot), nunca 33.
export const tienda = proyecto({
  id: ID.tienda,
  name: "Tienda Ceiba",
  last_seen_at: vistoHace(9),
  created_at: "2026-11-03T15:00:00.000Z",
  snapshot: snapshot({
    name: "Tienda Ceiba",
    percent: 55,
    weight_done: 1,
    weight_total: 3,
    tracks: [
      pista({
        name: "Web",
        file: "web/ROADMAP.md",
        milestones: [
          hito({ id: "H0", name: "H0 Catálogo", complete: true, fecha: "2026-11-30", status: "met" }),
          hito({ id: "H1", name: "H1 Carrito", fecha: "2027-01-20" }),
        ],
        task: "Resumen de compra",
      }),
      pista({
        name: "Pagos",
        file: "pagos/ROADMAP.md",
        milestones: [hito({ id: "H0", name: "H0 Pasarela", fecha: "2026-12-30", firm: true, percent: 33 })],
        task: "Webhook de pago confirmado",
      }),
    ],
  }),
});

export const tesis = proyecto({
  id: ID.tesis,
  name: "Tesis Sismo",
  last_seen_at: vistoHace(20),
  created_at: "2026-11-01T15:00:00.000Z",
  snapshot: snapshot({
    name: "Tesis Sismo",
    percent: null,
    weight_done: 0,
    weight_total: 0,
    tracks: [
      pista({
        percent: null,
        milestones: [hito({ id: "H2", name: "H2 Capítulo 3", fecha: "2027-02-15" }), hito({ id: "H3", name: "H3 Capítulo 4" })],
        nextMilestone: "Capítulo 3",
        task: null,
        waiting_on: ["Revisión de la asesora"],
        meanwhile: { milestone: "Capítulo 4", task: "Redactar la metodología" },
      }),
    ],
  }),
});

export const huerto = proyecto({
  id: ID.huerto,
  name: "Huerto Urbano",
  last_seen_at: vistoHace(0),
  created_at: "2026-11-02T15:00:00.000Z",
  snapshot: snapshot({
    name: "Huerto Urbano",
    percent: 10,
    tracks: [pista({ milestones: [hito({ id: "H0", name: "H0 Semillero" })], task: "Comprar semillas" })],
  }),
});

export const bitacora = proyecto({
  id: ID.bitacora,
  name: "Bitácora Local",
  last_seen_at: vistoHace(30),
  created_at: "2026-11-05T15:00:00.000Z",
  snapshot: snapshot({
    name: "Bitácora Local",
    percent: 70,
    tracks: [pista({ status: "paused", milestones: [hito({ id: "H1", name: "H1 Exportar" })], task: "Retomar la bitácora" })],
  }),
});

export const NOMBRES = ["Riego Fino", "Tienda Ceiba", "Tesis Sismo", "Huerto Urbano", "Bitácora Local"];
export const TAREAS = ["Calibrar el sensor de humedad", "Webhook de pago confirmado", "Redactar la metodología", "Comprar semillas", "Retomar la bitácora"];

export function tableroEjemplo(login = "ana-dev") {
  return board([tesis, huerto, tienda, riego, bitacora], login);
}
