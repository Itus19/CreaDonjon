import { describe, expect, it } from "vitest";
import type { FinancesDeVille } from "../worldgen/financesPresentes";
import { droitsDe, regimeDeDepart, type PersonneDevantLaLoi } from "../worldgen/regimeAxes";
import { NB_VALEURS } from "../worldgen/valeurs";
import {
  ANS_D_ESSAI, engagementsOuverts, frauder, JOURS_DE_CORVEE, JOURS_DE_L_APPEL, JOURS_DU_SERVICE, JOURS_POUR_HABITER, JOURS_POUR_PAYER, MANQUES_AVANT_DESERTION, nouveauxDevoirs, paroleDeDevoir, passerLesJours,
  payerLImpot, payerUnRemplacant, quitterLeService, sEngager, servir, SOLDE_DU_JOUR_CP, type JourneeEnVille, type SuiteDesDevoirs,
} from "./devoirs";
import { zDevoirs, type Devoirs } from "./devoirsEtat";

const loi = { regime: regimeDeDepart("orders", new Array(NB_VALEURS).fill(0), 0), valeurs: new Array<number>(NB_VALEURS).fill(0), traces: new Set<never>() };
const droits = (appartenance: PersonneDevantLaLoi["appartenance"]) => droitsDe(loi, { appartenance });

// Les quatre États du §7.9.
const MARENQUE: FinancesDeVille = { base: "gates", form: "coin", collector: "communes", levy: "all_adults", command: "captains", funded: ["granaries", "roads", "care", "guard"] };
const BRANNOIS: FinancesDeVille = { base: "heads", form: "coin", collector: "farmed", levy: "paid", command: "ruler", funded: ["splendour"] };
const BRUMEVAL: FinancesDeVille = { base: "gates", form: "coin", collector: "agents", levy: "mercenaries", command: "paymaster", funded: ["guard"] };
const ORSENE: FinancesDeVille = { base: "land", tenancy: true, form: "kind", collector: "houses", levy: "sworn", command: "houses", funded: [] };

const ici = (finances: FinancesDeVille, p: Partial<JourneeEnVille> = {}): JourneeEnVille => ({
  cityId: "v",
  finances,
  guerre: null,
  maisonRefuse: false,
  personne: { droits: droits("ours"), desNotres: true },
  jourCp: 100,
  ...p,
});
const vivre = (d: Devoirs, jour: number, v: JourneeEnVille | null, residence: string | null = "v") => passerLesJours(d, { jour, residence, ici: v, joursParAn: 360 });
const sortes = (s: readonly SuiteDesDevoirs[]) => s.map((x) => x.quoi);
/** Installé depuis assez longtemps pour devoir l'impôt. */
const installe = (v: JourneeEnVille) => vivre(vivre(nouveauxDevoirs(0), 1, v).devoirs, 1 + JOURS_POUR_HABITER, v);

describe("les quatre États du §7.9 (V4-342)", () => {
  it("Marenque : qui y habite est appelé à la guerre et ne doit rien l'an, puisqu'il paie aux portes ; un étranger n'est pas appelé", () => {
    const calme = installe(ici(MARENQUE));
    expect(calme.suites).toEqual([]);
    const guerre = vivre(calme.devoirs, 95, ici(MARENQUE, { guerre: "war:1" }));
    expect(sortes(guerre.suites)).toEqual(["appele"]);
    expect(vivre(calme.devoirs, 95, ici(MARENQUE, { guerre: "war:1", personne: { droits: droits("guest"), desNotres: false } })).suites).toEqual([]);
    expect(engagementsOuverts(ici(MARENQUE, { guerre: "war:1" }))).toEqual([]);
  });

  it("le Brannois : la tête se paie à un fermier, une fois et demie, et l'on s'engage à la solde", () => {
    const r = installe(ici(BRANNOIS));
    expect(r.suites).toEqual([{ quoi: "impot_du", impot: expect.objectContaining({ montantCp: 1_500, jours: 0, limite: 91 + JOURS_POUR_PAYER }) }]);
    expect(engagementsOuverts(ici(BRANNOIS))).toEqual(["paid"]);
    const s = sEngager(r.devoirs, "paid", { cityId: "v", jour: 91, soldeCp: SOLDE_DU_JOUR_CP });
    const demain = vivre(s, 101, ici(BRANNOIS));
    expect(demain.recuCp).toBe(10 * SOLDE_DU_JOUR_CP);
    // Et se retrouver dans la mutinerie : la solde manque, il peut partir sans délit.
    const impayee = vivre(s, 101, ici({ ...BRANNOIS, unpaid: true }));
    expect(impayee.recuCp).toBe(0);
    expect(impayee.devoirs.service!.duCp).toBe(10 * SOLDE_DU_JOUR_CP);
    expect(quitterLeService(impayee.devoirs)!.delit).toBeNull();
    expect(quitterLeService(demain.devoirs)!.delit).toBe("desertion");
  });

  it("Brumeval : rien à payer l'an, et une compagnie embauche seulement quand la guerre est là", () => {
    expect(installe(ici(BRUMEVAL)).suites).toEqual([]);
    expect(engagementsOuverts(ici(BRUMEVAL))).toEqual([]);
    expect(engagementsOuverts(ici(BRUMEVAL, { guerre: "war:2" }))).toEqual(["mercenaries"]);
    const s = sEngager(nouveauxDevoirs(5), "mercenaries", { cityId: "v", jour: 5, soldeCp: 300 });
    expect(sortes(vivre(s, 6, ici(BRUMEVAL)).suites)).toEqual(["licencie"]);
    expect(quitterLeService(s)!.delit).toBeNull();
  });

  it("Orsène : l'impôt de la terre descend sur qui la loue, en nature ; on y jure à une maison, et l'on la suit quand elle refuse l'appel", () => {
    expect(installe(ici(ORSENE)).suites).toEqual([]);
    expect(sortes(installe(ici(ORSENE, { personne: { droits: droits("ours"), desNotres: true, travailleLaTerre: true } })).suites)).toEqual(["impot_du"]);
    expect(engagementsOuverts(ici(ORSENE))).toEqual(["sworn"]);
    const jure = sEngager(nouveauxDevoirs(5), "sworn", { cityId: "v", jour: 5, soldeCp: 0 });
    expect(sortes(vivre(jure, 6, ici(ORSENE, { guerre: "war:3" })).suites)).toEqual(["appele"]);
    const refus = vivre(jure, 6, ici(ORSENE, { guerre: "war:3", maisonRefuse: true }));
    expect(sortes(refus.suites)).toEqual(["maison_refuse"]);
    expect(refus.devoirs.appel).toBeUndefined();
    expect(quitterLeService(jure)!.delit).toBe("perjury");
  });
});

describe("l'impôt de l'année", () => {
  it("n'est dû qu'après une saison de logis, puis une fois l'an ; partir ailleurs remet le compte à zéro", () => {
    const v = ici(BRANNOIS);
    expect(vivre(vivre(nouveauxDevoirs(0), 1, v).devoirs, JOURS_POUR_HABITER, v).suites).toEqual([]);
    const paye = payerLImpot(installe(v).devoirs, 5_000)!;
    expect(paye.payeCp).toBe(1_500);
    expect(vivre(paye.devoirs, 400, v).suites).toEqual([]);
    expect(sortes(vivre(paye.devoirs, 91 + 360, v).suites)).toEqual(["impot_du"]);
    expect(vivre(paye.devoirs, 91 + 360, ici(BRANNOIS, { cityId: "w" }), "w").suites).toEqual([]);
    expect(payerLImpot(installe(v).devoirs, 1_499)).toEqual({ devoirs: installe(v).devoirs, payeCp: 0 });
  });

  it("un rang en exempte ; loin de la ville, personne ne réclame, et le compte attend le retour", () => {
    expect(installe(ici(BRANNOIS, { personne: { droits: droits("ours"), desNotres: true, aUnRang: true } })).suites).toEqual([]);
    const ailleurs = vivre(vivre(nouveauxDevoirs(0), 1, ici(BRANNOIS)).devoirs, 200, null);
    expect(ailleurs.suites).toEqual([]);
    expect(sortes(vivre(ailleurs.devoirs, 201, ici(BRANNOIS)).suites)).toEqual(["impot_du"]);
  });

  it("là où l'on doit des journées, on les fait ou on les rachète", () => {
    const v = ici({ ...BRANNOIS, form: "labour", collector: "agents" });
    const du = installe(v).devoirs;
    expect(du.impot).toMatchObject({ jours: JOURS_DE_CORVEE });
    const auTravail = { ...du, impot: { ...du.impot!, enCours: true as const } };
    expect(vivre(auTravail, 95, v).devoirs.impot!.faits).toBe(4);
    const fini = vivre(auTravail, 91 + JOURS_DE_CORVEE, v);
    expect(sortes(fini.suites)).toEqual(["journees_faites"]);
    expect(fini.devoirs.impot).toBeUndefined();
    expect(payerLImpot(du, 100_000)!.payeCp).toBe(du.impot!.montantCp);
  });

  it("passé le délai, c'est un délit ; frauder se joue sur le zèle de la garde, et un fermier s'achète", () => {
    const du = installe(ici(BRANNOIS)).devoirs;
    expect(vivre(du, 91 + JOURS_POUR_PAYER + 1, ici(BRANNOIS)).suites).toEqual([{ quoi: "delit", delit: "fraud" }]);
    expect(frauder(du, { zele: 0.6, tirage: 0.1 })).toMatchObject({ pris: true });
    expect(frauder(du, { zele: 0.6, tirage: 0.9 })!.devoirs.impot).toBeUndefined();
    expect(frauder(nouveauxDevoirs(1), { zele: 0.6, tirage: 0.9 })).toBeNull();
  });
});

describe("l'appel aux armes", () => {
  const v = ici(MARENQUE, { guerre: "war:1" });
  const appele = vivre(installe(ici(MARENQUE)).devoirs, 95, v).devoirs;

  it("une seule fois par guerre ; servir finit au bout des jours dus", () => {
    const s = servir(appele, 95)!;
    expect(s.service).toMatchObject({ genre: "called", jours: JOURS_DU_SERVICE });
    const fini = vivre(s, 95 + JOURS_DU_SERVICE, v);
    expect(sortes(fini.suites)).toEqual(["service_fini"]);
    expect(vivre(fini.devoirs, 95 + JOURS_DU_SERVICE + 30, v).suites).toEqual([]);
  });

  it("un remplaçant se paie là où l'argent achète tout ; ne pas répondre, ou ne plus paraître, est une désertion", () => {
    expect(payerUnRemplacant(appele, { commerce: false, bourseCp: 100_000, gageCp: 20 })).toBe("usage");
    expect(payerUnRemplacant(appele, { commerce: true, bourseCp: 100, gageCp: 20 })).toBe("bourse");
    expect(payerUnRemplacant(appele, { commerce: true, bourseCp: 100_000, gageCp: 20 })).toMatchObject({ payeCp: 20 * JOURS_DU_SERVICE });
    expect(vivre(appele, 95 + JOURS_DE_L_APPEL + 1, v).suites).toEqual([{ quoi: "delit", delit: "desertion" }]);
    const absent = vivre(servir(appele, 95)!, 95 + MANQUES_AVANT_DESERTION + 1, null);
    expect(absent.suites).toEqual([]);
    const retour = vivre(absent.devoirs, 95 + MANQUES_AVANT_DESERTION + 2, v);
    expect(retour.suites).toEqual([{ quoi: "delit", delit: "desertion" }]);
    expect(retour.devoirs.service).toBeUndefined();
  });

  it("la paix faite avant la réponse, l'appel tombe", () => {
    expect(sortes(vivre(appele, 97, ici(MARENQUE)).suites)).toEqual(["appel_leve"]);
  });

  it("l'état se relit tel quel, et reste borné après mille ans de guerres", () => {
    let d = appele;
    for (let k = 0; k < 50; k++) d = vivre({ ...d, appel: undefined }, 100 + k * ANS_D_ESSAI, ici(MARENQUE, { guerre: `war:${k}` })).devoirs;
    expect(zDevoirs.parse(JSON.parse(JSON.stringify(d)))).toEqual(JSON.parse(JSON.stringify(d)));
  });
});

describe("ce que dit le personnage", () => {
  it.each([
    ["Quels impôts paie-t-on ici ?", "demande"],
    ["Qui porte les armes dans ce pays ?", "demande"],
    ["Je paie mon impôt au fermier.", "payer"],
    ["Je fais mes journées de corvée.", "travailler"],
    ["Je cache mes biens pour ne pas payer l'impôt.", "frauder"],
    ["Je glisse une bourse au percepteur pour qu'il m'oublie.", "soudoyer"],
    ["Je réponds à l'appel aux armes.", "servir"],
    ["Je paie quelqu'un pour servir à ma place.", "remplacant"],
    ["Je m'engage à la solde du prince.", "s_engager"],
    ["Je jure fidélité à la maison de la marche.", "s_engager"],
    ["Je m'enrôle dans la compagnie.", "s_engager"],
    ["Je quitte l'armée.", "quitter"],
    ["Je cherche quelqu'un pour soigner mes blessures.", "soin"],
    ["Je me fais soigner au temple.", "soin"],
  ])("« %s »", (texte, attendu) => expect(paroleDeDevoir(texte)).toBe(attendu));

  it.each(["Je paie ma bière.", "Je soigne le blessé.", "Je lance Soin des blessures sur Aube.", "Je m'assieds.", "Je demande au garde ce qu'est la guerre."])("« %s » n'en parle pas", (t) => expect(paroleDeDevoir(t)).toBeNull());
});
