import { describe, expect, it } from "vitest";
import type { FonctionTenue } from "../fonctions/fonction";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CastPerson } from "./casting";
import { tortDuFiefConvoite, tortsDesFiefs, tortsDesIntendants } from "./fiefs";
import { DEFAULT_WRONGS_BLOCK_DATA, zWrong } from "./wrongs";

const page = MONDE_ESSAI.sites[0]!.settlement as SettlementBlockData;
const enGuerre = { ...page, history_present: { ...page.history_present, war: "war:3:a" } } as SettlementBlockData;
const g = (id: string, archetype: string, p: Partial<CastPerson> = {}): CastPerson => ({ id, siteId: "v", motive: null, archetype, poles: {}, isPlayer: false, ...p });
const avide = { poles: { altruism_selfishness: -70 } };
const fief: FonctionTenue = { fonction: { id: "lord:v", genre: "lord", objet: "fief", nom: "Le fief", cityId: "v", quartier: "market", gens: 300, decisions: {} }, depuis: 1, aCompter: 2, duCp: 0, coffreCp: 0 };
const base = { cityId: "v", week: 60, bloc: DEFAULT_WRONGS_BLOCK_DATA };

describe("V4-364 — ce que font naître les fiefs", () => {
  it("une personne noble et avide veut le fief du personnage, une seule fois ; une personne juste, non", () => {
    const p = { ...base, playerId: "pj", tenues: [fief], gens: [g("aude", "noble"), g("brun", "noble", avide)] };
    const t = tortDuFiefConvoite(p)!;
    expect(zWrong.parse(t)).toEqual(t);
    expect(t).toMatchObject({ kind: "dispossession", victimId: "brun", authorId: "pj" });
    expect(tortDuFiefConvoite({ ...p, week: 90, bloc: { __v: 1, live: [t], past: [] } })).toBeNull();
    expect(tortDuFiefConvoite({ ...p, gens: [g("aude", "noble")] })).toBeNull();
    expect(tortDuFiefConvoite({ ...p, tenues: [] })).toBeNull();
    expect(tortDuFiefConvoite({ ...p, tenues: [{ ...fief, fonction: { ...fief.fonction, cityId: "ailleurs" } }] })).toBeNull();
  });

  it("la guerre au loin, une intendance peut voler : la victime le sait, personne ne sait qui ; en paix, rien", () => {
    const nobles = Array.from({ length: 40 }, (_, k) => g(`n${k}`, "noble"));
    const gens = [...nobles, ...Array.from({ length: 40 }, (_, k) => g(`m${k}`, "marchand_etabli"))];
    expect(tortsDesIntendants({ ...base, gens, settlement: page })).toEqual([]);
    const torts = tortsDesIntendants({ ...base, gens, settlement: enGuerre });
    expect(torts.length).toBeGreaterThan(2);
    expect(torts.length).toBeLessThan(30);
    for (const t of torts) {
      expect(zWrong.parse(t)).toEqual(t);
      expect(t).toMatchObject({ kind: "theft", knownBy: [] });
    }
    expect(new Set(torts.map((t) => t.authorId)).size).toBe(torts.length);
    // La même intendance ne vole pas deux fois la même histoire.
    expect(tortsDesIntendants({ ...base, week: 61, gens, settlement: enGuerre, bloc: { __v: 1, live: torts, past: [] } }).filter((t) => torts.some((x) => x.victimId === t.victimId))).toEqual([]);
    expect(tortsDesFiefs({ ...base, gens, settlement: enGuerre, playerId: null, tenues: [] })).toEqual(torts);
  });
});
