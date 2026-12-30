import { describe, expect, it } from "vitest";
import { SCENE, TROP_DE_NOMS } from "@/src/i18n/plume/sceneFr";
import { PRECIPITATIONS, SKIES, WINDS, type Weather } from "../weather/weather";
import { longueurVisee } from "../plume/plan";
import { cleDuTemps, direLaScene, momentDuJour, type SceneADire } from "./texteDeScene";
import { dureeDite } from "../plume/duree";

const beau: Weather = { sky: "clear", precipitation: "none", wind: "calm", fog: false, temperatureC: 15, feel: "mild" } as Weather;
const dehors = (w: Partial<Weather> = {}) => ({ weather: { ...beau, ...w }, exposure: "outdoor" as const, cues: [] });
const calme: SceneADire = {
  graine: 42,
  tour: "t1",
  moment: { day: 1, hour: 10, minute: 0 },
  lumiere: "bright",
  lieu: "Le Fanal",
  piece: null,
  entre: false,
  ecoulees: 5,
  meteo: null,
  reperes: [],
  presences: null,
  mouvements: [],
  gestes: [],
  phrases: [],
  dejaDites: [],
};
const geste = (nom: string, plus: Partial<SceneADire["gestes"][number]> = {}) => ({ nom, geste: "écoute la conversation d'à côté", air: null, voix: null, ...plus });
/** Des noms de tous les genres, à voyelle initiale, à h, avec article ou en libellé. */
const NOMS = ["Mabelle", "Odon Barrique", "Anna", "Élie", "Hugo", "Alix", "la femme au manteau gris", "l'homme à la cicatrice", "une personne masquée"];

const lot = (nom: string) => SCENE.find((l) => l.lot === nom)!.textes;

describe("les tournures", () => {
  it("sont au moins trois par sorte, toutes différentes", () => {
    for (const { lot: nom, textes: liste } of SCENE) {
      expect(liste.length, nom).toBeGreaterThanOrEqual(3);
      expect(new Set(liste).size, nom).toBe(liste.length);
    }
    for (const nom of ["geste-air", "geste"]) expect(lot(nom).length).toBeGreaterThanOrEqual(6);
  });
});

describe("direLaScene", () => {
  const arrivee: SceneADire = { ...calme, entre: true, meteo: dehors(), presences: 3, reperes: ["le comptoir", "une sortie, vers la rue"] };

  it("redonne le même texte pour le même tour", () => {
    expect(direLaScene(arrivee)).toEqual(direLaScene({ ...arrivee }));
    expect(direLaScene(arrivee)!.texte).toContain("Fanal");
  });

  it("dix arrivées au même endroit donnent au moins six textes", () => {
    const textes = Array.from({ length: 10 }, (_, i) =>
      direLaScene({ ...arrivee, tour: `t${i}`, moment: { day: i, hour: (i * 5) % 24, minute: 0 }, meteo: dehors({ sky: SKIES[i % SKIES.length]!, precipitation: PRECIPITATIONS[i % PRECIPITATIONS.length]! }) })!.texte
    );
    expect(new Set(textes).size).toBeGreaterThanOrEqual(6);
  });

  it("ne reprend pas une tournure du texte d'avant", () => {
    let avant: string[] = [];
    for (let i = 0; i < 40; i++) {
      const dit = direLaScene({ ...arrivee, tour: `t${i}`, gestes: [geste("Anna"), geste("Hugo")], dejaDites: avant })!;
      expect(dit.tournures.filter((t) => avant.includes(t))).toEqual([]);
      expect(new Set(dit.tournures).size).toBe(dit.tournures.length);
      avant = dit.tournures;
    }
  });

  it("se tait quand rien ne bouge, et compte de deux à cinq phrases en entrant", () => {
    expect(direLaScene(calme)).toBeNull();
    const chargee = direLaScene({ ...arrivee, ecoulees: 200, gestes: [geste("Anna", { voix: "sec" }), geste("Hugo")], phrases: ["Alix refuse le rendez-vous."], mouvements: [{ nom: "Élie", change: "leave" }] })!;
    expect(chargee.phrases.length).toBeLessThanOrEqual(longueurVisee("arrivee") + 1);
    // Ce qui se dit et qui part passe avant l'heure et le compte des gens.
    expect(chargee.texte).toContain("Alix refuse le rendez-vous.");
    expect(chargee.texte).toContain("Élie");
    expect(direLaScene({ ...arrivee, meteo: null, reperes: [], presences: null })!.tournures).toHaveLength(2);
  });

  it("tient quel que soit le nom : aucune case vide, une majuscule au début, aucune élision manquée", () => {
    for (const nom of NOMS)
      for (let i = 0; i < 25; i++)
        for (const s of [
          { gestes: [geste(nom)] },
          { gestes: [geste(nom, { air: "las", voix: "registre bas" })] },
          { mouvements: [{ nom, change: "leave" as const }, { nom: "Bran", change: "arrive" as const }] },
          { gestes: [geste(nom)], phrases: [`${nom} refuse le rendez-vous.`] },
          { entre: true, lieu: nom, piece: "Cuisine" },
        ]) {
          const { texte } = direLaScene({ ...calme, tour: `t${i}`, ...s })!;
          expect(texte.toLowerCase()).toContain(nom.toLowerCase());
          expect(texte).toMatch(/^[\p{Lu}]/u);
          expect(texte).not.toMatch(/[{}]|undefined| {2}|\. \p{Ll}|(?<!\p{L})(?:(?:de|le|la|que) (?:Anna|Élie|Alix|une)|(?:le|la) l'|(?:de|à) les? )/u);
        }
  });

  it("dit d'une phrase la personne qui agit puis parle, sans redire son nom", () => {
    const { texte } = direLaScene({ ...calme, gestes: [geste("Anna", { air: "las" })], phrases: ["Anna refuse le rendez-vous."] })!;
    expect(texte.match(/Anna/g)).toHaveLength(1);
    expect(texte).toMatch(/(?:puis|l'instant d'après,) refuse le rendez-vous\.$/);
    // Une négation ne se raccroche pas à « puis ».
    expect(direLaScene({ ...calme, gestes: [geste("Anna")], phrases: ["Anna n'a rien entendu dire du personnage."] })!.texte).toContain("Anna n'a rien entendu dire du personnage.");
  });

  it("dit d'une phrase deux gestes du même présent, et deux personnes au même moment (V4-306)", () => {
    for (let i = 0; i < 30; i++) {
      const deux = direLaScene({ ...calme, tour: `t${i}`, gestes: [geste("Anna", { geste: "essuie une chope" }), geste("Anna", { geste: "soupire", air: "las" })] })!;
      expect(deux.phrases).toHaveLength(1);
      expect(deux.texte).toMatch(/Anna.*essuie une chope.*soupire/);
      expect(deux.texte.match(/Anna/g)).toHaveLength(1);
      const ensemble = direLaScene({ ...calme, tour: `t${i}`, gestes: [geste("Bran", { geste: "essuie une chope" }), geste("Anna", { geste: "soupire" })] })!;
      expect(ensemble.phrases).toHaveLength(1);
      expect(ensemble.texte).toMatch(/Bran essuie une chope.*Anna.*soupire/);
      expect(ensemble.texte).not.toMatch(/que Anna/);
      const incise = direLaScene({ ...calme, tour: `t${i}`, gestes: [geste("Bran", { geste: "essuie une chope", air: "las" }), geste("Anna", { geste: "soupire" })] })!;
      expect(incise.texte).not.toMatch(/las (?:et|pendant|alors|tandis) /);
    }
  });

  it("ne dit jamais une cause que le moteur ne porte pas (V4-306)", () => {
    for (const { textes } of SCENE) for (const t of textes) expect(t).not.toMatch(/(?<!\p{L})(?:car|parce que|si bien|du coup|à cause|grâce à|pourtant|mais)(?!\p{L})/iu);
  });

  it("reprend la personne que le geste vise d'un pronom ou de son métier connu, jamais d'un mot qu'on ne lui a pas donné (V4-306)", () => {
    const parler = (g: Partial<SceneADire["gestes"][number]>, nom = "Mabelle") =>
      Array.from({ length: 30 }, (_, i) => direLaScene({ ...calme, tour: `t${i}`, geste: { personne: "tu", nom: "", gestes: [{ verbe: "parler", cible: { sorte: "personne", nom }, paroles: null, issue: null }] }, gestes: [geste(nom, g)] })!.phrases.at(-1)!.texte.toLowerCase());
    for (const t of parler({ genre: "f" })) expect(t).toMatch(/(?<!\p{L})elle(?!\p{L})/u);
    for (const t of parler({ reprises: ["l'aubergiste"] })) expect(t).toContain("l'aubergiste");
    for (const t of parler({}, "la femme au manteau gris")) expect(t).not.toContain("femme");
    for (const t of parler({})) expect(t).toContain("mabelle");
  });

  it("nomme jusqu'à trois départs, puis les compte", () => {
    const partis = (n: number) => direLaScene({ ...calme, mouvements: NOMS.slice(0, n).map((nom) => ({ nom, change: "leave" as const })) })!.texte;
    expect(partis(3)).toContain("Mabelle, Odon Barrique et Anna");
    expect(partis(4).toLowerCase()).toContain(TROP_DE_NOMS);
    expect(partis(4)).not.toContain("Mabelle");
  });

  it("dit le temps qu'il fait là où l'on est : le ciel dehors, à travers les murs dedans", () => {
    for (const precipitation of PRECIPITATIONS)
      for (const sky of SKIES)
        for (const wind of WINDS) {
          const w = { ...beau, precipitation, sky, wind };
          expect(direLaScene({ ...calme, meteo: dehors(w) })).not.toBeNull();
          // Dedans sans rien qui traverse les murs : rien à en dire.
          expect(direLaScene({ ...calme, meteo: { weather: w, exposure: "indoor", cues: [] } })).toBeNull();
        }
    const dedans = direLaScene({ ...calme, meteo: { weather: { ...beau, precipitation: "rain" }, exposure: "indoor", cues: ["rain_on_roof"] } })!;
    expect(lot("percu-rain_on_roof")).toContain(dedans.texte);
    expect(cleDuTemps(dehors())).not.toBe(cleDuTemps(dehors({ precipitation: "rain" })));
  });

  it("dit le temps passé à partir d'une heure", () => {
    expect([60, 100, 180, 1440, 2900].map(dureeDite)).toEqual(["une heure", "deux heures", "trois heures", "un jour", "deux jours"]);
    expect(dureeDite(15 * 60)).toBe("quinze heures");
    expect(direLaScene({ ...calme, ecoulees: 180 })!.texte.toLowerCase()).toContain("trois heures");
    expect([4, 6, 9, 12, 15, 20, 23].map(momentDuJour)).toEqual(["nuit", "aube", "matin", "midi", "apres_midi", "soir", "nuit"]);
  });
});
