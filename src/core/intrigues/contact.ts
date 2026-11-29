import type { AnnonceProposee, NouvelleQueteProposee, QuestStakes } from "../rules/soloQuests";
import type { Destiny } from "./settings";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import type { IntrigueState } from "./progress";

/**
 * V3.2-112 — Le contact entre le personnage et une intrigue : découvrir un
 * de ses indices ouvre une offre de quête liée (specs/intrigues.md §8).
 *
 * L'offre est une ANNONCE (V3.2-116) : pas de donneur, le personnage a trouvé
 * la piste lui-même. Elle ne nomme personne : les noms du casting restent
 * des secrets du MJ (règles 5 et 11) ; seul le libellé de l'indice, que le
 * personnage vient de découvrir, y figure.
 *
 * Module PUR.
 */

const MARK = /^intrigue-(\d+)-[a-z0-9_]+$/;

/** La graine de l'intrigue dont vient un paragraphe d'indice (`clueSegment`), ou `null`. */
export function intrigueSeedOfSegment(segmentId: string): number | null {
  const m = MARK.exec(segmentId);
  return m ? Number(m[1]) : null;
}

const MAX_TITLE = 80;

/** L'offre de quête née d'un indice découvert : enjeu sérieux, trois étapes que la narration coche. */
export function questFromClue(clueLabel: string, cityName: string, stakes: QuestStakes = "serieux"): AnnonceProposee {
  const prefix = `Une piste à ${cityName} : `;
  const label = clueLabel.trim().replace(/[.!]+$/, "");
  const room = MAX_TITLE - prefix.length;
  const title = prefix + (label.length > room ? `${label.slice(0, room - 1).trimEnd()}…` : label);
  return {
    title,
    stakes,
    objectives: [
      { text: "Remonter la piste jusqu'à qui se cache derrière" },
      { text: "Comprendre ce qui se trame" },
      { text: "Déjouer l'affaire avant qu'elle n'aboutisse" },
    ],
  };
}

/** Au plus tant d'intrigues touchées dans le contexte d'un tour : le prompt reste court (specs/intrigues.md §8). */
const MAX_TOUCHED = 3;

/**
 * Les intrigues actives que le personnage a touchées (une quête en est née),
 * trois au plus, avec un repère court (« I1 ») : ce qui borne `intrigue_help`
 * dans la sortie de la narration, comme « E1 » borne `quest_step`.
 */
export function touchedIntrigues(intrigues: readonly IntrigueState[]): { token: string; seed: number }[] {
  return intrigues
    .filter((s) => s.status === "active" && s.questBlockId)
    .slice(0, MAX_TOUCHED)
    .map((s, i) => ({ token: `I${i + 1}`, seed: s.seed }));
}

/**
 * Ce que la narration du tour reçoit des intrigues, dans la partie réservée
 * au MJ (ADR 0117, règle 11) : pour chaque PNJ présent qui tient un rôle dans
 * une intrigue active, son rôle et l'étape en cours ; pour chaque intrigue
 * que le personnage a touchée (un indice trouvé ou une demande d'aide en a
 * fait naître une quête), son repère et ce qui se trame. L'IA le joue sans
 * le dire. Jamais dans le contexte visible du joueur.
 */
export function intrigueSecrets(intrigues: readonly IntrigueState[], presents: readonly { id: string; name: string }[]): { name: string; text: string }[] {
  const tokens = new Map(touchedIntrigues(intrigues).map((t) => [t.seed, t.token]));
  const out: { name: string; text: string }[] = [];
  for (const state of intrigues) {
    if (state.status !== "active") continue;
    const template = INTRIGUE_TEMPLATES.find((t) => t.key === state.templateKey);
    const stage = template?.stages[state.stage];
    if (!template || !stage) continue;
    const name = state.dressing?.name ?? template.label;
    const summary = state.dressing?.summary ?? template.summary;
    for (const role of template.roles) {
      const npc = presents.find((p) => p.id === state.roles[role.key]);
      if (npc) out.push({ name: npc.name, text: `Tient le rôle « ${role.label} » dans l'intrigue « ${name} ». Étape en cours : ${stage.label}.` });
    }
    const token = tokens.get(state.seed);
    if (token) out.push({ name, text: `[${token}] Le personnage est mêlé à cette intrigue (une quête en est née). Ce qui se trame : ${summary} Étape en cours : ${stage.label}.` });
  }
  return out;
}

/** Les rôles qui ont une raison de demander de l'aide : la personne visée, la victime, l'allié. */
const HELP_KINDS = new Set(["target", "victim", "ally"]);

/**
 * V3.2-112 — Un PNJ du casting vient demander de l'aide au personnage, quand
 * la destinée le permet : jamais en anonyme ; en remarquable, seulement une
 * fois l'affaire engagée (deuxième étape ou plus) ; en héroïque et élu·e, dès
 * la première étape. Une intrigue qui a déjà sa quête ne redemande rien.
 * Le premier trouvé gagne : une demande par tour au plus.
 */
export function helpSeeker(
  intrigues: readonly IntrigueState[],
  presents: readonly { id: string; name: string }[],
  destiny: Destiny,
  playerId: string,
): { seed: number; npcId: string; npcName: string } | null {
  if (destiny === "anonymous") return null;
  const minStage = destiny === "notable" ? 1 : 0;
  for (const state of intrigues) {
    if (state.status !== "active" || state.questBlockId || state.stage < minStage) continue;
    const template = INTRIGUE_TEMPLATES.find((t) => t.key === state.templateKey);
    if (!template) continue;
    for (const role of template.roles) {
      if (!HELP_KINDS.has(role.kind)) continue;
      const holder = state.roles[role.key];
      const npc = holder && holder !== playerId ? presents.find((p) => p.id === holder) : undefined;
      if (npc) return { seed: state.seed, npcId: npc.id, npcName: npc.name };
    }
  }
  return null;
}

/** L'offre de quête d'un PNJ qui demande de l'aide : il la confie lui-même, enjeu sérieux. Elle ne nomme que lui. */
export function questFromHelp(npcId: string, npcName: string, stakes: QuestStakes = "serieux"): NouvelleQueteProposee {
  const title = `${npcName} demande de l'aide`;
  return {
    giverId: npcId,
    title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1).trimEnd()}…` : title,
    stakes,
    objectives: [{ text: `Écouter ce que ${npcName} a à dire` }, { text: "Comprendre ce qui se trame" }, { text: "Déjouer l'affaire avant qu'elle n'aboutisse" }],
  };
}
