import { describe, expect, it } from "vitest";
import { especesDuMonde, type EspeceDePeuple } from "../longevite";
import { petiteCarte } from "./petiteCarte";
import { avecLesVies, choixDOffice, especesChoisies, quelquUnPeutNaitre, SANS_AGE, tirerLesEspeces, type PeupleDeCarte, type Presences } from "./especesDesPeuples";
import { peuplesDeLaCarte } from "./peuples";
import { azgaarFileToWorldExport } from "./toWorldExport";

const HUMAIN: EspeceDePeuple = { key: "human", name: "Humain", lifespan: 90, adult: 18 };
const ELFE: EspeceDePeuple = { key: "elf", name: "Elfe", lifespan: 750, adult: 150 };
const p = (id: string, parentId: string | null = null, proposee: string | null = null): PeupleDeCarte => ({ id, name: id, parentId, villes: 1, proposee });

describe("l'espèce des peuples d'une carte (V4-41)", () => {
  it("lit les peuples de la carte, et l'espèce que dit leur langue", () => {
    expect(peuplesDeLaCarte(petiteCarte()).map((x) => [x.name, x.proposee])).toEqual([["Granois", null]]);
    const elfique = structuredClone(petiteCarte()) as { pack: { cultures: { i: number; base?: number }[] }; nameBases?: unknown };
    elfique.pack.cultures[1]!.base = 0;
    elfique.nameBases = [{ name: "Elven", b: "Aelin,Tharn" }];
    const peuples = peuplesDeLaCarte(elfique);
    expect(peuples[0]!.proposee).toBe("elf");
    expect(choixDOffice(peuples)).toEqual({ "c-1": "elf" });
    expect(peuplesDeLaCarte({})).toEqual([]);
  });

  it("tire la même chose pour une même graine, et un peuple issu d'un autre garde son espèce", () => {
    const peuples = [p("c-1"), p("c-2", "c-1"), p("c-3", "c-2"), ...Array.from({ length: 30 }, (_, k) => p(`c-${k + 10}`))];
    const cles = ["human", "elf", "dwarf", "orc"];
    const a = tirerLesEspeces(peuples, cles, 7);
    expect(tirerLesEspeces(peuples, cles, 7)).toEqual(a);
    expect(tirerLesEspeces(peuples, cles, 8)).not.toEqual(a);
    expect([a["c-2"], a["c-3"]]).toEqual([a["c-1"], a["c-1"]]);
    expect(new Set(Object.values(a))).toEqual(new Set(cles));
  });

  it("tous humains : rien n'est écrit, le monde reste celui d'avant", () => {
    expect(especesChoisies({ "c-1": "human" }, [HUMAIN, ELFE])).toBeUndefined();
    expect(especesChoisies({ "c-1": "elf", "c-2": "human" }, [HUMAIN, ELFE])).toEqual({ "c-1": ELFE, "c-2": HUMAIN });
  });

  it("l'espèce choisie entre dans le monde importé et sur la page des villes", () => {
    const { data } = azgaarFileToWorldExport(petiteCarte(), { especes: { "c-1": ELFE } });
    const monde = data.blocks.find((b) => b.blockType === "generated_world")!.data as { world: { cultures: { species?: EspeceDePeuple }[] } };
    expect(monde.world.cultures[0]!.species).toEqual(ELFE);
    const villes = data.blocks.filter((b) => b.blockType === "settlement").map((b) => b.data as { history_present?: { species?: unknown } });
    expect(villes.some((v) => v.history_present?.species !== undefined)).toBe(true);
  });
});

describe("la présence et la longévité des espèces (V4-419)", () => {
  const cles = ["human", "elf", "dwarf", "orc"];
  const peuples = Array.from({ length: 12 }, (_, k) => p(`c-${k + 1}`));
  const compter = (cle: string, presences: Presences) =>
    Array.from({ length: 100 }, (_, g) => Object.values(tirerLesEspeces(peuples, cles, g + 1, presences)).filter((c) => c === cle).length).reduce((a, b) => a + b, 0);

  it("« au hasard » partout redonne le tirage d'avant, au nom près", () => {
    const dit = Object.fromEntries(cles.map((c) => [c, "random" as const]));
    for (let g = 1; g <= 20; g++) expect(tirerLesEspeces(peuples, cles, g, dit)).toEqual(tirerLesEspeces(peuples, cles, g));
  });

  it("une espèce absente ne peuple personne ; plus sa présence est forte, plus elle peuple, pour chaque espèce", () => {
    for (const cle of cles) {
      expect(compter(cle, { [cle]: "absent" })).toBe(0);
      const [rare, hasard, courante, dominante] = (["rare", "random", "common", "dominant"] as const).map((x) => compter(cle, { [cle]: x }));
      expect(rare!).toBeGreaterThan(0);
      expect(hasard!).toBeGreaterThan(rare!);
      expect(courante!).toBeGreaterThan(hasard!);
      expect(dominante!).toBeGreaterThan(courante!);
      // Dominante : plus de la moitié des peuples.
      expect(dominante!).toBeGreaterThan(600);
    }
  });

  it("toutes absentes : refusé, et rien n'est tiré ; une seule présente les peuple tous", () => {
    const aucune = Object.fromEntries(cles.map((c) => [c, "absent" as const]));
    expect(quelquUnPeutNaitre(cles, aucune)).toBe(false);
    expect(tirerLesEspeces(peuples, cles, 3, aucune)).toEqual({});
    expect(new Set(Object.values(tirerLesEspeces(peuples, cles, 3, { ...aucune, elf: "rare" })))).toEqual(new Set(["elf"]));
  });

  it("un jeu de règles sans humains ne peuple pas le monde d'humains", () => {
    expect(new Set(Object.values(tirerLesEspeces(peuples, ["elf", "orc"], 3)))).toEqual(new Set(["elf", "orc"]));
  });

  it("une longévité réglée entre dans l'espèce du peuple, l'humaine comprise ; sans réglage, rien ne change", () => {
    expect(especesChoisies({ "c-1": "human" }, [HUMAIN, ELFE], { human: 200 })).toEqual({ "c-1": { ...HUMAIN, lifespan: 200 } });
    expect(especesChoisies({ "c-1": "human" }, [HUMAIN, ELFE], { elf: 200 })).toBeUndefined();
    expect(avecLesVies([HUMAIN, ELFE], {})).toEqual([HUMAIN, ELFE]);
  });

  it("l'âge adulte de la fiche tient, sauf s'il dépasse la nouvelle vie ; jamais avancé sous dix-huit ans", () => {
    const vies = (e: EspeceDePeuple, vie: number) => avecLesVies([e], { [e.key]: vie })[0];
    expect(vies(ELFE, SANS_AGE)).toMatchObject({ lifespan: 10_000, adult: 150 });
    expect(vies(ELFE, 100)).toMatchObject({ lifespan: 100, adult: 20 });
    expect(vies(ELFE, 1)).toMatchObject({ lifespan: 20, adult: 18 });
    expect(vies(HUMAIN, 30)).toMatchObject({ lifespan: 30, adult: 18 });
  });

  it("une longévité changée se retrouve dans le monde et change ses règnes ; sans rien toucher, l'histoire est la même", () => {
    const monde = (vies: Record<string, number>) => {
      const especes = especesChoisies({ "c-1": "elf" }, [HUMAIN, ELFE], vies);
      const { data } = azgaarFileToWorldExport(petiteCarte(), { years: 400, ...(especes ? { especes } : {}) });
      return data.blocks.find((b) => b.blockType === "generated_world")!.data as { world: { cultures: { id: string; species?: EspeceDePeuple }[] }; history: unknown };
    };
    const [fiche, court] = [monde({}), monde({ elf: 60 })];
    expect(especesDuMonde(court.world).get("c-1")).toMatchObject({ key: "elf", lifespan: 60 });
    expect(court.history).not.toEqual(fiche.history);
    expect(monde({ elf: ELFE.lifespan }).history).toEqual(fiche.history);
  });
});
