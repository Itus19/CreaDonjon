import type { PacteGarde } from "../schemas/pacte";
import { detteDue, serviceDu } from "../rules/pacte";
import type { AnnonceProposee } from "../rules/soloQuests";
import { hostile, type Conduite } from "../worldgen/puissances";
import { deriveSeed } from "../worldgen/seed";
import { castIntrigue, type CastPool } from "./casting";
import { startIntrigue, type IntrigueState, type IntrigueStep } from "./progress";
import { zIntrigueTemplate, type IntrigueTemplate } from "./template";

/**
 * V5-35 (`specs/regles-sans-classes.md` §7.7) — la dette d'un pacte : une
 * intrigue qui ne se tire jamais au sort, et naît le jour où la puissance
 * réclame son dû. Elle a quelqu'un en ville qui parle en son nom ; rendre le
 * service l'arrête, l'ignorer jusqu'au bout fait du personnage un traître, et
 * les suites ordinaires d'un tort (V4-236) font le reste. Module PUR.
 */
export const DETTE_DU_PACTE: IntrigueTemplate = zIntrigueTemplate.parse({
  key: "la_dette_du_pacte",
  label: "La dette du pacte",
  summary: "Une puissance a prêté sa magie, et réclame maintenant le service promis.",
  roles: [
    { key: "instigateur", kind: "instigator", label: "Qui réclame au nom de la puissance", conditions: [{ kind: "age", adult: true }] },
    { key: "debiteur", kind: "target", label: "Qui a signé", playerEligible: true },
    // Un témoin, pas une victime : personne ne vient demander de l'aide, c'est au personnage de décider.
    { key: "vise", kind: "witness", label: "La personne que le service concerne", optional: true, conditions: [{ kind: "age", adult: true }] },
  ],
  stages: [
    { key: "appel", label: "La puissance appelle", weeks: { min: 1, max: 2 }, clues: [{ key: "signe", label: "Un signe tracé à la craie, que nul autre ne remarque", on: { place: "home", of: "debiteur" }, difficulty: "easy" }] },
    { key: "attente", label: "On attend le service", weeks: { min: 4, max: 8 }, clues: [{ key: "regard", label: "Quelqu'un qui compte les jours à voix basse", on: { role: "instigateur" }, difficulty: "medium" }] },
    { key: "avertissement", label: "Le dernier avertissement", weeks: { min: 1, max: 2 }, clues: [{ key: "songe", label: "La même phrase, dite par trois personnes qui ne se connaissent pas", on: { place: "street" }, difficulty: "easy" }] },
  ],
  outcomes: {
    success: [
      { kind: "wrong", wrong: "betrayal", victim: "instigateur", author: "debiteur", gravity: "notable" },
      { kind: "attitude", from: "instigateur", toward: "debiteur", affinity: -20, trust: -20 },
    ],
    failure: [{ kind: "attitude", from: "instigateur", toward: "debiteur", trust: 10, respect: 5 }],
  },
});

/** La réclamation, si son jour est venu et que quelqu'un d'ici peut parler pour la puissance ; `null` : pas encore, ou personne. */
export function ouvrirLaDette(pacte: PacteGarde | undefined, p: { pool: CastPool; playerId: string; jour: number; semaine: number }): IntrigueStep | null {
  if (!pacte || !detteDue(pacte, p.jour)) return null;
  const graine = deriveSeed(0, "pacte", pacte.power.source, pacte.served, pacte.debt!.due ?? 0);
  const casting = castIntrigue(DETTE_DU_PACTE, p.pool, graine, { playerMayTakeRoles: true, fixed: { debiteur: p.playerId } });
  return casting && startIntrigue(casting, DETTE_DU_PACTE, p.semaine);
}

const TITRE_MAX = 80;
/** Combien de jours on garde ce qu'elle protège. */
const JOURS_DE_GARDE = 7;

/** Le service, en quête : des étapes que le moteur constate seul. Elle ne dit que ce que la puissance dit. */
export function serviceEnQuete(p: { puissance: string; conduite: Conduite | null; poids: number; intrigue: Pick<IntrigueState, "roles" | "siteId">; noms: ReadonlyMap<string, string>; ville: string; jour: number }): AnnonceProposee {
  const nomDe = (role: string): { id: string; nom: string } | null => {
    const id = p.intrigue.roles[role];
    const nom = id ? p.noms.get(id) : undefined;
    return id && nom ? { id, nom } : null;
  };
  const vise = nomDe("vise");
  const voix = nomDe("instigateur");
  const service = serviceDu(p.poids, p.conduite !== null && hostile(p.conduite));
  const rendreCompte = voix ? [{ text: `En rendre compte à ${voix.nom}, qui parle en son nom`, check: { kind: "talked_to" as const, entity_id: voix.id } }] : [];
  const title = `Ce que ${p.puissance} réclame`;
  const commun = { title: title.length > TITRE_MAX ? `${title.slice(0, TITRE_MAX - 1).trimEnd()}…` : title };
  if (service === "mort" && vise) return { ...commun, stakes: "grand", objectives: [{ text: `Ôter la vie à ${vise.nom}`, check: { kind: "npc_dead", entity_id: vise.id } }, ...rendreCompte] };
  if (service !== "message" || !vise) return { ...commun, stakes: "serieux", objectives: [{ text: `Veiller sur ${p.ville} pendant ${JOURS_DE_GARDE} jours`, check: { kind: "guard_held", entity_id: p.intrigue.siteId, day: p.jour + JOURS_DE_GARDE } }, ...rendreCompte] };
  return { ...commun, stakes: "modeste", objectives: [{ text: `Porter la parole de ${p.puissance} à ${vise.nom}`, check: { kind: "talked_to", entity_id: vise.id } }, ...rendreCompte] };
}
