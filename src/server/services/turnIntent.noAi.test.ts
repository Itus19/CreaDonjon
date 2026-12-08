import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * V3-B1 — Le garde-fou du critere central du ticket : « **Aucun appel au
 * modele de narration avant que la resolution mecanique ait produit son
 * resultat.** Verifie par un test, pas par une convention. »
 *
 * **Mise a jour au cablage de la narration (V3-B2).** Ce fichier annoncait
 * lui-meme, depuis V3-B1 : « le jour ou V3-B2 branchera la narration, ce
 * test tombera — et c'est exactement ce qu'on veut : il faudra alors venir
 * ici ecrire l'ordre a la main, en connaissance de cause ». C'est fait :
 * `app/api/solo/tour/route.ts` appelle desormais `narrateSoloTurn` — mais
 * seulement APRES `playTurn`, jamais avant, et seulement en best-effort
 * (specs/cible-locale-et-ia.md §4). La garantie la plus forte (« aucun
 * appel nulle part sur ce chemin ») reste vraie pour les quatre fichiers
 * qui font REELLEMENT tourner la mecanique — `route.ts` n'en fait pas
 * partie, il les enveloppe, et c'est desormais un ORDRE qu'on verifie,
 * pas une absence.
 *
 * Meme motif que `publicShare.blockCoverage.test.ts` : lit les sources, ne
 * touche ni la base ni le reseau, s'execute donc partout — y compris sans
 * `.env.local`, ou les tests d'integration se sautent en silence.
 */

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Le noyau du tour : jamais un appel d'IA, sans aucune exception. */
const STRICT_PATH = [
  "src/core/rules/intent.ts",
  "src/server/services/turnIntent.ts",
  "src/server/services/turnLoop.ts",
  "components/solo/IntentBar.tsx",
  // V3.2-277 (ADR 0147) : le DD fin se calcule sur ce chemin, sans aucun appel d'IA.
  "src/core/rules/fineDc.ts",
  "src/server/services/fineDc.ts",
  "src/server/services/checkClues.ts",
];

/**
 * Les portes d'entree de l'IA dans ce depot. `src/server/ai/` est la seule
 * (regle absolue 12) ; `promptSafety` et les schemas de proposition de
 * `src/core/ai/` n'appellent rien eux-memes, mais leur presence sur ce
 * chemin signalerait qu'un prompt s'y construit.
 */
const AI_MARKERS = ["@/src/server/ai/", "@/src/core/ai/", "runAiCompletion", "AiProvider", "ai_proposals"];

function sourceOf(relativePath: string): string {
  return readFileSync(new URL(relativePath, `file://${ROOT}`), "utf8");
}

/** Lignes de code seulement — un marqueur en commentaire explique justement pourquoi il n'y en a pas. */
function codeLines(source: string): string[] {
  return source.split("\n").filter((line) => !line.trimStart().startsWith("*") && !line.trimStart().startsWith("//"));
}

describe("le noyau du tour n'appelle jamais aucun modele", () => {
  for (const file of STRICT_PATH) {
    it(`${file} n'importe rien d'un fournisseur d'IA`, () => {
      const lines = codeLines(sourceOf(file));
      for (const marker of AI_MARKERS) {
        const offending = lines.filter((line) => line.includes(marker));
        expect(offending, `${file} mentionne ${marker} hors commentaire`).toEqual([]);
      }
    });
  }
});

describe("la route du tour appelle l'IA, mais jamais avant playTurn", () => {
  it("getOpenAiCompatibleProviderFromEnv() et narrateSoloTurn() n'apparaissent qu'APRES l'appel a playTurn(", () => {
    const lines = codeLines(sourceOf("app/api/solo/tour/route.ts"));
    const playTurnCallIndex = lines.findIndex((line) => line.includes("playTurn("));
    expect(playTurnCallIndex, "playTurn( doit etre appele dans ce fichier").toBeGreaterThanOrEqual(0);

    // Les CALLS, jamais les imports : un `import { x } from "..."` ne
    // contient pas `x(`, seul un site d'appel reel le fait — inutile de
    // filtrer les imports a part, la forme textuelle les exclut deja.
    // V3.1-224 : la route ne construit plus son fournisseur depuis l'environnement,
    // elle résout celui du COMPTE (`resolveProviderForUser`). Le verrou est inchangé :
    // quel que soit son nom, l'appel d'IA vient APRÈS que le tour est joué et journalisé.
    // V3.2-24 (ADR 0113) : le fournisseur se résout désormais AVANT le tour,
    // pour le classement « faut-il un jet ? » ; la NARRATION, elle, reste après.
    const callIndex = lines.findIndex((line) => line.includes("narrateSoloTurn("));
    expect(callIndex, "narrateSoloTurn( doit apparaitre dans ce fichier").toBeGreaterThanOrEqual(0);
    expect(callIndex, "narrateSoloTurn( doit venir APRES playTurn(").toBeGreaterThan(playTurnCallIndex);
  });

  it("avant playTurn(, le seul appel d'IA est le classement (ADR 0113), qui ne raconte rien", () => {
    const lines = codeLines(sourceOf("app/api/solo/tour/route.ts"));
    const before = lines.slice(0, lines.findIndex((line) => line.includes("playTurn(")));
    const aiCalls = before.filter((line) => /\b(narrate\w*|askSoloGm|runAiCompletion|classifySoloAction)\(/.test(line));
    expect(aiCalls.length, "le classement doit être appelé avant le tour").toBe(1);
    expect(aiCalls[0]).toContain("classifySoloAction(");
  });
});

describe("V3.2-273 (ADR 0146) : le tour part avant le récit", () => {
  for (const [file, narration] of [
    ["app/api/solo/tour/route.ts", "narrateSoloTurn("],
    ["app/api/solo/tour/encaisser/route.ts", "narrerTourSoloSansFaillir("],
  ] as const) {
    it(`${file} écrit le tour en première ligne, puis appelle la narration dans le second temps`, () => {
      const lines = codeLines(sourceOf(file));
      const premiereLigne = lines.findIndex((line) => line.includes("reponseEnDeuxTemps(result,"));
      expect(premiereLigne, "la réponse en deux temps doit porter le tour joué").toBeGreaterThanOrEqual(0);
      const appel = lines.findIndex((line) => line.includes(narration));
      expect(appel, `${narration} doit venir après la première ligne`).toBeGreaterThan(premiereLigne);
      expect(lines.some((line) => line.includes("export const maxDuration")), "la durée permise est déclarée").toBe(true);
    });
  }
});

describe("le classement (V3.2-23) ne touche jamais au tour", () => {
  const TURN_MARKERS = ["playTurn(", "executeIntent(", "applyRuntimeStateChange(", "insertSessionEvent(", "putSceneState(", "advanceTime("];

  it("src/server/ai/soloClassify.ts n'écrit rien et ne joue rien", () => {
    const lines = codeLines(sourceOf("src/server/ai/soloClassify.ts"));
    for (const marker of TURN_MARKERS) {
      expect(lines.filter((line) => line.includes(marker)), `soloClassify.ts mentionne ${marker}`).toEqual([]);
    }
    expect(sourceOf("src/server/ai/soloClassify.ts")).toContain("runAiCompletion(");
  });
});

describe("le bouton MJ (V3-D4) ne touche jamais au tour", () => {
  /** Les deux fichiers de ce chemin : la route, et l'appel IA lui-meme. */
  const NO_TURN_PATH = ["app/api/solo/mj/route.ts", "src/server/ai/soloGmQuestion.ts"];

  /** Aucune de ces fonctions ne doit apparaitre : c'est exactement ce qui ferait avancer un tour (jet, effet, budget, horloge de scene). */
  const TURN_MARKERS = [
    "playTurn(",
    "executeIntent(",
    "resolveIntentRequest(",
    "resolveIntentRequestFromRoll(",
    "applyRuntimeStateChange(",
    "advanceTime(",
    "putSceneState(",
  ];

  for (const file of NO_TURN_PATH) {
    it(`${file} n'appelle aucune fonction de la boucle de tour`, () => {
      const lines = codeLines(sourceOf(file));
      for (const marker of TURN_MARKERS) {
        const offending = lines.filter((line) => line.includes(marker));
        expect(offending, `${file} mentionne ${marker}`).toEqual([]);
      }
    });
  }

  it("appelle bien un modele — sinon ce garde-fou ne prouverait rien", () => {
    expect(sourceOf("src/server/ai/soloGmQuestion.ts")).toContain("runAiCompletion(");
  });

  it("journalise en `note`, jamais en `roll`/`player_action`/`rule_application`/`world_update`", () => {
    const source = sourceOf("src/server/ai/soloGmQuestion.ts");
    expect(source).toContain('kind: "note"');
  });
});

describe("le journal precede tout le reste", () => {
  it("chaque tour resolu passe par `journalTurn` avant de rendre son resultat", () => {
    const source = sourceOf("src/server/services/turnIntent.ts");
    // Un `return { kind: "roll" | "player_action" }` qui ne serait pas
    // precede de sa journalisation rendrait un fait au client sans jamais
    // l'avoir ecrit — le tour existerait a l'ecran et nulle part ailleurs.
    const returns = source.split("\n").filter((line) => /^\s*return \{ kind: "(roll|player_action)"/.test(line));
    expect(returns.length).toBeGreaterThan(0);
    for (const line of returns) {
      expect(line, "le resultat rendu doit porter l'identifiant de l'evenement journalise").toContain("eventId");
    }
    expect(source).toContain("const eventId = await journalTurn(");
  });
});

describe("le récit demandé à part (V3.2-20) ne rejoue jamais le tour", () => {
  /** La route ne fait que raconter un jet déjà journalisé : aucun dé, aucun effet, aucune écriture de tour. */
  const MARKERS = ["playTurn(", "playEncashedTurnFromRoll(", "executeIntent(", "resolveIntentRequest(", "resolveIntentRequestFromRoll(", "applyRuntimeStateChange("];
  const file = "app/api/solo/tour/[eventId]/raconter/route.ts";
  it(`${file} n'appelle aucune fonction qui joue un tour`, () => {
    const lines = codeLines(sourceOf(file));
    for (const marker of MARKERS) {
      const offending = lines.filter((line) => line.includes(marker));
      expect(offending, `${file} mentionne ${marker}`).toEqual([]);
    }
  });
});
