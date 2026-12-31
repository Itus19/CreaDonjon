import { loyerDe } from "../economie/logement";
import { gageDuJour } from "../economie/services";
import { SERVICES_SRD } from "../rules/servicesSrd";
import { deriveSeed } from "../worldgen/seed";
import type { TaxBase } from "../worldgen/finances";
import { cranDe, JOURS_PAR_SAISON, TALENTS, leviersDe, type EffetDeLevier, type Fonction, type GenreDeFonction } from "./fonction";
import { secteurDe, type VilleDesFonctions } from "./ville";

/**
 * V4-293 (`specs/societes.md` §12.2, §12.3, §12.8, ADR 0213) — une saison
 * d'une fonction : ce qu'elle rapporte, ce qu'elle coûte, ce qui arrive. Un
 * seul calcul, à graine fixe, qui ne sait pas si c'est le personnage ou un PNJ
 * qui la tient. Les prix sont ceux du lieu (loyers, gages, impôt) ; les parts,
 * les fréquences et les facteurs sont des choix maison. Rien n'est gardé.
 *
 * Module PUR.
 */

export { TALENTS };
export type Talent = (typeof TALENTS)[number];

/** Qui la tient, vu du calcul : rien ne dit de quel côté de l'écran. */
export interface Titulaire {
  talent: Talent;
  /** Depuis combien de saisons personne ne s'en occupe ; 0 : on est là. */
  absence: number;
}

/** Où va l'argent : la bourse de qui tient, le coffre du corps, le trésor de l'État (que l'histoire tient déjà, §7.3). */
export const CAISSES = { household: "purse", owner: "purse", keeper: "purse", employer: "purse", company: "purse", master: "coffer", office: "purse", lord: "purse", ruler: "treasury" } as const satisfies Record<GenreDeFonction, string>;
export type Caisse = (typeof CAISSES)[GenreDeFonction];

export const LIGNES = ["rent", "yield", "sales", "work", "dues", "wage", "tax_taken", "upkeep", "supplies", "wages_paid", "shares_paid", "relief", "due_above", "guard", "spending", "gifts", "tax", "loss", "beasts", "milk", "wool", "eggs", "grazing", "fodder", "managed"] as const;
export type Ligne = (typeof LIGNES)[number];
export interface LigneDeCompte {
  quoi: Ligne;
  cp: number;
}

export const INCIDENTS = ["unpaid_rent", "repairs", "fire", "slow_season", "theft", "departure", "work_stopped", "wounds", "quarrel", "complaint", "withheld_dues"] as const;
export type Incident = (typeof INCIDENTS)[number];

export interface CompteDeSaison {
  recettes: LigneDeCompte[];
  couts: LigneDeCompte[];
  incidents: Incident[];
  /** Ce qui aurait dû rentrer et n'est pas rentré : un loyer, une saison creuse. */
  manqueCp: number;
  soldeCp: number;
  caisse: Caisse;
}

/** Une année de loyer d'entretien en vaut quatre dixièmes : un dixième par saison (§12.3). */
const ENTRETIEN = 0.1;
/** L'impôt sur ce que rapporte une fonction, avant ce que le percepteur y ajoute. */
const PART_DE_L_IMPOT = 0.1;
/** Ce que retient qui possède, là où le travail est resté simple : la moitié pour la terre, quatre dixièmes ailleurs (§5.4). */
const RETIENT = { land: 0.5, ailleurs: 0.4 };
/** Une famille sur sa terre, un équipage, un troupeau : deux personnes au travail. */
const BRAS_PAR_FAMILLE = 2;
/** Une auberge, une échoppe, un atelier font vivre deux personnes de métier, celle qui tient comprise. */
const BRAS_D_UNE_AFFAIRE = 2;
/** La matière et les stocks : un tiers de ce qu'on vend. */
const PART_DES_STOCKS = 1 / 3;
/** Une compagnie paie le risque (V4-342). */
const PRIX_DU_RISQUE = 1.5;
/** Un membre doit à son corps deux journées par saison. */
const JOURS_DE_COTISATION = 2;
/** Un corps rend la moitié de ce qu'il prend : les malades, les veuves, les obsèques. */
const PART_DU_SECOURS = 0.5;
/** L'impôt d'une année vaut dix jours de vie (V4-342) : une saison en prend le quart, à une âme sur quatre (les autres sont à charge). */
const IMPOT_D_UNE_AME = (10 / 4) * SERVICES_SRD.trainDeVieCp.pauvre * (1 / 4);
const DU_AU_DESSUS = 1 / 3;
/** V4-296 — ce que retient qui emploie paie d'abord l'outil et la matière : la moitié (choix maison ; sans cela, une échoppe se rembourserait en un an). */
const PART_DE_L_OUTIL = 0.5;
const LA_GARDE = 1 / 4;
const DEPENSE_D_UN_ETAT = 0.9;
/** Un présent par membre : dix jours de vie pauvre. */
const PRESENTS = 10 * SERVICES_SRD.trainDeVieCp.pauvre;

export const DU_TALENT: Readonly<Record<Talent, number>> = { low: 0.85, fair: 1, high: 1.15 };
/** Sans personne, un quart de rapport en moins par saison, jusqu'au quart (§12.3). */
export const rendementSansPersonne = (absence: number): number => Math.max(0.25, 1 - 0.25 * Math.max(0, absence));

// ——— Ce qui rapporte et ce qui coûte, avant les leviers ————————————————————————————

interface Base {
  recettes: LigneDeCompte[];
  couts: LigneDeCompte[];
  /** L'assiette que l'impôt d'ici prend sur cette fonction, si elle en est une. */
  assiettes: readonly TaxBase[];
}

function baseDe(f: Fonction, v: VilleDesFonctions): Base {
  const journee = (qualifie: boolean) => gageDuJour(v.services, qualifie) * JOURS_PAR_SAISON;
  const secteur = secteurDe(f);
  const retient = (secteur && v.secteurs[secteur]?.retient) ?? (secteur === "land" ? RETIENT.land : RETIENT.ailleurs);
  switch (f.genre) {
    case "household":
      return { recettes: [], couts: [{ quoi: "gifts", cp: f.decisions.gifts === "share" ? f.gens * PRESENTS : 0 }], assiettes: [] };
    case "owner": {
      if (f.objet === "house" || f.objet === "shop") {
        const loyer = 3 * loyerDe({ ville: v.services, quartier: f.quartier });
        return { recettes: [{ quoi: "rent", cp: loyer }], couts: [{ quoi: "upkeep", cp: loyer * ENTRETIEN }], assiettes: [] };
      }
      const rente = f.gens * BRAS_PAR_FAMILLE * journee(false) * retient;
      return { recettes: [{ quoi: "yield", cp: rente }], couts: [{ quoi: "upkeep", cp: rente * ENTRETIEN }], assiettes: f.objet === "land" ? ["land", "harvest"] : ["trades"] };
    }
    case "keeper": {
      const travail = BRAS_D_UNE_AFFAIRE * journee(true);
      const ventes = travail / (1 - PART_DES_STOCKS);
      return { recettes: [{ quoi: "sales", cp: ventes }], couts: [{ quoi: "supplies", cp: ventes * PART_DES_STOCKS }], assiettes: ["sales", "trades"] };
    }
    case "employer": {
      const gages = f.gens * journee(true);
      const travail = gages / (1 - retient);
      return { recettes: [{ quoi: "work", cp: travail }], couts: [{ quoi: "wages_paid", cp: gages }, { quoi: "supplies", cp: (travail - gages) * PART_DE_L_OUTIL }], assiettes: ["trades"] };
    }
    case "company": {
      const gagne = (f.gens + 1) * journee(true) * PRIX_DU_RISQUE;
      // Ce qui va aux autres, selon le partage (§11.7) ; au coffre commun, qui mène ne garde que sa part.
      const auxAutres = f.decisions.split === "wages" ? f.gens * journee(true) : f.decisions.split === "leader_double" ? (gagne * f.gens) / (f.gens + 2) : (gagne * f.gens) / (f.gens + 1);
      return { recettes: [{ quoi: "yield", cp: gagne }], couts: [{ quoi: "shares_paid", cp: auxAutres }], assiettes: [] };
    }
    case "master": {
      const cotisations = f.gens * JOURS_DE_COTISATION * gageDuJour(v.services, true);
      return { recettes: [{ quoi: "dues", cp: cotisations }], couts: [{ quoi: "relief", cp: cotisations * PART_DU_SECOURS }], assiettes: [] };
    }
    case "office":
      return { recettes: [{ quoi: "wage", cp: journee(true) }], couts: [], assiettes: [] };
    case "lord": {
      const impot = f.gens * IMPOT_D_UNE_AME;
      return { recettes: [{ quoi: "tax_taken", cp: impot }], couts: [{ quoi: "due_above", cp: impot * DU_AU_DESSUS }, { quoi: "guard", cp: impot * LA_GARDE }], assiettes: [] };
    }
    case "ruler": {
      const impot = f.gens * IMPOT_D_UNE_AME;
      return { recettes: [{ quoi: "tax_taken", cp: impot }], couts: [{ quoi: "spending", cp: impot * DEPENSE_D_UN_ETAT }], assiettes: [] };
    }
  }
}

/** Ce que la chose vaut par saison, avant tout ce qu'on y décide : ce dont son prix se tire (§12.3). */
export const valeurDeSaison = (f: Fonction, v: VilleDesFonctions): number => Math.round(baseDe(f, v).recettes.reduce((n, l) => n + l.cp, 0));

// ——— Ce qui peut arriver ————————————————————————————————————————————————————————

interface Risque {
  quoi: Incident;
  /** Par saison, avant les leviers et ce qui accable la ville. */
  chance: number;
  /** La part des recettes qui ne rentre pas, et celle qui se paie en plus. */
  perd?: number;
  coute?: number;
  /** Ce qui, dans la ville, double la chance. */
  pire?: "guerre" | "famine" | "epidemie";
}

/** L'ordre compte : il fait la graine. */
export const RISQUES: Readonly<Record<GenreDeFonction, readonly Risque[]>> = {
  household: [{ quoi: "quarrel", chance: 0.06 }],
  owner: [{ quoi: "unpaid_rent", chance: 0.08, perd: 1 / 3, pire: "famine" }, { quoi: "repairs", chance: 0.08, coute: 0.3 }, { quoi: "fire", chance: 0.005, coute: 2, pire: "guerre" }],
  keeper: [{ quoi: "slow_season", chance: 0.12, perd: 0.35, pire: "epidemie" }, { quoi: "theft", chance: 0.05, coute: 0.15, pire: "famine" }, { quoi: "fire", chance: 0.005, coute: 1, pire: "guerre" }],
  employer: [{ quoi: "departure", chance: 0.08, perd: 0.1, pire: "epidemie" }, { quoi: "work_stopped", chance: 0.02, perd: 0.3, pire: "famine" }, { quoi: "slow_season", chance: 0.1, perd: 0.25, pire: "guerre" }],
  company: [{ quoi: "wounds", chance: 0.15, coute: 0.1, pire: "guerre" }, { quoi: "departure", chance: 0.06, perd: 0.1 }, { quoi: "slow_season", chance: 0.1, perd: 0.4 }],
  master: [{ quoi: "quarrel", chance: 0.08, perd: 0.2, pire: "famine" }, { quoi: "withheld_dues", chance: 0.06, perd: 0.2, pire: "famine" }],
  office: [{ quoi: "complaint", chance: 0.06, pire: "famine" }],
  lord: [{ quoi: "withheld_dues", chance: 0.08, perd: 0.3, pire: "famine" }, { quoi: "complaint", chance: 0.08, pire: "guerre" }],
  ruler: [{ quoi: "withheld_dues", chance: 0.06, perd: 0.2, pire: "famine" }, { quoi: "complaint", chance: 0.1, pire: "guerre" }],
};
const CHANCE_MAX = 0.9;

/** V4-295 — ce que prend l'impôt d'ici sur ce qui est rentré, si ces assiettes en sont. */
export const impotSur = (v: VilleDesFonctions, assiettes: readonly TaxBase[], touche: number): number => (v.impot && assiettes.includes(v.impot.base) ? touche * PART_DE_L_IMPOT * v.impot.tort : 0);

/** Ce qui arrive cette saison-là : les incidents, la part qui ne rentre pas, celle qui se paie en plus. */
export function risquesDeLaSaison(f: Pick<Fonction, "genre" | "decisions">, v: VilleDesFonctions, graine: number, sansLoyer = false): { incidents: Incident[]; perdu: number; enPlus: number } {
  const d = effetDesDecisions(f);
  const out = { incidents: [] as Incident[], perdu: 0, enPlus: 0 };
  if (v.calme) return out;
  RISQUES[f.genre].forEach((r, k) => {
    // Une maison qu'on ne loue pas n'a personne qui la doive.
    if (r.quoi === "unpaid_rent" && sansLoyer) return;
    const chance = Math.min(CHANCE_MAX, r.chance * d.risques * (r.pire && v[r.pire] ? 2 : 1));
    if ((deriveSeed(graine, "risque", k) % 10_000) / 10_000 >= chance) return;
    out.incidents.push(r.quoi);
    out.perdu += r.perd ?? 0;
    out.enPlus += r.coute ?? 0;
  });
  return out;
}

/** Ce que les décisions changent, multiplié ; un levier jamais touché reste à son premier cran. */
function effetDesDecisions(f: Pick<Fonction, "genre" | "decisions">): Required<EffetDeLevier> {
  const out = { recettes: 1, couts: 1, risques: 1 };
  for (const [cle, crans] of Object.entries(leviersDe(f.genre))) {
    const e = crans[cranDe(f, cle)];
    out.recettes *= e?.recettes ?? 1;
    out.couts *= e?.couts ?? 1;
    out.risques *= e?.risques ?? 1;
  }
  return out;
}

/** V4-300 — ce que les décisions font au risque de la saison : 1, l'ordinaire. */
export const risqueDesDecisions = (f: Pick<Fonction, "genre" | "decisions">): number => effetDesDecisions(f).risques;

export const somme = (l: readonly LigneDeCompte[]): number => l.reduce((n, x) => n + x.cp, 0);
export const arrondies = (l: readonly LigneDeCompte[]): LigneDeCompte[] => l.flatMap((x) => (Math.round(x.cp) > 0 ? [{ quoi: x.quoi, cp: Math.round(x.cp) }] : []));

/**
 * V4-301 — ce qu'on peut attendre d'une saison ordinaire, sans tirer ce qui
 * arrivera : c'est ce que pèse qui décide. En parts de ce que la chose vaut par
 * saison ; `risque` : la part qu'on peut craindre de perdre.
 */
export function attenduDe(f: Fonction, v: VilleDesFonctions): { solde: number; risque: number } {
  const base = baseDe(f, v);
  const d = effetDesDecisions(f);
  const vaut = somme(base.recettes);
  if (vaut <= 0) return { solde: 0, risque: 0 };
  let perd = 0;
  let coute = 0;
  for (const r of RISQUES[f.genre]) {
    const chance = Math.min(CHANCE_MAX, r.chance * d.risques * (r.pire && v[r.pire] ? 2 : 1));
    perd += chance * (r.perd ?? 0);
    coute += chance * (r.coute ?? 0);
  }
  const rentre = vaut * d.recettes * Math.max(0, 1 - perd);
  return { solde: (rentre - somme(base.couts) * d.couts - impotSur(v, base.assiettes, rentre) - vaut * coute) / vaut, risque: d.recettes * perd + coute };
}

/** La graine d'une fonction pour une saison : elle vient de la chose tenue, jamais de qui la tient. */
export const graineDeSaison = (graineDeLaVille: number, f: Pick<Fonction, "id">, saison: number): number => deriveSeed(graineDeLaVille, "fonction", f.id, saison);

/** Le compte d'une saison. Mêmes décisions, même talent, même graine : même compte, qui que ce soit. */
export function compteDeSaison(f: Fonction, t: Titulaire, v: VilleDesFonctions, graine: number): CompteDeSaison {
  const base = baseDe(f, v);
  const d = effetDesDecisions(f);
  const rendement = d.recettes * DU_TALENT[t.talent] * rendementSansPersonne(t.absence);
  // Des gages de charge ne dépendent pas du talent : on les touche, ou non.
  const facteur = f.genre === "office" ? d.recettes : rendement;
  const brut = base.recettes.map((l) => ({ ...l, cp: l.cp * facteur }));
  const total = somme(brut);

  const { incidents, perdu, enPlus } = risquesDeLaSaison(f, v, graine, total === 0);
  const recettes = arrondies(brut.map((l) => ({ ...l, cp: l.cp * Math.max(0, 1 - perdu) })));
  const touche = somme(recettes);
  // Ce qu'un sinistre coûte se mesure à ce que la chose vaut par saison, même quand elle ne rapporte rien.
  const vaut = somme(base.recettes);
  const impot = impotSur(v, base.assiettes, touche);
  const couts = arrondies([...base.couts.map((l) => ({ ...l, cp: l.cp * (l.quoi === "gifts" ? 1 : d.couts) })), { quoi: "tax", cp: impot }, { quoi: "loss", cp: vaut * enPlus }]);
  return { recettes, couts, incidents, manqueCp: Math.max(0, Math.round(total) - touche), soldeCp: touche - somme(couts), caisse: CAISSES[f.genre] };
}
