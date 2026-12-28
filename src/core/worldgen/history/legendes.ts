import { SeededRng } from "../../dice/rng";
import type { ResumeLegende } from "../../schemas/blocks/historySummary";
import { deriveSeed } from "../seed";
import type { Figure } from "./figures";
import { idOf, sujetsDe, type SimEvent } from "./sim/journal";

/**
 * V3.2-199 (deuxième partie, spec §5.8, lignes directrices de Fable) — les
 * légendes : une fonction pure, après la simulation (pas une couche du pas).
 * Les faits de plus de deux siècles et d'importance 8 ou plus deviennent des
 * légendes. Une légende garde l'identifiant du fait réel et une
 * **déformation structurée**, jamais de prose : c'est le récit qui la
 * raconte, et le MJ voit le fait derrière.
 *
 * Graine par fait (`history:legendes`, identifiant du fait) : ajouter une
 * légende ne change pas les autres.
 */

/** Un fait devient légende à partir de cet âge au présent… */
export const AGE_DE_LA_LEGENDE = 200;
/** …et de cette importance. */
export const IMPORTANCE_DE_LA_LEGENDE = 8;
/** Un genre ne prend pas plus de cette part des légendes ; les faits d'importance 6 et plus des autres genres complètent. */
export const PART_MAX_D_UN_GENRE = 0.4;
export const IMPORTANCE_DE_COMPLEMENT = 6;
/** Au plus tant de légendes : les plus marquantes. */
export const LEGENDES_MAX = 60;

export interface Legende {
  /** L'identifiant du fait réel (`idOf`) : la légende n'existe pas sans lui. */
  factId: string;
  year: number;
  /** Les chiffres du fait (morts, partants, durée) multipliés par tant dans la légende (1 : intacts). */
  grossi: number;
  /** Une guerre : le vainqueur magnifié, ou la défaite racontée comme une victoire par le vaincu. */
  vainqueur: "intact" | "magnifie" | "inverse";
  /** La cause attribuée à un dieu : la religion de la ville ou de l'État du fait, au présent ; `null` : la cause reste humaine. */
  religionId: string | null;
  /** La figure que la légende met au centre (V3.2-200), quand le fait en a une. */
  figureId: string | null;
  /** La légende place le fait tant d'années plus tôt (négatif) ou plus tard. */
  decalage: number;
}

export interface MondeDesLegendes {
  seed: number;
  presentYear: number;
  /** La religion au présent d'une ville (de la carte), et d'un État (celle de sa capitale). */
  religionDeVille: ReadonlyMap<string, string>;
  religionDEtat: ReadonlyMap<string, string>;
  figures: readonly Figure[];
  /** V4-41 — à quelle vitesse on oublie dans une ville (1 : une vie de référence) : une longue mémoire déforme moins. */
  oubliDeVille?: ReadonlyMap<string, number>;
}

export function legendesOf(journal: readonly SimEvent[], monde: MondeDesLegendes): Legende[] {
  const figureDe = new Map<string, string>();
  for (const f of monde.figures) for (const id of f.events) figureDe.set(id.split(":").slice(0, 3).join(":"), f.id);
  const parImportance = (a: { e: SimEvent; id: string }, b: { e: SimEvent; id: string }) => b.e.importance - a.e.importance || a.e.year - b.e.year || a.id.localeCompare(b.id);
  const anciens = journal.filter((e) => monde.presentYear - e.year > AGE_DE_LA_LEGENDE).map((e) => ({ e, id: idOf(e) }));
  const grands = anciens.filter((x) => x.e.importance >= IMPORTANCE_DE_LA_LEGENDE).sort(parImportance);
  // Aucun genre ne prend plus de 40 % des légendes : les épidémies, qui comptent leurs morts, passeraient seules le seuil. Au-delà, les faits
  // d'importance 6 et plus des autres genres complètent.
  const parGenre = Math.ceil(LEGENDES_MAX * PART_MAX_D_UN_GENRE);
  const compte = new Map<string, number>();
  const retenus: Array<{ e: SimEvent; id: string }> = [];
  const vus = new Set<string>();
  const essayer = (x: { e: SimEvent; id: string }) => {
    if (vus.has(x.id) || retenus.length >= LEGENDES_MAX) return;
    if ((compte.get(x.e.kind) ?? 0) >= parGenre) return;
    vus.add(x.id);
    compte.set(x.e.kind, (compte.get(x.e.kind) ?? 0) + 1);
    retenus.push(x);
  };
  grands.forEach(essayer);
  anciens.filter((x) => x.e.importance >= IMPORTANCE_DE_COMPLEMENT && x.e.importance < IMPORTANCE_DE_LA_LEGENDE).sort(parImportance).forEach(essayer);
  const out: Legende[] = [];
  for (const { e, id } of retenus) {
    const rng = new SeededRng(deriveSeed(monde.seed, "history:legendes", id));
    const age = monde.presentYear - e.year;
    // Plus le fait est vieux, plus la légende grossit : de ×1,5 à ×6 (au dixième près).
    const { etats, villes } = sujetsDe(e);
    const oubli = villes.map((v) => monde.oubliDeVille?.get(v)).find((o) => o !== undefined) ?? 1;
    const gonfle = Math.min(6, 1.5 + (age / 500) * (0.5 + rng.nextInt(100) / 100));
    const grossi = Math.round((1 + (gonfle - 1) * Math.min(1, oubli)) * 10) / 10;
    const guerre = e.kind === "war_end" || e.kind === "town_taken" || (e.kind === "violence" && e.form === "sack");
    const tirageVainqueur = rng.nextInt(10);
    const vainqueur: Legende["vainqueur"] = !guerre ? "intact" : tirageVainqueur < 6 ? "magnifie" : tirageVainqueur < 8 ? "inverse" : "intact";
    // Une fois sur deux, un dieu en est la cause : celui de la ville, sinon de l'État, du fait.
    const dieu = rng.nextInt(2) === 0 ? (villes.map((v) => monde.religionDeVille.get(v)).find((r) => r) ?? etats.map((s) => monde.religionDEtat.get(s)).find((r) => r) ?? null) : null;
    const ampleur = Math.max(1, Math.round((age / 10) * Math.min(1, oubli)));
    const decalage = rng.nextInt(2 * ampleur + 1) - ampleur;
    out.push({ factId: id, year: e.year, grossi, vainqueur, religionId: dieu, figureId: figureDe.get(id) ?? null, decalage });
  }
  return out.sort((a, b) => a.year - b.year || a.factId.localeCompare(b.factId));
}

const VAINQUEUR = ["intact", "magnifie", "inverse"] as const;

/** V3.2-199 — une légende en tuple compact, pour le résumé (`generated_world.history.legends`). */
export function legendeEnResume(l: Legende): ResumeLegende {
  return [l.factId, l.grossi, VAINQUEUR.indexOf(l.vainqueur), l.religionId, l.figureId, l.decalage];
}

/** Une légende du résumé, par ses noms ; l'année se relit dans l'identifiant du fait. */
export function legendeDuResume(t: ResumeLegende): Legende {
  const [factId, grossi, vainqueur, religionId, figureId, decalage] = t;
  return { factId, year: Number(factId.split(":")[1]), grossi, vainqueur: VAINQUEUR[vainqueur] ?? "intact", religionId, figureId, decalage };
}
