import { accoler, deNom } from "@/src/core/plume/accord";
import type { EnfantDuPersonnage, RefusDUnEnfant, VoieDuPersonnage } from "@/src/core/rules/enfantsDuPersonnage";
import { partager } from "@/src/core/rules/enfantsDuPersonnage";
import type { Proposition } from "@/src/core/rules/maisonDuPersonnage";
import { formatCpFr } from "./fr";

/** V4-387 — les enfants du personnage, en mots. Des faits que le moteur a décidés ; rien n'est dit de plus. */

const jours = (n: number): string => (n === 1 ? "un jour" : `${n} jours`);
const REGARD = (reconnu: boolean): string => (reconnu ? "Ici, cet enfant sera tenu pour celui de la maison." : "Ici, la ville ne le tiendra pas pour un enfant de la maison comme les autres.");

/** Ce que chaque partie doit, dit avant que rien ne soit engagé. */
const termes = (prixCp: number): string => {
  if (prixCp === 0) return "C'est un don : rien n'est dû, et qui aide n'aura aucun droit sur l'enfant.";
  const { accordCp, soldeCp } = partager(prixCp);
  return `C'est un contrat : ${formatCpFr(accordCp)} à l'accord, ${formatCpFr(soldeCp)} à l'arrivée de l'enfant, et aucun droit sur lui ensuite.`;
};

export function phraseDeLAccord(p: { voie: VoieDuPersonnage; pj: string; avec: string | null; prixCp: number; attente: number; reconnu: boolean }): string {
  const quand = `L'enfant est attendu dans ${jours(p.attente)}.`;
  switch (p.voie) {
    case "adoption":
      return `La demande ${deNom(p.pj)} est entendue : on cherche un enfant sans maison à qui en donner une. ${quand}`;
    case "rite":
      return `Le rite est accompli, pour ${formatCpFr(p.prixCp)}. ${quand}`;
    case "birth":
      return `${p.avec} et ${p.pj} attendent un enfant. ${quand} ${REGARD(p.reconnu)}`;
    case "carried":
      return `${p.avec} accepte librement de porter l'enfant ${deNom(p.pj)}. ${termes(p.prixCp)} ${quand} ${REGARD(p.reconnu)}`;
    case "donor":
      return `${p.avec} accepte librement d'aider ${p.pj} à avoir un enfant. ${termes(p.prixCp)} ${quand} ${REGARD(p.reconnu)}`;
    case "shared":
      return `${p.avec} et ${p.pj} s'accordent pour élever un enfant ensemble, chaque foyer y ayant sa part. ${quand} ${REGARD(p.reconnu)}`;
  }
}

export function phraseDuRefusDUnEnfant(r: RefusDUnEnfant, p: { pj: string; avec: string | null; prixCp: number }): string | null {
  switch (r) {
    case "minor":
      return null;
    case "pending":
      return `Un enfant est déjà attendu : ${p.pj} ne peut pas en demander un autre avant son arrivée.`;
    case "not_possible":
      return `Cette voie n'est pas possible entre ${p.avec ?? "ces personnes"} et ${p.pj}. Il en reste d'autres : adopter, demander à une personne de porter ou de donner, élever un enfant à plusieurs.`;
    case "infertile":
      return `${p.avec} et ${p.pj} le voudraient, mais aucun enfant ne vient. Il reste d'autres voies : adopter, demander à une personne de porter ou de donner, élever un enfant à plusieurs.`;
    case "not_close":
      return `${p.avec} refuse : leur lien n'est pas assez fort pour cela. La demande n'a pas d'autre suite.`;
    case "no_money":
      return `Il faudrait ${formatCpFr(p.prixCp)} : ${p.pj} n'a pas de quoi s'engager.`;
    case "no_rite":
      return "Personne, dans ce monde, ne connaît de rite qui donne un enfant.";
    case "no_temple":
      return "Un tel rite se demande dans un temple, et cette ville n'en a pas qui sache le faire.";
  }
}

const enfant = (e: EnfantDuPersonnage): string => e.prenom ?? "L'enfant";
export function phraseDeLArrivee(e: EnfantDuPersonnage): string {
  if (e.role !== "parent") {
    const du = e.soldeCp > 0 ? ` Il reste ${formatCpFr(e.soldeCp)} à recevoir.` : "";
    return `L'enfant ${deNom(e.avec?.nom ?? "la maison")} est né et va bien : il est chez les siens, comme convenu.${du}`;
  }
  const venu = e.voie === "adoption" ? "Un enfant sans maison en a trouvé une : il arrive chez le personnage." : "L'enfant attendu est né, et va bien.";
  const du = e.soldeCp > 0 && e.avec ? ` Le personnage doit maintenant à ${e.avec.nom} le reste du prix : ${formatCpFr(e.soldeCp)}.` : "";
  return `${venu}${du}${e.prenom ? "" : " Il n'a pas encore de nom."}`;
}
export const phraseDuPrenom = (prenom: string): string => `L'enfant du personnage s'appelle désormais ${prenom}.`;
export const phraseDeLEnfantConfie = (e: EnfantDuPersonnage, reprouve: boolean): string => `${enfant(e)} est confié à d'autres mains, qui l'élèveront.${reprouve ? " Ici, on le reproche." : " Ici, personne n'y trouve à redire."}`;
export const phraseDuRenoncement = (e: EnfantDuPersonnage): string => `Le personnage renonce à cet accord${e.avec ? ` avec ${e.avec.nom}` : ""}. L'affaire s'arrête là${e.maniere === "contract" && e.role === "parent" ? ", et ce qui a été versé reste acquis" : ""}.`;

export const phraseDeLaSollicitation = (p: Proposition, pj: string): string =>
  `${p.nom} et les siens ne peuvent pas avoir d'enfant seuls, et demandent à ${pj} ${p.genre === "carry" ? "de porter le leur" : "de les aider à en avoir un, en donnant"}. ${termes(p.accord?.prixCp ?? 0)} Au personnage d'accepter ou de refuser ; un refus n'aura pas de suite.`;
export const phraseDeLAideDonnee = (p: Proposition, pj: string, accordCp: number): string =>
  `${pj} accepte librement ${p.genre === "carry" ? "de porter l'enfant" : "d'aider à la venue de l'enfant"} ${deNom(p.nom)}${accordCp > 0 ? `, et reçoit ${formatCpFr(accordCp)}` : ""}. L'enfant est attendu dans ${jours(p.accord?.attente ?? 1)}.`;

/** Les lignes de « Ta maison » : les siens, et ce qui est attendu. */
type LigneDEnfant = { sorte: "enfant"; texte: string; gestes: { cle: "nommer" | "renoncer"; phrase: string }[] };
export function lignesDesEnfants(enfants: readonly EnfantDuPersonnage[], jour: number): LigneDEnfant[] {
  return enfants.flatMap((e): LigneDEnfant[] => {
    if (!e.arrive) {
      const quand = `attendu dans ${jours(Math.max(1, e.attendu - jour))}`;
      const quoi = e.role === "carries" ? `Tu portes l'enfant ${deNom(e.avec?.nom ?? "la maison")}` : e.role === "gives" ? `Tu as aidé ${e.avec?.nom ?? "une maison"} à avoir un enfant` : `Un enfant à toi${e.avec ? `, ${VOIE_AVEC[e.voie](e.avec.nom)}` : ""}`;
      const du = e.soldeCp > 0 ? ` ${e.role === "parent" ? "Tu devras" : "On te devra"} ${formatCpFr(e.soldeCp)} à son arrivée.` : "";
      return [{ sorte: "enfant", texte: `${quoi} : ${quand}.${du}`, gestes: [{ cle: "renoncer", phrase: "Je renonce à cet accord." }] }];
    }
    if (e.role !== "parent") return [];
    const qui = e.prenom ?? "Ton enfant";
    const texte = e.confie ? `${qui} grandit chez d'autres.` : e.prenom ? `${qui}, ton enfant.` : "Ton enfant n'a pas encore de nom.";
    return [{ sorte: "enfant", texte, gestes: e.prenom ? [] : [{ cle: "nommer", phrase: "J'appelle mon enfant " }] }];
  });
}
const VOIE_AVEC: Readonly<Record<VoieDuPersonnage, (nom: string) => string>> = {
  birth: (n) => `avec ${n}`,
  adoption: (n) => `avec ${n}`,
  rite: (n) => `avec ${n}`,
  carried: (n) => `${accoler("que ", n)} porte`,
  donor: (n) => `avec l'aide ${deNom(n)}`,
  shared: (n) => `à élever avec ${n}`,
};
