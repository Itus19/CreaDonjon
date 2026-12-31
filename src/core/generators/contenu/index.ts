import type { RandomTableData } from "../../tables/types";
import type { GeneratorData } from "../types";
import { CLE_DES_ASSEMBLES, SECTIONS_BUTIN, TABLES_BUTIN, tableDesAssembles } from "./butin";
import { SECTIONS_ECHOPPE, TABLES_ECHOPPE } from "./echoppe";
import { SECTIONS_METEO, TABLES_METEO } from "./meteo";
import { SECTIONS_NOMS, TABLES_NOMS } from "./noms";
import { SECTIONS_PNJ, TABLES_PNJ } from "./pnj";
import { SECTIONS_TAVERNE, TABLES_TAVERNE } from "./taverne";

/**
 * V4-259 (ADR 0196) — Le contenu fourni des générateurs de MJ. Il vit dans le
 * code, pas en base : chaque monde l'a d'emblée, rien ne peut l'effacer, et un
 * tirage ne le transporte pas. Ce que le MJ écrit l'emporte toujours : une
 * section modifiée ou une table de même clé remplace celle d'ici.
 *
 * Ce module pèse lourd : serveur et tests seulement, jamais un composant.
 */

export const SECTIONS_FOURNIES: readonly GeneratorData[] = [
  ...SECTIONS_TAVERNE,
  ...SECTIONS_PNJ,
  ...SECTIONS_NOMS,
  ...SECTIONS_ECHOPPE,
  ...SECTIONS_BUTIN,
  ...SECTIONS_METEO,
];

export const TABLES_FOURNIES: readonly RandomTableData[] = [
  ...TABLES_TAVERNE,
  ...TABLES_PNJ,
  ...TABLES_NOMS,
  ...TABLES_ECHOPPE,
  ...TABLES_BUTIN,
  ...TABLES_METEO,
];

const sectionParCle = new Map(SECTIONS_FOURNIES.map((s) => [s.key, s]));
const tableParCle = new Map(TABLES_FOURNIES.map((t) => [t.key, t]));

export function sectionFournie(key: string): GeneratorData | null {
  return sectionParCle.get(key) ?? null;
}

/** V4-404 : la table des objets assemblés s'écrit à la demande ; sans graine, toujours la même (c'est elle que le MJ ouvre et retouche). */
export function tableFournie(key: string, graine = 0): RandomTableData | null {
  if (key === CLE_DES_ASSEMBLES) return tableDesAssembles(graine);
  return tableParCle.get(key) ?? null;
}

/**
 * Une section jamais remplie : telle que l'outil la crée (`registry.ts`), un
 * seul emplacement vers « nouvelle-table ». Si l'entité porte vraiment une
 * table de ce nom, la personne s'en sert : la section est la sienne.
 */
export function sectionVierge(data: GeneratorData, clesDesTables: ReadonlySet<string>): boolean {
  const [seul, ...autres] = data.slots;
  return (
    autres.length === 0 &&
    seul !== undefined &&
    "table" in seul &&
    seul.key === "resultat" &&
    seul.table === "nouvelle-table" &&
    data.template === "{resultat}" &&
    !clesDesTables.has("nouvelle-table")
  );
}
