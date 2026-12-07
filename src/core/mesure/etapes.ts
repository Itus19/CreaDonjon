/**
 * V3.2-246 — découpe un journal de mesure en tours (ou en ouvertures), étape
 * par étape. Les étapes viennent de `lib/mesure/chrono.ts` (une ligne par
 * marque), les requêtes de `lib/supabase/measuredFetch.ts`.
 *
 * Un « cadre principal » (`tour`, `encaisser`, `ouverture`) ouvre une unité ;
 * les cadres secondaires (`playTurn`, `application`, `narration`, `ia`) qui
 * tombent dans sa durée en sont le détail. Chaque requête à la base est
 * rangée dans l'étape la plus fine dont la fenêtre contient son départ.
 */
import { resumerRequetes, type RequeteMesuree, type ResumeRequetes } from "./vagues";

export interface EtapeMesuree {
  cadre: string;
  tour: number;
  etape: string;
  debut: number;
  ms: number;
}

export interface LigneDEtape {
  cadre: string;
  etape: string;
  /** 0 pour le cadre principal, 1 pour son détail. */
  profondeur: number;
  ms: number;
  requetes: number;
  /** Somme des durées des requêtes parties dans cette étape (et pas dans une étape plus fine). */
  baseMs: number;
}

export interface TourDecoupe {
  cadre: string;
  debut: number;
  totalMs: number;
  /** Somme des appels d'IA (cadre `ia`) du tour. */
  iaMs: number;
  base: ResumeRequetes;
  lignes: LigneDEtape[];
}

export const CADRES_PRINCIPAUX = ["tour", "encaisser", "ouverture"] as const;

const fin = (e: { debut: number; ms: number }) => e.debut + e.ms;

export function decouperEnTours(etapes: readonly EtapeMesuree[], requetes: readonly RequeteMesuree[]): TourDecoupe[] {
  const principaux = new Map<string, EtapeMesuree[]>();
  for (const e of etapes) {
    if (!(CADRES_PRINCIPAUX as readonly string[]).includes(e.cadre)) continue;
    const cle = `${e.cadre}#${e.tour}`;
    principaux.set(cle, [...(principaux.get(cle) ?? []), e]);
  }
  const tours: TourDecoupe[] = [];
  for (const lignesDuCadre of principaux.values()) {
    const debut = Math.min(...lignesDuCadre.map((e) => e.debut));
    const finTour = Math.max(...lignesDuCadre.map(fin));
    const secondaires = etapes.filter((e) => !(CADRES_PRINCIPAUX as readonly string[]).includes(e.cadre) && e.debut >= debut && fin(e) <= finTour);
    const toutes = [...lignesDuCadre.map((e) => ({ e, profondeur: 0 })), ...secondaires.map((e) => ({ e, profondeur: 1 }))];
    const dansLeTour = requetes.filter((r) => r.debut >= debut && r.debut <= finTour);
    const parLigne = new Map<EtapeMesuree, RequeteMesuree[]>();
    for (const r of dansLeTour) {
      // L'étape la plus fine (la plus courte) qui contient le départ ; les appels d'IA ne lisent pas la base.
      const candidates = toutes.filter(({ e }) => e.cadre !== "ia" && r.debut >= e.debut && r.debut <= fin(e)).sort((a, b) => a.e.ms - b.e.ms);
      const cible = candidates[0]?.e;
      if (cible) parLigne.set(cible, [...(parLigne.get(cible) ?? []), r]);
    }
    const lignes = toutes
      .sort((a, b) => fin(a.e) - fin(b.e) || b.profondeur - a.profondeur)
      .map(({ e, profondeur }) => {
        const rs = parLigne.get(e) ?? [];
        return { cadre: e.cadre, etape: e.etape, profondeur, ms: e.ms, requetes: rs.length, baseMs: rs.reduce((s, r) => s + r.ms, 0) };
      });
    tours.push({
      cadre: lignesDuCadre[0].cadre,
      debut,
      totalMs: finTour - debut,
      iaMs: secondaires.filter((e) => e.cadre === "ia").reduce((s, e) => s + e.ms, 0),
      base: resumerRequetes(dansLeTour),
      lignes,
    });
  }
  return tours.sort((a, b) => a.debut - b.debut);
}
