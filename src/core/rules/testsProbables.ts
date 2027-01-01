import { normalizeForMatching } from "../linker/normalize";
import { lireCommandeDAtelier } from "../butin/commande";
import { parleDeGemme } from "../butin/gemmes";
import { paroleDEntrainement } from "./entrainement";
import { lireFabrication } from "./fabrication";
import { estSousHypothese, firstMatch, interpretIntent, lectureSure, testsNommes, type IntentAction, type IntentCatalog } from "./intent";
import { gesteDePiege } from "./pieges";
import { sommeilDemande } from "./sleepRest";
import { estFinDeTour } from "./tourSolo";

/**
 * V4-25 (ADR 0148, note V4-15 §4 choix 2) — Une phrase que le lexique ne lit
 * pas : le moteur ne la donne plus au modèle, il propose deux ou trois tests et
 * la personne choisit, ou joue sans jet. Module pur, sans aucun score : les
 * mots viennent d'un lexique fermé (`src/i18n/testsProbablesFr.ts`), et l'ordre
 * du lexique fait celui des propositions.
 */

/** Un test par sa famille et sa clé (« skill_check:arcana », « ability_check:str »). */
export type CleDeTest = `${"skill_check" | "ability_check" | "saving_throw"}:${string}`;

export interface IndiceDeTest {
  /** Sans accents. */
  termes: string[];
  tests: CleDeTest[];
}

export interface LexiqueDesTests {
  gestes: readonly IndiceDeTest[];
  choses: readonly IndiceDeTest[];
  /** Ce qui résiste : seulement quand la phrase s'y essaie. */
  obstacles: readonly IndiceDeTest[];
  etudier: readonly string[];
  essayer: readonly string[];
  devantQuelquUn: readonly CleDeTest[];
  paroles: readonly string[];
  questionsAuMonde: readonly string[];
}

/** Au plus trois propositions : au-delà, la liste complète de la correction sert mieux. */
export const MAX_TESTS_PROBABLES = 3;

/** La question du moteur : les tests à proposer, aucun quand il voit bien qu'on s'essaie à quelque chose sans savoir à quoi. */
export interface QuestionDuMoteur {
  tests: IntentAction[];
}

const NEGATION = /\bn(?:e |'|’)\S+(?: \S+)? (?:pas|plus|jamais)\b/;

/** La phrase sans ses répliques : ce que l'on dit n'est pas ce que l'on fait. */
const sansRepliques = (phrase: string) => phrase.replace(/[«"“][^»"”]*[»"”]?/g, " ");

const dit = (texte: string, termes: readonly string[]) => firstMatch(texte, [{ id: "t", terms: [...termes] }]);

const commencePar = (texte: string, debuts: readonly string[]) => {
  const t = normalizeForMatching(texte).replace(/’/g, "'").trim();
  return debuts.some((d) => t.startsWith(d));
};

/**
 * `null` : rien à demander. Le lexique est sûr du test, la phrase est une
 * attaque, un sort, une parole, ou un geste sans risque : le tour se joue.
 */
export function testsProbables(phrase: string, catalog: IntentCatalog, lexique: LexiqueDesTests): QuestionDuMoteur | null {
  const texte = sansRepliques(phrase).trim();
  if (texte === "" || lectureSure(phrase, catalog)) return null;
  // Ce que le moteur règle déjà par lui-même : dormir, fabriquer, finir son tour, désarmer un piège.
  if ((catalog.entrainement && paroleDEntrainement(phrase)) || sommeilDemande(phrase) || lireFabrication(phrase) || lireCommandeDAtelier(phrase) || parleDeGemme(phrase) || estFinDeTour(phrase) || gesteDePiege(phrase)) return null;
  const lue = interpretIntent(phrase, catalog);
  if (lue.kind === "mechanical" && (lue.actionKind === "weapon_attack" || lue.actionKind === "cast_spell")) return null;
  if (commencePar(texte, lexique.paroles) || NEGATION.test(normalizeForMatching(texte))) return null;

  const cles: string[] = [];
  let demander = false;
  const proposer = (tests: readonly string[]) => {
    demander = true;
    cles.push(...tests);
  };
  const lu = (termes: readonly string[]) => {
    const trouve = dit(texte, termes);
    return trouve !== null && !estSousHypothese(texte, trouve.start, catalog);
  };

  // Deux verbes qui désignent chacun leur test : ce sont les premiers à proposer.
  const nommes = testsNommes(texte, catalog);
  if (nommes.length > 0) proposer(nommes.map((n) => `${n.kind}:${n.id}`));

  const essaie = lu(lexique.essayer);
  const choses = [...(essaie ? lexique.obstacles : []), ...(essaie || lu(lexique.etudier) ? lexique.choses : [])];
  for (const chose of choses) if (dit(texte, chose.termes)) proposer(chose.tests);
  for (const geste of lexique.gestes) if (lu(geste.termes)) proposer(geste.tests);
  if (essaie && cles.length === 0) proposer(firstMatch(texte, catalog.targets) ? lexique.devantQuelquUn : []);
  if (!demander) return null;

  const tests = [...new Set(cles)].flatMap((cle) => catalog.actions.find((a) => `${a.kind}:${a.id}` === cle && !a.lightExtra) ?? []);
  return { tests: tests.slice(0, MAX_TESTS_PROBABLES) };
}

/**
 * ADR 0125 — la phrase demande au monde si une chose existe, sans aucun talent
 * du personnage : le moteur lance l'oracle. Seulement en tête de phrase, et
 * jamais dans une réplique.
 */
export const questionAuMonde = (phrase: string, lexique: LexiqueDesTests): boolean => commencePar(phrase, lexique.questionsAuMonde);
