import { SeededRng } from "../dice/rng";
import type { Climate } from "../weather/climate";
import { periodeDe, type PeriodeDuLieu } from "../nature/periode";
import type { Biome } from "../worldgen/biomes";
import { deriveSeed } from "../worldgen/seed";
import { TETES_MAX, type EspeceDeTroupeau, type Troupeau } from "./troupeauEtat";

/**
 * V4-385 (`specs/societes.md` §5.9) — le troupeau qui croît : des têtes par
 * espèce et par âge, un pas par saison, à graine fixe. Jamais bête par bête.
 * Rien ici ne sait qui le tient : le personnage et un PNJ ont le même calcul.
 *
 * Trois sources :
 * [H] *The Anonymous Husbandry* (Angleterre, XIIIe siècle), trad. E. Lamond,
 *     1890 : ce qu'un domaine attend de ses bêtes.
 * [F] Otte et Chilonda, *Cattle and small ruminant production systems in
 *     sub-Saharan Africa*, FAO, 2002 : ce que donne vraiment l'élevage
 *     traditionnel (taux de mise bas, pertes, âge au premier petit).
 * [S] SRD 5.2.1, denrées et montures : le prix d'une bête.
 * Le reste est un choix maison, dit à sa ligne. Module PUR.
 */
interface Espece {
  /** Petits par femelle et par mise bas ; pour la truie, ceux qui passent le sevrage. */
  petits: number;
  /** Les saisons où l'on met bas ; sous les tropiques, le début des pluies (et la saison sèche pour qui a deux portées). */
  naissances: readonly PeriodeDuLieu[];
  /** En saisons : l'âge où elle rapporte. */
  adulteA: number;
  /** Par an, sans que rien n'accable le pays : ce qu'on perd des petits la première année, et des autres ensuite. */
  meurentPetits: number;
  meurentAdultes: number;
  /** En unités de gros bétail : ce qu'elle mange, rapporté à une vache. */
  ugb: number;
  /** La part de sa ration qui n'est pas de l'herbe, à acheter en toute saison. */
  grain: number;
  prixCp: number;
  /** Ce que donne une femelle par an, bien nourrie. */
  laitCp: number;
  laineCp: number;
  oeufsCp: number;
}

export const TABLE: Readonly<Record<EspeceDeTroupeau, Espece>> = {
  // [H] un veau par vache et par an, quarante semaines ; [F] 0,6 en vrai : entre les deux. Pertes [F] : 22 % des veaux, 6 à 8 % des vaches. Premier veau à quatre ans [F], trois ans en pays d'herbe (maison).
  cow: { petits: 0.8, naissances: ["spring", "wet"], adulteA: 12, meurentPetits: 0.22, meurentAdultes: 0.07, ugb: 1, grain: 0, prixCp: 1000, laitCp: 450, laineCp: 0, oeufsCp: 0 },
  // [F] 113 % de mises bas × 1,08 petit ; 27 % des agneaux, 12 % des brebis ; vingt et une semaines [H].
  ewe: { petits: 1.2, naissances: ["spring", "wet"], adulteA: 4, meurentPetits: 0.27, meurentAdultes: 0.12, ugb: 0.12, grain: 0, prixCp: 200, laitCp: 50, laineCp: 40, oeufsCp: 0 },
  // [F] 116 % × 1,30 ; 28 % des chevreaux, 12 % des chèvres. Son lait : une fois et demie celui de la brebis (maison).
  goat: { petits: 1.5, naissances: ["spring", "wet"], adulteA: 4, meurentPetits: 0.28, meurentAdultes: 0.12, ugb: 0.12, grain: 0, prixCp: 100, laitCp: 75, laineCp: 0, oeufsCp: 0 },
  // [H] deux portées par an, sept petits au moins ; la moitié passe le sevrage, on les garde un an, et la moitié de la ration se donne à l'auge (maison).
  sow: { petits: 3.5, naissances: ["spring", "autumn", "wet", "dry"], adulteA: 4, meurentPetits: 0.2, meurentAdultes: 0.1, ugb: 0.2, grain: 0.5, prixCp: 300, laitCp: 0, laineCp: 0, oeufsCp: 0 },
  // [H] un poulain par an, quarante-neuf semaines ; en vrai, deux juments sur trois (relevés finlandais et sud-africains). Pertes et âge : maison.
  mare: { petits: 0.65, naissances: ["spring", "wet"], adulteA: 14, meurentPetits: 0.15, meurentAdultes: 0.05, ugb: 1, grain: 0, prixCp: 5000, laitCp: 0, laineCp: 0, oeufsCp: 0 },
  // [H] sept poulets et cent quinze œufs par poule et par an. Prix des œufs, pertes et ration : maison.
  hen: { petits: 7, naissances: ["spring", "wet"], adulteA: 2, meurentPetits: 0.2, meurentAdultes: 0.25, ugb: 0.013, grain: 0.05, prixCp: 2, laitCp: 0, laineCp: 0, oeufsCp: 10 },
};
/*
 * Le lait [H] : 52 deniers par vache et par an, 6 par brebis ; la vache est
 * mise à 4 po 5 pa, la brebis suit le même rapport. La laine : maison.
 * Les unités de gros bétail : table britannique et européenne (vache 1,
 * cheval 1, brebis et chèvre 0,12, porc 0,2, poule 0,013).
 */

/** Une bête sur vingt est un mâle qu'on garde pour la monte. */
const FEMELLES = 0.95;
/** Un petit mange la moitié d'une adulte, et se vend la moitié de son prix. */
const PART_DU_PETIT = 0.5;
/** Un mâle qui mettrait des années à grandir se vend au sevrage, à six mois. */
const SEVRAGE = 2;
const vendAuSevrage = (e: Espece): boolean => e.adulteA > 4;
/** Qui vend ses petits garde de quoi remplacer les mortes, et moitié plus : une mauvaise année finit par venir. */
const REMPLACE = 1.5;
/** Même en gardant tout, on ne loge pas plus de bêtes que trois fois ce que porte la pâture. */
const AU_PLUS = 3;
/** Ce qu'on tire d'une bête : qui l'achète prend sa marge. */
const A_LA_VENTE = 0.8;
/** Par unité de gros bétail et par saison : le droit de pacage, et une personne au gage simple pour quarante. */
const PACAGE_CP = 40;
export const UGB_PAR_BERGER = 40;
/** [S] une journée de nourriture pour bête vaut cinq pièces de cuivre. */
const FOURRAGE_CP = 5 * 90;

/** Ce que les communs d'une ville nourrissent pour qui y mène ses bêtes, foin d'hiver compris, et ce qu'ajoute chaque famille d'une terre à soi. */
const COMMUNS_UGB = 6;
const TERRE_UGB = 8;
const HERBE: Readonly<Record<Biome, number>> = {
  marine: 0.3, hot_desert: 0.3, cold_desert: 0.4, savanna: 1.2, grassland: 1.5, tropical_seasonal_forest: 0.9, temperate_deciduous_forest: 1,
  tropical_rainforest: 0.6, temperate_rainforest: 1, taiga: 0.6, tundra: 0.3, glacier: 0.1, wetland: 0.9,
};
/** Ce que la pâture porte ici, en unités de gros bétail. */
export const patureDe = (biome: Biome, famillesSurSesTerres: number): number => HERBE[biome] * (COMMUNS_UGB + TERRE_UGB * famillesSurSesTerres);

/** L'herbe de la belle saison nourrit un tiers de bêtes en plus : les petits de l'année. */
const BELLE_SAISON = 1.3;
/** Au-dessous, l'herbe ne pousse plus : il faut du foin. */
const GEL_DE_L_HERBE_C = 5;
const SANS_FOIN = 0.25;
const AU_SEC = 0.8;
const SECHERESSE = 0.5;
/** De ce qui ne mange pas, la moitié meurt dans la saison. */
const MEURT_DE_FAIM = 0.5;

/** Une fois sur cent par saison et par espèce, la maladie passe sur tout le pays ; à la gale de 1279, les domaines anglais ont perdu 47 % de leurs moutons en moyenne (P. Slavin, 2016). */
const EPIZOOTIE = 0.01;
const EPIZOOTIE_PREND = 0.45;
/** Par saison, quand la guerre ou une bande tient le pays ; et un vol, plus souvent quand personne ne garde. */
const RAZZIA = 0.12;
const RAZZIA_PREND = 0.3;
const VOL = 0.03;
const VOL_PREND = 0.1;
/** Au-dessus de l'ordinaire, chaque cran de prédateurs prend un centième et demi des têtes par saison, les petits d'abord. */
const PREDATEURS_PRENNENT = 0.015;
const SANS_BERGER = 3;

export const CAUSES_DE_PERTE = ["winter", "drought", "pasture", "epizootic", "raid", "predators", "theft", "age"] as const;
export type CauseDePerte = (typeof CAUSES_DE_PERTE)[number];

/** Ce qu'on fait des bêtes : garder ce que la pâture porte, tout garder et acheter du foin, ou ne garder que de quoi remplacer. */
export const CONDUITES = ["usual", "keep", "sell"] as const;
export type Conduite = (typeof CONDUITES)[number];

export interface PaysDUnTroupeau {
  climat: Climate;
  /** Ce que la pâture porte pour lui, les autres troupeaux de la même main déduits. */
  patureUgb: number;
  secheresse: boolean;
  /** Le cran de la réserve de prédateurs, de 0 à 4. */
  predateurs: number;
  /** La guerre, ou une bande sur ses routes. */
  razzias: boolean;
  /** La graine du pays : une épizootie passe sur tous les troupeaux d'ici à la fois. */
  graineDuPays: number;
}
export interface SoinsDUnTroupeau {
  conduite: Conduite;
  /** Quelqu'un le garde, et on fait les foins. */
  garde: boolean;
  /** Mieux soigné : un quart de pertes en moins. */
  soin: boolean;
}

export interface SaisonDeTroupeau {
  troupeau: Troupeau;
  nes: number;
  pertes: Partial<Record<CauseDePerte, number>>;
  /** Vendues à l'âge, au sevrage, ou avant la mauvaise saison faute de pâture ; payées dans `betesCp`. */
  vendues: number;
  betesCp: number;
  laitCp: number;
  laineCp: number;
  oeufsCp: number;
  pacageCp: number;
  /** Ce qui s'achète pour nourrir, au prix ordinaire. */
  fourrageCp: number;
  /** Ce qu'il faut de bergers, en personnes. */
  bergers: number;
}

export const petitsDe = (t: Troupeau): number => t.jeunes.reduce((n, j) => n + j.tetes, 0);
export const tetesDe = (t: Troupeau): number => t.adultes + petitsDe(t);
export const chargeDe = (t: Troupeau): number => (t.adultes + PART_DU_PETIT * petitsDe(t)) * TABLE[t.espece].ugb;
/** Ce qu'il vaut à l'achat, au prix ordinaire. */
export const valeurDuTroupeau = (t: Troupeau): number => Math.round((t.adultes + PART_DU_PETIT * petitsDe(t)) * TABLE[t.espece].prixCp);

/** La position dans l'année d'une saison du jeu (0 : le printemps du nord) ; six mois plus loin au sud. */
export const phaseDeLaSaison = (saison: number, latitude: number): number => ((((saison % 4) + 4) % 4) + 1) / 4 + (latitude < 0 ? 0.5 : 0);

interface Moment {
  periode: PeriodeDuLieu;
  /** Sous les tropiques, la première des deux saisons de pluie, ou de sec : une portée ne naît qu'une fois. */
  debut: boolean;
  /** Il gèle : l'herbe ne pousse plus. */
  gel: boolean;
  /** La mauvaise saison vient ensuite : on vend ce qu'on ne pourra pas nourrir. */
  avantLaMauvaise: boolean;
}
export function momentDe(climat: Climate, saison: number): Moment {
  const de = (s: number) => periodeDe(climat, phaseDeLaSaison(s, climat.latitude))!;
  const periode = de(saison);
  const tropiques = periode === "wet" || periode === "dry";
  return {
    periode,
    debut: !tropiques || de(saison - 1) !== periode,
    gel: periode === "winter" && climat.meanTempC - climat.seasonalAmplitudeC < GEL_DE_L_HERBE_C,
    avantLaMauvaise: tropiques ? periode === "wet" && de(saison + 1) === "dry" : periode === "autumn",
  };
}

/** Le lait suit les naissances ; les œufs, la belle saison ; la laine se tond une fois, la bête à l'herbe. */
const PART_DU_LAIT: Readonly<Record<PeriodeDuLieu, number>> = { spring: 0.4, summer: 0.4, autumn: 0.15, winter: 0.05, wet: 0.4, dry: 0.1 };
const PART_DES_OEUFS: Readonly<Record<PeriodeDuLieu, number>> = { spring: 0.45, summer: 0.4, autumn: 0.15, winter: 0, wet: 0.25, dry: 0.25 };
const seTond = (m: Moment): boolean => m.periode === "summer" || (m.periode === "dry" && m.debut);

const parSaison = (parAn: number): number => 1 - (1 - parAn) ** 0.25;

/** Une saison d'un troupeau : ce qui vieillit, ce qui naît, ce qui se perd, ce qu'on retire. Même troupeau, mêmes soins, même pays, même graine : même saison. */
export function saisonDeTroupeau(avant: Troupeau, pays: PaysDUnTroupeau, soins: SoinsDUnTroupeau, saison: number, graine: number): SaisonDeTroupeau {
  const e = TABLE[avant.espece];
  const rng = new SeededRng(graine);
  const de = (): number => rng.nextInt(10_000) / 10_000;
  // Un reste se tire : trois brebis et demie, c'en est trois ou quatre.
  const entier = (x: number): number => Math.floor(Math.max(0, x) + de());
  const m = momentDe(pays.climat, saison);
  let adultes = avant.adultes;
  let jeunes = avant.jeunes.map((j) => ({ ...j }));
  const pertes: Partial<Record<CauseDePerte, number>> = {};
  let vendues = 0;
  let betesCp = 0;
  const vendre = (n: number, part: number): void => {
    vendues += n;
    betesCp += n * e.prixCp * part * A_LA_VENTE;
  };
  /** Prend `part` des têtes, les petits de l'année `biais` fois plus souvent. */
  const perdre = (cause: CauseDePerte, part: number, biais = 1): void => {
    if (part <= 0) return;
    let n = 0;
    jeunes = jeunes.flatMap((j) => {
      const p = Math.min(j.tetes, entier(j.tetes * Math.min(1, saison - j.ne < 4 ? part * biais : part)));
      n += p;
      return j.tetes > p ? [{ ...j, tetes: j.tetes - p }] : [];
    });
    const a = Math.min(adultes, entier(adultes * Math.min(1, part)));
    adultes -= a;
    if (n + a > 0) pertes[cause] = (pertes[cause] ?? 0) + n + a;
  };

  // Ce qui naît vient des mères d'avant ; ce qui atteint l'âge se partage ensuite, une moitié de mâles qu'on vend.
  const met = m.debut && e.naissances.includes(m.periode) && adultes >= 2;
  // On ne met à couver que ce que la cour peut nourrir ; une brebis pleine, elle, met bas quoi qu'il arrive.
  const place = avant.espece === "hen" ? Math.max(adultes, (pays.patureUgb * BELLE_SAISON - chargeDe(avant)) / (e.ugb * PART_DU_PETIT)) : Infinity;
  const nes = met ? Math.min(TETES_MAX, entier(Math.min(place, adultes * FEMELLES * e.petits))) : 0;
  const mures = jeunes.reduce((n, j) => n + (saison - j.ne >= e.adulteA ? j.tetes : 0), 0);
  jeunes = jeunes.filter((j) => saison - j.ne < e.adulteA);
  if (mures > 0) {
    const femelles = vendAuSevrage(e) ? mures : entier(mures / 2);
    const garde = Math.min(femelles, soins.conduite === "sell" ? entier(adultes * e.meurentAdultes * REMPLACE) : femelles);
    adultes = Math.min(TETES_MAX, adultes + garde);
    vendre(mures - garde, 1);
  }
  if (vendAuSevrage(e)) {
    for (const j of jeunes) {
      if (saison - j.ne !== SEVRAGE) continue;
      const males = entier(j.tetes / 2);
      j.tetes -= males;
      vendre(males, PART_DU_PETIT);
    }
    jeunes = jeunes.filter((j) => j.tetes > 0);
  }
  if (nes > 0) jeunes = [...jeunes, { ne: saison, tetes: nes }].slice(-20);

  // L'âge, les maladies ordinaires.
  const soin = soins.soin ? 0.75 : 1;
  const charge = () => (adultes + PART_DU_PETIT * jeunes.reduce((n, j) => n + j.tetes, 0)) * e.ugb;
  const [petitsMeurent, adultesMeurent] = [parSaison(e.meurentPetits) * soin, parSaison(e.meurentAdultes) * soin];
  perdre("age", adultesMeurent, petitsMeurent / adultesMeurent);

  // Ce qui passe sur le pays, puis ce qui vient la nuit.
  const exposition = soins.garde ? 1 : SANS_BERGER;
  if ((deriveSeed(pays.graineDuPays, "epizootie", avant.espece, saison) % 10_000) / 10_000 < EPIZOOTIE) perdre("epizootic", EPIZOOTIE_PREND);
  if (pays.razzias && de() < RAZZIA) perdre("raid", RAZZIA_PREND);
  perdre("predators", Math.max(0, pays.predateurs - 2) * PREDATEURS_PRENNENT * exposition * soin, 2);
  if (de() < VOL * exposition) perdre("theft", VOL_PREND);

  // La pâture : ce qu'elle porte cette saison ; le reste s'achète, se vend avant l'hiver, ou meurt.
  const seche = pays.secheresse ? SECHERESSE : 1;
  const mange = 1 - e.grain;
  if (m.avantLaMauvaise) {
    let trop = charge() - pays.patureUgb * (soins.conduite === "keep" ? AU_PLUS : 1);
    for (let k = 0; k < jeunes.length && trop > 0; k++) {
      const j = jeunes[k]!;
      const n = Math.min(j.tetes, Math.ceil(trop / (e.ugb * PART_DU_PETIT)));
      j.tetes -= n;
      trop -= n * e.ugb * PART_DU_PETIT;
      vendre(n, PART_DU_PETIT);
    }
    jeunes = jeunes.filter((j) => j.tetes > 0);
    if (trop > 0) {
      const n = Math.min(adultes, Math.ceil(trop / e.ugb));
      adultes -= n;
      vendre(n, 1);
    }
  }
  const besoin = charge() * mange;
  const porte = pays.patureUgb * seche * (m.gel && !soins.garde ? SANS_FOIN : m.periode === "dry" ? AU_SEC : m.periode === "winter" ? 1 : BELLE_SAISON);
  const manque = Math.max(0, besoin - porte);
  const auge = charge() * e.grain;
  let nourries = 1;
  if (!soins.garde && besoin > 0 && manque > 0) {
    nourries = 1 - manque / besoin;
    perdre(m.gel ? "winter" : pays.secheresse ? "drought" : "pasture", (1 - nourries) * MEURT_DE_FAIM, 1.5);
  }

  const femelles = adultes * FEMELLES * nourries;
  const troupeau: Troupeau = { ...avant, adultes, jeunes };
  return {
    troupeau, nes, pertes, vendues, betesCp: Math.round(betesCp),
    laitCp: Math.round(femelles * e.laitCp * PART_DU_LAIT[m.periode]),
    laineCp: seTond(m) ? Math.round(adultes * e.laineCp * nourries) : 0,
    oeufsCp: Math.round(femelles * e.oeufsCp * PART_DES_OEUFS[m.periode]),
    pacageCp: Math.round(Math.min(besoin, porte) * PACAGE_CP),
    fourrageCp: Math.round((auge + (soins.garde ? manque : 0)) * FOURRAGE_CP),
    bergers: soins.garde ? charge() / UGB_PAR_BERGER : 0,
  };
}

// ——— Ce qui se vend dans un pays ——————————————————————————————————————————————————

const DU_PAYS: Readonly<Record<Biome, readonly EspeceDeTroupeau[]>> = {
  marine: ["ewe", "hen"], hot_desert: ["goat", "hen"], cold_desert: ["ewe", "goat", "mare"], savanna: ["cow", "goat", "hen"], grassland: ["ewe", "cow", "mare", "goat", "hen"],
  tropical_seasonal_forest: ["cow", "sow", "goat", "hen"], temperate_deciduous_forest: ["ewe", "sow", "cow", "goat", "mare", "hen"], tropical_rainforest: ["sow", "goat", "hen"],
  temperate_rainforest: ["ewe", "cow", "sow", "goat", "hen"], taiga: ["goat", "cow", "ewe", "hen"], tundra: ["goat", "ewe"], glacier: [], wetland: ["cow", "sow", "goat", "hen"],
};
/** Les espèces qu'on élève dans ce pays, la plus courante d'abord. */
export const especesDuPays = (biome: Biome): readonly EspeceDeTroupeau[] => DU_PAYS[biome];

/** Un petit troupeau pour commencer, quand on ne dit pas combien. */
export const LOT: Readonly<Record<EspeceDeTroupeau, number>> = { cow: 5, ewe: 10, goat: 10, sow: 3, mare: 3, hen: 12 };

/** Au-dessous de ces poids de viande, en kilos, une bête tient de la poule, puis de la brebis. */
const TAILLES = [{ sous: 5, especes: ["hen"] }, { sous: 100, especes: ["ewe", "goat", "sow"] }, { sous: Infinity, especes: ["cow", "mare"] }] as const;
/** Une bête du monde qui n'est pas dans la table vit comme la plus proche par la taille ; entre deux aussi proches, un tirage fixé pour ce monde. */
export function especeProche(bete: { key: string; meatKg?: number | undefined }, graineDuMonde: number): EspeceDeTroupeau {
  const { especes } = TAILLES.find((t) => (bete.meatKg ?? 0) < t.sous)!;
  return especes[new SeededRng(deriveSeed(graineDuMonde, "espece-proche", bete.key)).nextInt(especes.length)]!;
}
