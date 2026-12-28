import { describe, expect, it } from "vitest";
import { CHECK_CLASSIFY_CORPUS } from "@/src/core/ai/checkClassifyCorpus";
import { CATALOGUE_DES_TESTS_FR } from "@/src/i18n/testsDeLaFiche";
import { TESTS_PROBABLES_FR } from "@/src/i18n/testsProbablesFr";
import { interpretIntent, lectureSure } from "./intent";
import { questionAuMonde, testsProbables } from "./testsProbables";

const GARIN = { id: "entity:garin", label: "Garin", terms: ["Garin"] };
const catalog = { ...CATALOGUE_DES_TESTS_FR, targets: [GARIN] };
const lire = (text: string) => testsProbables(text, catalog, TESTS_PROBABLES_FR)?.tests.map((t) => t.id) ?? null;

describe("testsProbables — V4-25", () => {
  it("une phrase claire ne pose pas de question : le lexique l'a lue", () => {
    for (const t of ["je fouille la pièce", "jet d'Histoire", "j'attaque Garin", "Persuasion ?"]) expect(lire(t), t).toBeNull();
  });

  it("une parole, un regard, un geste sans risque se jouent sans question", () => {
    for (const t of [
      "je regarde autour de moi",
      "je dis à Garin que j'essaie de comprendre les runes",
      "« Garin, tu as cherché les traces du loup ? »",
      "j'ouvre la porte de la chambre",
      "je m'assois près du feu",
      "je reconnais Garin",
      "je caresse le chien",
      "je reste calme",
    ])
      expect(lire(t), t).toBeNull();
  });

  it("le savoir en jeu vient de la chose étudiée", () => {
    expect(lire("j'identifie la rune gravée sur la porte")).toEqual(["arcana", "history"]);
    expect(lire("je reconnais la plante qui pousse près du puits")).toEqual(["nature", "survival"]);
    expect(lire("j'essaie de me souvenir de ce que je sais sur l'ordre du Fanal")).toEqual(["history", "religion", "arcana"]);
  });

  it("s'essayer à une chose, ou devant quelqu'un", () => {
    expect(lire("j'essaie d'ouvrir la serrure")![0]).toBe("sleight_of_hand");
    expect(lire("je tente de gagner la confiance de Garin")).toEqual(["persuasion", "deception", "insight"]);
    // On s'essaie, le moteur ne sait pas à quoi : la question se pose, sans test proposé.
    expect(lire("j'essaie de remettre la roue d'aplomb")).toEqual([]);
  });

  it("deux verbes, deux tests : ce sont eux que l'on propose", () => {
    expect(lire("je fouille le coffre et je mens au garde")).toEqual(["investigation", "deception"]);
  });

  it("une bête se calme autrement qu'une personne ; trois tests au plus, jamais deux fois le même", () => {
    expect(lire("je calme le cheval affolé")![0]).toBe("animal_handling");
    expect(lire("je calme les clients")![0]).toBe("persuasion");
    const lus = lire("j'essaie de soulever la grille sans bruit")!;
    expect(lus.length).toBeLessThanOrEqual(3);
    expect(new Set(lus).size).toBe(lus.length);
  });

  it("ce que le moteur règle déjà seul ne se demande pas", () => {
    for (const t of ["j'essaie de dormir", "je tente de forger une épée", "j'essaie de désarmer le piège", "je finis mon tour"]) expect(lire(t), t).toBeNull();
  });

  it("une hypothèse ou un refus ne demande rien", () => {
    expect(lire("si je tentais de soulever la grille, je me blesserais")).toBeNull();
    expect(lire("je n'essaie pas de soulever la grille")).toBeNull();
  });

  it("un test absent de la fiche ne se propose pas", () => {
    const sans = { ...catalog, actions: catalog.actions.filter((a) => a.id !== "arcana") };
    expect(testsProbables("j'identifie la rune", sans, TESTS_PROBABLES_FR)!.tests.map((t) => t.id)).toEqual(["history"]);
  });
});

describe("questionAuMonde", () => {
  it("demande au monde ce que rien ne fixe encore, jamais dans une réplique", () => {
    expect(questionAuMonde("y a-t-il une porte de derrière à cette auberge ?", TESTS_PROBABLES_FR)).toBe(true);
    expect(questionAuMonde("est-ce qu'il pleut encore dehors ?", TESTS_PROBABLES_FR)).toBe(false);
    expect(questionAuMonde("je demande à Garin : y a-t-il une auberge ?", TESTS_PROBABLES_FR)).toBe(false);
  });
});

describe("le corpus, sans aucun modèle", () => {
  type Lu = { sur: string | null; question: string[] | null; oracle: boolean };
  const lireTout = (text: string, presents: readonly string[] = []): Lu => {
    const c = { ...CATALOGUE_DES_TESTS_FR, targets: presents.map((p) => ({ id: p, label: p, terms: [p] })) };
    const sure = lectureSure(text, c);
    const cle = (k: string, id: string) => (k === "ability_check" ? `test_${id}` : id);
    const p = interpretIntent(text, c);
    return {
      sur: sure ? cle(sure.kind, sure.id) : p.kind === "mechanical" ? cle(p.actionKind, p.action.id) : null,
      question: testsProbables(text, c, TESTS_PROBABLES_FR)?.tests.map((t) => cle(t.kind, t.id)) ?? null,
      oracle: questionAuMonde(text, TESTS_PROBABLES_FR),
    };
  };

  it("chaque test attendu est lu, ou proposé parmi les trois", () => {
    const manques = CHECK_CLASSIFY_CORPUS.filter((e) => e.expected === "check").filter((e) => {
      const l = lireTout(e.text, e.presents);
      return !(e.skills ?? []).some((s) => l.sur === s || l.question?.includes(s));
    });
    expect(manques.map((e) => e.text)).toEqual([]);
  });

  it("une phrase sans action à risque se joue sans question", () => {
    const questions = CHECK_CLASSIFY_CORPUS.filter((e) => e.expected === "none" || e.expected === "trivial").filter((e) => lireTout(e.text, e.presents).question !== null);
    expect(questions.map((e) => e.text)).toEqual([]);
  });

  it("le compte : lues juste sans modèle, et sans question", () => {
    const justes = CHECK_CLASSIFY_CORPUS.filter((e) => {
      const l = lireTout(e.text, e.presents);
      if (e.expected === "check") return l.question === null && l.sur !== null && (e.skills ?? []).includes(l.sur);
      if (e.expected === "oracle") return l.oracle;
      return l.sur === null && l.question === null && !l.oracle;
    });
    console.info(`Corpus lu juste, sans modèle ni question : ${justes.length}/${CHECK_CLASSIFY_CORPUS.length}\n${CHECK_CLASSIFY_CORPUS.filter((e) => !justes.includes(e)).map((e) => `${e.expected} · ${e.text} · ${JSON.stringify(lireTout(e.text, e.presents))}`).join("\n")}`);
    expect(justes.length).toBeGreaterThanOrEqual(40);
  });
});
