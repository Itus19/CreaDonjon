import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { rangDeCran, type Manieres, type Pratique } from "./coutumes";
import { jugementDeLaPratique, maniereDue } from "./jugementDesCoutumes";
import { deriveSeed } from "./seed";

/**
 * V4-271 (`specs/societes.md` §1.12) — les lieux qui naissent des coutumes :
 * l'étuve où l'on se baigne nu, l'endroit où l'on mène ses morts, la maison des
 * hôtes là où refuser le toit se punit, le champ clos là où le duel est admis.
 * Déduits, comme les autres lieux d'une ville ; leur page naît à l'arrivée.
 * Aucun hors du réglage `coutumes` vivant. Module PUR.
 */
export interface LieuDeCoutume { type: "bathhouse" | "burial_ground" | "inn" | "barracks"; name: string; mot: string }

/** À partir de combien d'habitants une ville entretient une étuve, une maison des hôtes ou un champ clos. */
const ASSEZ_DE_MONDE = 500;
const COMPLEMENTS = {
  bathhouse: ["de la Source", "du Saule", "de la Vapeur", "du Bassin"],
  inn: ["du Seuil ouvert", "de la Longue Table", "du Feu partagé"],
  barracks: ["du Sable", "de la Corde", "des Deux Lames"],
} as const;
const DES_MORTS: Record<Manieres, string | null> = { bury: "Champ des morts", burn: "Columbarium", expose: "Tour des morts", keep_home: null };

export function lieuxDesCoutumes(ville: SettlementBlockData): LieuDeCoutume[] {
  if (ville.history_present?.customs !== 1 || ville.population === 0) return [];
  const rang = (p: Pratique) => rangDeCran(jugementDeLaPratique(p, ville));
  const nommer = (type: keyof typeof COMPLEMENTS, mot: string): LieuDeCoutume => ({ type, mot, name: `${mot} ${COMPLEMENTS[type][deriveSeed(ville.seed, "lieu-de-coutume", type) % COMPLEMENTS[type].length]}` });
  // Une manière écrite « due » par le MJ l'emporte sur celle que la ville tire.
  const ecrite = (Object.keys(DES_MORTS) as Manieres[]).find((m) => ville.customs?.crans?.[m] === "due");
  const morts = DES_MORTS[ecrite ?? maniereDue(ville)];
  const mots = morts === "Tour des morts" && ville.townFeatures?.port ? "Grève des morts" : morts;
  const grande = ville.population >= ASSEZ_DE_MONDE;
  return [
    ...(grande && rang("nude_bathing") <= rangDeCran("private") ? [nommer("bathhouse", "Étuve")] : []),
    ...(mots ? [{ type: "burial_ground" as const, mot: mots, name: mots }] : []),
    ...(grande && rang("refuse_shelter") >= rangDeCran("punished") ? [nommer("inn", "Maison des hôtes")] : []),
    ...(grande && rang("duel") <= rangDeCran("accepted") ? [nommer("barracks", "Champ clos")] : []),
  ];
}
