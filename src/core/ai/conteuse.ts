import type { CranConte, RecitSettings } from "../campaigns/recit";
import { demandeLaCarte } from "../rules/demandeCarte";
import { ORACLE_FACT_PREFIX } from "../rules/oracle";
import { ragContextPart } from "../rag/chunks";
import { CRANS_DU_RECIT, jetonsEstimes, type ReglageDuCran, type SectionDuCran } from "./cransDuRecit";
import { PERSONNE, sectionsMatures } from "./narrationPrompt";
import { UNTRUSTED_DATA_PREAMBLE, fenceDataOnly } from "./promptSafety";
import { consigneDesIncompris, LIGHTING_LABELS, NATURE_INSTRUCTION, PC_INTIMACY_INSTRUCTION, WIKI_PASSAGES_MAX_CHARS, ZONE_LABELS, type TurnContextInput, type TurnContextNpc } from "./turnContext";

/**
 * V4-17, V4-19 (ADR 0148) — L'IA conteuse : elle écrit le récit en texte
 * simple, et rien d'autre. Le moteur a tout décidé avant l'appel. Ni outil, ni
 * schéma, ni champ à remplir : ces textes n'en nomment aucun, un test le vérifie.
 *
 * Les textes suivent `specs/module-joueur-et-solo.md` §B5, mot à mot : on
 * change la spec d'abord. Trois fonctions pures : la consigne, le contexte d'un
 * tour, et celui d'une question posée hors du temps de jeu (le bouton « MJ »).
 * Le cran (`cransDuRecit.ts`) dit ce qui entre et sous quel budget.
 *
 * Les secrets du MJ n'entrent à aucun cran : quand le moteur en fait agir un
 * (V4-21, V4-22), il écrit dans les faits ce qui s'en voit. Les signes que le
 * personnage dissimule non plus : la conteuse n'a pas à taire ce qu'elle ignore.
 */

export function consigneConteuse(recit: RecitSettings, cran: CranConte): string {
  const { min, max } = CRANS_DU_RECIT[cran].mots;
  const registre = recit.registre.trim();
  return [
    "Tu es la conteuse d'une partie de jeu de rôle solo. Le jeu a déjà tout décidé pour ce tour : les dés, les dégâts, l'heure, l'argent, ce que chacun fait. Tu reçois ces faits et tu les racontes tous, tels qu'ils sont.",
    "",
    ...(registre ? ["LE REGISTRE DE CETTE PARTIE", registre, ""] : []),
    "TU RACONTES",
    `- ${PERSONNE[recit.personne]}. Les autres personnes restent à la troisième personne.`,
    `- De ${min} à ${max} mots. Deux ou trois phrases suffisent pour un coup en combat ou un échange bref.`,
    "- Ce que l'action produit : un geste, un bruit, une odeur, une réponse. Un détail précis vaut mieux qu'un long bloc.",
    "- Les jets et les dégâts deviennent des images : l'écran affiche déjà les chiffres.",
    "- Le personnage joué appartient à la personne qui joue. Il fait et dit seulement ce qu'elle a écrit. Ses pensées et ses choix restent à elle.",
    "- Tout vient de ce qui t'est donné : les personnes, les noms, les lieux, les sorties, les objets qui comptent, les prix. Ce qui manque reste dans le flou.",
    "- Une personne présente parle au discours direct quand sa parole apporte quelque chose ; sinon un geste suffit. Elle dit ce qui t'est donné. Ce que les faits citent entre guillemets, elle le dit avec ses mots, sans rien y ajouter ni en retirer. Sur tout le reste, elle élude ou dit qu'elle l'ignore. Promesses, missions et révélations viennent des faits seuls.",
    "- Le temps passe quand les faits le disent.",
    ...(cran === "petit"
      ? []
      : [
          "- Un lieu découvert : la lumière, les bruits, les odeurs, qui s'y trouve. Un lieu déjà connu : seulement ce qui a bougé.",
          "- Une activité longue se raconte en accéléré, en un ou deux paragraphes.",
        ]),
    ...(cran === "grand"
      ? [
          "- Un visage nouveau : des traits larges. Une personne déjà fréquentée : ses expressions, ses habitudes, sa façon de bouger.",
          "- Ce qui est inhabituel pour le personnage joué reçoit une description complète : c'est ce qui attire son regard.",
          "- Le rythme varie : un silence après une bataille peut peser autant qu'elle.",
          "- L'humour naît des situations et des personnalités, et s'efface devant un moment grave.",
        ]
      : []),
    "- Chaque récit fait avancer quelque chose. Ta dernière phrase montre ce qui a changé : une information, une conséquence, un détail qui intrigue, une occasion. Tu t'arrêtes là : l'écran demande déjà la suite.",
    "",
    ...sectionsMatures(recit),
    "Écris le récit seul, en français, en texte simple, en paragraphes.",
  ].join("\n");
}

/** V4-19 — Le bouton « MJ » : une réponse hors du temps de jeu. */
export const CONSIGNE_QUESTION_MJ =
  "Tu es le MJ d'une partie de jeu de rôle solo. La personne qui joue te pose une question hors du temps de jeu. Réponds en deux à quatre phrases, en français, sur un ton simple, hors personnage. " +
  "Appuie-toi seulement sur ce qui t'est donné : le lieu, les personnes présentes, les derniers faits, les règles citées. Quand la réponse n'y est pas, dis que tu ne sais pas, et où chercher : la fiche, le wiki, le journal. " +
  "Une règle se cite telle qu'elle t'est donnée ; sans elle, dis que tu ne l'as pas sous les yeux. La scène reste où elle est : personne n'agit, le temps reste arrêté. Écris en texte simple, sans titre ni liste.";

/** Celle de la route, plus courte que l'ancienne (`ROAD_STORY_INSTRUCTION`), qui reste à l'ancien récit. */
const CONSIGNE_ROUTE =
  "Raconte ce bout de chemin en accéléré : le terrain, le temps qu'il fait, la fatigue, un détail du bord du chemin. Termine sur l'imprévu ou sur la halte que donnent les faits. L'arrivée, la durée et la distance viennent des faits seuls.";
const CONSIGNE_ORACLE =
  "L'oracle du jeu a tranché : raconte sa réponse telle quelle. Un oui se réalise, un non échoue, un mais ajoute une complication ou une consolation, un et amplifie.";

/** Au cran petit, un présent tient en une ligne courte. */
const DESCRIPTION_COURTE = 80;

/** Un texte trop long se coupe à la phrase, sinon au mot. Un récit garde sa fin (c'est elle qu'on enchaîne), tout le reste son début. */
export function couperAuTexte(texte: string, max: number, garder: "debut" | "fin" = "debut"): string {
  if (texte.length <= max) return texte;
  if (garder === "debut") {
    const bout = texte.slice(0, max);
    const phrase = Math.max(...[". ", "! ", "? ", "… ", "» ", "\n"].map((c) => bout.lastIndexOf(c)));
    if (phrase >= max / 2) return bout.slice(0, phrase + 1).trimEnd();
    const mot = texte.slice(0, max - 1).lastIndexOf(" ");
    return `${texte.slice(0, mot > 0 ? mot : max - 1).trimEnd()}…`;
  }
  const bout = texte.slice(-max);
  const phrase = bout.search(/[.!?…»]\s+(?=\S)|\n/);
  if (phrase >= 0 && phrase <= max / 2) return bout.slice(phrase + 1).trimStart();
  const mot = texte.slice(1 - max).indexOf(" ");
  return `…${texte.slice(1 - max).slice(mot >= 0 ? mot : 0).trimStart()}`;
}

/** Des lignes entières, dans l'ordre, tant qu'elles tiennent. */
function lignesQuiTiennent(lignes: readonly string[], max: number): string[] {
  const gardees: string[] = [];
  let reste = max;
  for (const ligne of lignes) {
    if (ligne.length + 3 > reste) break;
    gardees.push(ligne);
    reste -= ligne.length + 3;
  }
  return gardees;
}

/** Une personne présente, sans identifiant : la conteuse n'a rien à désigner au moteur. */
function lignePresent(npc: TurnContextNpc, forme: "complete" | "courte" | "reduite"): string {
  const tete = [ZONE_LABELS[npc.zone], npc.attitudeLabel];
  if (forme === "reduite") return `- ${npc.name} — ${tete.filter(Boolean).join(", ")}`;
  const plus = [...tete, npc.note, npc.pronouns ? `pronoms : ${npc.pronouns}` : null].filter(Boolean).join(", ");
  const detaille = forme === "complete";
  const qui = npc.description ? ` — ${detaille ? npc.description : couperAuTexte(npc.description, DESCRIPTION_COURTE)}` : "";
  const traits = npc.traits ? ` [physique : ${npc.traits}]` : "";
  return `- ${npc.name} — ${plus}${qui}${traits}${detaille && npc.temperament ? ` (${npc.temperament})` : ""}${detaille && npc.noticed ? ` [déjà remarqué : ${npc.noticed}]` : ""}`;
}

const RANG_DE_ZONE: Record<TurnContextNpc["zone"], number> = { engaged: 0, near: 1, far: 2 };

/**
 * Les personnes présentes, sous leur plafond : au-delà du nombre du cran, celle
 * à qui l'on parle, puis les plus proches ; puis les lignes des plus éloignées
 * se réduisent. L'ordre de la scène est conservé.
 */
function lignesDesPresents(npcs: readonly TurnContextNpc[], addressedNpcId: string | null, reglage: ReglageDuCran, reduites = false): string[] {
  const rang = (n: TurnContextNpc) => (n.id === addressedNpcId ? -1 : RANG_DE_ZONE[n.zone]);
  const parRang = [...npcs].sort((a, b) => rang(a) - rang(b)).slice(0, reglage.presents);
  const gardes = new Map(parRang.map((n) => [n.id, lignePresent(n, reduites ? "reduite" : reglage.presentsDetailles ? "complete" : "courte")]));
  const longueur = () => [...gardes.values()].reduce((total, ligne) => total + ligne.length + 1, 0);
  for (const npc of [...parRang].reverse()) {
    if (longueur() <= reglage.plafonds.presents) break;
    gardes.set(npc.id, lignePresent(npc, "reduite"));
  }
  return [...npcs.flatMap((n) => gardes.get(n.id) ?? []), ...(gardes.size < npcs.length ? ["- d'autres personnes, en arrière-plan"] : [])];
}

interface Section {
  texte: string;
  /** Le rang de sortie quand le budget déborde : le plus petit part en premier. Absent : la section reste entière. */
  retrait?: number;
  /** Ce qui la remplace alors, au lieu de disparaître. */
  repli?: string;
}

/** L'ordre dans lequel les sections cèdent la place (spec §B5.4). */
const RETRAIT = { anciensRecits: 1, wiki: 2, meteo: 3, quetes: 4, pieces: 5, ailleurs: 6, laRue: 7, plan: 8, actions: 9, dernierRecit: 10, description: 11, apparence: 12, indices: 13, presents: 14 } as const;

/** Le bouton « MJ » : la question remplace l'action et ce qui suit, et aucune consigne de récit n'entre. */
export interface QuestionAuMj {
  question: string;
  /** Les faits du dernier tour joué. */
  derniersFaits: readonly string[];
}

/** Le contexte d'un tour à raconter. */
export function contexteConteuse(input: TurnContextInput, cran: CranConte): string {
  return composer(input, cran, null);
}

/** V4-19 — Le contexte d'une question posée hors du temps de jeu : la même scène, la question en dernier. */
export function contexteQuestionMj(input: TurnContextInput, cran: CranConte, question: QuestionAuMj): string {
  return composer(input, cran, question);
}

/**
 * Rangé du plus stable au plus changeant, pour qu'un serveur local réutilise ce
 * qu'il a déjà lu. Tout ce qui vient du monde est encadré (règle 10) ; les faits
 * et ce que la personne a écrit ne le sont pas. Chaque section a son plafond
 * (`ReglageDuCran.plafonds`) ; quand l'ensemble déborde du budget du cran, elles
 * cèdent la place dans l'ordre de `RETRAIT`, les faits jamais.
 */
function composer(input: TurnContextInput, cran: CranConte, question: QuestionAuMj | null): string {
  const reglage = CRANS_DU_RECIT[cran];
  const { plafonds } = reglage;
  const entre = (section: SectionDuCran) => reglage.sections.has(section);
  const liste = (label: string, lignes: string[]) => fenceDataOnly(label, lignes.map((l) => `- ${l}`).join("\n"));
  /** Une consigne de récit suit sa section ; une question n'en reçoit aucune. */
  const avec = (texte: string, consigne: string) => (question ? texte : `${texte}\n${consigne}`);
  const sections: Section[] = [];
  const ajouter = (texte: string | null | undefined | false, retrait?: number, repli?: string) => {
    if (texte) sections.push({ texte, ...(retrait === undefined ? {} : { retrait }), ...(repli === undefined ? {} : { repli }) });
  };

  // 1. Ce qui ne bouge pas tant qu'on reste dans la scène.
  const joueur = input.player;
  if (joueur) {
    const nom = `${joueur.name}${joueur.pronouns ? ` (pronoms : ${joueur.pronouns})` : ""}`;
    const apparence = reglage.presentsDetailles && joueur.description ? `Apparence : ${couperAuTexte(joueur.description, plafonds.apparence)}` : null;
    const intimite = reglage.presentsDetailles && joueur.intimacy ? `Intimité : ${joueur.intimacy}` : null;
    const fiche = (lignes: (string | null)[]) => {
      const texte = fenceDataOnly("personnage-joue", lignes.filter((l) => l !== null).join("\n"));
      return intimite ? avec(texte, PC_INTIMACY_INSTRUCTION) : texte;
    };
    if (apparence) ajouter(fiche([nom, apparence, intimite]), RETRAIT.apparence, fiche([nom, intimite]));
    else ajouter(fiche([nom, intimite]));
  }
  ajouter(fenceDataOnly("lieu", `${input.locationName}${input.currentRoom ? ` — ${input.currentRoom.name}` : ""}`));
  if (entre("description-du-lieu")) {
    const piece = input.currentRoom?.description ? couperAuTexte(input.currentRoom.description, plafonds.description) : "";
    const lieu = input.locationDescription ? couperAuTexte(input.locationDescription, piece ? Math.max(plafonds.description - piece.length, 200) : plafonds.description) : "";
    ajouter(lieu && fenceDataOnly("description-du-lieu", lieu), RETRAIT.description);
    ajouter(piece && fenceDataOnly("description-de-la-piece", piece), RETRAIT.description);
  }
  if (entre("plan") && input.plan) {
    const plan = [`Repères : ${input.plan.reperes.join(", ") || "aucun meuble"}`, `Sorties : ${input.plan.sorties.join(" ; ")}`].join("\n");
    ajouter(fenceDataOnly("plan-de-la-piece", couperAuTexte(plan, plafonds.plan)), RETRAIT.plan);
  }
  const pieces = entre("pieces") ? lignesQuiTiennent(input.rooms.map((r) => r.name), plafonds.pieces) : [];
  ajouter(pieces.length > 0 && liste("pieces-du-lieu", pieces), RETRAIT.pieces);
  ajouter(
    entre("la-rue") && joueur?.standing && avec(fenceDataOnly("la-rue", couperAuTexte(joueur.standing, plafonds.laRue)), "Montre de temps en temps, par un détail, comment les passants réagissent au personnage."),
    RETRAIT.laRue
  );
  const quetes = entre("quetes") ? lignesQuiTiennent(input.quests.map((q) => [q.title, q.openObjectives.join(" ; ")].filter(Boolean).join(" : ")), plafonds.quetes) : [];
  ajouter(quetes.length > 0 && liste("quetes-en-cours", quetes), RETRAIT.quetes);

  // V4-81 : le même endroit, le même jour, donne les mêmes détails.
  const nature = (input.nature ?? []).slice(0, reglage.nature);
  ajouter(nature.length > 0 && `${liste("nature-alentour", nature)}\n${NATURE_INSTRUCTION}`, 4);

  // 2. Ce qui change au fil de la scène.
  if (input.npcs.length > 0) {
    const presents = (reduites: boolean) => avec(fenceDataOnly("personnes-presentes", lignesDesPresents(input.npcs, input.addressedNpcId, reglage, reduites).join("\n")), "Ces personnes sont les seules présentes.");
    ajouter(presents(false), RETRAIT.presents, presents(true));
  } else ajouter("Personne d'autre n'est avec le personnage : il est seul dans la scène.");
  const ailleurs = entre("ailleurs") ? lignesQuiTiennent((input.elsewhere ?? []).map((e) => `${e.name} (${e.room ?? "espace principal du lieu"})`), plafonds.ailleurs) : [];
  ajouter(ailleurs.length > 0 && avec(liste("ailleurs-dans-le-lieu", ailleurs), "Ces personnes sont dans une autre pièce : elles restent hors de la scène."), RETRAIT.ailleurs);
  // Les récits passés, du plus ancien au plus récent ; les anciens sortent d'abord, le plus vieux en tête.
  const recits = input.recentNarrations.slice(0, reglage.narrations);
  for (let i = recits.length - 1; i > 0; i--) ajouter(fenceDataOnly("recit-plus-ancien", couperAuTexte(recits[i]!, plafonds.recitAncien, "fin")), RETRAIT.anciensRecits - i / 10);
  if (recits.length > 0) ajouter(avec(fenceDataOnly("recit-precedent", couperAuTexte(recits[0]!, plafonds.recit, "fin")), "Enchaîne sur le dernier récit, avec des phrases nouvelles."), RETRAIT.dernierRecit);
  // Les dernières actions d'abord comptées : ce sont les plus anciennes qu'on perd.
  const actions = entre("actions-precedentes") ? lignesQuiTiennent([...input.recentPlayerActions].reverse(), plafonds.actions).reverse() : [];
  ajouter(actions.length > 0 && `Les actions précédentes de la personne qui joue :\n${actions.map((a) => `- ${a}`).join("\n")}`, RETRAIT.actions);

  // 3. Le tour lui-même.
  const passages = entre("wiki") && input.wikiPassages && input.wikiPassages.length > 0 ? ragContextPart(input.wikiPassages, WIKI_PASSAGES_MAX_CHARS, fenceDataOnly) : null;
  ajouter(passages && avec(passages, "Ces passages rappellent ce que le personnage sait déjà : reste en accord avec eux, sans les réciter."), RETRAIT.wiki);
  const { time } = input;
  ajouter(input.weather && `Météo : ${input.weather}`, RETRAIT.meteo);
  ajouter(`Moment : ${input.dateLabel ?? `jour ${time.day}`}, ${String(time.hour).padStart(2, "0")}h${String(time.minute).padStart(2, "0")}, ${LIGHTING_LABELS[input.lighting]}.`);
  ajouter(input.road && avec(fenceDataOnly("en-route", input.road), CONSIGNE_ROUTE));
  ajouter(joueur?.state && avec(fenceDataOnly("etat-du-personnage", joueur.state), "Son état se voit dans ses gestes."));
  // Les prix ne servent que si on les demande ; le moteur a tiré la carte du lieu avant (`tirerCarteSiDemandee`).
  if (demandeLaCarte(question?.question ?? input.playerAction)) {
    const carte = lignesQuiTiennent(input.priceList ?? [], plafonds.carte);
    const dettes = input.tab ?? [];
    if (carte.length > 0) ajouter(avec(liste("carte-du-lieu", carte), "Une personne présente dit le prix à voix haute, tel qu'il est sur la carte. Un achat est payé quand les faits le disent."));
    else ajouter("Ce lieu n'a pas de carte : personne ne cite de prix.");
    ajouter(dettes.length > 0 && liste("dettes-du-personnage", dettes));
    ajouter(input.purse && `Bourse du personnage : ${input.purse}`);
  }

  if (question) {
    ajouter(question.derniersFaits.length > 0 && `Derniers faits connus :\n${question.derniersFaits.map((f) => `- ${f}`).join("\n")}`);
    ajouter(`Question de la personne qui joue, hors du temps de jeu : ${question.question}`);
    return tenirLeBudget(sections, reglage.budgetContexte);
  }

  ajouter(input.hints.length > 0 && fenceDataOnly("indices-de-narration", couperAuTexte(input.hints.join("\n"), plafonds.indices)), RETRAIT.indices);
  ajouter(`Action de la personne qui joue : ${input.playerAction}`);
  const incompris = consigneDesIncompris(input.incompris);
  ajouter(incompris ?? false);
  const interlocuteur = input.addressedNpcId ? input.npcs.find((n) => n.id === input.addressedNpcId) : undefined;
  ajouter(
    interlocuteur &&
      !input.incompris?.includes(interlocuteur.name) &&
      `${fenceDataOnly("a-qui-elle-parle", interlocuteur.name)}\n${input.addressedIsQuestion ? "Cette personne répond à la question, au discours direct." : "Cette personne réagit : une parole si elle apporte quelque chose, sinon un geste."}`
  );
  ajouter(input.facts.some((f) => f.startsWith(ORACLE_FACT_PREFIX)) && CONSIGNE_ORACLE);
  // En dernier : un petit modèle suit mieux ce qu'il a lu juste avant d'écrire.
  ajouter(`Faits de ce tour, décidés par le jeu, à raconter :\n${[...input.facts, ...input.changes].map((f) => `- ${f}`).join("\n") || "- rien d'autre que l'action"}`);
  return tenirLeBudget(sections, reglage.budgetContexte);
}

function tenirLeBudget(sections: Section[], budget: number): string {
  let gardees = sections;
  const texte = () => [UNTRUSTED_DATA_PREAMBLE, ...gardees.map((s) => s.texte)].join("\n\n");
  while (jetonsEstimes(texte()) > budget) {
    const premiere = gardees.reduce<Section | null>((p, s) => (s.retrait !== undefined && s.retrait < (p?.retrait ?? Infinity) ? s : p), null);
    if (!premiere) break;
    gardees = gardees.flatMap((s) => (s !== premiere ? [s] : s.repli === undefined ? [] : [{ texte: s.repli }]));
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
