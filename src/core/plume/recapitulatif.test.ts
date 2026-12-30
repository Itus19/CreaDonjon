import { describe, expect, it } from "vitest";
import { TOURNURES_DU_RECAPITULATIF } from "@/src/i18n/plume";
import { formatCpFr } from "@/src/i18n/fr";
import { DEED_KINDS } from "../reputation/natures";
import { SeededRng } from "../dice/rng";
import { fait, ref, type FaitADire, type FaitNarrable } from "./fait";
import { carnetDesJournees, compterLesPhrases, journeesDe, lireLEvenement, listeDeNoms, rappelDOuverture, type EvenementVecu, type OuLOnEnEst, type QuiEtComment } from "./recapitulatif";
import { SYMBOLES_DU_RECAPITULATIF } from "./symboles";
import { verifierLesTournures } from "./verifier";

const PJ = ref("pj", "Aube", { estLePersonnage: true });
const NOMS = new Map([["fanal", "Le Fanal"], ["quais", "Les quais"], ["forge", "La forge de Corvin"], ["bran", "Bran"], ["mabelle", "Mabelle"]]);
const q: QuiEtComment = { graine: 7, personne: "tu", nom: "Aube", genre: "inconnu" };
const faits = (...fs: FaitADire[]): FaitNarrable[] => {
  const types: FaitNarrable[] = [];
  for (const f of fs) fait(types, f);
  return types;
};
let seq = 0;
const tour = (jour: number, heure: number, lieuId: string, fs: FaitADire[] = [], plus: Partial<NonNullable<EvenementVecu["debut"]>> = {}): EvenementVecu => {
  seq += 1;
  return { id: `e${seq}`, seq, ecritLe: new Date(1_800_000_000_000 + seq * 60_000).toISOString(), debut: { moment: { day: jour, hour: heure, minute: 0 }, lieuId, combatId: null, presents: [], bourse: null, ...plus }, faits: faits(...fs) };
};
const quete = (sorte: "quete_acceptee" | "quete_reussie" | "etape_accomplie", nom = "Le registre perdu"): FaitADire => ({ sorte, moyen: { cle: "", nom }, ...(sorte === "etape_accomplie" ? { texte: "Retrouver le registre" } : {}) });
const coup = (contre: string, id = contre): FaitADire => ({ sorte: "coup", acteur: PJ, cible: ref(id, contre), texte: "Épée 18 contre CA 12 : touché." });
const lire = (evenements: EvenementVecu[], plus: Partial<Parameters<typeof journeesDe>[0]> = {}) =>
  journeesDe({ pcId: "pj", evenements, actes: [], rencontres: [], noms: NOMS, dire: formatCpFr, ...plus });
const ici = (plus: Partial<OuLOnEnEst> = {}): OuLOnEnEst => ({ moment: { day: 9, hour: 20, minute: 0 }, lieu: "Le Fanal", avec: ["Mabelle"], enCombat: false, enRoute: null, quete: null, ...plus });
const PROPRE = /[{}[\]|]| {2}|undefined|null|(?:^|[.!?] )\p{Ll}/u;

describe("les tournures du récapitulatif", () => {
  it("passent le vérificateur, sans chiffre, et chaque moment se dit daté ou non", () => {
    expect(verifierLesTournures(TOURNURES_DU_RECAPITULATIF, SYMBOLES_DU_RECAPITULATIF)).toEqual([]);
    for (const l of TOURNURES_DU_RECAPITULATIF) {
      for (const t of l.textes) expect(t, l.lot).not.toMatch(/\d/);
      if (!/^pc_moment|^pc_journee_(?:ici|ailleurs)/.test(l.symbole)) continue;
      const dates = l.textes.filter((t) => t.includes("{quand}")).length;
      expect(Math.min(dates, l.textes.length - dates), l.lot).toBeGreaterThanOrEqual(5);
    }
  });
  it("aucun participe ne s'accorde avec le personnage : jamais « es », « êtes » ou « est » suivi d'un participe", () => {
    for (const t of TOURNURES_DU_RECAPITULATIF.flatMap((l) => l.textes)) expect(t).not.toMatch(/\[(?:t')?es\|/);
  });
});

describe("les journées du journal", () => {
  it("range les faits par jour, avec leurs lieux dans l'ordre", () => {
    const j = lire([tour(3, 9, "fanal", [quete("quete_acceptee")]), tour(3, 14, "quais"), tour(4, 8, "quais", [quete("quete_reussie")])]);
    expect(j.map((x) => [x.jour, x.lieux, x.moments.map((m) => m.sorte)])).toEqual([[3, ["Le Fanal", "Les quais"], ["quete_prise", "lieu"]], [4, ["Les quais"], ["quete_reussie"]]]);
  });
  it("un combat de plusieurs tours ne compte qu'une fois, contre qui l'on a le plus frappé", () => {
    const j = lire([tour(3, 9, "fanal", [coup("un rôdeur")]), tour(3, 9, "fanal", [coup("Bran"), coup("Bran")], { combatId: "c1" }), tour(3, 9, "fanal", [coup("Bran"), { sorte: "fin_du_combat", texte: "Le combat est terminé." }], { combatId: "c1" }), tour(3, 10, "fanal")]);
    expect(j[0]!.moments).toMatchObject([{ sorte: "combat", situation: { issue: "reussite" }, noms: { ennemi: { texte: "Bran" } } }]);
  });
  it("un acte dit déjà le combat contre la même personne ; une rumeur fausse n'est pas un acte", () => {
    const acte = { id: "a", kind: "victoire" as const, placeEntityId: null, occurredHour: 3 * 24 + 9, victimEntityId: "bran", isTrue: true, gravite: 1 };
    const j = lire([tour(3, 9, "fanal", [coup("Bran", "bran")])], { actes: [acte, { ...acte, id: "b", kind: "vol", isTrue: false }, { ...acte, id: "c", occurredHour: 10 }, { ...acte, id: "d", occurredHour: 8 * 24 }] });
    expect(j).toHaveLength(1);
    expect(j[0]!.moments.map((m) => m.sorte)).toEqual(["acte"]);
  });
  it("une personne dont on a seulement entendu parler n'est pas une rencontre", () => {
    const e = [tour(3, 9, "fanal"), tour(3, 10, "fanal", [], { presents: ["bran"] })];
    const decouverteLe = e[1]!.ecritLe;
    const j = lire(e, { rencontres: [{ id: "bran", nom: "Bran", decouverteLe }, { id: "loin", nom: "Le Duc", decouverteLe }] });
    expect(j[0]!.moments).toMatchObject([{ sorte: "rencontre", cases: { noms: "Bran" } }]);
  });
  it("l'argent se compte sur la journée, et une petite dépense ne se dit pas", () => {
    const j = lire([tour(3, 9, "fanal", [], { bourse: 1000 }), tour(3, 20, "fanal", [], { bourse: 2500 }), tour(4, 9, "fanal", [], { bourse: 2500 }), tour(4, 20, "fanal", [], { bourse: 2450 }), tour(5, 8, "fanal", [], { bourse: 1000 })]);
    expect(j.map((x) => x.moments.map((m) => [m.sorte, m.cases?.somme]))).toEqual([[["gain", "15 po"]], [["perte", "15 po"]], []]);
  });
  it("un lieu dont le personnage ne connaît pas le nom ne se dit pas", () => {
    expect(lire([tour(3, 9, "inconnu"), tour(3, 10, "secret")])[0]).toEqual({ jour: 3, lieux: [], moments: [] });
  });
});

describe("le rappel d'ouverture", () => {
  it("une partie de cent tours, rouverte : de trois à six phrases, aux trois personnes", () => {
    const rng = new SeededRng(3);
    const lieux = ["fanal", "quais", "forge"];
    const evenements = Array.from({ length: 100 }, (_, i) => {
      const fs = rng.nextInt(8) === 0 ? [[quete("quete_acceptee")], [quete("etape_accomplie")], [quete("quete_reussie")], [coup("Bran")]][rng.nextInt(4)]! : [];
      return tour(1 + Math.floor(i / 12), 8 + (i % 12), lieux[rng.nextInt(3)]!, fs, { bourse: 1000 + rng.nextInt(3000) });
    });
    const actes = DEED_KINDS.map((kind, i) => ({ id: kind, kind, placeEntityId: null, occurredHour: 24 + i * 9, victimEntityId: i % 2 ? "bran" : null, isTrue: true, gravite: i % 4 }));
    for (let jour = 1; jour <= 9; jour++)
      for (const personne of ["tu", "vous", "il"] as const) {
        const texte = rappelDOuverture({ ...q, personne, graine: jour }, lire(evenements.filter((e) => e.debut!.moment.day <= jour), { actes: actes.filter((a) => a.occurredHour < jour * 24 + 20) }), ici({ moment: { day: jour, hour: 20, minute: 0 }, quete: jour % 2 ? { titre: "Le registre perdu", etape: "Retrouver le registre." } : null }));
        expect(texte).not.toMatch(PROPRE);
        expect(texte).not.toMatch(/\.\./);
        expect(compterLesPhrases(texte), texte).toBeGreaterThanOrEqual(3);
        expect(compterLesPhrases(texte), texte).toBeLessThanOrEqual(6);
      }
  });
  it("une partie à peine commencée a déjà ses trois phrases : où, avec qui, ce qui pressait", () => {
    const texte = rappelDOuverture(q, [], ici({ avec: [], enCombat: true }));
    expect(texte).toContain("Fanal");
    expect(compterLesPhrases(texte)).toBeGreaterThanOrEqual(3);
  });
  it("date le premier fait depuis aujourd'hui, le suivant depuis le premier", () => {
    const texte = rappelDOuverture(q, lire([tour(6, 9, "fanal", [quete("quete_acceptee", "Le chat")]), tour(8, 9, "fanal", [quete("quete_reussie")])]), ici());
    expect(texte).toMatch(/trois jours plus tôt.*Le chat|Le chat.*trois jours plus tôt/i);
    expect(texte).toMatch(/surlendemain/i);
  });
  it("une quête finie ne rappelle plus ses étapes, et ce qui a plus de dix jours s'oublie", () => {
    const j = [tour(8, 9, "fanal", [quete("quete_acceptee"), quete("etape_accomplie")]), tour(8, 12, "fanal", [quete("quete_reussie")])];
    expect(rappelDOuverture(q, lire(j), ici()).match(/registre perdu/g)).toHaveLength(1);
    expect(rappelDOuverture(q, lire(j), ici({ moment: { day: 30, hour: 9, minute: 0 } }))).not.toContain("registre");
  });
  it("chaque acte se nomme, avec sa victime quand on la connaît", () => {
    for (const kind of DEED_KINDS)
      for (let graine = 0; graine < 8; graine++) {
        const j = lire([tour(9, 9, "fanal")], { actes: [{ id: kind, kind, placeEntityId: null, occurredHour: 9 * 24 + 9, victimEntityId: "bran", isTrue: true, gravite: 2 }] });
        const texte = rappelDOuverture({ ...q, graine }, j, ici());
        if (!["profanation", "complot_dejoue", "prodige"].includes(kind)) expect(texte, kind).toContain("Bran");
        expect(texte).not.toMatch(PROPRE);
      }
  });
});

describe("le carnet des journées", () => {
  const e = [tour(3, 9, "fanal", [quete("quete_acceptee")]), tour(4, 8, "fanal"), tour(7, 8, "quais", [coup("Bran")]), tour(7, 18, "forge"), tour(9, 8, "fanal")];
  it("ne montre que les journées finies, la plus récente d'abord, liées par le temps", () => {
    const c = carnetDesJournees(q, lire(e), 9);
    expect(c.map((x) => x.jour)).toEqual([7, 4, 3]);
    expect(c[0]!.texte).toMatch(/trois jours plus tard/i);
    expect(c[1]!.texte).toMatch(/le lendemain/i);
    for (const x of c) expect(x.texte).not.toMatch(PROPRE);
  });
  it("redonne le même texte à chaque lecture", () => {
    expect(carnetDesJournees(q, lire(e), 9)).toEqual(carnetDesJournees(q, lire(e), 9));
  });
  it("deux journées semblables et voisines ne s'ouvrent pas sur la même phrase", () => {
    const calmes = Array.from({ length: 40 }, (_, i) => tour(i + 1, 9, "fanal"));
    const c = carnetDesJournees(q, lire(calmes), 41).map((x) => x.texte);
    for (let i = 1; i < c.length; i++) expect(c[i]).not.toBe(c[i - 1]);
  });
});

it("une ligne du journal qui n'a pas la forme attendue compte comme absente", () => {
  const l = { id: "a", seq: 1, created_at: "2026-01-01", temps: { day: 1, hour: 2 }, lieu: "x", combat: null, presents: 3, bourse: null, types: "?" };
  expect(lireLEvenement(l, () => null)).toEqual({ id: "a", seq: 1, ecritLe: "2026-01-01", debut: null, faits: [] });
  expect(lireLEvenement({ ...l, temps: { day: 1, hour: 2, minute: 0 }, presents: [{ entityId: "b" }, 4] }, () => 5).debut).toEqual({ moment: { day: 1, hour: 2, minute: 0 }, lieuId: "x", combatId: null, presents: ["b"], bourse: 5 });
});
it("une longue liste de noms s'abrège", () => {
  expect(listeDeNoms(["Bran", "Mabelle", "Odon", "Anna"])).toBe("Bran, Mabelle et d'autres");
});
