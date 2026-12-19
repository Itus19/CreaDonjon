import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { varianteDansLaPhrase, type BlocAVariantes } from "./varianteDansLaPhrase";

const effet = (id: string, fr: string) => ({ id, label: { fr } });
const variante = (id: string, fr: string, effetId: string) => ({ id, label: { fr }, effects: [{ action: "saving_throw", on_fail: [{ action: "apply_effect", effect: effetId }] }] });

const cecite: BlocAVariantes = {
  variants: [variante("blinded", "Aveuglé", "blindness"), variante("deafened", "Assourdi", "deafness")],
  durable_effects: [effet("blindness", "Cécité"), effet("deafness", "Surdité")],
};

const malediction: BlocAVariantes = {
  variants: [
    { id: "str", label: { fr: "Force" }, effects: [{ action: "apply_effect", effect: "bestow-curse-str" }] },
    { id: "wis", label: { fr: "Sagesse" }, effects: [{ action: "apply_effect", effect: "bestow-curse-wis" }] },
    { id: "attack", label: { fr: "Désavantage contre le lanceur" }, effects: [{ action: "apply_effect", effect: "bestow-curse-attack" }] },
  ],
  durable_effects: [effet("bestow-curse-str", "Malédiction (Force)"), effet("bestow-curse-wis", "Malédiction (Sagesse)"), effet("bestow-curse-attack", "Malédiction (attaques contre le lanceur)")],
};

describe("varianteDansLaPhrase (V4-195)", () => {
  it("lit le nom de la variante, accents et conjugaison tolérés", () => {
    expect(varianteDansLaPhrase(cecite, "je l'assourdis")).toBe("deafened");
    expect(varianteDansLaPhrase(cecite, "J'aveugle le garde")).toBe("blinded");
  });

  it("lit aussi le nom de l'effet que la variante pose", () => {
    expect(varianteDansLaPhrase(cecite, "je lance une surdité sur le garde")).toBe("deafened");
    expect(varianteDansLaPhrase(cecite, "cecite sur lui")).toBe("blinded");
  });

  it("ignore les mots que toutes les variantes partagent", () => {
    expect(varianteDansLaPhrase(malediction, "je lance Malédiction sur le chef")).toBeNull();
    expect(varianteDansLaPhrase(malediction, "malédiction de sagesse sur le chef")).toBe("wis");
  });

  it("préfère la variante qui a le plus de mots dans la phrase", () => {
    expect(varianteDansLaPhrase(malediction, "qu'il ait du mal à frapper le lanceur : désavantage contre moi")).toBe("attack");
  });

  it("sans variante nommée, ni sans variantes : rien", () => {
    expect(varianteDansLaPhrase(cecite, "je lance le sort sur le garde")).toBeNull();
    expect(varianteDansLaPhrase({ variants: null, durable_effects: [] }, "aveugle")).toBeNull();
    expect(varianteDansLaPhrase(cecite, "")).toBeNull();
  });

  it("un mot court se lit entier, pas comme le début d'un autre", () => {
    const bloc: BlocAVariantes = { variants: [{ id: "str", label: { fr: "Force" }, effects: [] }, { id: "dex", label: { fr: "Dextérité" }, effects: [] }], durable_effects: [] };
    expect(varianteDansLaPhrase(bloc, "par la force")).toBe("str");
    expect(varianteDansLaPhrase(bloc, "il se forcera")).toBeNull();
    expect(varianteDansLaPhrase(bloc, "pour sa dextérité")).toBe("dex");
  });
});

describe("varianteDansLaPhrase sur les fiches du SRD (V4-195)", () => {
  const fiches = JSON.parse(readFileSync("data/srd/spell-effects-2024.json", "utf8")) as Record<string, { payload: BlocAVariantes }>;
  it("Modification d'apparence : l'arme naturelle nommée, les griffes par défaut", () => {
    const bloc = fiches["alter-self"]!.payload;
    expect(varianteDansLaPhrase(bloc, "je me fais pousser des crocs")).toBe("fangs");
    expect(varianteDansLaPhrase(bloc, "des sabots à la place des pieds")).toBe("hooves");
    expect(varianteDansLaPhrase(bloc, "je prends des armes naturelles")).toBe("claws");
    expect(varianteDansLaPhrase(bloc, "pour respirer sous l'eau, adaptation aquatique")).toBe("aquatic");
  });
  it("Assistance : la compétence nommée", () => {
    expect(varianteDansLaPhrase(fiches["guidance"]!.payload, "j'aide Mira pour son test d'athlétisme")).toBe("athletics");
  });
  it("Agrandissement/rapetissement : rapetisser l'ogre", () => {
    expect(varianteDansLaPhrase(fiches["enlarge-reduce"]!.payload, "je rapetisse l'ogre")).toBe("reduce");
  });
});
