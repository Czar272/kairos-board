// Registro del service worker. Es para E4: en E1 nadie lo llama todavía (main.tsx no lo importa).
// Solo en producción y si el navegador lo admite.
export function registrarSW(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
    // sin service worker la web sigue funcionando
  });
}
