import type { Activation } from "../schemas/rule-blocks/playable";
import { distance } from "./geometry";

/**
 * V4-197 (Pirouettes coordonnées, `initiative_bonus`) — qui reçoit le bonus d'Initiative : le porteur, et chaque
 * allié dont le jet d'Initiative est déjà fait, à `rayonM` mètres au plus. Sans position sur le plan (le solo sans
 * plan, une ligne pas encore posée), l'allié est compté : tous commencent le combat ensemble. Fonction PURE.
 */
export interface LigneDInitiative {
  id: string;
  /** Le porteur ou un allié (un PJ, un allié du MJ) ; les adversaires n'en reçoivent jamais. */
  allie: boolean;
  porteur: boolean;
  initiative: number | null;
  pos: { x: number; y: number } | null;
  /** Les états de la ligne : un allié Aveuglé et Assourdi ne voit ni n'entend le porteur. */
  etats?: readonly string[];
}

const AVEUGLE = new Set(["blinded", "aveuglé", "aveugle"]);
const ASSOURDI = new Set(["deafened", "assourdi"]);
/** « Qui vous voient ou vous entendent » : ni Aveuglé et Assourdi à la fois. */
export function voitOuEntend(etats: readonly string[]): boolean {
  const e = etats.map((x) => x.trim().toLowerCase());
  return !(e.some((x) => AVEUGLE.has(x)) && e.some((x) => ASSOURDI.has(x)));
}

export function lignesDuBonusDInitiative(lignes: readonly LigneDInitiative[], rayonM: number | undefined): string[] {
  const porteur = lignes.find((l) => l.porteur);
  if (!porteur) return [];
  // V4-197 (Embuscade) : sans rayon, le porteur seul.
  if (rayonM === undefined) return porteur.initiative !== null ? [porteur.id] : [];
  return lignes
    .filter((l) => l.porteur || (l.allie && l.initiative !== null && voitOuEntend(l.etats ?? []) && (l.pos === null || porteur.pos === null || distance(l.pos, porteur.pos) <= rayonM + 1e-9)))
    .filter((l) => l.initiative !== null)
    .map((l) => l.id);
}

/** L'Initiative après le bonus, dans les bornes que la base accepte (−10 à 40). */
export function initiativeAvecBonus(initiative: number, bonus: number): number {
  return Math.max(-10, Math.min(40, initiative + bonus));
}

/**
 * V4-197 (Embuscade, esquisse A) — les activations jouées au jet d'Initiative SUR CHOIX (déclencheur `initiative`
 * sans `automatic`) : une case avant le jet, décochée. `cle` : `<règle>/<activation>`. Seules celles qui se paient.
 */
export interface OptionDInitiative {
  cle: string;
  libelle: Readonly<Record<string, string>>;
}

export function optionsDInitiative(
  features: readonly { key: string; activation?: { activations: readonly Activation[] } }[],
  used: Readonly<Record<string, number>>,
  maxima: readonly { key: string; max: number }[],
): OptionDInitiative[] {
  const max = (k: string) => maxima.find((m) => m.key === k)?.max ?? 0;
  return features.flatMap((f) =>
    (f.activation?.activations ?? []).flatMap((a) =>
      a.trigger?.on === "event" && a.trigger.event === "initiative" && a.trigger.automatic !== true && a.cost.resources.every((c) => (used[c.key] ?? 0) + (c.amount.op === "num" ? c.amount.value : 1) <= max(c.key))
        ? [{ cle: `${f.key}/${a.id}`, libelle: a.label }]
        : [],
    ),
  );
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** V4-197 (solo) — les options que la phrase du joueur choisit : celle dont elle dit le nom (« je tends une embuscade »). */
export function optionsDeLaPhrase(phrase: string | null | undefined, options: readonly OptionDInitiative[]): string[] {
  if (!phrase) return [];
  const p = sansAccents(phrase);
  return options.filter((o) => Object.values(o.libelle).some((l) => l.trim().length >= 4 && p.includes(sansAccents(l).trim()))).map((o) => o.cle);
}
