import { describe, expect, it } from "vitest";
import flore from "@/data/nature/flore.json";
import { ligneNommeeDansLaPhrase, type SecretDObjet } from "../rules/identification";
import { demandeLaCarte } from "../rules/demandeCarte";
import { apportsDuTexte, chuteDemandee, sousLEauDemande } from "../rules/survival";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { PLANTS } from "./catalogue";
import { gesteDeRecolte } from "./lexique";
import { ddPourReconnaitre, reconnaitre, voirLesTrouvailles, type Savoir } from "./reconnaitre";
import { seMange, type Trouvaille, type TrouvailleVue } from "./recolte";
import { ajouterAuSac, connaitLesPlantes, gesteSurUnePlante, retirerDuSac, revelerDansLeSac, tirerLesFausses, vraiePlante, type SacEtSecrets } from "./sac";
import { matiereDuSac, poisonDeLaPlante, valeurDUnePortion, valeurDeLEspece } from "./usages";

/** V4-77 — reconnaître, se tromper, et ce que le sac en garde. */
const plante = (key: string) => PLANTS.find((p) => p.key === key)!;
const trouvaille = (key: string, portions = 4): Trouvaille => {
  const p = plante(key);
  const w = p.wild!;
  return { key, kind: "plant", family: w.family, name: p.name, signs: w.signs, rarity: w.rarity, uses: w.uses, edible: seMange(w.uses), weight: 1, portions, kg: portions * (w.family === "herbs" ? 0.05 : 0.25) };
};
const savoir = (p: Partial<Savoir> = {}): Savoir => ({ total: 1, materiel: false, connues: new Set(), origine: null, ...p });
const voir = (keys: [string, number][], s: Partial<Savoir>) => voirLesTrouvailles(keys.map(([k, n]) => trouvaille(k, n)), savoir(s), (_k, nom) => nom);

const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
let n = 0;
const id = () => `l${++n}`;
const sacDe = (vues: TrouvailleVue[], depart: SacEtSecrets = { inv: VIDE, secrets: new Map() }) => ajouterAuSac(depart, vues, new Map(), id);
const seule = (s: SacEtSecrets): InventoryItem => {
  expect(s.inv.items).toHaveLength(1);
  return s.inv.items[0]!;
};
const nom = (i: InventoryItem) => ("label" in i ? i.label : "");

describe("reconnaître", () => {
  it("le DD suit la rareté, et le matériel d'herboriste le ramène à celui du SRD", () => {
    expect((["common", "uncommon", "rare"] as const).map((r) => ddPourReconnaitre(r, false))).toEqual([10, 15, 20]);
    expect((["common", "uncommon", "rare"] as const).map((r) => ddPourReconnaitre(r, true))).toEqual([10, 10, 10]);
  });

  it("réussit d'office pour une plante commune du pays d'origine, une bête, ou ce qu'on a déjà appris", () => {
    const commune = PLANTS.find((p) => p.wild?.rarity === "common" && p.wild.biomes.includes("taiga") && !p.wild.biomes.includes("savanna"))!;
    const t = trouvaille(commune.key);
    expect(reconnaitre(t, savoir({ origine: "taiga" })).kind).toBe("reconnue");
    expect(reconnaitre(t, savoir({ origine: "savanna" })).kind).not.toBe("reconnue");
    expect(reconnaitre({ key: "rabbit", kind: "animal", rarity: "common" }, savoir()).kind).toBe("reconnue");
    expect(reconnaitre(trouvaille("amanita_virosa"), savoir({ connues: new Set(["amanita_virosa"]) })).kind).toBe("reconnue");
  });

  it("raté de peu laisse un doute ; raté de loin prend la plante pour son sosie, s'il y en a un", () => {
    const cigue = trouvaille("conium_maculatum");
    expect(reconnaitre(cigue, savoir({ total: 15 })).kind).toBe("reconnue");
    expect(reconnaitre(cigue, savoir({ total: 11 })).kind).toBe("inconnue");
    expect(reconnaitre(cigue, savoir({ total: 10 }))).toEqual({ kind: "sosie", sosie: "daucus_carota" });
    expect(reconnaitre(trouvaille("aconitum_napellus"), savoir({ total: 1 })).kind).toBe("inconnue");
  });

  it("chaque sosie du catalogue n'a qu'une plante qui se fait passer pour lui, et existe dans la nature", () => {
    const sosies = PLANTS.flatMap((p) => p.wild?.lookalike ?? []);
    expect(new Set(sosies).size).toBe(sosies.length);
    for (const s of sosies) expect(plante(s)?.wild, s).toBeDefined();
  });

  it("deux tas du même nom n'en font qu'un, sans rien trahir", () => {
    const [t, ...reste] = voir([["daucus_carota", 4], ["conium_maculatum", 20]], { total: 10, connues: new Set(["daucus_carota"]) });
    expect(reste).toEqual([]);
    // Vingt poignées de ciguë pèsent un kilo : quatre portions de « carottes ».
    expect(t).toMatchObject({ nom: "Carotte sauvage", portions: 8, known: true, edible: true, fausses: { species: "conium_maculatum", portions: 4 } });
  });
});

describe("dans le sac", () => {
  it("une plante rare inconnue ne montre que ses signes ; un sosie a l'air du vrai (règle 5)", () => {
    const inconnue = sacDe(voir([["aconitum_napellus", 3]], {}));
    expect(JSON.stringify(inconnue.inv)).not.toMatch(/aconit|toxic/i);
    expect(nom(seule(inconnue))).toMatch(/^Épi de fleurs bleu sombre/);
    expect(seule(inconnue).wild).toEqual({ family: "herbs", known: false });
    expect([...inconnue.secrets.values()]).toEqual([{ label: "Aconit napel", species: "aconitum_napellus" }]);

    const vraie = sacDe(voir([["daucus_carota", 4]], { total: 30 }));
    const fausse = sacDe(voir([["conium_maculatum", 20]], {}));
    expect({ ...seule(fausse), id: "x" }).toEqual({ ...seule(vraie), id: "x" });
    expect(JSON.stringify(fausse.inv)).not.toMatch(/cigu|conium|toxic/i);
  });

  it("chaque mélange prend un nouvel identifiant : le tour annulé retrouve le secret d'avant", () => {
    const avant = sacDe(voir([["daucus_carota", 6]], { total: 30 }));
    const apres = ajouterAuSac(avant, voir([["conium_maculatum", 10]], {}), new Map(), id);
    expect(seule(apres).id).not.toBe(seule(avant).id);
    expect(vraiePlante(seule(apres), apres.secrets)).toEqual({ species: "conium_maculatum", label: "Grande ciguë", portions: 2 });
    expect(vraiePlante(seule(avant), apres.secrets)).toBeNull();
    // La moitié vendue : le reste est mêlé dans la même proportion.
    expect(vraiePlante({ ...seule(apres), qty: 4 }, apres.secrets)?.portions).toBe(1);
  });

  it("révéler trie le tas ; révéler une inconnue lui rend son nom et ses usages", () => {
    const mele = ajouterAuSac(sacDe(voir([["daucus_carota", 6]], { total: 30 })), voir([["conium_maculatum", 10]], {}), new Map(), id);
    const trie = revelerDansLeSac(mele, seule(mele).id, new Map(), id);
    expect(trie.inv.items.map((i) => [nom(i), i.qty, i.wild?.uses, vraiePlante(i, trie.secrets)])).toEqual([["Carotte sauvage", 6, ["edible"], null], ["Grande ciguë", 2, ["toxic"], null]]);

    const inconnue = sacDe(voir([["atropa_bella_donna", 3]], { total: 12 }));
    expect(seule(revelerDansLeSac(inconnue, seule(inconnue).id, new Map(), id))).toMatchObject({ label: "Belladone", qty: 3, wild: { known: true, species: "atropa_bella_donna", edible: false, uses: ["toxic", "medicinal", "drug"] } });
  });

  it("on mange au hasard du tas ; ce qui reste garde le compte juste", () => {
    expect(tirerLesFausses(2, 8, 2, () => 1)).toBe(2);
    expect(tirerLesFausses(2, 8, 2, (f) => f)).toBe(0);
    expect(tirerLesFausses(9, 3, 3, (f) => f)).toBe(3);
    const mele = ajouterAuSac(sacDe(voir([["daucus_carota", 6]], { total: 30 })), voir([["conium_maculatum", 10]], {}), new Map(), id);
    const reste = retirerDuSac(mele, seule(mele).id, 3, 1, new Map(), id);
    expect(vraiePlante(seule(reste), reste.secrets)?.portions).toBe(1);
    expect(seule(reste).qty).toBe(5);
    expect(retirerDuSac(mele, seule(mele).id, 8, 2, new Map(), id).inv.items).toEqual([]);
  });
});

describe("la phrase", () => {
  const items = [...sacDe(voir([["atropa_bella_donna", 3]], { total: 12 })).inv.items, ...sacDe(voir([["vaccinium_myrtillus", 5]], { total: 30 })).inv.items];
  const lire = (t: string) => {
    const g = gesteSurUnePlante(t, items, ligneNommeeDansLaPhrase);
    return g && [g.geste, g.ligne && nom(g.ligne).slice(0, 10)];
  };
  it("lit goûter, manger, étudier et montrer", () => {
    expect(lire("Je goûte les baies noires et luisantes")).toEqual(["gouter", "Baies noir"]);
    expect(lire("Je mange des myrtilles")).toEqual(["manger", "Myrtille"]);
    expect(lire("Je mange des fruits")).toEqual(["manger", "Myrtille"]);
    expect(lire("Je mange les baies inconnues")).toEqual(["manger", "Baies noir"]);
    expect(lire("J'examine la plante")).toEqual(["etudier", "Baies noir"]);
    expect(lire("Je montre mes plantes à l'herboriste")).toEqual(["montrer", "Baies noir"]);
    expect(lire("Je demande à la guérisseuse quelle est cette plante")?.[0]).toBe("montrer");
  });
  it("les phrases des boutons du sac visent la bonne ligne, pour chaque plante du catalogue", () => {
    const inconnues = PLANTS.filter((p) => p.wild).map((p, i) => ({ id: `i${i}`, label: p.wild!.signs, qty: 1, wild: { family: p.wild!.family, known: false } }) as InventoryItem);
    for (const i of inconnues) {
      const signes = nom(i);
      for (const [geste, t] of [["gouter", `Je goûte la plante inconnue (${signes}).`], ["etudier", `J'étudie la plante inconnue (${signes}).`]]) {
        const g = gesteSurUnePlante(t!, inconnues, ligneNommeeDansLaPhrase);
        expect([g?.geste, g?.ligne && nom(g.ligne)], t).toEqual([geste, signes]);
        // … et rien d'autre ne s'y lit : ni repas, ni récolte, ni commande à l'auberge, ni plongée.
        expect([apportsDuTexte(t!), gesteDeRecolte(t!), demandeLaCarte(t!), chuteDemandee(t!), sousLEauDemande(t!)], t).toEqual([null, false, false, null, false]);
      }
    }
  });
  it("ne prend pas une autre phrase pour une plante", () => {
    for (const t of ["Je mange une ration", "Je goûte la potion", "J'examine la porte", "Je demande des herbes à l'herboriste", "Je dors"]) expect(lire(t), t).toBeNull();
    expect(gesteSurUnePlante("Je goûte la plante", [], ligneNommeeDansLaPhrase)).toBeNull();
  });
  it("sait qui s'y connaît", () => {
    for (const m of ["Herboriste", "Apothicaire du port", "Guérisseuse", "Druide"]) expect(connaitLesPlantes(m), m).toBe(true);
    for (const m of ["Forgeron", "Garde", "Marchande"]) expect(connaitLesPlantes(m), m).toBe(false);
  });
});

describe("s'en servir, aux chiffres des règles", () => {
  it("aucun nombre dans le catalogue des plantes", () => {
    const nombres: string[] = [];
    const lire = (v: unknown, chemin: string): void => {
      if (typeof v === "number") nombres.push(chemin);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) lire(x, `${chemin}.${k}`);
      else if (typeof v === "string" && /\b(?:\d*d\d+|DD ?\d+|\d+ ?(?:PV|dégâts))\b/i.test(v)) nombres.push(chemin);
    };
    for (const p of PLANTS) lire({ ...p, wikidata: undefined }, p.key);
    expect(nombres).toEqual([]);
    expect(JSON.stringify(flore)).not.toMatch(/"(?:dc|dd|damage|degats|price|prix|heal|soin)"/i);
  });

  it("une toxique est un poison du SRD, une comestible n'en est pas un", () => {
    expect(poisonDeLaPlante("conium_maculatum", "Grande ciguë")).toMatchObject({ cle: "assassins-blood", nom: "Poison (grande ciguë)", voie: "ingestion", sauvegarde: { caracteristique: "con", dd: 10 }, echec: { etats: ["poisoned"] } });
    expect(poisonDeLaPlante("daucus_carota", "Carotte sauvage")).toBeNull();
    for (const p of PLANTS) if (p.wild?.uses.includes("toxic")) expect(poisonDeLaPlante(p.key, p.name), p.key).not.toBeNull();
  });

  it("vaut plus cher rare que commune, un simple plus qu'un fruit", () => {
    const herbe = (rarity: "common" | "uncommon" | "rare") => valeurDUnePortion({ family: "herbs", rarity, uses: ["medicinal"] });
    // 10 po les 10 livres (« Marchandises ») : une poignée de 0,11 livre.
    expect([herbe("common"), herbe("uncommon"), herbe("rare")]).toEqual([11, 33, 110]);
    expect(valeurDUnePortion({ family: "fruits", rarity: "common", uses: ["edible"] })).toBe(6);
    expect(valeurDeLEspece("rabbit", "small_game")).toBe(6);
  });

  it("les herbes paient les 25 po d'une potion, sans les sosies ni les portions de trop", () => {
    const ligne = (key: string, qty: number, lid: string): InventoryItem => ({ id: lid, label: plante(key).name, qty, wild: { family: plante(key).wild!.family, known: true, species: key, edible: false, uses: [...plante(key).wild!.uses] } }) as InventoryItem;
    const secrets = new Map<string, SecretDObjet>([["b", { label: "Digitale", species: "digitalis_purpurea", portions: 5, total: 20 }]]);
    const inv = { ...VIDE, items: [ligne("symphytum_officinale", 20, "b"), ligne("daucus_carota", 50, "c")] };
    const unite = valeurDeLEspece("symphytum_officinale", "herbs");
    expect(matiereDuSac(inv, "medicinal", 2500, secrets)).toEqual({ valeurCp: 15 * unite, prises: [{ itemId: "b", species: "symphytum_officinale", portions: 15 }] });
    expect(matiereDuSac({ ...VIDE, items: [ligne("symphytum_officinale", 999, "a")] }, "medicinal", 2500, new Map())).toEqual({ valeurCp: 2500, prises: [{ itemId: "a", species: "symphytum_officinale", portions: Math.ceil(2500 / unite) }] });
    expect(matiereDuSac(inv, "toxic", 2500, secrets).prises).toEqual([]);
  });
});
