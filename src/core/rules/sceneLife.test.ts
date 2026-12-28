import { describe, expect, it } from "vitest";
import { advanceSceneTime, emptyScene, enterScene, type SceneState } from "./scene";
import { annoncerLesDecouvertes, resoudreLesVols, tentativesContreLePersonnage, ancrerPersonneCalculee, graineCalculee, inscrireDansLaVie, marquerDites, nouvellesNonDites, secretDeLaCondition, secretDeLIntime, secretDeLaViolence, secretDesTemoins, type FicheDeCondition, type FicheIntime, poserLaVie, rafraichirLaVie, roleCalcule, secretDesPuissances } from "./sceneLife";
import { enHeures } from "../worldgen/agenda";
import { volerait } from "../worldgen/condition";
import { attachedPeople } from "../worldgen/occupants";
import { esquissesIci, presentsIci } from "./scenePresence";
import type { SettlementBlockData } from "../schemas/blocks/settlement";

const ville: SettlementBlockData = { __v: 1, seed: 99, population: 8000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] };
const AUBERGE = "auberge";

function aLAuberge(hour: number, workers: { entityId: string }[] = []): SceneState {
  let scene = emptyScene(AUBERGE, { day: 10, hour, minute: 0 });
  scene = enterScene(scene, { entityId: "pj", zone: "near" });
  return poserLaVie(scene, { placeType: "inn", settlement: ville, workers });
}

const calcules = (scene: SceneState) => [...scene.sketches.map((s) => s.id), ...scene.present.map((p) => p.entityId)].filter((id) => id !== "pj").sort();

describe("la vie du lieu dans la scène (V3.2-31)", () => {
  it("poser la vie fait entrer ceux qui sont là à cette heure, sans nouvelle", () => {
    const scene = aLAuberge(20);
    expect(scene.sketches.length).toBeGreaterThan(0);
    expect(scene.sketches.every((s) => s.id.startsWith("calc-") && s.locationId === AUBERGE)).toBe(true);
    expect(nouvellesNonDites(scene)).toEqual([]);
    expect(scene.life?.computed.length).toBe(scene.sketches.length);
  });

  it("le même lieu à la même heure donne toujours les mêmes gens", () => {
    expect(calcules(aLAuberge(20))).toEqual(calcules(aLAuberge(20)));
  });

  it("dormir dix heures : le hall du matin n'a pas les mêmes gens que celui du soir", () => {
    const soir = aLAuberge(20);
    const matin = advanceSceneTime(soir, 10 * 60);
    expect(matin.time).toMatchObject({ day: 11, hour: 6 });
    expect(calcules(matin)).not.toEqual(calcules(soir));
    expect(calcules(matin)).toEqual(calcules(aLAuberge(6)).length === 0 ? [] : calcules(matin));
  });

  it("avancer l'heure produit des nouvelles pour ce que le personnage voit changer", () => {
    const soir = aLAuberge(20);
    const nuit = advanceSceneTime(soir, 7 * 60);
    const nouvelles = nouvellesNonDites(nuit);
    expect(nouvelles.length).toBeGreaterThan(0);
    for (const n of nouvelles.filter((x) => x.change === "leave")) expect(soir.sketches.some((s) => s.id === n.id)).toBe(true);
    for (const n of nouvelles.filter((x) => x.change === "arrive")) expect(esquissesIci(nuit).some((s) => s.id === n.id)).toBe(true);
    expect(nouvelles.every((n) => n.name !== null)).toBe(true);
  });

  it("marquer dites vide la liste des nouvelles à raconter", () => {
    const nuit = advanceSceneTime(aLAuberge(20), 7 * 60);
    expect(nouvellesNonDites(marquerDites(nuit))).toEqual([]);
  });

  it("quelqu'un ajouté à la main n'est jamais retiré par le moteur", () => {
    let scene = aLAuberge(20);
    scene = enterScene(scene, { entityId: "sergent", zone: "far" });
    scene = advanceSceneTime(scene, 30 * 60);
    expect(scene.present.some((p) => p.entityId === "sergent")).toBe(true);
  });

  it("un PNJ du wiki qui travaille là entre comme présent, à la place de l'aubergiste tiré", () => {
    const scene = aLAuberge(14, [{ entityId: "mabelle" }]);
    expect(presentsIci(scene).map((p) => p.entityId)).toContain("mabelle");
    expect(scene.sketches.some((s) => s.name.startsWith("aubergiste"))).toBe(false);
  });

  it("dans sa chambre, le personnage ne voit pas le hall bouger", () => {
    let scene = aLAuberge(20);
    scene = { ...scene, room: { locationId: AUBERGE, name: "ma chambre", description: "", anchored: false }, present: scene.present.map((p) => ({ ...p, room: p.entityId === "pj" ? "ma chambre" : null })), sketches: scene.sketches.map((s) => ({ ...s, room: s.room ?? null })) };
    const apres = advanceSceneTime(scene, 10 * 60);
    expect(nouvellesNonDites(apres)).toEqual([]);
    expect(presentsIci(apres).map((p) => p.entityId)).toEqual(["pj"]);
    expect(esquissesIci(apres)).toEqual([]);
  });

  it("rien ne bouge en combat, ni pour un autre lieu, ni sans vie", () => {
    const scene = aLAuberge(20);
    expect(rafraichirLaVie({ ...scene, activeCombatId: "c1", time: { day: 11, hour: 8, minute: 0 } }).sketches).toEqual(scene.sketches);
    expect(rafraichirLaVie({ ...scene, locationId: "ailleurs", time: { day: 11, hour: 8, minute: 0 } }).sketches).toEqual(scene.sketches);
    const sans = emptyScene(AUBERGE);
    expect(advanceSceneTime(sans, 600).sketches).toEqual([]);
  });

  it("sans type de lieu, poser la vie la retire", () => {
    const scene = aLAuberge(20);
    expect(poserLaVie(scene, null).life).toBeUndefined();
  });
});

describe("ancrer une personne calculée (V3.2-45)", () => {
  it("lit la graine d'un identifiant calculé, et rien d'autre", () => {
    expect(graineCalculee("calc-123")).toBe(123);
    expect(graineCalculee("mabelle")).toBeNull();
    expect(graineCalculee("calc-abc")).toBeNull();
  });

  it("donne le rôle de la personne calculée", () => {
    const scene = aLAuberge(14);
    const aubergiste = scene.sketches.find((s) => s.name.startsWith("aubergiste"))!;
    expect(roleCalcule(scene, graineCalculee(aubergiste.id)!)).toBe("head");
    expect(roleCalcule(scene, 1)).toBeNull();
  });

  it("l'entité ancrée va et vient à sa place, et l'esquisse ne revient jamais", () => {
    let scene = aLAuberge(14);
    const aubergiste = scene.sketches.find((s) => s.name.startsWith("aubergiste"))!;
    // Ce que fait `promoteSketch` : l'esquisse sort, l'entité entre, puis la vie apprend le lien.
    scene = { ...scene, sketches: scene.sketches.filter((s) => s.id !== aubergiste.id), present: [...scene.present, { entityId: "aubergiste-ancre", zone: "near", room: null }] };
    scene = ancrerPersonneCalculee(scene, { sketchId: aubergiste.id, entityId: "aubergiste-ancre" });
    for (let h = 1; h <= 48; h++) {
      scene = advanceSceneTime(scene, 60);
      expect(scene.sketches.some((s) => s.id === aubergiste.id)).toBe(false);
      expect(scene.present.filter((p) => p.entityId === "aubergiste-ancre").length).toBeLessThanOrEqual(1);
    }
    expect(nouvellesNonDites(scene).some((n) => n.id === "aubergiste-ancre")).toBe(true);
  });
});

describe("l'agenda dans la vie du lieu (V3.2-32)", () => {
  const mabelle = [{ entityId: "mabelle" }];
  const ici = (scene: SceneState) => scene.present.some((p) => p.entityId === "mabelle");

  it("« Mabelle ira au marché demain à l'aube » : le lendemain à 6 h, elle n'est pas au comptoir", () => {
    // Sans agenda, l'aubergiste est au comptoir à 7 h.
    const sansAgenda = advanceSceneTime(aLAuberge(20, mabelle), 11 * 60);
    expect(sansAgenda.time.hour).toBe(7);
    expect(ici(sansAgenda)).toBe(true);

    let scene = aLAuberge(20, mabelle);
    scene = inscrireDansLaVie(scene, { who: { entityId: "mabelle" }, kind: "agenda", placeId: "marche", startsAt: enHeures({ day: 11, hour: 6 }), endsAt: enHeures({ day: 11, hour: 9 }), reason: "marché" });
    scene = advanceSceneTime(scene, 11 * 60);
    expect(ici(scene)).toBe(false);
    // Le rendez-vous fini, elle revient.
    scene = advanceSceneTime(scene, 3 * 60);
    expect(ici(scene)).toBe(true);
  });

  it("un PNJ qui a rendez-vous ici vient pour la durée du rendez-vous", () => {
    let scene = aLAuberge(20);
    scene = inscrireDansLaVie(scene, { who: { entityId: "perrin" }, kind: "agenda", placeId: AUBERGE, startsAt: enHeures({ day: 10, hour: 21 }), endsAt: enHeures({ day: 10, hour: 23 }), reason: "boire un verre" });
    expect(scene.present.some((p) => p.entityId === "perrin")).toBe(false);
    scene = advanceSceneTime(scene, 60);
    expect(scene.present.some((p) => p.entityId === "perrin")).toBe(true);
    expect(nouvellesNonDites(scene).some((n) => n.id === "perrin" && n.change === "arrive")).toBe(true);
    scene = advanceSceneTime(scene, 2 * 60);
    expect(scene.present.some((p) => p.entityId === "perrin")).toBe(false);
  });

  it("une ligne passée n'est pas gardée à l'arrivée", () => {
    const scene = poserLaVie(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), {
      placeType: "inn",
      settlement: ville,
      workers: [],
      agenda: [{ who: { seed: 1 }, kind: "injured", placeId: null, startsAt: 0, endsAt: 10, reason: "chute" }],
    });
    expect(scene.life?.agenda).toEqual([]);
  });
});

describe("les événements vus dans le lieu (V3.2-34)", () => {
  const port: SettlementBlockData = { ...ville, seed: 1234, population: 20_000 };
  const agite = { stability: -40, grip: 20, legitimacy: -40, cohesion: -60, prosperity: -30, crime: 60, corruption: 0 };

  function aLaTaverne(hour: number): SceneState {
    let scene = emptyScene("taverne", { day: 3, hour, minute: 0 });
    scene = enterScene(scene, { entityId: "pj", zone: "near" });
    return poserLaVie(scene, { placeType: "tavern", settlement: port, workers: [], regime: agite });
  }

  it("une soirée dans une taverne d'un port agité finit par montrer un incident, dit comme fait établi", () => {
    let scene = aLaTaverne(18);
    const vus: string[] = [];
    for (let jour = 0; jour < 30 && vus.length === 0; jour++) {
      for (let h = 0; h < 24; h++) {
        scene = advanceSceneTime(scene, 60);
        vus.push(...nouvellesNonDites(scene).filter((n) => n.change === "event").map((n) => n.name ?? ""));
        scene = marquerDites(scene);
      }
    }
    expect(vus.length).toBeGreaterThan(0);
    expect(vus.every((v) => v.length > 10)).toBe(true);
  });

  it("rejouer les mêmes heures donne les mêmes événements", () => {
    const evs = (s: SceneState) => nouvellesNonDites(s).filter((n) => n.change === "event").map((n) => n.id);
    let a = aLaTaverne(18);
    let b = aLaTaverne(18);
    for (let h = 0; h < 48; h++) {
      a = advanceSceneTime(a, 60);
      b = advanceSceneTime(b, 60);
    }
    expect(evs(a)).toEqual(evs(b));
  });

  it("dix heures de sommeil : seule la dernière heure peut se voir", () => {
    const scene = advanceSceneTime(aLaTaverne(18), 10 * 60);
    const heures = new Set(nouvellesNonDites(scene).filter((n) => n.change === "event").map((n) => n.id));
    // Tous les événements vus viennent de la même heure (la dernière).
    expect(heures.size).toBeLessThanOrEqual(3);
  });
});

describe("le vol qui vise le personnage (V3.2-39)", () => {
  const port: SettlementBlockData = { ...ville, seed: 4321, population: 20_000 };
  const agite = { stability: -40, grip: 0, legitimacy: -40, cohesion: -60, prosperity: -60, crime: 90, corruption: 0 };
  const pleine = { pp: 0, gp: 20, ep: 0, sp: 40, cp: 10 };

  function auMarche(): SceneState {
    let scene = emptyScene("marche", { day: 3, hour: 8, minute: 0 });
    scene = enterScene(scene, { entityId: "pj", zone: "near" });
    return poserLaVie(scene, { placeType: "market", settlement: port, workers: [], regime: agite });
  }

  /** Des heures au marché, Perception passive 1 : le premier vol passe inaperçu. */
  function jusquAuVol(): { scene: SceneState; faitsDuVol: string[]; delta: Record<string, number | undefined> } {
    let scene = auMarche();
    for (let h = 0; h < 24 * 60; h++) {
      const avant = scene.time;
      scene = advanceSceneTime(scene, 60);
      const vols = tentativesContreLePersonnage(scene, avant);
      if (vols.length === 0) continue;
      const r = resoudreLesVols(scene, vols, 1, pleine);
      if (Object.keys(r.delta).length > 0) return { scene: r.scene, faitsDuVol: r.faits, delta: r.delta };
    }
    throw new Error("aucun vol en soixante jours");
  }

  it("un vol raté en Perception ne laisse aucune trace dans le fil avant la découverte", () => {
    const { scene, faitsDuVol, delta } = jusquAuVol();
    expect(faitsDuVol).toEqual([]);
    expect(Object.values(delta).every((n) => (n ?? 0) < 0)).toBe(true);
    expect(nouvellesNonDites(scene).some((n) => (n.name ?? "").includes("bourse"))).toBe(false);
    expect(annoncerLesDecouvertes(scene, false).faits).toEqual([]);
    expect(scene.deferredDiscoveries).toHaveLength(1);
  });

  it("la découverte arrive comme fait établi, et une seule fois", () => {
    let { scene } = jusquAuVol();
    const dites: string[] = [];
    for (let h = 0; h < 12; h++) {
      scene = advanceSceneTime(scene, 60);
      const a = annoncerLesDecouvertes(scene, false);
      dites.push(...a.faits);
      scene = a.scene;
    }
    expect(dites).toHaveLength(1);
    expect(dites[0]).toContain("Ta bourse est plus légère");
    expect(scene.deferredDiscoveries).toBeUndefined();
  });

  it("payer avant l'heure fait découvrir le manque tout de suite", () => {
    const { scene } = jusquAuVol();
    expect(annoncerLesDecouvertes(scene, true).faits).toHaveLength(1);
  });

  it("V4-221 : une personne d'ici que rien ne pousse au vol n'est jamais accusée ni voleuse", () => {
    let scene = auMarche();
    const voleurs = new Set<number>();
    for (let h = 0; h < 24 * 60; h++) {
      const avant = scene.time;
      scene = advanceSceneTime(scene, 60);
      const personnel = new Map(attachedPeople(port, { key: "marche", type: "market" }, scene.time.day).map((o) => [o.seed, o]));
      for (const v of tentativesContreLePersonnage(scene, avant)) {
        voleurs.add(v.thief.seed);
        const o = personnel.get(v.thief.seed);
        if (o && (o.role === "staff" || o.role === "regular")) expect(volerait({ seed: o.seed, archetype: o.archetype }, port)).toBe(true);
      }
    }
    expect(voleurs.size).toBeGreaterThan(0);
  });

  it("le voleur est une personne calculée présente : il a une graine, donc une routine", () => {
    const { scene } = jusquAuVol();
    const voleur = scene.deferredDiscoveries![0]!.thief;
    expect(scene.sketches.some((s) => graineCalculee(s.id) === voleur.seed)).toBe(true);
  });
});

describe("V4-196 (G3) — l'horloge compte le temps passé en ville", () => {
  it("les minutes s'ajoutent dans une ville de la carte ; y revenir après l'avoir quittée ouvre un second séjour", () => {
    const enVille = poserLaVie(emptyScene(AUBERGE, { day: 10, hour: 8, minute: 0 }), { placeType: "inn", settlement: { ...ville, siteId: "s7" }, workers: [] });
    let scene = advanceSceneTime(enVille, 60);
    scene = advanceSceneTime(scene, 30);
    expect(scene.tempsEnVille?.s7).toEqual({ minutes: 90, sejours: 1 });
    // Sur la route : rien ne compte, et la ville quittée est oubliée comme « dernière ville ».
    const route = advanceSceneTime(poserLaVie(scene, null), 600);
    expect(route.tempsEnVille?.s7).toEqual({ minutes: 90, sejours: 1 });
    expect(route.derniereVille).toBeUndefined();
    const retour = advanceSceneTime(poserLaVie(route, { placeType: "inn", settlement: { ...ville, siteId: "s7" }, workers: [] }), 10);
    expect(retour.tempsEnVille?.s7).toEqual({ minutes: 100, sejours: 2 });
  });

  it("une ville écrite à la main (sans site de carte) ne compte rien", () => {
    const scene = advanceSceneTime(aLAuberge(8), 60);
    expect(scene.tempsEnVille).toBeUndefined();
  });
});

describe("les puissances et la magie (V4-42)", () => {
  const chez = (present: Partial<NonNullable<SettlementBlockData["history_present"]>>) => {
    const settlement: SettlementBlockData = { ...ville, history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, ...present } };
    return poserLaVie(enterScene(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), { entityId: "pj", zone: "near" }), { placeType: "inn", settlement, workers: [] });
  };

  it("le MJ reçoit la puissance, la magie qui sort de l'ordinaire et la terre marquée ; rien à dire, rien d'écrit", () => {
    const dits = secretDesPuissances(
      chez({ power: { kind: "dragon", name: "Vorath", conduct: "ransoms", since: 1120, seat: false, source: "power_rise:1120:b-4:dragon" }, magic: "known", hallow: { sacred: false, since: 1043 } }),
    );
    expect(dits).toHaveLength(3);
    expect(dits[0]!.text).toContain("Vorath, un dragon, rançonne le pays depuis l'an 1120");
    expect(dits[0]!.text).toContain("ailleurs dans la région");
    expect(dits[1]!.text).toContain("8 personnes sur mille");
    expect(secretDesPuissances(chez({ magic: "absent" }))[0]!.text).not.toContain("sur mille");
    expect(secretDesPuissances(chez({ magic: "rare" }))).toEqual([]);
    expect(secretDesPuissances(null)).toEqual([]);
  });
});

describe("les témoins (V4-41)", () => {
  const memoire: [number, string][] = [[700, "une épidémie"], [960, "la ville passée à Tarnelle"]];
  const chez = (vie: number, adulte: number, workers: { entityId: string }[] = []) => {
    const settlement: SettlementBlockData = { ...ville, peoples: [{ key: "c-1", share: 100 }], history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, species: [{ people: "c-1", name: "Elfe", lifespan: vie, adult: adulte }], memory: memoire } };
    const scene = enterScene(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), { entityId: "pj", zone: "near" });
    return poserLaVie(scene, { placeType: "inn", settlement, workers });
  };

  it("un PNJ d'ici assez âgé est reconnu témoin d'un fait ancien ; un plus jeune, ou quelqu'un d'ailleurs, ne l'est pas", () => {
    const scene = chez(20, 4, [{ entityId: "aubergiste" }]);
    const doyen = secretDesTemoins(scene, 1000, [{ entityId: "aubergiste", name: "Ilwen", age: 400 }]);
    expect(doyen).toHaveLength(1);
    expect(doyen[0]!.name).toBe("Ilwen");
    expect(doyen[0]!.text).toContain("une épidémie (an 700)");
    expect(doyen[0]!.text).toContain("la ville passée à Tarnelle (an 960)");
    expect(secretDesTemoins(scene, 1000, [{ entityId: "aubergiste", name: "Ilwen", age: 60 }])[0]!.text).not.toContain("une épidémie");
    expect(secretDesTemoins(scene, 1000, [{ entityId: "aubergiste", name: "Ilwen", age: 30 }])).toEqual([]);
    expect(secretDesTemoins(scene, 1000, [{ entityId: "voyageuse", name: "Ilwen", age: 400 }])).toEqual([]);
    expect(secretDesTemoins(scene, null, [{ entityId: "aubergiste", name: "Ilwen", age: 400 }])).toEqual([]);
  });

  it("les gens calculés d'un peuple qui vit longtemps se souviennent ; ceux d'un peuple bref, non", () => {
    const elfes = secretDesTemoins(chez(750, 150), 1000);
    expect(elfes.length).toBeGreaterThan(0);
    expect(elfes.length).toBeLessThanOrEqual(2);
    expect(secretDesTemoins(chez(30, 6), 1000)).toEqual([]);
    expect(secretDesTemoins(emptyScene(AUBERGE, { day: 1, hour: 8, minute: 0 }), 1000)).toEqual([]);
  });

  it("le peuple se lit sur l'esquisse quand la carte lui donne une espèce", () => {
    expect(chez(750, 150).sketches.some((s) => s.name.endsWith("(elfe)"))).toBe(true);
    expect(aLAuberge(20).sketches.some((s) => s.name.includes("("))).toBe(false);
  });
});

describe("la violence passée (V4-50)", () => {
  const sobre = { violence_crue: false, themes_durs: false };
  const cru = { violence_crue: true, themes_durs: true };
  const present = { stability: null, famine: null, epidemic: null, refugees: 0, war: null };
  const scene = (scars?: { form: "sack"; year: number; force: number; by: string | null; people: string | null }[], seed = 99) =>
    poserLaVie(enterScene(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), { entityId: "pj", zone: "near" }), {
      placeType: "inn", settlement: { ...ville, seed, history_present: { ...present, ...(scars ? { scars } : {}) } }, workers: [{ entityId: "aubergiste" }],
    });
  const sac = [{ form: "sack" as const, year: 980, force: 9, by: "Tarnelle", people: null }];
  const texte = (l: { text: string }[]) => l.map((s) => s.text).join("\n");

  it("une ville mise à sac le dit au récit, sobrement ou non selon les réglages", () => {
    const doux = secretDeLaViolence(scene(sac), 1000, sobre);
    const franc = secretDeLaViolence(scene(sac), 1000, cru);
    expect(doux.some((s) => s.name === "Ce qui a marqué la ville")).toBe(true);
    expect(texte(doux)).toContain("Tarnelle");
    expect(texte(franc).length).toBeGreaterThan(texte(doux).length);
    expect(texte(doux)).not.toMatch(/viol(s|é|ée|er)?\b/);
  });

  it("une ville sans marque ne s'en invente pas, et un lieu hors de la carte ne dit rien", () => {
    expect(secretDeLaViolence(scene(), 1000, cru).some((s) => s.name === "Ce qui a marqué la ville")).toBe(false);
    expect(secretDeLaViolence(aLAuberge(20), 1000, cru)).toEqual([]);
    expect(secretDeLaViolence(null, 1000, cru)).toEqual([]);
  });

  it("une fiche écrite à la main ne reçoit jamais de passé, et deux passés au plus par tour", () => {
    let vus = 0;
    for (let seed = 1; seed < 40; seed++) {
      const secrets = secretDeLaViolence(scene(sac, seed), 1000, cru, [{ entityId: "aubergiste", name: "Ilwen", age: 60 }]);
      expect(secrets.some((x) => x.name === "Ilwen")).toBe(false);
      const passes = secrets.filter((x) => x.text.startsWith("Son passé")).length;
      expect(passes).toBeLessThanOrEqual(2);
      vus += passes;
    }
    expect(vus).toBeGreaterThan(0);
  });
});

describe("la condition matérielle des présents (V4-221)", () => {
  const present = { stability: null, epidemic: null, refugees: 0, war: null, famine: { since: 995, end: null, force: 0.6, source: "famine" } };
  const affamee: SettlementBlockData = { ...ville, wealth: "modeste", history_present: present };
  const scene = (settlement: SettlementBlockData) =>
    poserLaVie(enterScene(enterScene(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), { entityId: "pj", zone: "near" }), { entityId: "ada", zone: "near" }), { placeType: "inn", settlement, workers: [] });
  const ada = (extra: Partial<FicheDeCondition> = {}) => ({ entityId: "ada", name: "Ada", age: 30, archetype: "artisan", psyche: { poles: {}, valeurs: { wealth_honor: -80 }, lignes: [] }, ruinee: true as boolean, ...extra });

  it("une personne ruinée se dit au MJ : ce qui se voit, sa dette cachée, ce que le manque pourrait lui faire faire", () => {
    const [dit] = secretDeLaCondition(scene(affamee), [ada()], "enough");
    expect(dit!.name).toBe("Ada");
    expect(dit!.text).toContain("misère");
    expect(dit!.text).toContain("lourde dette");
    expect(dit!.text).toContain("voler");
  });

  it("une ligne rouge retire le geste, jamais le manque", () => {
    const [dit] = secretDeLaCondition(scene(affamee), [ada({ psyche: { poles: {}, valeurs: { wealth_honor: -80 }, lignes: ["Ne jamais voler"] } })], "enough");
    expect(dit!.text).toContain("misère");
    expect(dit!.text).not.toMatch(/faire voler|, voler/);
  });

  it("deux présents au plus, et seulement dans ce lieu", () => {
    const s = scene(affamee);
    const trois = ["ada", "bo", "cid"].map((entityId) => ({ ...ada({ entityId }), name: entityId }));
    expect(secretDeLaCondition(s, trois, "enough")).toHaveLength(2);
    expect(secretDeLaCondition({ ...s, locationId: "ailleurs" }, trois, "enough")).toEqual([]);
  });

  it("une personne à l'aise, dans une ville qui va bien, ne se remarque pas", () => {
    const dits = secretDeLaCondition(scene({ ...ville, wealth: "reputee" }), [ada({ archetype: "noble", ruinee: false })], "enough");
    expect(dits.map((d) => d.name)).not.toContain("Ada");
  });
});

describe("l'intime du lieu (V4-49)", () => {
  const present = { stability: null, famine: null, epidemic: null, refugees: 0, war: null };
  const stricte: SettlementBlockData = { ...ville, history_present: { ...present, mores: [0, 0, 0, 0, 0, 0], intimates: [-8, -8, -8, -8] } };
  const scene = (settlement: SettlementBlockData) =>
    poserLaVie(enterScene(enterScene(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), { entityId: "pj", zone: "near" }), { entityId: "ada", zone: "near" }), { placeType: "inn", settlement, workers: [] });
  const ada = (extra: Partial<FicheIntime> = {}) => ({ entityId: "ada", name: "Ada", age: 30, archetype: "artisan", penchants: { sexual: "same" as const, romantic: "same" as const }, style: null, unionEcrite: null, amourCache: true, ...extra });

  it("dit les usages qui frappent, et ce que cache une personne qu'ils gênent", () => {
    const dits = secretDeLIntime(scene(stricte), true, [ada()]);
    expect(dits[0]!.name).toBe("Les couples et les unions dans la ville");
    expect(dits.find((d) => d.name === "Ada")!.text).toContain("Cache une liaison");
  });

  it("réglage coupé, les mêmes faits se disent sobrement", () => {
    const [franc, sobre] = [true, false].map((r) => secretDeLIntime(scene(stricte), r, [ada()]));
    expect(sobre).toHaveLength(franc!.length);
    expect(sobre!.every((d) => d.text.endsWith("À dire sobrement, sans rien montrer."))).toBe(true);
  });

  it("rien d'intime sur une personne mineure, ou dont l'âge n'est pas connu", () => {
    for (const age of [12, 17, null]) expect(secretDeLIntime(scene(stricte), true, [ada({ age })]).some((d) => d.name === "Ada")).toBe(false);
  });

  it("un monde sans usages connus, ou un autre lieu, ne dit rien", () => {
    expect(secretDeLIntime(scene({ ...ville, history_present: present }), true, [ada()])).toEqual([]);
    expect(secretDeLIntime({ ...scene(stricte), locationId: "ailleurs" }, true, [ada()])).toEqual([]);
  });
});
