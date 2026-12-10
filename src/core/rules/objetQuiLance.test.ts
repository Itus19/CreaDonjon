import { describe, expect, it } from "vitest";
import { parseFormula } from "../formula/parser";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import {
  SORT_INSCRIT,
  attunementByFromSrd,
  attunementByDuTexteFr,
  chargesDuLancer,
  coutLisible,
  ddDuTestTropHaut,
  harmonisationPermise,
  lancersDeLObjet,
  niveauDuLancer,
  nombresFixes,
  quantiteBornee,
  refusDuLancerDObjet,
  tableauParNiveau,
} from "./objetQuiLance";

const f = parseFormula;
// Le tableau du Parchemin de sort (SRD 5.2.1) en une formule fermée : 13, 13, 13, 15, 15, 17, 17, 18, 18, 19.
const DD_PARCHEMIN = "min(17, 13 + 2 * floor(max(0, {spell.level} - 1) / 2)) + min(1, max(0, {spell.level} - 6)) + min(1, max(0, {spell.level} - 8))";

const baton = zActivationBlockData.parse({
  activations: [
    { id: "burning-hands", label: { fr: "Mains brûlantes" }, cost: { action: "magic", resources: [{ key: "charges", amount: f("1") }] }, targets: { kind: "self" }, effects: [{ action: "cast_spell", who: "self", spell: "burning-hands", free: true }], variants: null },
    { id: "fireball", label: { fr: "Boule de feu" }, cost: { action: "magic", resources: [{ key: "charges", amount: f("3") }] }, targets: { kind: "self" }, effects: [{ action: "cast_spell", who: "self", spell: "fireball", free: true }], variants: null },
  ],
});

const baguette = zActivationBlockData.parse({
  activations: [
    {
      id: "magic-missile",
      label: { fr: "Projectile magique" },
      cost: { action: "magic", resources: [{ key: "charges", amount: f("{amount}") }] },
      amount: { max: f("3") },
      targets: { kind: "self" },
      effects: [{ action: "cast_spell", who: "self", spell: "magic-missile", free: true, level: f("{amount}") }],
      variants: null,
    },
  ],
});

const parchemin = zActivationBlockData.parse({
  activations: [
    {
      id: "read",
      label: { fr: "Lire le parchemin" },
      cost: { action: "magic", resources: [], consume_item: { key: "spell-scroll", count: 1 } },
      targets: { kind: "self" },
      effects: [{ action: "cast_spell", who: "self", spell: SORT_INSCRIT, free: true, dc: f(DD_PARCHEMIN), attack_bonus: f(`${DD_PARCHEMIN} - 8`), on_class_list: true, too_high_check: f("10 + {spell.level}") }],
      variants: null,
    },
  ],
});

describe("lancersDeLObjet", () => {
  it("lit un sort par activation, avec ses charges", () => {
    const l = lancersDeLObjet(baton, { itemKey: "staff-of-fire" });
    expect(l.map((x) => x.spell)).toEqual(["burning-hands", "fireball"]);
    expect(chargesDuLancer(l[1]!)).toEqual([{ key: "charges", amount: 3 }]);
    expect(l[0]!.consomme).toBe(false);
  });

  it("le parchemin reçoit le sort de sa ligne et se consomme", () => {
    const [vide] = lancersDeLObjet(parchemin, { itemKey: "spell-scroll" });
    expect(vide!.spell).toBe(SORT_INSCRIT);
    const [l] = lancersDeLObjet(parchemin, { itemKey: "spell-scroll", inscrit: "fireball" });
    expect(l!.spell).toBe("fireball");
    expect(l!.inscrit).toBe(true);
    expect(l!.consomme).toBe(true);
    expect(l!.surLaListe).toBe(true);
  });
});

describe("nombres du lancer", () => {
  it("une charge de plus par niveau (Baguette de projectiles magiques)", () => {
    const [l] = lancersDeLObjet(baguette, { itemKey: "wand-of-magic-missiles" });
    expect(quantiteBornee(l!, 7)).toBe(3);
    expect(quantiteBornee(l!, 2)).toBe(2);
    expect(niveauDuLancer(l!, 1, 2)).toBe(2);
    expect(chargesDuLancer(l!, 2)).toEqual([{ key: "charges", amount: 2 }]);
  });

  it("le tableau du parchemin : DD 13 à 19, attaque +5 à +11", () => {
    const [l] = lancersDeLObjet(parchemin, { itemKey: "spell-scroll", inscrit: "fireball" });
    expect(tableauParNiveau(l!).map((r) => r.dc)).toEqual([13, 13, 13, 15, 15, 17, 17, 18, 18, 19]);
    expect(nombresFixes(l!, 9)).toEqual({ dc: 19, attackBonus: 11 });
    expect(nombresFixes(l!, 3)).toEqual({ dc: 15, attackBonus: 7 });
  });

  it("sans nombre fixe, aucun tableau", () => {
    const [l] = lancersDeLObjet(baton, { itemKey: "staff-of-fire" });
    expect(tableauParNiveau(l!)).toEqual([]);
    expect(nombresFixes(l!, 3)).toEqual({});
  });

  it("le test de niveau trop haut : DD 10 + niveau, jamais pour un sort à sa portée", () => {
    const [l] = lancersDeLObjet(parchemin, { itemKey: "spell-scroll", inscrit: "fireball" });
    expect(ddDuTestTropHaut(l!, 3, 2)).toBe(13);
    expect(ddDuTestTropHaut(l!, 3, 3)).toBeNull();
    expect(ddDuTestTropHaut(l!, 0, 0)).toBeNull();
  });
});

describe("refus", () => {
  const perso = { classes: ["wizard"], lanceur: true, listes: ["wizard"] };
  const [feu] = lancersDeLObjet(baton, { itemKey: "staff-of-fire" });
  const [lu] = lancersDeLObjet(parchemin, { itemKey: "spell-scroll", inscrit: "cure-wounds" });

  it("harmonisation requise, puis réservée à des classes", () => {
    expect(refusDuLancerDObjet({ lancer: feu!, objet: { requiresAttunement: true, attuned: false }, perso, listesDuSort: [], restantes: { charges: 10 } })).toBe("attunement_required");
    expect(refusDuLancerDObjet({ lancer: feu!, objet: { requiresAttunement: true, attuned: true, attunementBy: { classes: ["druid"] } }, perso, listesDuSort: [], restantes: { charges: 10 } })).toBe("attunement_not_allowed");
    expect(refusDuLancerDObjet({ lancer: feu!, objet: { requiresAttunement: true, attuned: true, attunementBy: { classes: ["wizard"] } }, perso, listesDuSort: [], restantes: { charges: 10 } })).toBeNull();
  });

  it("plus assez de charges", () => {
    expect(refusDuLancerDObjet({ lancer: feu!, objet: { requiresAttunement: false, attuned: false }, perso, listesDuSort: [], restantes: { charges: 0 } })).toBe("no_charges");
  });

  it("un parchemin hors de ses listes reste illisible", () => {
    expect(refusDuLancerDObjet({ lancer: lu!, objet: { requiresAttunement: false, attuned: false }, perso, listesDuSort: ["cleric", "druid"], restantes: {} })).toBe("not_on_class_list");
    expect(refusDuLancerDObjet({ lancer: lu!, objet: { requiresAttunement: false, attuned: false }, perso: { ...perso, listes: ["cleric"] }, listesDuSort: ["cleric"], restantes: {} })).toBeNull();
  });

  it("un lanceur de sorts, quelle que soit sa classe", () => {
    expect(harmonisationPermise({ spellcaster: true }, { classes: ["paladin"], lanceur: true })).toBe(true);
    expect(harmonisationPermise({ spellcaster: true }, { classes: ["fighter"], lanceur: false })).toBe(false);
    expect(harmonisationPermise(undefined, { classes: [], lanceur: false })).toBe(true);
  });
});

describe("coutLisible", () => {
  it("dit charges, usage unique ou une fois par aube", () => {
    const [feu] = lancersDeLObjet(baton, { itemKey: "staff-of-fire" });
    const [lu] = lancersDeLObjet(parchemin, { itemKey: "spell-scroll" });
    expect(coutLisible(feu!, [])).toBe("1 charge");
    expect(coutLisible(lu!, [])).toBe("usage unique");
    expect(coutLisible(feu!, [{ key: "charges", max: f("1"), recharge: "dawn" }])).toBe("1 par aube");
  });
});

describe("attunementByFromSrd", () => {
  it("lit un lanceur de sorts ou une liste de classes, laisse le reste en texte", () => {
    expect(attunementByFromSrd("Spellcaster")).toEqual({ spellcaster: true });
    expect(attunementByFromSrd("Druid, Sorcerer, Warlock, or Wizard")).toEqual({ classes: ["druid", "sorcerer", "warlock", "wizard"] });
    expect(attunementByFromSrd("Paladin")).toEqual({ classes: ["paladin"] });
    expect(attunementByFromSrd("Dwarf or a Creature Attuned to a Belt of Dwarvenkind")).toBeNull();
    expect(attunementByFromSrd(undefined)).toBeNull();
  });
});

describe("attunementByDuTexteFr", () => {
  it("lit les restrictions saisies en français, laisse le reste en texte", () => {
    expect(attunementByDuTexteFr("lanceur de sorts")).toEqual({ spellcaster: true });
    expect(attunementByDuTexteFr("Magicien")).toEqual({ classes: ["wizard"] });
    expect(attunementByDuTexteFr("druide ou rôdeur")).toEqual({ classes: ["druid", "ranger"] });
    expect(attunementByDuTexteFr("barde, clerc ou occultiste")).toEqual({ classes: ["bard", "cleric", "warlock"] });
    expect(attunementByDuTexteFr("créature bonne")).toBeNull();
    expect(attunementByDuTexteFr("nain, ou lié à un Ceinturon des nains")).toBeNull();
    expect(attunementByDuTexteFr("")).toBeNull();
  });
});
