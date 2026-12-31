import type { WardKind } from "../worldgen/ville/quartiers";
import { loyerDe, prixDUneMaison, sInstaller, type GenreDeToit, type Landlord, type Logis } from "./logement";
import type { VilleDesServices } from "./services";

/**
 * V4-351 (`specs/societes.md` §10.6) — se loger, pour le personnage : ce qui se
 * loue ou se vend ici, ce qu'il dit pour s'installer, et ce que cela lui
 * coûte. Les prix et les marches sont ceux de `logement.ts`. Module PUR.
 */

/** Les quartiers où l'on loge du monde, du moins au plus cher. Le château, le temple et la caserne ne se louent pas. */
export const QUARTIERS_A_LOUER = ["slum", "gate", "craftsmen", "market", "merchant", "patriciate", "village"] as const satisfies readonly WardKind[];
export type ToitAPrendre = Extract<GenreDeToit, "rent" | "lodger" | "own">;

/** Ce qui se prend selon à qui sont les murs : là où ils sont aux siens, à la commune ou au trône, il ne reste à une personne d'ailleurs qu'une chambre chez l'habitant (choix maison). */
const SE_PREND: Readonly<Record<Landlord, readonly ToitAPrendre[]>> = {
  kin: ["lodger"], commons: ["lodger"], crown: ["lodger"], temple: ["rent", "lodger"], houses: ["rent", "lodger", "own"], self: ["rent", "lodger", "own"],
};

export interface LogisAPrendre {
  quartier: WardKind;
  toit: ToitAPrendre;
  /** Par mois ; pour une maison, son prix. */
  prixCp: number;
}
export interface VilleOuSeLoger {
  cityId: string;
  ville: VilleDesServices | null;
  landlord: Landlord;
  /** Les quartiers de cette ville, lus sur son plan. */
  quartiers: readonly WardKind[];
}

export function logisAPrendre(v: VilleOuSeLoger): LogisAPrendre[] {
  const ici = QUARTIERS_A_LOUER.filter((q) => v.quartiers.includes(q));
  // Un village sans quartiers a toujours des portes où frapper.
  return (ici.length > 0 ? ici : (["craftsmen"] as const)).flatMap((quartier) =>
    SE_PREND[v.landlord].map((toit) => ({ quartier, toit, prixCp: toit === "own" ? prixDUneMaison({ ville: v.ville, landlord: v.landlord, quartier })! : loyerDe({ ville: v.ville, quartier, toit }) }))
  );
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————

const normaliser = (t: string): string => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/’/g, "'").toLowerCase();

const PREND = /\b(?:je|j'|nous) ?(?:veux |vais |voudrais |voulons |allons )?(?:m'|nous )?(?:install\w*|lou\w*|log\w*|prend\w*|achet\w*|emmenag\w*)\b/;
const MAISON_A_SOI = /\bachet\w* (?:une|la|cette|ma) (?:petite |grande )?maison\b|\bmaison a (?:moi|nous)\b/;
const CHEZ_L_HABITANT = /\bchez l'habitant\b/;
/** « Une chambre » seule reste la nuit d'auberge. */
const AU_MOIS = /\b(?:logis|logement)\b|\bau mois\b/;
const QUITTE = /\b(?:quitt\w*|rend\w*|laiss\w*) (?:mon|ce|le) (?:logis|logement)\b|\bquitt\w* (?:ma|la) chambre chez l'habitant\b/;
const REGLE = /\b(?:regl\w*|pai\w*|pay\w*|rembours\w*|vers\w*|acquitt\w*)\b.{0,40}\b(?:loyers?|arrieres?|logeur|logeuse|proprietaire)\b/;
const MOTS_DU_QUARTIER: Readonly<Record<(typeof QUARTIERS_A_LOUER)[number], RegExp>> = {
  slum: /\b(?:bas quartiers?|bas-fonds|taudis)\b/, gate: /\bportes\b/, craftsmen: /\bartisans?\b/, market: /\b(?:marche|place)\b/, merchant: /\b(?:marchands?|negociants?)\b/, patriciate: /\b(?:beaux quartiers|patriciens?|nobles?)\b/, village: /\bvillage\b/,
};

export type ParoleDeLogis = { geste: "prendre"; toit: ToitAPrendre; quartier: WardKind | null } | { geste: "quitter" } | { geste: "regler" };

/** Ce que cette phrase veut dire pour son logis ; `null` : rien. */
export function paroleDeLogis(texte: string): ParoleDeLogis | null {
  const t = normaliser(texte);
  if (REGLE.test(t)) return { geste: "regler" };
  if (QUITTE.test(t)) return { geste: "quitter" };
  if (!PREND.test(t)) return null;
  const toit: ToitAPrendre | null = MAISON_A_SOI.test(t) ? "own" : CHEZ_L_HABITANT.test(t) ? "lodger" : AU_MOIS.test(t) ? "rent" : null;
  return toit && { geste: "prendre", toit, quartier: QUARTIERS_A_LOUER.find((q) => MOTS_DU_QUARTIER[q].test(t)) ?? null };
}

// ——— Ce que cela fait —————————————————————————————————————————————————————————————

export type SuiteDeLogis =
  | { sorte: "installe"; logis: LogisAPrendre; payeCp: number }
  | { sorte: "trop_cher"; logis: LogisAPrendre }
  | { sorte: "pas_ici"; toit: ToitAPrendre }
  | { sorte: "arriere"; duCp: number }
  | { sorte: "deja" }
  | { sorte: "quitte"; duCp: number }
  | { sorte: "regle"; payeCp: number; resteCp: number }
  | { sorte: "rien_a_regler" };

/** Ce qu'il doit à qui le loge ou le logeait : les mois en cours et l'arriéré. */
export const duAuLogis = (l: Logis | undefined): number => (l ? l.arriereCp + l.impayes * l.parMoisCp : 0);

/**
 * S'installer, partir, ou régler ce qu'on doit. Un logis se paie au terme
 * échu ; une chambre chez l'habitant, le premier mois d'avance (personne ne
 * le connaît) ; une maison, d'un coup. Qui doit déjà un loyer ne trouve pas
 * d'autre porte avant de l'avoir réglé.
 */
export function repondreAuLogis(parole: ParoleDeLogis, p: { logis: Logis | undefined; ou: VilleOuSeLoger; bourseCp: number; jour: number }): { logis: Logis | undefined; payeCp: number; suite: SuiteDeLogis } | null {
  const { logis, ou } = p;
  const rien = (suite: SuiteDeLogis) => ({ logis, payeCp: 0, suite });
  const duCp = duAuLogis(logis);
  // Une maison achetée reste à soi quand on loge ailleurs.
  const biens = [...(logis?.biens ?? []), ...(logis?.toit === "own" ? [{ cityId: logis.cityId, quartier: logis.quartier }] : [])].slice(-BIENS_MAX);
  if (parole.geste === "regler") {
    if (!logis || duCp === 0) return rien({ sorte: "rien_a_regler" });
    const payeCp = Math.min(duCp, Math.max(0, p.bourseCp));
    // Le vieil arriéré d'abord, puis les mois du toit d'aujourd'hui, entiers.
    const surArriere = Math.min(logis.arriereCp, payeCp);
    const mois = logis.parMoisCp > 0 ? Math.floor((payeCp - surArriere) / logis.parMoisCp) : 0;
    const verse = surArriere + mois * logis.parMoisCp;
    return { logis: { ...logis, arriereCp: logis.arriereCp - surArriere, impayes: logis.impayes - mois }, payeCp: verse, suite: { sorte: "regle", payeCp: verse, resteCp: duCp - verse } };
  }
  if (parole.geste === "quitter") {
    if (!logis || logis.toit === "street" || logis.cityId !== ou.cityId) return null;
    return { logis: { ...logis, toit: "street", parMoisCp: 0, impayes: 0, arriereCp: duCp, ...(biens.length > 0 ? { biens } : {}) }, payeCp: 0, suite: { sorte: "quitte", duCp } };
  }
  const offres = logisAPrendre(ou).filter((o) => o.toit === parole.toit);
  // Sans quartier dit, le moins cher.
  const offre = parole.quartier ? offres.find((o) => o.quartier === parole.quartier) : offres[0];
  if (!offre) return rien({ sorte: "pas_ici", toit: parole.toit });
  if (logis && logis.cityId === ou.cityId && logis.toit === offre.toit && logis.quartier === offre.quartier) return rien({ sorte: "deja" });
  if (duCp > 0) return rien({ sorte: "arriere", duCp });
  const aLui = offre.toit === "own" ? biens.find((b) => b.cityId === ou.cityId && b.quartier === offre.quartier) : undefined;
  if (!aLui && p.bourseCp < offre.prixCp) return rien({ sorte: "trop_cher", logis: offre });
  const payeCp = offre.toit === "rent" || aLui ? 0 : offre.prixCp;
  const ailleurs = biens.filter((b) => b !== aLui);
  return { logis: { ...sInstaller({ cityId: ou.cityId, toit: offre.toit, quartier: offre.quartier, ville: ou.ville, jour: p.jour }), ...(ailleurs.length > 0 ? { biens: ailleurs } : {}) }, payeCp, suite: { sorte: "installe", logis: offre, payeCp } };
}
const BIENS_MAX = 4;
