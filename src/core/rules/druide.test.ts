import { describe, expect, it } from "vitest";
import {
  competenceDuNom,
  formeSauvageInterrompue,
  formeSauvagePermise,
  heuresDeFormeSauvage,
  metresDuSens,
  modificateursDeForme,
  natureDeForme,
  paliersDeFormeSauvage,
  sortPermisSousForme,
} from "./druide";

const loup = {
  creature_type: "Beast",
  challenge_rating: 0.25,
  armor_class: 12,
  speed: { walk: { value: 12, unit: "m" as const } },
  abilities: { str: 14, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
  senses: { darkvision: "60 ft.", passive_perception: "15" },
  skills: [
    { name: "Skill: Perception", bonus: 5 },
    { name: "Skill: Stealth", bonus: 4 },
  ],
};

describe("Forme sauvage : paliers et formes permises (V4-167)", () => {
  it("suit la table 2024 : 4 formes FP 1/4, 6 formes FP 1/2, 8 formes FP 1 et le vol", () => {
    expect(paliersDeFormeSauvage(2)).toEqual({ connues: 4, frMax: 0.25, vol: false });
    expect(paliersDeFormeSauvage(5)).toEqual({ connues: 6, frMax: 0.5, vol: false });
    expect(paliersDeFormeSauvage(20)).toEqual({ connues: 8, frMax: 1, vol: true });
  });

  it("refuse ce qui n'est pas une Bête, un FP trop haut, le vol avant le niveau 8", () => {
    expect(formeSauvagePermise(natureDeForme(loup), 2)).toEqual({ ok: true });
    expect(formeSauvagePermise({ creature_type: "Humanoid", challenge_rating: 0, vole: false }, 20)).toEqual({ ok: false, reason: "not_beast" });
    expect(formeSauvagePermise({ creature_type: "Beast", challenge_rating: 0.5, vole: false }, 3)).toEqual({ ok: false, reason: "cr_too_high" });
    const chouette = { creature_type: "Beast", challenge_rating: 0, speed: { walk: { value: 1.5, unit: "m" as const }, fly: { value: 18, unit: "m" as const } } };
    expect(formeSauvagePermise(natureDeForme(chouette), 7)).toEqual({ ok: false, reason: "no_fly_yet" });
    expect(formeSauvagePermise(natureDeForme(chouette), 8)).toEqual({ ok: true });
  });

  it("dure la moitié du niveau de Druide en heures, une au moins", () => {
    expect(heuresDeFormeSauvage(2)).toBe(1);
    expect(heuresDeFormeSauvage(7)).toBe(3);
    expect(heuresDeFormeSauvage(20)).toBe(10);
  });
});

describe("Forme sauvage : le profil de la bête sur la fiche", () => {
  const mods = modificateursDeForme(loup, { source: "effect:e1", label: "Forme sauvage (loup)" });
  const vise = (t: string) => mods.find((m) => m.target === t);

  it("pose FOR, DEX, CON, CA et vitesse de la bête, en couche 7, sans toucher INT, SAG, CHA", () => {
    expect(vise("ability.str")).toMatchObject({ op: "set", value: 14, layer: 7 });
    expect(vise("ability.dex")).toMatchObject({ op: "set", value: 15 });
    expect(vise("ability.con")).toMatchObject({ op: "set", value: 12 });
    expect(vise("ability.int")).toBeUndefined();
    expect(vise("ac")).toMatchObject({ op: "set", value: 12 });
    expect(vise("speed")).toMatchObject({ op: "set", value: 40 });
  });

  it("garde le meilleur bonus de compétence (min) et convertit les sens en mètres", () => {
    expect(vise("skill.perception")).toMatchObject({ op: "min", value: 5 });
    expect(vise("skill.stealth")).toMatchObject({ op: "min", value: 4 });
    expect(vise("sense.darkvision")).toMatchObject({ op: "min", value: 18 });
    expect(mods.some((m) => m.target.startsWith("sense.passive"))).toBe(false);
  });

  it("lit les noms et les portées tels que les fiches les écrivent", () => {
    expect(competenceDuNom("Skill: Sleight of Hand")).toBe("sleight_of_hand");
    expect(competenceDuNom("Nage")).toBeNull();
    expect(metresDuSens("18 m")).toBe(18);
    expect(metresDuSens("30 ft.")).toBe(9);
  });
});

describe("Sous forme", () => {
  it("aucun sort, sauf Sorts de bête sans composante coûteuse", () => {
    expect(sortPermisSousForme({ sortsDeBete: false, materielCouteux: false })).toEqual({ ok: false, reason: "wild_shape_no_spell" });
    expect(sortPermisSousForme({ sortsDeBete: true, materielCouteux: true })).toEqual({ ok: false, reason: "wild_shape_costly_material" });
    expect(sortPermisSousForme({ sortsDeBete: true, materielCouteux: false })).toEqual({ ok: true });
  });

  it("la forme tombe sous un état qui neutralise, ou à la mort", () => {
    expect(formeSauvageInterrompue({ conditions: ["prone"] })).toBe(false);
    expect(formeSauvageInterrompue({ conditions: ["unconscious"] })).toBe(true);
    expect(formeSauvageInterrompue({ conditions: [], mort: true })).toBe(true);
  });
});

describe("Formes connues", () => {
  it("une liste vide laisse passer toute forme permise ; sinon, seulement les connues, au nombre du palier", async () => {
    const { formeConnue, avecLaFormeChoisie } = await import("./druide");
    expect(formeConnue([], "wolf", 2)).toBe(true);
    expect(formeConnue(["rat", "spider"], "wolf", 2)).toBe(false);
    expect(formeConnue(["a", "b", "c", "d", "wolf"], "wolf", 2)).toBe(false);
    expect(formeConnue(["a", "b", "c", "d", "wolf"], "wolf", 4)).toBe(true);
    expect(avecLaFormeChoisie([{ action: "transform", form: "rat" }, { action: "temp_hp" }], "wolf")).toEqual([{ action: "transform", form: "wolf" }, { action: "temp_hp" }]);
  });
});

describe("Formes connues à la table (esquisse A)", () => {
  it("ajouter : une Bête permise, pas en double, dans la limite du palier ; retirer : seulement quand le repos long l'a rouvert", async () => {
    const { changerFormesConnues } = await import("./druide");
    const bete = { creature_type: "beast", challenge_rating: 0.25, vole: false };
    expect(changerFormesConnues({ connues: ["rat"], niveau: 2, ajout: { cle: "wolf", nature: bete }, retraitPermis: false })).toEqual({ ok: true, connues: ["rat", "wolf"] });
    expect(changerFormesConnues({ connues: ["rat"], niveau: 2, ajout: { cle: "rat", nature: bete }, retraitPermis: false })).toEqual({ ok: false, reason: "already_known" });
    expect(changerFormesConnues({ connues: ["a", "b", "c", "d"], niveau: 2, ajout: { cle: "wolf", nature: bete }, retraitPermis: false })).toEqual({ ok: false, reason: "too_many" });
    expect(changerFormesConnues({ connues: [], niveau: 2, ajout: { cle: "owl", nature: { ...bete, vole: true } }, retraitPermis: false })).toEqual({ ok: false, reason: "no_fly_yet" });
    expect(changerFormesConnues({ connues: ["rat", "wolf"], niveau: 2, retrait: "rat", retraitPermis: false })).toEqual({ ok: false, reason: "swap_after_long_rest" });
    expect(changerFormesConnues({ connues: ["rat", "wolf"], niveau: 2, retrait: "rat", retraitPermis: true })).toEqual({ ok: true, connues: ["wolf"] });
  });

  it("le vol se lit dans les données d'import comme dans un bloc saisi", async () => {
    const { voleSelonLaFiche } = await import("./druide");
    expect(voleSelonLaFiche({ speed: { walk: "10 ft.", fly: "60 ft." } }, null)).toBe(true);
    expect(voleSelonLaFiche({ speed: { walk: "40 ft." } }, null)).toBe(false);
    expect(voleSelonLaFiche(null, { speed: { walk: { value: 3, unit: "m" }, fly: { value: 18, unit: "m" } } })).toBe(true);
    expect(voleSelonLaFiche(null, null)).toBe(false);
  });
});

describe("Les attaques de la bête, en armes de la fiche", () => {
  it("lit la morsure du loup et la morsure à poison de l'araignée géante", async () => {
    const { armesDeLaForme } = await import("./druide");
    const [morsure] = armesDeLaForme([{ name: "Bite", description: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage. If the target is a Medium or smaller creature, it has the Prone condition." }]);
    expect(morsure).toMatchObject({ id: "forme:bite", label: "Bite", weapon: { damageDice: "1d6", damageType: "piercing", isRanged: false, properties: ["finesse"] }, desEnPlus: [] });
    const [araignee] = armesDeLaForme([{ name: "Bite", description: "Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 7 (2d6) Poison damage." }]);
    expect(araignee!.desEnPlus).toEqual([{ count: 2, faces: 6, bonus: 0, type: "poison" }]);
    expect(armesDeLaForme([{ name: "Web", description: "Dexterity Saving Throw: DC 13." }])).toEqual([]);
  });
});

describe("La phrase du solo", () => {
  const formes = [
    { key: "wolf", noms: ["Loup", "Wolf"] },
    { key: "riding-horse", noms: ["Cheval de selle"] },
    { key: "giant-spider", noms: ["Araignée géante"] },
  ];
  it("lit la forme demandée, ou la demande sans forme connue", async () => {
    const { formeDemandee } = await import("./druide");
    expect(formeDemandee("Je prends la forme du loup et je bondis", formes)).toBe("wolf");
    expect(formeDemandee("forme sauvage : cheval de selle", formes)).toBe("riding-horse");
    expect(formeDemandee("je me transforme en araignée géante", formes)).toBe("giant-spider");
    expect(formeDemandee("je me transforme en ours", formes)).toBe("");
    expect(formeDemandee("j'attaque le loup", formes)).toBeNull();
    expect(formeDemandee("je reprends ma forme", formes)).toBeNull();
  });
  it("lit le retour et le Regain sauvage", async () => {
    const { retourDemande, regainDemande } = await import("./druide");
    expect(retourDemande("Je reprends ma forme et je recule")).toBe(true);
    expect(retourDemande("je redeviens moi-même")).toBe(true);
    expect(retourDemande("je mords le garde")).toBe(false);
    expect(regainDemande("je dépense un emplacement pour regagner une forme sauvage")).toBe("slot_to_use");
    expect(regainDemande("je convertis une forme sauvage en emplacement")).toBe("use_to_slot");
    expect(regainDemande("je lance un sort")).toBeNull();
  });
});
