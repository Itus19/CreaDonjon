import { z } from "zod";
import { normalizeForMatching } from "../linker/normalize";
import { nomDeLaChose } from "./fineDc";

/**
 * V4-116 (brique G1, `docs/briques-de-regles.md`) — l'effet d'un sort sur un
 * objet du monde : ouvrir (Déblocage), verrouiller (Verrou magique), réparer
 * (Réparation), briser. Fonctions PURES.
 *
 * Le monde ne décrit pas d'avance chaque porte : un objet n'entre dans la
 * scène (`scene.objetsDuMonde`) que lorsqu'un sort ou un geste le touche, sous
 * le nom que la phrase lui donne (« la porte », « le coffre »), dans la pièce
 * où se tient le personnage. C'est le même nom que celui du DD fin d'une
 * serrure (`fineDc.ts`, `nomDeLaChose`) : la serrure que Déblocage a ouverte
 * est celle qu'on aurait crochetée.
 *
 * « Contenir » (le Sac sans fond) n'est pas un effet qu'on lance : c'est une
 * propriété de l'objet, posée comme une cible de modificateur `contain.lb`
 * (« ce sac porte jusqu'à 500 lb sans qu'elles pèsent ») et lue par
 * l'encombrement (`encumbrance.ts`, `poidsPorteAvecContenants`).
 */

/** Ce qui tient un objet fermé sans magie : une serrure ordinaire, une barre, un battant coincé. */
export const FERMETURES = ["lock", "bar", "stuck"] as const;
export type Fermeture = (typeof FERMETURES)[number];

/** Ce qu'un effet fait à un objet du monde. */
export const OPERATIONS_SUR_OBJET = ["open", "lock", "repair", "break"] as const;
export type OperationSurObjet = (typeof OPERATIONS_SUR_OBJET)[number];

/** Les choses fermables que la phrase peut nommer, en plus de celles du DD fin (`fineDc.ts`). */
const AUTRES_CHOSES = ["menottes", "portail", "fenetre", "ecoutille", "coffret", "boite", "grille", "herse"];

/** Un moment de jeu en minutes depuis le jour 0 (la scène garde jour, heure, minute). */
export function minutesAbsolues(t: { day: number; hour: number; minute: number }): number {
  return t.day * 24 * 60 + t.hour * 60 + t.minute;
}

export const zObjetDuMonde = z.object({
  /** Le lieu (entité) et la pièce (`pieceCourante`, `null` : l'espace principal). */
  locationId: z.string().min(1).max(64),
  piece: z.string().min(1).max(80).nullable(),
  /** Le nom sans accents ni casse (« porte », « coffre »). */
  nom: z.string().min(1).max(40),
  /** Les fermetures ordinaires encore en place ; vide : l'objet s'ouvre sans test. */
  fermetures: z.array(z.enum(FERMETURES)).max(6),
  /**
   * Verrou magique : résiste à toute ouverture sans magie. `autorises` ouvrent
   * et ferment normalement ; `leveJusquA` (minutes absolues) : Déblocage le
   * réprime jusque-là.
   */
  verrouMagique: z
    .object({ lanceurId: z.string().min(1), autorises: z.array(z.string().min(1)).max(20), leveJusquA: z.number().int().nonnegative().optional() })
    .optional(),
  /** Une dégradation (déchirure, bris) que Réparation peut effacer. */
  degrade: z.literal(true).optional(),
  /** V4-189 : les dégâts que l'objet a subis des coups qu'on lui porte (comme les marques `pan:` d'un mur, V4-179). */
  degats: z.number().int().nonnegative().max(10000).optional(),
});
export type ObjetDuMonde = z.infer<typeof zObjetDuMonde>;

/** Les objets du monde que la scène garde au plus. */
export const OBJETS_DU_MONDE_GARDES = 60;

/** La clé d'un objet dans la scène : son lieu, sa pièce, son nom. */
export function cleDObjet(o: { locationId: string; piece: string | null; nom: string }): string {
  return `${o.locationId}|${o.piece ? normalizeForMatching(o.piece) : ""}|${o.nom}`;
}

/** L'objet fermable que la phrase nomme (« Je lance Déblocage sur la porte ») ; `null` : aucun. */
export function objetNomme(texte: string): string | null {
  const chose = nomDeLaChose(texte);
  if (chose) return chose;
  const mots = new Set(normalizeForMatching(texte).split(/[^\p{L}\p{N}]+/u));
  return AUTRES_CHOSES.find((m) => mots.has(m)) ?? null;
}

/**
 * L'objet tel que la scène le connaît, ou neuf. Un objet neuf qu'un sort
 * d'ouverture vise est tenu pour verrouillé (on ne lance pas Déblocage sur
 * une porte ouverte) ; sinon il n'a aucune fermeture connue.
 */
export function objetDeLaScene(
  objets: Readonly<Record<string, ObjetDuMonde>> | undefined,
  o: { locationId: string; piece: string | null; nom: string },
  pourOuvrir = false
): ObjetDuMonde {
  return objets?.[cleDObjet(o)] ?? { locationId: o.locationId, piece: o.piece, nom: o.nom, fermetures: pourOuvrir ? ["lock"] : [] };
}

/** L'effet d'objet tel que l'exécuteur le rend (`object_effect` résolu). */
export interface EffetSurObjet {
  op: OperationSurObjet;
  /** Déblocage : les fermetures qu'il défait (une seule à la fois). Absent : toutes les fermetures ordinaires. */
  releases?: readonly Fermeture[];
  /** Déblocage : minutes pendant lesquelles un Verrou magique est réprimé. */
  suppress_minutes?: number;
  /** Verrou magique : le verrou est magique (résiste à toute ouverture sans magie). */
  magic?: boolean;
  /** Réparation : la plus grande dégradation réparable, en mètres. */
  max_size_m?: number;
  /** Le bruit que fait l'effet, entendu jusqu'à cette distance (Déblocage : 90 m). */
  noise_m?: number;
}

export type IssueSurObjet = "deverrouille" | "verrou_magique_reprime" | "rien_a_ouvrir" | "verrouille" | "repare" | "rien_a_reparer" | "degrade";

/** Le verrou magique tient-il en ce moment, pour cette créature ? */
export function verrouMagiqueTient(objet: ObjetDuMonde, quiId: string, maintenant: number): boolean {
  const v = objet.verrouMagique;
  if (!v) return false;
  if (v.autorises.includes(quiId)) return false;
  return v.leveJusquA === undefined || maintenant >= v.leveJusquA;
}

/**
 * Appliquer l'effet à l'objet (SRD 5.2.1) :
 * - ouvrir : un Verrou magique est réprimé `suppress_minutes` ; sinon UNE
 *   fermeture ordinaire (serrure, barre, battant coincé) cède ;
 * - verrouiller (magique) : le lanceur seul l'ouvre désormais sans magie ;
 * - réparer : la dégradation s'efface ;
 * - briser : l'objet est dégradé, ses fermetures ne tiennent plus.
 */
export function appliquerSurObjet(
  objet: ObjetDuMonde,
  effet: EffetSurObjet,
  p: { lanceurId: string; maintenant: number }
): { objet: ObjetDuMonde; issue: IssueSurObjet } {
  switch (effet.op) {
    case "open": {
      if (verrouMagiqueTient(objet, p.lanceurId, p.maintenant) && objet.verrouMagique) {
        if (!effet.suppress_minutes) return { objet, issue: "rien_a_ouvrir" };
        return { objet: { ...objet, verrouMagique: { ...objet.verrouMagique, leveJusquA: p.maintenant + effet.suppress_minutes } }, issue: "verrou_magique_reprime" };
      }
      const cedent = effet.releases ?? FERMETURES;
      const i = objet.fermetures.findIndex((f) => cedent.includes(f));
      if (i < 0) return { objet, issue: "rien_a_ouvrir" };
      return { objet: { ...objet, fermetures: objet.fermetures.filter((_, k) => k !== i) }, issue: "deverrouille" };
    }
    case "lock":
      return {
        objet: { ...objet, ...(effet.magic ? { verrouMagique: { lanceurId: p.lanceurId, autorises: [p.lanceurId] } } : { fermetures: objet.fermetures.includes("lock") ? objet.fermetures : [...objet.fermetures, "lock" as const] }) },
        issue: "verrouille",
      };
    case "repair": {
      if (!objet.degrade) return { objet, issue: "rien_a_reparer" };
      const repare: ObjetDuMonde = { ...objet };
      delete repare.degrade;
      return { objet: repare, issue: "repare" };
    }
    case "break":
      return { objet: { ...objet, degrade: true, fermetures: [] }, issue: "degrade" };
  }
}

/**
 * Ouvrir sans magie (crocheter, forcer, tirer le battant) : `libre` (aucune
 * fermeture, rien à tester), `fermee` (le test ordinaire), `verrou_magique`
 * (aucun test ne l'ouvre : SRD 5.2.1, « résiste à toutes les tentatives
 * d'ouverture non magiques »).
 */
export function ouvertureSansMagie(objet: ObjetDuMonde | undefined, quiId: string, maintenant: number): "libre" | "fermee" | "verrou_magique" | "inconnu" {
  if (!objet) return "inconnu";
  if (verrouMagiqueTient(objet, quiId, maintenant)) return "verrou_magique";
  return objet.fermetures.length === 0 ? "libre" : "fermee";
}

/** Le fait du tour, pour le récit (la personne qui joue voit l'objet qu'elle a visé). */
export function phraseSurObjet(issue: IssueSurObjet, p: { qui: string; sort: string; nom: string; bruitM?: number }): string {
  const bruit = p.bruitM ? ` Un cognement sonore retentit, audible à ${p.bruitM} m.` : "";
  switch (issue) {
    case "deverrouille":
      return `${p.sort} : ${p.nom} se déverrouille.${bruit}`;
    case "verrou_magique_reprime":
      return `${p.sort} : le verrou magique de ${p.nom} est réprimé pendant 10 minutes ; on peut l'ouvrir et le fermer.${bruit}`;
    case "rien_a_ouvrir":
      return `${p.sort} : ${p.nom} n'a aucune fermeture que le sort puisse défaire.${bruit}`;
    case "verrouille":
      return `${p.sort} : ${p.nom} est verrouillé par magie ; seul ${p.qui} l'ouvre sans magie.`;
    case "repare":
      return `${p.sort} : la dégradation de ${p.nom} se répare sans laisser de trace.`;
    case "rien_a_reparer":
      return `${p.sort} : ${p.nom} n'a aucune dégradation à réparer.`;
    case "degrade":
      return `${p.sort} : ${p.nom} est brisé ; il ne ferme plus.`;
  }
}

/** Range l'objet dans la scène, en gardant les plus récents au plus `OBJETS_DU_MONDE_GARDES`. */
export function rangerObjet(objets: Readonly<Record<string, ObjetDuMonde>> | undefined, objet: ObjetDuMonde): Record<string, ObjetDuMonde> {
  const cle = cleDObjet(objet);
  const autres = Object.entries(objets ?? {}).filter(([k]) => k !== cle);
  return Object.fromEntries([...autres.slice(Math.max(0, autres.length - (OBJETS_DU_MONDE_GARDES - 1))), [cle, objet]]);
}
