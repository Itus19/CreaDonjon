import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "./mondeEssai";
import { simulateHistory } from "./simulate";
import { rattraper } from "./rattrapage";
import { laVisite, phraseDuChangement } from "./visite";
import { depuisInstantane, versInstantane } from "./sim/instantane";
import { startCalendar } from "../../calendar/startDate";
import { saisonDeLaSimulation } from "../../rules/scene";

const present = simulateHistory(MONDE_ESSAI, { years: 300, instantane: true }).instantane!;
const AN = present.etat.year;

describe("laVisite (V3.2-201) : ce qui a changé depuis la dernière visite", () => {
  it("première visite : rien à comparer, la visite est gardée", () => {
    const v = laVisite({ instantane: present, world: MONDE_ESSAI, siteId: "v-berton", quand: AN * 4, avant: null, rattrapage: null });
    expect(v?.visibles).toEqual([]);
    expect(v?.secret).toBeNull();
    expect(v?.visite.quand).toBe(AN * 4);
  });

  it("revenir sans que rien n'ait changé ne dit rien", () => {
    const premiere = laVisite({ instantane: present, world: MONDE_ESSAI, siteId: "v-berton", quand: AN * 4, avant: null, rattrapage: null })!;
    const retour = laVisite({ instantane: present, world: MONDE_ESSAI, siteId: "v-berton", quand: AN * 4 + 1, avant: premiere.visite, rattrapage: null })!;
    expect(retour.visibles).toEqual([]);
  });

  it("une épidémie venue d'une voisine, un incendie et une ville qui se vide se voient ; la cause lointaine reste au MJ", () => {
    const base = depuisInstantane(present);
    const i = base.sites.findIndex((s) => s.id === "v-pellemont");
    const ostral = base.sites.findIndex((s) => s.id === "v-ostral");
    base.catastrophes.maladeJusqua[i] = null;
    base.recoltes.famineDebut[i] = null;
    base.fleaux[i] = base.fleaux[i]!.filter(([, g]) => g !== "fire");
    const avant = laVisite({ instantane: versInstantane(base), world: MONDE_ESSAI, siteId: "v-pellemont", quand: AN * 4, avant: null, rattrapage: null })!.visite;
    base.catastrophes.epidemies.push({ origine: ostral, debut: AN, virulence: 0.2, villes: [ostral, i], malades: 2, morts: 10, cause: "densite" });
    base.catastrophes.maladeJusqua[i] = AN;
    base.catastrophes.epidemieDe[i] = base.catastrophes.epidemies.length - 1;
    base.fleaux[i] = [[AN, "fire", 0.9], ...base.fleaux[i]!];
    base.population.pop[i] = Math.round(avant.population * 0.7);
    const retour = laVisite({ instantane: versInstantane(base), world: MONDE_ESSAI, siteId: "v-pellemont", quand: AN * 4 + 2, avant, rattrapage: null })!;
    expect(retour.visibles).toEqual(expect.arrayContaining([{ genre: "population", sens: "baisse" }, { genre: "epidemie", etat: "commence" }, { genre: "fleau", fleau: "fire", annee: AN, saison: null }]));
    expect(retour.secret).toContain("venue de Ostral");
    // Ce que le personnage entend ne nomme pas la ville d'origine.
    for (const c of retour.visibles) expect(phraseDuChangement(c, "Pellemont")).not.toContain("Ostral");
  });

  it("le fléau rattrapé dit sa saison", () => {
    const avant = laVisite({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", quand: AN * 4, avant: null, rattrapage: null })!.visite;
    for (let graine = 1; graine < 300; graine++) {
      const r = rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN, saison: 3 }, graineDePartie: graine });
      const fleau = r.changements.fleaux.find((f) => f.genre !== "epidemic");
      if (!fleau) continue;
      const v = laVisite({ instantane: r.instantane, world: MONDE_ESSAI, siteId: "v-hornver", quand: AN * 4 + 3, avant, rattrapage: r.changements })!;
      const vu = v.visibles.find((c) => c.genre === "fleau" && c.fleau === fleau.genre);
      if (!vu) continue;
      expect(vu).toMatchObject({ annee: AN, saison: fleau.saison });
      return;
    }
    throw new Error("aucun fléau rattrapé sur 300 graines");
  });
});

describe("saisonDeLaSimulation (V3.2-201)", () => {
  const cal = startCalendar("gregorian", { mode: "exact", month: 1, day: 1 }, 1200, 1);
  it("l'hiver du début de l'année ne compte rien, celui de la fin compte trois saisons", () => {
    expect(saisonDeLaSimulation(1, cal)).toEqual({ annee: 1200, saison: 0 });
    expect(saisonDeLaSimulation(120, cal)).toEqual({ annee: 1200, saison: 0 }); // fin avril : printemps
    expect(saisonDeLaSimulation(200, cal)).toEqual({ annee: 1200, saison: 1 }); // mi-juillet : été
    expect(saisonDeLaSimulation(290, cal)).toEqual({ annee: 1200, saison: 2 }); // mi-octobre : automne
    expect(saisonDeLaSimulation(360, cal)).toEqual({ annee: 1200, saison: 3 }); // fin décembre : hiver
    expect(saisonDeLaSimulation(366, cal)).toEqual({ annee: 1201, saison: 0 });
  });
});
