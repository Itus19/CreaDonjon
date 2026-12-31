import { describe, expect, it } from "vitest";
import { givenName } from "./lineages";
import { grandMonde } from "./grandMondeEssai";
import { MONDE_ESSAI } from "./mondeEssai";
import { simulateHistory } from "./simulate";
import { chronicleToTimelineEntries } from "./timeline";
import { histoireDe } from "./histoire";
import { presentDe, presentPourLaVille } from "./present";
import { successionsApres } from "./apres";
import { figurantDeSecours } from "../../generators/figurantDeSecours";
import { langueDuLieu } from "../../rules/sceneLife";
import type { SceneState } from "../../rules/scene";
import { SeededRng } from "../../dice/rng";
import { languesDesEtats, languesDuMonde } from "../langue";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";

/** Le grand monde, avec un peuple par État : les conquêtes y changent la langue du maître. */
function mondeAuxPeuples(): AbstractWorld {
  const m = grandMonde();
  return {
    ...m,
    cultures: Array.from({ length: 9 }, (_, k) => ({ id: `c-${k}`, name: `Peuple ${k}` })),
    states: m.states.map((s, k) => ({ ...s, cultureId: `c-${k}` })),
    sites: m.sites.map((s, i) => ({ ...s, cultureId: `c-${i % 9}` })),
  };
}

describe("les noms de l'histoire, dans la langue de chaque peuple (V4-37)", () => {
  // Une ville renommée est rare, et trois mondes sur dix n'en ont aucune : la graine en donne quatre.
  const world = { ...mondeAuxPeuples(), seed: deriveSeed(grandMonde().seed, "noms", 1) };
  const c = simulateHistory(world, { years: 1_000 });
  const anciens = c.summary!.oldNames!;

  it("des villes ont perdu leur nom avec leur maître, et la chaîne finit au nom de la carte", () => {
    expect(anciens.length).toBeGreaterThan(0);
    expect(anciens.length).toBeLessThan(world.sites.length / 2);
    const noms = new Set(world.sites.map((s) => s.name));
    for (const [, , nom] of anciens) expect(noms.has(nom)).toBe(false);
    for (const s of world.sites) {
      const siens = c.events.filter((e) => e.kind === "town_renamed" && e.siteId === s.id);
      const dernier = siens.at(-1);
      if (dernier?.kind === "town_renamed" && anciens.filter(([id]) => id === s.id).length === siens.length) expect(dernier.to).toBe(s.name);
    }
    expect(simulateHistory(world, { years: 1_000 }).summary!.oldNames).toEqual(anciens);
  });

  it("la page d'une ville dit son nom d'avant, la frise aussi quand le tamis l'a gardé", () => {
    const [siteId, , nom] = anciens[0];
    const frise = chronicleToTimelineEntries(c, world);
    expect(histoireDe({ kind: "ville", siteId }, c.summary!, frise, world).some((l) => l.text.includes(nom))).toBe(true);
    const gardee = c.events.find((e) => e.kind === "town_renamed");
    if (gardee?.kind === "town_renamed") expect(frise.some((e) => e.title.startsWith(`${gardee.from} devient ${gardee.to}`))).toBe(true);
  });

  it("les souverains d'un État portent des noms de sa langue", () => {
    const langues = languesDesEtats(world);
    for (const [stateId, langue] of langues) {
      const prenoms = c.lineages.rulers.filter((r) => r.stateId === stateId).map((r) => r.name.split(" ")[0]);
      for (const p of prenoms) expect(langue.people.some((t) => p.toLowerCase().endsWith(t)), `${p} (${stateId})`).toBe(true);
    }
  });

  it("après le présent aussi, et sans langue les noms restent ceux d'avant", () => {
    const etat = { id: "s-0", name: "État 0" };
    const base = { regnes: { "s-0": { stateId: "s-0", ordinal: 1, houseId: "orsel", houseName: "Orsel", name: "Alric Orsel" } }, etats: [etat], depuisAnnee: 1200, mois: 1_200, graine: 4, depuisJour: 1, maisons: [] };
    const langues = languesDesEtats(world);
    const r = successionsApres({ ...base, langues });
    expect(r.successions.length).toBeGreaterThan(0);
    for (const s of r.successions) expect(langues.get("s-0")!.people.some((t) => s.nouveau.split(" ")[0].toLowerCase().endsWith(t))).toBe(true);
    expect(givenName(new SeededRng(3), null)).toBe(givenName(new SeededRng(3)));
  });

  it("une personne croisée en ville reçoit un nom de la langue du lieu", () => {
    const site = world.sites.find((s) => c.summary!.towns.some((t) => t[0] === s.id && t[8].length > 0))!;
    const present = presentPourLaVille(presentDe(site.id, c.summary, site.regionId)!);
    expect([...languesDuMonde(world).values()]).toContainEqual(present.tongue);
    const scene = { locationId: "auberge", life: { locationId: "auberge", settlement: { history_present: present } } } as unknown as SceneState;
    const langue = langueDuLieu(scene);
    expect(langue).toEqual(present.tongue);
    expect(langue!.people.some((t) => figurantDeSecours(5, langue).name.toLowerCase().endsWith(t))).toBe(true);
    expect(langueDuLieu({ ...scene, locationId: "route" } as SceneState)).toBeNull();
    expect(langueDuLieu(null)).toBeNull();
  });

  it("un monde de cinq villes tourne sans rien renommer d'impossible", () => {
    expect(() => simulateHistory(MONDE_ESSAI, { years: 500 })).not.toThrow();
  });
});
