import { describe, expect, it } from "vitest";
import type { HistoryEvent } from "./history/simulate";
import { phraseParLaVoix } from "../../i18n/voixFr";
import { biaisDeLaVoix, interetDuFait, regimeDeLaParole, sujetsInterdits, versionPar, voixDe, VOIX, type ContexteDeLaVoix, type EtatQuiParle, type Regard, type VilleQuiParle } from "./voix";

const VILLE: VilleQuiParle = { maitre: true, foi: "r1", routeOuverte: true, lettres: "trades", population: 4_000, fete: false, langues: { pouvoir: "a", foi: "b", peuple: "c", commerce: "d" } };
const ETAT: EtatQuiParle = { emprise: 0, legitimite: 0, source: "law", crieur: true, charte: false, splendour: false, guard: false, tribunal: false, proscrit: false };

describe("sept voix (V4-346, §9.2)", () => {
  it("toutes là où tout est réuni, dans l'ordre, chacune dans sa langue", () => {
    const v = voixDe(VILLE);
    expect(v.map((x) => x.voix)).toEqual([...VOIX]);
    expect(v.find((x) => x.voix === "crier")!.langue).toBe("a");
    expect(v.find((x) => x.voix === "pedlars")!.langue).toBe("d");
  });

  it("une bande sans maître, sans temple, sans route ni lettres, petite : le marché seul", () => {
    const v = voixDe({ ...VILLE, maitre: false, foi: null, routeOuverte: false, lettres: "none", population: 300 });
    expect(v.map((x) => x.voix)).toEqual(["market"]);
  });

  it("peu de lettrés : des lettres, pas de placards ; une fête fait le théâtre", () => {
    const v = voixDe({ ...VILLE, lettres: "few", population: 500, fete: true }).map((x) => x.voix);
    expect(v).toContain("letters");
    expect(v).not.toContain("placards");
    expect(v).toContain("stage");
  });
});

describe("le régime de la parole (V4-346, §9.3)", () => {
  it("l'emprise à son plus haut : rien sans permis ; moyenne ou légitimité basse : des sujets ; une charte ramène d'un cran", () => {
    expect(regimeDeLaParole({ ...ETAT, emprise: 80 }).censorship).toBe("licensed");
    expect(regimeDeLaParole({ ...ETAT, emprise: 0 }).censorship).toBe("topics");
    expect(regimeDeLaParole({ ...ETAT, emprise: -80 }).censorship).toBe("none");
    expect(regimeDeLaParole({ ...ETAT, emprise: -80, legitimite: -50 }).censorship).toBe("topics");
    expect(regimeDeLaParole({ ...ETAT, emprise: 80, charte: true }).censorship).toBe("topics");
    expect(regimeDeLaParole({ ...ETAT, emprise: -80, legitimite: -50, charte: true }).censorship).toBe("none");
  });

  it("le récit officiel demande une personne, la foi ou la force, et la splendeur payée ; les lettres ouvertes, la garde payée", () => {
    expect(regimeDeLaParole({ ...ETAT, source: "person", splendour: true }).proclamation).toBe("official_story");
    expect(regimeDeLaParole({ ...ETAT, source: "law", splendour: true }).proclamation).toBe("announcements");
    expect(regimeDeLaParole({ ...ETAT, crieur: false }).proclamation).toBe("none");
    expect(regimeDeLaParole({ ...ETAT, emprise: 80, guard: true }).watch).toBe("opened_letters");
    expect(regimeDeLaParole({ ...ETAT, emprise: 80, tribunal: true }).watch).toBe("informers");
    expect(regimeDeLaParole(ETAT).watch).toBe("none");
  });

  it("les sujets tus : ce qui blesse la source, et le proscrit ; tout sous permis", () => {
    expect(sujetsInterdits({ ...ETAT, source: "force" })).toEqual(["defeat"]);
    expect(sujetsInterdits({ ...ETAT, source: "person", proscrit: true })).toEqual(["ruler", "succession", "proscribed"]);
    expect(sujetsInterdits({ ...ETAT, emprise: -80, source: "force" })).toEqual([]);
    expect(sujetsInterdits({ ...ETAT, emprise: 80 })).toHaveLength(6);
  });
});

const PRISE: HistoryEvent = { kind: "town_taken", year: 1201, siteId: "s9", fromStateId: "vaincu", toStateId: "vainqueur" };
const VAINCUE: Regard = { stateId: "vaincu", villes: new Set(["s1", "s9"]), religionId: "r1" };
const NEUTRE: Regard = { stateId: "neutre", villes: new Set(["s5"]), religionId: "r2" };
const LIBRE: ContexteDeLaVoix = { regime: { censorship: "none", proclamation: "announcements", watch: "none" }, interdits: [], foiLesee: false, confiance: false };

describe("l'intérêt d'un fait et le biais des voix (V4-346, §9.4)", () => {
  it("une prise blesse le vaincu, sert le vainqueur, ne touche pas le neutre", () => {
    expect(interetDuFait(PRISE, VAINCUE)).toEqual({ pouvoir: "wounds", foi: "none", sujet: "defeat" });
    expect(interetDuFait(PRISE, { ...NEUTRE, stateId: "vainqueur" }).pouvoir).toBe("serves");
    expect(interetDuFait(PRISE, NEUTRE)).toEqual({ pouvoir: "none", foi: "none", sujet: null });
  });

  it("le crieur tait un sujet interdit ; les lettres ouvertes aussi ; le marché surveillé dit la version officielle à l'inconnu", () => {
    const i = interetDuFait(PRISE, VAINCUE);
    const tu: ContexteDeLaVoix = { ...LIBRE, interdits: ["defeat"], regime: { censorship: "topics", proclamation: "announcements", watch: "opened_letters" } };
    expect(biaisDeLaVoix("crier", i, tu)).toBe("silent");
    expect(biaisDeLaVoix("letters", i, tu)).toBe("silent");
    expect(biaisDeLaVoix("market", i, tu)).toBe("official");
    expect(biaisDeLaVoix("market", i, { ...tu, confiance: true })).toBe("plain");
    expect(biaisDeLaVoix("placards", i, LIBRE)).toBe("hostile");
    expect(biaisDeLaVoix("sermon", i, { ...LIBRE, foiLesee: true })).toBe("hostile");
    expect(biaisDeLaVoix("stage", i, LIBRE)).toBe("official");
    expect(biaisDeLaVoix("pedlars", i, { ...LIBRE, payeur: "pious" })).toBe("pious");
  });

  it("les lettres n'ont pas la déformation de la distance", () => {
    const loin = { id: "history:town_taken:1201:s9", event: PRISE, etapes: 12 };
    expect(versionPar(loin, { siteId: "s5", regard: NEUTRE }, "letters", LIBRE).version).toBe("fidele");
  });

  it("la règle : deux voix, deux phrases, le même fait au journal octet pour octet, rien d'écrit", () => {
    const journal: HistoryEvent[] = [PRISE];
    const avant = JSON.stringify(journal);
    const fait = { id: "history:town_taken:1201:s9", event: journal[0]!, etapes: 0 };
    const crieur = versionPar(fait, { siteId: "s1", regard: VAINCUE }, "crier", LIBRE);
    const colporteur = versionPar(fait, { siteId: "s5", regard: NEUTRE }, "pedlars", LIBRE);
    const p1 = phraseParLaVoix({ ville: "Vaux", phrase: "Vaux est tombée aux mains de l'ennemi", autreVille: null, dite: crieur });
    const p2 = phraseParLaVoix({ ville: "Vaux", phrase: "Vaux est tombée aux mains de l'ennemi", autreVille: null, dite: colporteur });
    expect(crieur.biais).toBe("official");
    expect(colporteur.biais).toBe("plain");
    expect(p1).not.toBeNull();
    expect(p2).not.toBeNull();
    expect(p1).not.toBe(p2);
    expect(p1).toContain("Le crieur annonce");
    expect(p2).toBe("Un colporteur raconte, de Vaux : « Vaux est tombée aux mains de l'ennemi. »");
    expect(JSON.stringify(journal)).toBe(avant);
    // Une voix muette ne rend aucune phrase.
    expect(phraseParLaVoix({ ville: "Vaux", phrase: "x", autreVille: null, dite: { ...crieur, biais: "silent" } })).toBeNull();
  });
});
