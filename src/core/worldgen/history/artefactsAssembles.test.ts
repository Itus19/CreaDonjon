import { describe, expect, it } from "vitest";
import { panoplieDeLaLigne, objetsDesPanoplies } from "../../butin/panoplies";
import { poidsDeMagie, rareteDe } from "../../butin/rarete";
import { refusDeLaRecette } from "../../butin/refus";
import { vueDeLObjet } from "../../butin/vue";
import { BASES } from "../../butin/bases";
import { baseDe } from "../../butin/objetAssemble";
import { lireSonInscription } from "../../butin/savoir";
import { ligneVueParLeJoueur } from "../../rules/identification";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { zInventoryItem, type InventoryItem } from "../../schemas/blocks/inventory";
import { artefactDuResume, artefactEnResume, type Artefact, type GenreDArtefact } from "./artefacts";
import { artefactAssemble, ligneAssemblee, panoplieDe, pouvoirsDe } from "./artefactsAssembles";
import { MONDE_ESSAI } from "./mondeEssai";
import { natureDe } from "./natureDesArtefacts";
import { simulateHistory } from "./simulate";

const cent = Array.from({ length: 100 }, (_, seed) => {
  const resume = simulateHistory({ ...MONDE_ESSAI, seed }, { years: 400 }).summary!;
  return { seed, resume, artefacts: (resume.artefacts ?? []).map(artefactDuResume) };
});
const tous = cent.flatMap(({ seed, resume, artefacts }) => artefacts.map((a) => { const n = natureDe(a, seed, resume); return { a, n, seed, resume, ...artefactAssemble(a, n, seed) }; }));
const page = "00000000-0000-4000-8000-000000000001";
const ligne = (x: (typeof tous)[number]) => ligneAssemblee(x.a, { id: "l", page, origine: "town:v@400", seed: x.seed, histoire: x.resume });

describe("un artefact composé dans le fonds (V4-411)", () => {
  it("sur cent mondes, celui d'une figure qui pratiquait la magie pèse plus que celui d'un chef de guerre", () => {
    const moyenne = (l: typeof tous) => l.reduce((s, x) => s + poidsDeMagie(x.made), 0) / l.length;
    const mages = tous.filter((x) => x.n.mage);
    const guerre = tous.filter((x) => !x.n.mage && (x.a.genre === "epee" || x.a.genre === "armure"));
    expect(mages.length).toBeGreaterThan(50);
    expect(guerre.length).toBeGreaterThan(50);
    expect(moyenne(mages)).toBeGreaterThan(moyenne(guerre) + 3);
  });

  it("sa rareté est celle de sa puissance, et tout ce qu'il porte existe au fonds et va à sa base", () => {
    const raretes = [null, "uncommon", "rare", "very_rare", "legendary"];
    for (const x of tous) {
      expect(rareteDe(x.made), `${x.a.id} ${x.n.puissance}`).toBe(raretes[x.n.puissance]);
      const base = "key" in x.base ? x.base.key : x.made.base!;
      const fiche = BASES.get(base);
      const refus = refusDeLaRecette(x.made, { base, arme: fiche?.arme ?? null, armure: fiche?.armure ?? false });
      expect(refus === null || refus.cause === "over_capacity").toBe(true);
    }
  });

  it("chaque genre, à chaque puissance, trouve de quoi se faire", () => {
    for (const genre of ["epee", "relique", "couronne", "baton", "armure", "livre", "instrument", "sceau"] as GenreDArtefact[]) for (const puissance of [1, 2, 3, 4] as const) for (const but of ["vaincre", "proteger", "regner", "guerir", "sceller"] as const) {
      const { made } = artefactAssemble({ id: `artefact:${genre}:f${puissance}`, genre, name: "X", siteId: "s", year: 1, figureId: null, stateId: null }, { mage: true, but, puissance, renommee: 0 }, 5);
      expect(rareteDe(made), `${genre} ${puissance} ${but}`).toBe(["uncommon", "rare", "very_rare", "legendary"][puissance - 1]);
    }
  });

  it("la même histoire redonne le même objet ; ce qu'on en voit ne trahit pas sa magie", () => {
    for (const x of tous.slice(0, 200)) {
      const l = ligne(x);
      expect(ligne(x)).toEqual(l);
      expect(zInventoryItem.safeParse(l).error?.issues).toBeUndefined();
      const vue = ligneVueParLeJoueur(l, new Map());
      expect(vue).toMatchObject({ identified: false, artefact: { name: x.a.name } });
      expect(vue.made).toMatchObject({ seed: 0, read: false, name: x.a.name });
      expect(Object.keys(vue.made!)).not.toEqual(expect.arrayContaining(["props"]));
      for (const cache of ["props", "flaws", "deeds", "origin", "set"]) expect(vue.made).not.toHaveProperty(cache);
      // L'inscription lue ne dit toujours pas s'il a de la magie.
      const lue = ligneVueParLeJoueur({ ...l, made: lireSonInscription(l.made!) }, new Map());
      expect(lue.made).toMatchObject({ seed: 0, read: true });
      expect(lue.made).not.toHaveProperty("props");
    }
  });

  it("une couronne n'a pas de fiche de règle : elle se lit quand même", () => {
    const x = tous.find((y) => y.a.genre === "couronne" && y.n.puissance > 0)!;
    const l = ligne(x);
    expect(l).toMatchObject({ label: "Couronne", made: { base: "crown" } });
    expect(baseDe(l)).toBe("crown");
    const vue = vueDeLObjet(l, { arme: null, armure: null, prixCp: null, poidsLb: null })!;
    expect(vue.artefact).toBe(true);
    expect(vue.magie.length).toBeGreaterThan(0);
    expect(pouvoirsDe(x.made)!.textes).toHaveLength((x.made.props?.length ?? 0) + (x.made.flaws?.length ?? 0));
  });
});

describe("les panoplies (V4-411)", () => {
  const a = (genre: GenreDArtefact, stateId: string | null = "e1"): Artefact => ({ id: `artefact:${genre}:f-${genre}`, genre, name: genre, siteId: "b-1", year: 100, figureId: `f-${genre}`, stateId });
  const histoire = (l: Artefact[]) => ({ artefacts: l.map(artefactEnResume), states: [["e1", "Royaume d'Ostral", 1, 200, null, [], [null, 0], []]] }) as unknown as HistorySummary;
  const trois = histoire([a("epee"), a("sceau"), a("couronne"), a("livre", "e2")]);
  const piece = (x: Artefact, equipped = true): InventoryItem => ({ ...ligneAssemblee(x, { id: x.genre, page: null, origine: null, seed: 3, histoire: trois }), equipped });

  it("les objets d'un même État vont ensemble ; un objet seul n'en a pas", () => {
    expect(panoplieDe(a("epee"), 3, trois)).toMatchObject({ id: "e1", name: "Legs du Royaume d'Ostral", size: 3, piece: "epee" });
    expect(panoplieDe(a("livre", "e2"), 3, trois)).toBeNull();
    expect(panoplieDe(a("epee", null), 3, trois)).toBeNull();
    expect(cent.filter(({ seed, resume, artefacts }) => artefacts.some((x) => panoplieDe(x, seed, resume))).length).toBeGreaterThan(50);
  });

  it("deux pièces donnent un premier bonus, une troisième le fait grandir, en ôter une le fait redescendre", () => {
    const valeur = (items: InventoryItem[]) => objetsDesPanoplies(items).flatMap((o) => o.modifiers).reduce((n, m) => n + (m.value ?? 0), 0);
    const [e, s, c] = [piece(a("epee")), piece(a("sceau")), piece(a("couronne"))];
    expect(valeur([e])).toBe(0);
    const deux = valeur([e, s]);
    expect(deux).toBeGreaterThan(0);
    expect(valeur([e, s, c])).toBeGreaterThan(deux);
    expect(valeur([e, s, { ...c, equipped: false }])).toBe(deux);
    // La même pièce en double ne compte qu'une fois.
    expect(valeur([e, { ...e, id: "double" }])).toBe(0);
    const vue = panoplieDeLaLigne(e, [e, s, { ...c, equipped: false }])!;
    expect(vue).toMatchObject({ taille: 3, portees: 2 });
    expect(vue.paliers.map((x) => x.pieces)).toEqual([2, 3]);
  });
});
