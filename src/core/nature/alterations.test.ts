import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { ALTERATIONS, affinite, alteration, ANNEES_AVANT_UN_AUTRE_PIED, chercherUnPied, nomAltere, noterUnPied, proprieteAlteree } from "./alterations";
import { PLANTS } from "./catalogue";
import { CLES_D_ALTERATION, sertTelleQuelle, type CleDAlteration } from "./clesDAlteration";
import type { PiedPris } from "./memoire";
import { mangerSurPlace, type Trouvaille } from "./recolte";
import { ajouterLePied, especesReconnues } from "./reconnaitre";
import { REGLES_DES_PLANTES, poisonDeLAlteration } from "./reglesDesPlantes";
import { ajouterAuSac, alterationCachee, gesteSurUnePlante, revelerLAlteration } from "./sac";
import type { NiveauDEmpreinte, Teinte } from "./teintes";
import { matiereDuSac, valeurDeLEspece, valeurDUnPied } from "./usages";

const SAUVAGES = PLANTS.filter((p) => p.wild && p.wild.parts.length > 0);
const trouvaille = (key: string): Trouvaille => {
  const p = PLANTS.find((x) => x.key === key)!;
  const w = p.wild!;
  return { key, kind: "plant", family: w.family, name: p.name, signs: w.signs, rarity: w.rarity, uses: w.uses, edible: w.uses.includes("edible"), weight: 1, portions: 3, kg: 0.75 };
};
const chercher = (key: string, o: { graine?: number; jour?: number; niveau?: NiveauDEmpreinte; teinte?: Teinte; pieds?: PiedPris[]; reconnues?: string[] } = {}) =>
  chercherUnPied({ graineDuMonde: o.graine ?? 1, graineDeLaPartie: 9, contree: "s1", empreinte: { niveau: o.niveau ?? "strong", teinte: o.teinte ?? "fire" }, jour: o.jour ?? 1, joursParAn: 365, pieds: o.pieds ?? [], trouvailles: [trouvaille(key)], reconnues: new Set(o.reconnues ?? [key]) });
/** `n` cueillettes, chacune d'une espèce et d'un jour, dans plusieurs mondes. */
const cueillir = (n: number, o: { niveau?: NiveauDEmpreinte; teinte?: Teinte }) => Array.from({ length: n }, (_, i) => chercher(SAUVAGES[i % SAUVAGES.length]!.key, { ...o, graine: Math.floor(i / SAUVAGES.length), jour: i })).flatMap((p) => p ?? []);

describe("V4-99 — la propriété d'une espèce altérée", () => {
  it("est la même partout dans un monde, et se répartit autrement dans un autre", () => {
    const monde = (graine: number) => SAUVAGES.map((p) => proprieteAlteree(graine, p.key));
    expect(monde(1)).toEqual(monde(1));
    expect(monde(1)).not.toEqual(monde(2));
    // La teinte de la terre n'y change rien : elle décide seulement de ce qui y pousse.
    for (const teinte of ["fire", "death", "life"] as const) {
      for (let i = 0; i < 400; i++) {
        const key = SAUVAGES[i % SAUVAGES.length]!.key;
        const pied = chercher(key, { teinte, jour: i });
        if (pied) expect(pied.alteration).toBe(proprieteAlteree(1, key));
      }
    }
  });

  it("améliore le plus souvent un usage de la plante ; une propriété tirée est rare, et seule une comestible se gâte", () => {
    const tirages = Array.from({ length: 20 }, (_, g) => SAUVAGES.map((p) => [p.wild!.uses, proprieteAlteree(g, p.key)!] as const)).flat();
    for (const [uses, cle] of tirages) {
      if (cle.startsWith("better_")) expect(uses).toContain(cle.slice("better_".length));
      if (cle === "spoiled") expect(uses).toContain("edible");
    }
    const tirees = tirages.filter(([, cle]) => alteration(cle).name !== null).length;
    expect(tirees / tirages.length).toBeGreaterThan(0.1);
    expect(tirees / tirages.length).toBeLessThan(0.3);
    // Toute la table sort.
    expect(new Set(tirages.map(([, cle]) => cle)).size).toBe(CLES_D_ALTERATION.length);
  });

  it("une bête ou une plante de champ n'en a pas", () => {
    expect(proprieteAlteree(1, "red_deer")).toBeNull();
  });
});

describe("V4-99 — la chance d'un pied", () => {
  it("sous une forte empreinte, au plus une trouvaille sur dix ; aucune sans magie, moins sous une faible", () => {
    const forte = cueillir(1000, {}).length;
    expect(forte).toBeGreaterThan(10);
    expect(forte).toBeLessThanOrEqual(100);
    expect(cueillir(1000, { niveau: "none" })).toEqual([]);
    expect(cueillir(1000, { niveau: "faint" }).length).toBeLessThan(forte);
  });

  it("une terre de feu donne plus souvent une propriété de feu ; seules la mort et l'ombre gâtent", () => {
    const part = (teinte: Teinte, voulue: (c: CleDAlteration) => boolean) => {
      const pieds = cueillir(20000, { teinte });
      return pieds.filter((p) => voulue(p.alteration)).length / pieds.length;
    };
    const deFeu = (c: CleDAlteration) => alteration(c).tints.includes("fire");
    for (const autre of ["storm", "light", "mind", "death"] as const) expect(part("fire", deFeu)).toBeGreaterThan(part(autre, deFeu));
    expect(part("fire", (c) => c === "spoiled")).toBe(0);
    expect(part("death", (c) => c === "spoiled")).toBeGreaterThan(0);
    expect(affinite("emberwort", "fire")).toBe(1);
  });

  it("après une prise, la contrée n'en redonne pas avant des années ; une autre contrée, si", () => {
    const jour = Array.from({ length: 2000 }, (_, i) => i).find((j) => SAUVAGES.some((p) => chercher(p.key, { jour: j })))!;
    const pieds = noterUnPied([], "s1", jour, 365);
    const trouve = (j: number, gardes: PiedPris[]) => SAUVAGES.some((p) => chercher(p.key, { jour: j, pieds: gardes }));
    const attente = ANNEES_AVANT_UN_AUTRE_PIED * 365;
    for (let j = jour; j < jour + attente; j += 5) expect(trouve(j, pieds)).toBe(false);
    expect(Array.from({ length: 60 }, (_, i) => jour + attente + i).some((j) => trouve(j, pieds))).toBe(true);
    expect(trouve(jour, [{ contree: "s2", jour }])).toBe(true);
    // Les pieds revenus s'oublient ; la trace ne dit ni l'espèce ni la propriété.
    expect(noterUnPied(pieds, "s2", jour + attente, 365)).toEqual([{ contree: "s2", jour: jour + attente }]);
  });

  it("le même endroit le même jour répond pareil ; qui ne reconnaît pas l'espèce ne voit rien", () => {
    const [key, jour] = SAUVAGES.flatMap((p, i) => (chercher(p.key, { jour: i }) ? [[p.key, i] as const] : []))[0]!;
    expect(chercher(key, { jour })).toEqual(chercher(key, { jour }));
    expect(chercher(key, { jour, reconnues: [] })).toBeNull();
  });
});

describe("V4-99 — le reconnaître et le ranger", () => {
  const nommer = (_k: string, nom: string) => nom;
  const vue = { ...trouvaille("vaccinium_myrtillus"), known: true, nom: "Myrtille" };
  const pied = { ...trouvaille("vaccinium_myrtillus"), portions: 1, kg: 0.25, alteration: "frostbloom" as const };
  const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
  let n = 0;
  const id = () => `n${++n}`;
  const etranges = () => ajouterLePied([vue], pied, { arcanes: () => 5, dejaSue: false }, nommer);

  it("prend une portion sur son espèce ; raté, il n'a que son signe, et rien ne l'avale d'office", () => {
    const [ordinaire, etrange] = etranges();
    expect(ordinaire).toMatchObject({ nom: "Myrtille", portions: 2, kg: 0.5 });
    expect(etrange).toMatchObject({ nom: "Myrtille étrange", known: true, sign: alteration("frostbloom").sign, cachee: { altered: "frostbloom", label: "Givrelle (myrtille)" } });
    expect(etrange!.altered).toBeUndefined();
    expect(mangerSurPlace(etranges(), 5).get("vaccinium_myrtillus")).toBe(2);
    expect(ajouterLePied([vue], pied, { arcanes: () => 15, dejaSue: false }, nommer)[1]).toMatchObject({ nom: "Givrelle (myrtille)", altered: "frostbloom" });
    expect(ajouterLePied([vue], pied, { arcanes: () => 1, dejaSue: true }, nommer)[1]!.altered).toBe("frostbloom");
    expect(especesReconnues([vue, { ...vue, key: "x", known: false }])).toEqual(new Set(["vaccinium_myrtillus"]));
  });

  it("au sac, sa ligne est à part, son secret aussi ; le découvrir lui donne son nom", () => {
    const { inv, secrets } = ajouterAuSac({ inv: VIDE, secrets: new Map() }, etranges(), new Map(), id);
    expect(inv.items.map((i) => ("label" in i ? [i.label, i.qty] : []))).toEqual([["Myrtille", 2], ["Myrtille étrange", 1]]);
    expect(JSON.stringify(inv)).not.toMatch(/frostbloom|givrelle/i);
    const ligne = inv.items[1]!;
    expect(alterationCachee(ligne, secrets)).toEqual({ altered: "frostbloom", label: "Givrelle (myrtille)" });
    const encore = ajouterAuSac({ inv, secrets: new Map() }, etranges(), secrets, id);
    expect(encore.inv.items[1]).toMatchObject({ id: ligne.id, qty: 2 });
    const su = revelerLAlteration({ inv, secrets: new Map() }, ligne.id, secrets, id);
    expect(su.inv.items[1]).toMatchObject({ label: "Givrelle (myrtille)", qty: 1, wild: { altered: "frostbloom" } });
    expect(su.inv.items[1]!.wild!.sign).toBeUndefined();
    expect(matiereDuSac(su.inv, "edible", 1e6, new Map()).prises).toEqual([{ itemId: inv.items[0]!.id, species: "vaccinium_myrtillus", portions: 2 }]);
  });

  it("se vend dix fois le prix de l'ordinaire", () => {
    expect(valeurDUnPied("vaccinium_myrtillus", "fruits")).toBe(10 * valeurDeLEspece("vaccinium_myrtillus", "fruits"));
  });

  it("« je frotte la givrelle », « j'étudie la plante étrange » : la phrase vise le bon pied", () => {
    const { inv } = ajouterAuSac({ inv: VIDE, secrets: new Map() }, [...etranges(), { ...etranges()[1]!, sign: undefined, cachee: undefined, nom: "Givrelle (myrtille)", altered: "frostbloom" }], new Map(), id);
    const nommee = (phrase: string, lignes: readonly { id: string; nom: string }[]) => lignes.find((l) => phrase.toLowerCase().includes(l.nom.split(" (")[0]!.toLowerCase()))?.id ?? null;
    const lire = (phrase: string) => {
      const r = gesteSurUnePlante(phrase, inv.items, nommee);
      return r && [r.geste, r.ligne && "label" in r.ligne ? r.ligne.label : null];
    };
    expect(lire("Je frotte la givrelle sur mes bras")).toEqual(["employer", "Givrelle (myrtille)"]);
    expect(lire("J'étudie la plante")).toEqual(["etudier", "Myrtille étrange"]);
    expect(lire("Je pose mon sac de fruits")).toBeNull();
    // Manger des fruits sans plus de mots ne touche pas au pied altéré.
    expect(lire("Je mange des fruits")).toEqual(["manger", "Myrtille"]);
  });
});

describe("V4-99 — les règles", () => {
  it("chaque altération a sa ligne, sa règle et sa phrase dans les deux langues ; aucun chiffre dans la donnée", () => {
    expect(ALTERATIONS.map((a) => a.key)).toEqual([...CLES_D_ALTERATION]);
    expect(JSON.stringify(ALTERATIONS)).not.toMatch(/\d/);
    for (const cle of CLES_D_ALTERATION) {
      expect(REGLES_DES_PLANTES[cle], cle).toBeDefined();
      for (const langue of [fr, en]) expect((langue.solo.nature.alterations as Record<string, string>)[cle], cle).toBeTruthy();
      const regle = REGLES_DES_PLANTES[cle];
      expect(sertTelleQuelle(cle), cle).toBe(regle.charge !== undefined || regle.nourrit === true);
      if (regle.poison) expect(poisonDeLAlteration(cle, "Essai"), cle).not.toBeNull();
    }
  });

  it("la phrase montrée dit la durée et le soin de la règle", () => {
    const EN_MOTS: Record<number, RegExp> = { 1: /une heure/, 8: /huit heures/, 24: /24 heures/, 10: /dix minutes/ };
    for (const cle of CLES_D_ALTERATION) {
      const phrase = (fr.solo.nature.alterations as Record<string, string>)[cle]!;
      const duree = REGLES_DES_PLANTES[cle].charge?.durable_effects[0]?.duration;
      if (duree && "amount" in duree) expect(phrase, cle).toMatch(EN_MOTS[duree.amount]!);
    }
    expect(fr.solo.nature.alterations.mother_vine).toContain("4d4 + 4");
    expect(fr.solo.nature.alterations.moon_tear).toContain("2d4 + 2");
    expect(nomAltere("spoiled", "Myrtille")).toBe("Myrtille (pied gâté)");
  });
});
