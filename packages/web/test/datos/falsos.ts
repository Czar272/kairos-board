// Dobles de prueba: Storage en memoria, CacheStorage falso y BroadcastChannel falso compartido.

export class StorageEnMemoria implements Storage {
  private m = new Map<string, string>();
  get length(): number {
    return this.m.size;
  }
  clear(): void {
    this.m.clear();
  }
  getItem(k: string): string | null {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  key(i: number): string | null {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  setItem(k: string, v: string): void {
    this.m.set(k, String(v));
  }
  [nombre: string]: unknown;
}

/** Cache falso: guarda pares (URL → Response) y deja inspeccionar las claves. */
export class CacheFalso {
  readonly entradas = new Map<string, Response>();
  async match(req: RequestInfo | URL): Promise<Response | undefined> {
    const r = this.entradas.get(clave(req));
    return r?.clone();
  }
  async put(req: RequestInfo | URL, res: Response): Promise<void> {
    this.entradas.set(clave(req), res);
  }
  async add(req: RequestInfo | URL): Promise<void> {
    this.entradas.set(clave(req), new Response("estático"));
  }
  async addAll(reqs: (RequestInfo | URL)[]): Promise<void> {
    for (const r of reqs) await this.add(r);
  }
  async delete(req: RequestInfo | URL): Promise<boolean> {
    return this.entradas.delete(clave(req));
  }
  async keys(): Promise<Request[]> {
    return [...this.entradas.keys()].map((u) => new Request(u));
  }
}

function clave(req: RequestInfo | URL): string {
  const u = typeof req === "string" ? req : req instanceof URL ? req.href : req.url;
  return new URL(u, "https://kairos.test").href;
}

export class CacheStorageFalso {
  readonly cajas = new Map<string, CacheFalso>();
  async open(nombre: string): Promise<CacheFalso> {
    if (!this.cajas.has(nombre)) this.cajas.set(nombre, new CacheFalso());
    return this.cajas.get(nombre)!;
  }
  async has(nombre: string): Promise<boolean> {
    return this.cajas.has(nombre);
  }
  async delete(nombre: string): Promise<boolean> {
    return this.cajas.delete(nombre);
  }
  async keys(): Promise<string[]> {
    return [...this.cajas.keys()];
  }
  async match(req: RequestInfo | URL): Promise<Response | undefined> {
    for (const c of this.cajas.values()) {
      const r = await c.match(req);
      if (r) return r;
    }
    return undefined;
  }
  /** Todas las URL guardadas en todas las cachés. */
  todasLasClaves(): string[] {
    return [...this.cajas.values()].flatMap((c) => [...c.entradas.keys()]);
  }
}

/** BroadcastChannel falso: entrega a las demás instancias del mismo nombre, nunca a la que publica. */
export class CanalFalso extends EventTarget {
  static abiertos = new Set<CanalFalso>();
  static publicados: { nombre: string; data: unknown }[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  cerrado = false;
  constructor(readonly name: string) {
    super();
    CanalFalso.abiertos.add(this);
  }
  postMessage(data: unknown): void {
    CanalFalso.publicados.push({ nombre: this.name, data });
    for (const otro of CanalFalso.abiertos) {
      if (otro === this || otro.cerrado || otro.name !== this.name) continue;
      queueMicrotask(() => {
        const ev = new MessageEvent("message", { data });
        otro.onmessage?.(ev);
        otro.dispatchEvent(ev);
      });
    }
  }
  close(): void {
    this.cerrado = true;
    CanalFalso.abiertos.delete(this);
  }
  static reiniciar(): void {
    CanalFalso.abiertos.clear();
    CanalFalso.publicados = [];
  }
}
