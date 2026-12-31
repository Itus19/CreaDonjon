import { describe, expect, it } from "vitest";
import { ligneVueParLeJoueur } from "../rules/identification";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { objetAssemble } from "./objetAssemble";
import { DEFAUTS, PROPRIETES } from "./proprietes";
import type { ObjetFait } from "./recette";
import { appliquerLeSavoir, ddPourReconnaitre, etudier, gesteDeSavoir, inconnuesDe, inscriptionNonLue, manifester, savoirDuSac } from "./savoir";

const EMPTY: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
const made = (plus: Partial<ObjetFait> = {}): ObjetFait => ({ material: "steel", craft: "fine", seed: 7, ...plus });
const epee = (id: string, m: ObjetFait, plus: Partial<InventoryItem> = {}): InventoryItem & { made: ObjetFait } =>
  ({ id, qty: 1, ref: { kind: "rule", key: "longsword" }, made: m, identified: false, ...plus }) as InventoryItem & { made: ObjetFait };
const braise = { key: "strike_fire", set: { tier: 2 } };
const puissance = { key: "might", set: { tier: 1 } };
const vue = (i: InventoryItem) => ligneVueParLeJoueur(i, new Map());

describe("V4-407 — le savoir suit le personnage", () => {
  it("reconnaître une propriété sur un objet la montre aussitôt sur un autre qui la porte", () => {
    const sac = appliquerLeSavoir({ ...EMPTY, items: [epee("a", made({ props: [{ ...braise, known: true }] }), { identified: undefined }), epee("b", made({ props: [{ ...braise, seen: 2 }, puissance] }))] });
    expect(sac.items[1]!.made!.props).toEqual([{ ...braise, known: true }, puissance]);
    expect(vue(sac.items[1]!).made!.props).toEqual([{ ...braise, known: true }]);
    expect(sac.items[1]!.identified).toBe(false);
  });

  it("le savoir reste quand l'objet s'en va, et l'objet suivant n'a plus rien d'inconnu", () => {
    const su = appliquerLeSavoir({ ...EMPTY, items: [epee("a", made({ props: [{ ...braise, known: true }] }))] });
    const apres = appliquerLeSavoir({ ...su, items: [epee("c", made({ props: [braise] }))] });
    expect([...savoirDuSac(apres)]).toEqual(["strike_fire"]);
    expect(apres.items[0]!.identified).toBeUndefined();
  });

  it("un sac qui n'apprend rien revient tel quel ; une ligne dont le secret est rangé à part reste inconnue", () => {
    const vide = { ...EMPTY, items: [epee("a", made({ props: [braise] }))] };
    expect(appliquerLeSavoir(vide)).toBe(vide);
    const aPart = { ...EMPTY, lore: ["might"], items: [epee("a", made())] };
    expect(appliquerLeSavoir(aPart)).toBe(aPart);
  });

  it("une propriété et un défaut n'ont jamais la même clé", () => {
    expect(PROPRIETES.filter((p) => DEFAUTS.some((d) => d.key === p.key))).toEqual([]);
  });
});

describe("V4-407 — reconnaître (Arcanes)", () => {
  const lourde = made({ props: [puissance, braise], flaws: [{ key: "noisy" }] });
  it("le DD est 10 plus le poids", () => {
    expect([ddPourReconnaitre(lourde, "might"), ddPourReconnaitre(lourde, "strike_fire"), ddPourReconnaitre(lourde, "noisy")]).toEqual([13, 13, 11]);
  });

  it("en passant, une seule propriété par jour ; une heure dessus, toutes", () => {
    const jours = [0, 1, 2].map((jour) => etudier(epee("a", lourde), { arcanes: 40, jour, posement: false }).trouvees);
    expect(jours).toEqual([["might"], ["strike_fire"], ["noisy"]]);
    expect(etudier(epee("a", lourde), { arcanes: 40, jour: 0, posement: true }).trouvees).toEqual(["might", "strike_fire", "noisy"]);
  });

  it("recommencer le même jour donne le même dé ; le test du tour le remplace", () => {
    const essai = () => etudier(epee("a", lourde), { arcanes: 0, jour: 3, posement: false });
    expect(essai()).toEqual(essai());
    expect(etudier(epee("a", lourde), { arcanes: 0, jour: 3, posement: false, jet: 13 })).toEqual({ trouvees: ["might"], total: 13 });
    expect(etudier(epee("a", lourde), { arcanes: 40, jour: 3, posement: false, jet: 12 }).trouvees).toEqual([]);
  });
});

describe("V4-407 — ce qui se montre", () => {
  const portee = epee("a", made({ props: [braise, puissance, { key: "bane_dragon" }], flaws: [{ key: "noisy" }] }), { equipped: true, attuned: true });
  const fois = (n: number, quand: "touche" | "repos") => Array.from({ length: n }).reduce<ReturnType<typeof manifester>>((r) => manifester(r.item, quand), { item: portee, reconnues: [] });

  it("à la troisième touche, ce qui joue au toucher est reconnu sans jet", () => {
    expect(fois(2, "touche").reconnues).toEqual([]);
    expect(vue(fois(2, "touche").item).made!.props).toBeUndefined();
    const r = fois(3, "touche");
    expect(r.reconnues).toEqual(["strike_fire"]);
    expect(r.item.made!.props![0]).toEqual({ ...braise, known: true });
  });

  it("au troisième repos, ce qui joue sans cesse ; jamais ce qui attend une condition", () => {
    expect(fois(3, "repos").reconnues).toEqual(["might", "noisy"]);
    expect(inconnuesDe(fois(9, "repos").item.made)).toEqual(["strike_fire", "bane_dragon"]);
  });

  it("au fourreau, ou sans le lien qu'il demande, un objet ne montre rien", () => {
    const rangee = { ...portee, equipped: false };
    expect(manifester(rangee, "touche").item).toBe(rangee);
    const sansLien = epee("a", made({ props: [{ key: "might", set: { tier: 3 } }] }), { equipped: true });
    expect(manifester(sansLien, "repos").item).toBe(sansLien);
  });
});

describe("V4-407 — l'inscription", () => {
  const signee = made({ name: "Ithoriel", origin: "town:t1@412", maker: "e1", props: [{ ...braise, known: true }] });
  it("sans la lire, ni son nom, ni d'où il vient, ni sa graine ne partent ; seulement qu'elle est là", () => {
    expect(inscriptionNonLue(signee)).toBe(true);
    expect(vue(epee("a", signee, { identified: undefined })).made).toEqual({ material: "steel", craft: "fine", props: signee.props, seed: 0, read: false });
  });

  it("lue, elle dit tout, même quand une propriété reste inconnue", () => {
    const lue = vue(epee("a", { ...signee, read: true, props: [braise] })).made!;
    expect(lue).toMatchObject({ name: "Ithoriel", origin: "town:t1@412", maker: "e1", read: true, seed: 0 });
    expect(lue.props).toBeUndefined();
  });

  it("un objet sans nom ni provenance n'a pas d'inscription", () => {
    const nue = epee("a", made(), { identified: undefined });
    expect(vue(nue)).toBe(nue);
  });
});

it("V4-407 — un objet non reconnu joue ses effets constants, et tait le sort qu'il enferme", () => {
  const lire = (i: InventoryItem) => objetAssemble(i, { source: "s", label: "l", arme: null, armure: false })!;
  const props = [{ key: "warding", set: { tier: 1 } }, { key: "stored_spell" }];
  const inconnue = lire(epee("a", made({ props })));
  expect(inconnue.modifiers.some((m) => m.target === "ac" && m.value === 1)).toBe(true);
  expect(inconnue.equipement.spells).toBeUndefined();
  expect(lire(epee("a", made({ props }), { identified: undefined })).equipement.spells).toHaveLength(1);
});

it("V4-407 — la phrase dit jauger, reconnaître ou lire", () => {
  const dit = (t: string) => gesteDeSavoir(t);
  expect([dit("Je jauge l'épée du brigand."), dit("J'évalue la facture de la hache."), dit("J'examine l'épée longue."), dit("Je lis l'inscription de la lame."), dit("Je déchiffre les runes de la garde."), dit("J'estime qu'il ment."), dit("Je frappe le loup.")]).toEqual([
    "jauger", "jauger", "reconnaitre", "lire", "lire", null, null,
  ]);
});
