import { describe, expect, it } from "vitest";
import { FORMES_DE_SOCIETE, type Groupe } from "./groupes";
import {
  AXES_DU_REGIME, aVoix, CLES_D_AXES, deplacerLeRegime, droitsDe, DROITS, echelleDe, empriseDe, formesVidees, justiceDe, MOT_DU_REGIME,
  nomDuRegime, NOMS_DE_REGIME, phraseDuRegime, poidsDuGroupe, regimeDeDepart, regimeDepuisRangs, regimeEnRangs, VESTIGES_MAX, zRegimeGarde,
  type FaitsDuRegime, type NomDeRegime, type Regime, type Vestige,
} from "./regimeAxes";
import type { CleDeTrace } from "./reponses";
import { VALEURS, type Valeur } from "./valeurs";

const valeurs = (v: Partial<Record<Valeur, number>> = {}) => VALEURS.map((c) => v[c] ?? 0);
const FAITS: FaitsDuRegime = { echelle: "kingdom", emprise: "lets_be", magie: false, milice: false, ennemiInterieur: false };
const ROI = regimeDeDepart("orders", valeurs({ freedom: -0.5 }), 0);
const GROUPE: Groupe = { genre: "class", cle: "workers", part: 0.8, bourse: 0.3, rang: 0.4, organisation: 0.1, secret: false };

describe("le départ (§2.4)", () => {
  it("chaque forme de société a son régime, qui se garde en huit rangs et se relit", () => {
    for (const f of FORMES_DE_SOCIETE)
      for (let u = 0; u < 1; u += 0.05) {
        const r = regimeDeDepart(f, valeurs(), u);
        const rangs = regimeEnRangs(r);
        expect(zRegimeGarde.safeParse(rangs).success, `${f} ${u}`).toBe(true);
        expect(regimeDepuisRangs(rangs)).toEqual(r);
      }
  });

  it("s'écarte de la table d'un cran sur un axe au plus", () => {
    for (const f of FORMES_DE_SOCIETE) {
      const table = regimeEnRangs(regimeDeDepart(f, valeurs(), 0));
      let ecarts = 0;
      for (let u = 0; u < 1; u += 0.02) {
        const d = regimeEnRangs(regimeDeDepart(f, valeurs(), u)).map((x, k) => Math.abs(x - table[k]!));
        expect(d.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1);
        ecarts += Math.max(...d);
      }
      expect(ecarts, f).toBeGreaterThan(0);
    }
  });

  it("une société à ordres commence par une personne ; plus elle est libre, plus de mains décident", () => {
    expect(ROI).toMatchObject({ lawmaker: "one", selection: "birth", legitimacy_source: "tradition", voice: "none" });
    expect(regimeDeDepart("orders", valeurs({ freedom: 0.6 }), 0).lawmaker).toBe("representatives");
    expect(regimeDeDepart("orders", valeurs({ freedom: 0.6, mutual_aid: 0.6 }), 0).lawmaker).toBe("assembly");
  });

  it("un trône désigne selon sa loi de succession ; un conseil marchand n'en a pas", () => {
    expect(regimeDeDepart("orders", valeurs(), 0, "election").selection).toBe("election");
    expect(regimeDeDepart("merchant", valeurs(), 0, "election").selection).toBe("cooptation");
  });
});

describe("le nom (§2.4)", () => {
  const CAS: Record<NomDeRegime, [Partial<Regime>, Partial<FaitsDuRegime>]> = {
    mobilization: [{ legitimacy_source: "person" }, { emprise: "mobilizes", milice: true, ennemiInterieur: true }],
    federation: [{}, { echelle: "league" }],
    chiefless: [{ lawmaker: "custom", voice: "house_heads" }, {}],
    species_rule: [{ belonging: "species" }, {}],
    theocracy: [{ lawmaker: "revealed" }, {}],
    mage_rule: [{ lawmaker: "council", voice: "initiates", selection: "trial" }, { magie: true }],
    people_rule: [{ legitimacy_source: "people" }, {}],
    soldier_rule: [{ voice: "arms", legitimacy_source: "force" }, {}],
    tyranny: [{ legitimacy_source: "person" }, {}],
    assembly_democracy: [{ lawmaker: "assembly", belonging: "soil" }, {}],
    merchant_republic: [{ lawmaker: "council", voice: "owners", legitimacy_source: "law" }, {}],
    house_rule: [{ powers: "scattered" }, {}],
    estates_monarchy: [{ lawmaker: "representatives" }, {}],
    royalty: [{}, {}],
  };
  it.each(NOMS_DE_REGIME)("%s se déduit des axes", (n) => {
    expect(nomDuRegime({ ...ROI, ...CAS[n][0] }, { ...FAITS, ...CAS[n][1] })).toBe(n);
    expect(MOT_DU_REGIME[n]).not.toMatch(/fascis/i);
  });

  it("il manque un seul des faits, et ce n'est pas un régime de mobilisation", () => {
    const [r, f] = CAS.mobilization;
    for (const sans of [{ milice: false }, { ennemiInterieur: false }, { emprise: "watches" as const }]) expect(nomDuRegime({ ...ROI, ...r }, { ...FAITS, ...f, ...sans })).toBe("tyranny");
  });

  it("sans mot qui convienne, on dit qui fait la loi", () => {
    const maitres = regimeDeDepart("slave", valeurs(), 0);
    expect(nomDuRegime(maitres, FAITS)).toBeNull();
    expect(phraseDuRegime(maitres)).toBe("Un conseil restreint y fait la loi, et il faut posséder pour avoir voix.");
  });

  it("l'échelle et l'emprise se lisent", () => {
    expect([echelleDe({ villes: 1, tutelles: 0, ligue: false }), echelleDe({ villes: 9, tutelles: 0, ligue: false }), echelleDe({ villes: 9, tutelles: 2, ligue: false })]).toEqual(["city", "kingdom", "empire"]);
    expect([empriseDe(0.2), empriseDe(0.5), empriseDe(0.9)]).toEqual(["lets_be", "watches", "mobilizes"]);
  });

  it("un vote sous une emprise forte est vide", () => {
    const vote: Regime = { ...ROI, popular_vote: "by_power" };
    expect([formesVidees(vote, "lets_be"), formesVidees(vote, "watches"), formesVidees(ROI, "mobilizes")]).toEqual([false, true, false]);
  });
});

describe("les vestiges (§2.4)", () => {
  it("un axe déplacé laisse son ancienne valeur, une par axe, trois au plus", () => {
    let etat: { regime: Regime; vestiges: Vestige[] } = { regime: ROI, vestiges: [] };
    etat = deplacerLeRegime(etat.regime, etat.vestiges, "lawmaker", "council", 100)!;
    expect(etat.vestiges).toEqual([[CLES_D_AXES.indexOf("lawmaker"), 0, 100]]);
    expect(deplacerLeRegime(etat.regime, etat.vestiges, "lawmaker", "council", 101)).toBeNull();
    etat = deplacerLeRegime(etat.regime, etat.vestiges, "lawmaker", "one", 110)!;
    expect(etat.vestiges).toEqual([[0, AXES_DU_REGIME.lawmaker.indexOf("council"), 110]]);
    for (const [axe, valeur] of [["voice", "adults"], ["powers", "four"], ["term", "fixed"]] as const) etat = deplacerLeRegime(etat.regime, etat.vestiges, axe, valeur, 120)!;
    expect(etat.vestiges).toHaveLength(VESTIGES_MAX);
    expect(etat.vestiges[0]![0]).toBe(CLES_D_AXES.indexOf("term"));
  });
});

describe("le poids d'un groupe (§2.2)", () => {
  it("est nul sans voix, et suit ce que le régime écoute", () => {
    const riche: Groupe = { ...GROUPE, cle: "owners", part: 0.09, bourse: 0.8 };
    expect(poidsDuGroupe(GROUPE, ROI)).toBe(0);
    const marchands = regimeDeDepart("merchant", valeurs(), 0);
    expect(aVoix(GROUPE, marchands)).toBe(false);
    expect(poidsDuGroupe(riche, marchands)).toBeCloseTo(0.072);
    const tous: Regime = { ...ROI, voice: "adults" };
    expect(poidsDuGroupe(GROUPE, tous)).toBeGreaterThan(poidsDuGroupe(riche, tous));
  });

  it("les gens tenus, hors la loi ou cachés n'ont jamais voix", () => {
    const tous: Regime = { ...ROI, voice: "adults" };
    for (const g of [{ ...GROUPE, genre: "bonded" as const }, { ...GROUPE, genre: "band" as const }, { ...GROUPE, secret: true }]) expect(aVoix(g, tous)).toBe(false);
  });
});

describe("qui juge (§2.5)", () => {
  it("chaque juge a son cas", () => {
    const deux: Regime = { ...ROI, powers: "two" };
    expect(justiceDe(ROI, "orders", valeurs())).toBe("prince");
    expect(justiceDe(deux, "orders", valeurs({ law: 0.5 }))).toBe("judge");
    expect(justiceDe({ ...deux, voice: "adults" }, "orders", valeurs({ freedom: 0.5 }))).toBe("peers");
    expect(justiceDe({ ...deux, lawmaker: "assembly" }, "orders", valeurs())).toBe("assembly");
    expect(justiceDe(ROI, "orders", valeurs(), { foi: true })).toBe("temple");
    expect(justiceDe(ROI, "orders", valeurs({ law: -0.5 }), { duel: true })).toBe("ordeal");
    expect(justiceDe(ROI, "lineages", valeurs())).toBe("houses");
  });
});

describe("qui a quels droits (§2.6)", () => {
  const ici = (v: Partial<Record<Valeur, number>> = {}, traces: CleDeTrace[] = [], regime: Partial<Regime> = {}) => ({ regime: { ...ROI, ...regime }, valeurs: valeurs(v), traces: new Set(traces) });

  it("qui est des nôtres a tout, sauf la voix là où personne n'en a", () => {
    expect(droitsDe(ici(), { appartenance: "ours" })).toEqual({ ...Object.fromEntries(DROITS.map((d) => [d, "full"])), vote: "none" });
    expect(droitsDe(ici({}, [], { voice: "adults" }), { appartenance: "ours" }).vote).toBe("full");
  });

  it("une personne asservie n'en a aucun ; affranchie, elle est à part", () => {
    expect(new Set(Object.values(droitsDe(ici(), { appartenance: "ours", servitude: "bonded" })))).toEqual(new Set(["none"]));
    expect(droitsDe(ici(), { appartenance: "ours", servitude: "freed" })).toMatchObject({ own: "apart", office: "none" });
  });

  it("le genre n'écarte que là où la maison arrange les unions", () => {
    const p = { appartenance: "ours", genreEcarte: true } as const;
    expect(droitsDe(ici(), p).inherit).toBe("full");
    expect(droitsDe(ici({ kinship: 0.6, union_choice: -0.6, rank: 0.3 }), p).inherit).toBe("none");
  });

  it("la magie suit l'interdit et l'école ; une loi d'exception vise la minorité seule", () => {
    expect(droitsDe(ici({}, ["magic_ban"]), { appartenance: "ours" }).magic).toBe("none");
    expect(droitsDe(ici({}, ["magic_school"]), { appartenance: "ours" }).magic).toBe("apart");
    expect(droitsDe(ici({}, ["persecution"]), { appartenance: "ours", minorite: true })).toMatchObject({ bear_arms: "none", own: "apart" });
    expect(droitsDe(ici({}, ["persecution"]), { appartenance: "ours" }).bear_arms).toBe("full");
  });
});
