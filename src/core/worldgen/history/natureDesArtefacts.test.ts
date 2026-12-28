import { describe, expect, it } from "vitest";
import srd from "../../../../data/srd/srd-2024.json";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { zInventoryItem } from "../../schemas/blocks/inventory";
import { zTextBlockData } from "../../schemas/blocks/text";
import { artefactDuResume, artefactsOf, nombreDArtefacts, POIDS_DES_ARTEFACTS, magesDeLHistoire, pratiquaitLaMagie, type Artefact } from "./artefacts";
import type { Figure } from "./figures";
import { MONDE_ESSAI } from "./mondeEssai";
import {
  artefactsMagiques, blocDeCeQuOnDit, ceQuOnDitDeLArtefact, CLES_DES_PROPRIETES, clesDuGenre, entreesDeLaNature, formeDeJeu, ligneEtSecret, natureDe, pretendantsDe, PROPRIETES, RENOMMEE_CONVOITEE, type NatureDArtefact,
} from "./natureDesArtefacts";
import { simulateHistory } from "./simulate";

const magiques = (srd as unknown as { "Magic-Items": { index: string; rarity: { name: string } }[] })["Magic-Items"];
const equipement = new Set((srd as unknown as { Equipment: { index: string }[] }).Equipment.map((e) => e.index));
const raretes = new Map(magiques.map((m) => [m.index, m.rarity.name]));

const figure = (k: number, role: Figure["role"], events: string[], importance = 6): Figure => ({ id: `figure:${events[0]}`, name: `Figure ${k}`, genre: "n", role, cultureId: null, houseId: null, houseName: null, stateId: null, siteId: "b-1", birthYear: 0, deathYear: 60, events, importance });
const artefact = (p: Partial<Artefact> = {}): Artefact => ({ id: "artefact:epee:figure:x", genre: "epee", name: "Épée de Marn", siteId: "b-1", year: 500, figureId: null, stateId: null, ...p });
const nature = (p: Partial<NatureDArtefact> = {}): NatureDArtefact => ({ mage: false, but: "vaincre", puissance: 0, renommee: 0, ...p });

/** Cent mondes, une histoire courte chacun : leurs artefacts et la nature de chacun. */
const cent = Array.from({ length: 100 }, (_, seed) => {
  const c = simulateHistory({ ...MONDE_ESSAI, seed }, { years: 400 });
  const resume = c.summary!;
  return { seed, resume, artefacts: (resume.artefacts ?? []).map(artefactDuResume).map((a) => ({ a, n: natureDe(a, seed, resume) })) };
});
const tous = cent.flatMap((m) => m.artefacts);

describe("ce que l'artefact est, ce qu'on en dit (V4-51)", () => {
  it("sur cent mondes, l'objet d'une figure qui pratiquait la magie est en moyenne plus puissant", () => {
    const moyenne = (l: typeof tous) => l.reduce((s, x) => s + x.n.puissance, 0) / l.length;
    const mages = tous.filter((x) => x.n.mage);
    const ordinaires = tous.filter((x) => !x.n.mage && x.a.genre === "epee");
    expect(mages.length).toBeGreaterThan(50);
    expect(ordinaires.length).toBeGreaterThan(50);
    expect(moyenne(mages)).toBeGreaterThan(moyenne(ordinaires) + 1);
  });

  // Renommé : connu de tout un pays, ce qui suffit à le faire convoiter.
  it("il y a des objets renommés sans magie, et des objets puissants que l'on connaît peu", () => {
    expect(tous.filter((x) => x.n.puissance === 0 && x.n.renommee >= RENOMMEE_CONVOITEE).length).toBeGreaterThan(0);
    expect(tous.filter((x) => x.n.puissance >= 3 && x.n.renommee <= 1).length).toBeGreaterThan(0);
    // Beaucoup n'ont aucune magie.
    expect(tous.filter((x) => x.n.puissance === 0).length).toBeGreaterThan(tous.length / 2);
  });

  it("la même histoire redonne la même nature, et la rumeur ne trahit pas la magie", () => {
    const { seed, resume, artefacts } = cent[7]!;
    for (const { a, n } of artefacts) expect(natureDe(a, seed, { ...resume })).toEqual(n);
    expect(ceQuOnDitDeLArtefact(artefact(), nature({ renommee: 3, puissance: 0 }))).toBe(ceQuOnDitDeLArtefact(artefact(), nature({ renommee: 3, puissance: 4, mage: true })));
    expect(artefactsMagiques(seed, resume)).toEqual(artefacts.filter((x) => x.n.puissance > 0).map((x) => x.a));
  });
});

describe("les propriétés viennent du ruleset", () => {
  it("chaque fiche de la table existe au SRD, avec une rareté lisible, et chaque objet de base aussi", () => {
    for (const cle of CLES_DES_PROPRIETES) expect(raretes.has(cle), cle).toBe(true);
    for (const l of Object.values(PROPRIETES)) for (const [, , base] of l) if (base) expect(equipement.has(base), base).toBe(true);
  });

  it("chaque artefact des cent mondes reçoit une fiche du ruleset, jamais plus rare que sa puissance, ou aucune", () => {
    const rang = { Uncommon: 1, Rare: 2, "Very Rare": 3, Legendary: 4 } as Record<string, number>;
    let avec = 0;
    for (const { seed, artefacts } of cent) {
      for (const { a, n } of artefacts) {
        const f = formeDeJeu(a, n, seed, raretes);
        if ("ref" in f.vue && f.vue.ref.kind === "rule") expect(equipement.has(f.vue.ref.key), f.vue.ref.key).toBe(true);
        if (n.puissance === 0) expect(f.propriete).toBeNull();
        if (f.propriete === null) continue;
        avec++;
        expect(clesDuGenre(a.genre)).toContain(f.propriete);
        expect(rang[raretes.get(f.propriete)!.replace(/ \(.*/, "")]).toBeLessThanOrEqual(n.puissance);
      }
    }
    expect(avec).toBeGreaterThan(100);
  });

  it("une fiche que la partie n'a pas ne sert jamais ; sans aucune, l'objet est ordinaire", () => {
    const forte = nature({ puissance: 4, but: "proteger" });
    expect(formeDeJeu(artefact(), forte, 1, new Map([["weapon-1", "Uncommon (+1)"]])).propriete).toBe("weapon-1");
    expect(formeDeJeu(artefact(), forte, 1, new Map())).toMatchObject({ propriete: null, vue: { ref: { kind: "rule" } } });
    // Une fiche plus rare que la puissance ne sert pas non plus.
    expect(formeDeJeu(artefact(), nature({ puissance: 1 }), 1, new Map([["vorpal-sword", "Legendary"]])).propriete).toBeNull();
  });

  it("la ligne du sac porte le nom et l'apparence, jamais la magie ; l'objet sans magie a aussi son secret", () => {
    const lame = ligneEtSecret(artefact(), formeDeJeu(artefact(), nature({ puissance: 2 }), 1, new Map([["flame-tongue", "Rare"]])), { id: "i-1", page: "page-1" });
    expect(zInventoryItem.parse(lame.ligne)).toEqual(lame.ligne);
    expect(JSON.stringify(lame.ligne)).not.toContain("flame-tongue");
    expect(lame.ligne).toMatchObject({ identified: false, artefact: { name: "Épée de Marn", page: "page-1" } });
    expect(lame.secret).toMatchObject({ magic: { kind: "rule", key: "flame-tongue" } });
    const couronne = artefact({ genre: "couronne", name: "Couronne d'Ostral" });
    expect(ligneEtSecret(couronne, formeDeJeu(couronne, nature(), 1, raretes), { id: "i-2", page: null })).toMatchObject({ ligne: { label: "Couronne", identified: false }, secret: { label: "Couronne" } });
  });
});

describe("combien, et pour quel poids", () => {
  it("deux mille ans laissent plus d'artefacts que trois cents, dans le poids prévu", () => {
    const [court, long] = [300, 2_000].map((years) => simulateHistory(MONDE_ESSAI, { years }).summary!.artefacts!);
    expect(long!.length).toBeGreaterThan(court!.length);
    expect(nombreDArtefacts(2_000, 700)).toBeGreaterThan(nombreDArtefacts(300, 700));
    expect(JSON.stringify(long).length).toBeLessThan(POIDS_DES_ARTEFACTS);
  });

  it("chaque rôle laisse son genre d'objet, et aucun genre ne chasse les autres", () => {
    const figures = [
      ...Array.from({ length: 40 }, (_, k) => figure(k, "general", [`town_taken:${100 + k}:b-1`], 9)),
      figure(50, "general", ["war_end:300:s-1+s-2:s-2"]), figure(51, "chef", ["independence:310:b-1"]), figure(52, "fondateur", ["founding:320:b-1"]), figure(53, "guide", ["exodus:330:r-1:faim"]), figure(54, "heros", ["epidemic:340:b-1"]),
    ];
    const genres = (l: Artefact[]) => new Set(l.map((a) => a.genre));
    expect(genres(artefactsOf(figures, []))).toEqual(new Set(["epee", "armure", "instrument", "sceau", "baton", "relique"]));
    const peu = artefactsOf(figures, [], { annees: 100, villes: 5 });
    expect(peu).toHaveLength(nombreDArtefacts(100, 5));
    expect(genres(peu).size).toBeGreaterThanOrEqual(5);
    expect(genres(artefactsOf(figures, [], { annees: 5_000, villes: 700 }, new Set(["figure:epidemic:340:b-1"]))).has("livre")).toBe(true);
  });

  it("qui était mage se lit dans l'histoire : personne là où la magie est absente, davantage là où elle est partout (V4-42)", () => {
    const heros = Array.from({ length: 400 }, (_, k) => figure(k, "heros", [`epidemic:${k}:b-1`]));
    const combien = (magie: number | undefined) => magesDeLHistoire(7, heros, [], () => magie).length;
    expect(combien(0)).toBe(0);
    expect(combien(0.7)).toBeGreaterThan(2 * combien(0.2));
    // Un résumé d'avant la magie garde son tirage ; un résumé qui nomme ses mages ne tire plus.
    expect(combien(undefined)).toBe(heros.filter((f) => pratiquaitLaMagie(7, f.id, "heros")).length);
  });
});

describe("qui le veut, et ce qu'en dit la page", () => {
  const world = { seed: 4, states: MONDE_ESSAI.states, sites: MONDE_ESSAI.sites, religions: MONDE_ESSAI.religions };
  const site = MONDE_ESSAI.sites.find((s) => s.stateId !== null)!;
  const a = artefact({ siteId: site.id, figureId: "figure:town_taken:500:x", stateId: site.stateId });
  const h = { figures: [["Marn Vairon", 0, 0, null, ["h-vairon", "Vairon"], site.stateId, site.id, 460, 520, ["town_taken:500:x"], 6]] } as unknown as HistorySummary;

  it("les prétendants suivent la renommée, jamais la puissance", () => {
    expect(pretendantsDe(a, nature({ puissance: 4, renommee: 0 }), world, h)).toEqual([]);
    const trois = pretendantsDe(a, nature({ puissance: 0, renommee: 4 }), world, h);
    expect(trois.map((p) => p.genre)).toEqual(["maison", "etat", "collection"]);
    expect(trois[0]).toMatchObject({ nom: "la maison Vairon" });
    expect(trois[0]!.siteIds).toContain(site.id);
    expect(pretendantsDe(a, nature({ renommee: 1 }), world, h)).toHaveLength(1);
  });

  it("la page lisible ne dit que la rumeur ; la nature et les prétendants vont à l'infobox du MJ", () => {
    const n = nature({ puissance: 0, renommee: 3 });
    expect(zTextBlockData.parse(blocDeCeQuOnDit(a, n)).segments).toHaveLength(1);
    expect(ceQuOnDitDeLArtefact(a, n)).toBe("Tout le monde connaît l'épée de Marn. On jure que qui l'a en main ne perd pas.");
    expect(ceQuOnDitDeLArtefact({ ...a, genre: "sceau", name: "Sceau de Marn" }, nature({ renommee: 0 }))).toBe("On ne raconte rien du sceau de Marn : l'objet est tombé dans l'oubli.");
    expect(entreesDeLaNature(n, pretendantsDe(a, n, world, h), null).map((e) => e.label)).toEqual(["Ce qu'il est", "Fait pour", "Renommée", "Qui le veut"]);
  });
});
