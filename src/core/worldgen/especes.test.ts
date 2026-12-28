import { describe, expect, it } from "vitest";
import srd from "../../../data/srd/srd-2024.json";
import { especeDe, especesDeLEnfant } from "./especes";
import { TRAITS_TRANSMIS, tirerLesTraits, type TraitsPhysiques } from "./traits";

const INCONNUE = { species: null, ancestries: [] };
const part = <T>(liste: readonly T[], garde: (t: T) => boolean) => liste.filter(garde).length / liste.length;

describe("especesDeLEnfant — V4-34", () => {
  const enfants = Array.from({ length: 400 }, (_, i) => especesDeLEnfant(`e${i}`, INCONNUE, ["elf", "orc"]));

  it("a les règles d'un seul parent, à parts égales et à graine fixe, et l'autre comme ascendance", () => {
    for (const e of enfants) expect([e.species, ...e.ancestries].sort()).toEqual(["elf", "orc"]);
    expect(part(enfants, (e) => e.species === "elf")).toBeGreaterThan(0.4);
    expect(part(enfants, (e) => e.species === "elf")).toBeLessThan(0.6);
    expect(especesDeLEnfant("e1", INCONNUE, ["elf", "orc"])).toEqual(enfants[1]);
  });

  it("une espèce déjà choisie reste ; deux lignages d'une même espèce n'en font qu'une ; un parent inconnu ne compte pas", () => {
    expect(especesDeLEnfant("x", { species: "human", ancestries: [] }, ["elf", "orc"])).toEqual({ species: "human", ancestries: ["elf", "orc"] });
    expect(especesDeLEnfant("x", INCONNUE, ["elven-lineage-drow", "elven-lineage-high-elf"]).ancestries).toEqual([]);
    expect(especesDeLEnfant("x", INCONNUE, [null, "gnome"])).toEqual({ species: "gnome", ancestries: [] });
    expect(especesDeLEnfant("x", INCONNUE, [null, null])).toEqual(INCONNUE);
  });

  it("reconnaît chaque espèce et chaque lignage du SRD 2024 par sa clé", () => {
    for (const s of srd.Species) expect(especeDe(s.index)?.cle ?? "human").toBe(s.index);
    for (const s of srd.Subspecies) expect(especeDe(s.index)?.cle).toBe(s.species.index);
  });
});

describe("le physique de deux espèces — V4-34", () => {
  const de = (id: string, species: string, ancestries: string[], parents?: TraitsPhysiques[]) => tirerLesTraits({ id, texte: "", peuples: [], especes: { species, ancestries }, ...(parents ? { parents } : {}) });

  it("chaque trait vient de l'un ou de l'autre parent : l'enfant d'une naine et d'un orc", () => {
    const enfants = Array.from({ length: 300 }, (_, i) => {
      const parents = [de(`m${i}`, "dwarf", []), de(`p${i}`, "orc", [])];
      return { parents, traits: de(`e${i}`, "dwarf", ["orc"], parents) };
    });
    for (const k of [0, 1]) expect(part(enfants, ({ parents, traits }) => TRAITS_TRANSMIS.some((t) => traits[t] === parents[k]![t] && traits[t] !== parents[1 - k]![t]))).toBeGreaterThan(0.85);
    expect(enfants.every(({ traits }) => traits.ancestry === "orc")).toBe(true);
  });

  it("sans parent sous la main, tire chez les deux espèces ; une seule espèce n'a pas de marque", () => {
    const foule = Array.from({ length: 300 }, (_, i) => de(`x${i}`, "dwarf", ["goliath"]));
    expect(part(foule, (t) => t.stature === "short")).toBeGreaterThan(0.35);
    expect(part(foule, (t) => t.stature === "very_tall")).toBeGreaterThan(0.3);
    expect(de("x", "dwarf", []).ancestry).toBeUndefined();
  });

  it("un enfant de drakéide a des cheveux, sauf s'il en a la peau à écailles", () => {
    const foule = Array.from({ length: 200 }, (_, i) => de(`d${i}`, "human", ["dragonborn"]));
    expect(part(foule, (t) => t.skin === "scaled")).toBeGreaterThan(0.3);
    for (const t of foule) expect(t.hair_color === undefined).toBe(t.skin === "scaled");
  });

  it("une page qui nomme l'espèce l'emporte sur la fiche", () => {
    expect(tirerLesTraits({ id: "x", texte: "Un nain", peuples: [], especes: { species: "orc", ancestries: [] } }).stature).toBe("short");
  });
});
