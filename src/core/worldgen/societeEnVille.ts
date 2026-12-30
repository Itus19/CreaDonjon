import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Aisance } from "./condition";
import { formeDeLaMaison, PHRASE_DU_STATUT, USAGE_DE_LA_FORME } from "./guilde";
import { deriveSeed } from "./seed";
import { CLASSES, INSTITUTIONS, type Classe, type CleDInstitution, type InstitutionPresente, type OrigineDInstitution, type SocietePresente } from "./societe";

/**
 * V4-39 (specs/histoire-du-monde.md §27) — la société vue de près : les classes
 * et les institutions d'une ville en mots, la classe d'une personne et
 * l'institution dont elle est. Tout se redéduit du bloc Ville et de la graine
 * de la personne (règle 16). Module PUR.
 */

/** Où en est chaque part, à l'ordinaire (centièmes, dans l'ordre de `CLASSES`) : on ne dit que ce qui s'en écarte. */
const ORDINAIRE: Record<Classe, readonly [number, number]> = { owners: [5, 11], workers: [60, 90], clergy: [1, 4], arms: [1, 7], outcasts: [5, 14] };
const EN_MOTS: Record<Classe, { peu: string; beaucoup: string }> = {
  owners: { peu: "peu de gens y possèdent quelque chose", beaucoup: "beaucoup de gens y vivent de leurs biens" },
  workers: { peu: "peu de bras y travaillent pour tous les autres", beaucoup: "presque tout le monde y travaille de ses mains" },
  clergy: { peu: "on y voit peu de gens du temple", beaucoup: "le temple y tient beaucoup de monde" },
  arms: { peu: "on y porte peu d'armes", beaucoup: "la ville est pleine de soldats" },
  outcasts: { peu: "on y laisse peu de gens dehors", beaucoup: "beaucoup de gens y sont tenus à l'écart" },
};
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Ce qui frappe dans les classes d'une ville, deux traits au plus, sans un nombre ; vide pour une ville ordinaire. */
export function classesEnMots(s: SocietePresente): string[] {
  return CLASSES.map((c, i) => {
    const [bas, haut] = ORDINAIRE[c];
    const part = s.classes[i]!;
    const ecart = part < bas ? (bas - part) / bas : part > haut ? (part - haut) / haut : 0;
    return { ecart, mot: part < bas ? EN_MOTS[c].peu : EN_MOTS[c].beaucoup };
  })
    .filter((x) => x.ecart > 0)
    .sort((a, b) => b.ecart - a.ecart)
    .slice(0, 2)
    .map((x) => x.mot);
}

const DE_L_ORIGINE: Record<OrigineDInstitution, string> = { crisis: "née d'une crise", wealth: "née de la richesse de la ville", custom: "née de l'usage", bounty: "née des primes payées contre les bandes", branch: "ouverte par la guilde d'une autre ville" };
const DU_POIDS = (force: number): string => (force >= 8 ? "rien ne se fait sans son accord" : force >= 5 ? "elle compte" : "elle pèse peu");

export const nomDeLInstitution = (cle: CleDInstitution): string => INSTITUTIONS[cle].nom;
/** « née d'une crise en l'an 812 ; rien ne se fait sans son accord ». */
export const origineDeLInstitution = (x: InstitutionPresente): string => `${DE_L_ORIGINE[x.origin]} en l'an ${x.since} ; ${DU_POIDS(x.force)}`;

/** Réservé au MJ : les classes, leurs tensions et les institutions, avec ce que chacune veut. Vide pour une ville sans rien à en dire. */
export function phraseDeLaSociete(s: SocietePresente, ville?: Pick<SettlementBlockData, "population" | "zone">): string {
  const classes = classesEnMots(s);
  // V4-352 : un panneau, un comptoir ou une salle ne se vivent pas de même.
  const usage = (x: InstitutionPresente) => (x.key === "adventurers_hall" && ville ? USAGE_DE_LA_FORME[formeDeLaMaison(ville, x.force)] : INSTITUTIONS[x.key].usage);
  const institutions = s.institutions.map((x) => `${INSTITUTIONS[x.key].nom} (${origineDeLInstitution(x)}) : ${usage(x)}${x.status ? ` ; ${PHRASE_DU_STATUT[x.status]}` : ""} ; ce qu'elle veut : ${INSTITUTIONS[x.key].interet}.`);
  return [classes.length > 0 ? `${majuscule(classes.join(", et "))}.` : "", ...institutions].filter((x) => x !== "").join(" ");
}

// ——— Une personne ——————————————————————————————————————————————————————————

export interface PersonneDeSociete {
  seed: number;
  archetype: string | null;
  /** Une institution n'a pas d'enfant dans ses rangs. */
  adulte: boolean;
  /** Tenue par quelqu'un (V4-219) : elle n'est d'aucune institution. */
  tenue?: boolean;
}

/**
 * L'institution dont cette personne est, la même à chaque visite tant que la
 * ville ne change pas ; `null` : aucune, comme la plupart des gens. La chance
 * est celle de son métier, à la mesure du poids de l'institution.
 */
export function institutionDeLaPersonne(p: PersonneDeSociete, ville: Pick<SettlementBlockData, "history_present">): InstitutionPresente | null {
  if (!p.adulte || p.tenue || p.archetype === null) return null;
  for (const x of ville.history_present?.society?.institutions ?? []) {
    const chance = (INSTITUTIONS[x.key].membres[p.archetype] ?? 0) * (0.4 + 0.06 * x.force);
    if ((deriveSeed(p.seed, "institution", x.key) % 10_000) / 10_000 < chance) return x;
  }
  return null;
}

const CLASSE_DU_METIER: Readonly<Record<string, Classe>> = { noble: "owners", marchand_etabli: "owners", pretre: "clergy", garde: "arms", malfrat: "outcasts" };

/** La classe d'une personne : son métier d'abord, puis ce qu'elle a ; qui est tenu, ou n'a plus rien, est à l'écart. */
export function classeDeLaPersonne(p: PersonneDeSociete, aisance: Aisance): Classe {
  if (p.tenue) return "outcasts";
  const metier = p.archetype === null ? undefined : CLASSE_DU_METIER[p.archetype];
  if (metier) return metier;
  return aisance === "destitute" ? "outcasts" : aisance === "wealthy" ? "owners" : "workers";
}

/** Une institution que la loi pourchasse, ou qui se cache : on n'en est pas au grand jour. */
export const estCachee = (cle: CleDInstitution): boolean => INSTITUTIONS[cle].cachee === true;

/** « Est de la guilde marchande ; ce que la guilde veut : … » ; réservé au MJ. */
export function direLAppartenance(x: InstitutionPresente): string {
  const d = INSTITUTIONS[x.key];
  return `En est : ${d.nom.charAt(0).toLowerCase()}${d.nom.slice(1)}${d.cachee ? ", et le cache" : ""}. Ses serments passent souvent avant ses amitiés.`;
}

export const nomDeLaPage = (cle: CleDInstitution, ville: string): string => `${INSTITUTIONS[cle].nom} de ${ville}`;
