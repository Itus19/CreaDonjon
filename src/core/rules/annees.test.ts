import { describe, expect, it } from "vitest";
import { DEFAULT_CALENDAR } from "../calendar/defaultCalendar";
import { yearLength } from "../calendar/sortKey";
import { emptyScene, zSceneState } from "./scene";
import {
  DUREES_D_ABSENCE,
  MORTS_MAX,
  estomper,
  facteurDEspece,
  faitsDeLAbsence,
  joursDAbsence,
  libelleDeDuree,
  phraseDUneMortPendantLAbsence,
  risqueAnnuel,
  sceneApresLAbsence,
  tirerLesMorts,
  tirerLesNaissances,
  villesQuiOntChange,
  NAISSANCES_MAX,
} from "./annees";

describe("joursDAbsence (V3.2-158)", () => {
  it("compte les années d'après la longueur de l'année du calendrier", () => {
    const an = yearLength(DEFAULT_CALENDAR);
    expect(joursDAbsence(12, DEFAULT_CALENDAR)).toBe(an);
    expect(joursDAbsence(120, DEFAULT_CALENDAR)).toBe(10 * an);
    expect(joursDAbsence(6, DEFAULT_CALENDAR)).toBe(Math.round(an / 2));
  });

  it("retombe sur 365 jours pour un calendrier sans mois", () => {
    expect(joursDAbsence(12, { ...DEFAULT_CALENDAR, months: [] })).toBe(365);
  });
});

describe("libelleDeDuree", () => {
  it("dit les mois et les années en toutes lettres", () => {
    expect(libelleDeDuree(6)).toBe("six mois");
    expect(libelleDeDuree(12)).toBe("un an");
    expect(libelleDeDuree(36)).toBe("trois ans");
    expect(libelleDeDuree(120)).toBe("dix ans");
    expect(libelleDeDuree(300)).toBe("vingt-cinq ans");
  });

  it("couvre toutes les durées proposées", () => {
    for (const d of DUREES_D_ABSENCE) expect(libelleDeDuree(d)).not.toBe("");
  });
});

describe("facteurDEspece et risqueAnnuel", () => {
  it("allonge la vie des espèces longévives, et seulement elles", () => {
    expect(facteurDEspece("species.elf")).toBeGreaterThan(5);
    expect(facteurDEspece("Nain")).toBeGreaterThan(3);
    expect(facteurDEspece("human")).toBe(1);
    expect(facteurDEspece(null)).toBe(1);
  });

  it("monte avec l'âge, et garde un risque d'adulte quand l'âge est inconnu", () => {
    expect(risqueAnnuel(30)).toBeLessThan(risqueAnnuel(60));
    expect(risqueAnnuel(60)).toBeLessThan(risqueAnnuel(85));
    expect(risqueAnnuel(null)).toBe(risqueAnnuel(45));
  });
});

describe("tirerLesMorts", () => {
  const foule = Array.from({ length: 200 }, (_, i) => ({ id: `pnj-${String(i).padStart(3, "0")}`, age: 30, espece: null }));

  it("est déterministe : même graine, mêmes morts", () => {
    const a = tirerLesMorts({ personnes: foule, mois: 120, graine: 42, depuisJour: 10 });
    const b = tirerLesMorts({ personnes: [...foule].reverse(), mois: 120, graine: 42, depuisJour: 10 });
    expect(a).toEqual(b);
  });

  it("change d'une absence à l'autre (le jour de départ entre dans la graine)", () => {
    const a = tirerLesMorts({ personnes: foule, mois: 120, graine: 42, depuisJour: 10 });
    const b = tirerLesMorts({ personnes: foule, mois: 120, graine: 42, depuisJour: 4000 });
    expect(a).not.toEqual(b);
  });

  it("tue bien plus de vieillards que de jeunes gens", () => {
    const vieux = foule.map((p) => ({ ...p, age: 80 }));
    const jeunes = tirerLesMorts({ personnes: foule, mois: 120, graine: 7, depuisJour: 1, max: 1000 }).length;
    const anciens = tirerLesMorts({ personnes: vieux, mois: 120, graine: 7, depuisJour: 1, max: 1000 }).length;
    expect(anciens).toBeGreaterThan(jeunes * 3);
  });

  it("épargne l'elfe de trois cents ans que tuerait un âge humain", () => {
    const elfes = foule.map((p) => ({ ...p, age: 300, espece: "species.elf" }));
    const humains = foule.map((p) => ({ ...p, age: 300 }));
    expect(tirerLesMorts({ personnes: elfes, mois: 12, graine: 3, depuisJour: 1, max: 1000 }).length).toBeLessThan(40);
    expect(tirerLesMorts({ personnes: humains, mois: 12, graine: 3, depuisJour: 1, max: 1000 }).length).toBeGreaterThan(40);
  });

  it("V4-110 : une personne pétrifiée ne vieillit pas, et ne meurt donc pas de l'âge pendant l'absence", () => {
    const vieux = foule.map((p) => ({ ...p, age: 95 }));
    expect(tirerLesMorts({ personnes: vieux, mois: 240, graine: 2, depuisJour: 1, max: 1000 }).length).toBeGreaterThan(150);
    expect(tirerLesMorts({ personnes: vieux.map((p) => ({ ...p, petrifie: true })), mois: 240, graine: 2, depuisJour: 1, max: 1000 })).toEqual([]);
  });

  it("date chaque mort dans l'absence, et plafonne le nombre d'écritures", () => {
    const morts = tirerLesMorts({ personnes: foule.map((p) => ({ ...p, age: 90 })), mois: 300, graine: 1, depuisJour: 1 });
    expect(morts.length).toBe(MORTS_MAX);
    for (const m of morts) {
      expect(m.moisDeLaMort).toBeGreaterThanOrEqual(1);
      expect(m.moisDeLaMort).toBeLessThanOrEqual(300);
    }
  });
});

describe("estomper", () => {
  it("divise un sentiment par deux tous les dix ans, arrondi vers zéro", () => {
    expect(estomper(40, 0)).toBe(40);
    expect(estomper(40, 120)).toBe(20);
    expect(estomper(-40, 240)).toBe(-10);
    expect(estomper(3, 300)).toBe(0);
  });
});

describe("sceneApresLAbsence", () => {
  it("avance le compteur des jours, garde l'heure, et note l'absence pour l'ouverture", () => {
    const scene = { ...emptyScene("lieu", { day: 4, hour: 22, minute: 30 }), releve: true as const, deferredDiscoveries: [] };
    const apres = sceneApresLAbsence(scene, { mois: 12, jours: 360, faits: ["Un an a passé."] });
    expect(apres.time).toEqual({ day: 364, hour: 22, minute: 30 });
    expect(apres.absence).toEqual({ mois: 12, faits: ["Un an a passé."] });
    expect(apres.releve).toBe(true);
    expect(zSceneState.safeParse(apres).success).toBe(true);
  });
});

describe("faitsDeLAbsence", () => {
  it("dit la durée, puis les changements de règne, sans nommer les morts", () => {
    const faits = faitsDeLAbsence({
      mois: 120,
      successions: [{ year: 1204, etat: "Tarnelle", ancien: "Aldric Orsel", nouveau: "Wenys Orsel", usurpation: false, maisonDechue: null }],
      morts: 3,
    });
    expect(faits[0]).toBe("Dix ans ont passé depuis la mort du personnage précédent.");
    expect(faits).toContain("En 1204, à Tarnelle, Aldric Orsel est mort ; Wenys Orsel règne désormais.");
    expect(faits.join(" ")).toContain("3 personnes");
  });

  it("dit une usurpation", () => {
    const faits = faitsDeLAbsence({ mois: 36, successions: [{ year: 12, etat: "Vel", ancien: null, nouveau: "Kelra Dren", usurpation: true, maisonDechue: "Orsel" }], morts: 0 });
    expect(faits).toContain("En 12, à Vel, la maison Orsel a perdu le trône : Kelra Dren s'en est emparé·e.");
  });
});

describe("phraseDUneMortPendantLAbsence", () => {
  it("date la mort quand le calendrier le permet", () => {
    expect(phraseDUneMortPendantLAbsence(1207)).toBe("Est décédé·e en 1207.");
    expect(phraseDUneMortPendantLAbsence(null)).toContain("pendant les années");
  });
});

describe("tirerLesNaissances", () => {
  const prenom = () => "Ilda";
  const couple = (i: number, ageA: number | null, ageB: number | null) => ({ a: { id: `a${i}`, age: ageA, espece: null }, b: { id: `b${i}`, age: ageB, espece: null } });
  const jeunes = Array.from({ length: 30 }, (_, i) => couple(i, 25, 27));

  it("V4-110 : un couple dont l'un est pétrifié n'a pas d'enfant", () => {
    const figes = jeunes.map((c) => ({ ...c, a: { ...c.a, petrifie: true } }));
    expect(tirerLesNaissances({ couples: figes, mois: 120, graine: 5, depuisJour: 1, morts: new Map(), prenom, max: 1000 })).toEqual([]);
  });

  it("fait naître des enfants aux couples en âge, au plus deux, espacés de deux ans", () => {
    const n = tirerLesNaissances({ couples: jeunes, mois: 120, graine: 5, depuisJour: 1, morts: new Map(), prenom, max: 1000 });
    expect(n.length).toBeGreaterThan(10);
    for (const c of jeunes) {
      const siens = n.filter((x) => x.parents[0] === c.a.id);
      expect(siens.length).toBeLessThanOrEqual(2);
      if (siens.length === 2) expect(Math.abs(siens[1]!.moisDeNaissance - siens[0]!.moisDeNaissance)).toBeGreaterThanOrEqual(24);
    }
  });

  it("aucun enfant pour un couple âgé ou sans dates, ni après la mort d'un parent", () => {
    const vieux = Array.from({ length: 30 }, (_, i) => couple(i, 70, 68));
    const inconnus = Array.from({ length: 30 }, (_, i) => couple(i, null, 30));
    expect(tirerLesNaissances({ couples: [...vieux, ...inconnus], mois: 120, graine: 5, depuisJour: 1, morts: new Map(), prenom })).toEqual([]);
    const morts = new Map(jeunes.map((c) => [c.a.id, 1]));
    expect(tirerLesNaissances({ couples: jeunes, mois: 120, graine: 5, depuisJour: 1, morts, prenom })).toEqual([]);
  });

  it("est déterministe et plafonné", () => {
    const a = tirerLesNaissances({ couples: jeunes, mois: 300, graine: 9, depuisJour: 3, morts: new Map(), prenom });
    expect(a).toEqual(tirerLesNaissances({ couples: [...jeunes].reverse(), mois: 300, graine: 9, depuisJour: 3, morts: new Map(), prenom }));
    expect(a.length).toBeLessThanOrEqual(NAISSANCES_MAX);
  });
});

describe("faitsDeLAbsence, guerres et villes", () => {
  it("raconte les guerres, les villes prises, les villes changées et les naissances", () => {
    const faits = faitsDeLAbsence({
      mois: 300,
      successions: [],
      morts: 0,
      guerres: [{ nom: "Guerre entre Grania et Vriia", debut: 1003, fin: 1007, vainqueurs: "Grania" }],
      conquetes: [{ year: 1007, ville: "Pellemont", de: "Vriia", vers: "Grania" }],
      villes: villesQuiOntChange([
        { nom: "Hornver", avant: 48_739, apres: 62_100 },
        { nom: "Berton", avant: 6200, apres: 6300 },
      ]),
      naissances: 2,
    });
    expect(faits).toContain("Guerre entre Grania et Vriia, de 1003 à 1007 : victoire de Grania.");
    expect(faits).toContain("En 1007, Grania a pris Pellemont à Vriia.");
    expect(faits).toContain("Hornver a grandi : environ 62 000 habitants, contre 49 000 avant.");
    expect(faits.join(" ")).not.toContain("Berton");
    expect(faits).toContain("2 enfants sont nés dans des familles connues du monde.");
  });
  it("raconte une guerre toujours en cours au retour (V3.2-196)", () => {
    const faits = faitsDeLAbsence({ mois: 24, successions: [], morts: 0, guerres: [{ nom: "Guerre entre Grania et Vriia", debut: 1003, fin: null, vainqueurs: null }] });
    expect(faits).toContain("Guerre entre Grania et Vriia, depuis 1003, toujours en cours.");
  });
});
