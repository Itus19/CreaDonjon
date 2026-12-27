import { describe, expect, it } from "vitest";
import { dropRoomsOutsideLocation,
  garderLesAssommes,
  laisserLesAssommes,
  SANS_CONNAISSANCE,
  DAY_MINUTES,
  SKETCH_SPOKEN_ANCHOR_THRESHOLD,
  addSketch,
  advanceSceneTime,
  advanceTime,
  budgetOf,
  startTurn,
  dropSketchesOutsideLocation,
  emptyScene,
  enterScene,
  leaveScene,
  lightingAt,
  moveToZone,
  recordSketchSpoke,
  removeSketch,
  rememberEvent,
  sceneCalendarDate,
  sceneZoneOf,
  sketchShouldAnchorForSpeaking,
  textNamesSketch,
  zSceneState,
  type SceneSketch,
  type SceneState,
} from "./scene";
import { REPUBLICAN_CALENDAR } from "../calendar/defaultCalendar";
import type { CalendarConfig, GameDate } from "../calendar/types";

const SCENE: SceneState = {
  __v: 4,
  locationId: "ancre-rouillee",
  present: [
    { entityId: "bram", zone: "engaged" },
    { entityId: "grelin", zone: "near", disposition: "mefiant" },
  ],
  time: { day: 14, hour: 23, minute: 10 },
  lighting: "dim",
  activeCombatId: null,
  recentEvents: [],
  budgets: {},
  sketches: [],
  weather: null,
};

const ELFE: SceneSketch = {
  id: "esquisse-1",
  name: "L'elfe taciturne",
  trait: "essuie des chopes sans lever les yeux",
  zone: "near",
  timesSpoken: 0,
  locationId: "ancre-rouillee",
};

describe("le temps avance parce que le CODE le fait avancer", () => {
  it("ajoute des minutes sans deborder l'heure", () => {
    expect(advanceTime(SCENE.time, 20)).toEqual({ day: 14, hour: 23, minute: 30 });
  });

  it("passe au jour suivant en franchissant minuit", () => {
    // 23h10 + 60 min = 00h10 le jour 15. C'est l'erreur que le modele fait
    // systematiquement (ADR 0009) : ici personne ne la fait, c'est arithmetique.
    expect(advanceTime(SCENE.time, 60)).toEqual({ day: 15, hour: 0, minute: 10 });
  });

  it("encaisse un repos long sans se perdre", () => {
    expect(advanceTime({ day: 1, hour: 22, minute: 0 }, 8 * 60)).toEqual({ day: 2, hour: 6, minute: 0 });
  });

  it("encaisse plusieurs jours d'un coup (voyage)", () => {
    expect(advanceTime({ day: 1, hour: 0, minute: 0 }, 3 * DAY_MINUTES + 90)).toEqual({
      day: 4,
      hour: 1,
      minute: 30,
    });
  });

  it("refuse de reculer : le temps de jeu ne remonte jamais", () => {
    expect(() => advanceTime(SCENE.time, -10)).toThrow();
  });

  it("zero minute est licite et ne change rien", () => {
    expect(advanceTime(SCENE.time, 0)).toEqual(SCENE.time);
  });
});

describe("V3-C6 — l'horloge et le decor avancent ensemble (advanceSceneTime)", () => {
  it("avance l'heure ET recalcule l'eclairage, dans le meme geste", () => {
    const soir = { ...SCENE, time: { day: 1, hour: 17, minute: 50 }, lighting: "bright" as const };
    const out = advanceSceneTime(soir, 20);
    expect(out.time).toEqual({ day: 1, hour: 18, minute: 10 });
    expect(out.lighting).toBe("dim");
  });

  it("ne change rien d'autre que l'heure et l'eclairage", () => {
    const out = advanceSceneTime(SCENE, 5);
    expect(out.locationId).toBe(SCENE.locationId);
    expect(out.present).toEqual(SCENE.present);
    expect(out.weather).toBe(SCENE.weather);
  });
});

describe("l'eclairage suit l'heure, sauf quand la scene le fixe", () => {
  it("fait jour en milieu de journee, nuit au milieu de la nuit", () => {
    expect(lightingAt({ day: 1, hour: 12, minute: 0 })).toBe("bright");
    expect(lightingAt({ day: 1, hour: 2, minute: 0 })).toBe("dark");
  });

  it("le crepuscule et l'aube sont penombre", () => {
    expect(lightingAt({ day: 1, hour: 6, minute: 30 })).toBe("dim");
    expect(lightingAt({ day: 1, hour: 20, minute: 0 })).toBe("dim");
  });
});

describe("qui est present, et a quelle distance", () => {
  it("fait entrer quelqu'un, par defaut a portee de vue", () => {
    const out = enterScene(SCENE, { entityId: "ktar" });
    expect(sceneZoneOf(out, "ktar")).toBe("far");
  });

  it("ne fait pas entrer deux fois la meme entite", () => {
    const out = enterScene(enterScene(SCENE, { entityId: "ktar" }), { entityId: "ktar" });
    expect(out.present.filter((p) => p.entityId === "ktar")).toHaveLength(1);
  });

  it("fait sortir, et l'absent n'a plus de zone", () => {
    const out = leaveScene(SCENE, "grelin");
    expect(sceneZoneOf(out, "grelin")).toBeUndefined();
    expect(out.present.map((p) => p.entityId)).toEqual(["bram"]);
  });

  it("sortir quelqu'un d'absent ne change rien et ne leve pas", () => {
    expect(leaveScene(SCENE, "personne")).toEqual(SCENE);
  });

  it("rapproche et eloigne sans grille tactique", () => {
    expect(sceneZoneOf(moveToZone(SCENE, "grelin", "engaged"), "grelin")).toBe("engaged");
  });

  it("deplacer un absent est une faute, pas un silence", () => {
    // Sinon une regle viserait dans le vide en croyant avoir agi.
    expect(() => moveToZone(SCENE, "personne", "near")).toThrow(/personne/);
  });

  it("conserve la disposition quand on change la zone", () => {
    const out = moveToZone(SCENE, "grelin", "far");
    expect(out.present.find((p) => p.entityId === "grelin")?.disposition).toBe("mefiant");
  });
});

describe("les cinq derniers evenements, et pas six", () => {
  it("garde les cinq plus recents, le plus recent en tete", () => {
    let s = emptyScene("ancre-rouillee");
    for (const id of ["e1", "e2", "e3", "e4", "e5", "e6", "e7"]) s = rememberEvent(s, id);
    expect(s.recentEvents).toEqual(["e7", "e6", "e5", "e4", "e3"]);
  });
});

describe("le schema", () => {
  it("accepte une scene reelle", () => {
    expect(zSceneState.safeParse(SCENE).success).toBe(true);
  });

  it("accepte une esquisse", () => {
    expect(zSceneState.safeParse({ ...SCENE, sketches: [ELFE] }).success).toBe(true);
  });

  it("accepte une meteo tiree, et son absence", () => {
    expect(zSceneState.safeParse({ ...SCENE, weather: "Pluie battante" }).success).toBe(true);
    expect(zSceneState.safeParse({ ...SCENE, weather: null }).success).toBe(true);
  });

  it("garde les prélèvements dans la nature (V4-75), sans accepter un niveau de réserve ni une pression nulle", () => {
    const prelevement = { contree: "v-berton", famille: "small_game", crans: 1.2, jour: 14 };
    expect(zSceneState.parse({ ...SCENE, prelevements: [prelevement] }).prelevements).toEqual([prelevement]);
    expect(zSceneState.parse(SCENE).prelevements).toBeUndefined();
    expect(zSceneState.safeParse({ ...SCENE, prelevements: [{ ...prelevement, crans: 0 }] }).success).toBe(false);
    expect(zSceneState.safeParse({ ...SCENE, prelevements: [{ ...prelevement, famille: "dragons" }] }).success).toBe(false);
  });

  it("refuse une meteo vide plutot qu'absente", () => {
    expect(zSceneState.safeParse({ ...SCENE, weather: "" }).success).toBe(false);
  });

  it("refuse une heure impossible", () => {
    expect(zSceneState.safeParse({ ...SCENE, time: { day: 1, hour: 24, minute: 0 } }).success).toBe(false);
    expect(zSceneState.safeParse({ ...SCENE, time: { day: 1, hour: 1, minute: 60 } }).success).toBe(false);
  });

  it("refuse une zone hors des trois", () => {
    expect(
      zSceneState.safeParse({ ...SCENE, present: [{ entityId: "x", zone: "adjacent" }] }).success,
    ).toBe(false);
  });

  it("refuse plus de cinq evenements recents", () => {
    expect(zSceneState.safeParse({ ...SCENE, recentEvents: ["1", "2", "3", "4", "5", "6"] }).success).toBe(false);
  });
});

describe("le budget de tour vit dans la scene (V3-B2)", () => {
  it("ouvre un tour neuf : action, bonus, reaction, et la vitesse en metres", () => {
    const scene = startTurn(SCENE, "bram", 9);
    expect(scene.budgets.bram).toEqual({ action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 });
  });

  it("n'efface pas le budget des autres — une reaction deja depensee le reste", () => {
    const depense = { ...SCENE, budgets: { grelin: { action: 1, bonus: 1, reaction: 0, movement: 9, free: 1 } } };
    expect(startTurn(depense, "bram", 9).budgets.grelin.reaction).toBe(0);
  });

  it("rend un budget neuf a qui n'en a pas encore, sans rien ecrire", () => {
    expect(budgetOf(SCENE, "inconnu", 12).movement).toBe(12);
    expect(SCENE.budgets).toEqual({});
  });
});

describe("la date de la scene vient du calendrier du monde (V3-D2)", () => {
  const jourPrecis = (partial: Partial<GameDate>): GameDate => ({
    year: 1247,
    month: 3,
    day: 12,
    precision: "day",
    end: null,
    label: null,
    ...partial,
  });

  it("le jour 1 tombe sur la date marquee 'aujourd'hui' par le MJ", () => {
    const calendar: CalendarConfig = { ...REPUBLICAN_CALENDAR, currentDate: jourPrecis({}) };
    expect(sceneCalendarDate(1, calendar)).toEqual(jourPrecis({}));
  });

  it("avance d'autant de jours que le compteur de scene, mois et annee compris", () => {
    const calendar: CalendarConfig = { ...REPUBLICAN_CALENDAR, currentDate: jourPrecis({ day: 30 }) };
    // REPUBLICAN_CALENDAR : des mois de 30 jours — le jour 3 de la scene tombe deux jours apres le 30, donc le 2 du mois suivant.
    expect(sceneCalendarDate(3, calendar)).toEqual(jourPrecis({ month: 4, day: 2 }));
  });

  it("aucune date reglee : pas d'ancre, pas de date inventee", () => {
    expect(sceneCalendarDate(5, REPUBLICAN_CALENDAR)).toBeNull();
  });

  it("une date reglee a une precision plus large que le jour n'est pas une ancre utilisable", () => {
    const calendar: CalendarConfig = {
      ...REPUBLICAN_CALENDAR,
      currentDate: { year: 1247, month: null, day: null, precision: "year", end: null, label: null },
    };
    expect(sceneCalendarDate(5, calendar)).toBeNull();
  });
});

describe("les esquisses (V3-C2) : un personnage incident, jamais une fiche", () => {
  it("ajoute une esquisse", () => {
    expect(addSketch(SCENE, ELFE).sketches).toEqual([ELFE]);
  });

  it("n'ajoute pas deux fois le meme identifiant local", () => {
    const once = addSketch(SCENE, ELFE);
    expect(addSketch(once, ELFE).sketches).toHaveLength(1);
  });

  it("retire une esquisse ancree ou disparue", () => {
    const withElfe = addSketch(SCENE, ELFE);
    expect(removeSketch(withElfe, ELFE.id).sketches).toEqual([]);
  });

  it("retirer une esquisse absente ne leve pas et ne change rien", () => {
    expect(removeSketch(SCENE, "inconnue")).toEqual(SCENE);
  });

  it("compte chaque replique", () => {
    const withElfe = addSketch(SCENE, ELFE);
    const spoken = recordSketchSpoke(withElfe, ELFE.id);
    expect(spoken.sketches[0].timesSpoken).toBe(1);
  });

  it("parler ne fait rien pour une esquisse absente", () => {
    expect(recordSketchSpoke(SCENE, "inconnue")).toEqual(SCENE);
  });

  it(`s'ancre au-dela de ${SKETCH_SPOKEN_ANCHOR_THRESHOLD} repliques, pas avant`, () => {
    expect(sketchShouldAnchorForSpeaking({ ...ELFE, timesSpoken: SKETCH_SPOKEN_ANCHOR_THRESHOLD })).toBe(false);
    expect(sketchShouldAnchorForSpeaking({ ...ELFE, timesSpoken: SKETCH_SPOKEN_ANCHOR_THRESHOLD + 1 })).toBe(true);
  });

  it("une esquisse ne survit qu'a son lieu de tirage", () => {
    const withElfe = addSketch(SCENE, ELFE);
    expect(dropSketchesOutsideLocation(withElfe, "ancre-rouillee").sketches).toEqual([ELFE]);
    expect(dropSketchesOutsideLocation(withElfe, "les-quais").sketches).toEqual([]);
  });

  it("nomme explicitement : un mot entier, jamais une sous-chaine", () => {
    expect(textNamesSketch("je demande son nom à l'elfe taciturne", "elfe taciturne")).toBe(true);
    expect(textNamesSketch("je regarde le brame du cerf", "bram")).toBe(false);
    expect(textNamesSketch("Bram me sert une bière", "bram")).toBe(true);
  });

  it("V3.2-44 — nommée par son prénom : la tête du nom, avant la virgule, suffit", () => {
    expect(textNamesSketch("je demande à Mabelle le prix du ragoût", "Mabelle, du Fanal")).toBe(true);
    expect(textNamesSketch("je dis bonjour à mabelle", "Mabelle, du Fanal")).toBe(true);
    expect(textNamesSketch("je sors vers le fanal", "Mabelle, du Fanal")).toBe(false);
    expect(textNamesSketch("je prends un petit pain", "Petit Wil")).toBe(false);
  });
});

describe("V3.2-19 — dropRoomsOutsideLocation", () => {
  it("garde la pièce et les esquisses du lieu, laisse le reste derrière", () => {
    const base = emptyScene("fanal");
    const scene = {
      ...base,
      room: { locationId: "fanal", name: "Cuisine", description: "", anchored: false },
      roomSketches: [
        { locationId: "fanal", name: "Cuisine", description: "", visits: 1 },
        { locationId: "forge", name: "Atelier", description: "", visits: 1 },
      ],
    };
    const ici = dropRoomsOutsideLocation(scene, "fanal");
    expect(ici.room?.name).toBe("Cuisine");
    expect(ici.roomSketches).toHaveLength(1);
    const ailleurs = dropRoomsOutsideLocation(scene, "forge");
    expect(ailleurs.room).toBeNull();
    expect(ailleurs.roomSketches?.map((r) => r.name)).toEqual(["Atelier"]);
  });
  it("une scène écrite avant ce ticket passe Zod sans pièce", () => {
    expect(zSceneState.safeParse(emptyScene("fanal")).success).toBe(true);
  });
});

describe("V4-189 — un PNJ assommé laissé après le combat", () => {
  const base = { ...emptyScene("taverne", { day: 3, hour: 20, minute: 10 }), present: [{ entityId: "brute", zone: "engaged" as const }, { entityId: "aubergiste", zone: "near" as const }] };

  it("reste sans connaissance une heure de jeu, puis reprend connaissance", () => {
    const laisse = laisserLesAssommes(base, ["brute"]);
    expect(laisse.present.find((p) => p.entityId === "brute")?.disposition).toBe(SANS_CONNAISSANCE);
    expect(laisse.assommes).toEqual([{ entityId: "brute", locationId: "taverne", reveil: { day: 3, hour: 21, minute: 10 }, zone: "engaged" }]);
    const apres30 = advanceSceneTime(laisse, 30);
    expect(apres30.present.find((p) => p.entityId === "brute")?.disposition).toBe(SANS_CONNAISSANCE);
    const apres60 = advanceSceneTime(apres30, 30);
    expect(apres60.present.find((p) => p.entityId === "brute")).toEqual({ entityId: "brute", zone: "engaged" });
    expect(apres60.assommes).toBeUndefined();
  });

  it("revient aux Présents si la vie du lieu l'en a retiré, mais pas dans un autre lieu", () => {
    const laisse = laisserLesAssommes(base, ["brute"]);
    const vide = garderLesAssommes({ ...laisse, present: [] });
    expect(vide.present).toEqual([{ entityId: "brute", zone: "engaged", disposition: SANS_CONNAISSANCE }]);
    const ailleurs = garderLesAssommes({ ...laisse, locationId: "rue", present: [] });
    expect(ailleurs.present).toEqual([]);
    expect(ailleurs.assommes).toHaveLength(1);
  });
});
