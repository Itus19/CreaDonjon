import { formatCpFr } from "./fr";
import { accoler, deNom } from "@/src/core/plume/accord";
import { PALIER_LIBELLE_FR } from "@/src/core/rules/trainDeVie";
import { vuDeLAutre, type TermesDeLUnion } from "@/src/core/family/unionEnJeu";
import type { Dette, HeritageRecu, MaisonDuPersonnage, Proposition, SuiteDeMaison, Toit } from "@/src/core/rules/maisonDuPersonnage";
import { lignesDesEnfants, phraseDeLArrivee, phraseDeLaSollicitation } from "./enfantsFr";
import type { Parente } from "@/src/core/worldgen/parente";

/**
 * V4-331 — ce que la parenté fait de la vie du personnage, en mots. Des faits
 * que le moteur a décidés ; le récit les met en scène.
 */

const QUI_REPOND: Readonly<Record<TermesDeLUnion["arrange"], string>> = {
  state: "le pouvoir a son mot à dire sur chaque union",
  temple: "c'est le temple qui répond",
  families: "c'est la famille qui répond",
  persons: "chaque personne répond pour elle-même",
};

const jours = (n: number): string => (n === 1 ? "un jour" : `${n} jours`);

/** Ce qui s'échange, vu des deux personnes nommées. */
export function phraseDeLEchange(t: TermesDeLUnion, p: { demande: string; demandee: string }): string {
  const donne = t.donne === "demande" ? p.demande : p.demandee;
  const recoit = t.donne === "demande" ? p.demandee : p.demande;
  if (t.interdit) return "La loi interdit la dot et le prix de l'union : rien ne s'échange";
  switch (t.echange) {
    case "none":
      return "Rien ne s'échange";
    case "dowry":
      return `La maison ${deNom(donne)} apporte une dot de ${formatCpFr(t.montantCp)} à celle ${deNom(recoit)}`;
    case "bridewealth":
      return `La maison ${deNom(donne)} paie ${formatCpFr(t.montantCp)} à celle ${deNom(recoit)}, le prix de l'union`;
    case "service":
      return `${donne} doit ${jours(t.jours)} de travail chez les parents ${deNom(recoit)} avant les noces`;
  }
}

/** Le même échange, dit à la personne qui joue ; `termes` vus de son personnage (`demande` est lui). */
export function phraseVueDeToi(t: TermesDeLUnion, autre: string): string {
  const toi = t.donne === "demande";
  if (t.interdit) return "La loi interdit la dot et le prix de l'union : rien ne s'échange";
  switch (t.echange) {
    case "none":
      return "Rien ne s'échange";
    case "dowry":
      return toi ? `Tu apportes une dot de ${formatCpFr(t.montantCp)}` : `La maison ${deNom(autre)} t'apporte une dot de ${formatCpFr(t.montantCp)}`;
    case "bridewealth":
      return toi ? `Tu paies ${formatCpFr(t.montantCp)} à la maison ${deNom(autre)}, le prix de l'union` : `La maison ${deNom(autre)} te paie ${formatCpFr(t.montantCp)}, le prix de l'union`;
    case "service":
      return toi ? `Tu dois ${jours(t.jours)} de travail chez les parents ${deNom(autre)} avant les noces` : `${autre} doit ${jours(t.jours)} de travail chez les tiens avant les noces`;
  }
}

/** L'annonce : elle vient avant la demande, et rien n'est encore engagé. */
export function phraseDeLAnnonce(t: TermesDeLUnion, p: { pj: string; pnj: string; seconde: boolean; bourseCp: number | null }): string {
  const du = t.donne === "demande" && t.montantCp > 0;
  const moyens = !du || p.bourseCp === null ? "" : p.bourseCp >= t.montantCp ? " Le personnage a de quoi payer." : " Le personnage n'a pas cette somme : ce serait une dette entre les deux maisons.";
  const seconde = p.seconde ? " Il faut aussi l'accord du conjoint déjà là." : "";
  return `Avant toute demande, voici l'usage d'ici : ${QUI_REPOND[t.arrange]}. ${phraseDeLEchange(t, { demande: p.pj, demandee: p.pnj })}.${moyens}${seconde} Rien n'est encore demandé à ${p.pnj} : au personnage de le faire, ou de garder cela pour soi.`;
}

/** Le jour des noces. */
export function phraseDuPaiement(t: TermesDeLUnion, p: { pj: string; pnj: string; payeCp: number; detteCp: number }): string | null {
  if (t.montantCp === 0) return null;
  const donne = t.donne === "demande" ? p.pj : `la maison ${deNom(p.pnj)}`;
  const quoi = t.echange === "dowry" ? "la dot" : "le prix de l'union";
  if (p.detteCp === 0) return `Pour ${quoi}, ${donne} verse ${formatCpFr(p.payeCp)}.`;
  const reste = p.payeCp > 0 ? `verse ${formatCpFr(p.payeCp)} et doit encore ${formatCpFr(p.detteCp)}` : `ne verse rien : ${formatCpFr(p.detteCp)} restent dus`;
  return `Pour ${quoi}, ${donne} ${reste}. C'est une dette entre les deux maisons.`;
}

const QUI_COMMANDE: Readonly<Record<Parente["authority"], string>> = {
  father: "Le père y commande",
  mothers_kin: "La mère et son frère y commandent",
  elders: "Le grand âge y commande",
  couple: "Le couple y décide ensemble",
};

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const chez = (t: Pick<Toit, "nom">): string => `la maison ${deNom(t.nom)}`;

export const phraseDuToit = (t: Toit): string =>
  `${majuscule(chez(t))} s'ouvre au personnage : un lit et une table, au train de vie ${PALIER_LIBELLE_FR[t.palier]}. ${QUI_COMMANDE[t.authority]}, et la maison attendra de lui une part de travail ou d'argent chaque mois.`;
export const PAS_DE_TOIT = "L'usage d'ici ne donne pas de toit au nouveau couple : à lui d'en trouver un.";

export function phraseDuService(p: { nom: string; jours: number; faits: number }): string {
  const reste = p.jours - p.faits;
  return p.faits === 0 ? `Le personnage doit ${jours(p.jours)} de travail chez les parents ${deNom(p.nom)}. Chaque jour passé dans la ville compte.` : `Il reste ${jours(reste)} de service chez les parents ${deNom(p.nom)}.`;
}

export function phraseDeLaSuite(s: SuiteDeMaison): string {
  switch (s.sorte) {
    case "service_fini":
      return `Le service promis aux parents ${deNom(s.nom)} est fini : plus rien n'empêche les noces.`;
    case "demande":
      return s.toit.residence === "longhouse"
        ? `${s.toit.nom} et les siens attendent la part du personnage : ${formatCpFr(s.montantCp)} de ce qu'il a gagné dehors, ou trois jours de travail pour la maison.`
        : `La maison ${deNom(s.toit.nom)} demande un service au personnage : trois jours de travail, ou ${formatCpFr(s.montantCp)}.`;
    case "corvee_finie":
      return `Le personnage a fait sa part de travail dans ${chez(s.toit)}.`;
    case "manquement":
      return `Le personnage n'a pas fait sa part dans ${chez(s.toit)} : on le remarque à table, et on le dit.`;
    case "porte_fermee":
      return s.cause === "dette"
        ? `Une année a passé sans que la dette soit payée : ${chez(s.toit)} ferme sa porte au personnage.`
        : s.cause === "absence"
          ? `Le personnage est resté loin trop longtemps : ${chez(s.toit)} a donné sa place.`
          : `Trois fois le personnage a manqué à sa part : ${chez(s.toit)} lui ferme sa porte.`;
    case "enfant_arrive":
      return phraseDeLArrivee(s.enfant);
    case "dette_reclamee":
      return `La maison ${deNom(s.dette.nom)} réclame les ${formatCpFr(s.dette.resteCp)} que le personnage lui doit depuis un an.`;
    case "dette_rendue":
      return `${s.dette.cause === "reward" ? s.dette.nom : `La maison ${deNom(s.dette.nom)}`} verse ${formatCpFr(s.recuCp)} au personnage${s.finie ? " : plus rien ne lui est dû." : ", une part de ce qui lui est dû."}`;
  }
}

/** V4-351 — une récompense promise au-delà de ce qu'on pouvait payer. */
export const phraseDeLaPromesse = (nom: string, duCp: number): string => `${nom} n'a pas toute la somme et doit encore ${formatCpFr(duCp)} au personnage`;

export const phraseDeLaDettePayee = (d: Dette, payeCp: number, finie: boolean): string =>
  payeCp === 0
    ? `Le personnage voudrait payer sa dette à la maison ${deNom(d.nom)}, mais sa bourse est vide.`
    : finie
      ? `Le personnage verse ${formatCpFr(payeCp)} à la maison ${deNom(d.nom)} : la dette est éteinte.`
      : `Le personnage verse ${formatCpFr(payeCp)} à la maison ${deNom(d.nom)}. Il reste ${formatCpFr(d.resteCp - payeCp)} à payer.`;

export const phraseDeLaReponse = (t: Toit, p: { comment: "travailler" | "payer"; payeCp: number; assez: boolean }): string =>
  !p.assez
    ? `Le personnage n'a pas de quoi payer sa part à ${chez(t)} : il reste le travail.`
    : p.comment === "payer"
      ? `Le personnage paie sa part à ${chez(t)} : ${formatCpFr(p.payeCp)}.`
      : `Le personnage se met au travail pour ${chez(t)} : trois jours, sans quitter la ville.`;

/** Ce qui revient au personnage quand quelqu'un des siens meurt : la règle de la maison, jamais une faveur. */
export function phraseDeLHeritage(h: HeritageRecu, regle: Pick<Parente, "inheritance">, entre: number): string {
  const mort = `La mort a pris ${h.nom}.`;
  switch (h.droit) {
    case "all":
      return `${mort} La maison revient au personnage : ${formatCpFr(h.recuCp)}, et sa place à table.`;
    case "share":
      return `${mort} L'héritage se partage entre ${entre} : ${formatCpFr(h.recuCp)} reviennent au personnage.`;
    case "place":
      return `${mort} Ici, la maison ne se divise pas : le personnage y garde sa place tant qu'il y reste, et rien ne lui est compté.`;
    case "nothing":
      return `${mort} Ici, rien ne passe des parents aux enfants : tout reste au groupe.`;
    case "passed": {
      const a = regle.inheritance === "eldest" ? "à la première personne née" : regle.inheritance === "youngest" ? "à la dernière personne née" : regle.inheritance === "daughter" ? "aux filles" : "à quelqu'un d'autre";
      return `${mort} La maison va ${a} : le personnage ne reçoit rien. Il peut contester ce partage là où la maison se tient.`;
    }
  }
}

export const phraseDuVeuvage = (nom: string, garde: boolean): string =>
  garde ? `${nom} n'est plus : la maison garde sa place au personnage.` : `${nom} n'est plus. L'usage d'ici veut que le personnage retourne chez les siens : la maison lui ferme sa porte.`;

export const phraseDeLaContestation = (nom: string, gagne: number | null): string =>
  gagne === null ? `On a écouté le personnage contester l'héritage ${deNom(nom)}, et l'usage l'a emporté : rien ne change.` : `On donne raison au personnage sur l'héritage ${deNom(nom)} : une part égale lui revient, ${formatCpFr(gagne)}. La maison ne l'oubliera pas.`;

export function phraseDeLaProposition(p: Proposition, pj: string): string {
  if (p.genre === "carry" || p.genre === "give") return phraseDeLaSollicitation(p, pj);
  if (p.genre === "adoption") return `${p.nom}, qui n'a pas d'enfant, propose d'adopter ${pj}. Cela ouvre un nom, un toit et un héritage ; cela lie aussi : les querelles de cette maison deviendraient les siennes. Au personnage d'accepter ou de refuser.`;
  const echange = p.termes ? ` ${phraseDeLEchange(p.termes, { demande: p.nom, demandee: pj })}.` : "";
  return `${p.nom} demande ${pj} en mariage${p.seconde ? ", comme second conjoint" : ""}.${echange} Au personnage d'accepter ou de refuser ; un refus n'aura pas de suite.`;
}

export const phraseDuRefus = (p: Proposition): string => `Le personnage refuse la proposition ${deNom(p.nom)}. L'affaire en reste là, sans rancune.`;
export const phraseDeLAdoption = (nom: string, pj: string): string => `${nom} adopte ${pj} : ${pj} a désormais un nom de plus et une maison, avec ses droits et ses querelles.`;

/** Une ligne de « Ta maison », et les phrases qu'elle propose au champ « Que fais-tu ? ». */
export interface LigneDeMaison {
  sorte: "proposition" | "annonce" | "demande" | "dette" | "service" | "toit" | "conjoint" | "heritage" | "enfant";
  texte: string;
  gestes: { cle: "accepter" | "refuser" | "demander" | "celebrer" | "travailler" | "payer" | "rembourser" | "contester" | "nommer" | "renoncer"; phrase: string }[];
}

/** Ce que l'écran « Ta maison » montre : ce qui attend une réponse d'abord. `cityId` : là où se tient la scène. */
export function lignesDeLaMaison(m: MaisonDuPersonnage, p: { cityId: string | null; jour: number; noms: ReadonlyMap<string, string>; unions: readonly { avec: string; mariage: boolean }[] }): LigneDeMaison[] {
  const out: LigneDeMaison[] = [];
  for (const x of [...m.propositions].reverse()) {
    if (x.genre === "carry" || x.genre === "give") {
      const prix = x.accord?.prixCp ?? 0;
      const quoi = x.genre === "carry" ? "porter l'enfant" : "donner pour l'enfant";
      out.push({
        sorte: "proposition",
        texte: `${x.nom} te demande de ${quoi} de sa maison${prix > 0 ? `, contre ${formatCpFr(prix)} : la moitié à l'accord, le reste à l'arrivée de l'enfant` : ", par amitié"}.`,
        gestes: [{ cle: "accepter", phrase: `J'accepte de ${quoi} ${deNom(x.nom)}.` }, { cle: "refuser", phrase: `Je refuse de ${quoi} ${deNom(x.nom)}.` }],
      });
      continue;
    }
    const quoi = x.genre === "adoption" ? `l'adoption ${accoler("que ", x.nom)} me propose` : `l'union ${accoler("que ", x.nom)} me propose`;
    const echange = x.termes ? ` ${phraseVueDeToi(vuDeLAutre(x.termes), x.nom)}.` : "";
    out.push({
      sorte: "proposition",
      texte: x.genre === "adoption" ? `${x.nom} propose de t'adopter : un nom, un toit, un héritage, et les querelles de sa maison.` : `${x.nom} te demande en mariage${x.seconde ? ", comme second conjoint" : ""}.${echange}`,
      gestes: [{ cle: "accepter", phrase: `J'accepte ${quoi}.` }, { cle: "refuser", phrase: `Je refuse ${quoi}.` }],
    });
  }
  const nomDe = (id: string) => p.noms.get(id) ?? null;
  const promise = m.annonce ? p.unions.some((u) => u.avec === m.annonce!.avec) : false;
  const annoncee = m.annonce ? nomDe(m.annonce.avec) : null;
  if (m.annonce && annoncee) {
    const pret = m.service?.avec !== m.annonce.avec || m.service.faits >= m.service.jours;
    out.push({
      sorte: "annonce",
      texte: `${promise ? "Union promise" : "Une union possible"} avec ${annoncee}. ${phraseVueDeToi(m.annonce.termes, annoncee)}.`,
      gestes: promise ? (pret ? [{ cle: "celebrer", phrase: `${annoncee}, célébrons nos noces !` }] : []) : [{ cle: "demander", phrase: `${annoncee}, veux-tu m'épouser ?` }],
    });
  }
  if (m.service) out.push({ sorte: "service", texte: `Service chez les parents ${deNom(m.service.nom)} : ${m.service.faits} sur ${jours(m.service.jours)}. Chaque jour passé dans la ville compte.`, gestes: [] });
  for (const t of m.toits) {
    const d = t.demande;
    const ici = t.cityId === p.cityId;
    if (d) {
      out.push({
        sorte: "demande",
        texte: d.enCours ? `Tu travailles pour ${chez(t)} : ${d.faits} sur ${jours(d.jours)}.` : `${majuscule(chez(t))} attend ta part : ${jours(d.jours)} de travail, ou ${formatCpFr(d.montantCp)}.`,
        gestes: ici && !d.enCours ? [{ cle: "travailler", phrase: `Je travaille pour la maison ${deNom(t.nom)}.` }, { cle: "payer", phrase: `Je paie ma part à la maison ${deNom(t.nom)}.` }] : [],
      });
    }
    out.push({ sorte: "toit", texte: `Tu as ta place dans ${chez(t)}, au train de vie ${PALIER_LIBELLE_FR[t.palier]}. ${QUI_COMMANDE[t.authority]}.`, gestes: [] });
  }
  for (const d of m.dettes) out.push({ sorte: "dette", texte: d.due ? `Tu dois ${formatCpFr(d.resteCp)} à la maison ${deNom(d.nom)}.` : `${d.cause === "reward" ? d.nom : `La maison ${deNom(d.nom)}`} te doit ${formatCpFr(d.resteCp)}${d.cause === "reward" ? ", sur une récompense promise" : ""}.`, gestes: d.due ? [{ cle: "rembourser", phrase: `Je paie ma dette à la maison ${deNom(d.nom)}.` }] : [] });
  for (const u of p.unions) {
    const nom = nomDe(u.avec);
    if (nom && !(promise && u.avec === m.annonce?.avec)) out.push({ sorte: "conjoint", texte: u.mariage ? `Mariage avec ${nom}.` : `Vie commune avec ${nom}.`, gestes: [] });
  }
  out.push(...lignesDesEnfants(m.enfants ?? [], p.jour));
  for (const h of m.heritages) {
    const recu = h.recuCp > 0 ? `${formatCpFr(h.recuCp)} reçus` : h.droit === "place" ? "ta place dans la maison" : "rien ne t'est revenu";
    out.push({ sorte: "heritage", texte: `Héritage ${deNom(h.nom)} : ${recu}.`, gestes: h.cityId === p.cityId && !h.conteste && (h.droit === "passed" || h.droit === "share") ? [{ cle: "contester", phrase: `Je conteste l'héritage ${deNom(h.nom)}.` }] : [] });
  }
  return out;
}
