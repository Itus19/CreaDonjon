import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "./history/mondeEssai";
import { simulateHistory } from "./history/simulate";
import { livreDuLieu } from "./history/livresAnciens";
import type { LieuDAventure } from "./history/lieuxAventure";
import { zParlersDeVille } from "./parlers";
import { parlersDeLaVilleSelonLesRegles } from "./parlersDesRegles";
import { villeAuPresent } from "./toWorldExport";

/** V4-376 — les langues d'une ville comme dans les règles. */

describe("les langues d'une ville selon les règles", () => {
  const ville = (peoples: { share: number; species?: string }[], x: { population?: number; route?: boolean } = {}) => parlersDeLaVilleSelonLesRegles({ peoples, population: x.population ?? 3_000, route: x.route ?? true });

  it("le commun pour le commerce et la cour, la langue de l'espèce la plus nombreuse entre soi, celles qui comptent en plus", () => {
    const v = ville([{ share: 30 }, { share: 40, species: "dwarf" }, { share: 20, species: "dwarf" }, { share: 7, species: "elf" }, { share: 3, species: "orc" }]);
    expect([v.people.key, v.trade?.key, v.court?.key, v.others?.map((x) => x.key), v.rules]).toEqual(["dwarvish", "common", "common", ["elvish"], 1]);
    expect(zParlersDeVille.safeParse(v).success).toBe(true);
  });
  it("deux peuples humains ensemble l'emportent sur les nains ; une ville sans peuple connu parle le commun", () => {
    expect(ville([{ share: 40, species: "dwarf" }, { share: 30 }, { share: 30 }]).people.key).toBe("common");
    expect(ville([]).people.key).toBe("common");
  });
  it("un hameau d'une autre espèce, sans route, est à part ; un hameau humain ou sur une route, non", () => {
    const nains = [{ share: 100, species: "dwarf" }];
    expect(ville(nains, { population: 120, route: false }).isolated).toBe(1);
    expect(ville(nains, { population: 120 }).isolated).toBeUndefined();
    expect(ville(nains, { route: false }).isolated).toBeUndefined();
    expect(ville([{ share: 100 }], { population: 120, route: false }).isolated).toBeUndefined();
  });
});

describe("au cran des règles, l'histoire ne garde rien", () => {
  const nain = { key: "dwarf", name: "Nain", lifespan: 350, adult: 50 };
  const monde = { ...MONDE_ESSAI, cultures: MONDE_ESSAI.cultures.map((c) => ({ ...c, species: nain })) };
  const simple = simulateHistory(monde, { years: 200 }).summary!;
  const regles = simulateHistory({ ...monde, langues: "rules" }, { years: 200 }).summary!;
  it("le résumé est identique, la page dit les langues", () => {
    expect(regles).toEqual(simple);
    const pages = monde.sites.map((s) => villeAuPresent(s, regles, { ...monde, langues: "rules" }).history_present?.languages);
    expect(pages.some((p) => p?.people.key === "dwarvish" && p.trade?.key === "common")).toBe(true);
    expect(monde.sites.every((s) => villeAuPresent(s, simple, monde).history_present?.languages === undefined)).toBe(true);
  });
  it("un livre ancien est écrit dans la langue d'une espèce", () => {
    const lieu = { id: "l", genre: "temple", ruinSiteId: null, anchorSiteId: monde.sites[0]!.id } as unknown as LieuDAventure;
    const savant = { ...regles, present: { ...regles.present!, knowledge: 1 as const } };
    const livres = Array.from({ length: 40 }, (_, i) => livreDuLieu({ ...lieu, id: `l${i}` }, { ...monde, langues: "rules" }, savant)).filter((x) => x !== null);
    expect(livres.length).toBeGreaterThan(0);
    for (const l of livres) expect(l.language.key).toBe("dwarvish");
  });  it("la langue que le jeu de règles donne à une espèce entre dans les villes et dans les livres (V4-420)", () => {
    const language = { key: "regle:aasimarien", name: "Aasimarien" };
    const ange = { ...monde, langues: "rules" as const, cultures: monde.cultures.map((c) => ({ ...c, species: { ...nain, key: "aasimar", language } })) };
    const present = ange.sites.map((s) => villeAuPresent(s, regles, ange).history_present).find((p) => p?.ancestry && p.languages?.people.key === language.key);
    expect(present?.languages?.trade?.key).toBe("common");
    expect(present?.ancestry?.peoples[0]).toMatchObject({ species: "aasimar", language });
    const lieu = { id: "l", genre: "temple", ruinSiteId: null, anchorSiteId: ange.sites[0]!.id } as unknown as LieuDAventure;
    const livres = Array.from({ length: 40 }, (_, i) => livreDuLieu({ ...lieu, id: `l${i}` }, ange, { ...regles, present: { ...regles.present!, knowledge: 1 as const } })).filter((x) => x !== null);
    expect(new Set(livres.map((l) => l.language.name))).toEqual(new Set(["Aasimarien"]));
  });
});
