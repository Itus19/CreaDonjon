import type { BienEnVente, GesteDeBien, Locataire, Marche, Perte } from "@/src/core/fonctions/posseder";
import type { GesteDeTroupeau } from "@/src/core/fonctions/elever";
import type { CauseDImpaye, Fonction, FonctionTenue } from "@/src/core/fonctions/fonction";
import type { Exigence } from "@/src/core/fonctions/ville";
import { formatCpFr } from "./fr";
import { quartierFr } from "./logementFr";

/** V4-294 (`specs/societes.md` §12.3) — les biens du personnage, en mots : ce que le moteur a décidé, et les phrases que l'écran propose. */

const NOM: Readonly<Record<string, { un: string; mon: string; le: string }>> = {
  house: { un: "une maison", mon: "ma maison", le: "la maison" }, shop: { un: "une échoppe", mon: "mon échoppe", le: "l'échoppe" }, land: { un: "une terre", mon: "ma terre", le: "la terre" },
  ship: { un: "un navire", mon: "mon navire", le: "le navire" }, shares: { un: "des parts de la compagnie", mon: "mes parts", le: "les parts de la compagnie" }, herd: { un: "un troupeau", mon: "mon troupeau", le: "le troupeau" },
};
const mots = (objet: string) => NOM[objet] ?? { un: "un bien", mon: "mon bien", le: "le bien" };
const deMurs = (objet: string) => objet === "house" || objet === "shop";
const ou = (f: Pick<Fonction, "objet" | "quartier">) => (deMurs(f.objet) ? ` dans ${quartierFr(f.quartier)}` : "");
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Le nom gardé avec le bien : celui de ses comptes. */
export const nomDuBien = (f: Pick<Fonction, "objet" | "quartier">): string => maj(`${mots(f.objet).le}${ou(f)}`);

const leBien = (f: Pick<Fonction, "objet" | "quartier">): string => `${mots(f.objet).le}${ou(f)}`;

const CAUSE: Readonly<Record<CauseDImpaye, string>> = {
  famine: "la disette prend tout ce qui se gagne", epidemic: "la maladie est passée dans la maison", war: "la guerre a tout arrêté", rent_too_high: "le loyer est trop haut pour ce qui se gagne là",
  no_work: "il n'y a plus de travail", poverty: "ce qui se gagne ne suffit pas à vivre", debt: "une autre dette passe avant", bad_year: "la saison a été mauvaise",
};
const PERTE: Readonly<Record<Perte, string>> = {
  seized: "un an sans rien payer : le bien est saisi et vendu de force", confiscated: "ceux qui tiennent la ville l'ont confisqué", enclosed: "la terre a été enclose au profit d'un plus grand domaine", burnt: "le feu a tout emporté",
};
export const phraseDeLaPerte = (f: Fonction, p: Perte): string => `Le personnage perd ${leBien(f)} : ${PERTE[p]}.`;
export const phraseDeLImpaye = (qui: Locataire, cp: number, cause: CauseDImpaye): string => `${maj(qui.nom)} n'a pas payé (${formatCpFr(cp)}) : ${CAUSE[cause]}.`;
export const phraseDuRendu = (qui: Locataire, cp: number): string => `${maj(qui.nom)} a rendu les loyers en retard, ${formatCpFr(cp)}.`;
export const phraseDOccupation = (f: Fonction): string => `Personne n'y venait plus : des gens se sont installés dans ${leBien(f)}.`;
export const phraseDeSaisie = (f: Fonction, cp: number): string => `La dette n'est pas couverte : on prend ${leBien(f)} et on la rembourse sur la vente, ${formatCpFr(cp)}.`;

export const LOCATAIRE_SANS_NOM = "la famille qui loue";

const LOYER: Readonly<Record<string, string>> = { low: "plus bas que l'usage", usual: "au prix d'usage", high: "plus haut que l'usage" };
const ENTRETIEN: Readonly<Record<string, string>> = { none: "n'est plus entretenu", usual: "est entretenu comme il se doit", good: "est entretenu avec soin" };

export const BIENS_FR = {
  achete: (f: Fonction, cp: number) => `Le personnage achète ${mots(f.objet).un}${ou(f)}, ${formatCpFr(cp)}.`,
  tropCher: (f: Fonction, cp: number) => `Le personnage n'a pas ${formatCpFr(cp)}, le prix demandé pour ${mots(f.objet).un}${ou(f)} : rien n'est conclu.`,
  rienAVendre: (objet: BienEnVente) => `Personne ne vend ${mots(objet).un} ici.`,
  deja: (f: Fonction) => `Le personnage a déjà ${mots(f.objet).un}${ou(f)}.`,
  trop: "Le personnage tient déjà tout ce qu'une personne peut tenir : rien n'est conclu.",
  vendu: (f: Fonction, cp: number, a?: string) => `Le personnage vend ${leBien(f)}${a ? ` à ${a}` : ""}, ${formatCpFr(cp)}.`,
  loue: (f: Fonction, qui: string) => `${maj(qui)} loue désormais ${leBien(f)}.`,
  personne: "Personne ne prend de bail en ce moment : la ville a d'autres soucis.",
  refuse: (qui: string, pourquoi: "chez_soi" | "trop_pauvre") => (pourquoi === "chez_soi" ? `${qui} a déjà sa maison, et décline.` : `${qui} n'a pas de quoi payer ce loyer.`),
  dejaLoue: "Quelqu'un loue déjà ce bien.",
  seLoue: "Ce bien ne se loue pas : il a déjà ses gens.",
  repris: (f: Fonction) => `Le personnage reprend ${leBien(f)} : la location s'arrête, et ce qui était dû est perdu.`,
  occupe: "Des gens s'y sont installés : il faut d'abord les faire partir.",
  loyer: (f: Fonction, cran: string) => `Le loyer demandé pour ${leBien(f)} est désormais ${LOYER[cran]}.`,
  entretien: (f: Fonction, cran: string) => `Désormais, ce bien ${ENTRETIEN[cran]} : ${leBien(f)}.`,
  dejaCela: "C'est déjà le cas.",
  marche: (m: Marche, qui: string, recuCp: number) => (m === "forgive" ? `Le personnage remet sa dette à ${qui}.` : m === "seize" ? `Les meubles de ${qui} sont saisis et vendus, ${formatCpFr(recuCp)} : c'est la moitié de ce qui était dû.` : `Le personnage met dehors ${qui}.`),
  rienDu: "Personne ne doit de loyer là.",
  lequel: "Le personnage a plusieurs biens de ce genre ici : lequel ? Il faut dire le quartier.",
  aucun: "Le personnage ne possède rien de tel ici.",
  dejaLouee: "Cette maison est déjà au personnage, mais quelqu'un y vit : il faut d'abord la reprendre.",
  heritage: (noms: readonly string[]) => `Lui reviennent : ${noms.join(" ; ")}.`,
  pasHerite: (n: number) => (n === 1 ? "La coutume du lieu donne un bien à quelqu'un d'autre de la famille, ou à la communauté." : `La coutume du lieu donne ${n} biens à d'autres de la famille, ou à la communauté.`),
} as const;

/** Pourquoi la loi du lieu refuse la vente (§12.12). */
export function refusDeLaLoi(e: Exigence): string {
  switch (e.quoi) {
    case "rang":
      return e.rang === "ours" ? "Ici, la terre ne se vend qu'aux gens de la cité : rien n'est conclu." : "Ici, on ne vend de murs qu'à qui habite la ville depuis une saison : rien n'est conclu.";
    case "ne_se_vend_pas":
      return "Ici, les murs ne se vendent pas : rien n'est conclu.";
    case "metier":
      return "Ici, le métier est fermé : il faut d'abord y être reçu. Rien n'est conclu.";
    case "droit":
      if (e.droit === "trade") return "Ici, la loi ne laisse pas le personnage tenir d'affaire : rien n'est conclu.";
      return "La loi du lieu ne laisse pas le personnage posséder ici : rien n'est conclu.";
    default:
      return "La loi du lieu ne laisse pas le personnage posséder ici : rien n'est conclu.";
  }
}


export const LES_OCCUPANTS = "les gens qui s'y étaient installés";

// ——— L'écran « Ce que tu possèdes » ——————————————————————————————————————————————

export type CleDeGesteDeBien = GesteDeBien | "acheter";
export interface LigneDeBien {
  /** V4-299 : la fonction dont parle la ligne, si c'en est une ; elle va alors dans « Mes charges ». */
  id?: string;
  ville?: string;
  texte: string;
  gestes: { cle: CleDeGesteDeBien | GesteDeTroupeau; phrase: string }[];
}

const lieuDit = (f: Pick<Fonction, "objet" | "quartier">) => (deMurs(f.objet) ? `, ${quartierFr(f.quartier).replace(/^(?:le|les) /, "")}` : "");
/** La phrase que l'écran propose, et que le tour comprend (`paroleDeBien`). */
export function phraseDuGeste(geste: CleDeGesteDeBien, f: Pick<Fonction, "objet" | "quartier">, occupee = false): string {
  const { un, mon } = mots(f.objet);
  const dire: Readonly<Record<CleDeGesteDeBien, string>> = {
    acheter: `J'achète ${f.objet === "shares" ? "des parts" : un}${f.objet === "house" ? " pour la louer" : ""}`,
    vendre: `Je vends ${mon}`, louer: `Je loue ${mon}`, reprendre: `Je reprends ${mon}`,
    monter: `Je monte le loyer de ${mon}`, baisser: `Je baisse le loyer de ${mon}`, usuel: `Je demande un loyer au prix d'usage pour ${mon}`,
    soigner: `J'entretiens mieux ${mon}`, negliger: `J'arrête d'entretenir ${mon}`,
    forgive: `J'efface la dette de qui loue ${mon}`, seize: `Je saisis les meubles de qui loue ${mon}`, evict: `Je mets dehors qui ${occupee ? "occupe" : "loue"} ${mon}`,
  };
  return `${dire[geste]}${lieuDit(f)}.`;
}

/** Une ligne par bien : ce qu'on en fait, qui y est, ce qui est dû. */
export function texteDuBien(t: FonctionTenue, use: string): string {
  const { fonction: f, locataire: l } = t;
  const etat = !deMurs(f.objet) ? "" : t.occupee ? " : des gens s'y sont installés" : use === "live" ? (f.objet === "shop" ? " : ton commerce y est" : " : tu y loges") : use === "empty" ? " : vide" : l ? ` : ${l.nom} la loue` : " : en location";
  const doit = l && l.duCp > 0 ? ` et doit ${formatCpFr(l.duCp)}${l.cause ? ` (${CAUSE[l.cause]})` : ""}` : "";
  const du = t.duCp > 0 ? `. Restent à payer dessus ${formatCpFr(t.duCp)}, sans quoi le bien sera saisi` : "";
  const offre = t.offre ? ` On t'en offre ${formatCpFr(t.offre.cp)} : l'offre vient de ${t.offre.nom}.` : "";
  return `${nomDuBien(f)}${etat}${doit}${du}.${offre}`;
}
export const texteAVendre = (f: Fonction, cp: number): string => `À vendre ici : ${mots(f.objet).un}${ou(f)}, ${formatCpFr(cp)}.`;
