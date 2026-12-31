import { describe, expect, it } from "vitest";
import { direLeGeste, direLIncompris } from "@/src/i18n/barriereFr";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { Parler } from "../worldgen/parlers";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { ecouteDe, GESTES_SANS_MOTS, gesteSansMots, peutLuiParler, saisitLesNuances, saisitSesParoles } from "./barriereDeLaLangue";
import type { SceneState } from "./scene";

/** V4-378 — ce qui passe quand on ne se comprend pas. */

const vrien: Parler = { key: "c-vrie", name: "Vriens" };
const orant: Parler = { key: "c-rite", name: "Orants" };
const fille: Parler = { key: "c-vrie-2", name: "Vrelins", from: "c-vrie" };
const scene = (langues: object | null, x: object = {}): SceneState =>
  ({
    locationId: "auberge", time: { day: 10, hour: 19, minute: 0 }, present: [], sketches: [],
    life: { locationId: "auberge", cityId: "v", placeType: "tavern", workers: [], computed: [], news: [], settlement: { ...MONDE_ESSAI.sites[0]!.settlement, population: 500, peoples: [{ key: "c-vrie", share: 1000 }], history_present: langues ? { languages: { people: vrien } } : {} } as unknown as SettlementBlockData },
    langues: { pj: { origine: orant, choisies: [], regles: [], dites: [], ...langues } },
    ...x,
  }) as unknown as SceneState;
const de = (l: object | null, v: object = {}) => ecouteDe(scene(l), "pj", { id: "e1", ...v });

describe("ce qui passe", () => {
  it("rien, à demi, tout", () => {
    const rien = de({});
    expect([rien, peutLuiParler(rien), saisitSesParoles(rien), saisitLesNuances(rien)]).toEqual([{ parle: "none", entend: "none", langue: vrien, par: null }, false, false, false]);
    const demi = de({ origine: fille });
    expect([peutLuiParler(demi), saisitSesParoles(demi), saisitLesNuances(demi)]).toEqual([true, true, false]);
    expect(saisitLesNuances(de({ origine: vrien }))).toBe(true);
  });
  it("Compréhension des langues : il entend tout, et ne sait rien demander ; Don des langues : tout passe", () => {
    expect(de({ sort: "understands" })).toMatchObject({ parle: "none", entend: "fluent" });
    expect(de({ sort: "speaks" })).toMatchObject({ parle: "fluent", entend: "fluent" });
    expect(de({ sort: "speaks" }, { langues: "—" })).toMatchObject({ parle: "none", entend: "none", langue: null });
  });
  it("au réglage simple, la question ne se pose pas", () => {
    const e = de(null);
    expect([e, peutLuiParler(e), saisitSesParoles(e), saisitLesNuances(e)]).toEqual([null, true, true, true]);
  });
});

describe("les cinq gestes sans mots", () => {
  it.each([
    ["J'achète une bière.", "buy"], ["Je lui montre la lettre cachetée.", "show"], ["Je tends le médaillon à Bran.", "show"], ["Je paie l'aubergiste.", "pay"], ["Je pose trois pièces sur le comptoir.", "pay"],
    ["Je salue Bran.", "greet"], ["Je fais signe à la garde.", "greet"], ["Je désigne la porte du fond.", "point"], ["Je demande où est le forgeron.", null], ["Je tends l'oreille.", null],
  ])("« %s » : %s", (phrase, geste) => expect(gesteSansMots(phrase)).toBe(geste));
  it("chacun a ses phrases, sans trou", () => {
    for (const g of GESTES_SANS_MOTS) for (let i = 0; i < 6; i++) expect(direLeGeste(g, "Bran", i)).toMatch(/^(?!.*[{}]).*Bran.*\.$/);
  });
});

describe("ce que le moteur dit d'une réponse incomprise", () => {
  const dit = (langue: Parler | null, mots: string[] = []) => Array.from({ length: 12 }, (_, graine) => direLIncompris({ nom: "Bran", langue, mots, graine }));
  it("la langue, et des sons au cran des langues du monde", () => {
    for (const t of dit(vrien, ["vesh", "ta", "oru"])) expect(t).toMatch(/dans la langue du peuple de Vriens.*« vesh ta oru »\.$/);
  });
  it("le nom de la langue seulement, au cran des règles", () => {
    for (const t of dit({ key: "dwarvish", name: "Nain" })) expect(t).toMatch(/ en nain/);
    for (const t of dit({ key: "elvish", name: "Elfique" })) expect(t).toMatch(/ en elfique/);
    for (const t of dit({ key: "elvish", name: "Elfique" })) expect(t).not.toMatch(/[«{}]/);
  });
  it("personne ne parle : aucune langue ne se nomme", () => expect(new Set(dit(null))).toEqual(new Set(["Bran ne répond pas : aucune langue ne passe entre eux."])));
});
