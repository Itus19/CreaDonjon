import { describe, expect, it } from "vitest";
import banc from "@/data/butin/banc-srd.json";
import srd from "@/data/srd/srd-2024.json";
import srd2014 from "@/data/srd/srd-2014.json";
import effetsDesSorts from "@/data/srd/spell-effects-2024.json";
import sortsJouables from "@/data/srd/playable-2024.json";
import ciblesDesSorts from "@/data/srd/spell-targets.json";
import { SeededRng } from "../dice/rng";
import { MODIFIER_TARGET_OPTIONS } from "../rules/modifierTargets";
import type { WeaponData } from "../rules/srdMapping";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { armeDeLaLigne, capaciteDe, objetAssemble, valeurDe } from "./objetAssemble";
import { DEFAUTS, lireDefaut, lirePropriete, PROPRIETES, type Reglages } from "./proprietes";
import { capaciteEmployee, liensDe, poidsDeMagie, rareteDe, rareteDuPoids } from "./rarete";
import { FACTURES, type ObjetFait } from "./recette";
import { posesDeBase, refusDeLaRecette } from "./refus";
import { MATIERES, matiereConvient } from "./tables";

const EPEE: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap" };
const made = (m: Partial<ObjetFait>): ObjetFait => ({ material: "iron", craft: "common", seed: 1, ...m });
const ligne = (key: string, m: Partial<ObjetFait>, de_plus: Partial<InventoryItem> = {}) => ({ id: "l1", ref: { kind: "rule", key }, qty: 1, made: made(m), ...de_plus }) as InventoryItem;
const LU = { source: "item:l1", label: "Épée", arme: EPEE, armure: false };

/** Toutes les façons de régler une propriété. */
function reglages(settings: Record<string, readonly { value: number | string }[]> | undefined): Reglages[] {
  return Object.entries(settings ?? {}).reduce<Reglages[]>((l, [nom, options]) => l.flatMap((r) => options.map((o) => ({ ...r, [nom]: o.value }))), [{}]);
}

/** Un sort que l'import rend jouable : des effets, une cible ou une activation relevés, sinon des dés dans la fiche brute. */
const sortJoue = (cle: string) =>
  cle in effetsDesSorts || cle in sortsJouables || cle in ciblesDesSorts.dnd_srd_51 || srd2014.Spells.some((s) => s.index === cle && "damage" in s);

describe("le fonds de propriétés (V4-402)", () => {
  it("compte au moins 60 propriétés et 9 défauts, aux clés uniques", () => {
    expect(PROPRIETES.length).toBeGreaterThanOrEqual(60);
    expect(DEFAUTS.length).toBeGreaterThanOrEqual(9);
    const cles = [...PROPRIETES, ...DEFAUTS].map((p) => p.key);
    expect(new Set(cles).size).toBe(cles.length);
  });

  it("n'écrit que des cibles du vocabulaire commun, et des sorts que le moteur joue", () => {
    const cibles = new Set(MODIFIER_TARGET_OPTIONS.map((o) => o.target));
    const inconnues = new Set<string>();
    for (const p of PROPRIETES) for (const r of reglages(p.settings)) {
      const { effets, texte } = lirePropriete(p, r);
      for (const m of effets.modifiers) if (!cibles.has(m.target)) inconnues.add(`${p.key} : ${m.target}`);
      for (const s of effets.spells) if (!sortJoue(s.key)) inconnues.add(`${p.key} : ${s.key}`);
      expect(texte).not.toMatch(/[{}$]|undefined/);
    }
    for (const d of DEFAUTS) for (const r of reglages(d.settings)) for (const m of lireDefaut(d, r).effets.modifiers) if (!cibles.has(m.target)) inconnues.add(`${d.key} : ${m.target}`);
    expect([...inconnues]).toEqual([]);
  });

  it("aucune propriété, aucun défaut n'est du texte seul : `objetAssemble` ou l'arme rend son effet", () => {
    const nu = objetAssemble(ligne("longsword", {}), LU)!;
    const sansEffet = (m: Partial<ObjetFait>) => {
      const l = ligne("longsword", m, { attuned: true });
      const lu = objetAssemble(l, LU)!;
      return lu.modifiers.length === nu.modifiers.length && !lu.equipement.spells && !lu.equipement.triggers && !armeDeLaLigne(EPEE, l).masteryFree;
    };
    expect(PROPRIETES.filter((p) => sansEffet({ props: [{ key: p.key }] })).map((p) => p.key)).toEqual([]);
    // « Lourde à l'âme » ne joue que sur le lien.
    expect(DEFAUTS.filter((d) => sansEffet({ flaws: [{ key: d.key }] })).map((d) => d.key)).toEqual(["soul_heavy"]);
  });

  it("une propriété pèse au moins un point, quel que soit son réglage", () => {
    for (const p of PROPRIETES) for (const r of reglages(p.settings)) expect(lirePropriete(p, r).poids, p.key).toBeGreaterThan(0);
  });

  it("écrit les dégâts d'un élément comme un dé à part, avec cette arme seulement", () => {
    const { modifiers } = objetAssemble(ligne("longsword", { props: [{ key: "strike_fire", set: { tier: 3 } }] }), LU)!;
    expect(modifiers).toContainEqual(expect.objectContaining({ target: "damage.weapon", op: "add", damageType: "fire", when: { this_item: true }, formula: { op: "dice", count: 2, faces: 6 } }));
  });

  it("donne à l'arme la botte d'une propriété, muette tant que l'arme demande un lien qu'elle n'a pas", () => {
    expect(armeDeLaLigne(EPEE, ligne("longsword", { props: [{ key: "toppling" }] }))).toMatchObject({ masteryKey: "topple", masteryFree: true });
    const lourde = { props: [{ key: "toppling" }, { key: "might", set: { tier: 1 } }] };
    expect(armeDeLaLigne(EPEE, ligne("longsword", lourde)).masteryKey).toBe("sap");
    expect(armeDeLaLigne(EPEE, ligne("longsword", lourde, { attuned: true })).masteryKey).toBe("topple");
  });

  it("une clé ou un réglage que le fonds ne connaît plus ne casse rien", () => {
    expect(objetAssemble(ligne("longsword", { props: [{ key: "gone" }], flaws: [{ key: "gone" }] }), LU)!.modifiers).toEqual([]);
    expect(poidsDeMagie({ props: [{ key: "might", set: { tier: 9 } }] })).toBe(3);
  });
});

describe("la rareté et la capacité (V4-402)", () => {
  it("lit l'échelle", () => {
    expect([0, 1, 2, 3, 5, 6, 9, 10, 14, 15].map(rareteDuPoids)).toEqual([null, "common", "common", "uncommon", "uncommon", "rare", "rare", "very_rare", "very_rare", "legendary"]);
  });

  it("une arme +1 pèse 3 points et est peu commune ; la Langue de feu est rare ; la Marque du givre, très rare", () => {
    const plusUn = { props: [{ key: "might", set: { tier: 1 } }] };
    expect(poidsDeMagie(plusUn)).toBe(3);
    expect(rareteDe(plusUn)).toBe("uncommon");
    expect(rareteDe({ props: [{ key: "strike_fire", set: { tier: 3 } }] })).toBe("rare");
    expect(rareteDe({ props: [{ key: "strike_cold", set: { tier: 2 } }, { key: "resist_fire" }] })).toBe("very_rare");
  });

  it("une propriété accordée à la matière prend un point de moins, un défaut rend les siens, un éveil ne prend rien ; la rareté n'en sait rien", () => {
    const feu = MATIERES.find((m) => m.affinity.includes("fire") && m.families.includes("blade"))!;
    const props = [{ key: "strike_fire", set: { tier: 3 } }];
    expect(capaciteEmployee(made({ props }), "longsword")).toBe(6);
    expect(capaciteEmployee(made({ material: feu.key, props }), "longsword")).toBe(5);
    expect(capaciteEmployee(made({ props, flaws: [{ key: "jealous" }] }), "longsword")).toBe(4);
    expect(capaciteEmployee(made({ props: [{ ...props[0]!, awakened: true }] }), "longsword")).toBe(0);
    expect(rareteDe(made({ material: feu.key, props, flaws: [{ key: "jealous" }] }))).toBe("rare");
  });

  it("refuse deux propriétés d'une même famille, une propriété mal posée, un réglage inconnu, une capacité dépassée", () => {
    const refus = (m: Partial<ObjetFait>, base = "longsword") => refusDeLaRecette(made(m), { base, arme: base === "longsword" ? EPEE : null, armure: false });
    const forte = { material: "mithral", craft: "masterpiece" as const };
    expect(refus({ ...forte, props: [{ key: "strike_fire" }, { key: "strike_cold" }] })).toEqual({ cause: "same_family", key: "strike_cold" });
    expect(refus({ ...forte, props: [{ key: "warding" }] })).toEqual({ cause: "misfit", key: "warding" });
    expect(refus({ ...forte, props: [{ key: "might", set: { tier: 7 } }] })).toEqual({ cause: "settings", key: "might" });
    expect(refus({ ...forte, props: [{ key: "gone" }] })).toEqual({ cause: "unknown", key: "gone" });
    expect(refus({ craft: "crude", props: [{ key: "might", set: { tier: 3 } }] })).toMatchObject({ cause: "over_capacity", employee: 10 });
    expect(refus({ ...forte, props: [{ key: "might", set: { tier: 1 } }] })).toBeNull();
  });

  it("se lie à partir de 6 points, et compte double s'il est lourd à l'âme", () => {
    expect(liensDe({ props: [{ key: "might", set: { tier: 1 } }] })).toBe(0);
    expect(liensDe({ props: [{ key: "might", set: { tier: 2 } }] })).toBe(1);
    expect(liensDe({ props: [{ key: "might", set: { tier: 2 } }], flaws: [{ key: "soul_heavy" }] })).toBe(2);
    expect(objetAssemble(ligne("longsword", { props: [{ key: "might", set: { tier: 2 } }] }), LU)!.equipement.requiresAttunement).toBe(true);
  });

  it("vaut en plus ce que le SRD donne à sa rareté", () => {
    const nu = valeurDe(ligne("longsword", {}), 1500);
    expect(valeurDe(ligne("longsword", { props: [{ key: "might", set: { tier: 1 } }] }), 1500)).toBe(nu + 40_000);
  });

  it("sur mille tirages, aucune recette acceptée ne dépasse sa capacité, et chacune se lit", () => {
    const rng = new SeededRng(402);
    const pioche = <T,>(l: readonly T[]): T => l[Math.floor((rng.nextInt(1000) / 1000) * l.length)]!;
    const bases = [{ base: "longsword", arme: EPEE, armure: false }, { base: "chain-mail", arme: null, armure: true }, { base: "shield", arme: null, armure: false }, { base: "amulet", arme: null, armure: false }, { base: "wand", arme: null, armure: false }];
    let posees = 0;
    for (let i = 0; i < 1000; i++) {
      const lu = pioche(bases);
      let m = made({ material: pioche(MATIERES.filter((x) => matiereConvient(x, lu.base))).key, craft: pioche(FACTURES), flaws: rng.nextInt(10) < 3 ? [{ key: "noisy" }] : [] });
      for (let essai = 0; essai < 8; essai++) {
        const p = pioche(PROPRIETES);
        const suite = { ...m, props: [...(m.props ?? []), { key: p.key, set: pioche(reglages(p.settings)) }] };
        if (refusDeLaRecette(suite, lu) === null) m = suite;
      }
      posees += m.props?.length ?? 0;
      expect(capaciteEmployee(m, lu.base)).toBeLessThanOrEqual(capaciteDe(m, lu.base));
      expect(new Set(m.props?.map((p) => PROPRIETES.find((x) => x.key === p.key)!.family)).size).toBe(m.props?.length ?? 0);
      expect(objetAssemble(ligne(lu.base, m), { ...LU, arme: lu.arme, armure: lu.armure })).not.toBeNull();
    }
    expect(posees).toBeGreaterThan(200);
  });
});

describe("le banc de calibrage contre le SRD (V4-402)", () => {
  const RARETES_SRD: Record<string, string> = { Common: "common", Uncommon: "uncommon", Rare: "rare", "Very Rare": "very_rare", Legendary: "legendary" };
  const ecrites = new Map(srd["Magic-Items"].map((o) => [o.index, RARETES_SRD[o.rarity.name]]));
  const lus = banc.items.map((o) => ({ ...o, ecrite: ecrites.get(o.item), poids: poidsDeMagie(o as Pick<ObjetFait, "props">) }));

  it("réécrit de vrais objets, avec des propriétés du fonds bien réglées et de familles différentes", () => {
    for (const o of lus) {
      expect(o.ecrite, o.item).toBeDefined();
      const fiches = o.props.map((p) => PROPRIETES.find((x) => x.key === p.key));
      expect(fiches.every(Boolean), o.item).toBe(true);
      expect(new Set(fiches.map((f) => f!.family)).size, o.item).toBe(o.props.length);
      for (const p of o.props as { key: string; set?: Reglages }[]) expect(reglages(PROPRIETES.find((x) => x.key === p.key)!.settings), o.item).toContainEqual(p.set ?? {});
    }
  });

  it("80 % au moins retombent sur la rareté écrite", () => {
    const ecarts = lus.filter((o) => rareteDuPoids(o.poids) !== o.ecrite);
    if (process.env.BANC) console.log(ecarts.map((o) => `${o.item} : ${o.poids} points, ${rareteDuPoids(o.poids)} au lieu de ${o.ecrite}`).join("\n"), lus.length);
    expect(1 - ecarts.length / lus.length).toBeGreaterThanOrEqual(0.8);
  });
});

it("sait où poser une propriété selon la base", () => {
  expect(posesDeBase("longsword", EPEE, false)).toEqual(["weapon", "melee"]);
  expect(posesDeBase("shield", null, true)).toEqual(["shield"]);
  expect(posesDeBase("chain-mail", null, true)).toEqual(["armor"]);
  expect(posesDeBase("quarterstaff", EPEE, false)).toEqual(["weapon", "melee", "focus"]);
});
