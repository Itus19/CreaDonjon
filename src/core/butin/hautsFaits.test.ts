import { describe, expect, it } from "vitest";
import { nomPropreConnu } from "../plume/nomDObjet";
import { ligneVueParLeJoueur } from "../rules/identification";
import type { InventoryItem } from "../schemas/blocks/inventory";
import { anneesDePort, aUnNomPropre, CHANCE_D_EVEIL, EVEILS_MAX, FAITS_MAX, HAUTS_FAITS, objetsConvoites, objetTemoin, POIDS_D_UN_EVEIL, sacDUneFigure, vivreUnHautFait, type FaitVecu } from "./hautsFaits";
import { poidsDe } from "./proprietes";
import { capaciteEmployee, liensDe } from "./rarete";
import { zObjetFait, type ObjetFait } from "./recette";
import { TABLES_DU_BUTIN } from "./tables";

const objet = (made: Partial<ObjetFait> = {}, plus: Partial<InventoryItem> = {}, key = "longsword"): InventoryItem =>
  ({ id: "l1", qty: 1, equipped: true, ref: { kind: "rule", key }, made: { material: "iron", craft: "common", seed: 7, ...made }, ...plus }) as InventoryItem;
const TUE: FaitVecu = { kind: "slew", year: 1203, ref: "Morvak", creature: "dragon" };
const VECU = { langue: null, chance: 0, vecu: true };

describe("un objet garde ses hauts faits (V4-410)", () => {
  it("l'arme qui tue une créature nommée s'en souvient et reçoit un nom, qu'on connaît aussitôt", () => {
    const r = vivreUnHautFait(objet(), TUE, VECU)!;
    expect(r.made.deeds).toEqual([{ year: 1203, kind: "slew", ref: "Morvak", lived: true }]);
    expect(r.nomme).toBeTruthy();
    expect(nomPropreConnu(r.made)).toBe(r.nomme);
    expect(zObjetFait.safeParse(r.made).success).toBe(true);
    expect(vivreUnHautFait(objet(), TUE, VECU)).toEqual(r);
  });

  it("le même fait ne s'écrit qu'une fois, et un nom ne change plus", () => {
    const un = vivreUnHautFait(objet(), TUE, VECU)!;
    expect(vivreUnHautFait(objet(un.made), { ...TUE, year: 1204 }, VECU)).toBeNull();
    const deux = vivreUnHautFait(objet(un.made), { ...TUE, ref: "Ysolde" }, VECU)!;
    expect(deux.nomme).toBeNull();
    expect(deux.made.name).toBe(un.made.name);
  });

  it("douze faits au plus : le premier et les derniers", () => {
    let made = objet().made!;
    for (let i = 0; i < 20; i++) made = vivreUnHautFait(objet(made), { ...TUE, ref: `n${i}` }, VECU)!.made;
    expect(made.deeds).toHaveLength(FAITS_MAX);
    expect(made.deeds!.map((d) => d.ref)).toEqual(["n0", ...Array.from({ length: 11 }, (_, i) => `n${i + 9}`)]);
  });

  it("une ligne ordinaire n'a pas d'histoire", () => {
    expect(vivreUnHautFait({ id: "x", qty: 1, ref: { kind: "rule", key: "longsword" } } as InventoryItem, TUE, VECU)).toBeNull();
  });

  it("sur mille hauts faits, les éveils restent sous la chance réglée", () => {
    const part = (chance: number) => Array.from({ length: 1000 }, (_, i) => vivreUnHautFait(objet({ seed: i * 7919 + 13 }), TUE, { ...VECU, chance })).filter((r) => r!.eveil).length;
    expect(part(CHANCE_D_EVEIL.none)).toBe(0);
    const rares = part(CHANCE_D_EVEIL.rare);
    expect(rares).toBeGreaterThan(5);
    expect(rares).toBeLessThan(60);
    expect(part(CHANCE_D_EVEIL.common)).toBeGreaterThan(2 * rares);
  });

  it("tout éveil est une propriété du fonds, légère, hors capacité, qui ne demande pas de lien de plus", () => {
    let vus = 0;
    for (const kind of HAUTS_FAITS)
      for (const key of ["longsword", "chain-mail", "shield", "amulet", "longbow", "robe"])
        for (const creature of ["dragon", "undead", null])
          for (let i = 0; i < 8; i++) {
            const avant = objet({ seed: i }, {}, key);
            const { eveil, made } = vivreUnHautFait(avant, { kind, year: 3, creature }, { ...VECU, chance: 1000 })!;
            if (!eveil) continue;
            vus++;
            const fiche = TABLES_DU_BUTIN.proprietes.get(eveil.key);
            expect(fiche, eveil.key).toBeDefined();
            expect(poidsDe(fiche!, eveil.set)).toBeLessThanOrEqual(POIDS_D_UN_EVEIL);
            expect(eveil).toMatchObject({ awakened: true, known: true });
            expect(capaciteEmployee(made, key)).toBe(0);
            expect(liensDe(made)).toBe(0);
          }
    expect(vus).toBeGreaterThan(700);
  });

  it("chaque fait éveille quelque chose sur une arme et sur une armure, et les clés citées existent", () => {
    for (const kind of HAUTS_FAITS) for (const key of ["longsword", "chain-mail"]) expect(vivreUnHautFait(objet({}, {}, key), { kind, year: 1 }, { ...VECU, chance: 1000 })!.eveil, `${kind} ${key}`).not.toBeNull();
  });

  it("deux éveils au plus", () => {
    let made = objet().made!;
    for (let i = 0; i < 10; i++) made = vivreUnHautFait(objet(made), { ...TUE, ref: `n${i}` }, { ...VECU, chance: 1000 })!.made;
    expect(made.props!.filter((p) => p.awakened).length).toBeLessThanOrEqual(EVEILS_MAX);
    expect(made.props!.length).toBeGreaterThan(0);
  });
});

describe("ce qu'on en voit (règle 5)", () => {
  it("ce qu'on a vécu se voit ; ce qui précède attend qu'on lise l'inscription", () => {
    const vieux = objet({ origin: "town:v@900", name: "Ancien", deeds: [{ year: 950, kind: "borne", ref: "Reine Ode" }] });
    const { made } = vivreUnHautFait(vieux, TUE, VECU)!;
    const vue = ligneVueParLeJoueur(objet(made), new Map()).made!;
    expect(vue.deeds).toEqual([{ year: 1203, kind: "slew", ref: "Morvak", lived: true }]);
    expect(vue.read).toBe(false);
    expect(JSON.stringify(vue)).not.toMatch(/Ancien|Ode|town/);
    expect(ligneVueParLeJoueur(objet({ ...made, read: true }), new Map()).made!.deeds).toHaveLength(2);
  });

  it("un nom reçu dans notre main se dit, même si l'origine n'est pas lue", () => {
    const { made, nomme } = vivreUnHautFait(objet({ origin: "town:v@900" }), TUE, VECU)!;
    const vue = ligneVueParLeJoueur(objet(made), new Map()).made!;
    expect(vue).toMatchObject({ name: nomme, named: true, read: false });
    expect(vue.origin).toBeUndefined();
  });
});

describe("tuer quelqu'un, pas n'importe quoi", () => {
  it("un nom propre se reconnaît", () => {
    for (const n of ["Morvak", "Bran le Roux", "Ysolde", "Le Borgne"]) expect(aUnNomPropre(n), n).toBe(true);
    for (const n of ["Gobelin", "Gobelin 2", "Bandit", "Loup", "un garde", "Le gobelin", "Squelette", "Araignée géante"]) expect(aUnNomPropre(n), n).toBe(false);
  });
});

describe("les objets des figures de l'histoire", () => {
  const ode = { nom: "Reine Ode", annee: 940, evenement: { id: "war:938:b-3", annee: 938, texte: "Bataille du Gué." } };
  const sacs = (made: Partial<ObjetFait>) => Array.from({ length: 200 }, (_, graine) => sacDUneFigure([objet(made, { equipped: false })], ode, { langue: null, graine, chance: 0 })[0]!.made!);
  it("la moitié arrive avec ses faits et un nom, cachés tant qu'on n'a pas lu l'inscription", () => {
    const marques = sacs({}).filter((m) => m.deeds);
    expect(marques.length).toBeGreaterThan(70);
    expect(marques.length).toBeLessThan(130);
    expect(marques[0]).toMatchObject({ deeds: [{ year: 940, kind: "borne", ref: "Reine Ode" }] });
    expect(JSON.stringify(ligneVueParLeJoueur(objet(marques[0]), new Map()))).not.toContain("Ode");
  });
  it("une belle facture est ornée de l'événement qui a fait la figure", () => {
    const m = sacs({ craft: "master" }).find((x) => x.deeds)!;
    expect(m.traits).toEqual(["ornate:war:938:b-3"]);
    expect(m.deeds).toHaveLength(2);
    expect(zObjetFait.safeParse(m).success).toBe(true);
  });
});

describe("le temps passe sur un objet", () => {
  it("dix ans au même poing se comptent d'après le premier repos où on le portait", () => {
    const un = anneesDePort([objet()], 1200);
    expect(un).toMatchObject({ change: true, dix: [] });
    expect(un.lignes[0]!.made!.since).toBe(1200);
    expect(anneesDePort(un.lignes, 1209)).toMatchObject({ change: false, dix: [] });
    expect(anneesDePort(un.lignes, 1211).dix).toEqual([{ id: "l1", ans: 10 }]);
    const fait = objet({ ...un.lignes[0]!.made!, deeds: [{ year: 1211, kind: "carried", ref: "10" }] });
    expect(anneesDePort([fait], 1215).dix).toEqual([]);
    expect(anneesDePort([fait], 1220).dix).toEqual([{ id: "l1", ans: 20 }]);
  });

  it("rangé dans le sac, il recommence", () => {
    const r = anneesDePort([objet({ since: 1200 }, { equipped: false })], 1300);
    expect(r.change).toBe(true);
    expect(r.lignes[0]!.made).not.toHaveProperty("since");
  });

  it("le témoin est l'objet qui a déjà une histoire, sinon l'arme", () => {
    const [arme, armure] = [objet({}, { id: "a" }), objet({}, { id: "b" }, "chain-mail")];
    expect(objetTemoin([armure, arme])!.id).toBe("a");
    expect(objetTemoin([arme, objet({ deeds: [{ year: 1, kind: "slew" }] }, { id: "b" }, "chain-mail")])!.id).toBe("b");
    expect(objetTemoin([objet({}, { equipped: false })])).toBeNull();
  });

  it("on ne convoite que ce qui se voit et se raconte", () => {
    const connu = { name: "Ode", deeds: [{ year: 1, kind: "outlived", ref: "Bran" }] };
    expect(objetsConvoites([objet(connu)])).toEqual([{ id: "made:7", nom: "Ode", faits: 1 }]);
    expect(objetsConvoites([objet(connu, { concealed: true }), objet(connu, { equipped: false }), objet({ name: "Ode" })])).toEqual([]);
  });
});
