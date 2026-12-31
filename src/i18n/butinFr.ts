import type { Facture } from "../core/butin/recette";
import { nomCourant, nomPropreConnu } from "../core/plume/nomDObjet";
import type { InventoryItem } from "../core/schemas/blocks/inventory";

/** V4-401 — les mots d'un objet assemblé (`specs/butin-procedural.md` §3, §4 et §8). */
export const FACTURE_LABELS_FR: Record<Facture, string> = {
  crude: "facture grossière",
  common: "facture courante",
  careful: "facture soignée",
  fine: "facture fine",
  master: "facture de maître",
  masterpiece: "chef-d'œuvre",
};

/**
 * Le nom d'une ligne d'après celui de sa base (V4-405) : « Hachette de fer », « Épée longue ardente d'argent (facture
 * fine) ». La facture courante ne se dit pas ; un objet dont on connaît le nom propre le porte devant.
 */
export function nomAssemble(base: string, item: Pick<InventoryItem, "made">): string {
  const { made } = item;
  if (!made) return base;
  const nom = nomCourant(base, made);
  const propre = nomPropreConnu(made);
  if (propre) return `${propre} (${nom[0]!.toLocaleLowerCase("fr")}${nom.slice(1)})`;
  return made.craft === "common" ? nom : `${nom} (${FACTURE_LABELS_FR[made.craft]})`;
}

const enPhrase = (t: string): string => `${t[0]!.toLocaleUpperCase("fr")}${t.slice(1)}`;
const compter = (n: number, un: string, des: string): string => (n === 1 ? un : `${n} ${des}`);

/** V4-407 — ce que le tour et la fiche disent quand on apprend quelque chose d'un objet (specs §9). */
export const SAVOIR_FR = {
  reconnu: (objet: string, choses: readonly { nom: string; texte: string; defaut: boolean }[], comment: "etude" | "usage" | "sort"): string =>
    `${comment === "sort" ? `Le sort Identification révèle ${objet}` : comment === "usage" ? `À force de s'en servir, le personnage comprend ${objet}` : `Le personnage étudie ${objet} et comprend`} : ${choses
      .map((c) => `${c.defaut ? "un défaut" : "une propriété"}, ${c.nom} (${c.texte})`)
      .join(" ; ")}.`,
  rienReconnu: (objet: string, total: number): string => `Le personnage étudie ${objet} (Arcanes ${total}) : quelque chose lui échappe encore. Il n'en tirera rien de plus aujourd'hui.`,
  rienDInconnu: (objet: string): string => `${enPhrase(objet)} n'a plus rien d'inconnu.`,
  jauge: (p: { objet: string; matiere: string; facture: Facture; traits: readonly string[] }): string =>
    `Le personnage jauge ${p.objet} : ${p.matiere}, ${FACTURE_LABELS_FR[p.facture]}${p.traits.length > 0 ? ` (${p.traits.join(", ")})` : ""}.`,
  resteAReconnaitre: (proprietes: number, defauts: number): string =>
    proprietes + defauts === 0
      ? "Rien de magique ne s'y cache."
      : `Il y sent encore ${[...(proprietes > 0 ? [compter(proprietes, "une propriété", "propriétés")] : []), ...(defauts > 0 ? [compter(defauts, "un défaut", "défauts")] : [])].join(" et ")} qu'il ne reconnaît pas.`,
  mainPeuSure: "Il n'a pas la main assez sûre pour en dire plus.",
  inscription: (p: { objet: string; nom: string | null; ville: string | null; annee: number | null }): string =>
    `L'inscription sur ${p.objet} ${p.nom ? `dit son nom : ${p.nom}` : "ne lui donne pas de nom"}.${
      p.ville || p.annee !== null ? ` Fait${p.ville ? ` à ${p.ville}` : ""}${p.annee !== null ? `, en l'an ${p.annee}` : ""}.` : ""
    }`,
  inscriptionIllisible: (objet: string, langue: string): string => `L'inscription sur ${objet} est ${langue}, que le personnage ne lit pas. Un scribe d'une ville où cette langue s'écrit saurait la rendre.`,
  bourseVide: "La bourse du personnage ne suffit pas à payer le scribe.",
  scribe: (prixCp: string): string => `Un scribe rend l'inscription, pour ${prixCp}.`,
} as const;

/** V4-407 : la page du wiki d'une propriété reconnue. */
export const PAGE_DE_PROPRIETE_FR = {
  nom: (nom: string, defaut: boolean): string => `${defaut ? "Défaut" : "Propriété"} d'objet : ${nom}`,
  bloc: "Ce qu'on en sait",
  texte: (texte: string, defaut: boolean): string => `${enPhrase(texte)}. ${defaut ? "Ce défaut" : "Cette propriété"} se reconnaît désormais au premier regard, sur tout objet qui ${defaut ? "l'a" : "la porte"}.`,
} as const;
