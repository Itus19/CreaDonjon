import { describe, expect, it } from "vitest";
import { castIntrigue, type CastPool } from "../intrigues/casting";
import { catchUpCity } from "../intrigues/catchUp";
import { INTRIGUE_TEMPLATES } from "../intrigues/gabarits";
import { aDonnerUnePage, notablesOfCity, withNotables } from "../intrigues/notables";
import { porteursDuTort, tortsDesCrimesDeLaVille, type Wrong } from "../intrigues/wrongs";
import type { IntrigueTemplate } from "../intrigues/template";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { villeDEvenements } from "../worldgen/events";
import { graineDeLaCondition } from "../worldgen/condition";
import { situationIntimeDe } from "../worldgen/intimeEnVille";
import { penchantsOf } from "../psyche/orientation";
import { creerCalculFamilial } from "./family";
import { heritierDe, maisonsDeLaVille } from "./houses";
import { habitantsDesTorts, libelleDuProche, liensDeFamille, prochesDesPresents, relationDuProche, type EntreeDesLiens } from "./links";

const GRAINE = 777;
const VILLE: SettlementBlockData = { __v: 1, seed: 1234, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] };

function entreeDeLaVille(over: Partial<EntreeDesLiens> = {}): EntreeDesLiens {
  const notables = notablesOfCity(VILLE, "ville");
  return {
    graine: GRAINE,
    cityId: "ville",
    population: VILLE.population,
    semaine: 0,
    ancres: notables.people.map((p) => ({ id: p.id, label: p.label, archetype: p.archetype })),
    relations: notables.relations,
    dejaAuVivier: new Set(notables.people.map((p) => p.id)),
    ...over,
  };
}

describe("V4-238 — les maisons des notables", () => {
  it("un notable noble a une maison, un héritier et une alliance quand la ville a d'autres maisons", () => {
    const calc = creerCalculFamilial(GRAINE, { population: 5000, nobles: new Set(["n1", "n2", "n3"]), ages: new Map([["n1", 50], ["n2", 45], ["n3", 30]]) });
    const { maisons, unions } = maisonsDeLaVille(calc, { cityId: "ville", nobles: ["n1", "n2", "n3"], relations: [] });
    expect(maisons).toHaveLength(3);
    for (const m of maisons) {
      expect(m.id).toMatch(/^house:ville:/);
      expect(m.rangs[m.chefId]).toBe(0);
      expect(m.heritierId).not.toBeNull();
      expect(m.rangs[m.heritierId!]).toBe(1);
      expect(m.alliances.length).toBeGreaterThanOrEqual(1);
      for (const a of m.alliances) {
        expect(unions.get(a.parId)).toBe(a.avecId);
        expect(maisons.some((x) => x.id === a.maisonId)).toBe(true);
      }
    }
  });

  it("l'alliance vaut un mariage dans le foyer des deux époux", () => {
    const base = { population: 5000, nobles: new Set(["n1", "n2"]) };
    const { maisons, unions } = maisonsDeLaVille(creerCalculFamilial(GRAINE, base), { cityId: "ville", nobles: ["n1", "n2"], relations: [] });
    const a = maisons[0]!.alliances[0]!;
    const calc = creerCalculFamilial(GRAINE, { ...base, unions });
    expect(calc.familleDe(a.parId).proches.filter((p) => p.lien === "spouse").map((p) => p.id)).toEqual([a.avecId]);
    expect(calc.familleDe(a.avecId).proches.filter((p) => p.lien === "spouse").map((p) => p.id)).toEqual([a.parId]);
  });

  it("une maison seule s'allie à une voisine ; des nobles parents partagent une maison", () => {
    const calc = creerCalculFamilial(GRAINE, { population: 5000, nobles: new Set(["n1", "n2", "v1"]) });
    const { maisons } = maisonsDeLaVille(calc, {
      cityId: "ville",
      nobles: ["n1", "n2"],
      relations: [{ from: "n1", type: "sibling_of", to: "n2" }],
      voisines: [{ id: "house:voisine:0", chefId: "v1" }],
    });
    expect(maisons).toHaveLength(1);
    expect(maisons[0]!.rangs.n2).toBeGreaterThan(0);
    expect(maisons[0]!.alliances[0]?.maisonId).toBe("house:voisine:0");
  });

  it("se raccorde aux lignées de l'histoire quand elles existent", () => {
    const calc = creerCalculFamilial(GRAINE, { population: 5000 });
    const connues = new Map([["heritier-dechu", { id: "orsel", name: "Orsel" }]]);
    const { maisons } = maisonsDeLaVille(calc, { cityId: "ville", nobles: ["a", "heritier-dechu"], relations: [], lignees: [{ id: "vanth", name: "Vanth" }], connues });
    expect(maisons.find((m) => m.chefId === "a")).toMatchObject({ id: "vanth", name: "Vanth" });
    expect(maisons.find((m) => m.chefId === "heritier-dechu")).toMatchObject({ id: "orsel", name: "Orsel" });
  });

  it("un membre déshérité n'hérite pas", () => {
    const calc = creerCalculFamilial(GRAINE, { population: 5000, nobles: new Set(Array.from({ length: 400 }, (_, i) => `d${i}`)) });
    let vu = 0;
    for (let i = 0; i < 400; i++) {
      const f = calc.familleDe(`d${i}`);
      const s = f.secrets.find((x) => x.kind === "branche_desheritee");
      if (!s || s.kind !== "branche_desheritee") continue;
      vu++;
      expect(heritierDe(f)).not.toBe(s.membreId);
    }
    expect(vu).toBeGreaterThan(0);
  });
});

describe("V4-238 — les liens de famille du vivier", () => {
  it("donnent des relations de famille, des proches qui ne tiennent un rôle que par un lien, des mineurs", () => {
    const out = liensDeFamille(entreeDeLaVille());
    expect(out.relations.length).toBeGreaterThan(30);
    expect(out.people.length).toBeGreaterThan(10);
    for (const p of out.people) {
      expect(p.id.startsWith("kin:")).toBe(true);
      expect(p.familyOnly).toBe(true);
      expect(out.mineurs.has(p.id)).toBe(false);
      expect(out.morts.has(p.id)).toBe(false);
    }
    expect(out.mineurs.size).toBeGreaterThan(0);
    // Chaque noble est d'une maison.
    for (const n of notablesOfCity(VILLE, "ville").people.filter((p) => p.archetype === "noble")) expect(out.maisons[n.id]).toBeDefined();
  });

  it("sont les mêmes à chaque calcul, et les mineurs grandissent avec les semaines", () => {
    // `calcul` porte des fonctions : on compare ce qu'il répond, et tout le reste tel quel.
    const [a, b] = [liensDeFamille(entreeDeLaVille()), liensDeFamille(entreeDeLaVille())];
    expect({ ...a, calcul: null }).toEqual({ ...b, calcul: null });
    for (const p of a.people) expect(a.calcul.familleDe(p.id)).toEqual(b.calcul.familleDe(p.id));
    const tard = liensDeFamille(entreeDeLaVille({ semaine: 52 * 20 }));
    expect(tard.mineurs.size).toBeLessThan(liensDeFamille(entreeDeLaVille()).mineurs.size);
  });

  it("n'envoient aucun secret de famille dans le vivier", () => {
    const out = liensDeFamille(entreeDeLaVille());
    const texte = JSON.stringify({ people: out.people, relations: out.relations, maisons: out.maisons });
    expect(texte).not.toContain("hidden_");
    expect(texte).not.toContain("secret");
  });

  it("un proche porte le tort de sa victime", () => {
    const out = liensDeFamille(entreeDeLaVille());
    const victime = notablesOfCity(VILLE, "ville").people[0]!.id;
    const tort: Wrong = { id: "wrong:0:v:death", kind: "death", gravity: "marquant", week: 0, siteId: "ville", victimId: victime, authorId: "notable:ville:4", knownBy: [], cause: { kind: "intrigue", id: "i" }, rank: 0, status: "live", answers: [] };
    const porteurs = porteursDuTort(tort, { relations: out.relations, morts: new Set([victime]), mineurs: out.mineurs }, 1);
    expect(porteurs.some((p) => p.id.startsWith(`kin:${victime}:`))).toBe(true);
  });

  it("le vivier d'une ville de 5 000 habitants et ses liens se calculent sous 20 ms, sans rien matérialiser", () => {
    const entree = entreeDeLaVille();
    liensDeFamille(entree);
    const t0 = performance.now();
    const out = liensDeFamille(entree);
    expect(performance.now() - t0).toBeLessThan(20);

    const notables = notablesOfCity(VILLE, "ville");
    const vide: CastPool = { siteId: "ville", regime: {}, people: [], relations: [] };
    const pool = withNotables(vide, { people: [...notables.people, ...out.people], relations: [...notables.relations, ...out.relations] }, new Map());
    // Personne n'entre en jeu : aucune page.
    expect(aDonnerUnePage([], new Map()).size).toBe(0);
    // Huit semaines de rattrapage : seuls ceux qu'une intrigue distribue sont à matérialiser.
    const rattrape = catchUpCity({ pool, population: 5000, intrigues: [], density: "ordinary", destiny: "anonymous", gameSeed: GRAINE, lastWeek: null, toWeek: 10 });
    const roles = rattrape.changed.flatMap((c) => Object.values(c.state.roles));
    const aMaterialiser = aDonnerUnePage(roles, new Map());
    expect(aMaterialiser.size).toBeLessThanOrEqual(roles.length);
    expect([...aMaterialiser].every((id) => roles.includes(id))).toBe(true);
    expect([...aMaterialiser].filter((id) => id.startsWith("kin:")).length).toBeLessThan(out.people.length);
  });

  it("un proche ne tient pas un rôle sans lien, mais un rôle qui demande un lien le trouve", () => {
    const sansLien: IntrigueTemplate = { ...INTRIGUE_TEMPLATES[0]!, siteConditions: [], key: "t-sans", roles: [{ key: "a", kind: "instigator", label: "A", conditions: [], optional: false, playerEligible: false }] };
    const pool: CastPool = { siteId: "ville", regime: {}, people: [{ id: "kin:x:child:0", siteId: "ville", motive: null, archetype: null, poles: {}, isPlayer: false, familyOnly: true }], relations: [] };
    expect(castIntrigue(sansLien, pool, 1, { playerMayTakeRoles: false })).toBeNull();
    const avecLien: IntrigueTemplate = {
      ...sansLien,
      key: "t-avec",
      roles: [
        { key: "a", kind: "instigator", label: "A", conditions: [], optional: false, playerEligible: false },
        { key: "b", kind: "victim", label: "B", conditions: [{ kind: "relation", types: ["parent_of"], to: "a", direction: "in" }], optional: false, playerEligible: false },
      ],
    };
    const pool2: CastPool = { ...pool, people: [...pool.people, { id: "x", siteId: "ville", motive: null, archetype: null, poles: {}, isPlayer: false }], relations: [{ from: "x", type: "parent_of", to: "kin:x:child:0" }] };
    expect(castIntrigue(avecLien, pool2, 1, { playerMayTakeRoles: false })?.roles).toEqual({ a: "x", b: "kin:x:child:0" });
  });
});

describe("V4-238 — les victimes des événements de la ville", () => {
  it("un cambriolage écrit un vol dont la victime et l'auteur sont des habitants tirés à graine fixe", () => {
    const semaines = Array.from({ length: 12 }, (_, w) => ({ week: w, regime: { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 60, corruption: 0 } }));
    const torts = tortsDesCrimesDeLaVille(villeDEvenements(VILLE), "ville", semaines);
    expect(torts.length).toBeGreaterThan(0);
    expect(tortsDesCrimesDeLaVille(villeDEvenements(VILLE), "ville", semaines)).toEqual(torts);
    for (const t of torts) {
      expect(t.kind).toBe("theft");
      expect(t.cause.kind).toBe("city_event");
      expect(t.victimId).toMatch(/^habitant:ville:/);
      expect(t.authorId).toMatch(/^habitant:ville:/);
      expect(t.knownBy).toEqual([]);
    }
    // La victime a une famille qui porte son tort ; victime et auteur entrent au vivier, par le lien seulement.
    const gens = habitantsDesTorts(GRAINE, "ville", torts, new Set());
    expect(gens.every((g) => g.familyOnly)).toBe(true);
    const liens = liensDeFamille({ graine: GRAINE, cityId: "ville", population: 5000, semaine: 12, ancres: gens.map((g) => ({ id: g.id })), relations: [], dejaAuVivier: new Set(gens.map((g) => g.id)) });
    const porteurs = porteursDuTort(torts[0]!, { relations: liens.relations, mineurs: liens.mineurs, morts: liens.morts }, 12);
    expect(porteurs[0]!.id).toBe(torts[0]!.victimId);
  });
});

describe("V5-83 — la relation qui s'écrit quand un enfant reçoit sa page", () => {
  it("une adoption s'écrit comme telle", () => {
    expect(relationDuProche("mere", "enfant", "child")).toEqual({ from: "mere", type: "parent_of", to: "enfant" });
    expect(relationDuProche("mere", "enfant", "child", true)).toEqual({ from: "enfant", type: "adopted_by", to: "mere" });
  });
});

describe("V4-238 — le nom de page d'un proche", () => {
  it("dit le lien par le nom public de l'ancre, et cite un libellé de notable", () => {
    expect(libelleDuProche("child", "Mira Valois")).toBe("enfant de Mira Valois");
    expect(libelleDuProche("sibling", "noble, d'âge mûr")).toBe("membre de la fratrie de « noble, d'âge mûr »");
    expect(libelleDuProche("spouse", null)).toBe("conjoint·e de quelqu'un de la ville");
  });

  it("le personnage joué a sa famille comme tout le monde, et ses liens écrits l'emportent", () => {
    const pj = "pj-1";
    const libre = liensDeFamille({ graine: GRAINE, cityId: "ville", population: 5000, semaine: 0, ancres: [{ id: pj }], relations: [], dejaAuVivier: new Set([pj]) });
    expect(libre.relations.some((r) => r.from === pj || r.to === pj)).toBe(true);
    const ecrit = liensDeFamille({ graine: GRAINE, cityId: "ville", population: 5000, semaine: 0, ancres: [{ id: pj }], relations: [{ from: "mere-ecrite", type: "parent_of", to: pj }, { from: "pere-ecrit", type: "parent_of", to: pj }], dejaAuVivier: new Set([pj]) });
    expect(libre.relations.some((r) => r.from.startsWith(`kin:${pj}:parent:`))).toBe(true);
    expect(ecrit.relations.some((r) => r.from.startsWith(`kin:${pj}:parent:`))).toBe(false);
  });
});

describe("V4-238 — les proches dont un présent peut parler", () => {
  it("sont ceux du vivier des intrigues, nommés du nom du présent", () => {
    const notables = notablesOfCity(VILLE, "ville");
    const pages = new Map([["notable:ville:0", "page-0"]]);
    const sw = (id: string) => pages.get(id) ?? id;
    // Le vivier : le notable devenu page est une page du wiki, avec son archétype.
    const vivier = liensDeFamille({
      graine: GRAINE,
      cityId: "ville",
      population: VILLE.population,
      semaine: 0,
      ancres: notables.people.map((n) => ({ id: sw(n.id), label: n.label, archetype: n.archetype })),
      relations: notables.relations.map((r) => ({ from: sw(r.from), type: r.type, to: sw(r.to) })),
      dejaAuVivier: new Set(),
      pages,
    });
    const scene = prochesDesPresents({
      graine: GRAINE,
      cityId: "ville",
      population: VILLE.population,
      semaine: 0,
      notables: notables.people,
      pages,
      relations: [],
      relationsDesNotables: notables.relations,
      presents: [{ id: "page-0", nom: "Mira Valois" }],
    });
    const dits = scene.get("page-0") ?? [];
    expect(dits.length).toBeGreaterThan(0);
    expect(dits.map((k) => k.id).sort()).toEqual(vivier.people.filter((k) => k.ancreId === "page-0").map((k) => k.id).sort());
    for (const k of dits) expect(k.label).toMatch(/ de Mira Valois$/);
  });
});

describe("les usages des unions (V4-49)", () => {
  const present = { stability: null, famine: null, epidemic: null, refugees: 0, war: null, mores: [0, 0, 0, 0, 0, 0] as [number, number, number, number, number, number] };
  const avec = (intimates: [number, number, number, number]): SettlementBlockData => ({ ...VILLE, history_present: { ...present, intimates } });
  const ancres = Array.from({ length: 200 }, (_, i) => ({ id: `n${i}`, archetype: "artisan" }));
  const maries = (ville?: SettlementBlockData) => {
    const r = liensDeFamille(entreeDeLaVille({ ancres, relations: [], dejaAuVivier: new Set(), ages: new Map(ancres.map((a) => [a.id, 40])), ...(ville ? { ville } : {}) }));
    return new Set(r.people.filter((p) => p.lien === "spouse" && p.ancreId).map((p) => p.ancreId!));
  };

  it("a un conjoint qui est mariée d'après les usages, et moins souvent là où les unions sont libres", () => {
    const [stricte, libre] = [avec([-8, -8, -8, -8]), avec([9, 9, 8, 8])];
    expect(maries(stricte).size).toBeGreaterThan(1.3 * maries(libre).size);
    const enNoces = maries(libre);
    for (const { id } of ancres) {
      const s = situationIntimeDe({ seed: graineDeLaCondition(libre, id), age: 40, adulte: 18, archetype: "artisan", penchants: penchantsOf(id, null, []) }, libre)!;
      if (s.etat !== "widowed") expect(enNoces.has(id), id).toBe(s.etat === "married");
    }
  });

  it("sans usages connus, aucune famille ne change", () => {
    expect(maries({ ...VILLE, history_present: present })).toEqual(maries());
  });
});
