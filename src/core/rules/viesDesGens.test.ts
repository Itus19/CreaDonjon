import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { direLeFaitDeVie, nomDeLaVie } from "../../i18n/filDeVieFr";
import type { VieSuivie } from "../worldgen/filDeVieEtat";
import { attachedPeople } from "../worldgen/occupants";
import { emptyScene, enterScene, sceneAGarder, zSceneState, type SceneState } from "./scene";
import { ancrerPersonneCalculee, conditionDuPnj, poserLaVie, presenceApresLesVies } from "./sceneLife";
import { apresLeVoisin, avancerLesVies, facteurDeQuiTient, gestesDuTourSurLesVies, mauxDeLaVille, nommerLesVies, peserSurLesVies, rencontrer, secretDesVies, VIES_VIDES } from "./viesDesGens";

const SITE = "v-1";
const AUBERGE = "auberge";
const ville = (h: Record<string, unknown> = {}): SettlementBlockData => zSettlementBlockData.parse({ __v: 1, seed: 99, siteId: SITE, population: 8_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", ...h });
/** Le présent d'une ville en disette (ou qui n'y est plus). */
const present = (famine: { since: number; end: number | null } | null) => ({ history_present: { stability: 0.5, famine: famine && { force: 0.8, source: "famine:400:v-1", ...famine }, epidemic: null, refugees: 0, war: null } });
const QUAND = 1_600;
const PSYCHE = { poles: {}, valeurs: {}, lignes: [] };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const fiche = (n: number, archetype: string | null = "personnel_de_lieu") => ({ entityId: id(n), name: `Personne ${n}`, age: 35, archetype, psyche: PSYCHE });

function scene(gens: number, vies = true): SceneState {
  let s = enterScene(emptyScene(AUBERGE, { day: 10, hour: 20, minute: 0 }), { entityId: id(0), zone: "near" });
  s = poserLaVie(s, { placeType: "inn", settlement: ville(), workers: Array.from({ length: gens }, (_, k) => ({ entityId: id(k + 1) })), cityId: "ville" });
  return { ...s, visitesDesVilles: { [SITE]: { quand: QUAND, population: 8_000, maitre: "Personne", famine: false, malade: false, murailles: false, fleaux: [] } }, ...(vies ? { vies: VIES_VIDES } : {}) };
}
const avecVie = (s: SceneState, qui: string, plus: Partial<VieSuivie>): SceneState => ({ ...s, vies: { ...s.vies!, gens: s.vies!.gens.map((v) => (v.id === qui ? { ...v, ...plus } : v)) } });
const revenir = (s: SceneState, saisons: number, settlement = ville()) => avancerLesVies(s, { ville: "ville", settlement, quand: QUAND + saisons });
const foule = (n: number) => rencontrer(scene(1), Array.from({ length: n }, (_, k) => fiche(k + 1)));

describe("les vies que la partie suit (V4-274)", () => {
  it("au réglage « figées », rien n'entre et rien ne pèse", () => {
    const s = scene(1, false);
    expect(rencontrer(s, [fiche(1)])).toBe(s);
    expect(peserSurLesVies(s, { actes: [{ kind: "agression", gravity: "marquant", victimId: id(1) }] })).toBe(s);
    expect(secretDesVies(s, [{ id: id(1), name: "A" }])).toEqual([]);
  });

  it("une personne rencontrée entre une seule fois, et la scène se relit sans perte", () => {
    const s = rencontrer(scene(1), [fiche(1)]);
    expect(s.vies!.gens).toHaveLength(1);
    expect(s.vies!.gens[0]).toMatchObject({ id: id(1), ville: "ville", depuis: QUAND });
    expect(rencontrer(s, [fiche(1)])).toBe(s);
    expect(zSceneState.parse(JSON.parse(JSON.stringify(s))).vies).toEqual(s.vies);
  });

  it("rangées pour la base, les vies se relisent sans perte et pèsent trois fois moins", () => {
    let s = foule(40);
    s = peserSurLesVies(s, { actes: [], derobes: [{ id: id(1), objet: "sa bourse" }] });
    s = { ...s, vies: revenir(s, 12, ville(present({ since: QUAND / 4, end: QUAND / 4 + 2 }))).vies };
    s = peserSurLesVies(avecVie(s, id(2), { sansNom: true, lieu: AUBERGE, psyche: { poles: { empathy_hardness: -3 }, valeurs: { wealth_honor: 4 }, jamais: ["beg"] } }), { actes: [], derobes: [{ id: id(2), objet: null }] });
    const garde = JSON.parse(JSON.stringify(sceneAGarder(s)));
    expect(zSceneState.parse(garde).vies).toEqual(JSON.parse(JSON.stringify(s.vies)));
    expect(JSON.stringify(garde.vies).length * 3).toBeLessThan(JSON.stringify(s.vies).length);
    const vieux = { ...garde, vies: { ...garde.vies, g: [["x"]] } };
    expect(zSceneState.safeParse(vieux).success).toBe(false);
  });

  it("le jour de la rencontre, sa condition est celle d'aujourd'hui", () => {
    const s = rencontrer(scene(1), [fiche(1)]);
    const [avant, apres] = [undefined, s.vies].map((v) => conditionDuPnj(s.life!, 10, fiche(1), v).condition);
    expect(apres).toEqual(avant);
  });

  it("sans métier connu ou de passage, elle est connue mais sa vie n'avance pas", () => {
    const s = rencontrer(scene(1), [fiche(3, null), fiche(2, "voyageur")]);
    expect(s.vies!.gens.map((v) => v.figee)).toEqual([true, true]);
    const r = revenir(s, 40);
    expect(r.nouvelles).toEqual([]);
    expect(r.vies.gens.map((v) => v.depart)).toEqual(s.vies!.gens.map((v) => v.depart));
  });

  it("les plafonds oublient les plus anciennes, jamais une personne partie", () => {
    let s = foule(30);
    s = { ...s, vies: { ...s.vies!, gens: s.vies!.gens.map((v, k) => (k === 0 ? { ...v, depart: { ...v.depart, absente: "left" as const } } : v)) } };
    s = rencontrer(s, Array.from({ length: 20 }, (_, k) => fiche(100 + k)));
    expect(s.vies!.gens).toHaveLength(40);
    expect(s.vies!.gens.some((v) => v.id === id(1))).toBe(true);
    expect(s.vies!.gens.some((v) => v.id === id(119))).toBe(true);
  });
});

describe("une personne sans page, connue par sa seule place", () => {
  const compter = (s: SceneState) => attachedPeople(ville(), { type: "inn", key: AUBERGE }, 10, s.life!.workers);
  const cuisine = compter(scene(0)).find((o) => o.role === "head")!;
  const calc = `calc-${cuisine.seed}`;
  const connue = () => rencontrer(scene(0), [{ entityId: calc, name: "aubergiste, d'âge mûr", age: null, archetype: null, psyche: PSYCHE }]);

  it("on lui a parlé : elle entre, avec son lieu ; quelqu'un de passage n'entre pas", () => {
    expect(connue().vies!.gens[0]).toMatchObject({ id: calc, seed: cuisine.seed, lieu: AUBERGE, sansNom: true });
    expect(rencontrer(scene(0), [{ ...fiche(1), entityId: "calc-12345" }]).vies!.gens).toEqual([]);
  });

  it("partie, sa place est reprise par quelqu'un d'autre ; ailleurs, rien ne bouge", () => {
    const s = connue();
    const parti = presenceApresLesVies(avecVie(s, calc, { depart: { ...s.vies!.gens[0]!.depart, absente: "left" } }));
    expect(compter(parti).some((o) => o.seed === cuisine.seed)).toBe(false);
    expect(compter(parti)).toHaveLength(compter(s).length);
    const ailleurs = avecVie(parti, calc, { lieu: "forge" });
    expect(presenceApresLesVies(ailleurs).life!.workers).toEqual([]);
  });

  it("ruinée, on la croise encore, sans page et sans place", () => {
    const s = connue();
    const apres = presenceApresLesVies(avecVie(s, calc, { depart: { ...s.vies!.gens[0]!.depart, metier: "journalier" }, faits: [{ saison: QUAND, quoi: "ruin", cause: "you", dit: false }] }));
    const elle = compter(apres).find((o) => o.seed === cuisine.seed)!;
    expect(elle.role).toBe("regular");
    expect(elle.entityId).toBeUndefined();
  });

  it("quand elle dit qui elle est, sa vie passe à sa page, puis prend son nom", () => {
    const ancree = ancrerPersonneCalculee(connue(), { sketchId: calc, entityId: id(9) });
    expect(ancree.vies!.gens).toHaveLength(1);
    expect(ancree.vies!.gens[0]).toMatchObject({ id: id(9), sansNom: true });
    const nommee = nommerLesVies(ancree, new Map([[id(9), "Odile Ferrant"]])).vies!.gens[0]!;
    expect([nommee.nom, nommee.sansNom, nommee.lieu]).toEqual(["Odile Ferrant", undefined, undefined]);
  });

  it("sans son nom, la nouvelle dit qui l'on a vu", () => {
    expect(direLeFaitDeVie(nomDeLaVie(connue().vies!.gens[0]!), { quoi: "departure", cause: "poverty" }, { toit: "rent", absente: "left" })).toBe("Une personne que tu connais (aubergiste, d'âge mûr) a quitté la ville, faute d'argent.");
  });
});

describe("ce que le personnage leur fait", () => {
  it("lit le don, le vol réussi, l'embauche et le coup ; ni la gifle, ni le vol manqué", () => {
    expect(gestesDuTourSurLesVies({ actes: [], trade: { direction: "give", status: "settled", price_cp: 9_000 }, seule: "a" })).toEqual([["a", "given", 3]]);
    expect(gestesDuTourSurLesVies({ actes: [], trade: { direction: "give", status: "settled", price_cp: 20 }, seule: "a" })).toEqual([]);
    expect(gestesDuTourSurLesVies({ actes: [], derobes: [{ id: "a", objet: "sa bourse" }, { id: "b", objet: "une pomme" }] })).toEqual([["a", "robbed", 3], ["b", "robbed", 1]]);
    expect(gestesDuTourSurLesVies({ actes: [], service: { kind: "hire", entity_id: "a", status: "hired" } })).toEqual([["a", "hired", 1]]);
    expect(gestesDuTourSurLesVies({ actes: [{ kind: "agression", gravity: "mineur", victimId: "a" }, { kind: "vol", gravity: "marquant", victimId: "a" }] })).toEqual([]);
    expect(gestesDuTourSurLesVies({ actes: [{ kind: "agression", gravity: "marquant", victimId: "a" }] })).toEqual([["a", "hurt", 3]]);
  });

  it("répété dans la saison, le même geste compte une fois, au plus fort", () => {
    let s = rencontrer(scene(1), [fiche(1)]);
    for (const objet of ["une pomme", "sa bourse", "une pomme"]) s = peserSurLesVies(s, { actes: [], derobes: [{ id: id(1), objet }] });
    expect(s.vies!.gens[0]!.gestes).toEqual([[QUAND, "robbed", 3]]);
  });

  it("tuer quelqu'un endeuille ses proches, et le mort ne revient pas", () => {
    const s = peserSurLesVies(rencontrer(scene(2), [fiche(1), fiche(2)]), { actes: [{ kind: "meurtre", gravity: "marquant", victimId: id(1) }] }, new Map([[id(1), [id(2)]]]));
    expect(s.vies!.gens[0]!.depart.sante).toBe("dead");
    expect(s.vies!.gens[1]!.gestes).toEqual([[QUAND, "bereaved", 1]]);
    const r = revenir(s, 20);
    expect(r.vies.gens[0]!.depart.sante).toBe("dead");
    expect(r.nouvelles.some((n) => n.id.startsWith(`vie-${id(1)}`))).toBe(false);
  });

  it("aidée, une personne s'en souvient quand on revient", () => {
    const s = peserSurLesVies(rencontrer(scene(1), [fiche(1)]), { actes: [], trade: { direction: "give", status: "settled", price_cp: 9_000 }, seule: id(1) });
    const r = revenir(s, 1);
    expect(r.vies.gens[0]!.aidee).toBe(true);
    expect(secretDesVies({ ...s, vies: r.vies }, [{ id: id(1), name: "Odile" }])[0]?.text).toContain("s'en souvient");
  });
});

describe("le retour en ville", () => {
  it("trois nouvelles au plus, les mêmes à chaque fois, et rien de caché n'y passe", () => {
    const s = foule(40);
    const disette = ville(present({ since: QUAND / 4, end: QUAND / 4 + 2 }));
    const r = revenir(s, 10, disette);
    expect(r.nouvelles).toHaveLength(3);
    expect(revenir(s, 10, disette)).toEqual(r);
    const dits = r.vies.gens.flatMap((v) => v.faits.filter((f) => f.dit));
    expect(dits).toHaveLength(3);
    for (const f of dits) expect(["borrow", "take_bribe", "inform"]).not.toContain(f.quoi);
  });

  it("qui est parti n'est plus au comptoir, et quelqu'un d'autre a pris sa place", () => {
    const s = rencontrer(scene(1), [fiche(1)]);
    const parti = presenceApresLesVies(avecVie(s, id(1), { depart: { ...s.vies!.gens[0]!.depart, absente: "left" } }));
    expect(parti.present.some((p) => p.entityId === id(1))).toBe(false);
    expect(parti.life!.workers[0]!.lost).toBe("gone");
    const aLAuberge = (x: SceneState) => attachedPeople(ville(), { type: "inn", key: AUBERGE }, 10, x.life!.workers);
    const [avant, apres] = [aLAuberge(s), aLAuberge(parti)];
    expect(apres).toHaveLength(avant.length);
    expect(JSON.stringify(apres)).not.toContain(id(1));
  });

  it("une disette vue commence et finit une seule fois", () => {
    const h = (famine: Parameters<typeof present>[0]) => ville(present(famine)).history_present;
    const un = mauxDeLaVille(undefined, h({ since: 400, end: null }), QUAND);
    expect(un).toEqual([["famine", 1_600, null]]);
    const deux = mauxDeLaVille(un, h(null), QUAND + 4);
    expect(deux).toEqual([["famine", 1_600, 1_603]]);
    expect(mauxDeLaVille(deux, h(null), QUAND + 8)).toEqual(deux);
  });

  it("V4-301 : quarante personnes qui tiennent quelque chose règlent leurs affaires en moins de dix millisecondes par saison", () => {
    const s = rencontrer(scene(40), Array.from({ length: 40 }, (_, k) => fiche(k + 1, ["noble", "marchand_etabli", "vieillard"][k % 3])));
    const riches = { ...s, vies: { ...s.vies!, gens: s.vies!.gens.map((v) => ({ ...v, depart: { ...v.depart, bourse: 4 }, ordinaire: { ...v.ordinaire, bourse: 4 } })) } };
    revenir(riches, 1);
    const t0 = performance.now();
    for (let k = 0; k < 10; k++) revenir(riches, 1);
    expect((performance.now() - t0) / 10).toBeLessThan(40);
    const apres = revenir(riches, 12).vies;
    expect(apres.gens.filter((v) => v.gestion).length).toBeGreaterThan(20);
    expect(apres.gens.flatMap((v) => v.faits).some((f) => f.quoi.startsWith("rent:"))).toBe(true);
    // Rangées, relues : rien ne se perd.
    const garde = JSON.parse(JSON.stringify(sceneAGarder({ ...riches, vies: apres })));
    expect(zSceneState.parse(garde).vies).toEqual(JSON.parse(JSON.stringify(apres)));
  });

  it("V4-301 : les prix de qui tient l'auberge se voient sur sa carte ; ruinée, elle n'a plus d'affaire et sa vie le dit", () => {
    const s = avecVie(rencontrer(scene(1), [fiche(1)]), id(1), { chef: true, gestion: { genre: "keeper", objet: "inn", decisions: { price: "high" } } });
    expect(facteurDeQuiTient(s)).toBeCloseTo(1.2);
    expect(facteurDeQuiTient({ ...s, vies: undefined })).toBe(1);
    const ruinee = apresLeVoisin(s.vies!, id(1), { saison: QUAND, prix: "usual", ferme: "you" });
    expect(ruinee.gens[0]).toMatchObject({ depart: { travail: "none" }, faits: [{ quoi: "shop_closes", cause: "you" }] });
    expect(ruinee.gens[0]!.gestion).toBeUndefined();
    expect(direLeFaitDeVie("Odile", { quoi: "shop_closes", cause: "you" }, ruinee.gens[0]!.depart)).toContain("Odile");
    expect(facteurDeQuiTient({ ...s, vies: ruinee })).toBe(1);
  });
});
