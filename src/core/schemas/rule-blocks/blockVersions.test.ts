import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFormula } from "../../formula/parser";
import { BLOCK_VERSIONS, currentBlockVersion, upgradeBlockData, upgradeBlockRows, type BlockVersionRegistry } from "./blockVersions";
import { parseBlockData } from "./blocks";
import { zEffectsV1 } from "../../rules/spellForm";
import { zEffectPayload } from "./effectVocabulary";

/**
 * V4-61 (ADR 0152 §7) — relire une fiche écrite dans une ancienne forme de
 * bloc. Aucune famille n'a encore de version 2 : le registre de test porte
 * un exemple de relecture `effects` v1 → v2, sur Simulacre de vie (SRD
 * 5.2.1, `data/srd/spell-effects-2024.json`). V4-55 écrira la vraie.
 */

const SRD = JSON.parse(readFileSync(new URL("../../../../data/srd/spell-effects-2024.json", import.meta.url), "utf8")) as Record<string, { effect: { formula: string; grant?: string } }>;

/** Le bloc `effects` v1 de Simulacre de vie, tel que l'import SRD l'écrit (`mergeSpellEffects`). */
const SIMULACRE_V1 = zEffectsV1.parse({
  effects: [{ id: "false-life", formula: parseFormula(SRD["false-life"].effect.formula), grant: SRD["false-life"].effect.grant }],
});

/** Une relecture d'exemple : `grant: temp_hp` devient l'effet `temp_hp` du vocabulaire commun. */
function effetsV1VersV2(data: unknown): unknown {
  const v1 = zEffectsV1.parse(data);
  const premier = v1.effects[0];
  if (!premier?.formula || premier.grant !== "temp_hp") throw new Error("exemple limité aux PV temporaires");
  return { targets: { kind: "self" }, effects: [{ action: "temp_hp", who: "self", amount: premier.formula }] };
}

const REGISTRE: BlockVersionRegistry = { effects: { current: 2, upgrades: { 1: effetsV1VersV2 } } };

describe("upgradeBlockData", () => {
  it("relit Simulacre de vie, bloc `effects` v1, dans la forme v2 du vocabulaire commun", () => {
    const r = upgradeBlockData("effects", 1, SIMULACRE_V1, REGISTRE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.version).toBe(2);
    const v2 = zEffectPayload.parse(r.data);
    expect(v2.effects).toEqual([{ action: "temp_hp", who: "self", amount: SIMULACRE_V1.effects[0].formula }]);
  });

  it("enchaîne les relectures v1 → v2 → v3 dans l'ordre", () => {
    const registre: BlockVersionRegistry = {
      effects: { current: 3, upgrades: { 1: (d) => ({ ...(d as object), v2: true }), 2: (d) => ({ ...(d as object), v3: true }) } },
    };
    expect(upgradeBlockData("effects", 1, {}, registre)).toEqual({ ok: true, version: 3, data: { v2: true, v3: true } });
  });

  it("un bloc déjà à jour, ou sans registre, est rendu tel quel", () => {
    expect(upgradeBlockData("effects", 2, { x: 1 }, REGISTRE)).toEqual({ ok: true, version: 2, data: { x: 1 } });
    expect(upgradeBlockData("weapon", 1, { x: 1 }, REGISTRE)).toEqual({ ok: true, version: 1, data: { x: 1 } });
  });

  it("refuse une version plus récente que le code, ou un maillon manquant, sans deviner", () => {
    expect(upgradeBlockData("effects", 3, {}, REGISTRE)).toEqual({ ok: false, reason: "« effects » en version 3 : plus récente que ce que le code sait lire (2)." });
    expect(upgradeBlockData("effects", 0, {}, REGISTRE).ok).toBe(false);
    const trou: BlockVersionRegistry = { effects: { current: 3, upgrades: { 1: (d) => d } } };
    expect(upgradeBlockData("effects", 1, {}, trou)).toEqual({ ok: false, reason: "« effects » : aucune relecture de la version 2 vers la 3." });
  });

  it("une relecture qui lève devient un refus nommé, pas une panne", () => {
    const r = upgradeBlockData("effects", 1, { effects: [] }, REGISTRE);
    expect(r).toEqual({ ok: false, reason: "« effects » v1 → v2 : exemple limité aux PV temporaires" });
  });
});

describe("le registre réel", () => {
  it("V4-55 : la fiche de sort est en version 2", () => {
    expect(currentBlockVersion("spell_casting")).toBe(2);
    expect(currentBlockVersion("effects")).toBe(2);
    expect(currentBlockVersion("weapon")).toBe(1);
  });

  it("parseBlockData relit avant de valider : Simulacre de vie en v1 se lit en v2, une v1 donnée pour une v2 est refusée", () => {
    const r = parseBlockData("effects", SIMULACRE_V1, 1);
    expect(r.ok).toBe(true);
    if (r.ok) expect((r.data as { effects: unknown[] }).effects).toEqual([{ action: "temp_hp", who: "self", amount: SIMULACRE_V1.effects[0].formula }]);
    expect(parseBlockData("effects", SIMULACRE_V1, 2).ok).toBe(false);
    expect(Object.keys(BLOCK_VERSIONS).sort()).toEqual(["effects", "prerequisites", "spell_casting", "stat_block", "subclass_features"]);
  });
});

describe("upgradeBlockRows", () => {
  it("relit les lignes de base, écarte et signale celle qui ne se relit pas", () => {
    const lignes = [
      { block_type: "effects", schema_version: 1, data: SIMULACRE_V1 as unknown },
      { block_type: "effects", schema_version: 7, data: {} as unknown },
      { block_type: "description", data: { segments: [] } as unknown },
    ];
    const r = upgradeBlockRows(lignes, REGISTRE);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].schema_version).toBe(2);
    expect(zEffectPayload.safeParse(r.rows[0].data).success).toBe(true);
    expect(r.rows[1]).toBe(lignes[2]);
    expect(r.rejected).toEqual([{ blockType: "effects", reason: "« effects » en version 7 : plus récente que ce que le code sait lire (2)." }]);
  });
});
