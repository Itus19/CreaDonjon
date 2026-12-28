import { describe, expect, it } from "vitest";
import { ajouterLesFaits, choisirLesFils, faitVuIci, filsProches, FAITS_GARDES, noterMontre, noteDuFil, retirerLeFait, zFilsDeLaScene, type ContexteDuTamis, type FaitProche, type FilMontre } from "./tamisDuPresent";

const VILLE = "ville";
const JOUR = 100;
const fait = (id: string, plus: Partial<FaitProche> = {}): FaitProche => ({ id, villeId: VILLE, jour: JOUR - 1, genre: "incendie", gravite: 0.6, sauts: 0, phrase: `Ce qui s'est passé : ${id}.`, ...plus });
const contexte = (plus: Partial<ContexteDuTamis> = {}): ContexteDuTamis => ({ jour: JOUR, lieu: "taverne", graine: 7, connus: new Set(), presents: new Set(), villesVisitees: new Set(), suivis: new Set(), entoure: true, enCombat: false, ...plus });
const choisir = (faits: FaitProche[], plus: Partial<ContexteDuTamis> = {}, montres: FilMontre[] = []) => choisirLesFils(filsProches(faits, VILLE, plus.jour ?? JOUR), contexte(plus), montres);

describe("filsProches", () => {
  it("regroupe les faits qui partagent une cause ou un sujet ; le fil porte l'identifiant du plus ancien", () => {
    const fils = filsProches(
      [
        fait("route-coupee", { jour: 98, sujets: ["menace:1"] }),
        fait("ferme-vide", { jour: 90, sujets: ["menace:1"] }),
        fait("disette", { jour: 99, causes: ["route-coupee"] }),
        fait("noces", { jour: 95 }),
      ],
      VILLE,
      JOUR
    );
    expect(fils.map((f) => [f.id, f.faits.map((x) => x.id)])).toEqual([
      ["ferme-vide", ["ferme-vide", "route-coupee", "disette"]],
      ["noces", ["noces"]],
    ]);
  });

  it("deux faits nés de la même cause absente font un seul fil", () => {
    expect(filsProches([fait("a", { causes: ["guerre"] }), fait("b", { causes: ["guerre"] })], VILLE, JOUR)).toHaveLength(1);
  });

  it("ne garde que les faits de cette ville, ni trop vieux, ni à venir", () => {
    expect(filsProches([fait("ailleurs", { villeId: "autre" }), fait("vieux", { jour: JOUR - 40 }), fait("demain", { jour: JOUR + 1 })], VILLE, JOUR)).toEqual([]);
  });
});

describe("choisirLesFils — la note", () => {
  it("un fil qui touche une personne connue passe avant un fil lointain de même gravité", () => {
    const faits = [fait("loin", { sauts: 2, ailleurs: true, id: "a-loin" }), fait("connue", { sauts: 2, ailleurs: true, personnes: ["mira"] })];
    expect(choisir(faits, { connus: new Set(["mira"]) })[0]!.id).toBe("connue");
    // Sans la connaître, seul le hasard de la graine départage.
    const notes = filsProches(faits, VILLE, JOUR).map((f) => noteDuFil(f, "rumeur", contexte(), []));
    expect(notes[0]).toBe(notes[1]);
  });

  it("une suite d'un fait du personnage passe avant un fil sans lien, à gravité égale", () => {
    expect(choisir([fait("a"), fait("sien", { deLui: true })])[0]!.id).toBe("sien");
    expect(choisir([fait("a"), fait("suivi", { sujets: ["menace:9"] })], { suivis: new Set(["menace:9"]) })[0]!.id).toBe("suivi");
  });

  it("à note égale, la graine et le jour départagent, toujours de la même façon", () => {
    const faits = ["a", "b", "c", "d", "e", "f"].map((id) => fait(id));
    const premier = (graine: number, jour = JOUR) => choisir(faits.map((f) => ({ ...f, jour: jour - 1 })), { graine, jour })[0]!.id;
    expect(premier(3)).toBe(premier(3));
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((g) => premier(g))).size).toBeGreaterThan(1);
  });

  it("les genres varient : après deux incendies, une émeute de même gravité passe devant", () => {
    const montres: FilMontre[] = [1, 2].map((i) => ({ id: `vieux-${i}`, forme: "detail", jour: JOUR - 5, genre: "incendie", lieu: "place" }));
    expect(choisir([fait("feu"), fait("emeute", { genre: "emeute" })], {}, montres)[0]!.id).toBe("emeute");
  });
});

describe("choisirLesFils — le débit", () => {
  it("un seul fil par scène, trois par jour, aucun en combat", () => {
    const faits = ["a", "b", "c", "d", "e"].map((id) => fait(id, { genre: id }));
    let montres: FilMontre[] = [];
    const vus: string[] = [];
    for (const lieu of ["taverne", "taverne", "marche", "temple", "port"]) {
      for (const f of choisir(faits, { lieu }, montres)) {
        vus.push(f.id);
        montres = noterMontre(montres, f, contexte({ lieu }));
      }
    }
    expect(vus).toHaveLength(3);
    expect(new Set(vus).size).toBe(3);
    expect(choisir(faits, { enCombat: true })).toEqual([]);
  });

  it("un jour sans rien au-dessus du plancher ne montre rien", () => {
    expect(choisir([])).toEqual([]);
    expect(choisir([fait("foire", { gravite: 0.1, sauts: 5, ailleurs: true })])).toEqual([]);
  });

  it("deux jours de suite ne montrent pas deux fois le même fil sous la même forme, même le plus fort", () => {
    const fort = [fait("fort", { deLui: true, gravite: 1 })];
    const [premier] = choisir(fort);
    const montres = noterMontre([], premier!, contexte());
    expect(choisir(fort, { jour: JOUR + 1, lieu: "marche" }, montres)).toEqual([]);
    // Sous une autre forme, il peut revenir : la personne concernée est là.
    const avecElle = [{ ...fort[0]!, aide: ["mira"], affaire: 4 }];
    expect(choisir(avecElle, { jour: JOUR + 1, lieu: "marche", presents: new Set(["mira"]) }, montres)[0]).toMatchObject({ forme: "demande" });
  });

  it("un fil ignoré trois fois n'est plus poussé ; un fait nouveau le ramène", () => {
    const fort = fait("fort", { deLui: true, gravite: 1, jour: JOUR - 20 });
    const montres: FilMontre[] = [18, 13, 8].map((avant) => ({ id: "fort", forme: "detail", jour: JOUR - avant, genre: "x", lieu: "place" }));
    expect(choisir([fort], {}, montres)).toEqual([]);
    expect(choisir([fort], {}, montres.slice(0, 1))).toHaveLength(1);
    expect(choisir([fort, fait("suite", { causes: ["fort"], deLui: true })], {}, montres)[0]).toMatchObject({ id: "fort", fait: { id: "suite" } });
  });

  it("la mémoire garde les vingt derniers", () => {
    let montres: FilMontre[] = [];
    for (let i = 0; i < 25; i++) montres = noterMontre(montres, choisir([fait(`f${i}`)])[0]!, contexte());
    expect(montres).toHaveLength(20);
    expect(montres.at(-1)!.id).toBe("f24");
  });
});

describe("choisirLesFils — les formes et la visibilité", () => {
  const forme = (f: FaitProche, plus: Partial<ContexteDuTamis> = {}) => choisir([f], plus)[0]?.forme;

  it("ici et maintenant : un événement ; une trace : un détail ; le reste : une rumeur", () => {
    expect(forme(fait("a", { jour: JOUR }))).toBe("evenement");
    expect(forme(fait("a", { trace: true }))).toBe("detail");
    expect(forme(fait("a"))).toBe("rumeur");
    expect(forme(fait("a", { sauts: 2, ailleurs: true, jour: JOUR }))).toBe("rumeur");
  });

  it("un fait caché ne sort jamais comme un événement ni comme un détail", () => {
    for (const jour of [JOUR, JOUR - 1]) expect(forme(fait("a", { jour, trace: true, cache: true }))).toBe("rumeur");
  });

  it("un fait caché sans rien à dire tout haut ne fait que demander, et seulement par une personne présente", () => {
    const secret = fait("intrigue:4", { cache: true, aide: ["mira"], affaire: 4, phrase: undefined });
    expect(choisir([secret])).toEqual([]);
    expect(choisir([secret], { presents: new Set(["mira"]), connus: new Set(["mira"]) })[0]).toMatchObject({ forme: "demande", par: "mira", fait: { id: "intrigue:4" } });
  });

  it("il faut quelqu'un autour pour rapporter une rumeur", () => {
    expect(forme(fait("a"), { entoure: false })).toBeUndefined();
    expect(forme(fait("a", { trace: true }), { entoure: false })).toBe("detail");
  });

  it("chaque fil montré renvoie à des faits donnés, et le fait à dire est l'un d'eux", () => {
    const faits = Array.from({ length: 30 }, (_, i) => fait(`f${i}`, { jour: JOUR - (i % 9), sauts: i % 5, genre: `g${i % 4}`, trace: i % 2 === 0, cache: i % 7 === 0, ...(i % 3 === 0 ? { causes: [`f${i + 1}`] } : {}) }));
    const connus = new Set(faits.map((f) => f.id));
    for (let graine = 0; graine < 20; graine++) {
      const [f] = choisir(faits, { graine });
      expect(f!.faits.length).toBeGreaterThan(0);
      expect(f!.faits.every((id) => connus.has(id))).toBe(true);
      expect(faits).toContainEqual(f!.fait);
      expect(f!.faits).toContain(f!.fait.id);
    }
  });
});

describe("la réserve de faits", () => {
  /** Une affaire en cours : un secret, sans rien qui se dise. */
  const secrete = (seed: number, gravite = 0.6) => fait(`intrigue:${seed}`, { affaire: seed, gravite, cache: true, phrase: undefined });

  it("garde un fait une fois, remplace les affaires de la ville, oublie les vieux et reste bornée", () => {
    let fils = ajouterLesFaits(undefined, { villeId: VILLE, jour: JOUR, faits: [fait("a"), secrete(1), secrete(2)] });
    fils = ajouterLesFaits(fils, { villeId: VILLE, jour: JOUR, faits: [fait("a", { jour: JOUR }), secrete(2, 0.9)] });
    expect(fils.faits.map((f) => [f.id, f.jour, f.gravite])).toEqual([["a", JOUR - 1, 0.6], ["intrigue:2", JOUR - 1, 0.9]]);
    expect(ajouterLesFaits(fils, { villeId: "autre", jour: JOUR, faits: [] }).faits).toHaveLength(2);
    expect(ajouterLesFaits(fils, { villeId: VILLE, jour: JOUR + 60, faits: [] }).faits).toEqual([]);
    const plein = ajouterLesFaits(undefined, { villeId: VILLE, jour: JOUR, faits: Array.from({ length: 60 }, (_, i) => fait(`f${i}`, { gravite: i / 60 })) });
    expect(plein.faits).toHaveLength(FAITS_GARDES);
    // Les plus légers tombent les premiers.
    expect(plein.faits.some((f) => f.id === "f59")).toBe(true);
    expect(plein.faits.some((f) => f.id === "f0")).toBe(false);
    expect(zFilsDeLaScene.safeParse(plein).success).toBe(true);
  });

  it("une affaire réglée quitte la réserve", () => {
    const fils = ajouterLesFaits(undefined, { villeId: VILLE, jour: JOUR, faits: [fait("a"), fait("b")] });
    expect(retirerLeFait(fils, "a").faits.map((f) => f.id)).toEqual(["b"]);
  });

  it("un événement de la ville devient un fait : sa gravité et sa trace viennent de la table ; un caché n'entre pas", () => {
    const ev = { id: "ev-1", key: "incendie", day: 99, hour: 3, placeType: "street" as const, placeIndex: 0 };
    expect(faitVuIci({ ...ev, visibility: "visible" }, VILLE)).toMatchObject({ id: "ev-1", genre: "incendie", trace: true, sauts: 0 });
    expect(faitVuIci({ ...ev, visibility: "stifled" }, VILLE)).toMatchObject({ cache: true });
    expect(faitVuIci({ ...ev, visibility: "hidden" }, VILLE)).toBeNull();
  });

  it("tient en moins de 2 ms par tour", () => {
    const faits = Array.from({ length: FAITS_GARDES }, (_, i) => fait(`f${i}`, { sujets: [`s${i % 6}`], genre: `g${i % 5}` }));
    for (let i = 0; i < 50; i++) choisir(faits, { graine: i });
    const debut = performance.now();
    for (let i = 0; i < 100; i++) choisir(faits, { graine: i });
    expect((performance.now() - debut) / 100).toBeLessThan(2);
  });
});
