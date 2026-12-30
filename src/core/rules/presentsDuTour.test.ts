import { describe, expect, it } from "vitest";
import * as mots from "../../i18n/presentsFr";
import { estUneArmeOuArmure } from "./narratedItem";
import { rangerLesFaits } from "../plume/fait";
import { FAITS_MAX, airDuPresent, decorEnEntrant, faconDeParler, gestesPossibles, humeurDuMoteur, quiEstAppele, reperesEnEntrant, tirerLesPresents, type PresentATirer, type TirageDesPresents } from "./presentsDuTour";

const present = (id: string, archetype: string | null, plus: Partial<PresentATirer> = {}): PresentATirer => ({
  id,
  name: id.charAt(0).toUpperCase() + id.slice(1),
  archetype,
  poles: [],
  motive: null,
  ressenti: {},
  facade: null,
  objets: [],
  peutRecevoir: true,
  parle: null,
  parlerDejaEntendu: false,
  aUneFiche: true,
  ...plus,
});
const auberge = (tour: string, plus: Partial<TirageDesPresents> = {}): TirageDesPresents => ({
  graine: 42,
  tour,
  day: 3,
  hour: 19,
  aTable: true,
  adresseId: null,
  presents: [present("mabelle", "personnel_de_lieu", { objets: [{ nom: "Tablier" }] }), present("odon", "pilier_de_bar"), present("ysolde", "voyageur"), present("bran", "garde", { objets: [{ nom: "spear" }] })],
  ...plus,
});
const tours = (n: number, plus: Partial<TirageDesPresents> = {}) => Array.from({ length: n }, (_, i) => tirerLesPresents(auberge(`tour-${i}`, plus)));
const tousLesGestes = [...Object.values(mots.GESTES_A_L_OUVRAGE).flat(), ...Object.values(mots.GESTES_PROPRES).flat(), ...mots.GESTES_ATTABLES, ...mots.GESTES_COMMUNS];

describe("tirerLesPresents", () => {
  it("range chaque fait en données à côté de sa phrase (V4-303)", () => {
    for (const t of tours(30, { adresseId: "mabelle" })) {
      const ranges = rangerLesFaits(t.types, t.faits.map((f) => f.texte));
      expect(ranges?.f.length ?? 0).toBe(t.types.length);
      expect(new Set(t.types.map((x) => x.acteur!.id))).toEqual(new Set(t.faits.map((f) => f.id)));
    }
  });
  it("donne les mêmes faits au même tour, d'autres au suivant", () => {
    expect(tirerLesPresents(auberge("a"))).toEqual(tirerLesPresents(auberge("a")));
    const differents = new Set(tours(10).map((t) => t.faits.map((f) => f.texte).join("|")));
    expect(differents.size).toBeGreaterThan(7);
  });

  it("dit peu de chose : trois faits au plus, un par personne, jamais deux fois le même geste", () => {
    for (const t of tours(300)) {
      expect(t.faits.length + (t.tentative ? 1 : 0)).toBeLessThanOrEqual(FAITS_MAX);
      expect(new Set([...t.faits.map((f) => f.id), ...(t.tentative ? [t.tentative.id] : [])]).size).toBe(t.faits.length + (t.tentative ? 1 : 0));
      expect(new Set(t.faits.map((f) => f.geste)).size).toBe(t.faits.length);
    }
  });

  it("laisse souvent les gens tranquilles, et une tentative reste rare", () => {
    const seul = tours(300, { presents: [present("odon", "pilier_de_bar")] });
    expect(seul.filter((t) => t.faits.length === 0 && t.tentative === null).length).toBeGreaterThan(90);
    const tentatives = tours(600).filter((t) => t.tentative !== null).length;
    expect(tentatives).toBeGreaterThan(50);
    expect(tentatives).toBeLessThan(150);
  });

  it("fait toujours réagir la personne à qui l'on parle, sans la faire tenter autre chose", () => {
    for (const t of tours(200, { adresseId: "bran" })) {
      expect(t.faits[0]!.id).toBe("bran");
      expect(t.tentative?.id).not.toBe("bran");
    }
  });

  it("ne refait pas un geste déjà vu tant qu'il en reste d'autres", () => {
    for (const t of tours(100, { adresseId: "ysolde" })) {
      const vu = t.faits[0]!.geste;
      const suite = tirerLesPresents(auberge("suite", { adresseId: "ysolde", dejaVus: { ysolde: [vu] } }));
      expect(suite.faits[0]!.geste).not.toBe(vu);
    }
  });

  it("dit la façon de parler la première fois qu'on parle à quelqu'un, puis plus", () => {
    const premier = tirerLesPresents(auberge("a", { adresseId: "mabelle" }));
    expect(premier.parole).toEqual({ id: "mabelle", parle: faconDeParler(42, "mabelle", "personnel_de_lieu"), nouvelle: true });
    expect(premier.faits[0]!.texte).toContain("Sa façon de parler :");
    const connue = present("mabelle", "personnel_de_lieu", { parle: { register: "sec", tics: ["hein ?"] } });
    expect(tirerLesPresents(auberge("a", { adresseId: "mabelle", presents: [connue] })).parole).toMatchObject({ parle: { register: "sec" }, nouvelle: false });
    expect(tirerLesPresents(auberge("a", { adresseId: "mabelle", presents: [{ ...connue, parlerDejaEntendu: true }] })).parole).toBeNull();
  });

  it("ne redit pas l'air déjà vu, sauf de la personne à qui l'on parle", () => {
    const air = airDuPresent(present("odon", "pilier_de_bar"), { graine: 42, day: 3, hour: 19 });
    const connu = { presents: [present("odon", "pilier_de_bar", { humeur: air })] };
    const faits = tours(20, connu).flatMap((t) => t.faits);
    expect(faits.length).toBeGreaterThan(0);
    expect(faits.every((f) => !f.texte.includes("l'air"))).toBe(true);
    expect(tirerLesPresents(auberge("a", { ...connu, adresseId: "odon" })).faits[0]!.texte).toContain(`l'air ${air}`);
  });

  it("tente d'abord de jauger le personnage quand on s'en défie", () => {
    const mefiants = tours(300, { presents: [present("bran", "artisan", { ressenti: { trust_distrust: -40 } })] }).flatMap((t) => (t.tentative ? [t.tentative.tentative] : []));
    expect(mefiants.length).toBeGreaterThan(0);
    expect(mefiants.every((t) => t.action === "jauger" && t.surLePersonnage)).toBe(true);
  });

  it("ne fait rien tenter à qui n'a pas de fiche", () => {
    expect(tours(300, { presents: [present("esquisse", "malfrat", { aUneFiche: false })] }).every((t) => t.tentative === null)).toBe(true);
  });
});

describe("ce qu'il tient", () => {
  it("ne sort jamais un objet hors de la fiche, sauf l'objet ordinaire du métier qu'elle peut recevoir", () => {
    for (const cle of [...Object.keys(mots.GESTES_A_L_OUVRAGE), ...Object.keys(mots.GESTES_PROPRES)]) {
      for (let hour = 0; hour < 24; hour++) {
        for (const aTable of [true, false]) {
          const sans = gestesPossibles({ archetype: cle, objets: [], peutRecevoir: false }, { hour, aTable });
          expect(sans.length).toBeGreaterThan(0);
          expect(sans.every((g) => g.porte === undefined && g.tient === undefined)).toBe(true);
          expect(gestesPossibles({ archetype: cle, objets: [], peutRecevoir: true }, { hour, aTable }).every((g) => g.porte === undefined)).toBe(true);
        }
      }
    }
  });

  it("n'écrit aucune arme dans un geste sans l'exiger sur la fiche, et n'en donne jamais", () => {
    for (const g of tousLesGestes) {
      const nommees = g.texte.split(/[^\p{L}]+/u).filter((m) => m !== "" && estUneArmeOuArmure(m));
      if (nommees.length > 0) expect(g.porte, g.texte).toBeDefined();
      if (g.tient !== undefined) expect(estUneArmeOuArmure(g.tient), g.tient).toBe(false);
    }
  });

  it("met les gens à l'ouvrage à l'heure et au lieu du travail, sinon non", () => {
    const garde = { archetype: "garde", objets: [{ nom: "spear" }], peutRecevoir: true };
    const lance = (m: { hour: number; aTable: boolean }) => gestesPossibles(garde, m).some((g) => g.porte === "spear");
    expect(lance({ hour: 10, aTable: false })).toBe(true);
    expect(lance({ hour: 20, aTable: true })).toBe(false);
  });
});

describe("ce qu'il montre", () => {
  const moment = { graine: 7, day: 1, hour: 10 };

  it("montre la façade posée par le MJ, jamais ce qu'il ressent", () => {
    for (let i = 0; i < 100; i++) {
      const air = airDuPresent({ id: `p${i}`, poles: [], ressenti: { friendship_hostility: -90 }, facade: { friendship_hostility: 60 } }, moment);
      expect(mots.AIRS_PAR_AXE.friendship_hostility.plus).toContain(air);
      expect(airDuPresent({ id: `p${i}`, poles: [], ressenti: { friendship_hostility: -90 }, facade: { friendship_hostility: 0 } }, moment)).toBe(mots.AIR_NEUTRE);
    }
  });

  it("montre un sentiment fort, sauf chez qui dissimule", () => {
    const p = { id: "p", poles: [], ressenti: { fear_assurance: 80 }, facade: null };
    expect(mots.AIRS_PAR_AXE.fear_assurance.plus).toContain(airDuPresent(p, moment));
    expect(mots.AIRS_PAR_AXE.fear_assurance.plus).not.toContain(airDuPresent({ ...p, poles: [{ key: "frankness_concealment", value: -70 }] }, moment));
  });

  it("garde le même air trois heures", () => {
    const p = { id: "p", poles: [], ressenti: {}, facade: null };
    expect(airDuPresent(p, { ...moment, hour: 9 })).toBe(airDuPresent(p, { ...moment, hour: 11 }));
    expect(new Set(Array.from({ length: 24 }, (_, day) => airDuPresent(p, { ...moment, day }))).size).toBeGreaterThan(3);
  });

  it("tient dans la scène, et ne remplace que ses propres airs", () => {
    const airs = [...mots.AIRS_DU_JOUR, ...mots.AIRS_DE_LA_NUIT, ...Object.values(mots.AIRS_PAR_AXE).flatMap((a) => [...a.plus, ...a.moins])];
    expect(airs.every((a) => a.length <= 40)).toBe(true);
    expect(humeurDuMoteur(undefined)).toBe(true);
    expect(humeurDuMoteur("soucieux")).toBe(true);
    for (const autre of ["familier", "compagnon", "mort-anime", "hostile", "en deuil"]) expect(humeurDuMoteur(autre)).toBe(false);
  });
});

describe("decorEnEntrant", () => {
  const plan = { reperes: ["le comptoir", "la cheminée", "la grande table", "l'escalier"], sorties: ["au nord, vers la rue", "à l'est"] };

  it("ne cite que ce que le plan contient, deux repères et une sortie", () => {
    for (let g = 0; g < 100; g++) {
      const dits = decorEnEntrant(reperesEnEntrant(plan, g))!.replace("Ce qui se remarque en entrant : ", "").replace(/\.$/, "").split(" ; ");
      expect(dits).toHaveLength(3);
      expect(plan.reperes).toEqual(expect.arrayContaining(dits.slice(0, 2)));
      expect(new Set(dits).size).toBe(3);
      expect(plan.sorties).toContain(dits[2]!.replace("une sortie, ", ""));
    }
  });

  it("se tait devant une pièce sans plan", () => {
    expect(decorEnEntrant(reperesEnEntrant({ reperes: [], sorties: [] }, 1))).toBeNull();
  });
});

describe("quiEstAppele", () => {
  const presents = [{ id: "b", name: "Bran le garde" }];

  it.each([
    ["J'appelle un garde.", "garde"],
    ["Je hèle quelqu'un dans la rue", "quelqu'un"],
    ["je fais venir le médecin", "médecin"],
    ["J’appelle la serveuse", "serveuse"],
    ["À l'aide !", "quelqu'un"],
    ["Il y a quelqu'un ?", "quelqu'un"],
    ["je cherche un guide", "guide"],
  ])("%s", (phrase, qui) => expect(quiEstAppele(phrase, [])).toBe(qui));

  it.each(["Je cherche une chambre", "je n'appelle personne", "J'appelle pas un garde", "Je parle au garde", "je cherche la clé du garde-manger", "J'appelle mon chien"])("personne : %s", (phrase) => expect(quiEstAppele(phrase, [])).toBeNull());

  it("laisse répondre une personne présente que la phrase désigne", () => {
    expect(quiEstAppele("J'appelle le garde", presents)).toBeNull();
    expect(quiEstAppele("J'appelle un médecin", presents)).toBe("médecin");
  });
});
