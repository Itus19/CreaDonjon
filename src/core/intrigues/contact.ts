import type { AnnonceProposee } from "../rules/soloQuests";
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
export function questFromClue(clueLabel: string, cityName: string): AnnonceProposee {
  const prefix = `Une piste à ${cityName} : `;
  const label = clueLabel.trim().replace(/[.!]+$/, "");
  const room = MAX_TITLE - prefix.length;
  const title = prefix + (label.length > room ? `${label.slice(0, room - 1).trimEnd()}…` : label);
  return {
    title,
    stakes: "serieux",
    objectives: [
      { text: "Remonter la piste jusqu'à qui se cache derrière" },
      { text: "Comprendre ce qui se trame" },
      { text: "Déjouer l'affaire avant qu'elle n'aboutisse" },
    ],
  };
}

/** Au plus tant d'intrigues touchées dans le contexte d'un tour : le prompt reste court. */
const MAX_TOUCHED = 3;

/**
 * Ce que la narration du tour reçoit des intrigues, dans la partie réservée
 * au MJ (ADR 0117, règle 11) : pour chaque PNJ présent qui tient un rôle dans
 * une intrigue active, son rôle et l'étape en cours ; pour chaque intrigue
 * que le personnage a touchée (une quête en est née), ce qui se trame. L'IA
 * le joue sans le dire. Jamais dans le contexte visible du joueur.
 */
export function intrigueSecrets(intrigues: readonly IntrigueState[], presents: readonly { id: string; name: string }[]): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  let touched = 0;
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
    if (state.questBlockId && touched < MAX_TOUCHED) {
      touched += 1;
      out.push({ name, text: `Le personnage a trouvé une piste de cette intrigue. Ce qui se trame : ${summary} Étape en cours : ${stage.label}.` });
    }
  }
  return out;
}
