import { describe, expect, it } from "vitest";
import { deplacementDe, FAITS_DU_REGIME, REPOS_DU_REGIME, vestigeDonneRaison, type FaitDuRegime } from "./deplacements";
import { direLAxe, PHRASE_DU_FAIT } from "./direLaContestation";
import type { Groupe } from "./groupes";
import { CLES_D_AXES, deplacerLeRegime, nomDuRegime, regimeDeDepart, type FaitsDuRegime, type Regime } from "./regimeAxes";
import { VALEURS } from "./valeurs";

const ROI: Regime = regimeDeDepart("orders", VALEURS.map((v) => (v === "freedom" ? -0.5 : 0)), 0);
const MARCHANDS = regimeDeDepart("merchant", VALEURS.map(() => 0), 0);
const VALLEE: Regime = { ...ROI, lawmaker: "assembly", voice: "arms", popular_vote: "assembly", powers: "four", term: "fixed", legitimacy_source: "people" };
const RIEN = { entraide: 0, guerrier: 0 };
const ORDINAIRE: FaitsDuRegime = { echelle: "kingdom", emprise: "lets_be", magie: false, milice: false, ennemiInterieur: false };
const un = (fait: FaitDuRegime, r: Regime) => deplacementDe(new Set([fait]), r, [], 1000, RIEN)?.pas ?? null;
/** Applique le même fait jusqu'à ce que plus rien ne bouge. */
const jusquAuBout = (fait: FaitDuRegime, r: Regime): Regime => {
  for (let k = 0; k < 12; k++) {
    const d = un(fait, r);
    if (!d) return r;
    r = { ...r, [d.axe]: d.valeur };
  }
  throw new Error(`${fait} ne se pose jamais`);
};

describe("ce qui déplace un régime (§2.4)", () => {
  it("qui doit payer une guerre convoque des représentants ; un revenu sûr en dispense", () => {
    expect(un("consent", ROI)).toEqual({ axe: "lawmaker", valeur: "representatives" });
    const etats: Regime = { ...ROI, lawmaker: "representatives" };
    expect(nomDuRegime(etats, ORDINAIRE)).toBe("estates_monarchy");
    expect(un("rent", etats)).toEqual({ axe: "lawmaker", valeur: "one" });
    expect(un("rent", ROI)).toBeNull();
  });

  it("une révolte gagnée contre un conseil porte son meneur au pouvoir, et la tyrannie meurt avec lui", () => {
    const tyran = jusquAuBout("leader_crowned", MARCHANDS);
    expect(nomDuRegime(tyran, ORDINAIRE)).toBe("tyranny");
    expect(un("leader_dead", tyran)).toEqual({ axe: "legitimacy_source", valeur: "tradition" });
    expect(un("leader_dead", ROI)).toBeNull();
  });

  it("la défaite rassemble le pouvoir, sauf dans une vallée en armes et solidaire ; ni la coutume ni les dieux ne la perdent", () => {
    expect(un("defeat", MARCHANDS)).toEqual({ axe: "lawmaker", valeur: "one" });
    expect(un("defeat", VALLEE)).toEqual({ axe: "lawmaker", valeur: "one" });
    expect(deplacementDe(new Set(["defeat"]), VALLEE, [], 1000, { entraide: 0.4, guerrier: 0.2 })).toBeNull();
    expect(un("defeat", regimeDeDepart("temple", [], 0))).toBeNull();
    expect(un("defeat", regimeDeDepart("bands", [], 0))).toBeNull();
  });

  it("chaque fait finit par ne plus rien changer, et se dit en français", () => {
    for (const fait of FAITS_DU_REGIME)
      for (const r of [ROI, MARCHANDS, VALLEE, regimeDeDepart("bands", [], 0), regimeDeDepart("temple", [], 0), regimeDeDepart("castes", [], 0)]) {
        const fin = jusquAuBout(fait, r);
        for (const a of CLES_D_AXES) expect(direLAxe(a, fin[a])).not.toBe("le pouvoir n'est plus le même");
        expect(PHRASE_DU_FAIT[fait].length).toBeGreaterThan(5);
      }
  });

  it("un seul axe par an, le fait le plus lourd ; un fait ordinaire attend une génération, une révolte n'attend pas", () => {
    expect(deplacementDe(new Set(["consent", "defeat"]), MARCHANDS, [], 1000, RIEN)?.fait).toBe("defeat");
    const { regime, vestiges } = deplacerLeRegime(ROI, [], "voice", "arms", 1000)!;
    expect(deplacementDe(new Set(["consent"]), regime, vestiges, 1000 + REPOS_DU_REGIME - 1, RIEN)).toBeNull();
    expect(deplacementDe(new Set(["consent"]), regime, vestiges, 1000 + REPOS_DU_REGIME, RIEN)).not.toBeNull();
    expect(deplacementDe(new Set(["charter_won"]), regime, vestiges, 1001, RIEN)).not.toBeNull();
  });

  it("qui avait voix sous l'ancien régime invoque la vieille charte", () => {
    const riches: Groupe = { genre: "class", cle: "owners", part: 0.1, bourse: 0.8, rang: 0.7, organisation: 0.4, secret: false };
    const avant: Regime = { ...ROI, voice: "owners" };
    const { regime, vestiges } = deplacerLeRegime(avant, [], "voice", "none", 1000)!;
    expect(vestigeDonneRaison(riches, regime, vestiges)).toBe(true);
    expect(vestigeDonneRaison({ ...riches, bourse: 0.1 }, regime, vestiges)).toBe(false);
    expect(vestigeDonneRaison(riches, regime, [])).toBe(false);
  });
});
