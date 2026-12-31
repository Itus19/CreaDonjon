import type { GenreDeToit } from "../economie/logement";
import type { WardKind } from "../worldgen/ville/quartiers";
import { idDeFait, VILLES_D_UNE_FONDATION, type FaitQuiPese } from "../worldgen/history/sim/faits";
import type { OccupantPlaceType } from "../worldgen/occupants";
import type { GenreDeSiege } from "../worldgen/sieges";
import { CAISSES, compteDeSaison, graineDeSaison, type CompteDeSaison, type Talent } from "./comptes";
import { FONCTIONS_MAX, SAISONS_PAR_AN, zFonction, type Fonction, type FonctionTenue, type GenreDeFonction, type Objet } from "./fonction";
import type { VilleDesFonctions } from "./ville";

/**
 * V4-293 (`specs/societes.md` §12.2, §12.13) — qui tient quoi. Pour un PNJ,
 * cela se **déduit** du lieu qu'il tient, de son toit et de son siège : rien
 * n'est gardé. Pour le personnage, ce qu'il tient se garde avec la partie, et
 * les saisons passées se comptent quand il est là. Module PUR.
 */

// ——— Un PNJ : cela se déduit ——————————————————————————————————————————————————————

export interface PnjQuiTient {
  id: string;
  cityId: string;
  quartier: WardKind;
  /** Le lieu dont il est responsable (l'aubergiste, le maître d'atelier). */
  lieu?: { id: string; type: OccupantPlaceType; nom: string };
  toit?: GenreDeToit | null;
  siege?: { genre: GenreDeSiege; id: string; nom: string; gens: number };
}

const DU_LIEU: Partial<Record<OccupantPlaceType, { genre: GenreDeFonction; objet: Objet; gens: number }>> = {
  inn: { genre: "keeper", objet: "inn", gens: 1 },
  tavern: { genre: "keeper", objet: "inn", gens: 1 },
  bathhouse: { genre: "keeper", objet: "inn", gens: 1 },
  brothel: { genre: "keeper", objet: "inn", gens: 1 },
  gambling_house: { genre: "keeper", objet: "inn", gens: 1 },
  smoking_den: { genre: "keeper", objet: "inn", gens: 1 },
  workshop: { genre: "keeper", objet: "workshop", gens: 1 },
  market: { genre: "keeper", objet: "store", gens: 1 },
  temple: { genre: "master", objet: "temple", gens: 10 },
  barracks: { genre: "office", objet: "guard", gens: 0 },
};

/** L'héritier attend : il ne tient rien encore. */
const DU_SIEGE: Readonly<Record<GenreDeSiege, { genre: GenreDeFonction; objet: Objet } | null>> = {
  throne: { genre: "ruler", objet: "state" },
  heir: null,
  band: { genre: "company", objet: "band" },
  faith: { genre: "master", objet: "temple" },
  house: { genre: "household", objet: "home" },
  institution: { genre: "master", objet: "guild" },
  body: { genre: "master", objet: "guild" },
  command: { genre: "office", objet: "guard" },
};

/** L'identifiant vient de la chose : qui la reprend tient la même fonction, avec la même graine. */
export const idDeFonction = (genre: GenreDeFonction, chose: string): string => `${genre}:${chose}`.slice(0, 160);

/** Ce que tient un PNJ, lu sur ce que le monde sait déjà de lui. */
export function fonctionsDUnPnj(p: PnjQuiTient): Fonction[] {
  const commun = { cityId: p.cityId, quartier: p.quartier, decisions: {} };
  const out: Fonction[] = [];
  const s = p.siege && DU_SIEGE[p.siege.genre];
  if (p.siege && s) out.push({ ...commun, ...s, id: idDeFonction(s.genre, p.siege.id), nom: p.siege.nom, gens: p.siege.gens });
  const l = p.lieu && DU_LIEU[p.lieu.type];
  if (p.lieu && l) out.push({ ...commun, ...l, id: idDeFonction(l.genre, p.lieu.id), nom: p.lieu.nom });
  if (p.toit === "own") out.push({ ...commun, genre: "owner", objet: "house", id: idDeFonction("owner", `toit:${p.id}`), nom: "Sa maison", gens: 0, decisions: { use: "live" } });
  return out;
}

// ——— Le personnage : cela se garde ————————————————————————————————————————————————

/** Le rang d'une saison dans le temps : `année × 4 + saison`. */
export const rangDeSaison = (quand: { annee: number; saison: number }): number => quand.annee * SAISONS_PAR_AN + quand.saison;

export type RefusDePrendre = "deja" | "trop" | "invalide";

/** Prendre une fonction. La saison entamée ne compte pas : le premier compte est celui de la suivante. */
export function prendre(tenues: readonly FonctionTenue[], f: Fonction, saison: number): FonctionTenue[] | RefusDePrendre {
  if (!zFonction.safeParse(f).success) return "invalide";
  if (tenues.some((t) => t.fonction.id === f.id)) return "deja";
  return tenues.length >= FONCTIONS_MAX ? "trop" : [...tenues, { fonction: f, depuis: saison, aCompter: saison + 1, duCp: 0, coffreCp: 0 }];
}
/** Céder, perdre, en être chassé·e : la fonction sort du registre. */
export const rendre = (tenues: readonly FonctionTenue[], id: string): FonctionTenue[] => tenues.filter((t) => t.fonction.id !== id);

/** Régler un levier ; `null` : ce n'en est pas un, ou pas un de ses crans. */
export function decider(tenues: readonly FonctionTenue[], id: string, levier: string, cran: string): FonctionTenue[] | null {
  const t = tenues.find((x) => x.fonction.id === id);
  const f = t && zFonction.safeParse({ ...t.fonction, decisions: { ...t.fonction.decisions, [levier]: cran } });
  return f?.success ? tenues.map((x) => (x === t ? { ...t, fonction: f.data } : x)) : null;
}

/** Au-delà, on ne recompte pas : dix ans d'absence. */
export const SAISONS_RATTRAPEES = 10 * SAISONS_PAR_AN;

export interface SaisonsComptees {
  tenue: FonctionTenue;
  /** Les comptes des saisons passées, de la plus ancienne à la dernière. */
  comptes: CompteDeSaison[];
  /** Ce qui entre dans la bourse (positif) ou en sort. */
  bourseCp: number;
}

export interface PourCompter {
  saison: number;
  ville: VilleDesFonctions;
  /** La graine de la ville : la même pour un PNJ d'ici. */
  graine: number;
  talent: Talent;
  /** V4-297 : quelqu'un tient la chose à sa place, saison après saison. */
  gere?: boolean;
}

/**
 * Les saisons entières passées depuis la dernière fois : la première après son
 * départ, il l'avait préparée ; les suivantes, personne ne s'en est occupé.
 */
export const saisonsPassees = (t: FonctionTenue, p: PourCompter): CompteDeSaison[] =>
  Array.from({ length: Math.min(Math.max(0, p.saison - t.aCompter), SAISONS_RATTRAPEES) }, (_, k) => compteDeSaison(t.fonction, { talent: p.talent, absence: p.gere ? 0 : k }, p.ville, graineDeSaison(p.graine, t.fonction, t.aCompter + k)));

/**
 * Où va ce solde. Ce que la bourse ne couvre pas reste dû, et se paie d'abord
 * la fois d'après. Le trésor d'un État vit déjà dans son histoire (§7.3) :
 * rien n'en passe par ici.
 */
export function regler(t: FonctionTenue, p: { saison: number; bourseCp: number; soldeCp: number }): { tenue: FonctionTenue; bourseCp: number } {
  const suite = { ...t, aCompter: p.saison };
  const caisse = CAISSES[t.fonction.genre];
  if (caisse === "treasury") return { tenue: suite, bourseCp: 0 };
  if (caisse === "coffer") {
    const coffre = t.coffreCp + p.soldeCp - t.duCp;
    return { tenue: { ...suite, coffreCp: Math.max(0, coffre), duCp: Math.max(0, -coffre) }, bourseCp: 0 };
  }
  const net = p.soldeCp - t.duCp;
  const bourseCp = Math.max(net, -Math.max(0, p.bourseCp));
  return { tenue: { ...suite, duCp: bourseCp - net }, bourseCp };
}

/** Compter puis régler, quand le personnage est dans la ville de la fonction. */
export function rattraper(t: FonctionTenue, p: PourCompter & { bourseCp: number }): SaisonsComptees {
  const comptes = saisonsPassees(t, p);
  if (comptes.length === 0) return { tenue: t, comptes, bourseCp: 0 };
  return { comptes, ...regler(t, { ...p, soldeCp: comptes.reduce((s, c) => s + c.soldeCp, 0) }) };
}

// ——— Les faits qui pèsent (§12.13) ————————————————————————————————————————————————

/** Jusqu'où porte une fonction : 0, la rue ; 1, la ville ; 2, un fief ; 3, un État. */
export const PORTEES: Readonly<Record<GenreDeFonction, number>> = { household: 0, owner: 0, keeper: 0, employer: 0, company: 0, master: 1, office: 1, lord: 2, ruler: 3 };

interface OuEtQuand {
  quand: { annee: number; saison: number };
  /** L'identifiant de la ville sur la carte. */
  ville: string;
  source: FaitQuiPese["source"];
}

/** Une fonction prise ou perdue ; sous une charge de ville, l'histoire ne s'en aperçoit pas (`pese`). */
export const faitDeFonction = (quoi: "fonction_prise" | "fonction_perdue", f: Pick<Fonction, "id" | "genre">, titre: string, p: OuEtQuand): FaitQuiPese => ({
  id: idDeFait(quoi, p.quand.annee, f.id), genre: quoi, ...p.quand, ville: p.ville, source: p.source, force: PORTEES[f.genre], titre,
});

/** Une loi, un édit, un impôt, un pacte : toujours retenu, la même écriture que pour un PNJ au pouvoir. */
export const faitDeDecision = (f: Pick<Fonction, "id">, quoi: string, titre: string, p: OuEtQuand): FaitQuiPese => ({
  id: idDeFait("decision_publique", p.quand.annee, `${f.id}:${quoi}`), genre: "decision_publique", ...p.quand, ville: p.ville, source: p.source, force: 1, titre,
});

/** Une fondation compte par les villes qu'elle touche ; un statut donné par la loi vaut le seuil. */
export const faitDeFondation = (id: string, titre: string, touche: { villes: number; statut: boolean }, p: OuEtQuand): FaitQuiPese => ({
  id: idDeFait("fondation", p.quand.annee, id), genre: "fondation", ...p.quand, ville: p.ville, source: p.source, force: Math.max(touche.villes, touche.statut ? VILLES_D_UNE_FONDATION : 0), titre,
});
