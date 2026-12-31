import { describe, expect, it } from "vitest";
import { presentDuCommerce } from "../../economie/abondance";
import { zHistorySummary, type HistorySummary } from "../../schemas/blocks/historySummary";
import { deriveSeed } from "../seed";
import { CLES_D_INSTITUTIONS } from "../societe";
import { resumeApres, vivreLAbsence } from "./absence";
import { indiceDuNiveau } from "./donjons/danger";
import { profondeurDe } from "./donjons/profondeur";
import { niveauVivant, puissanceVaincue } from "./donjons/vie";
import { avecLesGrandsDonjons, NIVEAUX_DU_GRAND_DONJON, puissanceAuFond, puissanceDuLieu } from "./grandDonjon";
import { grandMonde } from "./grandMondeEssai";
import type { LieuDAventure } from "./lieuxAventure";
import { ceQuOnEnDit, contenuDuLieu, histoireDuLieu, infoboxDuLieu, lieuxDuResume } from "./pagesDesLieux";
import { idDeFait, type FaitQuiPese } from "./sim/faits";
import { idOf } from "./sim/journal";
import { runSimulation } from "./sim/pas";
import { simulateHistory } from "./simulate";

const base = grandMonde();
const grands = (r: HistorySummary | undefined): LieuDAventure[] => lieuxDuResume(r).filter((l) => puissanceDuLieu(l) !== null);
const graines = Array.from({ length: 6 }, (_, k) => deriveSeed(base.seed, "grand-donjon", k));
const histoires = graines.map((seed) => {
  const monde = { ...base, seed, grandDonjon: "un" as const };
  return { monde, h: simulateHistory(monde, { years: 600, instantane: true }) };
});
const avec = histoires.filter(({ h }) => grands(h.summary).length > 0);

describe("au réglage « aucun » (V4-360)", () => {
  it("l'histoire est celle d'un monde qui n'a pas le réglage", () => {
    const sans = simulateHistory(base, { years: 600, instantane: true });
    expect(simulateHistory({ ...base, grandDonjon: "aucun" }, { years: 600, instantane: true })).toEqual(sans);
    expect(grands(sans.summary)).toEqual([]);
  });
});

describe("un grand donjon (V4-360)", () => {
  it("il y en a un au plus, dont la cause est une puissance encore en place, et sa venue se lit dans la frise", () => {
    expect(avec.length).toBeGreaterThan(graines.length / 2);
    for (const { monde, h } of histoires) expect(grands(h.summary).length, String(monde.seed)).toBeLessThanOrEqual(1);
    for (const { monde, h } of avec) {
      const [lieu] = grands(h.summary);
      const genre = puissanceDuLieu(lieu!)!;
      expect(puissanceAuFond(lieu!, h.summary)).toMatchObject({ genre });
      expect(h.events.map((e) => idOf(e))).toContain(lieu!.factId);
      expect(["mine", "ville_morte", "antre"]).toContain(lieu!.genre);
      // Aucun autre réglage ne le tient.
      expect(profondeurDe(lieu!, monde, h.summary!)).toBe(NIVEAUX_DU_GRAND_DONJON[genre]);
      expect(zHistorySummary.safeParse(h.summary).success).toBe(true);
    }
  });

  it("au réglage « plusieurs », un par terre au plus", () => {
    // Toutes les villes de ce monde se touchent par la route : une seule terre.
    for (const seed of graines.slice(0, 2)) expect(grands(simulateHistory({ ...base, seed, grandDonjon: "plusieurs" }, { years: 600 }).summary).length).toBeLessThanOrEqual(1);
    // Coupé en deux, il en porte deux au plus, chacun sur la sienne.
    const coupe = { ...base, links: base.links.filter((l) => l.a !== "b-340") };
    const rang = (id: string) => (Number(id.slice(2)) <= 340 ? 0 : 1);
    const terres = graines.map((seed) => grands(simulateHistory({ ...coupe, seed, grandDonjon: "plusieurs" }, { years: 600 }).summary).map((l) => rang(l.anchorSiteId)));
    for (const t of terres) expect(new Set(t).size).toBe(t.length);
    expect(terres.some((t) => t.length === 2)).toBe(true);
  }, 60_000);

  it("la ville voisine en vit : sa maison d'aventure naît et reste forte, et ce qu'on remonte se vend chez elle", () => {
    const MAISON = CLES_D_INSTITUTIONS.indexOf("adventurers_hall");
    let tenues = 0;
    let longues = 0;
    for (const { monde } of avec) {
      const { state } = runSimulation({ ...monde, guilde: "everywhere", diplomatie: "alive" }, { years: 600 });
      const x = state.puissances!.enPlace.find((p) => p.grand);
      if (!x || state.year - x.debut < 60) continue;
      longues += 1;
      if ((state.societe!.villes[state.puissances!.vivent![0]!]!.find((i) => i[0] === MAISON)?.[1] ?? 0) >= 0.5) tenues += 1;
    }
    expect(longues).toBeGreaterThan(0);
    expect(tenues / longues).toBeGreaterThan(0.5);
    const { h } = avec[0]!;
    expect([...presentDuCommerce(h.summary).donjons!]).toEqual([h.summary!.present!.powers!.find((p) => p[6])![6]]);
  });

  it("ses pages disent ce qui le creuse, jamais qu'il est vide", () => {
    for (const { monde, h } of avec) {
      const resume = h.summary!;
      const lieu = grands(resume)[0]!;
      const contenu = contenuDuLieu(lieu, monde, resume);
      expect(contenu.occupant).not.toBe("personne");
      expect(histoireDuLieu(lieu, contenu, [], resume.presentYear).some((l) => l.text.includes("repeuple ce qu'on vide"))).toBe(true);
      expect(infoboxDuLieu(lieu, contenu, "Ville").entries.map((e) => e.label)).toContain("Creusé depuis");
      const dit = ceQuOnEnDit(lieu, contenu, { world: monde, resume, ville: "Ville" }).texte;
      expect(dit).toContain("personne n'en a vu le fond");
      expect(dit).not.toContain(puissanceAuFond(lieu, resume)!.nom === lieu.name ? "\u0000" : ` ${puissanceDuLieu(lieu)} `);
    }
  });

  it("un lieu déjà là au même endroit descend plus bas, et garde son nom et sa route", () => {
    const { monde, h } = avec[0]!;
    const lieu = grands(h.summary)[0]!;
    const ancien = { ...lieu, name: "Vieux trou", km: 7, factId: "economic_era:900:s-1", year: 900 };
    const suite = avecLesGrandsDonjons([ancien], { world: monde, powers: h.summary!.present!.powers, ruins: h.summary!.ruins });
    expect(suite).toEqual([{ ...lieu, name: "Vieux trou", km: 7 }]);
  });
});

describe("y descendre, et en venir à bout (V4-360)", () => {
  const { monde, h } = avec[0]!;
  const resume = h.summary!;
  const lieu = grands(resume)[0]!;
  const profondeur = profondeurDe(lieu, monde, resume);
  const visite = (rang: number, plus: object = {}) => niveauVivant({ lieu, rang, world: monde, resume, ecarts: [], jour: 10, niveaux: [5], alentour: { menaces: [], bande: false }, ...plus })!;
  const vider = (rang: number) => visite(rang).groupes.map((g) => ({ kind: "occupant" as const, room: g.salle, how: "killed" as const, day: 10 }));

  it("les rangs montent jusqu'au fond, sans jamais redescendre", () => {
    for (const genre of ["mine", "ville_morte", "antre"] as const) {
      const rangs = Array.from({ length: 30 }, (_, k) => indiceDuNiveau({ genre }, k + 1, 30));
      expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
      expect(rangs.at(-1)).toBe(6);
      expect(rangs[4]).toBeLessThan(6);
    }
    // Un lieu ordinaire garde sa règle : un rang de plus par niveau.
    expect([1, 2, 3, 4].map((r) => indiceDuNiveau({ genre: "tombeau" }, r, 4))).toEqual([1, 2, 3, 4]);
  });

  it("un niveau vidé se repeuple en un mois, même là où rien ne se repeuple ; le fond, jamais", () => {
    const rangs = Array.from({ length: profondeur }, (_, k) => k + 1).filter((r) => visite(r).groupes.length > 0);
    for (const rang of rangs) {
      const ecarts = vider(rang);
      expect(visite(rang, { ecarts, jour: 39 }).groupes).toEqual([]);
      expect(visite(rang, { ecarts, jour: 40 }).groupes.length, String(rang)).toBe(rang === profondeur ? 0 : 1);
    }
  });

  it("elle vaincue, plus rien ne revient, au réglage « vif » compris", () => {
    const rang = Array.from({ length: profondeur - 1 }, (_, k) => k + 1).find((r) => visite(r).groupes.length > 0)!;
    const world = { ...monde, repeuplement: "vif" as const };
    const ecarts = vider(rang);
    expect(visite(rang, { world, ecarts, jour: 4_000 }).groupes).toHaveLength(1);
    expect(visite(rang, { world, ecarts, jour: 4_000, vaincue: true }).groupes).toEqual([]);
    // Et quand l'histoire l'a finie elle-même.
    const finie = { ...resume, present: { ...resume.present!, powers: [] } };
    expect(visite(rang, { world, resume: finie, ecarts, jour: 4_000 }).groupes).toEqual([]);
  });

  it("c'est elle qu'il faut vaincre : vider un autre niveau, ou un voisin du fond, n'y suffit pas", () => {
    const fond = visite(profondeur);
    const chef = fond.groupes.find((g) => g.id === `n${profondeur}-g0`)!;
    const mort = (room: string) => [{ kind: "occupant" as const, room, how: "killed" as const, day: 10 }];
    const sources = { world: monde, resume };
    expect(puissanceVaincue(lieu, sources, (r) => (r === profondeur ? mort(chef.salle) : []))).toBe(true);
    expect(puissanceVaincue(lieu, sources, (r) => (r === 1 ? mort(chef.salle) : []))).toBe(false);
    expect(puissanceVaincue(lieu, sources, (r) => (r === profondeur ? mort("ailleurs") : []))).toBe(false);
  });

  const vivre = (faits: FaitQuiPese[]) => vivreLAbsence({ world: monde, instantane: h.instantane!, jusquA: h.instantane!.derniereAnnee + 2, graineDePartie: 0, faits, ici: { etat: null, villesConnuesProches: new Set([lieu.anchorSiteId]) } });

  it("l'année suivante, l'histoire l'apprend : elle finit, la ville n'en vit plus, et le lieu reste où il est", () => {
    const annee = h.instantane!.derniereAnnee + 1;
    const fait: FaitQuiPese = { id: idDeFait("puissance_vaincue", annee, lieu.factId), genre: "puissance_vaincue", annee, saison: 1, ville: lieu.anchorSiteId, puissance: lieu.factId, force: 1, source: "personnage", titre: "Elle tombe" };
    const apres = vivre([fait]);
    const fin = apres.events.find((e) => e.kind === "power_end")!;
    expect(fin).toMatchObject({ year: annee, how: "slain", stateId: null, cause: { because: [lieu.factId, fait.id] } });
    const suite = resumeApres(resume, apres);
    expect(puissanceAuFond(lieu, suite)).toBeNull();
    expect(lieuxDuResume(suite).find((l) => l.id === lieu.id)).toBeDefined();
    expect(apres.entrees.some((e) => e.title === "Elle tombe")).toBe(true);
    expect(ceQuOnEnDit(lieu, contenuDuLieu(lieu, monde, suite), { world: monde, resume: suite, ville: "Ville" }).texte).toContain("n'y est plus");
  });

  it("sans ce fait, elle est encore là ; un fait sur une autre puissance se jette", () => {
    const annee = h.instantane!.derniereAnnee + 1;
    const autre: FaitQuiPese = { id: "x", genre: "puissance_vaincue", annee, saison: 1, ville: lieu.anchorSiteId, puissance: "power_rise:1:ailleurs:dragon", force: 1, source: "personnage" };
    expect(vivre([autre]).events.some((e) => e.kind === "played_fact")).toBe(false);
  });
});
