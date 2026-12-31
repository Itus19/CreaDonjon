import { somme } from "@/src/core/fonctions/comptes";
import type { Commerce, MetierDeCommerce, PrixDeCommerce } from "@/src/core/fonctions/fonction";
import { METIERS, type FaitDuVoisin, type GesteDeCommerce, type Panne, type SuiteDUnCommerce } from "@/src/core/fonctions/tenir";
import type { DenreeAuMarche } from "@/src/core/economie/prix";
import { raisonDePrixFr } from "./denreesFr";
import { formatCpFr } from "./fr";

/** V4-295 (`specs/societes.md` §12.2, §12.9) — le commerce du personnage, en mots : ce que le moteur a décidé, et les phrases que l'écran propose. */

export const NOM_DU_METIER: Readonly<Record<MetierDeCommerce, string>> = {
  forge: "forge", carpentry: "menuiserie", weaving: "tissage", brewery: "brasserie", bakery: "boulangerie", jewelry: "bijouterie", apothecary: "apothicairerie", grocery: "épicerie", tavern: "taverne",
};
const NOM = NOM_DU_METIER;
const UN = (m: MetierDeCommerce) => `${m === "weaving" ? "un" : "une"} ${NOM[m]}`;
const LE = (m: MetierDeCommerce) => (/^[aeiouyé]/.test(NOM[m]) ? `L'${NOM[m]}` : `${m === "weaving" ? "Le" : "La"} ${NOM[m]}`);
const PRIX: Readonly<Record<PrixDeCommerce, string>> = { low: "plus bas que l'usage", usual: "d'usage", high: "plus hauts que l'usage" };
const RESERVES: Readonly<Record<string, string>> = { lean: "maigres", usual: "ordinaires", full: "pleines" };
const TIENT: Readonly<Record<Commerce["talent"], string>> = { low: "Le personnage n'en maîtrise pas l'outil : il y travaillera lentement", fair: "Le personnage en connaît l'ouvrage", high: "Le personnage en maîtrise l'outil" };

/** Pourquoi l'ouvrage s'arrête, avec ce que tout le marché répète (V4-289). */
function phraseDeLaPanne(panne: Panne, m: MetierDeCommerce, d: DenreeAuMarche | undefined): string {
  if (panne === "interdit") return "L'ouvrage est arrêté : la loi interdit la vente de la matière.";
  return `L'ouvrage est arrêté, faute de matière${d?.raison ? ` : ${raisonDePrixFr(METIERS[m].matiere, d.raison, d.coupure)}` : ""}.`;
}
const DU_VOISIN: Readonly<Record<FaitDuVoisin["quoi"], (nom: string) => string>> = {
  baisse: (n) => `En face, ${n} baisse ses prix pour retenir sa clientèle.`,
  monte: (n) => `En face, ${n} monte ses prix.`,
  revient: (n) => `En face, ${n} revient aux prix d'usage.`,
  ferme: (n) => `En face, ${n} ferme : plus grand monde n'y venait.`,
  ouvre: (n) => `En face, ${n} reprend le commerce qui avait fermé.`,
};

/** Les saisons qui viennent de passer : produit, vendu, payé, resté ; puis ce qui s'est arrêté, et le voisin. */
export function phrasesDuCommerce(metier: MetierDeCommerce, r: SuiteDUnCommerce, matiere: DenreeAuMarche | undefined): string[] {
  const total = (de: (s: SuiteDUnCommerce["saisons"][number]) => number) => r.saisons.reduce((n, s) => n + de(s), 0);
  const ligne = (...quoi: string[]) => total((s) => somme(s.compte.couts.filter((l) => quoi.includes(l.quoi))));
  const paye = [
    { cp: ligne("supplies"), dit: "de matière" }, { cp: r.gagesCp, dit: "de gages" }, { cp: ligne("due_above"), dit: "au corps de métier" }, { cp: ligne("tax"), dit: "d'impôt" }, { cp: ligne("loss"), dit: "de pertes" },
  ].filter((x) => x.cp > 0).map((x) => `${formatCpFr(x.cp)} ${x.dit}`);
  const gate = total((s) => s.gateCp);
  const reste = r.saisons[r.saisons.length - 1]?.resteCp ?? 0;
  const incidents = new Set(r.saisons.flatMap((s) => s.compte.incidents));
  const saisons = r.saisons.length === 1 ? "la saison" : `${r.saisons.length} saisons`;
  const argent = r.bourseCp > 0 ? `Le personnage reçoit ${formatCpFr(r.bourseCp)}.` : r.bourseCp < 0 ? `Le personnage paie ${formatCpFr(-r.bourseCp)}.` : "Rien n'entre dans la bourse.";
  const du = (r.tenue?.duCp ?? 0) > 0 ? ` Restent dus ${formatCpFr(r.tenue!.duCp)}.` : "";
  const panne = r.saisons[r.saisons.length - 1]?.panne;
  return [
    `${LE(metier)}, ${saisons} : de l'ouvrage pour ${formatCpFr(total((s) => s.produitCp))}, des ventes pour ${formatCpFr(total((s) => somme(s.compte.recettes)))}${paye.length > 0 ? ` ; payé : ${paye.join(", ")}` : ""} ; en réserve : ${reste > 0 ? formatCpFr(reste) : "rien"}${gate > 0 ? `, et ${formatCpFr(gate)} perdus, faute de se garder` : ""}. ${argent}${du}`,
    ...(incidents.has("slow_season") ? ["La saison a été creuse."] : []),
    ...(incidents.has("theft") ? ["On a volé au commerce."] : []),
    ...(incidents.has("fire") ? ["Le feu a pris au commerce, et il a fallu réparer."] : []),
    ...(panne ? [phraseDeLaPanne(panne, metier, matiere)] : []),
    ...r.voisin.map((f) => DU_VOISIN[f.quoi](f.nom)),
  ];
}

export const COMMERCE_FR = {
  nom: LE,
  sansMurs: "Pour ouvrir un commerce, il faut une échoppe à soi, ici, qui ne soit pas louée.",
  unSeul: "Le personnage tient déjà un commerce ici.",
  aucun: "Le personnage ne tient pas de commerce ici.",
  tropCher: (m: MetierDeCommerce, cp: number) => `Installer ${UN(m)} coûte ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  outilsTropChers: (cp: number) => `De meilleurs outils coûtent ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  ouvre: (c: Commerce, cp: number) => `Le personnage ouvre ${UN(c.metier)} dans son échoppe : ${formatCpFr(cp)} d'installation. ${TIENT[c.talent]}. En face, ${c.voisin.nom} tient un commerce du même genre.`,
  sansMatiere: (m: MetierDeCommerce, panne: Panne, d: DenreeAuMarche | undefined) => `${phraseDeLaPanne(panne, m, d)} Rien n'est ouvert.`,
  ferme: (m: MetierDeCommerce, cp: number) => `Le personnage ferme : ${LE(m).toLowerCase()} n'est plus.${cp > 0 ? ` La réserve part à moitié prix : ${formatCpFr(cp)}.` : cp < 0 ? ` Ce qui restait dû est réglé : ${formatCpFr(-cp)}.` : ""}`,
  devantDesDettes: (cp: number) => `Avant de fermer, il faut régler ${formatCpFr(cp)} : la bourse n'y suffit pas.`,
  fermeSansMurs: (m: MetierDeCommerce) => `${LE(m)} ferme : le personnage n'a plus les murs.`,
  outils: (cp: number) => `Le personnage paie ${formatCpFr(cp)} de meilleurs outils : l'ouvrage ira plus vite.`,
  corps: "Le corps de métier fixe les prix : le personnage ne peut pas en changer.",
  prix: (p: string) => `Les prix de son commerce sont désormais ${PRIX[p as PrixDeCommerce]}.`,
  reserves: (r: string) => `Les réserves de son commerce seront ${RESERVES[r]}.`,
  dejaCela: "C'est déjà le cas.",
} as const;

export interface LigneDeCommerce {
  /** V4-299 : la fonction dont parle la ligne, si c'en est une ; elle va alors dans « Mes charges ». */
  id?: string;
  ville?: string;
  texte: string;
  gestes: { cle: GesteDeCommerce; libelle?: string; phrase: string }[];
}
export const PHRASE_DE_COMMERCE: Readonly<Record<Exclude<GesteDeCommerce, "ouvrir">, string>> = {
  baisser: "Je baisse les prix de mon commerce.", monter: "Je monte les prix de mon commerce.", usuel: "Je reviens aux prix d'usage dans mon commerce.",
  stocker: "Je fais plus de réserves dans mon commerce.", alleger: "Je fais moins de réserves dans mon commerce.", outiller: "J'achète de meilleurs outils pour mon commerce.", fermer: "Je ferme mon commerce.",
};
export const phraseDOuverture = (m: MetierDeCommerce): string => `J'ouvre ${UN(m)} dans mon échoppe.`;
export const texteAOuvrir = (cp: number): string => `Ton échoppe peut devenir un commerce, qui tourne même sans toi si quelqu'un y travaille. S'installer coûte ${formatCpFr(cp)}.`;
export const libelleDOuverture = (m: MetierDeCommerce, sien: boolean): string => `${NOM[m].charAt(0).toUpperCase()}${NOM[m].slice(1)}${sien ? " (ton métier)" : ""}`;
export function texteDuCommerce(c: Commerce, p: { mains: number; corps: boolean; prix: string; reserves: string; panne: Panne | null; matiere: DenreeAuMarche | undefined; duCp: number }): string {
  const v = c.voisin;
  return [
    `${LE(c.metier)}. ${p.mains === 0 ? "Personne d'autre que toi n'y travaille" : p.mains === 1 ? "Une personne y travaille avec toi" : `${p.mains} personnes y travaillent avec toi`}.`,
    `Prix ${p.corps ? "fixés par le corps de métier" : PRIX[p.prix as PrixDeCommerce]}, réserves ${RESERVES[p.reserves]}${c.reserveCp > 0 ? ` (${formatCpFr(c.reserveCp)} d'ouvrage)` : ""}.`,
    ...(p.panne ? [phraseDeLaPanne(p.panne, c.metier, p.matiere)] : []),
    v.ferme === undefined ? `En face, ${v.nom} vend aux prix ${PRIX[v.prix]}.` : "En face, l'échoppe est fermée.",
    ...(p.duCp > 0 ? [`Tu dois encore ${formatCpFr(p.duCp)}.`] : []),
  ].join(" ");
}
