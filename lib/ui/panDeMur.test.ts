import { describe, expect, it } from "vitest";
import { ajouterUnCoude, bandeDesCoudes, longueurRestante, murPeint, panDeMurSous, traitsDesPans, voisinsDebout, type ZoneDurable } from "@/lib/ui/planCombat";
import { apercuDeLaPoussee } from "@/src/core/rules/zones";
import { cibleEtPan, corpsJetCible, idDuPan } from "@/lib/ui/initiative";
import { cibleDuPanVise, viserUnPan } from "@/lib/ui/panDeMurVise";

/** V4-179 (esquisse A) — le pan de mur qu'on touche sur le plan, son dessin, et la cible qu'il devient. */
const glace: ZoneDurable = {
  id: "z1",
  label: "Mur de glace",
  forme: "cercle",
  taille: 30,
  ancreId: "objet",
  opaque: false,
  mur: {
    forme: "ligne", angle: 0, taille: 30, tailleMax: 30, epaisseur: 0.3, cote: null, portee: null, bloquePassage: true, bloqueVue: false, posable: false,
    pans: { nombre: 10, longueur: 3, ca: 12, pv: 30, degats: [[2, 24], [4, 30]], breches: [4] },
  },
};
const jetons = [{ id: "objet", pos: { x: 15, y: 10 } }];

describe("V4-179 — un pan de mur sur le plan", () => {
  it("le doigt sur le tracé touche le pan le plus proche ; une brèche ou le vide, rien", () => {
    expect(panDeMurSous([glace], jetons, { x: 7.5, y: 10.3 })).toMatchObject({ objetId: "objet", rang: 2, label: "Mur de glace, pan 3", ca: 12, restants: 6, pv: 30 });
    expect(panDeMurSous([glace], jetons, { x: 13, y: 10 })).toMatchObject({ rang: 4, tombe: { voisins: [3, 5] } });
    expect(panDeMurSous([glace], jetons, { x: 7.5, y: 12 })).toBeNull();
  });

  it("un Mur de force se vise entier pour le faire tomber", () => {
    const force: ZoneDurable = { ...glace, label: "Mur de force", mur: { ...glace.mur!, pans: undefined, tombeSous: ["disintegrate"] } };
    expect(panDeMurSous([force], jetons, { x: 20, y: 10 })).toMatchObject({ rang: 0, ca: null, tombeSous: ["disintegrate"] });
  });

  it("neuf jointures, et la brèche suit le pan 5 (x de 12 à 15)", () => {
    const t = traitsDesPans(glace.mur!, { x: 15, y: 10 });
    expect(t.jointures).toHaveLength(9);
    expect(t.breches).toHaveLength(1);
    expect(t.breches[0]![0]).toEqual({ x: 12, y: 10 });
    expect(t.breches[0]!.at(-1)).toEqual({ x: 15, y: 10 });
  });

  it("visé, le pan devient la première cible de l'outil de dés, et le corps du jet porte son rang", () => {
    const pan = panDeMurSous([glace], jetons, { x: 7.5, y: 10 })!;
    viserUnPan({ ...pan, combatId: "c1" });
    expect(cibleDuPanVise("c2", () => "")).toEqual([]);
    const [cible] = cibleDuPanVise("c1", (p) => `CA ${p.ca}`);
    expect(cible).toEqual({ id: idDuPan("objet", 2), label: "Mur de glace, pan 3", info: "CA 12", pv: { current: 6, max: 30 } });
    expect(cibleEtPan(cible!.id)).toEqual({ targetId: "objet", pan: 2 });
    const corps = corpsJetCible({ kind: "attack", acteur: { kind: "character", entityId: "e" }, action: { kind: "weapon", itemId: "w" }, cibleId: cible!.id });
    expect(corps).toMatchObject({ targetId: "objet", pan: 2 });
    viserUnPan(null);
  });
});

describe("V4-181 (esquisses A et A) — la poussée choisie, l'effondrement proposé", () => {
  it("un pan tombé propose ses voisins debout ; un anneau se referme", () => {
    expect(voisinsDebout({ nombre: 10, breches: [4, 5] }, 4, false)).toEqual([3]);
    expect(voisinsDebout({ nombre: 10, breches: [0] }, 0, false)).toEqual([1]);
    expect(voisinsDebout({ nombre: 10, breches: [0] }, 0, true)).toEqual([9, 1]);
  });

  it("l'aperçu montre qui est pris dans le mur tracé et où il sera poussé ; retourné, de l'autre côté", () => {
    const mur = { forme: "ligne" as const, tailleMax: 30, epaisseur: 0.3 };
    const creatures = [{ id: "gob", pos: { x: 5, y: 10.1 } }, { id: "loin", pos: { x: 5, y: 14 } }, { id: "rien", pos: null }];
    const [gob] = apercuDeLaPoussee(mur, { x: 0, y: 10 }, { x: 20, y: 10 }, creatures, []);
    expect(apercuDeLaPoussee(mur, { x: 0, y: 10 }, { x: 20, y: 10 }, creatures, [])).toHaveLength(1);
    expect(gob).toMatchObject({ id: "gob", de: { x: 5, y: 10.1 } });
    expect(gob!.vers.y).toBeGreaterThan(10.1);
    const [retourne] = apercuDeLaPoussee(mur, { x: 0, y: 10 }, { x: 20, y: 10 }, creatures, ["gob"]);
    expect(retourne!.vers.y).toBeLessThan(10);
  });
});

describe("V4-181 (esquisse A) — la couche du dessus d'un Mur prismatique se vise", () => {
  const couche = (id: string, tombee: boolean, seuil: number | null, typeDeDegats: string | null, degats = 0, sorts: string[] = []) => ({ id, label: id, tombee, degats, seuil, typeDeDegats, sorts });
  const prisme: ZoneDurable = {
    ...glace,
    label: "Mur prismatique",
    mur: {
      ...glace.mur!,
      pans: undefined,
      couches: { ca: 10, liste: [couche("rouge", true, 25, "cold", 25), couche("orange", false, null, null, 0, ["gust-of-wind"]), couche("jaune", false, 60, "force", 12)] },
    },
  };

  it("la première couche debout est visée, avec sa CA ; une couche de dégâts compte ce qui lui reste", () => {
    expect(panDeMurSous([prisme], jetons, { x: 20, y: 10 })).toMatchObject({ rang: 1, label: "Mur prismatique, couche orange", ca: 10, pv: 0, restants: 0 });
    const jaune = { ...prisme, mur: { ...prisme.mur!, couches: { ca: 10, liste: prisme.mur!.couches!.liste.map((c) => ({ ...c, tombee: c.id !== "jaune" })) } } };
    expect(panDeMurSous([jaune], jetons, { x: 20, y: 10 })).toMatchObject({ rang: 2, pv: 60, restants: 48 });
  });

  it("toutes tombées, le mur ne se touche plus", () => {
    const fini = { ...prisme, mur: { ...prisme.mur!, couches: { ca: 10, liste: prisme.mur!.couches!.liste.map((c) => ({ ...c, tombee: true })) } } };
    expect(panDeMurSous([fini], jetons, { x: 20, y: 10 })).toBeNull();
  });
});

describe("V4-181 (esquisse A) — le Mur de vent posé à coudes sur le plan", () => {
  it("chaque touche ajoute un coude ; le dernier tronçon s'arrête à ce qui reste", () => {
    let c = ajouterUnCoude([], { x: 0, y: 0 }, 15);
    c = ajouterUnCoude(c, { x: 6, y: 0 }, 15);
    c = ajouterUnCoude(c, { x: 6, y: 6 }, 15);
    expect(longueurRestante(c, 15)).toBe(3);
    c = ajouterUnCoude(c, { x: -4, y: 6 }, 15);
    expect(c.at(-1)).toEqual({ x: 3, y: 6 });
    expect(longueurRestante(c, 15)).toBe(0);
    expect(ajouterUnCoude(c, { x: 0, y: 10 }, 15)).toEqual(c);
  });

  it("le mur posé se peint en bande le long de ses coudes", () => {
    const vent: ZoneDurable = { ...glace, label: "Mur de vent", mur: { ...glace.mur!, pans: undefined, epaisseur: 0.3, trace: [{ x: -3, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 6 }] } };
    const peint = murPeint(vent.mur!, { x: 10, y: 10 });
    expect(peint.contour).toMatchObject({ type: "polygone" });
    expect((peint.contour as { points: unknown[] }).points).toHaveLength(6);
    expect(bandeDesCoudes([{ x: 0, y: 0 }, { x: 4, y: 0 }], 0.4)).toEqual([{ x: 0, y: 0.2 }, { x: 4, y: 0.2 }, { x: 4, y: -0.2 }, { x: 0, y: -0.2 }]);
  });
});
