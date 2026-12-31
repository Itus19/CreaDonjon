import { nomDeLEdit } from "../economie/politiques";
import type { Degre, Issue } from "./contestation";
import { demandeDeLaCle, type Demande, type ReponseAuDemandeur } from "./demandes";
import type { FaitDuRegime } from "./deplacements";
import type { GenreDeGroupe } from "./groupes";
import type { Loi } from "./lois";
import type { AxeDuRegime, Regime } from "./regimeAxes";
import type { Assiette } from "./finances";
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

const IMPOT_FR: Record<Assiette, string> = {
  heads: "l'impôt par tête", land: "l'impôt sur la terre", land_tenancy: "l'impôt sur la terre", harvest: "la dîme sur la récolte", gates: "le péage des portes", sales: "la taxe sur les ventes", trades: "l'impôt des métiers",
};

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
    case "fiscal":
      return IMPOT_FR[l.assiette];
    case "unpaid":
      return "la solde qu'on ne verse plus";
    case "refusal": {
      const d = demandeDeLaCle(l.demande);
      return `le refus ${d ? `d'accorder ${direLaDemande(d)}` : "du pouvoir"}`;
    }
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
  coup: "L'armée renverse le pouvoir et prend sa place.",
};
/** L'issue dite pour cette loi : un impôt ne se retire pas, il s'allège. */
export const direLIssue = (issue: Issue, loi: Loi | null): string =>
  loi?.sorte !== "fiscal" ? PHRASE_DE_L_ISSUE[issue] : issue === "conceded" || issue === "withdrawn" ? "Le pouvoir allège l'impôt." : issue === "bought" || issue === "repressed" ? PHRASE_DE_L_ISSUE[issue].replace("la loi", "l'impôt") : PHRASE_DE_L_ISSUE[issue];


/** « l'édit « … » », « la fin de l'édit « … » », « d'avoir voix ». */
export function direLaDemande(d: Demande): string {
  return d.sorte === "voix" ? "une voix dans les affaires du pays" : d.sorte === "leve" ? `la fin de ${direLaLoi(d.loi)}` : direLaLoi(d.loi);
}
export const PHRASE_DE_LA_REPONSE: Record<ReponseAuDemandeur, string> = {
  given: "Le pouvoir l'accorde.",
  sold: "Le pouvoir le vend, et le trésor s'en porte mieux.",
  refused: "Le pouvoir refuse.",
};

export const TITRE_DU_DEPLACEMENT: Record<AxeDuRegime, string> = {
  lawmaker: "Le pouvoir change de mains au sein",
  voice: "Le cercle de qui a voix change au sein",
  belonging: "On ne devient plus des siens de même au sein",
  selection: "On ne désigne plus de même au sein",
  popular_vote: "Le vote des lois change au sein",
  powers: "Le partage des pouvoirs change au sein",
  term: "La durée des charges change au sein",
  legitimacy_source: "Le pouvoir change de raison au sein",
};
export const PHRASE_DU_FAIT: Record<FaitDuRegime | "voice_granted", string> = {
  leader_dead: "La personne sur qui tout reposait est morte",
  leader_crowned: "Qui menait la révolte a pris la place du conseil",
  coup: "L'armée a pris le pouvoir",
  charter_won: "Une charte arrachée au pouvoir l'a changé",
  power_rules: "Une puissance s'est assise et règne",
  defeat: "La défaite a rassemblé le pouvoir",
  holy_law: "La foi l'a emporté",
  purge: "Une persécution a fermé les rangs",
  consent: "Le trésor est vide et la guerre se paie : on a convoqué qui paiera",
  rent: "Un revenu sûr dispense de demander",
  voice_bought: "Le trésor était vide, et des riches n'avaient pas voix",
  arms_served: "Qui a porté une longue guerre réclame sa part",
  voice_granted: "Un groupe a obtenu qu'on l'écoute",
};
const MOT_DE_L_AXE: { [A in AxeDuRegime]: Record<Regime[A], string> } = {
  lawmaker: { one: "une seule personne fait la loi", council: "un conseil restreint fait la loi", representatives: "des représentants votent la loi", assembly: "l'assemblée de tous fait la loi", custom: "la coutume tient lieu de loi", revealed: "la loi vient des dieux" },
  voice: { none: "personne d'autre n'a voix", house_heads: "les chefs de maison ont voix", owners: "qui possède a voix", arms: "qui porte les armes a voix", initiates: "les personnes initiées ont voix", adults: "toute personne adulte a voix" },
  belonging: { blood: "on est des siens par le sang", soil: "on est des siens par le sol", oath: "on est des siens par le serment", faith: "on est des siens par la foi", species: "on est des siens par l'espèce", purchase: "on peut acheter sa place parmi les siens" },
  selection: { birth: "on désigne par la naissance", election: "on désigne par l'élection", lot: "on désigne par le sort", cooptation: "on se choisit entre soi", trial: "on désigne par l'épreuve", purchase: "les charges s'achètent", gods: "les dieux désignent" },
  popular_vote: { never: "le peuple ne vote plus les lois", by_power: "le peuple vote quand le pouvoir le demande", by_people: "le peuple peut exiger un vote", assembly: "les lois se votent en assemblée" },
  powers: { one: "tous les pouvoirs tiennent dans une main", two: "les pouvoirs se partagent entre deux mains", three: "les pouvoirs se partagent entre trois mains", four: "les pouvoirs se partagent entre quatre mains", scattered: "chaque maison juge et arme chez elle" },
  term: { life: "les charges se tiennent à vie", fixed: "les charges ont un terme", revocable: "une charge peut se reprendre", imperative: "une charge oblige à la parole donnée" },
  legitimacy_source: { tradition: "il se réclame de la tradition", law: "il se réclame de la loi", person: "il ne se réclame que d'une personne", faith: "il se réclame de la foi", force: "il ne se réclame que de la force", people: "il se réclame du peuple" },
};
export const direLAxe = (axe: AxeDuRegime, valeur: string): string => (MOT_DE_L_AXE[axe] as Record<string, string>)[valeur] ?? "le pouvoir n'est plus le même";
/** La même valeur, pour une liste où l'on choisit : « Une seule personne fait la loi ». */
export const motDeLAxe = (axe: AxeDuRegime, valeur: string): string => {
  const mot = valeur === "never" ? "le peuple ne vote pas les lois" : direLAxe(axe, valeur);
  return `${mot[0]!.toUpperCase()}${mot.slice(1)}`;
};
