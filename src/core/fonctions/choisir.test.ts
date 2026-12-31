import { describe, expect, it } from "vitest";
import type { VieSuivie } from "../worldgen/filDeVieEtat";
import { caractereDe, ceQuElleTient, deciderDUneSaison, fonctionDe, gererJusqua, type Caractere, type Situation } from "./choisir";
import { tetesDe } from "../economie/troupeau";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { zGestion, type Gestion } from "./fonction";
import type { VilleDesFonctions } from "./ville";

const ville = (p: Partial<VilleDesFonctions> = {}): VilleDesFonctions => ({ services: null, population: 8_000, landlord: "houses", secteurs: {}, impot: null, selection: "birth", occupee: false, enclot: false, port: false, guerre: false, famine: false, epidemie: false, ...p });
const s = (v: Partial<VilleDesFonctions> = {}, p: Partial<Situation> = {}): Situation => ({ ville: ville(v), marche: null, enFace: null, gene: false, ...p });
const vie = (metier: string, p: Partial<VieSuivie> = {}, bourse = 3): VieSuivie => ({
  id: "odile", nom: "Odile", ville: "v", seed: 7, depuis: 100, depart: { bourse, dette: 0, toit: "own", travail: "steady", metier, sante: "well", faim: false, cran: 0, epuisees: [], repit: false, choc: false, absente: null, unie: false, enfants: 0 },
  ordinaire: { bourse, toit: "own", travail: "steady" }, gestes: [], faits: [], ...p,
});
const maison: Gestion = { genre: "owner", objet: "house", decisions: {} };
const f = (g: Gestion) => fonctionDe({ id: "odile", nom: "Odile", ville: "v" }, g);
const apre: Caractere = { bonte: -0.8, gain: 0.9, prudence: 0.2, jamais: [] };
const bonne: Caractere = { bonte: 0.9, gain: 0.1, prudence: 0.5, jamais: [] };
const toute = (psyche: { bonte: number; argent: number }) => ({ poles: { altruism_selfishness: psyche.bonte }, valeurs: { wealth_honor: -psyche.argent }, lignes: [] });

describe("V4-301 — un PNJ choisit parmi les leviers de sa fonction", () => {
  it("ce qu'une personne tient se lit sur sa vie", () => {
    expect(ceQuElleTient(vie("artisan", { chef: true }))).toEqual({ genre: "keeper", objet: "workshop" });
    expect(ceQuElleTient(vie("artisan"))).toBeNull();
    expect(ceQuElleTient(vie("noble"))).toEqual({ genre: "owner", objet: "house" });
    expect(ceQuElleTient(vie("noble", {}, 1))).toBeNull();
    expect(ceQuElleTient(vie("pretre", { chef: true, figee: true }))).toBeNull();
  });

  it("même bien, même ville : l'une monte le loyer, l'autre le baisse quand la ville a faim, et chacune sait pourquoi", () => {
    expect(deciderDUneSaison(f(maison), apre, s(), 1)).toEqual({ levier: "rent", cran: "high", raison: "gain" });
    expect(deciderDUneSaison(f(maison), apre, s({}, { gene: true }), 1)).toMatchObject({ raison: "need" });
    expect(deciderDUneSaison(f({ ...maison, decisions: { upkeep: "good" } }), bonne, s({ famine: true }), 1)).toEqual({ levier: "rent", cran: "low", raison: "hard_times" });
  });

  it("une affaire suit sa clientèle : elle baisse ses prix quand le personnage baisse les siens en face", () => {
    const forge = f({ genre: "keeper", objet: "workshop", decisions: {} });
    const c: Caractere = { bonte: 0, gain: 0.8, prudence: 0.3, jamais: [] };
    expect(deciderDUneSaison(forge, c, s({ population: 500 }, { enFace: { mains: 6, prix: "low" } }), 1)).toEqual({ levier: "price", cran: "low", raison: "custom" });
    // Là où un corps tient le métier, il tient les prix.
    expect(deciderDUneSaison(forge, c, s({ population: 500, secteurs: { workshops: { retient: 0.4, entry: "guild_closed", owner: "guild" } } } as Partial<VilleDesFonctions>, { enFace: { mains: 6, prix: "low" } }), 1)).toBeNull();
  });

  it("une charge ne se vend pas quand une ligne rouge l'interdit", () => {
    const garde = f({ genre: "office", objet: "guard", decisions: { hand: "harsh" } });
    expect(deciderDUneSaison(garde, apre, s(), 1)).toMatchObject({ levier: "favours", cran: "taken" });
    expect(deciderDUneSaison(garde, { ...apre, jamais: ["take_bribe"] }, s(), 1)).toBeNull();
  });

  it("on la trouve telle qu'elle est : rien ne se raconte à la rencontre, puis la famine la fait changer", () => {
    const de = (v: VieSuivie, jusqua: number, famine: boolean) => gererJusqua(v, { depuis: v.depuis, jusqua, psyche: toute({ bonte: 60, argent: 0 }), ville: ville({ famine }), marche: null, commerce: null, convoites: [] });
    const odile = vie("noble");
    const a = de(odile, 104, false);
    expect(a.faits).toEqual([]);
    // Des murs à la commune : elle n'a pas de maisons à louer.
    expect(gererJusqua(odile, { depuis: 100, jusqua: 104, psyche: toute({ bonte: 60, argent: 0 }), ville: ville({ landlord: "commons" }), marche: null, commerce: null, convoites: [] }).gestion).toBeNull();
    const b = de({ ...odile, gestion: a.gestion!, depuis: 104 }, 106, true);
    expect(b.faits).toEqual([{ saison: 104, quoi: "rent:low", cause: "hard_times" }]);
    expect(b).toEqual(de({ ...odile, gestion: a.gestion!, depuis: 104 }, 106, true));
  });

  it("qui est riche et aime l'argent rachète des murs, trois au plus, et veut ceux du personnage quand il en a", () => {
    const de = (seed: number, convoites: string[]) => gererJusqua({ ...vie("noble", {}, 4), seed }, { depuis: 100, jusqua: 108, psyche: toute({ bonte: -40, argent: 60 }), ville: ville(), marche: null, commerce: null, convoites });
    const cent = Array.from({ length: 100 }, (_, k) => k);
    const achats = cent.map((k) => de(k, []).faits.filter((x) => x.quoi === "buys_house").length);
    expect(achats.filter((n) => n > 0).length).toBeGreaterThan(25);
    expect(Math.max(...achats)).toBeLessThanOrEqual(3);
    expect(cent.some((k) => de(k, ["owner:mur"]).veut === "owner:mur")).toBe(true);
    // Là où les murs ne se vendent pas, personne n'en rachète.
    expect(cent.every((k) => gererJusqua({ ...vie("noble", {}, 4), seed: k }, { depuis: 100, jusqua: 108, psyche: toute({ bonte: -40, argent: 60 }), ville: ville({ landlord: "commons" }), marche: null, commerce: null, convoites: [] }).gestion === null)).toBe(true);
  });

  it("les caractères se répartissent : ni tout le monde âpre, ni tout le monde bon", () => {
    const loyers = Array.from({ length: 400 }, (_, k) => gererJusqua({ ...vie("noble"), seed: k }, { depuis: 100, jusqua: 100, psyche: toute({ bonte: (k * 37) % 121 - 60, argent: (k * 53) % 121 - 60 }), ville: ville(), marche: null, commerce: null, convoites: [] }).gestion!.decisions.rent ?? "usual");
    const part = (x: string) => loyers.filter((l) => l === x).length / loyers.length;
    expect(part("high")).toBeGreaterThan(0.1);
    expect(part("high")).toBeLessThan(0.7);
    expect(part("usual")).toBeGreaterThan(0.2);
  });

  it("un caractère se lit sur les pôles de la personne", () => {
    expect(caractereDe(toute({ bonte: 60, argent: 60 }))).toMatchObject({ bonte: 0.6, gain: expect.closeTo(0.92), prudence: 0.5 });
  });

  it("V4-364 — au village, qui n'est pas dans le besoin élève quelques bêtes, par la règle du personnage", () => {
    const page = { ...MONDE_ESSAI.sites[0]!.settlement, population: 800 } as SettlementBlockData;
    const de = (v: VieSuivie, jusqua: number, plus: { population?: number; famine?: boolean } = {}) =>
      gererJusqua(v, { depuis: v.depuis, jusqua, psyche: toute({ bonte: 0, argent: 0 }), ville: ville({ population: 800, ...plus }), marche: null, commerce: null, convoites: [], page });
    const berger = vie("journalier", {}, 2);
    const a = de(berger, 100);
    expect(a.faits).toEqual([]);
    expect(zGestion.parse(a.gestion)).toEqual(a.gestion);
    expect(tetesDe(a.gestion!.troupeau!)).toBeGreaterThan(1);
    // Ni en grande ville, ni sans le sou.
    expect(de(berger, 100, { population: 20_000 }).gestion).toBeNull();
    expect(de(vie("journalier", {}, 1), 100).gestion).toBeNull();
    // Quatre saisons d'un coup, ou une par une : le même troupeau.
    const avec = (g: Gestion, depuis: number): VieSuivie => ({ ...berger, gestion: g, depuis });
    let pas = a.gestion!;
    for (let k = 100; k < 104; k++) pas = de(avec(pas, k), k + 1).gestion!;
    expect(de(avec(a.gestion!, 100), 104).gestion).toEqual(pas);
    // Dans le besoin, les petits se vendent, et cela se dit une fois.
    const gene = { ...avec(a.gestion!, 100), ordinaire: { ...berger.ordinaire, bourse: 3 } };
    const b = de(gene, 102);
    expect(b.faits.filter((x) => x.quoi === "young:sell")).toEqual([{ saison: 100, quoi: "young:sell", cause: "need" }]);
    expect(de({ ...gene, gestion: b.gestion!, depuis: 102 }, 104).faits.filter((x) => x.quoi === "young:sell")).toEqual([]);
    // Sur beaucoup de gens et cinq ans, quelques troupeaux périssent, la plupart tiennent.
    const fins = Array.from({ length: 100 }, (_, seed) => de({ ...berger, seed }, 108));
    const ruines = fins.filter((x) => x.ruinee).length;
    expect(ruines).toBeLessThan(30);
    for (const x of fins.filter((y) => y.ruinee)) expect(x.faits.at(-1)).toMatchObject({ quoi: "herd_gone" });
  });
});
