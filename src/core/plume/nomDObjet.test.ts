import { describe, expect, it } from "vitest";
import { ADJECTIF_DE_PROPRIETE, COMPLEMENT_DE_MATIERE, LEXIQUE_DES_OBJETS } from "@/src/i18n/plume/objetsFr";
import { WEAPON_ARMOR_PROFICIENCY_LABELS_FR } from "@/src/i18n/fr";
import { PROPRIETES } from "../butin/proprietes";
import type { ObjetFait } from "../butin/recette";
import { MATIERES } from "../butin/tables";
import { SeededRng } from "../dice/rng";
import { langueTiree } from "../worldgen/langue";
import { accordable } from "./accord";
import { nomCourant, nomPropre, nomPropreConnu } from "./nomDObjet";

const connue = (key: string, set?: Record<string, number | string>) => ({ key, known: true as const, ...(set ? { set } : {}) });
/** Les bases du SRD en français, au pluriel comme au singulier. */
const BASES = [...Object.values(WEAPON_ARMOR_PROFICIENCY_LABELS_FR), "Épée longue", "Bâton de combat", "Amulette", "Baguette", "Orbe", "Cristal", "Chevalière", "Robe", "Vêtements fins", "Bottes", "Gants", "Anneau"].filter((b) => !/courantes|de guerre$|Toutes/.test(b) || b === "Pics de guerre" || b === "Marteaux de guerre");

describe("le nom d'un objet assemblé (V4-405)", () => {
  it("écrit la base, l'adjectif accordé et la matière", () => {
    expect(nomCourant("Hachette", { material: "iron" })).toBe("Hachette de fer");
    expect(nomCourant("Épée longue", { material: "silver", props: [connue("strike_fire")] })).toBe("Épée longue ardente d'argent");
    expect(nomCourant("Marteau de guerre", { material: "steel", props: [connue("bane_dragon")] })).toBe("Marteau de guerre d'acier, tueur de dragons");
    expect(nomCourant("Bottes", { material: "leather", props: [connue("quickness")] })).toBe("Bottes vives de cuir");
    expect(nomCourant("Gants", { material: "leather", props: [connue("magistral"), connue("mastery")] })).toBe("Gants magistraux de cuir");
    expect(nomCourant("Armure de cuir", { material: "leather" })).toBe("Armure de cuir");
  });

  it("la propriété la plus lourde donne l'adjectif", () => {
    expect(nomCourant("Épée longue", { material: "iron", props: [connue("glow"), connue("strike_cold", { tier: 3 })] })).toBe("Épée longue glacée de fer");
  });

  it("chaque propriété a son adjectif, chaque matière son complément, sans doublon", () => {
    expect(PROPRIETES.filter((p) => !ADJECTIF_DE_PROPRIETE[p.key]).map((p) => p.key)).toEqual([]);
    expect(MATIERES.filter((m) => !COMPLEMENT_DE_MATIERE[m.key]).map((m) => m.key)).toEqual([]);
    const dits = Object.values(ADJECTIF_DE_PROPRIETE).map((a) => a.join(" "));
    expect(new Set(dits).size).toBe(dits.length);
  });

  it("aucune base du SRD n'est de genre inconnu : cent objets tirés, cent accords justes", () => {
    expect(BASES.filter((b) => accordable(b, {}, LEXIQUE_DES_OBJETS).genre === "inconnu")).toEqual([]);
    const rng = new SeededRng(405);
    for (let i = 0; i < 100; i++) {
      const base = BASES[rng.nextInt(BASES.length)]!;
      const p = PROPRIETES[rng.nextInt(PROPRIETES.length)]!;
      const { genre, nombre } = accordable(base, {}, LEXIQUE_DES_OBJETS);
      const nom = nomCourant(base, { material: "silver", props: [connue(p.key)] });
      const [m, f, suite] = ADJECTIF_DE_PROPRIETE[p.key]!;
      const mot = (suite ? nom.split(", ")[1]! : nom.slice(base.length + 1)).split(" ")[0]!;
      if (nombre === "s") expect(mot, nom).toBe(genre === "f" ? f : m);
      else expect(mot, nom).toMatch(genre === "f" ? new RegExp(`^${f}s$`) : /[sx]$/);
      expect(nom).not.toMatch(/·|  |undefined/);
    }
  });

  it("avant de reconnaître, le nom ne dit que la base et la matière, et tait le nom propre", () => {
    const made: Pick<ObjetFait, "material" | "props" | "name"> = { material: "silver", name: "Valmorne", props: [{ key: "strike_fire", set: { tier: 3 } }, { key: "resist_cold" }] };
    expect(nomCourant("Épée longue", made)).toBe("Épée longue d'argent");
    expect(nomPropreConnu(made)).toBeNull();
    const reconnu = { ...made, props: [connue("strike_fire"), made.props![1]!] };
    expect(nomPropreConnu(reconnu)).toBeNull();
    expect(nomPropreConnu({ ...reconnu, read: true })).toBe("Valmorne");
    expect(nomCourant("Épée longue", reconnu)).toBe("Épée longue ardente d'argent");
  });

  it("un nom propre à partir de rare : même recette, même nom ; deux graines, deux noms", () => {
    const langue = langueTiree(new SeededRng(7));
    const rare = { seed: 11, props: [{ key: "strike_fire", set: { tier: 3 } }] };
    expect(nomPropre({ seed: 11, props: [{ key: "might", set: { tier: 1 } }] }, langue)).toBeNull();
    expect(nomPropre(rare, langue)).toBe(nomPropre(rare, langue));
    expect(nomPropre({ ...rare, seed: 12 }, langue)).not.toBe(nomPropre(rare, langue));
    expect(nomPropre(rare, null)).toMatch(/^\p{Lu}/u);
  });
});
