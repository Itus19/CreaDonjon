import { describe, expect, it } from "vitest";
import { applyPatches } from "./patches";
import { candidatsAuSoin, clesDuSoinEnAttente, regleDeSoin, regleQuiSoigne, sansLeSoinEnAttente, soigneALaFin, soinNommeDansLaPhrase, soinsEnAttente } from "./soinDeFin";
import type { ResolvedFeature } from "./sheet";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zPatch } from "../schemas/rule-blocks/primitives";
import { CIBLE_ORIGINE_OBJET, CLE_PAS_OBJET, CLE_PLACEMENT_OBJET, origineNommee, pasDeLObjet, reglesDOrigine, vitesseDeLObjetDeSort } from "./targeting";

// V4-197 — les briques génériques des domaines du clerc. Données inventées.

describe("la retouche `activation.<id>.follow_up`", () => {
  it("branche une suite sur la réaction de l'autre règle, sans toucher aux autres activations", () => {
    const eclat: ActivationBlockData = {
      activations: [
        { id: "lueur", label: { fr: "Lueur" }, cost: { action: "reaction", resources: [] }, targets: { kind: "self" }, effects: [], variants: null },
        { id: "autre", label: { fr: "Autre" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null },
      ],
      durable_effects: [],
    };
    const patch = zPatch.parse({ rule: "base", field: "activation.lueur.follow_up", value: "lueur-pv" });
    const features: ResolvedFeature[] = [
      { key: "base", label: "Base", source: "subclass:x", modifiers: [], activation: eclat },
      { key: "plus", label: "Plus", source: "subclass:x", modifiers: [], patches: [patch] } as ResolvedFeature,
    ];
    const [a, b] = applyPatches(features)[0]!.activation!.activations;
    expect(a!.follow_up).toBe("lueur-pv");
    expect(b!.follow_up).toBeUndefined();
  });
});

describe("le pas que la règle donne à son objet de sort (`object_move`)", () => {
  it("se lit sur l'objet quand la table des sorts ne le connaît pas : la pose au tour du lancer, le pas ensuite", () => {
    const once = { [CLE_PLACEMENT_OBJET]: "2:0", [CLE_PAS_OBJET]: pasDeLObjet({ placement_m: 9, per_turn_m: 9 }) };
    expect(vitesseDeLObjetDeSort("replique-maison", once, "2:0")).toBe(9);
    expect(vitesseDeLObjetDeSort("replique-maison", { ...once, [CLE_PAS_OBJET]: pasDeLObjet({ placement_m: 18, per_turn_m: 3 }) }, "3:0")).toBe(3);
    expect(vitesseDeLObjetDeSort("replique-maison", { [CLE_PLACEMENT_OBJET]: "2:0" }, "2:0")).toBeNull();
  });
});

describe("lancer depuis son objet de sort (`spell_origin.own_object`)", () => {
  it("les règles des effets qui le permettent, et la phrase qui nomme l'objet après « depuis »", () => {
    expect(reglesDOrigine([{ modifiers: [{ target: CIBLE_ORIGINE_OBJET }], ruleKey: "double" }, { modifiers: [{ target: "ac" }], ruleKey: "autre" }])).toEqual(["double"]);
    expect(origineNommee("Je lance une vague tonnante depuis mon double", "Invocation du double")).toBe(true);
    expect(origineNommee("Je lance une vague tonnante", "Double ethere")).toBe(false);
  });
});

describe("le soin à la fin d'un effet, près de son objet de sort (`on_end.heal_near_own_object`)", () => {
  const clerc = { cle: "clerc", pv: 20, pvMax: 30, pos: { x: 20, y: 0 } };
  const ari = { cle: "ari", pv: 5, pvMax: 30, pos: { x: 1.5, y: 0 } };
  it("le plus blessé parmi le porteur et les alliés près de l'objet ; le porteur à égalité ; personne de blessé : rien", () => {
    expect(soigneALaFin({ porteur: clerc, allies: [ari], objet: { x: 0, y: 0 }, rayonM: 1.5 })).toBe("ari");
    expect(soigneALaFin({ porteur: clerc, allies: [{ ...ari, pos: { x: 6, y: 0 } }], objet: { x: 0, y: 0 }, rayonM: 1.5 })).toBe("clerc");
    expect(soigneALaFin({ porteur: clerc, allies: [{ ...ari, pv: 20 }], objet: { x: 0, y: 0 }, rayonM: 1.5 })).toBe("clerc");
    expect(soigneALaFin({ porteur: { ...clerc, pv: 30 }, allies: [], objet: null, rayonM: 1.5 })).toBeNull();
  });
});

describe("la retouche `durable_effect.<id>.frozen_modifiers`", () => {
  it("ajoute des valeurs figées à la pose à l'effet de l'autre règle", () => {
    const bloc: ActivationBlockData = {
      activations: [],
      durable_effects: [{ id: "double", label: { fr: "Double" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null }],
    };
    const patch = zPatch.parse({ rule: "base", field: "durable_effect.double.frozen_modifiers", value: { append: [{ target: "on_end.heal_near_own_object", op: "add", value: { op: "ref", name: "class.level" } }] } });
    const features: ResolvedFeature[] = [
      { key: "base", label: "Base", source: "subclass:x", modifiers: [], activation: bloc },
      { key: "plus", label: "Plus", source: "subclass:x", modifiers: [], patches: [patch] } as ResolvedFeature,
    ];
    expect(applyPatches(features)[0]!.activation!.durable_effects[0]!.frozen_modifiers).toEqual([{ target: "on_end.heal_near_own_object", op: "add", value: { op: "ref", name: "class.level" } }]);
  });
});

describe("le soin de fin au choix du porteur (esquisse A)", () => {
  const porteur = { cle: "ilsa", pv: 20, pvMax: 38, pos: { x: 0, y: 0 } };
  const brann = { cle: "brann", pv: 12, pvMax: 40, pos: { x: 9, y: 1.5 } };
  const ysolde = { cle: "ysolde", pv: 30, pvMax: 34, pos: { x: 10.5, y: 0 } };
  const loin = { cle: "loin", pv: 1, pvMax: 40, pos: { x: 20, y: 0 } };

  it("les candidats : le porteur partout, ses alliés à portée de l'objet, le plus blessé en tête", () => {
    expect(candidatsAuSoin({ porteur, allies: [ysolde, brann, loin], objet: { x: 9, y: 0 }, rayonM: 1.5 }).map((c) => c.cle)).toEqual(["brann", "ilsa", "ysolde"]);
  });

  it("le soin en attente se pose en clés courtes, se relit dans l'ordre et se retire", () => {
    const once = { autre: "1:0", ...clesDuSoinEnAttente({ ruleKey: "double", stamp: "3:1", montant: 17, ids: ["b", "a"] }) };
    expect(Object.values(once).every((v) => v.length <= 40)).toBe(true);
    expect(soinsEnAttente(once)).toEqual([{ ruleKey: "double", stamp: "3:1", montant: 17, ids: ["b", "a"] }]);
    expect(sansLeSoinEnAttente(once, "double")).toEqual({ autre: "1:0" });
    expect(regleQuiSoigne(regleDeSoin("double"))).toBe("double");
    expect(regleQuiSoigne("rattraper--x")).toBeNull();
  });

  it("solo : la phrase nomme qui soigner", () => {
    expect(soinNommeDansLaPhrase("À la fin, je soignerai Ysolde", ["Brann", "Ysolde la Rousse"])).toBe("Ysolde la Rousse");
    expect(soinNommeDansLaPhrase("j'attaque Ysolde", ["Ysolde"])).toBeNull();
  });
});
