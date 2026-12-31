import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { griefContre, degreSuivant, REVOLTE, SUPPLIQUE } from "../worldgen/contestation";
import { cleDeLoi, effetsSur, loiDeLaCle, type Loi } from "../worldgen/lois";
import { MORES_AXES } from "../worldgen/moeurs";
import { regimeEnRangs, type Regime } from "../worldgen/regimeAxes";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { gouvernementVide, sousLaLoi, villeGouvernee, zGouvernement, type Gouvernement } from "./gouvernement";
import {
  avecLeDecret, ddDeLaCharge, decideSeul, demandesDIci, effetDeLaLoi, elire, finDuMandat, prevoir, laGardeTient, loisAPrendre, loisEnVigueur, promessesTrahies, repondreALaColere, uneAnneeDeColere, villeAGouverner, voieDe, voterLaLoi, voixQuIlFaut,
} from "./gouverner";

/** V4-298 — gouverner : les lois du personnage passent par les mêmes tables que celles de l'histoire. */
const ROI: Regime = { lawmaker: "one", voice: "none", belonging: "blood", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "tradition" };
const CITE: Regime = { lawmaker: "representatives", voice: "adults", belonging: "soil", selection: "election", popular_vote: "by_people", powers: "two", term: "fixed", legitimacy_source: "law" };
const ville = (regime: Regime | null, stability = 0.3, plus: Partial<NonNullable<SettlementBlockData["history_present"]>> = {}): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland",
    peoples: [{ key: "a", share: 80 }, { key: "b", share: 20 }], trades: [{ key: "paysan·ne", share: 50 }, { key: "tisserand·e", share: 30 }, { key: "commerçant·e", share: 20 }],
    history_present: {
      stability, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0),
      society: { classes: [18, 60, 6, 6, 10], institutions: [{ key: "town_council", force: 6, since: 900, origin: "custom" }, { key: "craft_guilds", force: 6, since: 900, origin: "custom" }] },
      ...(regime ? { politics: { axes: regimeEnRangs(regime) } } : {}), ...plus,
    },
  });
const v = (r: Regime, stability?: number, g?: Gouvernement) => villeAGouverner(ville(r, stability), g)!;
const REGNE_DUR: Loi = { sorte: "trace", trace: "strong_rule" };
const TAXE: Loi = { sorte: "edict", politique: "tax", famille: "cloth" };
const decret = (loi: Loi, annee = 1200, posee = true) => ({ loi: cleDeLoi(loi), posee, annee, etat: true });
const avec = (...lois: Loi[]) => lois.reduce((g, l) => avecLeDecret(g, decret(l)), gouvernementVide());

describe("gouverner (V4-298)", () => {
  it("une loi prise par le personnage fait ce que fait la même loi prise par un PNJ", () => {
    for (const loi of [REGNE_DUR, TAXE, { sorte: "trace", trace: "wage_cap" } as Loi]) {
      const deLHistoire = villeAGouverner(sousLaLoi(ville(ROI), decret(loi)))!;
      const deLui = v(ROI, 0.3, avec(loi));
      expect(deLui.page).toEqual(deLHistoire.page);
      expect(deLui.groupes).toEqual(deLHistoire.groupes);
      // Et ce qu'on lui annonce avant de trancher est ce que la contestation comptera.
      for (const e of effetDeLaLoi(v(ROI), loi, true)) {
        expect(e.effets).toEqual(effetsSur(loi, e.groupe));
        expect(e.grief).toEqual(griefContre(loi, e.groupe, v(ROI).mesures));
      }
    }
  });

  it("un prince décrète contre trois groupes : la colère monte d'un degré par an, comme dans l'histoire", () => {
    const loi: Loi = { sorte: "edict", politique: "ban", famille: "cloth" };
    const leses = prevoir(ville(ROI, 0.1), gouvernementVide(), decret(loi)).filter((e) => e.jusqua >= SUPPLIQUE);
    expect(leses.length).toBeGreaterThanOrEqual(3);
    let g = avec(loi);
    const attendus = new Map<string, number | null>(leses.map((e) => [e.cle, null]));
    let chute: string | null = null;
    for (let annee = 1200; annee < 1210 && !chute; annee++) {
      const r = uneAnneeDeColere(v(ROI, 0.1, g), g, { annee, impotLourd: false });
      for (const e of leses) {
        const avant = attendus.get(e.cle)!;
        attendus.set(e.cle, avant === null ? 0 : degreSuivant(avant, { agit: true, chute: 0, max: e.jusqua }));
        expect(r.colere.find((c) => c.group === e.cle)?.degree, `${e.cle} ${annee}`).toBe(attendus.get(e.cle));
      }
      g = { ...g, colere: r.colere };
      chute = r.chute;
    }
    // On la voit en ville, et la révolte emporte un pouvoir qu'on ne croit plus.
    expect(villeGouvernee(ville(ROI, 0.1), g).history_present!.politics!.contests!.length).toBeGreaterThanOrEqual(3);
    if (leses.some((e) => e.jusqua === REVOLTE)) expect(chute).not.toBeNull();
    expect(uneAnneeDeColere(v(ROI, 0.95, avec(loi)), avec(loi), { annee: 1200, impotLourd: false }).chute).toBeNull();
  });

  it("la ville gouvernée l'est une fois pour toutes ; lever sa loi rend la page et éteint la colère", () => {
    const page = ville(ROI, 0.1);
    const g = { ...avec(TAXE, REGNE_DUR), colere: [{ group: "class:workers", name: null, law: cleDeLoi(TAXE), degree: 3, since: 1200 }] };
    expect(villeGouvernee(villeGouvernee(page, g), g)).toEqual(villeGouvernee(page, g));
    const leve = avecLeDecret(g, decret(TAXE, 1201, false));
    expect(leve.colere).toEqual([]);
    expect(villeGouvernee(villeGouvernee(page, g), leve).history_present!.edicts).toEqual([]);
    expect(loisEnVigueur(villeGouvernee(page, g)).map(cleDeLoi).sort()).toEqual([cleDeLoi(TAXE), cleDeLoi(REGNE_DUR)].sort());
    expect(villeGouvernee(page, undefined)).toBe(page);
    expect(zGouvernement.safeParse(g).success).toBe(true);
  });

  it("au trône d'un seul on décrète ; ailleurs on propose, et le vote dit qui a manqué", () => {
    expect(decideSeul("state", ROI)).toBe(true);
    expect(decideSeul("council", ROI)).toBe(false);
    expect(decideSeul("state", CITE)).toBe(false);
    const contre = voterLaLoi(v(CITE), { sorte: "trace", trace: "wage_cap" }, true, { renom: 0, appuis: [] });
    expect(contre.passe).toBe(false);
    expect(contre.contre).toContain("class:workers");
    const appuye = voterLaLoi(v(CITE), { sorte: "trace", trace: "wage_cap" }, true, { renom: 0.5, appuis: ["class:workers"] });
    expect(appuye.pour).toBeGreaterThan(contre.pour);
    expect(voterLaLoi(v(CITE), { sorte: "trace", trace: "birth_reward" }, true, { renom: 0, appuis: [] }).passe).toBe(true);
    expect(voixQuIlFaut({ ...CITE, lawmaker: "custom", powers: "four" })).toBeGreaterThan(voixQuIlFaut(CITE));
  });

  it("une charge de ville règle le commerce ; les lois sont au trône ; trois édits, pas un de plus", () => {
    expect(loisAPrendre(v(CITE), "council").every((l) => l.sorte === "edict")).toBe(true);
    expect(loisAPrendre(v(CITE), "state").some((l) => l.sorte === "trace")).toBe(true);
    const plein = avec(TAXE, { sorte: "edict", politique: "tax", famille: "salt" }, { sorte: "edict", politique: "ban", famille: "drink" });
    expect(loisAPrendre(v(CITE, 0.6, plein), "council")).toEqual([]);
  });

  it("l'élection se calcule : le renom, la parole, l'appui et les promesses pèsent ; l'usure coûte", () => {
    const base = { renom: 0, parole: 0, don: false, appuis: [], promesses: [], usure: 0, graine: 12 };
    const nu = elire(v(CITE), "election", base);
    expect(nu.passe).toBe(false);
    for (const plus of [{ renom: 0.8 }, { parole: 8 }, { don: true }, { appuis: ["class:workers"] }, { promesses: [{ groupe: "class:workers", demande: "pose:trace:birth_reward" }] }]) expect(elire(v(CITE), "election", { ...base, ...plus }).pour, JSON.stringify(plus)).toBeGreaterThan(nu.pour);
    expect(elire(v(CITE), "election", { ...base, usure: 40 }).pour).toBeLessThan(nu.pour);
    expect(elire(v(CITE), "election", { ...base, renom: 0.6, parole: 6 }).passe).toBe(true);
    expect(elire(v(CITE), "election", base)).toEqual(nu);
  });

  it("la voie se lit sur le régime ; un trône de naissance ne se demande pas", () => {
    expect([voieDe("council", ROI), voieDe("state", ROI), voieDe("state", CITE), voieDe("fief", CITE)]).toEqual(["appointment", "blood", "election", "grant"]);
    expect(ddDeLaCharge("state", 0)).toBeGreaterThan(ddDeLaCharge("council", 0));
    expect(ddDeLaCharge("council", 1)).toBeLessThan(ddDeLaCharge("council", 0));
  });

  it("acheter les meneurs ou les écraser les fait taire ; une garde faible n'écrase rien", () => {
    const c = { group: "class:workers", name: null, law: cleDeLoi(TAXE), degree: 4, since: 1200 };
    const g = { ...avec(TAXE), colere: [c] };
    expect(repondreALaColere(g, c.law, "acheter", v(ROI)).colere[0]!.degree).toBe(-10);
    const faible = v(CITE, 0.2);
    expect(laGardeTient(faible)).toBe(false);
    expect(repondreALaColere(g, c.law, "reprimer", faible)).toMatchObject({ colere: [{ degree: 5 }], usure: 10 });
    const forte = { ...faible, mesures: { ...faible.mesures, zele: 0.8 } };
    expect(repondreALaColere(g, c.law, "reprimer", forte).colere[0]!.degree).toBe(-20);
  });

  it("un mandat finit, une charge révocable se perd ; une promesse trahie se compte", () => {
    expect(finDuMandat(v(CITE, 0.6), { charge: "council", depuis: 1200, annee: 1202 })).toBe("term");
    expect(finDuMandat(v(ROI, 0.6), { charge: "state", depuis: 1200, annee: 1230 })).toBeNull();
    expect(finDuMandat(v({ ...CITE, term: "revocable" }, 0.05, { ...gouvernementVide(), usure: 30 }), { charge: "council", depuis: 1200, annee: 1200 })).toBe("recalled");
    const promis = { ...gouvernementVide(), promesses: [{ groupe: "class:arms", demande: "pose:trace:standing_army" }] };
    expect(promessesTrahies(v(ROI), promis)).toHaveLength(1);
    const tenu = avecLeDecret(promis, decret({ sorte: "trace", trace: "standing_army" }));
    expect(promessesTrahies(v(ROI, 0.6, tenu), tenu)).toEqual([]);
  });

  it("ce qu'on peut promettre vient de ce que les groupes demandent ; un monde simple ne se gouverne pas", () => {
    const d = demandesDIci(v(ROI), "state");
    expect(d.length).toBeGreaterThan(0);
    for (const x of d) expect(loiDeLaCle(x.cle.slice(x.cle.indexOf(":") + 1))).not.toBeNull();
    expect(villeAGouverner(ville(null))).toBeNull();
  });
});
