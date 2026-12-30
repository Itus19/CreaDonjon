import { nomDeLEdit } from "../economie/politiques";
import type { Degre, Issue } from "./contestation";
import type { GenreDeGroupe } from "./groupes";
import type { Loi } from "./lois";
import { TRACES } from "./reponses";
import type { FormeDeServitude } from "./servitude";
import { INSTITUTIONS, type Classe, type CleDInstitution } from "./societe";
import type { CommerceDeLOmbre, StatutLegal } from "./vice";

/** V4-277 (`specs/societes.md` §2.9) — une contestation en mots, pour la frise et la page. Module PUR. */

const sansArticle: Record<FormeDeServitude, string> = {
  chattel: "l'esclavage", serfdom: "le servage", debt_bondage: "la servitude pour dettes", indenture: "l'engagement", penal_labour: "le travail forcé", corvee: "la corvée",
  war_captives: "la captivité de guerre", temple_servitude: "la servitude du temple",
};
const COMMERCE: Record<CommerceDeLOmbre, string> = { drugs: "les drogues", gambling: "le jeu", brothels: "les maisons closes", pits: "les combats" };
const STATUT: Record<Exclude<StatutLegal, "free">, string> = { taxed: "la taxe sur", regulated: "la règle sur", state_run: "la régie sur", banned: "l'interdit sur" };

/** « l'édit « Taxe sur du sel » », « le servage ». */
export function direLaLoi(l: Loi): string {
  switch (l.sorte) {
    case "edict":
      return `l'édit « ${nomDeLEdit({ policy: l.politique, family: l.famille })} »`;
    case "trace":
      return `la loi « ${TRACES[l.trace].nom} »`;
    case "bondage":
      return sansArticle[l.forme];
    case "vice":
      return `${STATUT[l.statut]} ${COMMERCE[l.commerce]}`;
  }
}

/** Le groupe, au pluriel des gens : « les gens de métier (saunier·ère) », « les gens qui travaillent ». `nom` : celui d'une foi, d'un peuple, d'une maison. */
export function direLeGroupe(genre: GenreDeGroupe, cle: string, nom: string | null): string {
  switch (genre) {
    case "class":
      return `les gens ${{ owners: "qui possèdent", workers: "qui travaillent", clergy: "qui prient", arms: "qui portent les armes", outcasts: "qu'on tient à l'écart" }[cle as Classe] }`;
    case "institution":
      return `les gens de l'institution « ${INSTITUTIONS[cle as CleDInstitution].nom} »`;
    case "trade":
      return `les gens du métier « ${cle} »`;
    case "faith":
      return nom ? `les fidèles de « ${nom} »` : "les fidèles d'une autre foi";
    case "people":
      return nom ? `les gens du peuple « ${nom} »` : "les gens d'un autre peuple";
    case "house":
      return nom ? `les gens de la maison ${nom}` : "les gens d'une maison";
    case "age_set":
      return cle === "elders" ? "les personnes âgées" : "les jeunes gens";
    case "bonded":
      return "les gens asservis";
    case "band":
      return "les gens d'une bande";
    case "body":
      return nom ? `les gens du corps « ${nom} »` : "les gens d'un corps";
  }
}

export const NOM_DU_DEGRE: Record<Degre, string> = {
  murmur: "Murmure",
  everyday: "Résistance sourde",
  petition: "Supplique",
  tax_refusal: "Refus de l'impôt",
  strike: "Grève",
  riot: "Émeute",
  revolt: "Révolte",
};

export const PHRASE_DE_L_ISSUE: Record<Issue, string> = {
  conceded: "Le pouvoir adoucit la loi.",
  withdrawn: "Le pouvoir retire la loi.",
  bought: "Le pouvoir achète les meneurs, et la loi reste.",
  repressed: "La garde écrase le mouvement, et la loi reste.",
  charter: "Le pouvoir cède une charte.",
  secession: "La ville rompt avec son État.",
  departure: "Personne ne cède : des familles entières s'en vont.",
};

