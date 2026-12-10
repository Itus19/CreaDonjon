import { describe, expect, it } from "vitest";
import { evaluate, parseFormula } from "@/src/core/formula";
import { zStatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { creatureProfile, entreesDeLaVariante } from "./convocation";
import { espritDuTexte } from "./espritDuTexte";

/**
 * V4-121 — lire la fiche texte d'un esprit convoqué (le tableau de champs
 * d'une fiche saisie en texte) en profil en formules et variantes. Le texte
 * ci-dessous est écrit pour le test, dans la forme des fiches saisies : il
 * ne reprend aucune fiche du Manuel.
 */
const champs = {
  type: "Élémentaire",
  size: "M",
  ac: "12 + niveau du sort (+1 pour la terre)",
  hp: "20 (air) ou 30 (terre) + 10 par niveau de sort au-delà du 3e",
  speed: "9 m ; vol 12 m stationnaire (air) ; fouissement 6 m (terre)",
  abilities: '{"for":14,"dex":16,"con":12,"int":4,"sag":10,"cha":8}',
  resistances: '["foudre et tonnerre (air)","perforant (terre)","poison"]',
  immunities: '["poison","Épuisement","Pétrifié (terre)"]',
  traits: '["Souffle léger (air) : se faufile partout."]',
  actions:
    '["Attaques multiples : niveau du sort ÷ 2 (arrondi inférieur) attaques.","Rafale (air) : à distance, bonus = modificateur d\'attaque des sorts du lanceur, portée 18 m ; 1d6 + 2 + niveau du sort de foudre.","Poing : corps à corps, bonus = modificateur d\'attaque des sorts du lanceur, allonge 1,50 m ; 1d8 + 3 + niveau du sort contondants (terre) ou froid (air).","Bénédiction (1/jour) : une créature touchée regagne 1d8 + niveau du sort PV."]',
};
const blocsExistants = {
  traits: [{ name: "Souffle léger (air)", description: "se faufile partout." }],
  actions: [
    { name: "Attaques multiples", description: "niveau du sort ÷ 2 (arrondi inférieur) attaques." },
    { name: "Rafale (air)", description: "à distance, bonus = modificateur d'attaque des sorts du lanceur, portée 18 m ; 1d6 + 2 + niveau du sort de foudre." },
    { name: "Poing", description: "corps à corps, bonus = modificateur d'attaque des sorts du lanceur, allonge 1,50 m ; 1d8 + 3 + niveau du sort contondants (terre) ou froid (air)." },
    { name: "Bénédiction (1/jour)", description: "une créature touchée regagne 1d8 + niveau du sort PV." },
  ],
};
const lanceur = { proficiency: 3, spell_attack_bonus: 7, spell_save_dc: 15 };
const auNiveau = (n: number) => ({ ...lanceur, "slot.level": n });

describe("V4-121 : la fiche texte d'un esprit convoqué, en profil en formules", () => {
  const lu = espritDuTexte(champs, blocsExistants);
  if (!lu.ok) throw new Error(lu.erreurs.join(" ; "));
  const stat = zStatBlockBlockData.parse(lu.statBlock);

  it("le niveau de base, la CA et les PV suivent le niveau, chaque variante les siens", () => {
    expect(stat.profile_formulas?.base_level).toBe(3);
    expect(creatureProfile(stat, auNiveau(5), "air")).toMatchObject({ armor_class: 17, hit_points: 40, attack_bonus: 7, save_dc: 15, multiattack_count: 2 });
    expect(creatureProfile(stat, auNiveau(5), "terre")).toMatchObject({ armor_class: 18, hit_points: 50 });
    // Les nombres fixes de la fiche valent au niveau de base, pour la première variante.
    expect(stat.armor_class).toBe(15);
    expect(stat.hit_points).toBe(20);
  });

  it("les variantes sont trouvées dans les parenthèses, sans les mentions qui n'en sont pas", () => {
    expect(stat.profile_formulas?.variants?.map((v) => v.id)).toEqual(["air", "terre"]);
    const [air, terre] = stat.profile_formulas!.variants!;
    expect(air).toMatchObject({ label: "Air", speed: { fly: { value: 12, unit: "m" }, hover: true }, damage_resistances: ["lightning", "thunder"], traits: ["Souffle léger (air)"], actions: ["Rafale (air)"], damage_type: "cold" });
    expect(terre).toMatchObject({ label: "Terre", speed: { burrow: { value: 6, unit: "m" } }, damage_resistances: ["piercing"], condition_immunities: ["Pétrifié"], damage_type: "bludgeoning" });
    expect(stat.speed).toEqual({ walk: { value: 9, unit: "m" } });
    expect(stat.damage_resistances).toEqual(["poison"]);
    expect(stat.damage_immunities).toEqual(["poison"]);
    expect(stat.condition_immunities).toEqual(["Épuisement"]);
    expect(stat.size).toBe("Medium");
    expect(stat.abilities).toEqual({ str: 14, dex: 16, con: 12, int: 4, wis: 10, cha: 8 });
  });

  it("les actions gardent leur nom et leur texte, avec les dés des attaques en formules ; un soin n'est pas une attaque", () => {
    const [multi, rafale, poing, soin] = lu.actions;
    expect(multi).not.toHaveProperty("damage");
    expect(rafale!.name).toBe("Rafale (air)");
    expect(evaluate(rafale!.damage![0]!.dice, auNiveau(4), { nextInt: () => 0 }, "average").value).toBe(9.5);
    expect(rafale!.damage![0]!.type).toBe("lightning");
    expect(poing!.damage![0]!.dice).toEqual(parseFormula("1d8 + 3 + {slot.level}"));
    expect(soin).not.toHaveProperty("damage");
    expect(entreesDeLaVariante(lu.actions, stat, "terre").map((a) => a.name)).toEqual(["Attaques multiples", "Poing", "Bénédiction (1/jour)"]);
  });

  it("refuse une fiche sans CA ou sans PV lisibles, plutôt que d'inventer", () => {
    const r = espritDuTexte({ ...champs, hp: "beaucoup" }, blocsExistants);
    expect(r.ok).toBe(false);
  });
});

describe("V4-121 : ce qui n'est pas une variante, et le type après une virgule", () => {
  it("« (réaction) » et « (action Bonus) » disent le genre d'action ; « niveau du sort, froid (eau) » lit le type", () => {
    const lu = espritDuTexte(
      { ...champs, hp: "30 + 10 par niveau de sort au-delà du 3e", speed: "9 m", resistances: "[]", immunities: "[]" },
      {
        traits: [],
        actions: [
          { name: "Riposte (eau) (réaction)", description: "il frappe en retour." },
          { name: "Bond (action Bonus)", description: "il bondit." },
          { name: "Coup", description: "corps à corps, bonus = modificateur d'attaque des sorts du lanceur ; 1d10 + 4 + niveau du sort, froid (eau) ou feu (feu)." },
        ],
      },
    );
    if (!lu.ok) throw new Error(lu.erreurs.join(" ; "));
    const variantes = (lu.statBlock.profile_formulas as { variants: { id: string; damage_type?: string }[] }).variants;
    expect(variantes.map((v) => [v.id, v.damage_type])).toEqual([
      ["eau", "cold"],
      ["feu", "fire"],
    ]);
  });
});
