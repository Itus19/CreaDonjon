import { nomDeLaBande } from "@/src/i18n/bandesFr";
import { SeededRng } from "../dice/rng";
import { cranDuRapport, rapportDeVie, villeDesServices } from "../economie/services";
import { toitDansLaVille, type GenreDeToit } from "../economie/logement";
import type { PersonalityPoleKey, WorldviewPoleKey } from "../psyche/keys";
import type { PalierDeVie } from "../rules/servicesSrd";
import type { PersonalityBlockData } from "../schemas/blocks/personality";
import type { SettlementBlockData, SettlementWealth } from "../schemas/blocks/settlement";
import type { WorldviewBlockData } from "../schemas/blocks/worldview";
import type { LifeArchetype } from "./archetypes";
import type { BandeDeVille } from "./bandes";
import { deriveSeed } from "./seed";
import { ADMISE, statutDeForme } from "./servitude";
import { institutionDeLaPersonne, type PersonneDeSociete } from "./societeEnVille";
import { dettesDeCorpsAdmises, quiNeRendPas, type Creancier, type EtapeDuDefaut, type Surete } from "./credit";
import { secoursDe, type Bond, type PorteDuSecours, type Secteur } from "./travail";
import { travailDeLaPage } from "./travailEnVille";
import { statutDeLaPersonne, type StatutDUnePersonne } from "./servitudeEnVille";

/**
 * V4-221 (specs/vie-du-monde.md §16) — la condition matérielle d'une personne :
 * ce dont elle manque, et ce que ce manque la pousse à faire. La psyché dit ce
 * qu'elle veut et garde le dernier mot : une ligne rouge ne cède jamais.
 *
 * Rien n'est stocké (règle 16). Le tirage donne à la personne un rang fixe,
 * qui ne dépend que de sa graine et de son archétype ; la ville du jour (sa
 * richesse, sa famine) décale ce rang pour tout le monde. Une personne ne
 * change donc de condition que si sa ville change, ou si une intrigue la ruine.
 *
 * Module PUR.
 */

export const AISANCES = ["destitute", "poor", "enough", "comfortable", "wealthy"] as const;
export type Aisance = (typeof AISANCES)[number];

export interface Condition {
  aisance: Aisance;
  /** V4-335 : `surete` et `defaut` là où l'on sait comment la ville travaille ; `defaut` : le terme est passé, et voilà ce qui lui arrive. */
  dette: { poids: "light" | "heavy"; envers: Creancier; surete?: Surete; defaut?: Exclude<EtapeDuDefaut["quoi"], "seized"> } | null;
  faim: boolean;
  travail: "steady" | "precarious" | "none";
  /** V4-334 — la porte du secours qui la tient quand elle n'a pas de revenu ; absent : elle en a un, ou aucune porte ne s'ouvre. */
  secours?: PorteDuSecours;
  /** La substance qui lui manque (V4-218) ; `null` : aucune, ou aucune qui se fasse sentir. */
  dependance: { enManque: boolean } | null;
  /** V4-350 — où elle dort ; absent dans un monde où les services sont restés simples. */
  toit?: GenreDeToit;
  /** Son statut servile (V4-219) ; `null` : libre, sans rien de plus à dire. */
  statut: StatutDUnePersonne | null;
}

// ——— La tirer ————————————————————————————————————————————————————————————

/** Sur cent personnes de cet archétype, combien à chaque cran, de la misère à la richesse. */
const PARTS: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  noble: [0, 0, 10, 30, 60],
  marchand_etabli: [0, 10, 35, 40, 15],
  artisan: [2, 20, 50, 25, 3],
  garde: [0, 25, 60, 15, 0],
  pretre: [0, 20, 50, 25, 5],
  personnel_de_lieu: [5, 40, 45, 10, 0],
  journalier: [20, 55, 23, 2, 0],
  pilier_de_bar: [30, 45, 20, 5, 0],
  joueur: [25, 35, 25, 10, 5],
  malfrat: [20, 40, 25, 10, 5],
  vieillard: [15, 35, 35, 12, 3],
  enfant: [10, 30, 40, 15, 5],
  marchand_ambulant: [5, 30, 45, 17, 3],
};
const PARTS_ORDINAIRES = [8, 32, 42, 15, 3] as const;

/** La misère ordinaire d'une ville d'après sa richesse, et ce qu'une famine y ajoute (même échelle que `misere` de l'histoire). */
const MISERE_DE: Record<SettlementWealth, number> = { modeste: 0.35, correcte: 0.1, reputee: 0 };
const MISERE_DE_LA_FAMINE = 0.5;
/** Au-dessus, tout le monde descend d'un cran. */
const VILLE_PAUVRE = 0.3;
/** Une part de gens échappe au malheur de sa ville comme à sa chance. */
export const PART_EPARGNEE = 0.4;

/** V4-349 — qui vit de ses bras : le rapport entre le gage et le prix de la vie d'ici décide de son aisance. */
const VIT_DE_SES_BRAS: ReadonlySet<string> = new Set(["journalier", "personnel_de_lieu", "artisan", "pilier_de_bar"]);

/** Les gens qui vivent de l'embauche du jour. */
const A_LA_JOURNEE: ReadonlySet<string> = new Set(["journalier", "pilier_de_bar", "joueur", "malfrat"]);
const SANS_TRAVAIL: Record<Aisance, number> = { destitute: 0.6, poor: 0.3, enough: 0.1, comfortable: 0, wealthy: 0 };

/**
 * V4-334 (§5.10) — le secteur dont vit chaque métier, là où l'on sait comment
 * la ville travaille ; `null` : celui qui pèse le plus ici. Les autres métiers
 * (la garde, le temple, la table d'auberge) gardent une place stable.
 */
const SECTEUR_DU_METIER: Readonly<Record<string, Secteur | null>> = { journalier: null, pilier_de_bar: null, artisan: "workshops", marchand_etabli: "trade", marchand_ambulant: "trade" };
const SANS_PLACE_STABLE: ReadonlySet<Bond> = new Set(["wage", "putting_out"]);
/** Là où la main asservie fait l'ouvrage, qui est libre et pauvre n'en trouve presque pas (§5.12). */
const SANS_OUVRAGE_LIBRE = 2;

/** Sur dix personnes, sept ont des parents dans leur ville (choix maison). */
const A_DES_SIENS = 0.7;

const cran = (a: Aisance): number => AISANCES.indexOf(a);
/** Un bon gage fait vivre modestement et mettre de côté, jamais mieux. */
const MODESTE = AISANCES.indexOf("enough");
const famineEnCours = (ville: SettlementBlockData): boolean => ville.history_present?.famine != null && ville.history_present.famine.end === null;

/** La graine d'une personne écrite au wiki ou d'un notable, qui n'en a pas de sienne. */
export const graineDeLaCondition = (ville: Pick<SettlementBlockData, "seed">, id: string): number => deriveSeed(ville.seed, "personne", id);

export interface PersonneDeCondition {
  seed: number;
  archetype: string | null;
  /** Son âge et l'âge adulte de son espèce, s'ils sont connus ; sinon, elle est tenue pour adulte (sauf l'archétype « enfant »). */
  age?: number;
  adulte?: number;
  /** Elle tient le lieu où on la croise. */
  chef?: boolean;
  /** Une intrigue l'a ruinée : elle a tout perdu. */
  ruinee?: boolean;
  /** Une intrigue l'a prise parce qu'elle n'avait plus rien (condition `in_need`) : elle garde ce manque, même une fois devenue une page. */
  demunie?: boolean;
  /** Sa dose lui manque en ce moment (V4-218) ; l'appelant le sait, la ville non. */
  enManque?: boolean;
}

export const estAdulte = (p: Pick<PersonneDeCondition, "archetype" | "age" | "adulte">): boolean => p.archetype !== "enfant" && (p.age === undefined || p.age >= (p.adulte ?? 18));

/** V4-39 — la même personne, telle que la société de sa ville la lit. */
export const personneDeSociete = (p: PersonneDeCondition, ville: SettlementBlockData): PersonneDeSociete => {
  const adulte = estAdulte(p);
  return { seed: p.seed, archetype: p.archetype, adulte, tenue: statutDeCondition(p, ville) === "enslaved" };
};

const statutDeCondition = (p: PersonneDeCondition, ville: SettlementBlockData): StatutDUnePersonne | null =>
  statutDeLaPersonne({ seed: p.seed, age: p.age ?? (estAdulte(p) ? 30 : 0), adulte: p.adulte ?? 18, chef: p.chef === true }, ville);

/** La condition d'une personne dans sa ville : même personne, même ville, même condition. */
export function conditionDe(p: PersonneDeCondition, ville: SettlementBlockData): Condition {
  const rng = new SeededRng(deriveSeed(p.seed, "condition"));
  // Tous les tirages d'abord, dans un ordre fixe : aucun ne dépend de la ville.
  const de = () => rng.nextInt(10_000) / 10_000;
  const [uAisance, uVille, uFamine, uDette, uPoids, uEnvers, uTravail, uParente, uSurete] = [de(), de(), de(), de(), de(), de(), de(), de(), de()];

  const adulte = estAdulte(p);
  const statut = statutDeCondition(p, ville);
  const famine = famineEnCours(ville);

  const parts = (p.archetype ? PARTS[p.archetype] : undefined) ?? PARTS_ORDINAIRES;
  let rang = 0;
  let cumul = parts[0];
  while (rang < 4 && uAisance * 100 >= cumul) cumul += parts[++rang]!;
  const services = p.archetype !== null && VIT_DE_SES_BRAS.has(p.archetype) ? villeDesServices(ville) : null;
  if (services) {
    // V4-349 (§10.3) : la ville n'atteint qui vit de ses bras que par ce rapport ; les vivres d'une disette y sont déjà.
    const pas = cranDuRapport(rapportDeVie(services));
    if (pas < 0 || rang < MODESTE) rang += pas;
  } else {
    if (MISERE_DE[ville.wealth] + (famine ? MISERE_DE_LA_FAMINE : 0) > VILLE_PAUVRE && uVille >= PART_EPARGNEE) rang -= 1;
    if (famine && uFamine >= PART_EPARGNEE) rang -= 1;
    if (ville.wealth === "reputee" && uVille >= PART_EPARGNEE) rang += 1;
  }
  // V4-39 : une institution ne laisse pas un des siens dans la misère, sauf si une intrigue l'y a mis.
  if (rang < 1 && institutionDeLaPersonne(personneDeSociete(p, ville), ville) !== null) rang = 1;
  if (p.ruinee || p.demunie || statut === "enslaved") rang = 0;
  const aisance = AISANCES[Math.min(4, Math.max(0, rang))]!;

  const tenue = statut === "enslaved" || !adulte;
  const endettee = !tenue && (p.ruinee === true || uDette < (cran(aisance) <= 1 ? 1 / 3 : 1 / 10));
  // V4-39 : dans une ville dont on connaît la société, on ne doit à une guilde que s'il y en a une.
  const guilde = ville.history_present?.society?.institutions.some((x) => x.key === "merchant_guild" || x.key === "craft_guilds") ?? true;
  const envers: Creancier = uEnvers < 0.5 || (uEnvers < 0.75 && !guilde) ? "person" : uEnvers < 0.75 ? "guild" : uEnvers < 0.9 ? "temple" : "state";
  const ici = tenue || p.chef || !p.archetype ? null : travailDeLaPage(ville);
  const vise = ici && p.archetype! in SECTEUR_DU_METIER ? SECTEUR_DU_METIER[p.archetype!]! : undefined;
  const lien = ici && vise !== undefined ? (ici.regimes.find((r) => vise === null || r.secteur === vise)?.regime.bond ?? null) : null;
  const travail =
    lien !== null
      ? lien === "bonded" || SANS_PLACE_STABLE.has(lien)
        ? uTravail < SANS_TRAVAIL[aisance] * (lien === "bonded" ? SANS_OUVRAGE_LIBRE : 1)
          ? "none"
          : "precarious"
        : "steady"
      : tenue || p.chef || !p.archetype || !A_LA_JOURNEE.has(p.archetype)
        ? "steady"
        : uTravail < SANS_TRAVAIL[aisance]
          ? "none"
          : "precarious";
  // V4-334 (§5.5) : qui n'a plus de revenu passe par les portes de sa ville avant les pentes, par la même fonction que le personnage.
  const secours =
    ici && (travail === "none" || p.ruinee || p.demunie)
      ? secoursDe({ desNotres: p.archetype !== "marchand_ambulant", citoyen: p.archetype !== "marchand_ambulant", membreDeGuilde: ["craft_guilds", "merchant_guild"].includes(institutionDeLaPersonne(personneDeSociete(p, ville), ville)?.key ?? ""), parente: uParente < A_DES_SIENS }, ici.ville)
      : null;
  // V4-335 (§5.8) : qui doit beaucoup et n'a plus rien ne rend pas ; l'ordre est celui du personnage. Il ne reste rien à saisir.
  const poids = p.ruinee || uPoids < 0.4 ? "heavy" : "light";
  const surete: Surete = uSurete < 0.4 ? "pledge" : uSurete < 0.6 ? "surety" : "word";
  const neRendPas = endettee && poids === "heavy" && (aisance === "destitute" || (travail === "none" && secours === null));
  const defaut = ici && neRendPas ? quiNeRendPas({ surete, duCp: 1, cache: false, saisissableCp: 0, servitude: dettesDeCorpsAdmises(ville) })[0]!.quoi : null;
  const toit = toitDansLaVille({ seed: p.seed, archetype: p.archetype, adulte, rang: cran(aisance), institution: ville.history_present?.services !== undefined && institutionDeLaPersonne(personneDeSociete(p, ville), ville) !== null, tenue: statut === "enslaved", ruinee: p.ruinee === true }, ville);
  return {
    aisance,
    ...(toit ? { toit } : {}),
    dette: endettee ? { poids, envers, ...(ici ? { surete } : {}), ...(defaut && defaut !== "seized" ? { defaut } : {}) } : null,
    faim: famine && cran(aisance) < cran("enough"),
    travail,
    ...(secours ? { secours } : {}),
    dependance: p.enManque ? { enManque: true } : null,
    statut,
  };
}

// ——— Ce qu'elle pousse à faire ———————————————————————————————————————————

const PRESSION_D_AISANCE: Record<Aisance, number> = { destitute: 60, poor: 30, enough: 10, comfortable: 0, wealthy: 0 };

/** V4-334 — ce que chaque porte retarde du manque : la part de chacun tient presque lieu de revenu, l'aumône presque de rien (choix maison). */
const RETIENT: Readonly<Record<PorteDuSecours, number>> = { common_share: 40, dole: 30, guild_chest: 30, temple_share: 20, kin: 20, alms: 10 };

/** Le manque en un nombre, de 0 à 100, jamais montré. */
export function pression(c: Condition): number {
  const dette = c.dette === null ? 0 : c.dette.poids === "heavy" ? 20 : 10;
  return Math.max(0, Math.min(100, PRESSION_D_AISANCE[c.aisance] + dette + (c.faim ? 15 : 0) + (c.travail === "none" ? 15 : 0) + (c.toit === "street" ? 15 : 0) + (c.dependance?.enManque ? 25 : 0) - (c.secours ? RETIENT[c.secours] : 0)));
}

/** À partir de là, une personne est « dans le besoin » : la condition `in_need` des intrigues, et ce que le récit remarque. */
export const DANS_LE_BESOIN = 50;

/** Ce qu'une offre d'argent gagne au jet de qui propose : de 0 à +5. */
export const bonusDOffre = (c: Condition): number => Math.floor(pression(c) / 20);

/** Liste fermée (§16.3) : ce que le manque peut faire faire. */
export const PENTES = ["take_bribe", "steal", "inform", "join_gang", "leave", "sell_self", "ask_help", "seek_work", "sell_goods", "borrow", "beg"] as const;
export type Pente = (typeof PENTES)[number];
/** V4-274 — les pentes honnêtes : elles n'ont de sens que pour une vie qui avance (`filDeVie.ts`). Ailleurs, on ne les dit pas. */
export const PENTES_DU_FIL: ReadonlySet<Pente> = new Set(["seek_work", "sell_goods", "borrow", "beg"]);

/** Le seuil de pression de chaque pente, pour quelqu'un sans conviction. */
const SEUIL: Record<Pente, number> = { ask_help: 40, take_bribe: 45, inform: 55, leave: 60, steal: 65, join_gang: 70, sell_self: 90, seek_work: 10, sell_goods: 25, borrow: 30, beg: 50 };

/** Ce qu'une conviction à fond (±100) ajoute au seuil. `wealth_honor` : + honneur ; `order_freedom` : + liberté ; `individual_collective` : + collectif. */
const CONVICTIONS: Record<Pente, Partial<Record<WorldviewPoleKey, number>>> = {
  take_bribe: { wealth_honor: 45, order_freedom: -10 },
  steal: { wealth_honor: 35, order_freedom: -15, individual_collective: 15 },
  inform: { wealth_honor: 25, order_freedom: 20, individual_collective: 25 },
  join_gang: { wealth_honor: 25, order_freedom: -25 },
  leave: { individual_collective: 25 },
  sell_self: { order_freedom: 40, wealth_honor: 20 },
  ask_help: { wealth_honor: 20 },
  seek_work: {},
  sell_goods: {},
  borrow: { wealth_honor: 25 },
  beg: { wealth_honor: 30, individual_collective: -10 },
};
/** Et son tempérament : + altruisme, + franchise, − prudence retiennent la main. */
const TEMPERAMENT: Record<Pente, Partial<Record<PersonalityPoleKey, number>>> = {
  take_bribe: { altruism_selfishness: 15, frankness_concealment: 10 },
  steal: { altruism_selfishness: 25, impulse_prudence: -10 },
  inform: { empathy_hardness: 20, frankness_concealment: -5 },
  join_gang: { altruism_selfishness: 15, impulse_prudence: -15 },
  leave: { curiosity_caution: -15 },
  sell_self: {},
  ask_help: { extraversion_reserve: -15 },
  seek_work: {},
  sell_goods: {},
  borrow: { impulse_prudence: -15 },
  beg: { extraversion_reserve: -15 },
};

export interface PsycheDeCondition {
  poles: Partial<Record<PersonalityPoleKey, number>>;
  valeurs: Partial<Record<WorldviewPoleKey, number>>;
  /** Ses lignes rouges et ses limites, telles qu'écrites sur sa fiche. */
  lignes: readonly string[];
}

/** Ce qu'une ligne rouge écrite en clair interdit : un lexique fermé, jamais un jugement de l'IA. */
const LIGNE_ROUGE: Record<Pente, RegExp> = {
  take_bribe: /pot[- ]de[- ]vin|corromp|corrupt|soudoy|achet|a vendre|argent sale/,
  steal: /\bvol(?:er|e|s)?\b|derob|larcin/,
  inform: /denonc|trahi|delat|balanc|livrer/,
  join_gang: /\bbandes?\b|brigand|crimin|hors[- ]la[- ]loi/,
  leave: /quitter|abandonn|partir/,
  sell_self: /libert|esclav|servitude|se vendre|chaine/,
  ask_help: /mendi|demander (?:de l'aide|l'aumone)|quemand/,
  seek_work: /(?!)/,
  sell_goods: /vendre (?:ses|les) (?:biens|outils|meubles)|se separer de/,
  borrow: /emprunt|\bdett|preteur|devoir (?:de l'argent|a)/,
  beg: /mendi|aumone|quemand/,
};
const sansAccents = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Sa fiche dit-elle que cela, jamais ? */
export const ligneRouge = (lignes: readonly string[], pente: Pente): boolean => lignes.some((l) => LIGNE_ROUGE[pente].test(sansAccents(l)));

/** La psyché d'une fiche : ses pôles, ses convictions, ce qu'elle a écrit qu'elle ne ferait jamais. */
export function psycheDeLaFiche(fiche: Pick<PersonalityBlockData, "poles" | "lines" | "limits"> | null, convictions: Pick<WorldviewBlockData, "poles"> | null): PsycheDeCondition {
  return {
    poles: Object.fromEntries((fiche?.poles ?? []).map((x) => [x.key, x.value])),
    valeurs: Object.fromEntries((convictions?.poles ?? []).map((x) => [x.key, x.value])),
    lignes: [...(fiche?.lines ?? []), ...(fiche?.limits ?? [])],
  };
}

/** Les convictions d'une personne calculée, qui n'a pas de fiche : à graine fixe, de −60 à +60. */
export function psycheCalculee(seed: number): PsycheDeCondition {
  const v = (cle: string) => (deriveSeed(seed, "conviction", cle) % 121) - 60;
  return { poles: { altruism_selfishness: v("altruism_selfishness") }, valeurs: { wealth_honor: v("wealth_honor"), order_freedom: v("order_freedom"), individual_collective: v("individual_collective") }, lignes: [] };
}

/** Le seuil de cette personne pour cette pente ; `Infinity` : une ligne rouge, elle ne cède jamais. */
export function seuilDe(pente: Pente, psyche: PsycheDeCondition): number {
  if (ligneRouge(psyche.lignes, pente)) return Infinity;
  const pese = (table: Readonly<Record<string, number | undefined>>, valeurs: Readonly<Record<string, number | undefined>>) => Object.entries(table).reduce((s, [k, p]) => s + ((p ?? 0) * (valeurs[k] ?? 0)) / 100, 0);
  // Même sans scrupule, il faut un manque : jamais sous 5.
  return Math.max(5, SEUIL[pente] + pese(CONVICTIONS[pente], psyche.valeurs) + pese(TEMPERAMENT[pente], psyche.poles));
}

/** Ce qu'une dette impayée ajoute à la pente qu'elle ouvre (choix maison). */
const DE_L_IMPAYE = 15;

/** Cède-t-elle ? Quelqu'un que l'on tient, ou un enfant, ne peut que demander de l'aide (`enfant` : l'appelant le sait). */
export function pente(c: Condition, psyche: PsycheDeCondition, genre: Pente, enfant = false): boolean {
  if ((enfant || c.statut === "enslaved") && genre !== "ask_help") return false;
  // V4-335 : qui se cache d'un créancier part plus vite ; qui va être pris pour sa dette se vend plus vite.
  const pousse = (genre === "leave" && c.dette?.defaut === "flight") || (genre === "sell_self" && c.dette?.defaut === "bonded") ? DE_L_IMPAYE : 0;
  return pression(c) + pousse >= seuilDe(genre, psyche);
}

/** Se vendre n'existe que là où la loi reconnaît une telle vente. */
export const venteDeSoiPossible = (ville: SettlementBlockData): boolean => {
  const loi = ville.history_present?.bondage?.law;
  return loi !== undefined && (statutDeForme(loi, "debt_bondage") === ADMISE || statutDeForme(loi, "chattel") === ADMISE);
};

/** La bande qu'on peut rejoindre d'ici (V4-216) : la première que l'histoire connaît sur une route de la ville ; `null` : aucune. */
export const bandeQuiRecrute = (ville: SettlementBlockData): BandeDeVille | null => ville.history_present?.bands?.[0] ?? null;

/** Les pentes où cette personne en est, la plus facile d'abord. */
export function pentesDe(c: Condition, psyche: PsycheDeCondition, ville: SettlementBlockData, enfant = false): Pente[] {
  return PENTES.filter((g) => !PENTES_DU_FIL.has(g) && (g !== "sell_self" || venteDeSoiPossible(ville)) && (g !== "join_gang" || bandeQuiRecrute(ville) !== null) && pente(c, psyche, g, enfant)).sort((a, b) => SEUIL[a] - SEUIL[b]);
}

/** V4-274 — les onze pentes ouvertes à cette personne, la plus basse d'abord : ce qu'une vie qui avance peut prendre. */
export function pentesDuFil(c: Condition, psyche: PsycheDeCondition, ville: SettlementBlockData, enfant = false): Pente[] {
  return PENTES.filter((g) => (g !== "sell_self" || venteDeSoiPossible(ville)) && (g !== "join_gang" || bandeQuiRecrute(ville) !== null) && pente(c, psyche, g, enfant)).sort((a, b) => seuilDe(a, psyche) - seuilDe(b, psyche));
}

/** Prendrait-elle ce qui n'est pas à elle ? Un malfrat en vit ; les autres, quand le manque l'emporte sur les scrupules. */
export function volerait(p: PersonneDeCondition, ville: SettlementBlockData, psyche: PsycheDeCondition = psycheCalculee(p.seed)): boolean {
  return p.archetype === "malfrat" || pente(conditionDe(p, ville), psyche, "steal", !estAdulte(p));
}

// ——— La routine ——————————————————————————————————————————————————————————

/** La soupe du temple, à midi. */
const SOUPE = { from: 12, to: 14 } as const;

/** La routine teintée par le manque : sans travail, on traîne dans la rue à la porte des ateliers ; affamé, on est à la soupe du temple. */
export function routineTeintee(a: LifeArchetype, c: Pick<Condition, "faim" | "travail">): LifeArchetype {
  if (!c.faim && c.travail !== "none") return a;
  const sansPlace = c.travail === "none" ? a.routine.map((s) => (s.where === "work" ? { ...s, where: "street" as const } : s)) : a.routine;
  return { ...a, routine: c.faim ? [{ where: "temple" as const, ...SOUPE, days: "all" as const, chance: 0.8 }, ...sansPlace] : sansPlace };
}

// ——— Le personnage, vu par les autres ————————————————————————————————————

/**
 * L'aisance que le personnage montre : le train de vie qu'il a vécu (V4-97),
 * qui se lit à sa mise. Jamais sa bourse ni sa fiche (décision de l'auteur du
 * 27 novembre). Sans train de vie connu, il passe pour quelqu'un d'ordinaire.
 */
export function aisanceApparente(vecu: PalierDeVie | null): Aisance {
  switch (vecu) {
    case "mendiant":
    case "miserable":
      return "destitute";
    case "pauvre":
      return "poor";
    case "confortable":
      return "comfortable";
    case "riche":
    case "aristocratique":
      return "wealthy";
    default:
      return "enough";
  }
}

// ——— La dire ————————————————————————————————————————————————————————————

const DE_L_AISANCE: Record<Aisance, string> = {
  destitute: "vit dans la misère",
  poor: "vit pauvrement",
  enough: "a juste assez pour vivre",
  comfortable: "vit à l'aise",
  wealthy: "a de la fortune",
};
const DU_CREANCIER: Record<Creancier, string> = { person: "à quelqu'un d'ici", guild: "à une guilde", temple: "à un temple", state: "au fisc" };
const DE_LA_PENTE: Record<Pente, string> = {
  take_bribe: "prendre un pot-de-vin",
  steal: "voler",
  inform: "dénoncer quelqu'un contre de l'argent",
  join_gang: "se joindre à une bande",
  leave: "tout quitter",
  sell_self: "se vendre pour manger",
  ask_help: "demander de l'aide",
  seek_work: "chercher du travail",
  sell_goods: "vendre ses biens",
  borrow: "emprunter",
  beg: "mendier",
};
const SUR: Record<Surete, string> = { pledge: "contre un gage", surety: "avec une caution", word: "sur sa seule parole" };
const DU_DEFAUT: Record<Exclude<EtapeDuDefaut["quoi"], "seized">, string> = {
  pledge_lost: "Le terme est passé : le gage est perdu.",
  surety_pays: "Le terme est passé : la caution a payé, et lui en veut.",
  bonded: "Le terme est passé : son créancier peut l'asservir jusqu'à ce que la dette soit rendue.",
  flight: "Le terme est passé : on cherche cette personne pour sa dette, et elle évite son créancier.",
};
const PORTE_QUI_TIENT: Record<PorteDuSecours, string> = {
  common_share: "Vit de la part que la commune donne à chacun",
  dole: "Vit du grain que le pouvoir distribue",
  guild_chest: "Vit de la caisse de sa guilde",
  temple_share: "Vit de ce que donne le temple",
  kin: "Vit chez les siens",
  alms: "Vit d'aumônes",
};
const liste = (mots: readonly string[], lien: string): string => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} ${lien} ${mots[mots.length - 1]}`);

/** Ce qui se voit de quelqu'un : à ses habits, à ses joues, à ses mains vides. */
export function conditionVisible(c: Condition): string {
  return `${liste([DE_L_AISANCE[c.aisance], ...(c.faim ? ["a faim"] : []), ...(c.travail === "none" ? ["cherche du travail"] : []), ...(c.toit === "street" ? ["dort dehors"] : [])], "et")}`;
}

/**
 * Réservé au MJ : ce qui se voit, ce qu'elle cache (sa dette), et ce que le
 * manque peut lui faire faire. `apparence` : l'aisance que montre le personnage ;
 * `bande` : celle qu'on peut rejoindre d'ici, pour la nommer.
 */
export function phraseDeLaCondition(c: Condition, pentes: readonly Pente[], apparence: Aisance, bande: BandeDeVille | null = null): string {
  const vu = `${conditionVisible(c)} : cela se voit.`;
  const cache = c.dette ? `Cache une ${c.dette.poids === "heavy" ? "lourde dette" : "dette"} ${DU_CREANCIER[c.dette.envers]}${c.dette.surete ? `, ${SUR[c.dette.surete]}` : ""}.${c.dette.defaut ? ` ${DU_DEFAUT[c.dette.defaut]}` : ""}` : "";
  const secours = c.secours ? `${PORTE_QUI_TIENT[c.secours]}.` : "";
  const gestes = pentes.filter((g) => g !== "ask_help");
  const dose = c.dependance?.enManque ? "Une dose lui manque, et tout ce qui peut la payer est bon à prendre ; cela se voit à son corps, le mot ne se dit pas." : "";
  const pousse = gestes.length > 0 ? `Le manque pourrait lui faire ${liste(gestes.map((g) => (g === "join_gang" && bande ? `rejoindre ${nomDeLaBande(bande.genre, bande.chefs[0]!)}` : DE_LA_PENTE[g])), "ou")}, si l'occasion se présente ; rien n'arrive sans un fait du tour.` : "";
  const aide = pentes.includes("ask_help") && cran(apparence) > cran(c.aisance) ? "Le personnage a l'air mieux loti : cette personne peut oser lui demander de l'aide." : "";
  return [vu.charAt(0).toUpperCase() + vu.slice(1), secours, cache, dose, pousse, aide].filter((x) => x !== "").join(" ");
}

// ——— L'offre d'argent ————————————————————————————————————————————————————

const OFFRE = /pot[- ]de[- ]vin|soudoi|soudoy|graisse\w* la patte|(?:offr\w*|propos\w*|tend\w*|gliss\w*|donn\w*|promet\w*|pay\w*)\b.{0,40}\b(?:\d+ ?p[oacep]\b|pieces?\b|bourse\b|argent\b|or\b|ecus?\b|recompense\b)/;
/** Le personnage offre-t-il de l'argent, dans cette phrase ? */
export const offreDeLArgent = (texte: string): boolean => OFFRE.test(sansAccents(texte));
