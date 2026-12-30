import { COMPAGNIE_CROISEE_FR, EMBUSCADE_DE_BANDE_FR, rumeurDeBande, SUITE_DU_COMBAT_FR } from "../../i18n/bandesFr";
import { traitDuVoyageur } from "../../i18n/passagesFr";
import { figurantDeSecours } from "../generators/figurantDeSecours";
import type { FaitProche } from "../rules/tamisDuPresent";
import { archetypeParCle } from "../worldgen/archetypes";
import { idDeFait, type FaitQuiPese } from "../worldgen/history/sim/faits";
import { apresLesPertes, EFFECTIF_MIN, pille } from "../worldgen/history/sim/territoires";
import type { BandeDeVille } from "../worldgen/bandes";
import { deriveSeed } from "../worldgen/seed";
import type { BandeDuTroncon, TronconDeVoyage } from "./etat";
import { PREFIXE_DU_PASSAGE, type GroupeCroise } from "./passages";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4) — La bande qui tient la route où
 * marche le personnage. Les pertes qu'il lui a infligées attendent le pas
 * annuel (V4-220) ; d'ici là, la route en tient déjà compte. Fonctions pures.
 */

export type Pertes = Pick<FaitQuiPese, "genre" | "bande" | "force" | "chefs">;

/** Ce que les faits en attente ont fait à une bande : son effectif, et combien de chefs sont tombés. */
export function pertesEnAttente(id: string, effectif: number, faits: readonly Pertes[]): { effectif: number; chefsTues: number } {
  let reste = effectif;
  let chefsTues = 0;
  for (const f of faits) {
    if (f.genre !== "bande_touchee" || f.bande !== id) continue;
    reste = apresLesPertes(reste, f.force, f.chefs ?? 0);
    chefsTues += f.chefs ?? 0;
  }
  return { effectif: reste, chefsTues };
}

export interface BandeEnRoute extends BandeDuTroncon {
  chef: string;
  /** Combien de ses chefs le personnage a tués depuis que l'histoire l'a comptée. */
  chefsTues: number;
}

/**
 * La bande de ce tronçon telle qu'elle est ce jour-là ; `null` : personne ne
 * tient la route ; `undefined` : l'histoire de ce monde n'en sait rien (elle est
 * plus ancienne que ce ticket).
 */
export function bandeEnRoute(t: Pick<TronconDeVoyage, "bande">, faits: readonly Pertes[]): BandeEnRoute | null | undefined {
  if (!t.bande) return t.bande;
  const { effectif, chefsTues } = pertesEnAttente(t.bande.id, t.bande.effectif, faits);
  if (effectif < EFFECTIF_MIN) return null;
  return { ...t.bande, effectif, chefsTues, chef: t.bande.chefs[Math.min(chefsTues, t.bande.chefs.length - 1)]! };
}

/** Ce que les tirages de la route lisent de la bande : elle rançonne, elle cherche un contrat, ou il n'y en a pas. */
export type TenueDeLaRoute = "bande" | "compagnie" | "personne";

export function tenueDeLaRoute(b: BandeEnRoute | null | undefined): TenueDeLaRoute | undefined {
  if (b === undefined) return undefined;
  return b === null ? "personne" : pille(b) ? "bande" : "compagnie";
}

/** La phrase d'une embuscade de cette bande ; `null` : des rôdeurs sans nom, la phrase du catalogue suffit. */
export const phraseDeLEmbuscade = (b: BandeEnRoute | null | undefined): string | null => (b && b.genre !== "mercenaires" ? EMBUSCADE_DE_BANDE_FR[b.genre](b.chef) : null);

const COMPAGNONS_CROISES = 3;

/** Des mercenaires sans contrat, à louer (V4-97) : recroisés sur les terres de leur compagnie, ce sont les mêmes. */
export function compagnieCroisee(b: BandeEnRoute): GroupeCroise {
  const titres = new Set<string>();
  const gens = Array.from({ length: COMPAGNONS_CROISES }, (_, rang) => {
    let essai = 0;
    let f = figurantDeSecours(deriveSeed(b.graine, "membre", rang, essai));
    while (titres.has(f.titre) && essai < 8) f = figurantDeSecours(deriveSeed(b.graine, "membre", rang, ++essai));
    titres.add(f.titre);
    return {
      id: `${PREFIXE_DU_PASSAGE}${b.graine}-${rang}`,
      titre: f.titre,
      nom: f.name,
      archetype: "mercenaire",
      trait: traitDuVoyageur({ metier: archetypeParCle("mercenaire")!.label, detail: f.trait, origine: b.ville, peuple: null, foi: null }),
    };
  });
  return { phrase: COMPAGNIE_CROISEE_FR(b.chef, b.ville), gens };
}

/** Ce qu'un combat a coûté à la bande : le fait qui attend le pas annuel, et ce que le personnage en comprend. */
export function suiteDuCombat(p: {
  rencontre: { id: string; chef: string; effectif: number; repaire: string; creatures: readonly string[]; chefId?: string };
  morts: ReadonlySet<string>;
  gagne: boolean;
  quand: { annee: number; saison: number };
}): { fait: FaitQuiPese; phrases: string[] } | null {
  const { rencontre: r } = p;
  const force = r.creatures.filter((id) => p.morts.has(id)).length;
  if (force === 0) return null;
  const chefTue = r.chefId !== undefined && p.morts.has(r.chefId);
  const fait: FaitQuiPese = { id: idDeFait("bande_touchee", p.quand.annee, r.id), genre: "bande_touchee", ...p.quand, bande: r.id, force, source: "personnage", ...(chefTue ? { chefs: 1 } : {}) };
  const finie = apresLesPertes(r.effectif, force, chefTue ? 1 : 0) < EFFECTIF_MIN;
  const suite = finie ? "dispersee" : chefTue ? "chefTue" : "affaiblie";
  return { fait, phrases: [SUITE_DU_COMBAT_FR[suite](r.chef), ...(p.gagne && !finie ? [SUITE_DU_COMBAT_FR.repaire(r.repaire)] : [])] };
}

/** Assez pour qu'on en parle, sans passer devant ce qui arrive en ville. */
const GRAVITE_D_UNE_BANDE = 0.45;
/** La même bande redevient une nouvelle à chaque saison. */
const SEMAINES_D_UNE_NOUVELLE = 13;

/** Ce qu'on dit en ville d'une bande des environs : une par semaine, à tour de rôle ; celle que le personnage a défaite n'est plus une nouvelle. */
export function rumeurDeLaSemaine(bandes: readonly BandeDeVille[], p: { villeId: string; semaine: number; faits: readonly Pertes[] }): FaitProche | null {
  const vues = bandes.flatMap((b) => {
    const { effectif, chefsTues } = pertesEnAttente(b.id, b.effectif, p.faits);
    return effectif < EFFECTIF_MIN ? [] : [{ ...b, chef: b.chefs[Math.min(chefsTues, b.chefs.length - 1)]! }];
  });
  if (vues.length === 0) return null;
  const b = vues[p.semaine % vues.length]!;
  return {
    id: `rumeur-bande:${b.id}:${Math.floor(p.semaine / SEMAINES_D_UNE_NOUVELLE)}`.slice(0, 160),
    villeId: p.villeId,
    jour: p.semaine * 7,
    genre: "bande",
    gravite: GRAVITE_D_UNE_BANDE,
    sauts: 0,
    phrase: rumeurDeBande(b).slice(0, 300),
    sujets: [b.id.slice(0, 160)],
  };
}
