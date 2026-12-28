import { describe, expect, it } from "vitest";
import { zHistorySummary, type HistorySummary } from "../../schemas/blocks/historySummary";
import { zTextBlockData } from "../../schemas/blocks/text";
import type { AbstractWorld } from "../world";
import { grandMonde } from "./grandMondeEssai";
import { effacementsOf, faitsDesDeuxCamps } from "./memoire";
import {
  avecLaVersion, campDe, choisirUnRecit, cleDeVersion, demandeUneHistoire, phraseDuRecit, pisteDe, porteurDe, recitDuLieu, recitsDeLaVille, segmentDeLaPreuve, segmentDeVersion, titreDuRecit, veriteDe, versionDe,
  type Conteur, type MondeDesRecits,
} from "./recits";
import { lieuxDuResume } from "./pagesDesLieux";
import { simulateHistory, type HistoryEvent } from "./simulate";

const monde: AbstractWorld = {
  ...grandMonde(),
  cultures: [{ id: "c-1", name: "Skips" }],
  religions: [{ id: "r-1", name: "Culte du Lac", kind: "organized", cultureId: null, centerSiteId: null }, { id: "r-2", name: "Culte du Feu", kind: "organized", cultureId: null, centerSiteId: null }],
  sites: grandMonde().sites.map((s, i) => ({ ...s, cultureId: "c-1", religionId: i % 2 === 0 ? "r-1" : "r-2" })),
};
const chronique = simulateHistory(monde, { years: 500 });
const resume = chronique.summary!;
const m: MondeDesRecits = { world: monde, resume };
const bran = (archetype: string | null = null, people: string | null = null): Conteur => ({ id: `calc-${archetype}`, name: "Bran", archetype, people });

/** Un monde à la main : une guerre de `s-0` (Ville 0) contre `s-1` (Ville 1), gagnée par `s-0`, et `s-0` a effacé la maison Orsel, exilée à Ville 1. */
const base: HistorySummary = {
  ...resume,
  towns: [],
  legends: [],
  artefacts: [[0, "Épée de Marn", "b-7", 900, "figure:war_end:900:s-0+s-1", null]],
  places: [[2, "Fort en ruine de Ville 1", "b-1", 6, "war_end:900:s-0+s-1", null, null]],
  accounts: [
    ["war_end:900:s-0+s-1", ["s-0"], ["s-1"], 1, [100, 400], null, null],
    ["town_taken:899:b-1", ["s-0"], ["s-1"], 1, null, "b-1", null],
    ["schism:700:rite", ["r-1"], ["r-2"], 0, null, "b-2", ["s-2", "Rite de Ville 2", "Culte du Feu"]],
  ],
  erased: [[0, "orsel", "Orsel", "s-0", 950, "b-1", null], [1, "r-2", "Culte du Feu", "s-3", 960, null, "lieu:2:b-1"]],
};
const petit: MondeDesRecits = { world: monde, resume: base };
const recit = (id: string, siteId: string, x = petit) => recitsDeLaVille(x, siteId).find((r) => r.id === id)!;
const GUERRE = "war_end:900:s-0+s-1";

describe("chaque peuple a sa version (V4-45)", () => {
  it("un même fait a deux versions chez deux peuples ennemis : qui a commencé, qui a gagné, combien de morts", () => {
    const chezUn = versionDe(petit, recit(GUERRE, "b-0"), { siteId: "b-0", people: null });
    const chezDeux = versionDe(petit, recit(GUERRE, "b-1"), { siteId: "b-1", people: null });
    expect([chezUn.tenant, chezDeux.tenant]).toEqual(["etat:s-0", "etat:s-1"]);
    expect(chezUn.commence).toBe(2);
    expect(chezDeux.commence).toBe(1);
    expect(chezUn.gagne).toBe(1);
    expect(chezUn.morts).not.toEqual(chezDeux.morts);
    expect(chezUn.texte).not.toBe(chezDeux.texte);
    // Qui a gagné tait ses morts ; la vérité reste au résumé, chiffres compris.
    expect(chezUn.morts![0]).toBeLessThan(100);
    expect(chezUn.morts![1]).toBeGreaterThan(400);
    expect(veriteDe(petit, recit(GUERRE, "b-0"))).toBe("An 900, fin d'une guerre. Attaque : État 0. Défense : État 1. Victoire de l'attaque. Morts : 100 d'un côté, 400 de l'autre.");
  });

  it("dans l'histoire simulée, chaque guerre gardée oppose deux versions, et ses morts sont comptés", () => {
    const guerres = resume.accounts!.filter((f) => f[0].startsWith("war_end:"));
    expect(guerres.length).toBeGreaterThan(5);
    expect(guerres.some((f) => f[4] !== null && f[4][0] + f[4][1] > 0)).toBe(true);
    const capitale = new Map(monde.states.map((s) => [s.id, s.capitalSiteId]));
    let opposees = 0;
    for (const f of guerres) {
      const [a, b] = [capitale.get(f[1][0]!), capitale.get(f[2][0]!)];
      if (!a || !b) continue;
      const va = versionDe(m, recit(f[0], a, m), { siteId: a, people: null });
      const vb = versionDe(m, recit(f[0], b, m), { siteId: b, people: null });
      if (va.tenant.startsWith("etat:") && vb.tenant.startsWith("etat:") && campDe(m, f, { siteId: a, people: null })!.camp !== campDe(m, f, { siteId: b, people: null })!.camp) {
        opposees++;
        expect(va.commence).not.toBe(vb.commence);
        expect(va.texte).not.toBe(vb.texte);
      }
    }
    expect(opposees).toBeGreaterThan(0);
  });

  it("une ville prise l'a été « de droit » pour l'un, volée pour l'autre ; un schisme a son clergé et ses égarés", () => {
    expect(versionDe(petit, recit("town_taken:899:b-1", "b-0"), { siteId: "b-0", people: null }).texte).toContain("était à nous de droit");
    expect(versionDe(petit, recit("town_taken:899:b-1", "b-1"), { siteId: "b-10", people: null }).texte).toContain("nous a volé Ville 1");
    const schisme = recitsDeLaVille(petit, "b-2").find((r) => r.id === "schism:700:rite")!;
    expect(versionDe(petit, schisme, { siteId: "b-2", people: null }).texte).toContain("sauvé la vraie foi : c'est le Rite de Ville 2");
    expect(versionDe(petit, schisme, { siteId: "b-3", people: null }).texte).toContain("des égarés ont quitté le Culte du Feu");
  });

  it("une personne d'un autre peuple garde la version du sien ; loin des deux camps, on ne tranche pas", () => {
    const w: AbstractWorld = { ...monde, cultures: [...monde.cultures, { id: "c-2", name: "Orks" }], states: monde.states.map((s) => (s.id === "s-1" ? { ...s, cultureId: "c-2" } : s)) };
    const x = { world: w, resume: { ...base } };
    const r = recit(GUERRE, "b-0", x);
    expect(versionDe(x, r, { siteId: "b-0", people: "c-2" }).tenant).toBe("etat:s-1");
    expect(versionDe(x, r, { siteId: "b-0", people: "c-1" }).tenant).toBe("etat:s-0");
    const loin = versionDe(x, r, { siteId: "b-5", people: null });
    expect([loin.tenant, loin.commence, loin.gagne, loin.morts]).toEqual(["loin", null, null, null]);
  });

  it("la ville garde la mémoire du maître qu'elle avait alors", () => {
    const x = { world: monde, resume: { ...base, towns: [["b-0", 500, [[500, "s-1"], [1000, "s-0"]], 100, 500, null, null, [], []] as HistorySummary["towns"][number]] } };
    expect(versionDe(x, recit(GUERRE, "b-0", x), { siteId: "b-0", people: null }).tenant).toBe("etat:s-1");
  });

  it("une légende change de dieu avec la ville qui la raconte", () => {
    const x = { world: monde, resume: { ...base, legends: [["epidemic:700:b-4", 4, 0, "r-1", null, 0]] as HistorySummary["legends"] } };
    expect(versionDe(x, recit("epidemic:700:b-4", "b-4", x), { siteId: "b-4", people: null }).texte).toBe("Il y a 5 siècles, une peste est partie de Ville 4 et a couru le pays. On parle de morts par milliers. C'était la colère du Culte du Lac.");
    expect(versionDe(x, recit("epidemic:700:b-4", "b-3", x), { siteId: "b-3", people: null }).texte).toContain("la colère du Culte du Feu");
  });
});

describe("un nom effacé", () => {
  it("se tait chez qui l'a effacé, titre compris, et se dit là où l'exil l'a mené", () => {
    const id = "efface:950:s-0";
    expect(versionDe(petit, recit(id, "b-0"), { siteId: "b-0", people: null }).texte).not.toContain("Orsel");
    expect(titreDuRecit(petit, recit(id, "b-0"))).toBe("La maison sans nom d'État 0");
    expect(versionDe(petit, recit(id, "b-1"), { siteId: "b-1", people: null }).texte).toContain("La maison Orsel régnait");
    expect(recitsDeLaVille(petit, "b-5").some((r) => r.id === id)).toBe(false);
  });

  it("reste trouvable par au moins une autre source, dans l'histoire simulée comme pour un culte", () => {
    const etatDe = new Map(monde.sites.map((s) => [s.id, s.stateId]));
    expect(resume.erased!.length).toBeGreaterThan(0);
    for (const e of resume.erased!) {
      const parVille = e[5] !== null && etatDe.get(e[5]) !== e[3] && versionDe(m, recitsDeLaVille(m, e[5]).find((r) => r.efface === e)!, { siteId: e[5], people: null }).texte.includes(e[2]);
      expect(parVille || e[6] !== null, e.join(" ")).toBe(true);
    }
    const lieu = lieuxDuResume(base)[0]!;
    const garde = recitDuLieu(petit, lieu)!;
    expect(garde.efface?.[2]).toBe("Culte du Feu");
    expect(JSON.stringify(segmentDeLaPreuve(petit, garde, lieu.name))).toContain("Culte du Feu");
  });

  it("un nom dont plus rien ne se souviendrait n'est pas effacé", () => {
    const lineages = { houses: [{ id: "orsel", name: "Orsel", stateId: "s-0", foundedYear: 1 }], rulers: [], events: [{ kind: "usurpation" as const, year: 950, stateId: "s-0", usurperHouseId: "x", deposedHouseId: "orsel", afterWarYear: null }] };
    const essais = Array.from({ length: 20 }, (_, seed) => ({ ...monde, seed }));
    expect(essais.flatMap((w) => effacementsOf(w, { events: [], lineages, places: [] }))).toEqual([]);
    const exil = (siteId: string) => ({ ...lineages, events: [...lineages.events, { kind: "exile" as const, year: 950, houseId: "orsel", fromStateId: "s-0", siteId }] });
    expect(essais.flatMap((w) => effacementsOf(w, { events: [], lineages: exil("b-9"), places: [] }))).toEqual([]);
    expect(essais.flatMap((w) => effacementsOf(w, { events: [], lineages: exil("b-1"), places: [] })).length).toBeGreaterThan(5);
  });
});

describe("qui raconte quoi", () => {
  it("chaque ville a au moins un récit, porté par une personne qui a une raison de le connaître", () => {
    for (const s of monde.sites) {
      const c = choisirUnRecit(m, { siteId: s.id, conteurs: [bran()], phrase: null, jour: 3, entendus: new Set() });
      expect(c, s.id).not.toBeNull();
      expect(c!.recit.dIci).toBe(true);
      expect(c!.porteur.raison).not.toBe("");
      expect(phraseDuRecit(m, c!)).toContain(c!.porteur.raison);
    }
  });

  it("l'ailleurs ne se raconte que par qui voyage, qui prie ou qui se bat", () => {
    const loin = (sujet: "guerre" | "foi" | "royaume" | "efface") => ({ sujet, dIci: false });
    expect(porteurDe({ archetype: null }, loin("guerre"))).toBeNull();
    expect(porteurDe({ archetype: "vieillard" }, loin("guerre"))).toBeNull();
    expect(porteurDe({ archetype: "marchand_ambulant" }, loin("guerre"))?.raison).toContain("routes");
    expect(porteurDe({ archetype: "garde" }, loin("guerre"))?.forme).toBe("veillee");
    expect(porteurDe({ archetype: "garde" }, loin("royaume"))).toBeNull();
    expect(porteurDe({ archetype: "pretre" }, loin("foi"))?.forme).toBe("livre");
    expect(porteurDe({ archetype: "personnel_de_lieu" }, { sujet: "guerre", dIci: true })?.forme).toBe("chanson");
    expect(porteurDe({ archetype: "voyageur" }, loin("efface"))).toBeNull();
  });

  it("le nom dit l'emporte, puis le sujet, puis ce qu'on n'a jamais entendu", () => {
    const demander = (phrase: string | null, entendus: string[] = [], siteId = "b-1") => choisirUnRecit(petit, { siteId, conteurs: [bran()], phrase, jour: 1, entendus: new Set(entendus) })!;
    expect(demander("Parle-moi de la guerre contre État 0").recit.id).toBe(GUERRE);
    expect(demander("Et ce nom martelé sur les pierres ?").recit.id).toBe("efface:950:s-0");
    expect(demander(null, [cleDeVersion("efface:950:s-0", "trace"), cleDeVersion("town_taken:899:b-1", "etat:s-1")]).recit.id).toBe(GUERRE);
    expect(choisirUnRecit(petit, { siteId: "b-1", conteurs: [], phrase: null, jour: 1, entendus: new Set() })).toBeNull();
    expect(recitsDeLaVille(petit, "inconnue")).toEqual([]);
  });

  it("un récit mène à un lieu ou à un objet", () => {
    expect(pisteDe(petit, recit(GUERRE, "b-0"))).toBe("Il en reste un lieu : Fort en ruine de Ville 1, à 6 km de Ville 1.");
    const x = { world: monde, resume: { ...base, places: [] } };
    expect(pisteDe(x, recit(GUERRE, "b-0", x))).toBe("On dit que l'épée de Marn est encore à Ville 7.");
    expect(pisteDe(petit, recit("town_taken:899:b-1", "b-0"))).toBeNull();
  });

  it("même monde, même personne, même jour : même récit", () => {
    const encore = simulateHistory(monde, { years: 500 }).summary!;
    expect([encore.accounts, encore.erased]).toEqual([resume.accounts, resume.erased]);
    const p = { siteId: "b-7", conteurs: [bran("garde")], phrase: null, jour: 9, entendus: new Set<string>() };
    expect(choisirUnRecit({ world: monde, resume: encore }, p)).toEqual(choisirUnRecit(m, p));
  });

  it("la question se reconnaît, sans prendre une phrase ordinaire pour elle", () => {
    for (const t of ["Connais-tu une vieille légende ?", "Je lui demande de raconter la guerre… la dernière guerre", "Chante-nous une chanson, dis", "Parle-moi du schisme", "Que sait-on du nom effacé ?", "Raconte l'histoire du pays"]) expect(demandeUneHistoire(t), t).toBe(true);
    for (const t of ["Je commande une bière", "Je pars à la guerre", "Tu sais où est Bran ?", "Raconte-moi ta journée"]) expect(demandeUneHistoire(t), t).toBe(false);
  });
});

describe("au wiki", () => {
  it("la page garde les seules versions entendues, chacune une fois, jusqu'à la preuve", () => {
    const a = choisirUnRecit(petit, { siteId: "b-1", conteurs: [bran("garde")], phrase: "La guerre contre État 0 ?", jour: 1, entendus: new Set() })!;
    const b = choisirUnRecit(petit, { siteId: "b-0", conteurs: [bran("vieillard")], phrase: "La guerre contre État 1 ?", jour: 1, entendus: new Set() })!;
    const un = avecLaVersion(null, segmentDeVersion(petit, a))!;
    expect(JSON.stringify(un)).toContain("Selon Bran (État 1)");
    expect(JSON.stringify(un)).not.toContain("État 0 (");
    expect(JSON.stringify(un)).not.toContain(b.version.texte);
    expect(avecLaVersion(un, segmentDeVersion(petit, a))).toBeNull();
    const deux = avecLaVersion(un, segmentDeVersion(petit, b))!;
    expect(deux.segments).toHaveLength(2);
    const preuve = avecLaVersion(deux, segmentDeLaPreuve(petit, a.recit, "Fort en ruine de Ville 1"))!;
    expect(zTextBlockData.parse(preuve).segments.at(-1)!.id).toBe("preuve");
    expect(JSON.stringify(preuve)).toContain("Selon les traces sur place (Fort en ruine de Ville 1)");
  });

  it("le résumé reste valide, et un monde d'avant ce ticket n'a rien à raconter", () => {
    const relu = zHistorySummary.parse(JSON.parse(JSON.stringify(resume)));
    expect([relu.accounts, relu.erased]).toEqual([resume.accounts, resume.erased]);
    const avant: HistorySummary = { ...resume, accounts: undefined, erased: undefined, legends: undefined };
    expect(recitsDeLaVille({ world: monde, resume: avant }, "b-1")).toEqual([]);
  });

  it("les faits gardés sont bornés, ceux des légendes d'abord", () => {
    const sieges: HistoryEvent[] = Array.from({ length: 300 }, (_, k) => ({ kind: "town_taken", year: k, siteId: "b-1", fromStateId: "s-0", toStateId: "s-1" }));
    const gardes = faitsDesDeuxCamps(sieges, new Set(["town_taken:3:b-1"]));
    expect(gardes).toHaveLength(50);
    expect(gardes[0]![0]).toBe("town_taken:3:b-1");
  });
});
