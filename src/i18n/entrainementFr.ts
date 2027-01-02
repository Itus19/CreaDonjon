import type { Echeance } from "@/src/core/rules/entrainement";
import { estUnTraite } from "@/src/core/rules/livresQuiEnseignent";
import type { Manuel } from "@/src/core/rules/manuel";
import { pluriel } from "@/src/i18n/devoirsFr";
import { formatCpFr } from "@/src/i18n/fr";
import { dansSaLangue } from "@/src/i18n/languesFr";

/** V5-29 — s'entraîner, dit au récit. Les niveaux ne se disent qu'une fois gagnés. */

/** Un livre qui enseigne, tel qu'on le lit sur l'étal et dans le sac. */
export const nomDuManuel = (nom: string, m: Manuel): string => `${estUnTraite(m) ? "Traité" : "Manuel"} « ${nom} », niveau ${m.level}, ${dansSaLangue(m.language)}`;

const PRESSE: Readonly<Record<Echeance, string>> = { tax: "un impôt à régler", call: "l'appel aux armes", loan: "un prêt à rendre" };
const nombre = (n: number): string => String(Math.round(n * 10) / 10).replace(".", ",");

export type AvecQuoi = { sorte: "personne"; nom: string } | { sorte: "maitre" } | { sorte: "livre"; nom: string } | { sorte: "bibliotheque" } | { sorte: "seul" };
const avec = (a: AvecQuoi): string => {
  switch (a.sorte) {
    case "personne":
      return ` auprès de cette personne : ${a.nom}`;
    case "maitre":
      return " avec quelqu'un du métier, en ville";
    case "livre":
      return ` dans ce livre : ${a.nom}`;
    case "bibliotheque":
      return " dans les livres de la ville";
    case "seul":
      return " sans aide";
  }
};

export const ENTRAINEMENT_FR = {
  livresTrouves: (noms: readonly string[]) => `Dans le trésor, ${noms.length > 1 ? "des livres qui enseignent" : "un livre qui enseigne"} : ${noms.join(" ; ")}.`,
  quoi: "À quoi le personnage s'entraîne-t-il ? Aucune compétence de ses règles n'est nommée dans la phrase.",
  combat: "On ne s'entraîne pas en plein combat.",
  route: "On ne s'entraîne pas en marchant : il faut s'arrêter.",
  pris: "Les journées du personnage sont déjà prises : un emploi, le service, une corvée ou une dette.",
  refuse: (nom: string) => `${nom} ne veut rien apprendre au personnage. Du renom auprès des siens pourrait ouvrir cette porte.`,
  rienDElle: (nom: string, quoi: string) => `${nom} n'a rien à apprendre au personnage là-dessus : ${quoi}.`,
  pasDeMaitre: (quoi: string) => `Personne, ici, n'en sait assez pour l'enseigner au personnage : ${quoi}. Une plus grande ville, peut-être.`,
  pasDeLivre: (quoi: string) => `Aucun livre à portée n'en traite : ${quoi}. Il en faudrait un dans le sac, ou une ville avec une école.`,
  illisible: (langue: string, requis: number, traite: boolean) => `Ce ${traite ? "traité" : "livre"} ne s'étudie pas sans lire sa langue au niveau ${requis} : ${langue}.`,
  epuise: (quoi: string, a: AvecQuoi) => `Le personnage n'a plus rien à gagner ainsi, ${a.sorte === "seul" ? "sans aide" : a.sorte === "personne" || a.sorte === "maitre" ? "avec cette personne" : "avec ces pages"} : ${quoi}.`,
  bourse: (cp: number) => `La bourse ne paie pas une seule journée de leçon (${formatCpFr(cp)}).`,
  journeePleine: "La journée est déjà pleine : le personnage a appris tout ce qu'il pouvait aujourd'hui.",
  fait: (p: { quoi: string; jours: number; courte: number | null; avec: AvecQuoi; heures: number; avant: number; apres: number; cp: number }): string =>
    `${p.courte !== null ? `${pluriel(p.courte, "heure")} d'entraînement` : `${pluriel(p.jours, "journée")} d'entraînement`}${avec(p.avec)}. ${p.quoi} : ${nombre(p.heures)} h gagnées${p.apres > p.avant ? `, niveau ${p.apres}` : ""}.${p.cp > 0 ? ` Les leçons ont coûté ${formatCpFr(p.cp)}.` : ""}`,
  arret: { epuise: "La source n'a plus rien à lui apprendre.", bourse: "La bourse ne paie pas une leçon de plus.", echeance: (e: Echeance) => `Le personnage s'arrête là : ${PRESSE[e]}, la date approche.` },
};
