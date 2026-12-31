import type { HautFait } from "../core/butin/hautsFaits";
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
const enTete = (t: string): string => `${t[0]!.toLocaleLowerCase("fr")}${t.slice(1)}`;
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
  inscription: (p: { objet: string; nom: string | null; ville: string | null; annee: number | null; /** V4-411 : ses faits gravés, et la panoplie dont il est. */ faits?: readonly string[]; panoplie?: string | null }): string =>
    `L'inscription sur ${p.objet} ${p.nom ? `dit son nom : ${p.nom}` : "ne lui donne pas de nom"}.${
      p.ville || p.annee !== null ? ` Fait${p.ville ? ` à ${p.ville}` : ""}${p.annee !== null ? `, en l'an ${p.annee}` : ""}.` : ""
    }${(p.faits ?? []).map((f) => ` ${f}.`).join("")}${p.panoplie ? ` C'est une pièce d'une panoplie : ${p.panoplie}.` : ""}`,
  inscriptionIllisible: (objet: string, langue: string): string => `L'inscription sur ${objet} est ${langue}, que le personnage ne lit pas. Un scribe d'une ville où cette langue s'écrit saurait la rendre.`,
  bourseVide: "La bourse du personnage ne suffit pas à payer le scribe.",
  scribe: (prixCp: string): string => `Un scribe rend l'inscription, pour ${prixCp}.`,
} as const;

/** V4-430 — les gemmes, dites par le tour et par l'Atelier (specs §17). */
export const GEMMES_FR = {
  dIci: "La pierre sort de terre tout près : elle coûte moins cher ici.",
  auCours: (nom: string): string => `${nom} prend une gemme au cours, comme de la monnaie.`,
  chezLeJoaillier: "Un joaillier la reprend un peu sous le cours : il en vit.",
  nonComptee: "La gemme sertie n'est pas comptée : la retirer d'abord, et la vendre à un joaillier.",
  taillee: (p: { avant: string; apres: string; jet: string; ratee: boolean }): string =>
    p.ratee ? `Une journée de taille : ${enTete(p.avant)} se fêle sous l'outil (${p.jet}). La pierre ne vaut presque plus rien.` : `Une journée de taille : ${enTete(p.avant)} devient ${enTete(p.apres)} (${p.jet}).`,
  sertie: (gemme: string, objet: string): string => `${gemme} : sertie dans ${objet}.`,
  dessertie: (gemme: string, objet: string): string => `${gemme} : retirée de ${objet}, sans dommage.`,
  sansOutils: "Il faut des outils de joaillier dans le sac.",
  sansOutilsNiJoaillier: "Il faut des outils de joaillier dans le sac, ou l'établi d'un joaillier.",
  disparue: "Cette gemme n'est plus dans le sac.",
} as const;

/** V4-407 : la page du wiki d'une propriété reconnue. */
export const PAGE_DE_PROPRIETE_FR = {
  nom: (nom: string, defaut: boolean): string => `${defaut ? "Défaut" : "Propriété"} d'objet : ${nom}`,
  bloc: "Ce qu'on en sait",
  texte: (texte: string, defaut: boolean): string => `${enPhrase(texte)}. ${defaut ? "Ce défaut" : "Cette propriété"} se reconnaît désormais au premier regard, sur tout objet qui ${defaut ? "l'a" : "la porte"}.`,
} as const;

/** V4-410 — les hauts faits d'un objet : sur sa fiche, sur sa page, et quand le moteur les annonce (specs §11). */
const EN_TITRE: Record<HautFait | "engraved", (ref: string) => string> = {
  engraved: (r) => `Une gravure : ${r || "un événement de l'histoire"}`,
  slew: (r) => (r ? `A tué ${r}` : "A tué"),
  foiled: (r) => (r ? `Affaire close : ${r}` : "Une affaire close"),
  hallowed: (r) => `Une nuit sur une terre sacrée${r ? ` : ${r}` : ""}`,
  blighted: (r) => `Une nuit sur une terre maudite${r ? ` : ${r}` : ""}`,
  carried: (r) => `${r || "Dix"} ans au même poing`,
  outlived: (r) => (r ? `A survécu à ${r}` : "A survécu à qui le portait"),
  borne: (r) => (r ? `A appartenu à ${r}` : "A appartenu à quelqu'un dont l'histoire parle"),
};
export const HAUTS_FAITS_FR = {
  titre: (kind: string, ref: string | undefined): string => (Object.hasOwn(EN_TITRE, kind) ? EN_TITRE[kind as keyof typeof EN_TITRE](ref ?? "") : "Un haut fait"),
  dit: (p: { objet: string; titre: string; nomme: string | null; eveil: { nom: string; texte: string } | null }): string =>
    `Haut fait de ${p.objet} : ${p.titre[0]!.toLocaleLowerCase("fr")}${p.titre.slice(1)}.${p.nomme ? ` L'objet a désormais un nom : ${p.nomme}.` : ""}${p.eveil ? ` Il s'éveille : ${p.eveil.nom} (${p.eveil.texte}).` : ""}`,
  bloc: "Son histoire",
  description: "Ce que c'est",
  page: (nom: string): string => `${enPhrase(nom)}. Son nom et son histoire se racontent ici, à mesure qu'on les apprend.`,
} as const;
