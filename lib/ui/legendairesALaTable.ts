import { npcSaveActionFromAction } from "@/src/core/rules/actionsDeSauvegarde";
import { idDeCreature } from "@/src/core/rules/creatureRecharge";
import {
  actionLegendairePossible,
  attaquesCitees,
  budgetLegendaire,
  budgetRestant,
  coutLegendaire,
  depenserActionLegendaire,
  estVerrouillee,
  resistanceLegendaireDesTraits,
  resistancesRestantes,
  usagesDeLaLigne,
  type TraitLu,
} from "@/src/core/rules/legendaires";
import { npcAttackFromAction, type ActionDeFiche, type NpcAttack } from "@/src/core/rules/npcRolls";
import { sortsLancesDuTexte, type ZoneDeSort } from "@/src/core/rules/npcSpells";

/**
 * V4-115 (F3, esquisse A choisie par l'auteur le 12 décembre 2026) — ce que l'écran d'initiative montre
 * d'une créature légendaire : son budget en pastilles sur sa ligne, ses Résistances légendaires, et ses
 * actions légendaires en rangées « Légendaire » jouables hors de son tour. Chaque rangée dit ce que le
 * bouton fera : une attaque (l'outil de dés, comme ses autres attaques), une action à sauvegarde ou un
 * sort (le moteur lance, comme « Lancer ▸ »), ou un geste que le moteur ne joue pas (le budget seul part).
 */

/** Une attaque prête pour l'outil de dés : le nom de l'action que le serveur retrouve dans la fiche. */
export interface AttaqueLegendaire {
  nom: string;
  touche: number;
  degats: string | null;
}

export type JeuLegendaire =
  | { kind: "attaque"; attaques: AttaqueLegendaire[] }
  | { kind: "sauvegarde"; dd: number; zone: ZoneDeSort | null }
  | { kind: "sort"; cle: string }
  | { kind: "geste" };

export interface ActionLegendaireAffichee {
  /** Le nom écrit de l'action, que le serveur retrouve (`monster-cast`, `legendaire`). */
  nom: string;
  texte: string;
  cout: number;
  /** « Une fois jusqu'à son prochain tour », déjà jouée. */
  verrouillee: boolean;
  /** Le budget la paie et elle n'est pas verrouillée. */
  possible: boolean;
  jeu: JeuLegendaire;
}

export interface LegendairesDeLaLigne {
  /** Budget du round (0 : pas d'actions légendaires). */
  budget: number;
  restant: number;
  actions: ActionLegendaireAffichee[];
  /** Ses Résistances légendaires (`null` : le trait manque). */
  resistance: { max: number; reste: number } | null;
}

function degatsLus(a: NpcAttack): string | null {
  if (a.damage.length === 0) return null;
  return a.damage
    .map((d) => {
      const des = d.faces === 0 ? String(d.bonus) : `${d.count}d${d.faces}${d.bonus > 0 ? ` + ${d.bonus}` : d.bonus < 0 ? ` - ${-d.bonus}` : ""}`;
      return `${des} ${d.type}`;
    })
    .join(" + ");
}

function jeuDe(a: ActionDeFiche, actions: readonly ActionDeFiche[]): JeuLegendaire {
  const directe = npcAttackFromAction(a);
  if (directe) return { kind: "attaque", attaques: [{ nom: a.name, touche: directe.attackBonus, degats: degatsLus(directe) }] };
  const citees = attaquesCitees(a.text, actions.map((x) => x.name));
  if (citees) {
    const attaques = citees.flatMap((nom) => {
      const fiche = actions.find((x) => x.name === nom);
      const lue = fiche ? npcAttackFromAction(fiche) : null;
      return lue && fiche ? [{ nom: fiche.name, touche: lue.attackBonus, degats: degatsLus(lue) }] : [];
    });
    if (attaques.length > 0) return { kind: "attaque", attaques };
  }
  const cap = npcSaveActionFromAction(a);
  if (cap) return { kind: "sauvegarde", dd: cap.dc, zone: cap.zone };
  // La caractéristique n'importe pas ici : seule la clé du sort sert (le serveur relit l'incantation).
  const sort = sortsLancesDuTexte(a.text, { ability: "cha", spells: [] })?.spells[0];
  if (sort) return { kind: "sort", cle: sort.key };
  return { kind: "geste" };
}

/** Lit la fiche (actions, actions légendaires, traits) et les usages de la ligne ; `null` sans rien de légendaire. */
export function legendairesDeLaLigne(p: {
  actions: readonly ActionDeFiche[];
  legendaires: readonly ActionDeFiche[];
  uses?: { count: number; lair_count?: number } | undefined;
  traits: readonly TraitLu[];
  resourcesUsed: unknown;
}): LegendairesDeLaLigne | null {
  const used = usagesDeLaLigne(p.resourcesUsed);
  const r = resistanceLegendaireDesTraits(p.traits);
  if (p.legendaires.length === 0 && !r) return null;
  const budget = budgetLegendaire({ nbActions: p.legendaires.length, uses: p.uses });
  const actions = p.legendaires.map((brute): ActionLegendaireAffichee => {
    const a = { ...brute, id: brute.id ?? idDeCreature(brute.name) };
    const possible = actionLegendairePossible(a, used, budget);
    return {
      nom: a.name,
      texte: a.text,
      cout: coutLegendaire(a),
      verrouillee: estVerrouillee(a, used),
      possible,
      jeu: jeuDe(a, p.actions),
    };
  });
  return {
    budget,
    restant: budgetRestant(used, budget),
    actions,
    resistance: r ? { max: r.parJour, reste: resistancesRestantes(used, r.parJour) } : null,
  };
}

/** Les usages de la ligne après une action légendaire jouée par l'outil de dés ou sans moteur (le geste). */
export function usagesApresLegendaire(resourcesUsed: unknown, a: ActionDeFiche): Record<string, number> {
  return depenserActionLegendaire(usagesDeLaLigne(resourcesUsed), { ...a, id: a.id ?? idDeCreature(a.name) });
}

/** Les compteurs d'une ligne d'après son profil (budget, Résistances par jour) et ses usages, sans ses actions. */
export function legendairesDuProfil(profil: { budget: number; resistance: number | null } | undefined, resourcesUsed: unknown): LegendairesDeLaLigne | null {
  if (!profil) return null;
  const used = usagesDeLaLigne(resourcesUsed);
  return {
    budget: profil.budget,
    restant: budgetRestant(used, profil.budget),
    actions: [],
    resistance: profil.resistance === null ? null : { max: profil.resistance, reste: resistancesRestantes(used, profil.resistance) },
  };
}

/** « ◆◆◇ » : les pastilles d'un compteur (pleines : ce qui reste). */
export function pastilles(reste: number, max: number): string {
  return "◆".repeat(Math.max(0, Math.min(reste, max))) + "◇".repeat(Math.max(0, max - reste));
}
