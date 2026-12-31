import type { AbstractWorld } from "../../world";
import { grandMonde } from "../grandMondeEssai";
import { GENRES_DE_LIEU, type LieuDAventure } from "../lieuxAventure";
import { lieuxDuResume } from "../pagesDesLieux";
import { simulateHistory } from "../simulate";

/** Les lieux où s'essaient les donjons (V4-356, V4-357) : pour les tests seulement. */
const base = grandMonde();
export const monde: AbstractWorld = { ...base, cultures: [{ id: "c-1", name: "Skips", species: { key: "dwarf" } } as AbstractWorld["cultures"][number]], sites: base.sites.map((s) => ({ ...s, cultureId: "c-1" })) };
export const resume = simulateHistory(monde, { years: 500 }).summary!;
const vrais = lieuxDuResume(resume);
/** Le petit monde n'a presque que des lazarets : chaque genre reçoit aussi six lieux, avec le fait qui le ferait naître. */
const FAIT: Record<LieuDAventure["genre"], string> = { camp: "uprising", village: "famine", lazaret: "epidemic", forteresse: "war", temple: "schism", tombeau: "state_fall", ville_morte: "ruin", mine: "economic_era", antre: "power_end" };
export const lieux: LieuDAventure[] = [
  ...vrais,
  ...GENRES_DE_LIEU.flatMap((genre) => vrais.slice(0, 6).map((l, k): LieuDAventure => ({ ...l, genre, id: `${l.id}:${genre}`, factId: `${FAIT[genre]}:${l.year}:${l.anchorSiteId}${genre === "antre" ? `:${["dragon", "undead_lord", "guardian"][k % 3]}` : ""}` }))),
];
export const profond: AbstractWorld = { ...monde, profondeur: "profonds", lieuxProfonds: "nombreux" };

/** Le budget de rencontre du SRD 5.2.1, tel que `scripts/write-encounter-budget-2024.ts` l'écrit en base : niveau, faible, modérée, élevée. */
export const BUDGET_SRD = (
  [
  [1, 50, 75, 100],
  [2, 100, 150, 200],
  [3, 150, 225, 400],
  [4, 250, 375, 500],
  [5, 500, 750, 1100],
  [6, 600, 1000, 1400],
  [7, 750, 1300, 1700],
  [8, 1000, 1700, 2100],
  [9, 1300, 2000, 2600],
  [10, 1600, 2300, 3100],
  [11, 1900, 2900, 4100],
  [12, 2200, 3700, 4700],
  [13, 2600, 4200, 5400],
  [14, 2900, 4900, 6200],
  [15, 3300, 5400, 7800],
  [16, 3800, 6100, 9800],
  [17, 4500, 7200, 11700],
  [18, 5000, 8700, 14200],
  [19, 5500, 10700, 17200],
  [20, 6400, 13200, 22000],
  ] as const
).map(([level, low, moderate, high]) => ({ level, low, moderate, high }));
