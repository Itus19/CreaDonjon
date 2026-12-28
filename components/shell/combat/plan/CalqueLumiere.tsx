"use client";

import { voileLumiere, type Lumiere, type ZoneDurable, type ZonePeinte } from "@/lib/ui/planCombat";
import { CalqueZones } from "./CalqueZones";
import type { Dessin } from "./dessin";

/** V3.1-184 : le voile de la lumière faible ou des ténèbres, sous tout le dessin. Les halos des torches sont des zones peintes (`CalqueZones`), dans leur ordre. */
export function VoileDeLumiere({ lumiere }: { lumiere: Lumiere | string | null }) {
  const voile = voileLumiere(lumiere);
  return voile ? <div className={`pointer-events-none absolute inset-0 ${voile}`} data-testid="plan-voile" aria-hidden="true" /> : null;
}

/** Une joueuse ne voit rien dans des ténèbres : ses zones opaques se peignent par-dessus les jetons. */
export function CalqueTenebres({ peintes, zones, ecran, k }: Pick<Dessin, "ecran" | "k"> & { peintes: readonly ZonePeinte[]; zones: readonly ZoneDurable[] }) {
  return <CalqueZones peintes={peintes.filter((z) => z.opaque)} zones={zones} ecran={ecran} k={k} />;
}
