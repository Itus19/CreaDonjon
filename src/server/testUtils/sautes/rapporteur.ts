import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { parseEnv } from "node:util";
import type { Reporter, TestCase, TestModule } from "vitest/node";
import { recapitulerSautes, variablesManquantes, type TestSaute } from "./recapitulatif";

/**
 * V3.2-264 — rapporteur Vitest qui affiche, APRÈS le bilan, ce qui n'a pas
 * été vérifié et pourquoi (voir `recapitulatif.ts`). Branché dans
 * `vitest.config.ts` à côté du rapporteur par défaut.
 *
 * `TESTS_SANS_SAUT=1` fait échouer la suite dès qu'un test est sauté (hors
 * todo) : c'est ce que posera une intégration continue, où tout doit être
 * configuré (décision consignée dans docs/TESTS.md §1 bis). En local, un saut
 * reste permis : une suite ne doit pas rougir parce qu'un modèle n'est pas
 * lancé.
 */

/**
 * Les variables vues par les tests. Le rapporteur tourne dans le processus
 * principal, alors que `vitest.setup.ts` charge `.env.test.local` puis
 * `.env.local` dans chaque processus de test : on relit les mêmes fichiers,
 * dans le même ordre (le premier qui pose une clé gagne, comme
 * `process.loadEnvFile`), sans toucher à `process.env`.
 */
function environnementDesTests(racine: string): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const fichier of [".env.test.local", ".env.local"]) {
    const chemin = `${racine}/${fichier}`;
    if (!existsSync(chemin)) continue;
    for (const [cle, valeur] of Object.entries(parseEnv(readFileSync(chemin, "utf8")))) {
      if (env[cle] === undefined) env[cle] = valeur;
    }
  }
  return env;
}

/** Vrai quand un bloc qui contient ce test a levé une erreur à son montage. */
function montageEchoue(test: TestCase): boolean {
  for (let parent = test.parent; parent.type === "suite"; parent = parent.parent) {
    if (parent.errors().length > 0) return true;
  }
  return test.parent.type === "module" && test.parent.errors().length > 0;
}

export default class RapporteurSautes implements Reporter {
  onTestRunEnd(testModules: ReadonlyArray<TestModule>): void {
    const racine = process.cwd();
    const sautes: TestSaute[] = [];
    for (const fichierDeTest of testModules) {
      for (const test of fichierDeTest.children.allTests("skipped")) {
        const resultat = test.result();
        sautes.push({
          fichier: relative(racine, fichierDeTest.moduleId),
          mode: test.options.mode === "todo" ? "todo" : "skip",
          note: resultat.state === "skipped" ? resultat.note : undefined,
          montageEchoue: montageEchoue(test),
        });
      }
    }

    const env = environnementDesTests(racine);
    const parFichier = new Map<string, readonly string[]>();
    const manquantesDe = (fichier: string): readonly string[] => {
      let manquantes = parFichier.get(fichier);
      if (!manquantes) {
        manquantes = variablesManquantes(readFileSync(`${racine}/${fichier}`, "utf8"), env);
        parFichier.set(fichier, manquantes);
      }
      return manquantes;
    };

    const lignes = recapitulerSautes(sautes, manquantesDe);
    if (lignes.length === 0) return;
    console.log(`\n${lignes.join("\n")}\n`);

    if (env.TESTS_SANS_SAUT === "1" && sautes.some((s) => s.mode !== "todo" && !s.montageEchoue)) {
      console.error("TESTS_SANS_SAUT=1 : un test sauté fait échouer la suite.");
      process.exitCode = 1;
    }
  }
}
