import { z } from "zod";
import type { Biome } from "./biomes";
import { deriveSeed } from "./seed";

/**
 * V4-40 (specs/histoire-du-monde.md §17) — le milieu de vie d'une ville : ce
 * que sa terre nourrit, ce que son site ouvre, ce que son sol cache, et
 * comment il s'abîme. Que des données et des fonctions pures ; la simulation
 * s'en sert dans `history/sim/terres.ts`, l'import et le jeu pour les métiers
 * et les marchandises.
 */

/**
 * Le climat moyen d'un biome, quand la carte ne donne pas celui de la ville :
 * température moyenne (°C) et précipitations (0 à 100, l'échelle de
 * `SettlementClimate`). Valeurs du ticket V3.2-187 ; celles qu'il ne donne
 * pas (marin, glacier, forêts humides) sont prises du biome le plus proche.
 */
export const CLIMAT_DU_BIOME: Readonly<Record<Biome, { T: number; P: number }>> = {
  marine: { T: 10, P: 60 },
  hot_desert: { T: 25, P: 8 },
  cold_desert: { T: 5, P: 15 },
  savanna: { T: 22, P: 35 },
  grassland: { T: 12, P: 40 },
  tropical_seasonal_forest: { T: 25, P: 65 },
  temperate_deciduous_forest: { T: 9, P: 60 },
  tropical_rainforest: { T: 25, P: 85 },
  temperate_rainforest: { T: 9, P: 80 },
  taiga: { T: 1, P: 45 },
  tundra: { T: -5, P: 25 },
  glacier: { T: -10, P: 20 },
  wetland: { T: 10, P: 80 },
};

/** Ce que le sol et les bois donnent. L'ordre est celui des données gardées et des bits du monde indexé : on ajoute à la fin. */
export const RESSOURCES = ["metal", "salt", "timber", "stone", "precious"] as const;
export type Ressource = (typeof RESSOURCES)[number];
export const zRessources = z.array(z.enum(RESSOURCES)).max(RESSOURCES.length);

export const NOM_DE_RESSOURCE: Readonly<Record<Ressource, string>> = { metal: "Métal", salt: "Sel", timber: "Bois", stone: "Pierre", precious: "Métaux précieux et gemmes" };

/** Ce qu'une ville gagne à tirer chaque ressource de sa terre (1 : ce que produit une terre ordinaire). */
export const VALEUR_DE_RESSOURCE: Readonly<Record<Ressource, number>> = { metal: 0.25, salt: 0.2, timber: 0.1, stone: 0.08, precious: 0.4 };
/** Celles qu'un royaume envie à un autre quand il n'en a pas. */
export const RESSOURCES_CONVOITEES: readonly Ressource[] = ["metal", "salt", "precious"];

/** Au-dessus de ces altitudes, des collines, puis des montagnes (mêmes seuils que `economie/familles.ts`). */
const COLLINES = 1_000;
const MONTAGNES = 2_400;

export interface Lieu {
  biome: Biome;
  T: number;
  P: number;
  /** 1 au bord d'un fleuve. */
  riviere: boolean;
  altitude: number;
  cotiere: boolean;
}

/** Le sol de chaque biome, à climat égal : 1 pour une bonne terre à blé. */
const SOL: Readonly<Record<Biome, number>> = {
  marine: 0.6,
  hot_desert: 0.45,
  cold_desert: 0.5,
  savanna: 0.8,
  grassland: 1.15,
  tropical_seasonal_forest: 1,
  temperate_deciduous_forest: 1.1,
  tropical_rainforest: 0.75,
  temperate_rainforest: 0.85,
  taiga: 0.6,
  tundra: 0.35,
  glacier: 0.1,
  wetland: 0.8,
};

/** Un lieu dont la carte ne dit pas le climat prend celui de son biome. */
export function lieuDe(l: { biome: Biome; climate?: { mean_temp_c?: number; precipitation?: number; elevation_m?: number; coastal?: boolean }; river?: boolean; port?: boolean }): Lieu {
  const repli = CLIMAT_DU_BIOME[l.biome];
  return {
    biome: l.biome,
    T: l.climate?.mean_temp_c ?? repli.T,
    P: l.climate?.precipitation ?? repli.P,
    riviere: l.river === true,
    altitude: l.climate?.elevation_m ?? 0,
    cotiere: l.climate?.coastal === true || l.port === true,
  };
}

const entre = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));

/**
 * Ce qu'une terre nourrit, de 0,03 à 1,3 environ (1 : une bonne terre à blé) :
 * le sol du biome, la chaleur, l'eau et le relief. Un fleuve arrose une terre
 * sèche et enrichit les autres.
 */
export function fertiliteDe(l: Lieu): number {
  const chaleur = l.T <= 24 ? 0.15 + 0.85 * entre(l.T, -5, 8) : 1 - 0.4 * entre(l.T, 24, 32);
  const pluie = l.P <= 85 ? 0.25 + 0.75 * entre(l.P, 0, 45) : 1 - 0.15 * entre(l.P, 85, 100);
  const eau = l.riviere ? Math.max(pluie, 0.8) + 0.15 : pluie;
  const relief = l.altitude >= MONTAGNES ? 0.6 : l.altitude >= COLLINES ? 0.85 : 1;
  return SOL[l.biome] * chaleur * eau * relief;
}

/**
 * Comment une terre trop exploitée cède. L'ordre est celui des données
 * gardées : on ajoute à la fin.
 */
export const NATURES_DE_RUINE = ["exhaustion", "erosion", "salt", "dust", "deforestation"] as const;
export type NatureDeRuine = (typeof NATURES_DE_RUINE)[number];

/** Le titre d'un fait, et ce que cela change à la vie des gens (jamais une explication). */
export const RUINES_DE_TERRE: Readonly<Record<NatureDeRuine, { titre: string; etat: string; usage: string }>> = {
  exhaustion: { titre: "Terres épuisées", etat: "Champs épuisés", usage: "Les champs d'ici rendent peu ; on en a laissé la moitié en friche, et le pain est mêlé d'autre chose." },
  erosion: { titre: "Pentes ravinées", etat: "Pentes ravinées", usage: "La terre des pentes est descendue avec les pluies ; la roche affleure et des murets s'écroulent sur des champs perdus." },
  salt: { titre: "Champs rongés par le sel", etat: "Champs salés", usage: "Une croûte blanche couvre les champs trop arrosés ; les canaux y passent encore, et rien n'y pousse." },
  dust: { titre: "Labours partis en poussière", etat: "Terres en poussière", usage: "Le vent lève la terre des labours ; la poussière entre sous les portes et des fermes sont abandonnées." },
  deforestation: { titre: "Forêts rasées", etat: "Forêts rasées", usage: "On va chercher le bois à plus d'une journée ; les collines sont nues et les crues montent plus haut qu'avant." },
};

const FORETS: ReadonlySet<Biome> = new Set(["tropical_seasonal_forest", "temperate_deciduous_forest", "tropical_rainforest", "temperate_rainforest", "taiga"]);
export const estForet = (b: Biome): boolean => FORETS.has(b);

export function natureDeRuine(l: Lieu): NatureDeRuine {
  if (l.riviere && l.P < 30) return "salt";
  if (l.altitude >= COLLINES) return "erosion";
  if (estForet(l.biome)) return "deforestation";
  if (l.P < 45) return "dust";
  return "exhaustion";
}

/** À quelle vitesse une terre s'use, de 0,3 (limons d'un fleuve tempéré) à 1,5. */
export function fragiliteDe(l: Lieu): number {
  let f = 0.6;
  if (l.P < 35) f += 0.3;
  if (l.riviere && l.P < 30) f += 0.2;
  if (l.altitude >= COLLINES) f += 0.35;
  if (l.biome === "tropical_rainforest") f += 0.4;
  if (l.T < 0) f += 0.2;
  if (l.riviere && l.P >= 45) f -= 0.25;
  return Math.min(1.5, Math.max(0.3, f));
}

/** Les bois repoussent bien plus lentement qu'un champ ne se repose. */
export const reposDe = (l: Lieu): number => (natureDeRuine(l) === "deforestation" ? 0.6 : 1);

const DESERTS: ReadonlySet<Biome> = new Set(["hot_desert", "cold_desert"]);

/** La chance que la terre d'une ville porte chaque ressource, d'après le relief et le biome. */
export function chanceDeRessource(r: Ressource, l: Lieu): number {
  const relief = l.altitude >= MONTAGNES ? 2 : l.altitude >= COLLINES ? 1 : 0;
  switch (r) {
    case "metal":
      return [0.05, 0.25, 0.5][relief];
    case "salt":
      return DESERTS.has(l.biome) ? 0.25 : l.cotiere ? 0.12 : 0.03;
    case "timber":
      return estForet(l.biome) ? 0.55 : 0;
    case "stone":
      return [0.08, 0.35, 0.6][relief];
    case "precious":
      return [0.01, 0.06, 0.12][relief];
  }
}

/**
 * Les ressources d'une ville, à graine fixe : chaque ressource a son tirage,
 * en ajouter une ne change pas les autres. `connues` : ce que la carte dit
 * elle-même ; `muettes` : les ressources que la carte ne donne nulle part, les
 * seules que l'on tire alors.
 */
export function ressourcesDe(graine: number, siteId: string, l: Lieu, connues: readonly Ressource[] = [], muettes: readonly Ressource[] = RESSOURCES): Ressource[] {
  return RESSOURCES.filter((r) => connues.includes(r) || (muettes.includes(r) && deriveSeed(graine, "ressource", siteId, r) / 0x1_0000_0000 < chanceDeRessource(r, l)));
}

/** Un métier et son poids, tels que le bloc Ville les garde. Les noms s'affichent tels quels. */
export interface PartDeMetier {
  key: string;
  share: number;
}

/**
 * Les métiers d'une ville d'après sa terre et sa taille : qui creuse, qui
 * pêche, qui coupe du bois. Rien de tiré : la terre décide.
 */
export function metiersDe(l: Lieu, ressources: readonly Ressource[], population: number, port: boolean): PartDeMetier[] {
  const grande = population >= 20_000 ? 2 : population >= 2_000 ? 1 : 0;
  const f = fertiliteDe(l);
  const parts: PartDeMetier[] = [
    { key: "paysan·ne", share: Math.max(5, Math.round((f >= 0.45 ? 40 : 18) - 10 * grande)) },
    { key: "artisan·e", share: 12 + 6 * grande },
    { key: "commerçant·e", share: 6 + 5 * grande },
    { key: "journalier·ère", share: 10 },
  ];
  if (f < 0.6 || l.biome === "grassland" || l.biome === "savanna") parts.push({ key: "éleveur·euse", share: f < 0.45 ? 22 : 12 });
  if (l.cotiere || l.riviere || l.biome === "wetland") parts.push({ key: "pêcheur·euse", share: l.cotiere ? 18 : 7 });
  if (port) parts.push({ key: "marin", share: 10 + 3 * grande });
  if (ressources.includes("metal")) parts.push({ key: "mineur·euse", share: 20 }, { key: "forgeron·ne", share: 8 });
  if (ressources.includes("salt")) parts.push({ key: "saunier·ère", share: 16 });
  if (ressources.includes("timber")) parts.push({ key: "bûcheron·ne", share: 14 });
  if (ressources.includes("stone")) parts.push({ key: "carrier·ère", share: 11 });
  if (ressources.includes("precious")) parts.push({ key: "orfèvre", share: 7 });
  return parts;
}
