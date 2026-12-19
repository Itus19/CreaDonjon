import { describe, expect, it } from "vitest";
import { areaTargetsInScene, cleDeSort, reposLongDuPnjFini, usagesAvantLeRepos, usagesReportes, epargnerAllies, facetteSortReconnu, facetteSortVu, incantationDuPnj, moyenneFormule, sculpteLesSorts, sortAReconnaitre, sortDuTour, sortsReconnus, type SortJouable } from "./npcSpells";

const mage = {
  name: "Spellcasting",
  text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Detect Magic, Light, Mage Armor (included in AC), Mage Hand, Prestidigitation 2/Day Each: Fireball (level 4 version), Invisibility 1/Day Each: Cone of Cold, Fly",
};
const fanatique = {
  name: "Spellcasting",
  text: "The cultist casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 12, +4 to hit with spell attacks): At Will: Light, Thaumaturgy 2/Day: Command 1/Day: Hold Person",
};

describe("incantationDuPnj — V3.2-161", () => {
  it("lit la caractéristique, le DD, les sorts et leurs usages par jour dans l'action du SRD 2024", () => {
    const lu = incantationDuPnj([{ name: "Arcane Burst", text: "Melee or Ranged Attack Roll: +6" }, mage]);
    expect(lu?.caracteristique).toBe("int");
    expect(lu?.dd).toBe(14);
    expect(lu?.bonusAttaque).toBeNull();
    // V3.2-222 : « requires no Material components » dispense de composante matérielle.
    expect(lu?.sansMateriel).toBeUndefined();
    expect(incantationDuPnj([{ name: "Spellcasting", text: "The priest casts one of the following spells, requiring no Material components and using Wisdom as the spellcasting ability (spell save DC 13): 1/Day: Command" }])?.sansMateriel).toBe(true);
    expect(lu?.sorts).toEqual([
      { key: "detect-magic", nom: "Detect Magic", usages: null, niveauLance: null },
      { key: "light", nom: "Light", usages: null, niveauLance: null },
      { key: "mage-armor", nom: "Mage Armor", usages: null, niveauLance: null },
      { key: "mage-hand", nom: "Mage Hand", usages: null, niveauLance: null },
      { key: "prestidigitation", nom: "Prestidigitation", usages: null, niveauLance: null },
      { key: "fireball", nom: "Fireball", usages: 2, niveauLance: 4 },
      { key: "invisibility", nom: "Invisibility", usages: 2, niveauLance: null },
      { key: "cone-of-cold", nom: "Cone of Cold", usages: 1, niveauLance: null },
      { key: "fly", nom: "Fly", usages: 1, niveauLance: null },
    ]);
  });

  it("le bonus d'attaque des sorts, « N/Day » sans « Each », et le trait d'union cassé du SRD", () => {
    const lu = incantationDuPnj([fanatique]);
    expect(lu?.bonusAttaque).toBe(4);
    expect(lu?.sorts.map((s) => [s.key, s.usages])).toEqual([
      ["light", null],
      ["thaumaturgy", null],
      ["command", 2],
      ["hold-person", 1],
    ]);
    expect(cleDeSort("Long- strider")).toBe("longstrider");
  });

  it("V4-176 : Aide divine, lue avec la caractéristique et le DD de l'incantation (l'import ne les avait pas)", () => {
    const pretre = {
      name: "Spellcasting",
      text: "The priest casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 13): At Will: Light, Thaumaturgy 1/Day Each: Spirit Guardians",
    };
    const aide = { name: "Divine Aid (3/Day)", text: "The priest casts Bless, Dispel Magic, Healing Word, or Lesser Restoration, using the same spellcasting ability as Spellcasting.", play: { cost: "bonus", usage: { kind: "per_day", times: 3 } } };
    const lu = incantationDuPnj([pretre, aide]);
    expect(lu?.dd).toBe(13);
    expect(lu?.sorts.filter((s) => s.cout === "bonus").map((s) => [s.key, s.usages, s.cleUsage])).toEqual([
      ["bless", 3, "divine-aid"],
      ["dispel-magic", 3, "divine-aid"],
      ["healing-word", 3, "divine-aid"],
      ["lesser-restoration", 3, "divine-aid"],
    ]);
  });

  it("sans action d'incantation : rien", () => {
    expect(incantationDuPnj([{ name: "Scimitar", text: "Melee Attack Roll: +4" }])).toBeNull();
  });
});

describe("moyenneFormule — V3.2-161", () => {
  it("la moyenne d'une formule de dés", () => {
    expect(moyenneFormule("8d6")).toBe(28);
    expect(moyenneFormule("2d8 + 3")).toBe(12);
    expect(moyenneFormule("narratif")).toBe(0);
  });
});

describe("sortDuTour — V3.2-161", () => {
  const boule: SortJouable = { key: "fireball", usages: 2, utilises: 0, moyenne: 31.5, impose: false };
  const cone: SortJouable = { key: "cone-of-cold", usages: 1, utilises: 0, moyenne: 36, impose: false };
  const immobiliser: SortJouable = { key: "hold-person", usages: 1, utilises: 0, moyenne: 0, impose: true };

  it("le sort le plus fort qui reste, s'il frappe plus fort que la meilleure arme à portée", () => {
    expect(sortDuTour({ sorts: [boule, cone], moyenneArme: 16.5 })).toBe("cone-of-cold");
    expect(sortDuTour({ sorts: [boule, { ...cone, utilises: 1 }], moyenneArme: 16.5 })).toBe("fireball");
    expect(sortDuTour({ sorts: [boule], moyenneArme: 40 })).toBeNull();
    expect(sortDuTour({ sorts: [boule], moyenneArme: null })).toBe("fireball");
  });

  it("un sort sans dégâts n'est pas joué ; un sort qui impose un état sans dire lequel non plus", () => {
    expect(sortDuTour({ sorts: [immobiliser, { ...boule, moyenne: 0 }], moyenneArme: null })).toBeNull();
    expect(sortDuTour({ sorts: [{ ...boule, impose: true }], moyenneArme: null })).toBeNull();
  });

  it("V4-154 : un sort qui impose un état que la cible ne porte pas passe d'abord, comme une capacité ; porté, il ne vaut que ses dégâts", () => {
    const tenir = { ...immobiliser, etats: ["paralyzed"] };
    expect(sortDuTour({ sorts: [boule, tenir], moyenneArme: 16.5, etatsDeLaCible: [] })).toBe("hold-person");
    expect(sortDuTour({ sorts: [boule, tenir], moyenneArme: 16.5, etatsDeLaCible: ["paralyzed"] })).toBe("fireball");
    // Usé, ou qui prend plus d'alliés que d'ennemis : non.
    expect(sortDuTour({ sorts: [{ ...tenir, utilises: 1 }], moyenneArme: 5, etatsDeLaCible: [] })).toBeNull();
    expect(sortDuTour({ sorts: [{ ...tenir, touches: 1, allies: 1 }], moyenneArme: 5, etatsDeLaCible: [] })).toBeNull();
    // Des dégâts et un état (Rayon empoisonné) : l'état déjà porté, le sort vaut ses dégâts.
    const rayon: SortJouable = { key: "ray-of-sickness", usages: 2, utilises: 0, moyenne: 9, impose: true, etats: ["poisoned"] };
    expect(sortDuTour({ sorts: [rayon], moyenneArme: 5, etatsDeLaCible: ["poisoned"] })).toBe("ray-of-sickness");
    expect(sortDuTour({ sorts: [rayon], moyenneArme: 12, etatsDeLaCible: ["poisoned"] })).toBeNull();
  });

  it("qui veut survivre ne gaspille pas ses sorts ; un sort à volonté ne passe que sans arme", () => {
    expect(sortDuTour({ sorts: [boule], moyenneArme: null, but: "survivre" })).toBeNull();
    const aVolonte: SortJouable = { key: "fire-bolt", usages: null, utilises: 0, moyenne: 5.5, impose: false };
    expect(sortDuTour({ sorts: [aVolonte], moyenneArme: 4 })).toBeNull();
    expect(sortDuTour({ sorts: [aVolonte], moyenneArme: null })).toBe("fire-bolt");
  });
});

describe("sortAReconnaitre — V3.2-147", () => {
  it("parmi les sorts vus et pas encore reconnus, le plus bas ; DD 15 + son niveau", () => {
    const niveaux = new Map([
      ["fireball", 4],
      ["command", 1],
    ]);
    expect(sortAReconnaitre({ known: new Set(["spell_seen:fireball", "spell_seen:command"]), niveaux })).toEqual({ key: "command", niveau: 1, dd: 16 });
    expect(sortAReconnaitre({ known: new Set(["spell_seen:fireball", "spell_seen:command", "spell:command"]), niveaux })).toEqual({ key: "fireball", niveau: 4, dd: 19 });
    expect(sortAReconnaitre({ known: new Set(["spell:command", "magic"]), niveaux })).toBeNull();
  });

  it("les clés de facette", () => {
    expect(facetteSortVu("fireball")).toBe("spell_seen:fireball");
    expect(facetteSortReconnu("fireball")).toBe("spell:fireball");
    expect(sortsReconnus(new Set(["spell:fireball", "spell_seen:command", "magic"]))).toEqual(["fireball"]);
  });
});

describe("areaTargetsInScene — V3.2-162", () => {
  const boule = { shape: "sphere" as const, size: 6, origin: "point" as const };
  const autres = [
    { id: "pj", pos: { x: 10, y: 0 }, ennemi: true, zone: "engaged" as const },
    { id: "ami", pos: { x: 11, y: 0 }, ennemi: true, zone: "engaged" as const },
    { id: "loin", pos: { x: 30, y: 0 }, ennemi: true, zone: "far" as const },
    { id: "gobelin", pos: { x: 12, y: 2 }, ennemi: false, zone: "engaged" as const },
  ];

  it("sans zone : la cible seule", () => {
    expect(areaTargetsInScene({ zone: null, lanceur: { id: "mage", pos: { x: 0, y: 0 } }, cible: { id: "pj", pos: { x: 10, y: 0 } }, autres })).toEqual(["pj"]);
  });

  it("sur le plan : tous ceux qui sont dans la sphère de 6 m posée sur la cible, alliés du lanceur compris", () => {
    expect(areaTargetsInScene({ zone: boule, lanceur: { id: "mage", pos: { x: 0, y: 0 } }, cible: { id: "pj", pos: { x: 10, y: 0 } }, autres })).toEqual(["pj", "ami", "gobelin"]);
  });

  it("sur le plan : un cône part du lanceur, vers la cible, sans le prendre", () => {
    const cone = { shape: "cone" as const, size: 4.5, origin: "self" as const };
    const proches = [
      { id: "pj", pos: { x: 3, y: 0 }, ennemi: true, zone: "engaged" as const },
      { id: "derriere", pos: { x: -3, y: 0 }, ennemi: true, zone: "near" as const },
      { id: "ami", pos: { x: 4, y: 1 }, ennemi: true, zone: "engaged" as const },
    ];
    expect(areaTargetsInScene({ zone: cone, lanceur: { id: "mage", pos: { x: 0, y: 0 } }, cible: { id: "pj", pos: { x: 3, y: 0 } }, autres: proches })).toEqual(["pj", "ami"]);
  });

  it("V4-120 : le lanceur qui se tient dans sa sphère y est pris, en dernier ; jamais dans son cône", () => {
    const pres = { zone: boule, lanceur: { id: "mage", pos: { x: 6, y: 0 } }, cible: { id: "pj", pos: { x: 10, y: 0 } }, autres, lanceurDedans: true };
    expect(areaTargetsInScene(pres)).toEqual(["pj", "ami", "gobelin", "mage"]);
    expect(areaTargetsInScene({ ...pres, lanceur: { id: "mage", pos: { x: 0, y: 0 } } })).toEqual(["pj", "ami", "gobelin"]);
    const cone = { shape: "cone" as const, size: 4.5, origin: "self" as const };
    expect(areaTargetsInScene({ ...pres, zone: cone, lanceur: { id: "mage", pos: { x: 7, y: 0 } } })).not.toContain("mage");
  });

  it("sans plan : la cible au contact du personnage entraîne les ennemis du lanceur au contact ; sinon, elle seule", () => {
    const sansPlan = autres.map((o) => ({ ...o, pos: null }));
    expect(areaTargetsInScene({ zone: boule, lanceur: { id: "mage", pos: null }, cible: { id: "pj", pos: null }, autres: sansPlan })).toEqual(["pj", "ami"]);
    expect(areaTargetsInScene({ zone: boule, lanceur: { id: "mage", pos: null }, cible: { id: "loin", pos: null }, autres: sansPlan })).toEqual(["loin"]);
  });
});

describe("sortDuTour — V3.2-162, une zone vaut ses dégâts fois les ennemis touchés", () => {
  it("une Boule de feu sur trois ennemis l'emporte sur un sort plus fort à une cible", () => {
    const boule: SortJouable = { key: "fireball", usages: 2, utilises: 0, moyenne: 28, impose: false, touches: 3 };
    const eclair: SortJouable = { key: "witch-bolt", usages: 2, utilises: 0, moyenne: 40, impose: false };
    expect(sortDuTour({ sorts: [eclair, boule], moyenneArme: 10 })).toBe("fireball");
  });
});

describe("sortDuTour — V3.2-164, chaque allié touché compte contre le sort", () => {
  const boule: SortJouable = { key: "fireball", usages: 2, utilises: 0, moyenne: 28, impose: false, touches: 3 };
  const eclair: SortJouable = { key: "witch-bolt", usages: 2, utilises: 0, moyenne: 40, impose: false };

  it("trois ennemis et deux alliés valent un seul ennemi : le sort à une cible l'emporte", () => {
    expect(sortDuTour({ sorts: [eclair, { ...boule, allies: 2 }], moyenneArme: 10 })).toBe("witch-bolt");
  });

  it("autant d'alliés que d'ennemis : le sort ne vaut rien, le PNJ garde son arme", () => {
    expect(sortDuTour({ sorts: [{ ...boule, touches: 1, allies: 1 }], moyenneArme: 5 })).toBeNull();
    expect(sortDuTour({ sorts: [{ ...boule, touches: 1, allies: 1 }], moyenneArme: null })).toBeNull();
  });

  it("plus d'ennemis que d'alliés : le sort peut valoir le sacrifice", () => {
    expect(sortDuTour({ sorts: [{ ...boule, touches: 4, allies: 1 }], moyenneArme: 10 })).toBe("fireball");
  });
});

describe("epargnerAllies — V3.2-164, Sculpter les sorts", () => {
  const cibles = ["pj", "garde", "chien", "acolyte"];
  const allies = new Set(["garde", "chien", "acolyte"]);

  it("un évocateur épargne 1 + le niveau du sort de ses alliés, dans l'ordre", () => {
    expect(epargnerAllies({ cibles, allies, sculpte: true, ecole: "evocation", niveau: 1 })).toEqual(["garde", "chien"]);
    expect(epargnerAllies({ cibles, allies, sculpte: true, ecole: "Évocation", niveau: 3 })).toEqual(["garde", "chien", "acolyte"]);
  });

  it("sans le trait, ou pour un sort d'une autre école : personne n'est épargné", () => {
    expect(epargnerAllies({ cibles, allies, sculpte: false, ecole: "evocation", niveau: 3 })).toEqual([]);
    expect(epargnerAllies({ cibles, allies, sculpte: true, ecole: "conjuration", niveau: 3 })).toEqual([]);
    expect(epargnerAllies({ cibles, allies, sculpte: true, ecole: null, niveau: 3 })).toEqual([]);
  });

  it("jamais un ennemi", () => {
    expect(epargnerAllies({ cibles: ["pj"], allies, sculpte: true, ecole: "evocation", niveau: 3 })).toEqual([]);
  });
});

describe("sculpteLesSorts — V3.2-164", () => {
  it("lit le trait dans la fiche, en anglais ou en français", () => {
    expect(sculpteLesSorts([{ name: "Sculpt Spells" }])).toBe(true);
    expect(sculpteLesSorts([{ name: "Sculpter les sorts" }])).toBe(true);
    expect(sculpteLesSorts([{ name: "Magic Resistance" }])).toBe(false);
    expect(sculpteLesSorts(undefined)).toBe(false);
  });
});

describe("V4-198 — les usages bornés d'un PNJ, d'un combat à l'autre et hors combat, jusqu'à son repos long", () => {
  const incantation = incantationDuPnj([{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Light 1/Day Each: Silent Image, Fireball" }])!;
  const h = (jour: number, heure: number) => jour * 24 * 60 + heure * 60;
  it("il se repose la nuit et se lève à l'aube : ses usages reviennent à la première aube d'au moins 8 heures après son dernier sort", () => {
    // Lancé à 20 h : revient le lendemain à 6 h, pas avant ; minuit passé ne suffit pas.
    expect(reposLongDuPnjFini(h(3, 20), h(4, 1))).toBe(false);
    expect(reposLongDuPnjFini(h(3, 20), h(4, 5) + 59)).toBe(false);
    expect(reposLongDuPnjFini(h(3, 20), h(4, 6))).toBe(true);
    // Lancé à 3 h : 6 h le jour même vient trop tôt, il revient le lendemain à l'aube.
    expect(reposLongDuPnjFini(h(3, 3), h(3, 12))).toBe(false);
    expect(reposLongDuPnjFini(h(3, 3), h(4, 6))).toBe(true);
    // Lancé à 22 h pile : 6 h le lendemain fait juste 8 heures.
    expect(reposLongDuPnjFini(h(3, 22), h(4, 6))).toBe(true);
  });
  it("garde les usages des sorts bornés jusqu'à son repos long, puis les rend", () => {
    expect(usagesAvantLeRepos({ dernier: h(3, 20), cles: { "spell:silent-image": 1 } }, h(4, 2))).toEqual({ "spell:silent-image": 1 });
    expect(usagesAvantLeRepos({ dernier: h(3, 20), cles: { "spell:silent-image": 1 } }, h(4, 7))).toEqual({});
    expect(usagesAvantLeRepos(undefined, h(3, 3))).toEqual({});
  });
  it("reporte sur la ligne le plus haut des deux, pour ses seuls sorts bornés ; rien à écrire s'il n'y a rien de neuf", () => {
    expect(usagesReportes(incantation, { "spell:silent-image": 1 }, { "spell:fireball": 1, "recharge:breath": 1 })).toEqual({ "spell:fireball": 1, "recharge:breath": 1, "spell:silent-image": 1 });
    expect(usagesReportes(incantation, { "spell:silent-image": 1 }, { "spell:silent-image": 1 })).toBeNull();
    expect(usagesReportes(incantation, { "spell:light": 4 }, {})).toBeNull();
  });
});
