// Tipos de la web: instancian los genéricos de @kairos-board/api/contract con el Snapshot del lector (h1-web.md §2.2).
// Solo `import type`: nada de la API ni del lector entra al bundle.
import type { Snapshot } from "@kairos-board/roadmap";
import type * as C from "@kairos-board/api/contract";

export type { DeadlineStatus, Milestone, Next, Snapshot, Track } from "@kairos-board/roadmap";
export type Proyecto = C.ProjectDto<Snapshot>;
export type ProyectoConSnapshot = Proyecto & { snapshot: Snapshot; last_seen_at: string };
export type Board = C.BoardResponse<Snapshot>;
export type CrearRespuesta = C.CreateProjectResponse<Snapshot>;
export type { ErrorCode, HistoryDay, HistoryResponse, LoginErrorCode, RotateTokenResponse } from "@kairos-board/api/contract";
