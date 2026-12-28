import type { PlayerCombatParticipant, WoundState } from "@/src/core/rules/combatPlayerView";
import { sansMarquesDeLumiere } from "@/src/core/rules/lumieres";
import { conditionLabel } from "@/src/core/rules/weaponMastery";
import { reactionAvailable, turnStamp, EMPTY_TURN_USAGE } from "@/src/core/rules/rollWindow";
import { monParticipant, modeCombat, type VueCombatJoueur } from "./combatJoueur";
import { ligneDeZone, type LigneCompacte, type LigneEffet } from "./ecranBataille";
import type { ZoneDurable } from "./planCombat";
import { fractionsAnneauPv } from "./voletDeCombat";

/**
 * V4-163 — la logique PURE de l'écran de combat des joueuses : ce que montre
 * leur ordre du tour (jamais une CA, jamais les PV d'un adversaire : la vue
 * filtrée `combat_player_view` n'en porte pas, règle 5), les jetons qu'elles
 * déplacent, l'état de la barre du bas, le « c'est ton tour », les onglets et
 * les bornes de la poignée. Aucun réseau ici.
 */

/** Ce que la fiche calculée par la page dit de son personnage et que la vue du combat ne porte pas. */
export interface ReperesFiche {
  /** La classe d'armure ; `null` tant que la fiche n'est pas calculée. */
  ca: number | null;
  /** La vitesse de marche, en mètres du plan. */
  vitesseMetres: number | null;
}

// ---- la poignée entre le plan et la zone du bas -------------------------------

export interface BornesPoignee {
  min: number;
  max: number;
  defaut: number;
}

/** À son tour : le plan reste petit, la fiche a besoin de place. Ni l'un ni l'autre ne disparaît. */
export const BORNES_JOUEUSE_TOUR: BornesPoignee = { min: 0.2, max: 0.6, defaut: 0.32 };
/** Hors de son tour : le plan en grand. */
export const BORNES_JOUEUSE_REPOS: BornesPoignee = { min: 0.35, max: 0.8, defaut: 0.62 };
/** Tablette en paysage et ordinateur : les mêmes bornes que l'écran du MJ (colonne du centre). */
export const BORNES_JOUEUSE_TABLETTE: BornesPoignee = { min: 0.25, max: 0.8, defaut: 0.62 };

/** Une position par disposition, retenue sur l'appareil ; distinctes de celle du MJ (`bataille-mj`). */
export const CLES_POIGNEE_JOUEUSE = {
  tour: "creadonjon:poignee:bataille-joueuse-tour",
  repos: "creadonjon:poignee:bataille-joueuse-repos",
  tablette: "creadonjon:poignee:bataille-joueuse-tablette",
} as const;

// ---- l'ordre du tour compact ---------------------------------------------------

/**
 * Les lignes de l'ordre du tour d'une joueuse. Les PV chiffrés ne sont que les
 * siens (ceux des autres sont réservés au MJ) ; un allié garde son anneau ; un
 * adversaire montre son état de blessure (`libelleBlessure`), puis ses états.
 * La CA n'est jamais rendue : la vue n'en porte pas.
 */
export function lignesCompactesJoueuse(participants: readonly PlayerCombatParticipant[], moiId: string | null, libelleBlessure: (w: WoundState) => string): LigneCompacte[] {
  return participants.map((p) => {
    const etats = [...(p.side === "enemy" && p.wound !== null ? [libelleBlessure(p.wound)] : []), ...p.conditions.map(conditionLabel)];
    const connus = p.side === "ally" && p.hp !== null && p.hp.current !== null && p.hp.max !== null ? { current: p.hp.current, max: p.hp.max, temp: p.hp.temp } : null;
    return {
      id: p.id,
      rang: p.order,
      nom: p.label,
      ca: null,
      premierEtat: etats[0] ?? null,
      autresEtats: Math.max(0, etats.length - 1),
      pv: connus && p.id === moiId ? `${connus.current}/${connus.max}` : null,
      anneau: connus ? fractionsAnneauPv(connus) : null,
      actif: p.isCurrent,
      horsCombat: p.wound === "down" || (connus !== null && connus.max > 0 && connus.current <= 0),
      // La conduite imposée reste au MJ (esquisse table A) : la joueuse la lit dans le Fil.
      conduite: null,
    };
  });
}

// ---- zones et effets ------------------------------------------------------------

/**
 * Les zones qui durent, les auras dites par le MJ et les états posés, avec qui
 * les porte : la même liste que celle du MJ, d'après la vue filtrée (les états
 * d'un adversaire sont ceux que la vue rend déjà).
 */
export function zonesEtEffetsJoueuse(p: { zones: readonly ZoneDurable[]; participants: readonly PlayerCombatParticipant[]; auras?: readonly { porteurId: string; rayonM: number }[]; /** Le Savoir du chasseur, par ligne : sur téléphone, l'ordre du tour ne le montre pas. */ savoir?: Readonly<Record<string, string>> }): LigneEffet[] {
  const nom = (id: string) => p.participants.find((x) => x.id === id)?.label ?? "—";
  const out: LigneEffet[] = [];
  for (const z of p.zones) out.push(ligneDeZone(z, nom, []));
  // V4-166 : les porteurs posés (rayon lu par le serveur), puis ceux que le MJ a dits à la main, sans plan.
  const rayons = new Map((p.auras ?? []).map((a) => [a.porteurId, a.rayonM]));
  const porteurs = new Set([...rayons.keys(), ...p.participants.flatMap((x) => x.dansLAuraDe ?? [])]);
  for (const id of porteurs) out.push({ id: `a:${id}`, genre: "aura", titre: nom(id), detail: rayons.has(id) ? `${rayons.get(id)} m` : "", duree: [] });
  for (const x of p.participants) {
    for (const e of sansMarquesDeLumiere(x.conditions)) out.push({ id: `e:${x.id}:${e}`, genre: "etat", titre: conditionLabel(e), detail: x.label, duree: [] });
  }
  for (const x of p.participants) if (p.savoir?.[x.id]) out.push({ id: `s:${x.id}`, genre: "savoir", titre: x.label, detail: p.savoir[x.id]!, duree: [] });
  return out;
}

// ---- le plan -------------------------------------------------------------------

/** Elle ne déplace que son jeton et les créatures qu'elle pilote ; la route le revérifie (RLS `set_own_position`). */
export function jetonsDeplacables(participants: readonly PlayerCombatParticipant[], moiId: string | null): (id: string) => boolean {
  return (id) => (moiId !== null && id === moiId) || participants.some((p) => p.id === id && p.mine);
}

// ---- son tour ------------------------------------------------------------------

/** La clé de SON tour (combat, round, rang) quand c'est à elle de jouer dans un combat en cours ; sinon `null`. */
export function cleDeMonTour(vue: VueCombatJoueur, entityId: string | null): string | null {
  if (entityId === null || vue.kind !== "ok" || !modeCombat(vue)) return null;
  const moi = monParticipant(vue.participants, entityId);
  return moi?.isCurrent ? `${vue.combat.id}:${vue.combat.round}:${vue.combat.turnIndex}` : null;
}

/** Ce que la barre du bas et le shell ont besoin de savoir : en combat (elle y a un jeton), et à son tour. */
export function statutPourLaBarre(vue: VueCombatJoueur, entityId: string | null): { enCombat: boolean; monTour: boolean } {
  if (entityId === null || vue.kind !== "ok" || !modeCombat(vue) || monParticipant(vue.participants, entityId) === null) return { enCombat: false, monTour: false };
  return { enCombat: true, monTour: cleDeMonTour(vue, entityId) !== null };
}

// ---- la zone à onglets ---------------------------------------------------------

/** « combat » : le volet de sa fiche, sur téléphone à son tour. « fil » : le jeu à distance (V4-165), à la place de « journal ». */
export type OngletBataille = "combat" | "journal" | "fil" | "zones" | "attente" | "regles";

/**
 * Les onglets de la zone sous le plan. Le MJ : Journal, Zones et effets, En
 * attente, Règles. Une joueuse n'a pas « En attente » ; sur téléphone, à son
 * tour, « Combat » (son volet) prend la place de l'historique.
 */
export function ongletsDeLaZone(p: { mode: "mj" | "joueuse"; avecCombat: boolean; distance?: boolean }): OngletBataille[] {
  // V4-165 : à distance, « Fil » prend la place du journal ; sur téléphone « Combat » et « Fil » vivent côte à côte.
  if (p.distance) {
    if (p.mode === "mj") return ["fil", "zones", "attente", "regles"];
    return p.avecCombat ? ["combat", "fil", "zones", "regles"] : ["fil", "zones", "regles"];
  }
  if (p.mode === "mj") return ["journal", "zones", "attente", "regles"];
  return p.avecCombat ? ["combat", "zones", "regles"] : ["journal", "zones", "regles"];
}

/** L'onglet choisi s'il existe encore dans la liste (le tour a pu changer), sinon le premier. */
export function ongletValide(choisi: OngletBataille, liste: readonly OngletBataille[]): OngletBataille {
  return liste.includes(choisi) ? choisi : (liste[0] ?? choisi);
}

// ---- les états posables depuis le volet ---------------------------------------

/**
 * Les noms des états du ruleset (les entrées `condition`), pour le « + » du
 * volet. Même filtre que l'écran du MJ ; qui peut poser un état reste décidé
 * par la route (`player_can_edit`), pas par cette liste.
 */
export function etatsDuRuleset(entrees: ReadonlyArray<{ entryType: string; name: string }>): string[] {
  const noms = entrees.filter((e) => e.entryType === "condition").map((e) => e.name.trim()).filter((n) => n !== "");
  return [...new Set(noms)];
}

/**
 * V4-163 : la réaction de ma ligne, pour la capsule du tour. `undefined` : la vue ne la dit pas (avant la
 * migration du 12 décembre 2026) : la capsule masque alors le point plutôt que d'afficher un faux « disponible ».
 */
export function reactionDepenseeDeMaLigne(moi: Pick<PlayerCombatParticipant, "order" | "reactionAt">, combat: { round: number; turnIndex: number }): boolean | undefined {
  if (moi.reactionAt === undefined) return undefined;
  return !reactionAvailable({ ...EMPTY_TURN_USAGE, reaction_at: moi.reactionAt }, turnStamp(combat.round, combat.turnIndex), moi.order - 1);
}
