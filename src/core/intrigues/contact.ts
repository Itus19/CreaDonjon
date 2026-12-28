import type { AnnonceProposee, EtapeProposee, NouvelleQueteProposee, QuestStakes } from "../rules/soloQuests";
import type { Destiny } from "./settings";
import { templateByKey } from "./gabaritsDeSuite";
import type { IntrigueState } from "./progress";
import type { GesteDuPersonnage } from "@/src/i18n/gestesFr";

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

/** V4-24 — la dernière étape : le moteur la coche quand l'intrigue est déjouée ou sans meneur ; sinon la personne qui joue la coche. */
const dejouer = (seed: number): EtapeProposee => ({ text: "Déjouer l'affaire avant qu'elle n'aboutisse", check: { kind: "intrigue_foiled", seed } });

/** L'offre de quête née d'un indice découvert : enjeu sérieux, trois étapes. */
export function questFromClue(clueLabel: string, cityName: string, seed: number, stakes: QuestStakes = "serieux"): AnnonceProposee {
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
      dejouer(seed),
    ],
  };
}

/** Au plus tant d'intrigues touchées dans le contexte d'un tour : le prompt reste court (specs/intrigues.md §8). */
const MAX_TOUCHED = 3;

/** Les gestes qui servent qui mène une intrigue, et ceux qui servent l'intrigue contre qui elle vise. */
const SERT_LE_MENEUR: ReadonlySet<string> = new Set<GesteDuPersonnage>(["aider", "proteger", "liberer"]);
const NUIT_A_LA_CIBLE: ReadonlySet<string> = new Set<GesteDuPersonnage>(["menacer", "voler", "tromper", "escroquer", "trahir"]);

/**
 * V4-24 — L'intrigue que les gestes du personnage servent ce tour : il aide,
 * protège ou libère qui la mène, ou nuit à qui elle vise. Le moteur le lit sur
 * l'action et sa cible, jamais sur le récit. Seulement une intrigue touchée
 * (une quête en est née) : avant, le personnage ne sait pas ce qu'il sert.
 */
export function intrigueServie(intrigues: readonly IntrigueState[], gestes: readonly { cle: string; cibles: readonly string[] }[]): number | null {
  for (const state of intrigues) {
    if (state.status !== "active" || !state.questBlockId) continue;
    const roles = templateByKey(state.templateKey)?.roles ?? [];
    const tenu = (id: string, kinds: readonly string[]) => roles.some((r) => kinds.includes(r.kind) && state.roles[r.key] === id);
    const sert = gestes.some((g) => g.cibles.some((id) => (SERT_LE_MENEUR.has(g.cle) && tenu(id, ["instigator", "accomplice"])) || (NUIT_A_LA_CIBLE.has(g.cle) && tenu(id, ["target", "victim"]))));
    if (sert) return state.seed;
  }
  return null;
}

/** V4-24 — Un geste de ce tour peut-il servir une intrigue ? Sans cela, aucune intrigue ne se lit. */
export const peutServir = (gestes: readonly { cle: string }[]): boolean => gestes.some((g) => SERT_LE_MENEUR.has(g.cle) || NUIT_A_LA_CIBLE.has(g.cle));

/** V4-24 — L'intrigue est déjouée, ou plus personne ne la mène : ce qui coche la dernière étape de sa quête. */
export function estDejouee(state: IntrigueState, morts: ReadonlySet<string>): boolean {
  if (state.status === "thwarted") return true;
  if (state.status !== "active") return false;
  const meneurs = meneursDe(state);
  return meneurs.length > 0 && meneurs.every((id) => morts.has(id));
}

/** Les personnes qui mènent cette intrigue. Secret du MJ : jamais dans la quête. */
export function meneursDe(state: IntrigueState): string[] {
  return (templateByKey(state.templateKey)?.roles ?? []).flatMap((r) => (r.kind === "instigator" && state.roles[r.key] ? [state.roles[r.key]!] : []));
}

/**
 * Ce que la narration du tour reçoit des intrigues, dans la partie réservée
 * au MJ (ADR 0117, règle 11) : pour chaque PNJ présent qui tient un rôle dans
 * une intrigue active, son rôle et l'étape en cours ; pour chaque intrigue
 * que le personnage a touchée (un indice trouvé ou une demande d'aide en a
 * fait naître une quête), ce qui se trame. L'IA le joue sans
 * le dire. Jamais dans le contexte visible du joueur.
 */
export function intrigueSecrets(intrigues: readonly IntrigueState[], presents: readonly { id: string; name: string }[]): { name: string; text: string }[] {
  let touchees = 0;
  const out: { name: string; text: string }[] = [];
  for (const state of intrigues) {
    if (state.status !== "active") continue;
    const template = templateByKey(state.templateKey);
    const stage = template?.stages[state.stage];
    if (!template || !stage) continue;
    const name = state.dressing?.name ?? template.label;
    const summary = state.dressing?.summary ?? template.summary;
    for (const role of template.roles) {
      const npc = presents.find((p) => p.id === state.roles[role.key]);
      if (npc) out.push({ name: npc.name, text: `Tient le rôle « ${role.label} » dans l'intrigue « ${name} ». Étape en cours : ${stage.label}.` });
    }
    if (state.questBlockId && touchees++ < MAX_TOUCHED) out.push({ name, text: `Le personnage est mêlé à cette intrigue (une quête en est née). Ce qui se trame : ${summary} Étape en cours : ${stage.label}.` });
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
    const template = templateByKey(state.templateKey);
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
export function questFromHelp(npcId: string, npcName: string, seed: number, stakes: QuestStakes = "serieux"): NouvelleQueteProposee {
  const title = `${npcName} demande de l'aide`;
  return {
    giverId: npcId,
    title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1).trimEnd()}…` : title,
    stakes,
    objectives: [{ text: `Écouter ce que ${npcName} a à dire`, check: { kind: "talked_to", entity_id: npcId } }, { text: "Comprendre ce qui se trame" }, dejouer(seed)],
  };
}
