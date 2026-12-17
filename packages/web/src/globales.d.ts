// Declaraciones globales de la app.
import "react";

declare module "react" {
  interface CSSProperties {
    /** Color del proyecto: siempre el valor de varColor() (B9). */
    "--pc"?: string;
  }
}
