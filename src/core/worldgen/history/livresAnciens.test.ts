import { describe, expect, it } from "vitest";
import { zHistorySummary } from "../../schemas/blocks/historySummary";
import { zInventoryBlockData } from "../../schemas/blocks/inventory";
import type { AbstractWorld } from "../world";
import { grandMonde } from "./grandMondeEssai";
import { ceQuePorte, livreDuLieu, nomDuLivre } from "./livresAnciens";
import { blocDesRestes, contenuDuLieu, lieuxDuResume, LIVRE_DU_LIEU } from "./pagesDesLieux";
import { lieuxDAventureOf } from "./lieuxAventure";
import { simulateHistory } from "./simulate";

const monde: AbstractWorld = { ...grandMonde(), cultures: [{ id: "c-1", name: "Skips" }], sites: grandMonde().sites.map((s) => ({ ...s, cultureId: "c-1" })) };
const simple = simulateHistory(monde, { years: 500 }).summary!;
const vivant = zHistorySummary.parse(JSON.parse(JSON.stringify(simulateHistory({ ...monde, savoirs: "alive" }, { years: 500 }).summary)));
const lieux = lieuxDuResume(vivant);

describe("les livres des lieux d'aventure (V4-345)", () => {
  it("au réglage simple, aucun livre, et le résumé ne garde rien de plus", () => {
    expect(simple.ruinLore).toBeUndefined();
    expect(lieuxDuResume(simple).map((l) => livreDuLieu(l, monde, simple)).filter(Boolean)).toEqual([]);
  });
  it("au réglage vivant, quelques lieux gardent un livre : d'où il vient, sa langue, et rien de ce qu'il porte", () => {
    const livres = lieux.map((l) => livreDuLieu(l, monde, vivant)).filter((x) => x !== null);
    expect(livres.length).toBeGreaterThan(0);
    expect(livres.length).toBeLessThan(lieux.length);
    for (const l of livres) expect(Object.keys(l).sort()).toEqual(["from", "language"]);
  });
  it("le livre d'une ruine est dans la langue qu'on y parlait à sa chute, et dit si elle est morte (V4-381)", () => {
    const morte = lieuxDAventureOf(monde, { events: [{ kind: "ruin", year: 700, siteId: "h-1", stateId: null, reason: "famine", foundedYear: 500 }], ruins: [["h-1", "Kisber", ["b-3", 21]]], pastStates: [] })[0]!;
    const dans = (languages: object) => ({ ...vivant, ruinLore: [[morte.ruinSiteId!, "shipwrights"]] as typeof vivant.ruinLore, present: { ...vivant.present!, languages: { trade: [], courts: [], cults: [], scholarly: [], ...languages } as unknown as NonNullable<typeof vivant.present>["languages"] } });
    const peoples = [["c-1", "Skips", null, null, 820], ["langue:1", "Vorane", "c-1"]];
    // Sans rien de particulier, celle du peuple que la carte y met.
    expect(livreDuLieu(morte, monde, dans({ peoples }))!.language).toEqual({ key: "c-1", name: "Skips", dead: 820 });
    const autre = livreDuLieu(morte, monde, dans({ peoples, ruins: [[1, [morte.ruinSiteId]]] }))!;
    expect(autre.language).toEqual({ key: "langue:1", name: "Vorane" });
    expect(nomDuLivre(autre)).toBe("Livre ancien, dans la langue Vorane");
  });
  it("la ruine d'une ville qui tenait un savoir en garde le traité, caché dans ses restes ; il porte toujours la même chose", () => {
    const morte = lieuxDAventureOf(monde, { events: [{ kind: "ruin", year: 700, siteId: "h-1", stateId: null, reason: "famine", foundedYear: 500 }], ruins: [["h-1", "Kisber", ["b-3", 21]]], pastStates: [] })[0]!;
    const resume = { ...vivant, ruinLore: [[morte.ruinSiteId!, "shipwrights"]] as typeof vivant.ruinLore };
    expect(ceQuePorte(morte, monde, resume)).toEqual({ kind: "knowledge", knowledge: "shipwrights" });
    const bloc = zInventoryBlockData.parse(blocDesRestes(contenuDuLieu(morte, monde, resume), new Map()));
    expect(bloc.items.find((i) => i.id === LIVRE_DU_LIEU)).toMatchObject({ concealed: true, label: "Livre ancien, dans la langue du peuple de Skips", book: { from: morte.id, language: { key: "c-1" } } });
    for (const l of lieux) expect(ceQuePorte(l, monde, vivant)).toEqual(ceQuePorte(l, monde, vivant));
  });
});
