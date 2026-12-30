import type { Bond, MetierImpur, Owner, PorteDuSecours, RegimeDeTravail, Secteur } from "@/src/core/worldgen/travail";

/**
 * V4-332 (`specs/societes.md` §5.11) — comment on travaille dans une ville, dit
 * en mots : « la terre est aux maisons et se travaille à part de fruits ; les
 * ateliers sont à la guilde ». Des faits pour la plume, sans jugement.
 */

/** Le sujet de la phrase, et s'il est au pluriel. */
const SECTEUR_FR: Readonly<Record<Secteur, readonly [string, boolean]>> = {
  land: ["la terre", false],
  wilds: ["le bois, l'eau et la pâture", true],
  mines: ["les mines et les carrières", true],
  workshops: ["les ateliers", true],
  trade: ["le négoce", false],
};

export const OWNER_FR: Readonly<Record<Owner, string>> = {
  self: "à qui y travaille",
  house: "aux maisons",
  temple: "au temple",
  crown: "à la couronne",
  commons: "à toute la commune",
  guild: "à la guilde",
  company: "aux compagnies à parts",
};

/** Ce qui suit « et », au singulier ; le pluriel accorde le verbe. */
const BOND_FR: Readonly<Record<Bond, readonly [string, string]>> = {
  own_account: ["chaque personne y travaille pour son compte", "chaque personne y travaille pour son compte"],
  household: ["se travaille en famille", "se travaillent en famille"],
  bonded: ["se travaille par la main asservie", "se travaillent par la main asservie"],
  tenancy: ["se travaille à part de fruits", "se travaillent à part de fruits"],
  apprenticeship: ["on n'y entre qu'en apprentissage", "on n'y entre qu'en apprentissage"],
  wage: ["se travaille à gages", "se travaillent à gages"],
  putting_out: ["se travaille à la pièce, chez soi, pour un marchand", "se travaillent à la pièce, chez soi, pour un marchand"],
  cooperative: ["se travaille en commun", "se travaillent en commun"],
  service_due: ["chaque membre y doit ses journées", "chaque membre y doit ses journées"],
};

/** Les liens dont la phrase a son propre sujet : on ne répète pas « est ». */
const SUJET_PROPRE: ReadonlySet<Bond> = new Set(["own_account", "apprenticeship", "service_due"]);

/** Un secteur en une proposition : « la terre est aux maisons et se travaille à part de fruits ». */
export function phraseDuSecteur(s: Secteur, r: Pick<RegimeDeTravail, "owner" | "bond">): string {
  const [sujet, pluriel] = SECTEUR_FR[s];
  const [sing, plur] = BOND_FR[r.bond];
  return `${sujet} ${pluriel ? "sont" : "est"} ${OWNER_FR[r.owner]}${SUJET_PROPRE.has(r.bond) ? ", et " : " et "}${pluriel ? plur : sing}`;
}

/**
 * Comment on travaille ici, pour les secteurs qui font vivre la ville (les deux
 * plus lourds) : une phrase, la majuscule au début, le point à la fin.
 */
export function phraseDuTravail(regimes: Partial<Record<Secteur, RegimeDeTravail>>, poids: Readonly<Record<Secteur, number>>): string | null {
  const secteurs = (Object.keys(regimes) as Secteur[]).sort((a, b) => poids[b] - poids[a]).slice(0, 2);
  if (secteurs.length === 0) return null;
  const texte = secteurs.map((s) => phraseDuSecteur(s, regimes[s]!)).join(" ; ");
  return `${texte.charAt(0).toUpperCase()}${texte.slice(1)}.`;
}

export const PORTE_FR: Readonly<Record<PorteDuSecours, { nom: string; qui: string }>> = {
  common_share: { nom: "la part de chacun", qui: "qui est des leurs reçoit sa part de la commune" },
  dole: { nom: "le grain distribué", qui: "les citoyennes et citoyens inscrits reçoivent leur grain" },
  guild_chest: { nom: "la caisse de la guilde", qui: "la guilde soutient ses membres, leurs veuves, leurs veufs et leurs orphelins" },
  temple_share: { nom: "la part du temple", qui: "le temple nourrit qui le demande, les fidèles d'abord" },
  kin: { nom: "les siens", qui: "la parenté recueille qui reste seul" },
  alms: { nom: "l'aumône", qui: "on donne à qui mendie, et c'est maigre" },
};

/** Les portes du secours en une phrase ; `null` : il n'y en a aucune. */
export function phraseDuSecours(portes: readonly PorteDuSecours[]): string | null {
  if (portes.length === 0) return null;
  const noms = portes.map((p) => PORTE_FR[p].nom);
  const liste = noms.length === 1 ? noms[0]! : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
  return `Qui n'a plus rien peut compter sur ${liste}.`;
}

export const METIER_IMPUR_FR: Readonly<Record<MetierImpur, string>> = {
  corpse_handling: "qui touche les morts",
  slaughter: "qui tue les bêtes",
  tanning: "qui tanne les peaux",
  nightsoil: "qui vide les fosses",
  execution: "qui exécute les sentences",
};
