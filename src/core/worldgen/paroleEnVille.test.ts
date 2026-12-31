import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { SceneState } from "../rules/scene";
import { faitsDesDefaites, voixDeLaVille } from "../rules/voixDuLieu";
import { enAvanceIci, paroleDeLaScene } from "../rules/sceneLife";
import { rumeursDeLHistoire, rumeursDue, type SourceDeRumeur } from "./cityWeeks";
import { MONDE_ESSAI } from "./history/mondeEssai";
import type { DelaisDeNouvelles } from "./nouvelles";
import { cacheLeVrai, defaitesRecentes, lienAuPouvoir, paroleDIci, retardDuTu, risqueDeDire, sujetTuIci, voixDeLaNouvelle, voixDesGroupes } from "./paroleEnVille";
import { AXES_DU_REGIME, CLES_D_AXES } from "./regimeAxes";
import { SUJETS_INTERDITS } from "./voix";

const base = MONDE_ESSAI.sites[0]!.settlement;
const axes = (source: (typeof AXES_DU_REGIME)["legitimacy_source"][number]) => CLES_D_AXES.map((a) => (a === "legitimacy_source" ? (AXES_DU_REGIME.legitimacy_source as readonly string[]).indexOf(source) : 0));
/** Une ville au réglage vivant, sous un pouvoir de force qui surveille. */
const ville = (h: object = {}): SettlementBlockData =>
  ({ ...base, population: 5_000, history_present: { speech: 1, year: 1200, politics: { axes: axes("force") }, traces: [{ key: "strong_rule", since: 1100, borrowed: false }], ...h } }) as unknown as SettlementBlockData;
const JOUR = { grip: 0, legitimacy: 0 };
const delais = (d: Partial<DelaisDeNouvelles> = {}): DelaisDeNouvelles => ({ cityId: "ici", week: 0, heures: { ici: 0, col: 48, loin: 96 }, annee: { an: 1201, premierJour: 0, longueur: 360 }, ...d });
const defaite = (camp: { perdue?: boolean; gagnee?: boolean }) => ({ cityId: "col", ville: "Le Col", an: 1200, vainqueur: "Valmont", perdue: false, gagnee: false, ...camp });
const chez = (camp: { perdue?: boolean; gagnee?: boolean }, v = ville()) => paroleDIci(v, JOUR, { cityId: "ici", delais: delais({ parole: { memeEtat: ["ici", "soeur"], defaites: [defaite(camp)] } }) })!;
const scene = (camp: { perdue?: boolean; gagnee?: boolean }, v = ville(), jour = 10) =>
  ({ locationId: "l", time: { day: jour, hour: 0, minute: 0 }, life: { locationId: "l", cityId: "ici", settlement: v, regime: JOUR, workers: [] }, delaisDeNouvelles: delais({ parole: { memeEtat: ["ici"], defaites: [defaite(camp)] } }) }) as unknown as SceneState;

describe("la parole d'une ville (V4-347)", () => {
  it("au réglage simple, il n'y en a pas", () => {
    expect(paroleDIci(base, JOUR, { cityId: "ici" })).toBeNull();
  });

  it("ce que le pouvoir tait ne passe ni par le crieur ni par les lettres, et met le double du délai", () => {
    const p = chez({ perdue: true });
    expect(p.interdits).toEqual(["defeat"]);
    expect(retardDuTu("defaite", "col", p)).toBe(2);
    expect(retardDuTu("disette", "soeur", p)).toBe(1);
    const voix = new Set(Array.from({ length: 200 }, (_, i) => voixDeLaNouvelle(p, { id: `d${i}`, genre: "defaite", cityId: "col", sauts: 2 }).voix));
    expect([...voix].sort()).toEqual(["market", "pedlars"]);
  });

  it("ce qui le sert passe aussi par le crieur, et il le grossit", () => {
    const p = chez({ gagnee: true });
    const dites = Array.from({ length: 200 }, (_, i) => voixDeLaNouvelle(p, { id: `v${i}`, genre: "defaite", cityId: "col", sauts: 2 }));
    expect(dites.find((d) => d.voix === "crier")!.biais).toBe("official");
    expect(dites.some(cacheLeVrai)).toBe(false);
  });

  it("une nouvelle d'un autre pays ne prend aucune tournure officielle", () => {
    const p = chez({});
    for (let i = 0; i < 100; i++) expect(voixDeLaNouvelle(p, { id: `x${i}`, genre: "emeute", cityId: "loin", sauts: 3 }).biais).toBe("plain");
  });
});

describe("la défaite du §9.8, de bout en bout", () => {
  it("à la capitale vaincue : plus tard, officielle, et la vraie attend une confidence ; au port neutre : ce qui s'est passé", () => {
    // La route met deux jours ; tue, quatre.
    expect(faitsDesDefaites(scene({ perdue: true }, ville(), 3))).toEqual([]);
    expect(faitsDesDefaites(scene({}, ville(), 3))).toHaveLength(1);
    // Une colporteuse ou un colporteur dit vrai partout : on cherche une ville où c'est le marché qui parle.
    const capitale = Array.from({ length: 40 }, (_, k) => {
      const s = scene({ perdue: true });
      s.delaisDeNouvelles!.parole!.defaites[0]!.an = 1200;
      s.delaisDeNouvelles!.parole!.defaites[0]!.cityId = `col${k}`;
      s.delaisDeNouvelles!.heures[`col${k}`] = 48;
      return faitsDesDefaites(s)[0]!;
    }).find((f) => f.voix === "market")!;
    expect(capitale.phrase).toContain("repliées en bon ordre");
    expect(capitale.nouvelle).toBeUndefined();
    expect(capitale.enConfidence!.phrase).toContain("Le Col est tombée");
    expect(capitale.enConfidence!.phrase).toContain("Ne le répète pas");
    expect(capitale.enConfidence!.nouvelle).toMatchObject({ key: "defaite", ville: "Le Col" });
    const [port] = faitsDesDefaites(scene({}));
    expect(port!.phrase).toContain("Valmont");
    expect(port!.phrase).not.toContain("bon ordre");
    expect(port!.enConfidence).toBeUndefined();
  });

  it("la défaite se lit au résumé, sans qu'il change : l'ancien maître, le nouveau, l'an", () => {
    const resume = {
      states: [["v", "Valmont", 900, null, null, [[900, "s0"]], [null, 0], []], ["b", "Brannois", 900, null, null, [[900, "s1"]], [null, 0], []]],
      towns: [["col", 800, [[900, "b"], [1200, "v"]], 10, null, null, null, [], []], ["vieux", 800, [[900, "b"], [1100, "v"]], 10, null, null, null, [], []], ["s1", 800, [[900, "b"]], 10, null, null, null, [], []]],
    } as unknown as HistorySummary;
    const avant = JSON.stringify(resume);
    expect(defaitesRecentes(resume, 1200)).toEqual([{ siteId: "col", an: 1200, perd: "b", gagne: "v", vainqueur: "Valmont" }]);
    expect(JSON.stringify(resume)).toBe(avant);
  });
});

describe("les rumeurs de la semaine et du présent, par une voix", () => {
  const sources: SourceDeRumeur[] = MONDE_ESSAI.sites.slice(1, 7).map((s, i) => ({ cityId: `c${i}`, name: `Ville ${i}`, settlement: { ...s.settlement, seed: 77 + i }, regime: null }));
  const heures = Object.fromEntries(sources.map((s) => [s.cityId, 40]));
  const p = { sources, hereId: "ici", edges: [], fromWeek: 0, toWeek: 60, delais: { cityId: "ici", week: 0, heures } };

  it("sans parole, rien ne change ; avec elle, chaque rumeur a sa voix, et la version officielle ne porte pas la vraie en clair", () => {
    const simple = rumeursDue(p);
    expect(rumeursDue({ ...p, parole: null })).toEqual(simple);
    expect(simple.every((r) => r.voix === undefined && r.enConfidence === undefined)).toBe(true);
    const parole = paroleDIci(ville(), JOUR, { cityId: "ici", delais: { ...p.delais, parole: { memeEtat: sources.map((s) => s.cityId), defaites: [] } } })!;
    const dites = rumeursDue({ ...p, parole }).filter((r) => r.id.startsWith("rumeur-"));
    expect(dites.every((r) => r.voix !== undefined)).toBe(true);
    const tues = dites.filter((r) => r.enConfidence !== undefined);
    expect(tues.length).toBeGreaterThan(0);
    // Ce qu'il porterait ailleurs n'est pas donné tant qu'on ne le lui a pas confié.
    for (const r of tues) expect([r.key, r.ville]).toEqual([undefined, undefined]);
  });

  it("sous permis, tout ce qui blesse arrive au double du délai", () => {
    const parole = paroleDIci(ville(), { grip: 90, legitimacy: 0 }, { cityId: "ici", delais: { ...p.delais, parole: { memeEtat: sources.map((s) => s.cityId), defaites: [] } } })!;
    expect(parole.interdits).toEqual([...SUJETS_INTERDITS]);
    const famine = sources.map((s) => ({ ...s, settlement: { ...s.settlement, history_present: { famine: { since: 1199, end: null, source: `famine:${s.cityId}` } } } })) as unknown as SourceDeRumeur[];
    const a = (toWeek: number, x: typeof parole | null) => rumeursDeLHistoire({ ...p, sources: famine, toWeek, parole: x }).length;
    expect([a(1, null), a(1, parole), a(2, parole)]).toEqual([sources.length, 0, sources.length]);
  });
});

describe("les groupes usent des voix (§9.7)", () => {
  const conteste = (group: string, degree: number) => ({ contests: [{ group, name: "le Soleil", law: "edict:tax:grain", degree, since: 1190 }] });
  it("un groupe lésé placarde dès la supplique, une foi prêche ; avant, rien ; un pouvoir au récit officiel paie la fête", () => {
    const de = (group: string, degree: number, h: object = {}) => {
      const v = ville({ politics: { axes: axes("force"), ...conteste(group, degree) }, ...h });
      return voixDesGroupes(paroleDIci(v, JOUR, { cityId: "ici" })!, v, { semaine: 3, fete: "la Foire" });
    };
    expect(de("class:workers", 1)).toEqual([]);
    expect(de("class:workers", 2)).toMatchObject([{ voix: "placards", genre: "contestation" }]);
    const foi = { faiths: [{ id: "r1", name: "le Soleil", family: null, share: 9, status: "first", ways: [] }] };
    expect(de("faith:r1", 2, foi)).toMatchObject([{ voix: "sermon", genre: "contestation" }]);
    const paie = de("class:workers", 1, { finances: { funded: ["splendour"] } });
    expect(paie).toMatchObject([{ voix: "stage", genre: "fete", phrase: "la Foire" }]);
  });

  it("le personnage recherché dans cet État voit son signalement sur un mur", () => {
    const s = { ...scene({}), justice: { ici: { delit: "theft", peine: "jail", montantCp: 0, statut: "recherchee", depuis: 5, lieuId: null } } } as unknown as SceneState;
    expect(voixDeLaVille(s, { cityId: "ici", toWeek: 1, fetes: [] })).toMatchObject([{ genre: "signalement", voix: "placards" }]);
    expect(voixDeLaVille(scene({}), { cityId: "ici", toWeek: 1, fetes: [] })).toEqual([]);
  });
});

describe("ce qu'on risque à dire (§9.7)", () => {
  const p = chez({ perdue: true });
  it("nul si le sujet est permis ou si personne ne surveille ; sinon selon qui écoute", () => {
    expect(sujetTuIci(p, { key: "defaite", cityId: "col" })).toBe("defeat");
    expect(risqueDeDire(p, "famine", "market", 1)).toBe(0);
    expect(risqueDeDire({ ...p, regime: { ...p.regime, watch: "none" } }, "defeat", "market", 1)).toBe(0);
    expect(risqueDeDire(p, "defeat", "market", 1)).toBe(0.5);
    expect(risqueDeDire(p, "defeat", "market", 0)).toBe(0);
    expect(risqueDeDire(p, "defeat", "letters", 1)).toBe(0);
    expect(risqueDeDire({ ...p, regime: { ...p.regime, watch: "opened_letters" } }, "defeat", "letters", 0)).toBe(1);
  });

  it("une nouvelle tue laisse au personnage le double d'avance", () => {
    const sue = { id: "d", key: "defaite", cityId: "col", ville: "Le Col", phrase: "x.", heure: 240 - 60, dites: [] };
    expect(enAvanceIci({ ...scene({}), nouvellesSues: [sue] })).toEqual([]);
    expect(enAvanceIci({ ...scene({ perdue: true }), nouvellesSues: [sue] })).toMatchObject([{ dans: 36 }]);
    expect(paroleDeLaScene({ ...scene({}), locationId: "ailleurs" } as SceneState)).toBeNull();
  });

  it("une affaire fait craindre son nom, un service le fait crier, la crainte d'abord", () => {
    expect([lienAuPouvoir({ recherche: true, aServi: true }), lienAuPouvoir({ recherche: false, aServi: true }), lienAuPouvoir({ recherche: false, aServi: false })]).toEqual(["feared", "serves", "none"]);
  });
});
