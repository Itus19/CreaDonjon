import { z } from "zod";
import { CRANS_DE_CANALISATION } from "./canalisation";
import { CRANS_DE_COUTUMES } from "./coutumes";
import { CRANS_DE_FINANCES } from "./finances";
import { JEUX_DE_RANGS } from "../rules/rangs";
import { CRANS_DE_GUILDE } from "./guilde";
import { REGLAGES_DE_L_OMBRE } from "./envers";
import { CRANS_DES_RITES, REGLAGES_DE_PARENTE } from "./parente";
import { CRANS_DE_POLITIQUE } from "./regimeAxes";
import { CRANS_DE_DIPLOMATIE } from "./pactes";
import { CRANS_DE_TRAVAIL } from "./travail";
import { CRANS_DE_SAVOIRS } from "./savoirs";
import { CRANS_DE_PAROLE } from "./voix";
import { CRANS_DE_FOIS } from "./courants";
import { CRANS_DE_LANGUES } from "./parlers";
import { CRANS_DE_PERSONNES } from "./sieges";
import { CRANS_DES_VIES } from "./filDeVieEtat";
import { CRANS_DE_LETALITE, CRANS_DE_PROFONDEUR, CRANS_DE_REPEUPLEMENT, CRANS_DES_ENIGMES, CRANS_DES_DENREES, CRANS_DES_LIEUX_PROFONDS, CRANS_DES_SERVICES, CRANS_DU_BUTIN, CRANS_DES_EVEILS, CRANS_DU_GRAND_DONJON, type AbstractWorld } from "./world";

/**
 * V4-277 — Les réglages de ce que l'histoire d'un monde simule, en une liste.
 * Chacun a un défaut qui redonne le monde d'avant ; il vit dans la carte
 * (`AbstractWorld`) et se change en cours de partie : il vaut alors à partir de
 * l'année suivante, sans réécrire le passé. Module PUR.
 */
export const zReglagesDuMonde = z.object({
  politique: z.enum(CRANS_DE_POLITIQUE).optional(),
  diplomatie: z.enum(CRANS_DE_DIPLOMATIE).optional(),
  parente: z.enum(REGLAGES_DE_PARENTE).optional(),
  guilde: z.enum(CRANS_DE_GUILDE).optional(),
  ombre: z.enum(REGLAGES_DE_L_OMBRE).optional(),
  travail: z.enum(CRANS_DE_TRAVAIL).optional(),
  savoirs: z.enum(CRANS_DE_SAVOIRS).optional(),
  /** V4-349 — le prix des services : `simple`, la table des règles partout ; `alive`, il sort de la ville. */
  services: z.enum(CRANS_DES_SERVICES).optional(),
  /** V4-417 — le prix des denrées : `scarcity`, selon l'abondance de chaque ville ; `rules`, la table des règles. */
  denrees: z.enum(CRANS_DES_DENREES).optional(),
  finances: z.enum(CRANS_DE_FINANCES).optional(),
  parole: z.enum(CRANS_DE_PAROLE).optional(),
  /** V5-80 — une foi jugée à ses rites : `alive`, selon les valeurs et la loi de chaque lieu. */
  fois: z.enum(CRANS_DE_FOIS).optional(),
  /** V4-355 — comment on y nomme les rangs de la guilde ; ne change rien à l'histoire. */
  rangs: z.enum(JEUX_DE_RANGS).optional(),
  /** V4-271 — les coutumes en partie : `simple` (discrètes), `alive` (vivantes). */
  coutumes: z.enum(CRANS_DE_COUTUMES).optional(),
  /** V4-375 — qui comprend qui : `simple` (tout le monde), `peoples` (chaque peuple a sa langue). */
  langues: z.enum(CRANS_DE_LANGUES).optional(),
  /** V4-362 — les figures de l'histoire : `effacees` (un nom, des dates), `mobiles` (un caractère, une vie, des raisons). */
  personnes: z.enum(CRANS_DE_PERSONNES).optional(),
  /** V4-274 — les personnes rencontrées : `figees` (des photographies), `vivantes` (leur vie avance entre deux visites). */
  vies: z.enum(CRANS_DES_VIES).optional(),
  /** V4-356 — combien de niveaux les lieux d'aventure peuvent avoir (`plats` : un seul), et combien de lieux en ont plusieurs ; ne change rien à l'histoire. */
  profondeur: z.enum(CRANS_DE_PROFONDEUR).optional(),
  lieuxProfonds: z.enum(CRANS_DES_LIEUX_PROFONDS).optional(),
  /** V4-387 — un enfant par un rite : `none` (personne n'en parle), `rare`, `common`. Lu avec `parente` seulement. */
  rites: z.enum(CRANS_DES_RITES).optional(),
  /** V4-357 — le danger d'un lieu suit le personnage (`mesuree`) ou le lieu (`monde`) ; un niveau vidé se repeuple ou non. L'histoire ne les lit pas. */
  letalite: z.enum(CRANS_DE_LETALITE).optional(),
  repeuplement: z.enum(CRANS_DE_REPEUPLEMENT).optional(),
  /** V4-358 — combien de niveaux portent une énigme. L'histoire ne le lit pas. */
  enigmes: z.enum(CRANS_DES_ENIGMES).optional(),
  /** V4-360 — les lieux à dizaines de niveaux. L'histoire le lit : une ville entière en vit. */
  grandDonjon: z.enum(CRANS_DU_GRAND_DONJON).optional(),
  /** V4-404 — les armes et armures qu'on trouve : celles des règles (`manual`) ou assemblées pièce par pièce (`assembled`). L'histoire ne le lit pas. */
  butin: z.enum(CRANS_DU_BUTIN).optional(),
  /** V4-410 — la chance qu'un haut fait éveille un objet assemblé. L'histoire ne le lit pas. */
  eveils: z.enum(CRANS_DES_EVEILS).optional(),
  /** V5-37 — qui canalise dans ce monde ; fixé à la création. */
  canalisation: z.enum(CRANS_DE_CANALISATION).optional(),
});
export type ReglagesDuMonde = z.infer<typeof zReglagesDuMonde>;

export const REGLAGES_PAR_DEFAUT = { politique: "simple", diplomatie: "simple", parente: "simple", rites: "none", guilde: "none", ombre: "simple", travail: "simple", savoirs: "simple", services: "simple", butin: "manual", eveils: "rare", canalisation: "learned", denrees: "scarcity", finances: "simple", parole: "simple", fois: "simple", rangs: "letters", coutumes: "simple", langues: "simple", personnes: "effacees", vies: "figees", profondeur: "plats", lieuxProfonds: "ordinaires", letalite: "mesuree", repeuplement: "jamais", enigmes: "aucune", grandDonjon: "aucun" } as const satisfies Required<ReglagesDuMonde>;

/** Le monde avec ces réglages ; un réglage absent garde la valeur du monde. */
export function avecLesReglages(world: AbstractWorld, r: ReglagesDuMonde | undefined): AbstractWorld {
  if (!r) return world;
  return { ...world, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) };
}
