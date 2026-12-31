import type { TypeDArme, ZoneDuCorps } from "@/src/core/plume/anatomie";

/**
 * V4-390 — Les mots de la violence, par type de dégâts et par zone du corps. Deux crans seulement : le cran sobre n'en
 * lit aucun. Au cran cru, une zone qui manque à la table prend la forme du cran romancé.
 */
export const NOMS_DES_ZONES: Readonly<Record<ZoneDuCorps, { le: string; a: string }>> = {
  crane: { le: "le crâne", a: "au crâne" },
  tete: { le: "la tête", a: "à la tête" },
  gorge: { le: "la gorge", a: "à la gorge" },
  cou: { le: "le cou", a: "au cou" },
  poitrine: { le: "la poitrine", a: "à la poitrine" },
  poitrail: { le: "le poitrail", a: "au poitrail" },
  ventre: { le: "le ventre", a: "au ventre" },
  abdomen: { le: "l'abdomen", a: "à l'abdomen" },
  flanc: { le: "le flanc", a: "au flanc" },
  echine: { le: "l'échine", a: "à l'échine" },
  epaule: { le: "l'épaule", a: "à l'épaule" },
  bras: { le: "le bras", a: "au bras" },
  jambe: { le: "la cuisse", a: "à la cuisse" },
  patte: { le: "la patte", a: "à la patte" },
  aile: { le: "l'aile", a: "à l'aile" },
  queue: { le: "la queue", a: "à la queue" },
  corps: { le: "le corps", a: "en travers du corps" },
};

/** Le cran romancé : la blessure est nommée, sans s'attarder. */
export const VERBES_DE_PLAIE: Readonly<Record<TypeDArme, { verbe: string; plaie: string }>> = {
  slashing: { verbe: "entaille", plaie: "une entaille" },
  piercing: { verbe: "perce", plaie: "une plaie étroite" },
  bludgeoning: { verbe: "meurtrit", plaie: "une meurtrissure" },
};

type ParZone = Readonly<Record<TypeDArme, Readonly<Partial<Record<ZoneDuCorps, string>>>>>;

/** Le cran cru, après « lui » ou « te » : ce que fait le coup. */
export const ATTEINTES: ParZone = {
  slashing: {
    gorge: "tranche la gorge", cou: "tranche le cou", ventre: "ouvre le ventre", abdomen: "ouvre l'abdomen", flanc: "ouvre le flanc en grand", epaule: "fend l'épaule jusqu'à l'os",
    bras: "ouvre le bras jusqu'à l'os", jambe: "ouvre la cuisse jusqu'à l'os", patte: "taillade la patte", aile: "déchire l'aile", queue: "taillade la queue", corps: "ouvre le corps en long",
  },
  piercing: {
    gorge: "transperce la gorge", cou: "transperce le cou", poitrine: "transperce la poitrine", poitrail: "transperce le poitrail", ventre: "perce le ventre de part en part", abdomen: "perce l'abdomen de part en part",
    flanc: "transperce le flanc", epaule: "traverse l'épaule", bras: "traverse le bras", jambe: "traverse la cuisse", patte: "traverse la patte", aile: "troue l'aile", queue: "traverse la queue", corps: "traverse le corps de part en part", tete: "transperce la tête",
  },
  bludgeoning: {
    crane: "fracasse le crâne", tete: "écrase la tête", poitrine: "enfonce la poitrine", echine: "brise l'échine", flanc: "écrase le flanc", epaule: "écrase l'épaule", bras: "écrase le bras", jambe: "écrase la cuisse",
    patte: "écrase la patte", aile: "broie l'aile", queue: "écrase la queue", corps: "broie le corps",
  },
};

/** Le cran cru : ce qui se voit de la plaie. */
export const PLAIES: ParZone = {
  slashing: {
    gorge: "la gorge tranchée", cou: "le cou tranché", ventre: "le ventre ouvert", abdomen: "l'abdomen ouvert", flanc: "le flanc grand ouvert", epaule: "l'épaule fendue jusqu'à l'os",
    bras: "le bras ouvert jusqu'à l'os", jambe: "la cuisse ouverte jusqu'à l'os", patte: "la patte tailladée", aile: "l'aile déchirée", queue: "la queue tailladée", corps: "le corps ouvert en long",
  },
  piercing: {
    gorge: "la gorge transpercée", cou: "le cou transpercé", poitrine: "la poitrine transpercée", poitrail: "le poitrail transpercé", ventre: "le ventre percé de part en part", abdomen: "l'abdomen percé de part en part",
    flanc: "le flanc transpercé", epaule: "l'épaule traversée", bras: "le bras traversé", jambe: "la cuisse traversée", patte: "la patte traversée", aile: "l'aile trouée", queue: "la queue traversée", corps: "le corps percé de part en part", tete: "la tête transpercée",
  },
  bludgeoning: {
    crane: "le crâne fracassé", tete: "la tête écrasée", poitrine: "la poitrine enfoncée", echine: "l'échine brisée", flanc: "le flanc écrasé", epaule: "l'épaule écrasée", bras: "le bras écrasé", jambe: "la cuisse écrasée",
    patte: "la patte écrasée", aile: "l'aile broyée", queue: "la queue écrasée", corps: "le corps broyé",
  },
};

/** Sans zone à nommer : une vase, une forme inconnue, ou ce qui n'est pas une arme. */
export const CORPS_SANS_ZONE: Readonly<Record<string, Readonly<Record<"romantic" | "raw", string>>>> = {
  slashing: { romantic: "des entailles partout", raw: "le corps lacéré" },
  piercing: { romantic: "des trous partout", raw: "le corps percé de toutes parts" },
  bludgeoning: { romantic: "des traces de coups partout", raw: "le corps écrasé sous les coups" },
  fire: { romantic: "des brûlures partout", raw: "le corps calciné" },
  cold: { romantic: "du givre partout", raw: "le corps gelé jusqu'au cœur" },
  lightning: { romantic: "des brûlures en ramure", raw: "le corps noirci par la foudre" },
  acid: { romantic: "des brûlures d'acide partout", raw: "le corps rongé par l'acide" },
  poison: { romantic: "le corps raidi par le poison", raw: "le corps gonflé par le poison" },
  necrotic: { romantic: "le corps flétri", raw: "le corps desséché, comme vidé" },
  radiant: { romantic: "des brûlures blanches", raw: "le corps brûlé à blanc" },
  psychic: { romantic: "sans une marque visible", raw: "sans une marque, les traits tordus" },
  thunder: { romantic: "le corps brisé par le choc", raw: "le corps disloqué par le choc" },
  force: { romantic: "le corps brisé par le choc", raw: "le corps disloqué" },
};
