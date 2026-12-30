import { describe, expect, it } from "vitest";
import { CHAMPS_FR } from "@/src/i18n/plume/champsFr";
import { MOTS_EN_SITUATION } from "@/src/i18n/plume/motsEnSituationFr";
import { SeededRng } from "../dice/rng";
import { direLaScene, momentDuJour, type SceneADire } from "../rules/texteDeScene";
import { FEELS, PRECIPITATIONS, SKIES, WINDS } from "../weather/weather";
import { SEASONS } from "../weather/season";
import { BIOMES } from "../worldgen/biomes";
import { OCCUPANT_PLACE_TYPES } from "../worldgen/occupants";
import { conditionsVraies, type Situation } from "./conditions";
import { CHAMPS, corpsDuPersonnage, DEDUCTIONS, deduire, etalDe, fouleDe, lumiereAvecFlamme, SENS, serieusementBlesse, soleilBas, tirerLesTouches, type CleDeChamp } from "./sensible";

const permis = (s: Situation) => deduire(conditionsVraies(s)).map((d) => d.champ);

describe("ce qu'un état du jeu permet", () => {
  it("la nuit à la bougie, la pénombre ; en plein jour ou dans le noir complet, jamais", () => {
    expect(permis({ lumiere: lumiereAvecFlamme("dark", true), flamme: true, exposition: "indoor" })).toContain("penombre");
    expect(permis({ lumiere: "bright", flamme: true, exposition: "indoor" })).not.toContain("penombre");
    expect(permis({ lumiere: "dim", exposition: "indoor" })).not.toContain("penombre");
    expect(permis({ lumiere: lumiereAvecFlamme("dark", false), exposition: "indoor" })).toEqual(["noir"]);
  });

  it("la pluie s'entend dedans et se sent dehors", () => {
    expect(permis({ exposition: "indoor", precipitation: "rain", percu: "rain_on_roof" })).toEqual(["tambourinement"]);
    expect(permis({ exposition: "outdoor", precipitation: "rain" }).sort()).toEqual(["averse", "ruissellement", "terre_mouillee"]);
  });

  it("un seul axe suffit à empêcher : pas de silence sous l'orage", () => {
    const nuit = { moment: "nuit", exposition: "indoor", foule: "seul" } as const;
    expect(permis(nuit)).toEqual(["silence"]);
    expect(permis({ ...nuit, percu: "thunder" })).toEqual(["tonnerre"]);
  });

  it("sans rien savoir, rien ne se sent", () => {
    expect(permis({})).toEqual([]);
  });

  it("chaque déduction dit sa cause, et chaque champ a au moins une déduction", () => {
    for (const d of DEDUCTIONS) expect(d.cause.trim(), d.champ).not.toBe("");
    expect(new Set(DEDUCTIONS.map((d) => d.champ))).toEqual(new Set(Object.keys(CHAMPS)));
  });
});

describe("les mesures rangées", () => {
  it("la foule se rapporte à la place", () => {
    expect([0, 1, 3, 5, 9].map((n) => fouleDe(n, null))).toEqual(["vide", "seul", "peu", "du_monde", "plein"]);
    expect(fouleDe(5, 20)).toBe("plein");
    expect(fouleDe(9, 400)).toBe("du_monde");
  });

  it("une blessure ne se dit que si elle est sérieuse à coup sûr", () => {
    expect([serieusementBlesse(0, 0), serieusementBlesse(2, 0), serieusementBlesse(3, 0), serieusementBlesse(7, 6500), serieusementBlesse(8, 6500)]).toEqual([false, true, false, true, false]);
  });

  it("l'étal et la carte ne donnent que ce qu'ils portent", () => {
    expect(etalDe([{ group: "mains", family: "fish" }, { group: "drinks", family: "drink" }])).toEqual({ etal_poisson: false, etal_viande: false, etal_epices: false, etal_betes: false, on_y_mange: true });
    expect(etalDe([{ group: "goods", family: "fish" }])).toMatchObject({ etal_poisson: true, on_y_mange: false });
  });

  it("le corps", () => {
    expect(permis(corpsDuPersonnage({ epuisement: 1, conditions: ["frightened"], blesse: false, faim: true, soif: false, froid: false, chaleur: false }))).toEqual(["corps_fatigue", "corps_faim", "corps_peur"]);
  });
});

/** Un état du jeu tiré au hasard, mais possible. */
function tirerUnEtat(rng: SeededRng): { situation: Situation; heure: number } {
  const un = <T>(l: readonly T[]): T => l[rng.nextInt(l.length)]!;
  const oui = (sur = 2) => rng.nextInt(sur) === 0;
  const heure = rng.nextInt(24);
  const exposition = un(["indoor", "sheltered", "outdoor"] as const);
  const precipitation = oui() ? "none" : un(PRECIPITATIONS);
  const flamme = oui();
  const ambiante = heure >= 8 && heure < 18 ? "bright" : heure >= 6 && heure < 22 ? "dim" : "dark";
  return {
    heure,
    situation: {
      moment: momentDuJour(heure), lumiere: lumiereAvecFlamme(ambiante, flamme), flamme, exposition, precipitation,
      ciel: precipitation === "none" ? un(SKIES) : "overcast", vent: un(WINDS), brouillard: precipitation === "none" && oui(5), temperature: un(FEELS), saison: un(SEASONS), biome: un(BIOMES),
      percu: exposition === "indoor" && precipitation === "rain" ? "rain_on_roof" : null, soleil_bas: soleilBas(heure), lieu: un(OCCUPANT_PLACE_TYPES), foule: fouleDe(rng.nextInt(12), null),
      etal_poisson: oui(6), etal_viande: oui(6), etal_epices: oui(6), etal_betes: oui(6), on_y_mange: oui(),
      corps_fatigue: oui(6), corps_faim: oui(6), corps_soif: oui(6), corps_transi: oui(8), corps_brulant: false, corps_blesse: oui(6), corps_peur: oui(8),
    },
  };
}

describe("mille tours tirés", () => {
  it("aucune touche sans sa cause, deux au plus, de sens et de causes différents, jamais celles d'avant ; et la même graine redonne le même texte", () => {
    const rng = new SeededRng(7);
    const vus = new Set<string>();
    let dejaDites: string[] = [];
    let avant: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const { situation, heure } = tirerUnEtat(rng);
      const scene: SceneADire = {
        graine: 3, tour: `t${i}`, moment: { day: 3, hour: heure, minute: 0 }, lumiere: situation.lumiere!, lieu: "Le Fanal", piece: null, entre: i % 2 === 0, ecoulees: 5, meteo: null,
        reperes: [], presences: null, mouvements: [], gestes: [{ nom: "Mabelle", geste: "essuie une chope", air: i % 3 ? "las" : null, voix: null }], phrases: [], sensible: situation, dejaDites,
      };
      const dite = direLaScene(scene)!;
      expect(direLaScene(scene)).toEqual(dite);
      const champs = dite.causes.map((c) => c.champ as CleDeChamp);
      const possibles = deduire(conditionsVraies(situation));
      for (const c of dite.causes) expect(possibles).toContainEqual(expect.objectContaining(c));
      expect(champs.length).toBeLessThanOrEqual(2);
      expect(new Set(champs.map((c) => CHAMPS[c])).size).toBe(champs.length);
      expect(new Set(dite.causes.map((c) => c.cause)).size).toBe(champs.length);
      expect(champs.filter((c) => avant.includes(c))).toEqual([]);
      if (/pénombre/i.test(dite.texte)) expect(situation.lumiere).toBe("dim");
      if (champs.length > 0) for (const c of champs) vus.add(c);
      // La touche est bien dans le texte, avec les mots de son champ et d'aucun autre.
      for (const c of champs) expect([CHAMPS_FR[c], ...MOTS_EN_SITUATION.filter((m) => m.champ === c)].flatMap((m) => [...(m.noms ?? []), ...(m.images ?? []), ...(m.fonds ?? [])]).some((mot) => dite.texte.toLowerCase().includes(mot.toLowerCase())), `${c} : ${dite.texte}`).toBe(true);
      avant = champs;
      dejaDites = dite.tournures;
    }
    expect(vus.size).toBeGreaterThan(30);
  });

  it("un tour où rien ne bouge reste sans texte", () => {
    const calme: SceneADire = { graine: 1, tour: "t", moment: { day: 1, hour: 23, minute: 0 }, lumiere: "dim", lieu: "Le Fanal", piece: null, entre: false, ecoulees: 1, meteo: null, reperes: [], presences: null, mouvements: [], gestes: [], phrases: [], dejaDites: [], sensible: { flamme: true, exposition: "indoor" } };
    for (let i = 0; i < 20; i++) expect(direLaScene({ ...calme, tour: `t${i}` })).toBeNull();
  });

  it("ce qu'une touche dit du temps ou de la lumière ne se redit pas à côté", () => {
    const pluie = { sky: "overcast", precipitation: "rain", wind: "calm", fog: false, temperatureC: 12, feel: "cool", season: null } as const;
    for (let i = 0; i < 30; i++) {
      const dite = direLaScene({ graine: 1, tour: `t${i}`, moment: { day: 1, hour: 23, minute: 0 }, lumiere: "dim", lieu: "Le Fanal", piece: null, entre: true, ecoulees: null, meteo: { weather: pluie, exposure: "indoor", cues: ["rain_on_roof"] }, reperes: [], presences: null, mouvements: [], gestes: [], phrases: [], dejaDites: [], sensible: { flamme: true, exposition: "indoor", percu: "rain_on_roof" } })!;
      const champs = dite.causes.map((c) => c.champ);
      expect(champs.includes("tambourinement")).toBe(!dite.tournures.some((t) => t.startsWith("percu-")));
      expect(champs.includes("penombre") || champs.includes("fumee")).toBe(!dite.tournures.some((t) => t.startsWith("lumiere-")));
    }
  });

  it("le tirage s'arrête quand il n'y a plus rien de permis", () => {
    expect(tirerLesTouches({ vraies: new Set(), dejaDits: new Set(), combien: 2, rng: new SeededRng(1) })).toEqual([]);
  });
});

describe("les champs lexicaux", () => {
  const entrees = Object.entries(CHAMPS_FR) as [CleDeChamp, (typeof CHAMPS_FR)[CleDeChamp]][];

  it("vingt champs au moins, chacun avec dix entrées au moins, et de quoi remplir chaque case", () => {
    expect(entrees.length).toBeGreaterThanOrEqual(20);
    expect(new Set(entrees.map(([c]) => CHAMPS[c]))).toEqual(new Set(SENS));
    for (const [cle, champ] of entrees) {
      const tout = Object.values(champ).flat();
      expect(new Set(tout).size, cle).toBe(tout.length);
      expect(tout.length, cle).toBeGreaterThanOrEqual(10);
      for (const sorte of ["noms", "adjectifs", "verbes", "images"] as const) expect(champ[sorte].length, `${cle}.${sorte}`).toBeGreaterThanOrEqual(3);
      // Le corps du personnage ne qualifie pas le geste d'une autre personne.
      expect(champ.fonds.length > 0, cle).toBe(CHAMPS[cle] !== "corps");
    }
  });

  it("des mots qui s'emboîtent : pas d'adresse, pas de majuscule, pas de point, un nom au singulier", () => {
    for (const [cle, champ] of entrees) {
      for (const mot of Object.values(champ).flat()) expect(mot, cle).not.toMatch(/(?<!\p{L})(?:tu|te|toi|ton|ta|tes|vous|votre|vos|il|elle)(?!\p{L})|[.{}\d—’]|^\p{Lu}/u);
      for (const nom of champ.noms) expect(nom, cle).toMatch(/^(?:le |la |l'|un |une )/);
    }
  });
});
