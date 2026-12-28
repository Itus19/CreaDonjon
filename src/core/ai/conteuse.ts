import type { CranConte, RecitSettings } from "../campaigns/recit";
import { demandeLaCarte } from "../rules/demandeCarte";
import { ORACLE_FACT_PREFIX, ORACLE_INSTRUCTION } from "../rules/oracle";
import { ROAD_STORY_INSTRUCTION } from "../voyage/recit";
import { ragContextPart } from "../rag/chunks";
import { CRANS_DU_RECIT, jetonsEstimes, type SectionDuCran } from "./cransDuRecit";
import { PERSONNE, sectionsMatures } from "./narrationPrompt";
import { UNTRUSTED_DATA_PREAMBLE, fenceDataOnly } from "./promptSafety";
import { LIGHTING_LABELS, NATURE_INSTRUCTION, PC_INTIMACY_INSTRUCTION, WIKI_PASSAGES_MAX_CHARS, ZONE_LABELS, type TurnContextInput, type TurnContextNpc } from "./turnContext";

/**
 * V4-17 (ADR 0148) — L'IA conteuse : elle écrit le récit en texte simple, et
 * rien d'autre. Le moteur a tout décidé avant l'appel. Ni outil, ni schéma, ni
 * champ à remplir : ces textes n'en nomment aucun, et un test le vérifie.
 *
 * Deux fonctions pures : la consigne système, et le contexte du tour, rangé du
 * plus stable au plus changeant pour qu'un serveur local réutilise ce qu'il a
 * déjà lu. Le cran (`cransDuRecit.ts`) dit ce qui entre et sous quel budget.
 *
 * Les secrets du MJ n'entrent à aucun cran : ils ne le feront que lorsque le
 * moteur les fera agir dans le tour (ADR 0148, point 6 ; V4-21, V4-22). Les
 * signes que le personnage dissimule non plus : la conteuse n'a pas à les taire
 * si elle ne les connaît pas.
 */

export function consigneConteuse(recit: RecitSettings, cran: CranConte): string {
  const { min, max } = CRANS_DU_RECIT[cran].mots;
  const registre = recit.registre.trim();
  return [
    "Tu contes une partie de jeu de rôle solo. Le moteur du jeu a déjà tout décidé (dés, dégâts, heure, argent, gestes de chacun) : tu racontes ses faits, sans les changer, les annuler ni en ajouter.",
    "",
    ...(registre ? ["LE REGISTRE DE CETTE PARTIE", registre, ""] : []),
    "TU RACONTES",
    `- ${PERSONNE[recit.personne]}. Les autres restent à la troisième personne.`,
    `- De ${min} à ${max} mots. Moins pour un coup en combat ou un échange bref.`,
    "- Ce que l'action PRODUIT, sans la répéter. Des détails sensoriels précis plutôt que de longs blocs.",
    "- Jamais ce que le personnage joué pense, dit ou décide en plus de ce que le joueur a écrit.",
    "- N'invente ni personne, ni nom, ni lieu, ni sortie, ni objet important, ni prix. Ce qui n'est pas donné, tu le laisses dans le flou.",
    "- Un présent ne parle que si sa parole apporte quelque chose. Il parle au discours direct, dans le récit. Il ne promet rien, ne confie aucune mission et ne révèle rien qui ne soit donné : il élude ou dit qu'il l'ignore.",
    "- Le temps ne passe que si les faits le disent.",
    "- Termine sur ce qui a changé, sans demander « Que fais-tu ? ».",
    ...(cran === "petit"
      ? []
      : [
          "- Un lieu découvert : la lumière, les bruits, les odeurs, qui s'y trouve. Un lieu déjà connu : seulement ce qui a bougé.",
          "- Une activité longue se raconte en accéléré, en un ou deux paragraphes.",
        ]),
    ...(cran === "grand"
      ? [
          "- Un visage nouveau : des traits larges. Une personne déjà fréquentée : ses expressions, ses habitudes, sa façon de bouger.",
          "- Le rythme varie : un silence après une bataille peut peser autant qu'elle.",
          "- L'humour naît des situations et des personnalités, jamais au détriment d'un moment grave.",
        ]
      : []),
    "",
    ...sectionsMatures(recit),
    "Réponds par le récit seul, en français, en texte simple : ni titre, ni liste, ni commentaire.",
  ].join("\n");
}

/** Au cran petit, un présent tient en une ligne courte. */
const DESCRIPTION_COURTE = 80;

function couper(texte: string, max: number): string {
  return texte.length <= max ? texte : `${texte.slice(0, max - 1).trimEnd()}…`;
}

/** Une personne présente, sans identifiant : la conteuse n'a rien à désigner au moteur. */
function lignePresent(npc: TurnContextNpc, detaille: boolean): string {
  const tete = [ZONE_LABELS[npc.zone], npc.attitudeLabel, npc.note, npc.pronouns ? `pronoms : ${npc.pronouns}` : null].filter(Boolean).join(", ");
  const qui = npc.description ? ` — ${detaille ? npc.description : couper(npc.description, DESCRIPTION_COURTE)}` : "";
  const plus = detaille ? `${npc.temperament ? ` (${npc.temperament})` : ""}${npc.noticed ? ` [déjà remarqué : ${npc.noticed}]` : ""}` : "";
  return `- ${npc.name} — ${tete}${qui}${plus}`;
}

const RANG_DE_ZONE: Record<TurnContextNpc["zone"], number> = { engaged: 0, near: 1, far: 2 };

/** Les présents gardés quand ils sont trop nombreux : celui à qui l'on parle, puis les plus proches. L'ordre de la scène est conservé. */
function presentsGardes(npcs: readonly TurnContextNpc[], addressedNpcId: string | null, max: number): TurnContextNpc[] {
  if (npcs.length <= max) return [...npcs];
  const rang = (n: TurnContextNpc) => (n.id === addressedNpcId ? -1 : RANG_DE_ZONE[n.zone]);
  const gardes = new Set([...npcs].sort((a, b) => rang(a) - rang(b)).slice(0, max).map((n) => n.id));
  return npcs.filter((n) => gardes.has(n.id));
}

interface Section {
  texte: string;
  /** Absent : la section entre toujours. Sinon, plus le nombre est grand, plus tôt elle est retirée quand le budget déborde. */
  sacrifice?: number;
}

/**
 * Le contexte du tour pour la conteuse. Mêmes données et mêmes gardes que
 * `buildTurnContext` : tout ce qui vient du monde est encadré (règle 10), les
 * faits et l'action ne le sont pas. Quand le budget du cran déborde, les
 * sections de confort sortent une à une ; les faits du tour, jamais.
 */
export function contexteConteuse(input: TurnContextInput, cran: CranConte): string {
  const reglage = CRANS_DU_RECIT[cran];
  const entre = (section: SectionDuCran) => reglage.sections.has(section);
  const liste = (label: string, lignes: string[]) => fenceDataOnly(label, lignes.map((l) => `- ${l}`).join("\n"));
  const sections: (Section | null)[] = [];
  const ajouter = (texte: string | null | undefined | false, sacrifice?: number) => sections.push(texte ? { texte, ...(sacrifice === undefined ? {} : { sacrifice }) } : null);

  // 1. Ce qui ne bouge pas tant qu'on reste dans la scène.
  ajouter(fenceDataOnly("lieu", `${input.locationName}${input.currentRoom ? ` — ${input.currentRoom.name}` : ""}`));
  ajouter(entre("description-du-lieu") && input.locationDescription && fenceDataOnly("description-du-lieu", input.locationDescription), 1);
  ajouter(entre("description-du-lieu") && input.currentRoom?.description && fenceDataOnly("description-de-la-piece", input.currentRoom.description), 1);
  ajouter(
    entre("plan") && input.plan && fenceDataOnly("plan-de-la-piece", [`Repères : ${input.plan.reperes.join(", ") || "aucun meuble"}`, `Sorties : ${input.plan.sorties.join(" ; ")}`].join("\n")),
    4
  );
  ajouter(entre("pieces") && input.rooms.length > 0 && liste("pieces-du-lieu", input.rooms.map((r) => r.name)), 6);

  const joueur = input.player;
  if (joueur) {
    const detail = reglage.presentsDetailles;
    ajouter(
      fenceDataOnly(
        "personnage-joue",
        [
          `${joueur.name}${joueur.pronouns ? ` (pronoms : ${joueur.pronouns})` : ""}`,
          detail && joueur.description ? `Apparence : ${joueur.description}` : null,
          detail && joueur.intimacy ? `Intimité : ${joueur.intimacy}` : null,
        ]
          .filter((l): l is string => l !== null)
          .join("\n")
      )
    );
    ajouter(detail && joueur.intimacy && PC_INTIMACY_INSTRUCTION);
    ajouter(entre("la-rue") && joueur.standing && `${fenceDataOnly("la-rue", joueur.standing)}\nLa-rue dit comment les passants réagissent au personnage : montre-le de temps en temps, par un détail.`, 5);
  }

  // V4-81 : le même endroit, le même jour, donne les mêmes détails.
  const nature = (input.nature ?? []).slice(0, reglage.nature);
  ajouter(nature.length > 0 && `${liste("nature-alentour", nature)}\n${NATURE_INSTRUCTION}`, 4);

  // 2. Ce qui change au fil de la scène.
  const presents = presentsGardes(input.npcs, input.addressedNpcId, reglage.presents);
  ajouter(
    presents.length > 0
      ? `${fenceDataOnly("personnes-presentes", [...presents.map((n) => lignePresent(n, reglage.presentsDetailles)), ...(presents.length < input.npcs.length ? ["- d'autres personnes, en arrière-plan"] : [])].join("\n"))}\nNe fais apparaître personne d'autre.`
      : "Personne d'autre n'est avec le personnage : n'y fais apparaître personne."
  );
  ajouter(
    entre("ailleurs") && (input.elsewhere?.length ?? 0) > 0 && `${liste("ailleurs-dans-le-lieu", (input.elsewhere ?? []).map((e) => `${e.name} (${e.room ?? "espace principal du lieu"})`))}\nCes personnes ne sont pas avec le personnage.`,
    5
  );
  ajouter(entre("quetes") && input.quests.length > 0 && liste("quetes-en-cours", input.quests.map((q) => [q.title, q.openObjectives.join(" ; ")].filter(Boolean).join(" : "))), 7);
  const passages = entre("wiki") && input.wikiPassages && input.wikiPassages.length > 0 ? ragContextPart(input.wikiPassages, WIKI_PASSAGES_MAX_CHARS, fenceDataOnly) : null;
  ajouter(passages && `${passages}\nWiki-pertinent rappelle ce que le personnage sait déjà : reste cohérent avec lui, sans le réciter.`, 8);

  // 3. Le fil : les récits passés, du plus ancien au plus récent, chacun retirable (le plus ancien d'abord).
  const recits = input.recentNarrations.slice(0, reglage.narrations);
  for (let i = recits.length - 1; i >= 0; i--) ajouter(fenceDataOnly(i === 0 ? "recit-precedent" : "recit-plus-ancien", recits[i]!), i === 0 ? 2 : 9 + i);
  ajouter(recits.length > 0 && "Enchaîne sur le récit précédent sans en reprendre les phrases.");
  ajouter(entre("actions-precedentes") && input.recentPlayerActions.length > 0 && `Les actions précédentes du joueur :\n${input.recentPlayerActions.map((a) => `- ${a}`).join("\n")}`, 3);

  // 4. Le tour lui-même.
  const { time } = input;
  ajouter(`Moment : ${input.dateLabel ?? `jour ${time.day}`}, ${String(time.hour).padStart(2, "0")}h${String(time.minute).padStart(2, "0")}, ${LIGHTING_LABELS[input.lighting]}.`);
  ajouter(input.weather && `Météo : ${input.weather}`);
  ajouter(input.road && `${fenceDataOnly("en-route", input.road)}\n${ROAD_STORY_INSTRUCTION}`);
  ajouter(joueur?.state && `${fenceDataOnly("etat-du-personnage", joueur.state)}\nSon état se voit dans ses gestes.`);
  // Les prix ne servent que si on les demande ; le moteur a tiré la carte du lieu avant (`tirerCarteSiDemandee`).
  if (demandeLaCarte(input.playerAction)) {
    const carte = input.priceList ?? [];
    const dettes = input.tab ?? [];
    ajouter(
      carte.length > 0
        ? `${liste("carte-du-lieu", carte)}\nUn présent dit à voix haute le prix demandé, tel qu'il est sur la carte. Rien n'est payé tant que les faits ne le disent pas.`
        : "Ce lieu n'a pas de carte : personne ne cite de prix."
    );
    ajouter(dettes.length > 0 && liste("dettes-du-personnage", dettes));
    ajouter(input.purse && `Bourse du personnage : ${input.purse}`);
  }
  ajouter(input.hints.length > 0 && fenceDataOnly("indices-de-narration", input.hints.join("\n")));
  ajouter(`Action du joueur : ${input.playerAction}`);
  const interlocuteur = input.addressedNpcId ? input.npcs.find((n) => n.id === input.addressedNpcId) : undefined;
  ajouter(
    interlocuteur &&
      `${fenceDataOnly("a-qui-le-joueur-parle", interlocuteur.name)}\n${input.addressedIsQuestion ? "Cette personne répond à sa question, au discours direct." : "Cette personne réagit : une parole si elle apporte quelque chose, sinon un geste."}`
  );
  ajouter(`Faits de ce tour, décidés par le moteur, à raconter :\n${[...input.facts, ...input.changes].map((f) => `- ${f}`).join("\n") || "- rien d'autre que l'action"}`);
  ajouter(input.facts.some((f) => f.startsWith(ORACLE_FACT_PREFIX)) && ORACLE_INSTRUCTION);

  return tenirLeBudget(sections.filter((s): s is Section => s !== null), reglage.budgetContexte);
}

function tenirLeBudget(sections: Section[], budget: number): string {
  let gardees = sections;
  const texte = () => [UNTRUSTED_DATA_PREAMBLE, ...gardees.map((s) => s.texte)].join("\n\n");
  while (jetonsEstimes(texte()) > budget) {
    const pire = gardees.reduce<Section | null>((p, s) => (s.sacrifice !== undefined && s.sacrifice > (p?.sacrifice ?? 0) ? s : p), null);
    if (!pire) break;
    gardees = gardees.filter((s) => s !== pire);
  }
  return texte();
}

/**
 * Le texte reçu, prêt à afficher. De la mise en forme seulement : la réflexion
 * qu'un modèle aurait laissée, une clôture de code, un titre, et la phrase
 * coupée net par le garde-fou de longueur. Rien n'en est tiré pour le moteur
 * (ADR 0148, point 4). `null` : rien d'utilisable.
 */
export function nettoyerRecit(brut: string): string | null {
  let texte = brut.replace(/<think(?:ing)?>[\s\S]*?(<\/think(?:ing)?>|$)/gi, "").trim();
  texte = texte.replace(/^```[a-z]*\s*\n?|\n?```$/gi, "").trim();
  texte = texte.replace(/^(?:#+\s*[^\n]*\n+|\**\s*(?:récit|narration)\s*:?\s*\**\s*:?\s*\n+)/i, "").trim();
  if (texte === "") return null;
  if (/[.!?…»”"*)\]]$/.test(texte)) return texte;
  const fin = Math.max(...[".", "!", "?", "…", "»"].map((c) => texte.lastIndexOf(c)));
  return fin > 0 ? texte.slice(0, fin + 1) : texte;
}

/**
 * V4-18 — Ce qu'on peut déjà montrer d'un récit qui s'écrit : la même mise en
 * forme que `nettoyerRecit`, sans rien couper à la fin, et sans montrer une
 * réflexion, une balise ou un titre qui n'est pas encore fermé.
 */
export function apercuDuRecit(brut: string): string {
  const texte = brut
    .replace(/<think(?:ing)?>[\s\S]*?(<\/think(?:ing)?>|$)/gi, "")
    .replace(/<\/?[a-z]*$/i, "")
    .trimStart()
    .replace(/^```[a-z]*\s*\n/i, "")
    .replace(/\n?`{1,3}\s*$/, "")
    .trimStart();
  // Une première ligne qui a l'allure d'un titre ou d'une clôture attend sa fin : `nettoyerRecit` la retirera peut-être.
  if (/^(?:#|`{1,3}|\**\s*(?:récit|narration)\b)[^\n]*$/i.test(texte)) return "";
  return texte.replace(/^(?:#+\s*[^\n]*\n+|\**\s*(?:récit|narration)\s*:?\s*\**\s*:?\s*\n+)/i, "").trimStart();
}

/** V4-18 — De l'aperçu montré au suivant : garder les `garde` premiers caractères, puis écrire `texte`. */
export interface MorceauDeRecit {
  garde: number;
  texte: string;
}

/** Le morceau qui mène de `avant` à `apres`, ou `null` si rien ne change. */
export function morceauEntre(avant: string, apres: string): MorceauDeRecit | null {
  if (avant === apres) return null;
  let garde = 0;
  while (garde < avant.length && garde < apres.length && avant[garde] === apres[garde]) garde += 1;
  return { garde, texte: apres.slice(garde) };
}

/** Les paragraphes déjà finis d'un récit qui s'écrit : ce que montre « réduire les animations ». */
export function paragraphesFinis(texte: string): string {
  return texte.slice(0, texte.lastIndexOf("\n") + 1).trimEnd();
}
