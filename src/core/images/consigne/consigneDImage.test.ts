import { describe, expect, it } from "vitest";
import { PALIERS_DE_VIE } from "../../rules/servicesSrd";
import { SANS_AGE } from "../../worldgen/longevite";
import { ARCHETYPES_DE_DEPART } from "../../worldgen/archetypes";
import { CORPS } from "../../worldgen/culture/tenue";
import { BIOMES } from "../../worldgen/biomes";
import { TRAITS, VALEURS_DES_TRAITS, type TraitsPhysiques } from "../../worldgen/traits";
import { consigneDImage, FORMATS_DE_PERSONNE, graineDImage, STYLES, type CharteDImage, type FaitsDeLieu, type FaitsDePersonne, type StyleDImage } from "./consigneDImage";
import { ESPECES_A_IMAGE, ficheDImage } from "./especesDImage";
import { BUDGET, jetonsDe } from "./jetons";
import { MOTS_DES_LIEUX, type SorteDeLieu } from "./motsDesLieux";
import { METIERS_PRECIS, TENUES_DES_CLASSES, TENUES_DES_VIES, tenueDe, TENUE_ORDINAIRE } from "./tenues";

const charte: CharteDImage = { style: "huile", format: "buste", peuVetu: false };
const personne = (f: Partial<FaitsDePersonne> = {}): FaitsDePersonne => ({ sorte: "personne", espece: null, traits: {}, age: null, classe: null, metier: null, richesse: null, corps: null, ...f });
const lieu = (f: Partial<FaitsDeLieu> = {}): FaitsDeLieu => ({ sorte: "lieu", genre: null, dedans: false, biome: null, saison: null, meteo: null, moment: null, ...f });
const dire = (f: FaitsDePersonne | FaitsDeLieu, c: Partial<CharteDImage> = {}) => consigneDImage(f, { ...charte, ...c }, 7).consigne;
const humain = (annees: number) => ({ annees, adulte: 18, vie: 85 });
const CLASSES = Object.keys(TENUES_DES_CLASSES);
const LIGNAGES = ["elven-lineage-drow", "elven-lineage-high-elf", "elven-lineage-wood-elf", "gnomish-lineage-rock", "gnomish-lineage-forest", "fiendish-legacy-infernal", "giant-ancestry-stones", "draconic-ancestor-red"];
/** Chaque valeur de chaque trait, seule. */
const CHAQUE_TRAIT = TRAITS.flatMap((t) => Object.keys(VALEURS_DES_TRAITS[t]).map((v) => ({ [t]: v }) as TraitsPhysiques));
/** Une page entière : la énième valeur de chaque trait. */
const pageEntiere = (n: number) => Object.fromEntries(TRAITS.map((t) => { const v = Object.keys(VALEURS_DES_TRAITS[t]); return [t, v[n % v.length]]; })) as TraitsPhysiques;

describe("consigneDImage, une personne", () => {
  it("rend toujours la même consigne pour les mêmes faits", () => {
    const f = personne({ espece: "dwarf", traits: pageEntiere(3), age: humain(40), metier: "Forgeronne" });
    expect(consigneDImage(f, charte, 7)).toEqual(consigneDImage(structuredClone(f), { ...charte }, 7));
    expect(graineDImage(5, "p1")).toBe(graineDImage(5, "p1"));
    expect(graineDImage(5, "p1", 1)).not.toBe(graineDImage(5, "p1"));
  });

  it("nomme l'espèce, le genre et le métier d'abord, puis l'âge, la tenue, le geste, trois traits au plus, le cadrage et le style", () => {
    const c = dire(personne({ espece: "elf", traits: { gender: "feminine", hair_color: "red", hair_style: "long", eyes: "green" }, age: { annees: 250, adulte: 18, vie: 750 }, metier: "Forgeronne" }));
    expect(c).toBe(
      "an elf woman blacksmith, 39 years old, long pointed ears clearly visible, wearing black leather apron, closed cream shirt, dark trousers, holding a hammer and tongs, long loose red hair behind the ears, knee-up shot, standing alone, dark fantasy oil painting, painterly brushwork, muted earthy palette, dramatic warm light"
    );
  });

  it("n'écrit jamais un trait absent : chaque trait ajoute ses mots, et rien ne les dit sans lui", () => {
    const nue = new Set(dire(personne(), { format: "portrait" }).split(", "));
    for (const traits of CHAQUE_TRAIT) {
      const c = dire(personne({ traits }), { format: "portrait" });
      // « neutre » et « pas dit » se distinguent, tout le reste ajoute un morceau ou change la tête.
      expect(c.split(", ").some((m) => !nue.has(m)), JSON.stringify(traits)).toBe(true);
      expect(c).not.toContain("undefined");
    }
    // Aucune espèce ne parle à la place de la page.
    for (const espece of [...ESPECES_A_IMAGE, ...LIGNAGES]) expect(dire(personne({ espece })), espece).not.toMatch(/\b(hair|eyes|nose|jaw|chin|beard|bald|eyebrows|lips|mouth|freckles)\b/);
  });

  it("garde les mots qui ratent une espèce hors de toutes ses consignes", () => {
    for (const espece of [...ESPECES_A_IMAGE, ...LIGNAGES])
      for (const format of FORMATS_DE_PERSONNE)
        for (const n of [0, 1, 2, 3, 4, 5])
          for (const classe of [null, ...CLASSES]) {
            const c = dire(personne({ espece, classe, traits: pageEntiere(n), age: humain(30), richesse: "riche" }), { format });
            for (const mot of ficheDImage(espece).jamais) expect(c, `${espece} : ${mot}`).not.toMatch(new RegExp(`\\b${mot}\\b`));
            expect(c).not.toMatch(/\btail\b/);
            if (format === "buste") expect(c).not.toContain("portrait");
          }
  });

  it("reconnaît les lignages et n'invente rien pour une espèce maison", () => {
    expect(dire(personne({ espece: "elven-lineage-drow" }))).toContain("a drow dark elf person, obsidian dark grey skin");
    expect(dire(personne({ espece: "elven-lineage-wood-elf" }))).toContain("a wood elf");
    expect(dire(personne({ espece: "draconic-ancestor-bronze" }))).toContain("a dragonborn, humanoid dragon head, reptile snout, bronze scales");
    expect(dire(personne({ espece: "Lunargent" }))).toMatch(/^a humanoid person,/);
    expect(dire(personne({ espece: "human" }))).toMatch(/^a human person,/);
  });

  it("dit un teint hors des teintes humaines en couleur repère, et rend la reteinte", () => {
    const gris = consigneDImage(personne({ espece: "goliath", traits: { gender: "masculine", skin: "grey" }, age: humain(30), metier: "forgeron" }), charte, 7);
    expect(gris.consigne).toContain("a green-skinned goliath man blacksmith, entire body green skin, green face");
    expect(gris.consigne).not.toContain("grey");
    expect(gris.reteinte).toEqual({ de: { min: 55, max: 170 }, vers: { teinte: null, saturation: 0.1 } });
    const rouge = consigneDImage(personne({ espece: "tiefling", traits: { gender: "feminine", skin: "red" }, age: humain(30) }), charte, 7);
    expect(rouge.consigne).toContain("a blue-skinned tiefling woman");
    expect(rouge.reteinte?.vers.teinte).toBe(2);
    // Le vert vient tel quel ; un teint humain aussi.
    expect(consigneDImage(personne({ espece: "orc", traits: { skin: "green" } }), charte, 7).reteinte).toBeNull();
    expect(consigneDImage(personne({ traits: { skin: "dark" } }), charte, 7)).toMatchObject({ reteinte: null, consigne: expect.stringContaining("dark brown skin") });
  });

  it("ne reteinte pas une personne que sa tenue couvre, et n'habille jamais de la couleur repère", () => {
    for (const [skin, repere] of [["grey", "green"], ["red", "blue"], ["green", "green"]] as const)
      for (const classe of CLASSES) {
        const { consigne, reteinte } = consigneDImage(personne({ traits: { skin }, classe }), charte, 7);
        if (TENUES_DES_CLASSES[classe]!.couvre) expect(reteinte).toBeNull();
        if (reteinte || skin === "green") expect(consigne.replace(/green-skinned|blue-skinned|entire body \w+ skin|\w+ face/g, "")).not.toContain(repere);
      }
  });

  it("peint l'âge d'une vie longue comme on la verrait, et celui d'un enfant en chiffres", () => {
    const de = (annees: number, adulte: number, vie: number) => dire(personne({ age: { annees, adulte, vie } }));
    expect(de(8, 18, 85)).toContain("a human child, 8 years old, small round childish face");
    expect(de(20, 100, 750)).toContain("4 years old");
    expect(de(740, 100, 750)).toMatch(/a very old elderly human person, 8\d years old, deep wrinkles/);
    expect(de(5000, 20, SANS_AGE)).toContain("30 years old");
    // Une espèce qui grandit vite n'est pas dite adulte avant dix-huit ans.
    expect(de(14, 12, 40)).toContain("14 years old");
  });

  it("dit le geste du métier hors du portrait, même à une peau repère, et lui tient un fond brun", () => {
    for (const metier of METIERS_PRECIS) {
      const c = dire(personne({ espece: "goliath", traits: { ...pageEntiere(4), skin: "grey" }, age: humain(70), metier }));
      const { objet, couvre } = tenueDe({ classe: null, metier });
      if (objet) expect(c).toContain(objet);
      if (!couvre) expect(c).toContain("dark brown background");
    }
  });

  it("ne couvre pas la tête d'une espèce à cornes", () => {
    for (const metier of [...METIERS_PRECIS, ...Object.keys(TENUES_DES_VIES)]) expect(dire(personne({ espece: "tiefling", metier, age: humain(30) })), metier).not.toMatch(/\b(hat|cap|hood|headscarf)\b/);
  });

  it("habille toujours une personne qui n'est pas adulte, quel que soit le réglage", () => {
    const DEVETU = /\b(bare|naked|nude|loincloth|linen wrap|shirtless|ragged|entire body|muscular|muscles|feminine|bikini|topless)\b/;
    const TENUE = TENUES_DES_VIES.enfant!.vetements;
    const ages = [1, 5, 12, 15, 17].map(humain).concat([{ annees: 60, adulte: 100, vie: 750 }, { annees: 13, adulte: 10, vie: 40 }]);
    for (const age of ages)
      for (const corps of CORPS)
        for (const format of FORMATS_DE_PERSONNE)
          for (const espece of [null, ...ESPECES_A_IMAGE])
            for (const [classe, metier] of [[null, null], ["barbarian", null], [null, "gladiatrice"]] as const)
              for (const richesse of [null, ...PALIERS_DE_VIE]) {
                const c = dire(personne({ age, corps, espece, classe, metier, richesse, traits: pageEntiere(7) }), { format, peuVetu: true });
                expect(c).toContain(TENUE);
                // La tête nue d'un gnome n'est pas une tenue.
                expect(c.replace("bare head without hat", "")).not.toMatch(DEVETU);
              }
    // Un métier d'enfant suffit, même sans âge.
    expect(dire(personne({ metier: "enfant", corps: "nude" }), { peuVetu: true })).toContain(TENUE);
  });

  it("ne montre une coutume peu vêtue que si la partie le permet, chez une personne dont l'âge adulte est connu", () => {
    const f = personne({ corps: "nude", age: humain(30) });
    expect(dire(f, { peuVetu: true })).toContain("linen wrap around the chest and hips");
    expect(dire(f)).not.toContain("wrap");
    expect(dire({ ...f, age: null }, { peuVetu: true })).not.toContain("wrap");
  });

  it("a une tenue pour chaque classe, chaque vie et chaque métier précis", () => {
    for (const { key } of ARCHETYPES_DE_DEPART) expect(tenueDe({ classe: null, metier: key }), key).not.toBe(TENUE_ORDINAIRE);
    for (const metier of METIERS_PRECIS) expect(Object.values(TENUES_DES_VIES)).not.toContain(tenueDe({ classe: null, metier }));
    expect(CLASSES).toHaveLength(12);
    expect(tenueDe({ classe: null, metier: "Capitaine du guet" })).toBe(TENUES_DES_VIES.garde);
    expect(tenueDe({ classe: null, metier: "Rêveuse" })).toBe(TENUE_ORDINAIRE);
  });

  it("tient dans la limite du modèle, sans jamais perdre la tenue, le cadrage ni le style", () => {
    for (const style of Object.keys(STYLES) as StyleDImage[])
      for (const format of FORMATS_DE_PERSONNE)
        for (const espece of [...ESPECES_A_IMAGE, ...LIGNAGES])
          for (const [classe, metier] of [...CLASSES.map((c) => [c, null] as const), ...[...METIERS_PRECIS, ...Object.keys(TENUES_DES_VIES)].map((m) => [null, m] as const)])
            for (const n of [0, 2, 6, 8]) {
              const c = dire(personne({ espece, classe, metier, traits: pageEntiere(n), age: humain(70), richesse: "aristocratique" }), { style, format });
              expect(jetonsDe(c), c).toBeLessThanOrEqual(BUDGET);
              expect(c).toContain(STYLES[style]);
            }
  });
});

describe("consigneDImage, un lieu", () => {
  it("dit le lieu, le pays, le moment et le temps qu'il fait", () => {
    expect(dire(lieu({ genre: "forteresse", biome: "taiga", saison: "winter", moment: "soir", meteo: { ciel: "overcast", precipitation: "snow", vent: "gale", brouillard: false } }))).toBe(
      "ruined fortress on high ground in the foreground, wide view, dark pine forest, sunset light, falling snow, overcast grey sky, violent wind, in winter, dark fantasy oil painting, painterly brushwork, muted earthy palette, dramatic warm light"
    );
    expect(consigneDImage(lieu(), charte, 7)).toMatchObject({ largeur: 768, hauteur: 512, graine: 7, reteinte: null });
  });

  it("dedans, tait le ciel et le pays", () => {
    const c = dire(lieu({ genre: "inn", dedans: true, biome: "taiga", saison: "winter", moment: "nuit", meteo: { ciel: "clear", precipitation: "snow", vent: "calm", brouillard: true } }));
    expect(c).toMatch(/^medieval tavern common room/);
    expect(c).not.toMatch(/pine|winter|snow|fog|sky/);
    expect(dire(lieu({ genre: "street", dedans: true }))).toMatch(/^narrow cobbled street/);
  });

  it("tient dans la limite pour chaque lieu, dedans et dehors", () => {
    for (const genre of Object.keys(MOTS_DES_LIEUX) as SorteDeLieu[])
      for (const dedans of [true, false])
        for (const biome of BIOMES) {
          const c = dire(lieu({ genre, dedans, biome, saison: "spring", moment: "midi", meteo: { ciel: "overcast", precipitation: "thunderstorm", vent: "gale", brouillard: true } }));
          expect(jetonsDe(c)).toBeLessThanOrEqual(BUDGET);
          expect(c).toContain(STYLES.huile);
        }
  });
});
