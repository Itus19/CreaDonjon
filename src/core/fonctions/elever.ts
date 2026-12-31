import { facteurPourQuiVend, type DenreeAuMarche, type Marche } from "../economie/prix";
import type { FamilleDeDenree } from "../economie/familles";
import { gageDuJour } from "../economie/services";
import {
  chargeDe, especesDuPays, LOT, patureDe, saisonDeTroupeau, TABLE, tetesDe,
  type CauseDePerte, type Conduite, type PaysDUnTroupeau, type SaisonDeTroupeau,
} from "../economie/troupeau";
import type { EspeceDeTroupeau, Troupeau } from "../economie/troupeauEtat";
import { normaliser } from "../nature/lexique";
import { quantiteAvant } from "../rules/quantite";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import { deriveSeed } from "../worldgen/seed";
import { arrondies, CAISSES, DU_TALENT, graineDeSaison, impotSur, rendementSansPersonne, somme, type CompteDeSaison, type Titulaire } from "./comptes";
import { cranDe, JOURS_PAR_SAISON, type Fonction, type FonctionTenue } from "./fonction";
import { perteDeLaSaison, prixDeRevente, SAISONS_AVANT_LA_SAISIE, VENTE_FORCEE, type Perte } from "./posseder";
import { idDeFonction, regler, SAISONS_RATTRAPEES, type PourCompter } from "./registre";
import type { VilleDesFonctions } from "./ville";

/**
 * V4-385 (`specs/societes.md` §5.9, §12.3) — tenir un troupeau : ce que ses
 * bêtes rapportent et coûtent au prix du lieu, saison après saison. Les têtes
 * vivent dans `economie/troupeau.ts` ; ici, l'argent, les soins et ce qu'en
 * dit le personnage. Rien ne sait qui le tient. Module PUR.
 */

// ——— Le pays d'un troupeau ————————————————————————————————————————————————————————

const estTroupeau = (t: FonctionTenue): boolean => t.fonction.genre === "owner" && t.fonction.objet === "herd" && !t.usurpee;
export const troupeauxDIci = (tenues: readonly FonctionTenue[], cityId: string): FonctionTenue[] => tenues.filter((t) => estTroupeau(t) && t.fonction.cityId === cityId);

/** Ce que ce pays fait à ce troupeau ; ses autres troupeaux d'ici mangent la même herbe, ses terres d'ici en ajoutent. */
export function paysDuTroupeau(t: FonctionTenue, tenues: readonly FonctionTenue[], p: { page: SettlementBlockData; v: VilleDesFonctions; predateurs: number }): PaysDUnTroupeau {
  const { cityId } = t.fonction;
  const familles = tenues.reduce((n, x) => n + (x.fonction.objet === "land" && x.fonction.cityId === cityId && !x.usurpee ? x.fonction.gens : 0), 0);
  const autres = troupeauxDIci(tenues, cityId).reduce((n, x) => n + (x.fonction.id !== t.fonction.id && x.troupeau ? chargeDe(x.troupeau) : 0), 0);
  const porte = patureDe(p.page.biome, familles);
  return {
    climat: climateOf(p.page, DEFAULT_WORLD_CLIMATE),
    patureUgb: Math.max(porte / 10, porte - autres),
    secheresse: p.page.climate?.drought === true,
    predateurs: p.predateurs,
    razzias: p.v.guerre || (p.page.history_present?.bands?.length ?? 0) > 0,
    graineDuPays: p.page.seed,
  };
}

/** Un troupeau donné sans dire lequel (par le MJ) : l'espèce courante du pays, autant de têtes que de « gens ». */
export function avecSesBetes(t: FonctionTenue, page: SettlementBlockData): FonctionTenue {
  if (t.troupeau) return t;
  const espece = especesDuPays(page.biome)[0] ?? "goat";
  return { ...t, troupeau: { espece, adultes: Math.min(10_000, t.fonction.gens) || LOT[espece], jeunes: [] } };
}

// ——— Une saison ———————————————————————————————————————————————————————————————————

const cote = (m: Marche | null, f: FamilleDeDenree): DenreeAuMarche => m?.[f] ?? { niveau: "ordinaire", facteur: 1, raison: null };

export const soinsDe = (f: Pick<Fonction, "genre" | "decisions">) => ({ conduite: cranDe(f, "young") as Conduite, garde: cranDe(f, "upkeep") !== "none", soin: cranDe(f, "upkeep") === "good" });
/** Mieux soigner demande une moitié de bergers en plus. */
const BERGERS_DU_SOIN = 1.5;

/** Le compte d'une saison de troupeau : la viande, le lait et les œufs suivent le prix de la viande ; la bête et sa laine, celui du bétail ; le foin, celui du grain. */
export function compteDuTroupeau(f: Fonction, s: SaisonDeTroupeau, t: Titulaire, v: VilleDesFonctions, marche: Marche | null): CompteDeSaison {
  const main = DU_TALENT[t.talent] * rendementSansPersonne(t.absence);
  const bete = facteurPourQuiVend(cote(marche, "livestock")) * main;
  const table = facteurPourQuiVend(cote(marche, "meat")) * main;
  const recettes = arrondies([{ quoi: "beasts", cp: s.betesCp * bete }, { quoi: "milk", cp: s.laitCp * table }, { quoi: "wool", cp: s.laineCp * bete }, { quoi: "eggs", cp: s.oeufsCp * table }]);
  const touche = somme(recettes);
  const couts = arrondies([
    { quoi: "wages_paid", cp: s.bergers * (soinsDe(f).soin ? BERGERS_DU_SOIN : 1) * gageDuJour(v.services, false) * JOURS_PAR_SAISON },
    { quoi: "grazing", cp: s.pacageCp },
    { quoi: "fodder", cp: s.fourrageCp * cote(marche, "grain").facteur },
    { quoi: "tax", cp: impotSur(v, ["trades"], touche) },
  ]);
  return { recettes, couts, incidents: [], manqueCp: 0, soldeCp: touche - somme(couts), caisse: CAISSES.owner };
}

export interface SuiteDUnTroupeau {
  /** `null` : il ne l'a plus. */
  tenue: FonctionTenue | null;
  comptes: CompteDeSaison[];
  bourseCp: number;
  /** `dead` : la dernière bête est morte, ou partie. */
  perte: Perte | "dead" | null;
  nes: number;
  vendues: number;
  pertes: Partial<Record<CauseDePerte, number>>;
}

/** Les saisons passées d'un troupeau. Le même calcul pour le personnage, pour qui il délègue et pour un PNJ. */
export function vivreUnTroupeau(tenue: FonctionTenue, p: PourCompter & { bourseCp: number; pays: PaysDUnTroupeau; marche: Marche | null; desNotres: boolean }): SuiteDUnTroupeau {
  const out: SuiteDUnTroupeau = { tenue, comptes: [], bourseCp: 0, perte: null, nes: 0, vendues: 0, pertes: {} };
  if (!tenue.troupeau) return out;
  const combien = Math.min(Math.max(0, p.saison - tenue.aCompter), SAISONS_RATTRAPEES);
  const f = tenue.fonction;
  let betes = tenue.troupeau;
  for (let k = 0; k < combien; k++) {
    const s = p.saison - combien + k;
    const graine = graineDeSaison(p.graine, f, s);
    const r = saisonDeTroupeau(betes, p.pays, soinsDe(f), s, deriveSeed(graine, "troupeau"));
    betes = r.troupeau;
    out.nes += r.nes;
    out.vendues += r.vendues;
    for (const [cause, n] of Object.entries(r.pertes) as [CauseDePerte, number][]) out.pertes[cause] = (out.pertes[cause] ?? 0) + n;
    const compte = compteDuTroupeau(f, r, { talent: p.talent, absence: p.gere ? 0 : k }, p.ville, p.marche);
    out.comptes.push(compte);
    out.perte = tetesDe(betes) === 0 ? "dead" : perteDeLaSaison(f, compte, p.ville, { graine, desNotres: p.desNotres });
    if (out.perte) break;
  }
  if (combien === 0) return out;
  const regle = regler({ ...tenue, troupeau: betes, fonction: { ...f, gens: tetesDe(betes) } }, { saison: p.saison, bourseCp: p.bourseCp, soldeCp: somme(out.comptes.map((c) => ({ quoi: "yield", cp: c.soldeCp }))) });
  const { duDepuis, ...reste } = regle.tenue;
  const depuis = reste.duCp > 0 ? (duDepuis ?? p.saison) : undefined;
  if (!out.perte && depuis !== undefined && p.saison - depuis >= SAISONS_AVANT_LA_SAISIE) out.perte = "seized";
  const apres: FonctionTenue = { ...reste, ...(depuis !== undefined ? { duDepuis: depuis } : {}) };
  out.bourseCp = regle.bourseCp + (out.perte === "seized" ? prixDeRevente(apres, p.ville, VENTE_FORCEE) : 0);
  return { ...out, tenue: out.perte ? null : apres };
}

// ——— Acheter, vendre, régler ——————————————————————————————————————————————————————

/** Un troupeau par espèce et par ville. */
export const fonctionDeTroupeau = (betes: Troupeau, cityId: string, nom: string): Fonction => ({ id: idDeFonction("owner", `${cityId}:herd:${betes.bete ?? betes.espece}`), genre: "owner", objet: "herd", nom, cityId, quartier: "farm", gens: tetesDe(betes), decisions: {} });
export const prixDesBetes = (espece: EspeceDeTroupeau, n: number, marche: Marche | null): number => Math.round(n * TABLE[espece].prixCp * cote(marche, "livestock").facteur);
/** Une part du troupeau, les adultes d'abord ; ce qu'on en tire, et ce qui reste. */
export function vendreDesBetes(t: FonctionTenue, n: number, v: VilleDesFonctions): { tenue: FonctionTenue | null; cp: number; vendues: number } {
  const betes = t.troupeau!;
  if (n >= betes.adultes) return { tenue: null, cp: prixDeRevente(t, v), vendues: tetesDe(betes) };
  const reste: Troupeau = { ...betes, adultes: betes.adultes - n };
  return { tenue: { ...t, troupeau: reste, fonction: { ...t.fonction, gens: tetesDe(reste) } }, cp: prixDeRevente({ ...t, duCp: 0, troupeau: { ...betes, adultes: n, jeunes: [] } }, v), vendues: n };
}
export function ajouterDesBetes(t: FonctionTenue, n: number): FonctionTenue {
  const betes: Troupeau = { ...t.troupeau!, adultes: t.troupeau!.adultes + n };
  return { ...t, troupeau: betes, fonction: { ...t.fonction, gens: tetesDe(betes) } };
}

export const REGLAGES_DE_TROUPEAU = { petits: ["young", "keep"], ceder: ["young", "sell"], mesure: ["young", "usual"], berger: ["upkeep", "usual"], soigner: ["upkeep", "good"], negliger: ["upkeep", "none"] } as const;
export type ReglageDeTroupeau = keyof typeof REGLAGES_DE_TROUPEAU;
export type GesteDeTroupeau = "vendre" | "agrandir" | ReglageDeTroupeau;
/** Un réglage du troupeau ; `null` : c'est déjà cela. */
export function reglerLeTroupeau(t: FonctionTenue, g: ReglageDeTroupeau): FonctionTenue | null {
  const [levier, cran] = REGLAGES_DE_TROUPEAU[g];
  return cranDe(t.fonction, levier) === cran ? null : { ...t, fonction: { ...t.fonction, decisions: { ...t.fonction.decisions, [levier]: cran } } };
}
/** Ce qu'on lui propose : ce qui change quelque chose. « Payer un berger » ne se dit que s'il n'y en a pas, « mieux soigner » que s'il y en a un. */
export const gestesDuTroupeau = (t: FonctionTenue): GesteDeTroupeau[] => [
  "agrandir",
  ...(["mesure", "petits", "ceder", "berger", "soigner", "negliger"] as const).filter((g) => reglerLeTroupeau(t, g) && (g !== "soigner" || soinsDe(t.fonction).garde) && (g !== "berger" || !soinsDe(t.fonction).garde)),
  "vendre",
];

// ——— Ce que dit le personnage ——————————————————————————————————————————————————————

/** Des bêtes du monde qu'on élève et que la table ne connaît pas : la clé du catalogue. */
export const BETES_DU_MONDE = ["camel", "giant-lizard"] as const;
export type BeteDuMonde = (typeof BETES_DU_MONDE)[number];
type Sorte = EspeceDeTroupeau | BeteDuMonde;
const MOTS: Readonly<Record<Sorte, string>> = {
  cow: "vaches?|boeufs?|bovins?", ewe: "brebis|moutons?", goat: "chevres?", sow: "truies?|cochons?|porcs?", mare: "juments?|chevaux", hen: "poules?|volailles?|poulets?",
  camel: "chameaux?", "giant-lizard": "lezards?(?: geants?)?",
};
/** Dites en nombre, sans le mot « troupeau », celles-ci sont des bêtes qu'on élève : on n'achète pas dix brebis pour les monter ni pour les manger. */
const AU_NOMBRE: ReadonlySet<Sorte> = new Set<Sorte>(["cow", "ewe", "goat"]);
const MINIMUM = 2;

const TROUPEAU = String.raw`\b(?:mon|ce|notre) troupeau\b`;
const REGLER: Readonly<Record<ReglageDeTroupeau, RegExp>> = {
  negliger: new RegExp(String.raw`\b(?:ne|n')\s*(?:paie|paye|veux|engage|soigne|garde)\w* plus\b.{0,24}${TROUPEAU}`),
  mesure: new RegExp(String.raw`\bgard\w*\b.{0,12}\bce que la pature nourrit\b.{0,20}${TROUPEAU}`),
  petits: new RegExp(String.raw`\bgard\w* tous les petits\b.{0,12}${TROUPEAU}`),
  ceder: new RegExp(String.raw`\bvend\w* tous les petits\b.{0,12}${TROUPEAU}`),
  soigner: new RegExp(String.raw`\bsoign\w*\b.{0,6}\bmieux\b.{0,6}${TROUPEAU}`),
  berger: new RegExp(String.raw`\b(?:paie|paye|engage)\w*\b.{0,6}\bbergere?\b.{0,16}${TROUPEAU}`),
};
const ACHETE = /\bj'achete\b|\b(?:je veux|je vais|voudrais) acheter\b|\bnous achetons\b/;
const VEND = /\b(?:je|nous) (?:vends|vendons)\b|\b(?:je veux|je vais) vendre\b/;

export type ParoleDeTroupeau = { geste: "acheter" | "vendre"; sorte: Sorte | null; combien: number | null } | { geste: ReglageDeTroupeau; sorte: Sorte | null; combien: null };

/** Ce que cette phrase veut dire d'un troupeau ; `null` : rien. */
export function paroleDeTroupeau(texte: string): ParoleDeTroupeau | null {
  const t = normaliser(texte);
  if (!/\b(?:je|j'|nous)/.test(t)) return null;
  const dite = (Object.keys(MOTS) as Sorte[]).flatMap((sorte) => {
    const m = new RegExp(String.raw`\b(?:${MOTS[sorte]})\b`).exec(t);
    return m ? [{ sorte, ou: m.index }] : [];
  }).sort((a, b) => a.ou - b.ou)[0];
  const sorte = dite?.sorte ?? null;
  const reglage = (Object.keys(REGLER) as ReglageDeTroupeau[]).find((g) => REGLER[g].test(t));
  if (reglage) return { geste: reglage, sorte, combien: null };
  const geste = ACHETE.test(t) ? "acheter" : VEND.test(t) ? "vendre" : null;
  if (!geste) return null;
  const lu = dite ? quantiteAvant(t, dite.ou) : 1;
  const combien = typeof lu === "number" && lu >= MINIMUM ? lu : null;
  const troupeau = /\btroupeau\b/.test(t);
  if (geste === "acheter" ? !sorte || !(troupeau || (combien && AU_NOMBRE.has(sorte))) : !(new RegExp(TROUPEAU).test(t) || (combien && sorte && AU_NOMBRE.has(sorte)))) return null;
  return { geste, sorte, combien };
}

/** Celui dont il parle : par l'espèce, ou parce qu'il n'y en a qu'un. */
export function troupeauDontIlParle(tenues: readonly FonctionTenue[], cityId: string, sorte: Sorte | null): FonctionTenue | "lequel" | null {
  const siens = troupeauxDIci(tenues, cityId).filter((t) => t.troupeau && (sorte === null || (t.troupeau.bete ?? t.troupeau.espece) === sorte));
  return siens.length > 1 ? "lequel" : (siens[0] ?? null);
}
