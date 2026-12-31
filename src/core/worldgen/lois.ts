import { FAMILLES_DE_DENREES, FAMILLES_NOURRICIERES, type FamilleDeDenree } from "../economie/familles";
import type { Politique } from "../economie/politiques";
import { ASSIETTES, type Assiette } from "./finances";
import type { Groupe } from "./groupes";
import type { LoiDeFamille } from "./parente";
import type { CleDeTrace } from "./reponses";
import type { FormeDeServitude } from "./servitude";
import { INSTITUTIONS, type Classe, type CleDInstitution } from "./societe";
import type { Valeur } from "./valeurs";
import { COMMERCES_DE_L_OMBRE, type CommerceDeLOmbre, type StatutLegal } from "./vice";

/**
 * V4-277 (`specs/societes.md` §2.7, ADR 0200) — ce qu'une loi fait à chaque
 * groupe. Le catalogue ne grandit pas : ce sont les lois qui existent déjà
 * (édits, traces qui sont des lois, servitude, commerces de l'ombre). Une ligne
 * se discute seule : qui, sur quelle échelle, de combien, d'après quoi.
 *
 * La règle de l'auteur : chaque effet porte sa source ou « maison », et un
 * effet que la recherche conteste vaut zéro.
 *
 * Module PUR.
 */

/** Une loi en vigueur, d'où qu'elle vienne. */
export type Loi =
  | { sorte: "edict"; politique: Politique; famille: FamilleDeDenree }
  | { sorte: "trace"; trace: CleDeTraceLoi }
  | { sorte: "bondage"; forme: FormeDeServitude }
  | { sorte: "vice"; commerce: CommerceDeLOmbre; statut: Exclude<StatutLegal, "free"> }
  /** V4-340 — l'impôt de l'État, par son assiette (`finances.ts`). */
  | { sorte: "fiscal"; assiette: Assiette }
  /** V4-341 — la solde qu'on ne verse plus : pour qui porte les armes, un tort comme une loi. */
  | { sorte: "unpaid" }
  /** Une demande refusée (`demandes.ts`) : le refus lui-même est un tort, pour qui l'a essuyé. */
  | { sorte: "refusal"; demande: string };

/** Les traces qui sont des lois de l'État (`TraceDef.loi`) ; un test tient les deux listes ensemble. */
export type CleDeTraceLoi = Extract<
  CleDeTrace,
  | "public_granaries" | "birth_law" | "birth_reward" | "charter" | "strong_rule" | "standing_army" | "debt_relief" | "religious_peace" | "persecution"
  | "inquisition" | "revenge_oath" | "debt_bondage" | "forest_law" | "magic_ban" | "abolition" | "imposed_unions" | "free_unions"
  | LoiDeFamille
  | "wage_cap" | "enclosure"
>;

/** « edict:tax:salt » : ce qui nomme une loi au journal et dans une contestation. */
export function cleDeLoi(l: Loi): string {
  switch (l.sorte) {
    case "edict":
      return `edict:${l.politique}:${l.famille}`;
    case "trace":
      return `trace:${l.trace}`;
    case "bondage":
      return `bondage:${l.forme}`;
    case "vice":
      return `vice:${l.commerce}:${l.statut}`;
    case "fiscal":
      return `fiscal:${l.assiette}`;
    case "unpaid":
      return "unpaid:army";
    case "refusal":
      return `refusal:${l.demande}`;
  }
}

/** La loi d'une clé gardée ; `null` : une clé qu'on ne reconnaît pas. */
export function loiDeLaCle(cle: string): Loi | null {
  const [sorte, a = "", b = ""] = cle.split(":");
  if (sorte === "edict" && a in EFFETS_DES_EDITS && (FAMILLES_DE_DENREES as readonly string[]).includes(b)) return { sorte, politique: a as Politique, famille: b as FamilleDeDenree };
  if (sorte === "trace" && estUneTraceLoi(a)) return { sorte, trace: a };
  if (sorte === "bondage" && a in EFFETS_DE_LA_SERVITUDE) return { sorte, forme: a as FormeDeServitude };
  if (sorte === "vice" && (COMMERCES_DE_L_OMBRE as readonly string[]).includes(a) && b in EFFETS_DU_VICE) return { sorte, commerce: a as CommerceDeLOmbre, statut: b as Exclude<StatutLegal, "free"> };
  if (sorte === "fiscal" && (ASSIETTES as readonly string[]).includes(a)) return { sorte, assiette: a as Assiette };
  if (sorte === "unpaid") return { sorte };
  if (sorte === "refusal" && a !== "") return { sorte, demande: cle.slice("refusal:".length) };
  return null;
}
export const estUneTraceLoi = (cle: string): cle is CleDeTraceLoi => cle in EFFETS_DES_TRACES_LOIS;
/** V4-333 (§5.7) : les lois du travail, que les possédants réclament ; aucune crise ne les fait naître. */
export const LOIS_DU_TRAVAIL: readonly string[] = ["wage_cap", "enclosure"] satisfies readonly CleDeTraceLoi[];

/** Ce qu'une loi change à un groupe, de −2 à 2 : ce qu'il possède, ce qui le protège, l'honneur qu'on lui fait, ce qu'il peut faire. */
export const ECHELLES_DE_LOI = ["purse", "safety", "rank", "liberty"] as const;
export type EchelleDeLoi = (typeof ECHELLES_DE_LOI)[number];
export type EffetsDeLoi = Record<EchelleDeLoi, number>;

/** Qui une ligne vise. */
export const CIBLES = [
  "everyone", "owners", "workers", "clergy", "arms", "outcasts",
  /** Les gens de métier de la famille de denrées visée, et la guilde ; ceux qui l'achètent. */
  "sellers", "guild", "buyers",
  /** Qui vend sans enseigne. */
  "smugglers",
  /** Qui cultive ou élève ; qui commerce ; qui a un métier d'atelier. */
  "tillers", "merchants", "crafts",
  "council", "temple", "school", "minorities", "first_faith", "other_faiths", "houses", "bonded",
] as const;
export type Cible = (typeof CIBLES)[number];

export interface LigneDEffet {
  qui: Cible;
  echelle: EchelleDeLoi;
  /** De −2 à 2, jamais 0 sauf pour une thèse contestée, gardée pour mémoire. */
  delta: number;
  /** Une référence relue, ou « maison » : un choix de l'auteur, qui se discute. */
  source: string;
}

const MAISON = "maison";
const L = (qui: Cible, echelle: EchelleDeLoi, delta: number, source = MAISON): LigneDEffet => ({ qui, echelle, delta, source });

export const EFFETS_DES_EDITS: Readonly<Record<Politique, readonly LigneDEffet[]>> = {
  price_cap: [L("buyers", "purse", 1), L("sellers", "purse", -1), L("guild", "purse", -1)],
  monopoly: [L("guild", "purse", 2), L("guild", "rank", 1), L("sellers", "purse", -2), L("buyers", "purse", -1)],
  tax: [L("sellers", "purse", -1), L("buyers", "purse", -1)],
  ban: [L("smugglers", "purse", 1), L("sellers", "purse", -2), L("buyers", "liberty", -1)],
  requisition: [L("arms", "safety", 1), L("sellers", "purse", -2), L("sellers", "liberty", -1)],
  licensed: [L("guild", "rank", 1), L("sellers", "liberty", -1)],
  state_run: [L("sellers", "purse", -2)],
};

export const EFFETS_DES_TRACES_LOIS: Readonly<Record<CleDeTraceLoi, readonly LigneDEffet[]>> = {
  public_granaries: [L("workers", "safety", 1), L("outcasts", "safety", 1), L("owners", "purse", -1)],
  birth_law: [L("workers", "liberty", -1), L("houses", "liberty", -2)],
  birth_reward: [L("workers", "purse", 1)],
  charter: [L("everyone", "liberty", 1), L("council", "rank", 1), L("arms", "rank", -1)],
  strong_rule: [L("arms", "rank", 1), L("everyone", "liberty", -1), L("council", "rank", -2), L("houses", "rank", -1)],
  standing_army: [L("arms", "purse", 1), L("arms", "rank", 1), L("workers", "purse", -1)],
  debt_relief: [L("workers", "purse", 1), L("outcasts", "purse", 1), L("owners", "purse", -1)],
  religious_peace: [L("other_faiths", "safety", 2), L("first_faith", "rank", -1)],
  persecution: [L("minorities", "liberty", -2), L("minorities", "safety", -1), L("minorities", "rank", -1)],
  inquisition: [L("temple", "rank", 1), L("other_faiths", "safety", -2), L("school", "liberty", -2)],
  revenge_oath: [L("arms", "rank", 1)],
  debt_bondage: [L("owners", "purse", 1), L("workers", "safety", -1), L("outcasts", "liberty", -2)],
  forest_law: [L("workers", "liberty", -1), L("outcasts", "purse", -1)],
  magic_ban: [L("school", "liberty", -2), L("temple", "rank", 1)],
  abolition: [L("bonded", "liberty", 2), L("owners", "purse", -1)],
  imposed_unions: [L("workers", "liberty", -1), L("houses", "liberty", -1)],
  free_unions: [L("workers", "liberty", 1), L("houses", "rank", -1)],
  // V4-330 (§4.5) : les lois de famille ne pèsent que là où l'usage les contredit encore (`loisQueLUsageContredit`).
  one_spouse: [L("workers", "liberty", 1), L("clergy", "rank", 1), L("owners", "rank", -1), L("houses", "rank", -1)],
  equal_shares: [L("workers", "purse", 1), L("owners", "purse", -1), L("owners", "rank", -1), L("houses", "purse", -1), L("houses", "rank", -1)],
  entail: [L("owners", "safety", 1), L("houses", "rank", 1), L("workers", "purse", -1)],
  no_bride_price: [L("workers", "liberty", 1), L("owners", "purse", -1), L("houses", "purse", -1)],
  // V4-333 (§5.7) : le plafond ne rend pas les possédants plus riches (effet nul sur leur bourse) ; l'enclosure, si.
  wage_cap: [L("workers", "purse", -1), L("workers", "liberty", -1)],
  enclosure: [L("workers", "purse", -2), L("outcasts", "purse", -2), L("owners", "purse", 1)],
};

/** Une forme de servitude admise : qui est tenu y perd tout, qui le tient y gagne. */
export const EFFETS_DE_LA_SERVITUDE: Readonly<Record<FormeDeServitude, readonly LigneDEffet[]>> = {
  chattel: [L("bonded", "liberty", -2), L("bonded", "rank", -2), L("owners", "purse", 1), L("workers", "purse", -1)],
  serfdom: [L("workers", "liberty", -2), L("owners", "purse", 1)],
  debt_bondage: [L("outcasts", "liberty", -2), L("workers", "safety", -1), L("owners", "purse", 1)],
  indenture: [L("outcasts", "liberty", -1), L("owners", "purse", 1)],
  penal_labour: [L("bonded", "liberty", -2), L("outcasts", "safety", -1)],
  corvee: [L("workers", "liberty", -1), L("workers", "purse", -1)],
  war_captives: [L("bonded", "liberty", -2), L("arms", "purse", 1)],
  temple_servitude: [L("bonded", "liberty", -1), L("temple", "purse", 1)],
};

/** Un commerce de l'ombre : ses vendeurs sont à l'écart ; le clergé gagne à le voir interdit. */
export const EFFETS_DU_VICE: Readonly<Record<Exclude<StatutLegal, "free">, readonly LigneDEffet[]>> = {
  taxed: [L("outcasts", "purse", -1)],
  regulated: [L("outcasts", "liberty", -1)],
  state_run: [L("outcasts", "purse", -1), L("smugglers", "purse", -1)],
  banned: [L("outcasts", "purse", -1), L("outcasts", "safety", -1), L("workers", "liberty", -1), L("smugglers", "purse", 1), L("clergy", "rank", 1)],
};

/**
 * V4-340 (§7.2) — sur qui pèse chaque assiette. Le clergé et le rang n'y sont
 * que là où personne n'échappe : une exemption est une ligne absente. Toute
 * personne qui travaille la terre n'a pas son métier sur la page : la classe
 * qui travaille porte la récolte avec elle.
 */
export const EFFETS_DE_L_IMPOT: Readonly<Record<Assiette, readonly LigneDEffet[]>> = {
  heads: [L("workers", "purse", -2), L("outcasts", "purse", -2)],
  land: [L("owners", "purse", -1)],
  land_tenancy: [L("workers", "purse", -1), L("tillers", "purse", -1)],
  harvest: [L("workers", "purse", -1), L("tillers", "purse", -1)],
  gates: [L("merchants", "purse", -1)],
  sales: [L("everyone", "purse", -1)],
  trades: [L("crafts", "purse", -1)],
};

const EFFETS_SANS_SOLDE: readonly LigneDEffet[] = [L("arms", "purse", -2), L("arms", "rank", -1)];

const EFFETS_D_UN_REFUS: readonly LigneDEffet[] = [L("everyone", "rank", -1), L("everyone", "liberty", -1)];

/** La valeur qu'une loi heurte là où elle est haute : ce qui rend un tort intolérable (§2.9, « la norme violée »). */
export const NORME_HEURTEE: Readonly<Partial<Record<Politique | CleDeTraceLoi | "bondage", Valeur>>> = {
  monopoly: "commerce",
  ban: "freedom",
  requisition: "law",
  state_run: "commerce",
  birth_law: "kinship",
  charter: "rank",
  strong_rule: "freedom",
  debt_relief: "oath",
  religious_peace: "purity",
  persecution: "openness",
  inquisition: "freedom",
  debt_bondage: "mutual_aid",
  magic_ban: "knowledge",
  abolition: "rank",
  imposed_unions: "union_choice",
  free_unions: "kinship",
  one_spouse: "rank",
  equal_shares: "rank",
  entail: "mutual_aid",
  no_bride_price: "kinship",
  wage_cap: "freedom",
  enclosure: "mutual_aid",
  bondage: "freedom",
};

export const lignesDe = (l: Loi): readonly LigneDEffet[] =>
  l.sorte === "edict" ? EFFETS_DES_EDITS[l.politique] : l.sorte === "trace" ? EFFETS_DES_TRACES_LOIS[l.trace] : l.sorte === "bondage" ? EFFETS_DE_LA_SERVITUDE[l.forme] : l.sorte === "vice" ? EFFETS_DU_VICE[l.statut] : l.sorte === "fiscal" ? EFFETS_DE_L_IMPOT[l.assiette] : l.sorte === "unpaid" ? EFFETS_SANS_SOLDE : EFFETS_D_UN_REFUS;

export function normeHeurtee(l: Loi): Valeur | null {
  if (l.sorte === "refusal" || l.sorte === "fiscal" || l.sorte === "unpaid") return null;
  if (l.sorte === "vice") return l.statut === "banned" ? "pleasure" : null;
  return NORME_HEURTEE[l.sorte === "edict" ? l.politique : l.sorte === "trace" ? l.trace : "bondage"] ?? null;
}

// ——— Qui est visé ———————————————————————————————————————————————————————————

/** Ce que vend chaque métier de la carte, d'après la racine de son nom ; un métier écrit à la main qu'on ne connaît pas ne vend rien de visé. */
const DENREES_DU_METIER: readonly (readonly [RegExp, readonly FamilleDeDenree[]])[] = [
  [/^(paysan|fermi|cultiv|vigner|brasseu)/, ["grain", "produce", "drink"]],
  [/^(eleveu|berg|bouch)/, ["livestock", "meat", "cloth"]],
  [/^p[eê]cheu/, ["fish"]],
  [/^(mineu|forgeron)/, ["iron"]],
  [/^saunier/, ["salt"]],
  [/^(bucheron|charpentier)/, ["timber"]],
  [/^carrier/, ["stone"]],
  [/^(orfevre|joailli)/, ["precious", "luxury"]],
  [/^(artisan|tisserand|tanneu|coutur)/, ["cloth", "craft"]],
  [/^(commercant|marchand)/, ["spices", "cloth", "craft", "luxury", "drink", "salt"]],
  [/^(herborist|apothicaire)/, ["remedies"]],
];
const sansAccent = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Une dizaine de métiers, lus des centaines de milliers de fois par histoire : on ne relit chaque nom qu'une fois. */
const DEJA_LUS = new Map<string, readonly FamilleDeDenree[]>();
const DEJA_LUS_MAX = 500;

export function denreesDuMetier(cle: string): readonly FamilleDeDenree[] {
  const lues = DEJA_LUS.get(cle);
  if (lues) return lues;
  const nom = sansAccent(cle);
  const denrees = DENREES_DU_METIER.find(([motif]) => motif.test(nom))?.[1] ?? [];
  if (DEJA_LUS.size < DEJA_LUS_MAX) DEJA_LUS.set(cle, denrees);
  return denrees;
}

const GUILDES: ReadonlySet<string> = new Set<CleDInstitution>(["merchant_guild", "craft_guilds"]);
const classeDe = (g: Groupe): Classe | null => (g.genre === "class" ? (g.cle as Classe) : g.genre === "institution" ? INSTITUTIONS[g.cle as CleDInstitution].classe : null);
const institution = (g: Groupe, cle: CleDInstitution) => g.genre === "institution" && g.cle === cle;

const DE_LA_TERRE: ReadonlySet<FamilleDeDenree> = new Set(["grain", "produce", "livestock"]);
/** Le métier qui vend des épices est celui qui revend tout ; un tisserand vend aussi du drap, sans commercer. */
const DU_NEGOCE: ReadonlySet<FamilleDeDenree> = new Set(["spices"]);
const DES_ATELIERS: ReadonlySet<FamilleDeDenree> = new Set(["cloth", "craft", "iron", "precious", "timber", "stone"]);
const vendUneDe = (g: Groupe, familles: ReadonlySet<FamilleDeDenree>) => {
  if (g.genre !== "trade") return false;
  const siennes = denreesDuMetier(g.cle);
  // Qui revend de tout ou élève des bêtes n'est pas d'un atelier.
  if (familles === DES_ATELIERS && siennes.some((f) => DU_NEGOCE.has(f) || DE_LA_TERRE.has(f))) return false;
  return siennes.some((f) => familles.has(f));
};

/** Ce groupe est-il celui que la ligne vise ? Une institution porte l'intérêt de sa classe, en plus du sien. */
export function estVise(g: Groupe, qui: Cible, l: Loi): boolean {
  // Un refus ne se pèse que pour le groupe qui a demandé : la contestation le nomme.
  if (l.sorte === "refusal") return true;
  const famille = l.sorte === "edict" ? l.famille : null;
  const vend = g.genre === "trade" && famille !== null && denreesDuMetier(g.cle).includes(famille);
  switch (qui) {
    case "everyone":
      // Qui porte les armes du pouvoir ne se sent ni protégé ni privé par une loi sur le pouvoir ; qui est tenu n'y est pas compté.
      return g.genre !== "band" && g.genre !== "bonded" && classeDe(g) !== "arms";
    case "owners":
    case "workers":
    case "clergy":
    case "arms":
    case "outcasts":
      return classeDe(g) === qui && !GUILDES.has(g.cle);
    case "sellers":
      return vend;
    case "guild":
      return g.genre === "institution" && GUILDES.has(g.cle);
    case "buyers":
      // On achète ce qui nourrit quand on n'a que son salaire ; le reste, quand on a de quoi.
      return !vend && (classeDe(g) === "workers" || classeDe(g) === "outcasts" || (g.genre === "trade" && famille !== null && FAMILLES_NOURRICIERES.has(famille))) && !GUILDES.has(g.cle);
    case "smugglers":
      return institution(g, "smugglers");
    case "tillers":
      return vendUneDe(g, DE_LA_TERRE);
    case "merchants":
      return institution(g, "merchant_guild") || vendUneDe(g, DU_NEGOCE);
    case "crafts":
      return institution(g, "craft_guilds") || vendUneDe(g, DES_ATELIERS);
    case "council":
      return institution(g, "town_council");
    case "temple":
      return institution(g, "temple_order") || institution(g, "faith_tribunal");
    case "school":
      return institution(g, "school");
    case "minorities":
      return g.genre === "people";
    // Les groupes de foi gardent l'ordre des données : la première est celle du plus grand nombre, jamais cachée.
    case "first_faith":
      return g.genre === "faith" && !g.secret && g.part >= 0.5;
    case "other_faiths":
      return g.genre === "faith" && (g.secret || g.part < 0.5);
    case "houses":
      return g.genre === "house";
    case "bonded":
      return g.genre === "bonded";
  }
}

const borner2 = (v: number) => Math.min(2, Math.max(-2, v));

/** Ce que cette loi fait à ce groupe, sur les quatre échelles. */
export function effetsSur(l: Loi, g: Groupe): EffetsDeLoi {
  const out: EffetsDeLoi = { purse: 0, safety: 0, rank: 0, liberty: 0 };
  for (const x of lignesDe(l)) if (x.delta !== 0 && estVise(g, x.qui, l)) out[x.echelle] = borner2(out[x.echelle] + x.delta);
  return out;
}
