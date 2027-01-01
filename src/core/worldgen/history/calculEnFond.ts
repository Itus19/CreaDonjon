import { zReglagesDuMonde } from "../reglagesDuMonde";
import { z } from "zod";
import { zWorldExport, type WorldExport } from "../../schemas/worldExport";
import { avecLInstantaneGarde, azgaarFileToWorldExportParSiecles, type AzgaarWorldSummary } from "../azgaar/toWorldExport";
import { zEspeceDePeuple } from "../longevite";
import { zSortDuMonde } from "../sortsDeLaVille";
import { ANNEES_PAR_TRANCHE, type AvancementDuCalcul } from "./sim/pas";

/**
 * V3.2-197 (spec §9, lignes directrices) — le calcul de l'histoire d'une carte
 * importée, mené loin de l'écran : dans un Web Worker, ou, sans worker, dans
 * le fil principal par tranches d'un siècle rendues à l'écran entre deux
 * tranches. Les deux chemins appellent `menerLeCalcul` : même code, même
 * résultat. Le noyau ne sait pas où il tourne ; seul `entreDeuxTranches`
 * change (rien dans le worker, un tour de la boucle du navigateur sinon).
 *
 * Le protocole : un message `avancement` par siècle, puis `fini` (le monde
 * importable, instantané compris) ou `erreur`. Rien n'est écrit avant `fini` :
 * annuler (fermer l'écran, changer l'âge du monde) termine le calcul sans
 * rien laisser à moitié.
 */

export const FAMILLES_DU_CALCUL = ["fondations", "guerres", "chutes", "fleaux"] as const;
export type FamilleDuCalcul = (typeof FAMILLES_DU_CALCUL)[number];

/** Les genres d'événements du journal que compte chaque famille. */
const GENRES: Record<FamilleDuCalcul, readonly string[]> = {
  fondations: ["founding", "refounding", "state_birth"],
  guerres: ["war"],
  chutes: ["state_fall"],
  fleaux: ["epidemic", "famine", "eruption", "fire", "drought"],
};

const zCompte = z.number().int().min(0);

export const zDemandeDeCalcul = z.object({
  json: z.unknown(),
  years: z.number().int().min(1).max(10_000).optional(),
  /** V4-41 : l'espèce choisie pour chaque peuple de la carte. */
  especes: z.record(z.string().min(1).max(64), zEspeceDePeuple).optional(),
  /** V4-277 : ce que l'histoire simule (politique, parenté, guilde). */
  reglages: zReglagesDuMonde.optional(),
  /** V4-266 : une carte générée par l'app, dont le présent sort de l'histoire. */
  presentLibre: z.boolean().optional(),
  /** V5-38 : les sorts du jeu de règles que l'histoire peut trouver. */
  sorts: z.array(zSortDuMonde).max(3_000).optional(),
});
export type DemandeDeCalcul = z.infer<typeof zDemandeDeCalcul>;

const zResume = z.object({
  name: z.string(),
  sites: zCompte,
  notables: zCompte,
  states: zCompte,
  events: zCompte,
  presentYear: z.number().int(),
  startYear: z.number().int(),
  minYears: z.number().int(),
  present: z.object({ source: z.enum(["histoire", "carte"]), essais: zCompte }).optional(),
});

export const zMessageDuCalcul = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("avancement"),
    siecle: z.number().int().min(1),
    sur: z.number().int().min(1),
    annee: z.number().int(),
    compteParFamille: z.object({ fondations: zCompte, guerres: zCompte, chutes: zCompte, fleaux: zCompte }),
    /** V4-266 : l'histoire recommence, son présent sortait des bornes. */
    essai: z.number().int().min(2).optional(),
  }),
  z.object({ type: z.literal("fini"), data: z.unknown(), summary: zResume }),
  z.object({ type: z.literal("erreur"), message: z.string().max(500) }),
]);
export type MessageDuCalcul = z.infer<typeof zMessageDuCalcul>;
export type MessageDAvancement = Extract<MessageDuCalcul, { type: "avancement" }>;

/** Le message d'un avancement du noyau : le siècle fini sur combien, et les comptes par famille. */
export function messageDAvancement(a: AvancementDuCalcul): MessageDAvancement {
  const compteParFamille = Object.fromEntries(FAMILLES_DU_CALCUL.map((f) => [f, GENRES[f].reduce((n, g) => n + (a.parGenre[g] ?? 0), 0)])) as Record<FamilleDuCalcul, number>;
  return {
    type: "avancement",
    siecle: Math.max(1, Math.ceil((a.annee - a.debut + 1) / ANNEES_PAR_TRANCHE)),
    sur: Math.max(1, Math.ceil((a.fin - a.debut) / ANNEES_PAR_TRANCHE)),
    annee: a.annee,
    compteParFamille,
    ...(a.essai === undefined ? {} : { essai: a.essai }),
  };
}

/**
 * Mène le calcul d'une demande jusqu'à `fini` ou `erreur`, en envoyant un
 * message par siècle. `annule` est relu entre deux tranches : s'il dit vrai,
 * le calcul s'arrête sans rien envoyer de plus.
 */
export async function menerLeCalcul(demande: unknown, p: { envoyer: (m: MessageDuCalcul) => void; entreDeuxTranches: () => Promise<void>; annule?: () => boolean }): Promise<void> {
  const lue = zDemandeDeCalcul.safeParse(demande);
  if (!lue.success) {
    p.envoyer({ type: "erreur", message: "Demande de calcul illisible." });
    return;
  }
  try {
    const calcul = azgaarFileToWorldExportParSiecles(lue.data.json, { ...(lue.data.years !== undefined ? { years: lue.data.years } : {}), ...(lue.data.especes ? { especes: lue.data.especes } : {}), ...(lue.data.reglages ? { reglages: lue.data.reglages } : {}), ...(lue.data.sorts ? { sorts: lue.data.sorts } : {}), ...(lue.data.presentLibre ? { presentLibre: true } : {}), instantane: true });
    for (;;) {
      const pas = calcul.next();
      if (pas.done) {
        const { data, summary } = await avecLInstantaneGarde(pas.value);
        if (p.annule?.()) return;
        p.envoyer({ type: "fini", data, summary });
        return;
      }
      p.envoyer(messageDAvancement(pas.value));
      await p.entreDeuxTranches();
      if (p.annule?.()) return;
    }
  } catch (err) {
    p.envoyer({ type: "erreur", message: (err instanceof Error ? err.message : String(err)).slice(0, 500) });
  }
}

/** Le résultat reçu, vérifié avant de partir vers la route d'import (règle 4 : la route le revalide). */
export function resultatDuCalcul(m: Extract<MessageDuCalcul, { type: "fini" }>): { data: WorldExport; summary: AzgaarWorldSummary } {
  const data = zWorldExport.safeParse(m.data);
  if (!data.success) throw new Error("Le monde calculé est illisible.");
  // Le monde tel qu'il a été calculé (le schéma vérifie sa forme ; ses blocs gardent leurs champs).
  return { data: m.data as WorldExport, summary: m.summary };
}
