import { SeededRng } from "../dice/rng";
import { normaliser } from "../nature/lexique";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe, pente, pression, psycheCalculee, DANS_LE_BESOIN, ligneRouge, type PsycheDeCondition } from "../worldgen/condition";
import type { VieSuivie } from "../worldgen/filDeVieEtat";
import type { Regime } from "../worldgen/regimeAxes";
import { deriveSeed } from "../worldgen/seed";
import { somme, type CompteDeSaison } from "./comptes";
import { candidat, vieDEmploye } from "./employer";
import type { CauseDeDetournement, Consigne, Delegue, Fonction, FonctionTenue, GenreDeFonction } from "./fonction";

/**
 * V4-297 (`specs/societes.md` §12.8) — confier une fonction. Ce que la chose
 * rapporte vient de sa propre règle ; ici, ce qu'en fait la personne : bien ou
 * mal gérer, prendre dans la caisse, se l'approprier. Une même règle pour
 * l'intendant du personnage et celui d'un seigneur PNJ. Les nombres sont des
 * choix maison (§12.17). Module PUR.
 */

const DEPART = 50;
/** §12.8 et §11.7, sur 100. */
export const SEUILS = { gere: 60, prend: 30, usurpe: 15 } as const;
/** L'occasion : personne n'est passé depuis deux saisons. L'audace : depuis un an. */
const ABSENCE_QUI_TENTE = 2;
const ABSENCE_QUI_DONNE = 4;
/** Le dixième de ce qui rentre : ce que garde, à découvert, qui gère pour un autre. */
export const PART_DE_QUI_GERE = 0.1;
/** Un dixième à un tiers manque (§12.8). */
const PREND = { min: 0.1, max: 1 / 3 } as const;

export const CONDUITES = ["well", "fair", "badly", "skims", "seizes"] as const;
export type Conduite = (typeof CONDUITES)[number];

/** Ce que la consigne change aux recettes et aux coûts, selon la main. */
const DE_LA_CONSIGNE: Readonly<Record<Consigne, Readonly<Record<"tient" | "depasse", readonly [number, number]>>>> = {
  hold: { tient: [1, 1], depasse: [1, 1] },
  grow: { tient: [1.15, 1.05], depasse: [0.85, 1.2] },
  save: { tient: [0.95, 0.8], depasse: [0.9, 0.9] },
};
const DE_LA_CONDUITE: Readonly<Record<Conduite, number>> = { well: 1.05, fair: 1, badly: 0.8, skims: 1, seizes: 0 };

/** La consigne passe ses moyens : étendre demande un talent haut. */
const depasse = (d: Pick<Delegue, "talent" | "consigne">): boolean => d.consigne === "grow" && d.talent !== "high";

/** Ce que la consigne fait des recettes et des dépenses, entre ces mains-là. */
export const partsDeLaConsigne = (d: Pick<Delegue, "talent" | "consigne">): readonly [number, number] => DE_LA_CONSIGNE[d.consigne][depasse(d) || d.talent === "low" ? "depasse" : "tient"];

/** Sa fiche, lue une fois : sans fiche, des convictions calculées de sa graine. */
export function delegueDe(p: { id?: string; nom: string; seed: number; talent: Delegue["talent"]; consigne: Consigne; saison: number; amitie: number | null; psyche?: PsycheDeCondition }): Delegue {
  const psyche = p.psyche ?? psycheCalculee(p.seed);
  // L'argent avant l'honneur, ou soi avant les autres : un tiers des gens environ. Elle s'attache moins.
  const tente = (psyche.valeurs.wealth_honor ?? 0) <= -40 || (psyche.poles.altruism_selfishness ?? 0) <= -40;
  return {
    ...(p.id === undefined ? {} : { id: p.id }), nom: p.nom, seed: p.seed, talent: p.talent, consigne: p.consigne, depuis: p.saison,
    loyaute: Math.max(0, Math.min(100, Math.round(DEPART + (p.amitie ?? 0) / 4 - (tente ? 10 : 0)))),
    tente,
    jamais: ligneRouge(psyche.lignes, "steal"),
    ambition: new SeededRng(deriveSeed(p.seed, "ambition")).nextInt(3) === 0,
  };
}

interface Tentation {
  gene: boolean;
  absence: number;
}
/** Ce que fait la personne cette saison-là (la table du §12.8, de la pire conduite à la meilleure). */
export function conduiteDe(d: Pick<Delegue, "loyaute" | "talent" | "consigne" | "tente" | "jamais" | "ambition">, t: Tentation): Conduite {
  if (d.loyaute < SEUILS.usurpe && d.ambition && !d.jamais && t.absence >= ABSENCE_QUI_DONNE) return "seizes";
  if (d.loyaute < SEUILS.prend && !d.jamais && (t.gene || d.tente) && t.absence >= ABSENCE_QUI_TENTE) return "skims";
  if (d.talent === "low" || depasse(d)) return "badly";
  return d.loyaute > SEUILS.gere || d.talent === "high" ? "well" : "fair";
}

/** Ce que la saison fait à sa loyauté : l'absence l'use, l'amitié la tient, l'appât la ronge ; épargner sur tout lasse. */
const lasse = (d: Delegue, p: { absence: number; amitie: number; paye: boolean }): number =>
  (p.absence === 0 ? 3 : -2) + (p.amitie / 100) * 6 - (d.tente ? 4 : 0) - (d.consigne === "save" ? 2 : 0) - (p.paye ? 0 : 10);

/** Ce qu'on peut attendre d'elle : sa consigne, et ce que son talent en fait. Sa loyauté ne se lit pas : on la suppose ordinaire. */
export function rapportAttendu(d: Pick<Delegue, "talent" | "consigne">): readonly [number, number] {
  const [r, m] = partsDeLaConsigne(d);
  const conduite = conduiteDe({ ...d, loyaute: SEUILS.gere, tente: false, jamais: true, ambition: false }, { gene: false, absence: 0 });
  return [r * DE_LA_CONDUITE[conduite], m];
}

export interface PourConfier {
  page: SettlementBlockData;
  graine: number;
  /** La première saison comptée. */
  premiere: number;
  amitie: number;
  vie: VieSuivie | undefined;
  /** Combien de saisons le personnage n'était pas passé, avant la première. */
  absence?: number;
}
export interface SuiteDUneDelegation {
  /** `null` : elle n'est plus là pour gérer (morte, partie, en prison). */
  delegue: Delegue | null;
  conduites: Conduite[];
  /** Ce qui s'ajoute au solde de la fonction : le jeu de la consigne et de la main, moins sa part et ce qu'elle prend. */
  ajustementCp: number;
  partCp: number;
  /** Secret : jamais dit au personnage tant qu'il n'a pas vérifié. */
  prisCp: number;
  /** La saison où elle se l'est appropriée. */
  usurpeeEn: number | null;
  partie: "death" | "gone" | "prison" | null;
}

/** Ce que la personne fait des saisons passées, d'après leurs comptes. */
export function saisonsConfiees(d: Delegue, comptes: readonly CompteDeSaison[], p: PourConfier): SuiteDUneDelegation {
  const out: SuiteDUneDelegation = { delegue: d, conduites: [], ajustementCp: 0, partCp: 0, prisCp: 0, usurpeeEn: null, partie: null };
  const vie = vieDEmploye(p.vie);
  if (vie && vie !== "illness") return { ...out, delegue: null, partie: vie };
  const c = conditionDe({ seed: d.seed, archetype: null }, p.page);
  const psyche = psycheCalculee(d.seed);
  const gene = pression(c) >= DANS_LE_BESOIN || pente(c, psyche, "steal");
  let ici = d;
  for (const [k, compte] of comptes.entries()) {
    const absence = (p.absence ?? 0) + k;
    const conduite = conduiteDe(ici, { gene, absence });
    out.conduites.push(conduite);
    if (conduite === "seizes") return { ...out, delegue: ici, usurpeeEn: p.premiere + k };
    const recettes = somme(compte.recettes);
    const couts = somme(compte.couts);
    const [r, m] = partsDeLaConsigne(ici);
    const rentre = Math.round(recettes * r * DE_LA_CONDUITE[conduite]);
    const part = Math.round(Math.max(0, rentre) * PART_DE_QUI_GERE);
    const u = (deriveSeed(p.graine, "caisse", d.seed, p.premiere + k) % 10_000) / 10_000;
    const pris = conduite === "skims" ? Math.round(rentre * (PREND.min + (PREND.max - PREND.min) * u)) : 0;
    out.ajustementCp += rentre - recettes - (Math.round(couts * m) - couts) - part - pris;
    out.partCp += part;
    out.prisCp += pris;
    if (pris > 0) {
      const cause: CauseDeDetournement = gene ? "need" : ici.consigne === "save" ? "low_pay" : "greed";
      ici = { ...ici, pris: { cp: (ici.pris?.cp ?? 0) + pris, saisons: (ici.pris?.saisons ?? 0) + 1, cause: ici.pris?.cause ?? cause } };
      delete ici.su;
    }
    ici = { ...ici, loyaute: Math.max(0, Math.min(100, Math.round(ici.loyaute + lasse(ici, { absence, amitie: p.amitie, paye: compte.soldeCp >= 0 })))) };
  }
  return { ...out, delegue: ici };
}

/** L'intendant d'un seigneur PNJ, à une saison donnée : rien n'est gardé, ses trois dernières années se rejouent, le seigneur au loin ou non. */
const SAISONS_REJOUEES = 12;
/** Six ans, puis quelqu'un d'autre. */
export const SAISONS_D_UN_INTENDANT = 2 * SAISONS_REJOUEES;
export function intendantDUnPnj(f: Fonction, p: { saison: number; page: SettlementBlockData; graine: number; loin: boolean; nom: (graine: number) => string; compte: (saison: number) => CompteDeSaison }): SuiteDUneDelegation {
  const seed = deriveSeed(p.graine, "intendant", f.id, Math.floor(p.saison / SAISONS_D_UN_INTENDANT));
  const premiere = p.saison - SAISONS_REJOUEES;
  const comptes = Array.from({ length: SAISONS_REJOUEES }, (_, k) => p.compte(premiere + k));
  const d = delegueDe({ nom: p.nom(seed), seed, talent: candidat(seed, "usual").talent, consigne: "hold", saison: premiere, amitie: null });
  if (p.loin) return saisonsConfiees(d, comptes, { page: p.page, graine: p.graine, premiere, amitie: 0, vie: undefined });
  // Le seigneur est là : chaque saison se compte sous ses yeux.
  return comptes.reduce<SuiteDUneDelegation>((s, c, k) => {
    const r = saisonsConfiees(s.delegue!, [c], { page: p.page, graine: p.graine, premiere: premiere + k, amitie: 0, vie: undefined });
    return { ...r, conduites: [...s.conduites, ...r.conduites], ajustementCp: s.ajustementCp + r.ajustementCp, partCp: s.partCp + r.partCp, prisCp: s.prisCp + r.prisCp };
  }, { delegue: d, conduites: [], ajustementCp: 0, partCp: 0, prisCp: 0, usurpeeEn: null, partie: null });
}

// ——— Vérifier (un détournement laisse toujours une trace) ————————————————————————————

/** Le DD d'Investigation : une main sûre cache mieux ; ce qui dure se voit. */
export const ddDesLivres = (d: Pick<Delegue, "talent" | "pris">): number => Math.max(8, { low: 10, fair: 13, high: 16 }[d.talent] - Math.min(4, Math.max(0, (d.pris?.saisons ?? 1) - 1)));
/** Un second regard, payé, ne se trompe pas : cinq journées de métier. */
export const JOURS_DU_SECOND_REGARD = 5;
/** Ce qui se retrouve chez qui a pris : la moitié, le reste est dépensé. */
export const RETROUVE = 0.5;

// ——— Sans personne ————————————————————————————————————————————————————————————————

export type Declin = "closed" | "elected" | "vacant" | "crisis";
/** Ce que devient, sans personne pour la tenir, une fonction qu'on a laissée (§12.8) ; `null` : elle attend encore. Un bien suit le §12.3, une équipe ses gages. */
const ATTEND: Readonly<Partial<Record<GenreDeFonction, { saisons: number; devient: Declin }>>> = {
  keeper: { saisons: 1, devient: "closed" }, company: { saisons: 2, devient: "elected" }, master: { saisons: 2, devient: "elected" },
  lord: { saisons: 4, devient: "vacant" }, ruler: { saisons: 1, devient: "crisis" },
};
export function declinSansPersonne(f: Pick<Fonction, "genre">, saisonsSeule: number, selection: Regime["selection"]): Declin | null {
  // Une charge que l'on brigue ne reste pas vide une saison ; achetée, elle attend un an.
  const regle = f.genre === "office" ? { saisons: selection === "purchase" ? 4 : 1, devient: "vacant" as const } : ATTEND[f.genre];
  return regle && saisonsSeule > regle.saisons ? regle.devient : null;
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————————

const LIEUX: readonly (readonly [RegExp, (t: FonctionTenue) => boolean])[] = [
  [/\b(?:gens|equipe|ouvriers?|employes?)\b/, (t) => t.employes !== undefined],
  [/\b(?:commerce|atelier|forge|menuiserie|tissage|brasserie|boulangerie|bijouterie|apothicairerie|epicerie|taverne|auberge)\b/, (t) => t.fonction.genre === "keeper"],
  [/\b(?:echoppe|boutique)\b/, (t) => t.fonction.genre === "keeper" || t.fonction.objet === "shop"],
  [/\bmaison\b/, (t) => t.fonction.objet === "house" || t.fonction.genre === "household"],
  [/\b(?:terres?|champs?|ferme)\b/, (t) => t.fonction.objet === "land"],
  [/\b(?:navire|bateau|voilier)\b/, (t) => t.fonction.objet === "ship"],
  [/\b(?:troupeau|betes)\b/, (t) => t.fonction.objet === "herd"],
  [/\bparts\b/, (t) => t.fonction.objet === "shares"],
  [/\b(?:compagnie|bande)\b/, (t) => t.fonction.genre === "company"],
  [/\b(?:guilde|temple|ecole|comptoir|refuge|corps)\b/, (t) => t.fonction.genre === "master"],
  [/\bcharge\b/, (t) => t.fonction.genre === "office"],
  [/\b(?:fief|domaine)\b/, (t) => t.fonction.genre === "lord"],
  [/\b(?:trone|royaume|regence|etat|couronne)\b/, (t) => t.fonction.genre === "ruler"],
];
const DIT = {
  reclamer: /\breclam\w*\b.{0,40}\b(?:manque|livres|vole|pris)\b/,
  expertiser: /\b(?:pa(?:ie|ye)r?|fais)\b.{0,30}\b(?:verifi\w*|examin\w*)\b.{0,20}\b(?:livres|comptes)\b/,
  verifier: /\b(?:verifi\w*|examin\w*|epluch\w*|controle\w*)\b.{0,20}\b(?:livres|comptes)\b/,
  plaider: /\breclam\w*\b.{0,40}\b(?:devant|en) (?:la )?(?:justice|cour|juges?)\b/,
  retirer: /\breprend(?:s|re|ons)\b.{0,6}\b(?:en main|la (?:gestion|conduite|tete) de)\b/,
  confier: /\bconfi(?:e|er|ons|erai)\b/,
} as const;
export type GesteDeDelegation = keyof typeof DIT;
export interface ParoleDeDelegation {
  geste: GesteDeDelegation;
  consigne: Consigne;
  vise: (t: FonctionTenue) => boolean;
}
/** Ce que cette phrase veut dire d'une fonction confiée ; `null` : rien. Il faut nommer ce que l'on confie : un secret ou un enfant se confie aussi. */
export function paroleDeDelegation(texte: string): ParoleDeDelegation | null {
  const t = normaliser(texte);
  if (!/\b(?:je|j'|nous)/.test(t)) return null;
  const geste = (Object.keys(DIT) as GesteDeDelegation[]).find((g) => DIT[g].test(t));
  const lieu = LIEUX.find(([mot]) => new RegExp(String.raw`\b(?:ma|mon|mes|notre|nos)\s+(?:\w+\s+)?${mot.source}`).test(t));
  if (!geste || !lieu) return null;
  const consigne: Consigne = /\b(?:etendre|etende|agrandi\w*|developp\w*|grandir)\b/.test(t) ? "grow" : /\b(?:epargn\w*|economis\w*)\b/.test(t) ? "save" : "hold";
  return { geste, consigne, vise: lieu[1] };
}
