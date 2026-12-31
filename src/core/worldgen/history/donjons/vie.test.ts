import { describe, expect, it } from "vitest";
import srd from "@/data/srd/srd-2024.json";
import { ALERTE_FR, piecesDuNiveau } from "@/src/i18n/donjonsFr";
import type { Ecart } from "../../../rules/donjonsEtat";
import { encounterBudget, encounterCost } from "../../../rules/encounter";
import { RANGS, type Rang } from "../../../rules/rangs";
import { SANS_RIVALES } from "../../../rules/rivales";
import { cellesQuiRentrent } from "../../../rules/compagniesRivales";
import type { AbstractWorld } from "../../world";
import { zRoomsBlockData } from "../../../schemas/blocks/rooms";
import type { FicheDeMonstre } from "../../../threats/creatures";
import { GENRES_DE_LIEU } from "../lieuxAventure";
import { OCCUPANTS, contenuDuLieu, restesDuGenre } from "../pagesDesLieux";
import { ALERTES, alerteDuRang, creaturesDuGroupe, dangerDuNiveau, indiceDuNiveau, rangDuPersonnage } from "./danger";
import { besoinDuGroupe, BESOINS, fondDuLieu, rapportEntre, type OccupantVivant } from "./ecologie";
import { BUDGET_SRD, lieux, profond, resume } from "./essai";
import { niveauDe } from "./niveau";
import { profondeurDe } from "./profondeur";
import { passageEtroit, passagesDesCompagnies, tracesDesCompagnies, type Alentour } from "./retour";
import { composerLeTresor, plafondDesTresors } from "./tresors";
import { niveauVivant } from "./vie";

/** V4-357 (`specs/histoire-du-monde.md` §32.4, §32.6, §32.7) — le danger, qui vit là, les trésors, le temps. */

const fiches: FicheDeMonstre[] = (srd as unknown as { Monsters: { index: string; name: string; challenge_rating: number; xp: number; type: string; intelligence: number }[] }).Monsters.map((m) => ({ key: m.index, name: m.name, challengeRating: m.challenge_rating, xp: m.xp, type: m.type, intelligence: m.intelligence }));
const table = BUDGET_SRD;
const RIEN: Alentour = { menaces: [], bande: false };
const mortel: AbstractWorld = { ...profond, letalite: "monde", repeuplement: "vif" };
const commun = { resume, ecarts: [] as Ecart[], jour: 100, niveaux: [3], alentour: RIEN };
const tous = lieux.flatMap((lieu) => Array.from({ length: profondeurDe(lieu, profond, resume) }, (_, k) => ({ lieu, rang: k + 1 })));
const vivre = (x: (typeof tous)[number], plus: Partial<Parameters<typeof niveauVivant>[0]> = {}) => niveauVivant({ ...commun, world: profond, ...x, ...plus })!;
const VIVANTS = OCCUPANTS.filter((o): o is OccupantVivant => o !== "personne");
const tuer = (x: (typeof tous)[number], day: number): Ecart[] => vivre(x).groupes.map((g) => ({ kind: "occupant", room: g.salle, how: "killed", day }));

describe("le danger", () => {
  it("mesuré : aucune créature au-dessus du niveau du personnage, aucune rencontre au-dessus du budget des règles", () => {
    let vues = 0;
    for (const niveau of [1, 3, 8, 17]) {
      for (const x of tous) {
        const v = vivre(x, { niveaux: [niveau] });
        expect(v.alerte).toBeNull();
        for (const g of v.groupes) {
          const tirees = creaturesDuGroupe({ occupant: g.occupant, danger: v.danger, fiches, table, graine: vues });
          vues += tirees.length;
          expect(tirees.every((c) => c.fiche.challengeRating <= Math.max(0.5, niveau))).toBe(true);
          expect(encounterCost(tirees.map((c) => ({ xp: c.fiche.xp, count: c.combien })))).toBeLessThanOrEqual(encounterBudget([niveau], v.danger.palier, table));
          expect(tirees.reduce((s, c) => s + c.combien, 0)).toBeLessThanOrEqual(8);
        }
      }
    }
    expect(vues).toBeGreaterThan(200);
  });
  it("mesuré : faible au premier niveau, modéré ensuite, élevé au fond", () => {
    const danger = (rang: number) => dangerDuNiveau({ lieu: lieux[0]!, rang, profondeur: 4, letalite: undefined, niveaux: [5], graine: 1 }).palier;
    expect([1, 2, 3, 4].map(danger)).toEqual(["low", "moderate", "moderate", "high"]);
  });
  it("monde : le danger est celui du lieu, il monte avec la profondeur, et ne regarde pas qui entre", () => {
    const mine = { genre: "mine" as const };
    expect(indiceDuNiveau(mine, 1, 3)).toBe(0);
    for (const p of [2, 3, 6]) expect(indiceDuNiveau(mine, p, p)).toBeGreaterThanOrEqual(3);
    for (const genre of GENRES_DE_LIEU) for (let r = 2; r <= 6; r++) expect(indiceDuNiveau({ genre }, r, 6)).toBeGreaterThanOrEqual(Math.min(6, indiceDuNiveau({ genre }, r - 1, 6) + 1));
    for (const x of tous) expect(vivre(x, { world: mortel, niveaux: [1] })).toEqual(vivre(x, { world: mortel, niveaux: [20] }));
  });
  it("monde : chaque niveau où quelque chose vit a son signe à l'entrée, à la mesure du danger ; un niveau vide n'en a pas", () => {
    for (const x of tous) {
      const v = vivre(x, { world: mortel });
      expect(v.alerte !== null).toBe(v.groupes.length > 0);
      if (v.alerte === null) continue;
      expect(v.alerte).toBe(alerteDuRang(v.danger.rang));
      expect(piecesDuNiveau(v.niveau, v)[0]!.description).toContain(ALERTE_FR[v.alerte]);
    }
    expect(new Set(RANGS.map((_, r) => alerteDuRang(r as Rang)))).toEqual(new Set(ALERTES));
  });
  it("monde : le groupe est mené par ce que le rang du lieu demande, quand le ruleset l'a", () => {
    const danger = dangerDuNiveau({ lieu: { ...lieux[0]!, genre: "antre" }, rang: 2, profondeur: 5, letalite: "monde", niveaux: [1], graine: 1 });
    for (let graine = 0; graine < 30; graine++) {
      const tirees = creaturesDuGroupe({ occupant: "monstres", danger, fiches, table, graine });
      expect(Math.max(...tirees.map((c) => c.fiche.challengeRating))).toBeGreaterThan(danger.plancher);
      expect(tirees.every((c) => c.fiche.challengeRating <= danger.plafond)).toBe(true);
    }
  });
  it("sans table de budget, ou à un niveau qu'elle ignore, personne ne surgit", () => {
    const danger = dangerDuNiveau({ lieu: lieux[0]!, rang: 1, profondeur: 1, letalite: undefined, niveaux: [3], graine: 1 });
    expect(creaturesDuGroupe({ occupant: "morts", danger, fiches, table: null, graine: 1 })).toEqual([]);
    expect(creaturesDuGroupe({ occupant: "morts", danger: { ...danger, niveaux: [0] }, fiches, table, graine: 1 })).toEqual([]);
  });
  it("chaque occupant a des fiches dans le SRD, à tous les niveaux", () => {
    for (const occupant of VIVANTS) for (const niveau of [1, 5, 12, 20]) expect(creaturesDuGroupe({ occupant, danger: { rang: rangDuPersonnage(niveau), niveaux: [niveau], palier: "high", plafond: niveau, plancher: 0 }, fiches, table, graine: 3 }).length, `${occupant} ${niveau}`).toBeGreaterThan(0);
  });
});

describe("qui vit là", () => {
  it("toute paire d'occupants a un rapport, et un seul", () => {
    for (const a of VIVANTS) for (const b of VIVANTS) if (a !== b) {
      expect(rapportEntre(a, b), `${a} ${b}`).not.toBeNull();
      expect(rapportEntre(a, b)).toEqual(rapportEntre(b, a));
      expect(BESOINS).toContain(besoinDuGroupe(a, [b]));
    }
  });
  it("le besoin suit les voisins : la mort de qui le mange, un passage loin de qui il évite", () => {
    expect(besoinDuGroupe("brigands", ["monstres"])).toBe("neighbour_dead");
    expect(besoinDuGroupe("brigands", ["vases"])).toBe("passage");
    expect(besoinDuGroupe("brigands", [])).toBe("left_alone");
    expect(besoinDuGroupe("monstres", ["brigands"])).toBe("food");
  });
  it("trois groupes au plus, chacun sa salle et son espèce ; le premier niveau est à l'occupant du lieu", () => {
    const compte = new Set<number>();
    for (const x of tous) {
      const v = vivre(x);
      compte.add(v.groupes.length);
      expect(v.groupes.length).toBeLessThanOrEqual(3);
      expect(new Set(v.groupes.map((g) => g.salle)).size).toBe(v.groupes.length);
      expect(new Set(v.groupes.map((g) => g.occupant)).size).toBe(v.groupes.length);
      const chef = v.groupes.find((g) => g.id.endsWith("-g0"))?.occupant ?? "personne";
      if (x.rang === 1) expect(chef).toBe(contenuDuLieu(x.lieu, profond, resume).occupant);
      for (const g of v.groupes) expect(g.besoin === null).toBe(g.occupant !== "brigands" && g.occupant !== "adeptes");
    }
    expect([...compte].sort()).toEqual([0, 1, 2, 3]);
  });
  it("un lieu sans profondeur garde son seul occupant, ses restes et ses artefacts d'hier", () => {
    for (const lieu of lieux) {
      const v = niveauVivant({ ...commun, world: { ...profond, profondeur: "plats" }, lieu, rang: 1 })!;
      const { occupant } = contenuDuLieu(lieu, profond, resume);
      expect(v.groupes.map((g) => g.occupant)).toEqual(occupant === "personne" ? [] : [occupant]);
      expect([v.tresors, v.artefacts, v.fond, v.alerte, v.traces]).toEqual([[], [], null, null, []]);
    }
  });
  it("seul le dernier niveau d'un lieu profond a un fond, et ce qu'on voit en entrant vient de qui le tient", () => {
    for (const x of tous) {
      const v = vivre(x);
      const profondeur = profondeurDe(x.lieu, profond, resume);
      expect(v.fond).toBe(profondeur > 1 && x.rang === profondeur ? fondDuLieu(x.lieu, contenuDuLieu(x.lieu, profond, resume), resume)!.quoi : null);
      if (profondeur > 1) expect(v.niveau.salles[0]!.signe === null).toBe(!v.groupes.some((g) => g.id.endsWith("-g0")));
    }
  });
});

describe("les trésors", () => {
  const total = (lieu: (typeof lieux)[number], plus: Partial<Parameters<typeof niveauVivant>[0]> = {}) => tous.filter((x) => x.lieu === lieu).flatMap((x) => vivre(x, plus).tresors);

  it("sont là où le genre du lieu les met, sous la borne du rang le plus haut, et suivent le danger", () => {
    const sources = new Set<string>();
    for (const lieu of lieux) {
      const ici = total(lieu);
      for (const t of ici) {
        sources.add(t.source);
        expect(t.valeurCp).toBeGreaterThan(0);
        expect(niveauDe(lieu, t.rang, { world: profond, resume })!.salles.some((s) => s.id === t.salle && s.role !== "threshold")).toBe(true);
      }
      expect(ici.reduce((s, t) => s + t.valeurCp, 0)).toBeLessThanOrEqual(plafondDesTresors(rangDuPersonnage(3)));
      expect(total(lieu, { niveaux: [1] }).reduce((s, t) => s + t.valeurCp, 0)).toBeLessThanOrEqual(ici.reduce((s, t) => s + t.valeurCp, 0) + ici.length);
    }
    expect([...sources]).toEqual(expect.arrayContaining(["garrison_pay", "tomb_goods", "temple_treasure", "buried_in_flight", "unpaid_wages", "power_hoard"]));
  });
  it("une compagnie perdue laisse ce qu'elle portait là où elle est tombée", () => {
    const x = tous.find((y) => y.rang === 2 && y.lieu.genre === "mine")!;
    const passages = [{ nom: "Les Trois Sous", rang: 0 as Rang, jour: 9, perdue: { id: "p-1", nom: "Aubin" } }];
    expect(vivre(x, { passages }).tresors.filter((t) => t.source === "lost_company")).toMatchObject([{ rang: 2, valeurCp: RANGS[0]!.primePo * 100 }]);
  });
  it("une salle vidée n'en a plus", () => {
    const x = tous.find((y) => vivre(y).tresors.length > 0)!;
    const [t] = vivre(x).tresors;
    expect(vivre(x, { ecarts: [{ kind: "emptied", room: t!.salle, day: 5 }] }).tresors).not.toContainEqual(t);
  });
  it("se composent d'objets au prix de leur fiche, et de pièces, au cuivre près", () => {
    const prix = [{ key: "lamp", prixCp: 50 }, { key: "mirror", prixCp: 500 }, { key: "reliquary", prixCp: 500 }, { key: "chain-mail", prixCp: 7_500 }];
    for (const valeurCp of [3, 999, 12_345, 1_000_000]) {
      const { objets, pieces } = composerLeTresor({ id: "n2-t0", valeurCp }, prix, 7);
      expect(objets.reduce((s, k) => s + prix.find((x) => x.key === k)!.prixCp, 0) + pieces.gp * 100 + pieces.sp * 10 + pieces.cp).toBe(valeurCp);
      expect(new Set(objets).size).toBe(objets.length);
      expect(composerLeTresor({ id: "n2-t0", valeurCp }, prix, 7)).toEqual({ objets, pieces });
    }
    for (const g of GENRES_DE_LIEU) expect(restesDuGenre(g).length).toBeGreaterThan(0);
  });
});

describe("le temps", () => {
  const occupes = tous.filter((x) => vivre(x).groupes.length > 0);

  it("un niveau vidé reste vide une saison, puis se repeuple ; le même jour donne le même occupant", () => {
    let revenus = 0;
    for (const x of occupes) {
      const ecarts = tuer(x, 10);
      expect(vivre(x, { world: mortel, ecarts, jour: 99 }).groupes).toEqual([]);
      const v = vivre(x, { world: mortel, ecarts, jour: 110 });
      expect(vivre(x, { world: mortel, ecarts, jour: 110 })).toEqual(v);
      expect(v.groupes.length).toBeLessThanOrEqual(1);
      revenus += v.groupes.length;
    }
    // Sans menace ni bande alentour, un niveau sur deux environ.
    expect(revenus / occupes.length).toBeGreaterThan(0.25);
    expect(revenus / occupes.length).toBeLessThan(0.75);
  });
  it("une menace alentour le repeuple toujours ; le réglage dit quand, et « jamais » est le défaut", () => {
    const x = occupes[0]!;
    const ecarts = tuer(x, 10);
    const alentour: Alentour = { menaces: ["risen_dead"], bande: false };
    const la = (repeuplement: AbstractWorld["repeuplement"], jour: number) => vivre(x, { world: { ...profond, repeuplement }, ecarts, jour, alentour }).groupes.length;
    expect([la(undefined, 5_000), la("jamais", 5_000), la("lent", 369), la("lent", 370), la("vif", 99), la("vif", 100)]).toEqual([0, 0, 0, 1, 0, 1]);
  });
  it("tant qu'il reste quelqu'un, rien ne s'installe ; tuer qui est venu le vide à nouveau", () => {
    const x = occupes.find((y) => vivre(y).groupes.length >= 2)!;
    const [premier, ...autres] = tuer(x, 10);
    const alentour: Alentour = { menaces: ["lair"], bande: true };
    expect(vivre(x, { world: mortel, ecarts: [premier!], jour: 900, alentour }).groupes.every((g) => /-g\d$/.test(g.id))).toBe(true);
    const tousMorts = [premier!, ...autres];
    const venu = vivre(x, { world: mortel, ecarts: tousMorts, jour: 110, alentour }).groupes[0]!;
    const apres = [...tousMorts.filter((e) => !("room" in e) || e.room !== venu.salle), { kind: "occupant", room: venu.salle, how: "killed", day: 111 } as Ecart];
    expect(vivre(x, { world: mortel, ecarts: apres, jour: 150, alentour }).groupes).toEqual([]);
  });
  it("rien ne s'installe derrière une porte que personne n'a ouverte", () => {
    for (const x of occupes) {
      const ecarts = tuer(x, 0);
      for (let jour = 90; jour < 2_000; jour += 90) {
        const v = vivre(x, { world: mortel, ecarts, jour, alentour: { menaces: ["lair"], bande: true } });
        const k = v.niveau.salles.findIndex((s) => s.id === v.groupes[0]?.salle);
        const liens = v.niveau.liens.filter((l) => l.salles.includes(k));
        if (liens.length > 0) expect(liens.some((l) => l.acces === "open")).toBe(true);
      }
    }
  });

  describe("une autre compagnie", () => {
    const indices: Rang[] = [0, 1, 2, 3];
    const passage = (rang: Rang, perdue: boolean) => ({ nom: "Les Trois Sous", rang, jour: 50, perdue: perdue ? { id: "p-1", nom: "Aubin" } : null });

    it("force les portes jusqu'au niveau que son rang permet ; perdue, elle est au niveau d'après", () => {
      const traces = (rang: Rang, perdue: boolean) => [1, 2, 3, 4].map((n) => tracesDesCompagnies([passage(rang, perdue)], n, indices).map((t) => (t.perdue ? "perdue" : t.portes ? "portes" : "rien")));
      expect(traces(1, false)).toEqual([["portes"], ["portes"], [], []]);
      expect(traces(1, true)).toEqual([["portes"], ["portes"], ["perdue"], []]);
      expect(traces(6, true)).toEqual([["portes"], ["portes"], ["portes"], ["perdue"]]);
      expect(tracesDesCompagnies([passage(0, true)], 1, [2])).toMatchObject([{ portes: false, perdue: { nom: "Aubin" } }]);
    });
    it("se lit sur ce que la scène garde des compagnies, et ouvre les portes du niveau", () => {
      const partie = { compagnie: "c", nom: "Les Trois Sous", rang: 6 as Rang, meneur: "Aubin", source: "page-1", titre: "Aller voir", rangDeLaQuete: 0 as Rang, genre: "survey" as const, cityId: "v", depuis: 1, fin: 20 };
      const graine = Array.from({ length: 50 }, (_, k) => k).find((g) => cellesQuiRentrent({ ...SANS_RIVALES, parties: [partie] }, { graine: g, jour: 20 }).issues[0]!.issue === "succeeded")!;
      const { rivales } = cellesQuiRentrent({ ...SANS_RIVALES, parties: [partie] }, { graine, jour: 20 });
      const passages = passagesDesCompagnies(rivales, "page-1");
      expect(passages).toEqual([{ nom: "Les Trois Sous", rang: 6, jour: 20, perdue: null }]);
      expect(passagesDesCompagnies(rivales, "page-2")).toEqual([]);
      const x = tous.find((y) => y.rang === 2)!;
      const v = vivre(x, { passages });
      expect(v.niveau.liens.every((l) => l.acces !== "closed")).toBe(true);
      expect(v.niveau.liens.filter((l) => l.acces === "hidden")).toEqual(vivre(x).niveau.liens.filter((l) => l.acces === "hidden"));
      expect(piecesDuNiveau(v.niveau, v)[0]!.description).toContain("forcées");
    });
  });

  describe("ce qui a fui", () => {
    it("attend au passage le plus étroit, sur le chemin ; ce qui ne pense pas ne s'en va jamais", () => {
      for (const x of occupes.filter((y) => profondeurDe(y.lieu, profond, resume) > 1)) {
        const g = vivre(x).groupes[0]!;
        const v = vivre(x, { ecarts: [{ kind: "alerted", room: g.salle, day: 100 }], pensent: () => false, jour: 400 });
        expect(v.groupes[0]).toMatchObject({ id: g.id, etat: "ambush", salle: passageEtroit(v.niveau, g.salle) });
        expect(v.groupes[0]!.salle).not.toBe(v.niveau.salles[0]!.id);
      }
    });
    it("s'il pense, il part parfois avec ce qu'il gardait, jamais le jour même, et le même jour donne la même chose", () => {
      const chefs = occupes.flatMap((x) => vivre(x).groupes.filter((g) => g.id.endsWith("-g0")).map((g) => ({ x, g })));
      let partis = 0;
      for (const { x, g } of chefs) {
        const plus = { ecarts: [{ kind: "alerted", room: g.salle, day: 100 }] as Ecart[], pensent: () => true };
        expect(vivre(x, { ...plus, jour: 100 }).groupes.some((y) => y.id === g.id)).toBe(true);
        const v = vivre(x, { ...plus, jour: 101 });
        expect(vivre(x, { ...plus, jour: 101 })).toEqual(v);
        if (v.groupes.some((y) => y.id === g.id)) continue;
        partis++;
        expect(v.tresors.every((t) => t.cache)).toBe(true);
      }
      expect(partis / chefs.length).toBeGreaterThan(0.15);
      expect(partis / chefs.length).toBeLessThan(0.55);
    });
  });
});

it("ce qu'on voit ne dit ni le trésor, ni le fond, ni qui attend, et reste un bloc valide", () => {
  for (const x of tous) {
    const v = vivre(x, { world: mortel, passages: [{ nom: "Les Trois Sous", rang: 1, jour: 9, perdue: { id: "p-1", nom: "Aubin" } }] });
    const rooms = piecesDuNiveau(v.niveau, v);
    expect(zRoomsBlockData.safeParse({ __v: 1, rooms }).success).toBe(true);
    expect(JSON.stringify(rooms)).not.toMatch(/Aubin|tresor|garrison|ambush|valeurCp/);
  }
});
