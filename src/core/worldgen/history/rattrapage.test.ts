import { describe, expect, it } from "vitest";
import type { AbstractWorld } from "../world";
import { MONDE_ESSAI } from "./mondeEssai";
import { simulateHistory } from "./simulate";
import { rattraper, rattraperLesVilles, villesAuMemePas } from "./rattrapage";
import { avecLaNatureDe, natureDuPresent } from "./present";
import { mondeDeLaPartieDe } from "./absence";
import { avancerDUnAn } from "./sim/pas";
import { depuisInstantane, versInstantane, type SimSnapshot } from "./sim/instantane";

const instantaneDe = (world: AbstractWorld): SimSnapshot => simulateHistory(world, { years: 300, instantane: true }).instantane!;
const present = instantaneDe(MONDE_ESSAI);
const AN = present.etat.year;

describe("rattraper (V3.2-201) : une ville à la saison", () => {
  it("même ville, même date : même rattrapage ; revenir le lendemain ne tire rien de neuf", () => {
    const a = rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN, saison: 3 }, graineDePartie: 4 });
    const b = rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN, saison: 3 }, graineDePartie: 4 });
    expect(a).toEqual(b);
    expect(a.changements.saisons).toBe(3);
    const lendemain = rattraper({ instantane: a.instantane, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN, saison: 3 }, graineDePartie: 4 });
    expect(lendemain.changements.saisons).toBe(0);
    expect(lendemain.instantane).toEqual(a.instantane);
  });

  it("la saison en cours n'est pas faite, et l'année suivante ne se rattrape pas avant que le monde l'ait vécue", () => {
    expect(rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN, saison: 0 }, graineDePartie: 1 }).changements.saisons).toBe(0);
    expect(rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN + 3, saison: 2 }, graineDePartie: 1 }).changements.saisons).toBe(4);
  });

  it("ne modifie aucune autre ville", () => {
    const r = rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-berton", jusqua: { annee: AN + 1, saison: 0 }, graineDePartie: 2 });
    const avant = depuisInstantane(present);
    const apres = depuisInstantane(r.instantane);
    const i = avant.sites.findIndex((s) => s.id === "v-berton");
    avant.sites.forEach((_, j) => {
      if (j === i) return;
      expect(apres.population.pop[j]).toBe(avant.population.pop[j]);
      expect(apres.recoltes.stock[j]).toBe(avant.recoltes.stock[j]);
      expect(apres.catastrophes.maladeJusqua[j]).toBe(avant.catastrophes.maladeJusqua[j]);
    });
    expect(apres.rattrapage?.faitJusqua[i]).toBe((AN + 1) * 4);
    expect(apres.recoltes.stock[i]).not.toBe(avant.recoltes.stock[i]);
  });

  it("une épidémie partie d'une ville voisine peut avoir atteint la ville à l'arrivée, à la bonne saison", () => {
    // Ostral est malade à la fin de l'année passée ; Pellemont, reliée, est saine.
    const base = depuisInstantane(present);
    const ostral = base.sites.findIndex((s) => s.id === "v-ostral");
    const berton = base.sites.findIndex((s) => s.id === "v-pellemont");
    base.catastrophes.epidemies = [{ origine: ostral, debut: AN - 1, virulence: 0.2, villes: [ostral], malades: 1, morts: 1000, cause: "densite" }];
    base.catastrophes.maladeJusqua[ostral] = AN;
    base.catastrophes.epidemieDe[ostral] = 0;
    base.catastrophes.maladeJusqua[berton] = null;
    base.catastrophes.immuniseJusqua[berton] = null;
    const malade = versInstantane(base);
    let vu = false;
    for (let graine = 1; graine < 200 && !vu; graine++) {
      const toute = rattraper({ instantane: malade, world: MONDE_ESSAI, siteId: "v-pellemont", jusqua: { annee: AN + 1, saison: 0 }, graineDePartie: graine });
      const fleau = toute.changements.fleaux.find((f) => f.genre === "epidemic");
      if (!fleau) continue;
      vu = true;
      expect(toute.changements.malade).toBe(true);
      const saison = ["printemps", "ete", "automne", "hiver"].indexOf(fleau.saison);
      // Arrivé avant cette saison : pas encore malade ; arrivé après : malade.
      const tot = rattraper({ instantane: malade, world: MONDE_ESSAI, siteId: "v-pellemont", jusqua: { annee: AN, saison }, graineDePartie: graine });
      expect(tot.changements.fleaux.some((f) => f.genre === "epidemic")).toBe(false);
      if (saison < 3) {
        const juste = rattraper({ instantane: malade, world: MONDE_ESSAI, siteId: "v-pellemont", jusqua: { annee: AN, saison: saison + 1 }, graineDePartie: graine });
        expect(juste.changements.malade).toBe(true);
      }
      // Le registre de l'épidémie compte la ville.
      expect(depuisInstantane(toute.instantane).catastrophes.epidemies[0]!.villes).toContain(berton);
    }
    expect(vu).toBe(true);
  });

  it("l'année suivante du monde ne contredit pas le rattrapage : une ville isolée finit l'année comme sans rattrapage (à 1 % près)", () => {
    const isole: AbstractWorld = { ...MONDE_ESSAI, links: [] };
    const snap = instantaneDe(isole);
    for (const graine of [1, 2, 3, 4, 5]) {
      const monde = mondeDeLaPartieDe(isole, graine);
      for (const site of isole.sites) {
        const sans = avancerDUnAn(depuisInstantane(snap), monde, AN).state;
        const r = rattraper({ instantane: snap, world: isole, siteId: site.id, jusqua: { annee: AN + 1, saison: 0 }, graineDePartie: graine });
        const avec = avancerDUnAn(depuisInstantane(r.instantane), monde, AN).state;
        const i = sans.sites.findIndex((s) => s.id === site.id);
        if (!sans.sites[i]!.founded) continue;
        expect(Math.abs(avec.population.pop[i]! - sans.population.pop[i]!) / sans.population.pop[i]!).toBeLessThan(0.01);
        expect(avec.catastrophes.maladeJusqua[i]).toBe(sans.catastrophes.maladeJusqua[i]);
        expect(avec.recoltes.famineDebut[i]).toBe(sans.recoltes.famineDebut[i]);
      }
    }
  });

  it("le pas annuel garde les fléaux du rattrapage : une tempête rattrapée reste dans l'événement de sa région, sans morts en double", () => {
    const cote: AbstractWorld = { ...MONDE_ESSAI, sites: MONDE_ESSAI.sites.map((s) => (s.id === "v-berton" ? { ...s, settlement: { ...s.settlement, climate: { coastal: true } } } : s)) };
    const snap = instantaneDe(cote);
    let vu = false;
    for (let graine = 1; graine < 1000 && !vu; graine++) {
      const r = rattraper({ instantane: snap, world: cote, siteId: "v-berton", jusqua: { annee: AN, saison: 3 }, graineDePartie: graine });
      if (!r.changements.fleaux.some((f) => f.genre === "storm")) continue;
      vu = true;
      const monde = mondeDeLaPartieDe(cote, graine);
      const sans = avancerDUnAn(depuisInstantane(snap), monde, AN);
      const avec = avancerDUnAn(depuisInstantane(r.instantane), monde, AN);
      const tempete = avec.events.find((e) => e.kind === "storm");
      expect(tempete && tempete.kind === "storm" && tempete.siteIds).toContain("v-berton");
      // Sans rattrapage, le pas annuel aurait frappé la même tempête : mêmes tirages.
      expect(sans.events.some((e) => e.kind === "storm" && e.siteIds.includes("v-berton"))).toBe(true);
      const i = sans.state.sites.findIndex((s) => s.id === "v-berton");
      expect(Math.abs(avec.state.population.pop[i]! - sans.state.population.pop[i]!) / sans.state.population.pop[i]!).toBeLessThan(0.02);
    }
    expect(vu).toBe(true);
  });

  it("V4-79 : à l'automne d'une famine, le gibier du pays baisse, et le résumé du monde le retient ; le pas annuel ne le refait pas", () => {
    const base = depuisInstantane(present);
    const i = base.sites.findIndex((s) => s.id === "v-berton");
    base.nature!.gibier[i] = 1;
    base.recoltes.stock[i] = 0;
    base.population.pop[i] *= 3;
    const instantane = versInstantane(base);
    const ete = rattraper({ instantane, world: MONDE_ESSAI, siteId: "v-berton", jusqua: { annee: AN, saison: 2 }, graineDePartie: 1 });
    expect(depuisInstantane(ete.instantane).nature!.gibier[i]).toBe(1);
    const hiver = rattraper({ instantane, world: MONDE_ESSAI, siteId: "v-berton", jusqua: { annee: AN, saison: 3 }, graineDePartie: 1 });
    expect(hiver.changements.famine).toBe("commence");
    const g = depuisInstantane(hiver.instantane).nature!.gibier[i]!;
    expect(g).toBeLessThan(0.7);
    expect(hiver.changements.nature![0]).toBe(Math.round(g * 10));
    const suivant = avancerDUnAn(depuisInstantane(hiver.instantane), mondeDeLaPartieDe(MONDE_ESSAI, 1), AN).state;
    expect(suivant.nature!.gibier[i]).toBe(g);

    const resume = simulateHistory(MONDE_ESSAI, { years: 300 }).summary!;
    const apres = avecLaNatureDe(resume, "v-berton", hiver.changements.nature);
    expect(natureDuPresent(apres, "v-berton")).toEqual({ gibier: hiver.changements.nature![0] / 10, predateurs: hiver.changements.nature![1] / 10 });
    expect(natureDuPresent(avecLaNatureDe(apres, "v-berton", null), "v-berton")).toBeNull();
  });
});

/** Les chemins où deux états diffèrent de plus qu'un arrondi (1 ‰, ou cinq unités) ; les valeurs non numériques doivent être égales. */
function ecartsAuDelaDe(a: unknown, b: unknown, chemin = "", ecarts: string[] = []): string[] {
  if (typeof a === "number" && typeof b === "number") {
    if (Math.abs(a - b) > Math.max(5, 0.001 * Math.abs(b))) ecarts.push(`${chemin}: ${a} / ${b}`);
  } else if (a !== null && b !== null && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) ecartsAuDelaDe((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${chemin}.${k}`, ecarts);
  } else if (a !== b) ecarts.push(`${chemin}: ${String(a)} / ${String(b)}`);
  return ecarts;
}

describe("V4-286 — les villes voisines au même pas", () => {
  it("rattraper une ville seule ou dans un groupe d'une : même instantané", () => {
    const seule = rattraper({ instantane: present, world: MONDE_ESSAI, siteId: "v-hornver", jusqua: { annee: AN, saison: 3 }, graineDePartie: 4 });
    const groupe = rattraperLesVilles({ instantane: present, world: MONDE_ESSAI, siteIds: ["v-hornver"], jusqua: { annee: AN, saison: 3 }, graineDePartie: 4 });
    expect(groupe.instantane).toEqual(seule.instantane);
    expect(groupe.changements).toEqual([seule.changements]);
  });

  it("la ville et ses voisines rattrapent ensemble ; trois pas d'une saison donnent le même monde qu'un pas de trois (à l'arrondi de l'instantané près)", () => {
    const villes = ["v-hornver", "v-berton", "v-pellemont"];
    for (const graine of [1, 2, 3]) {
      const dunCoup = rattraperLesVilles({ instantane: present, world: MONDE_ESSAI, siteIds: villes, jusqua: { annee: AN, saison: 3 }, graineDePartie: graine });
      let pas = present;
      for (const saison of [1, 2, 3]) pas = rattraperLesVilles({ instantane: pas, world: MONDE_ESSAI, siteIds: villes, jusqua: { annee: AN, saison }, graineDePartie: graine }).instantane;
      // L'instantané arrondit à l'unité ce qui dépasse cent (sim/instantane.ts) : à chaque écriture, un grain d'écart.
      expect(ecartsAuDelaDe(depuisInstantane(pas), depuisInstantane(dunCoup.instantane))).toEqual([]);
      const etat = depuisInstantane(dunCoup.instantane);
      for (const id of villes) expect(etat.rattrapage?.faitJusqua[etat.sites.findIndex((s) => s.id === id)]).toBe(AN * 4 + 3);
    }
  });

  it("l'ordre des villes ne change rien : chaque saison passe pour toutes avant la suivante", () => {
    const a = rattraperLesVilles({ instantane: present, world: MONDE_ESSAI, siteIds: ["v-hornver", "v-berton", "v-ostral"], jusqua: { annee: AN, saison: 3 }, graineDePartie: 9 });
    const b = rattraperLesVilles({ instantane: present, world: MONDE_ESSAI, siteIds: ["v-ostral", "v-berton", "v-hornver"], jusqua: { annee: AN, saison: 3 }, graineDePartie: 9 });
    expect(depuisInstantane(b.instantane).population.pop).toEqual(depuisInstantane(a.instantane).population.pop);
  });

  it("dix pas d'une saison, années passées comprises, donnent le même monde qu'un rattrapage d'un coup (à 1 % près)", () => {
    const isole: AbstractWorld = { ...MONDE_ESSAI, links: [] };
    const snap = instantaneDe(isole);
    const villes = isole.sites.map((s) => s.id);
    for (const graine of [1, 2]) {
      const monde = mondeDeLaPartieDe(isole, graine);
      // Pas à pas : dix arrivées, une par saison ; le pas annuel passe à chaque nouvelle année.
      let pas = snap;
      let annee = AN;
      for (let k = 1; k <= 10; k++) {
        const t = AN * 4 + k;
        while (Math.floor(t / 4) > annee) {
          pas = versInstantane(avancerDUnAn(depuisInstantane(pas), monde, annee).state);
          annee++;
        }
        pas = rattraperLesVilles({ instantane: pas, world: isole, siteIds: villes, jusqua: { annee: Math.floor(t / 4), saison: t % 4 }, graineDePartie: graine }).instantane;
      }
      // D'un coup : les mêmes années passent, puis un seul rattrapage.
      let coup = snap;
      for (let y = AN; y < annee; y++) coup = versInstantane(avancerDUnAn(depuisInstantane(coup), monde, y).state);
      coup = rattraperLesVilles({ instantane: coup, world: isole, siteIds: villes, jusqua: { annee, saison: (AN * 4 + 10) % 4 }, graineDePartie: graine }).instantane;
      const a = depuisInstantane(pas);
      const b = depuisInstantane(coup);
      a.sites.forEach((s, i) => {
        if (!s.founded) return;
        // À 1 % près, ou deux âmes près pour un hameau.
        expect(Math.abs(a.population.pop[i]! - b.population.pop[i]!)).toBeLessThanOrEqual(Math.max(2, 0.01 * b.population.pop[i]!));
        expect(a.catastrophes.maladeJusqua[i]).toBe(b.catastrophes.maladeJusqua[i]);
        expect(a.recoltes.famineDebut[i]).toBe(b.recoltes.famineDebut[i]);
      });
    }
  });
});

describe("V4-286 — les voisines d'une ville", () => {
  it("à quelques jours de route, la ville d'abord, dix voisines au plus", () => {
    const v = villesAuMemePas(MONDE_ESSAI, "v-hornver");
    expect(v[0]).toBe("v-hornver");
    expect(v.length).toBeLessThanOrEqual(11);
    expect(new Set(v).size).toBe(v.length);
    expect(villesAuMemePas({ ...MONDE_ESSAI, links: [] }, "v-hornver")).toEqual(["v-hornver"]);
  });
});
