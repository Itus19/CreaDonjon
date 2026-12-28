import type { FilItem } from "@/lib/solo/types";
import { montureSousSonCavalier } from "@/lib/ui/selleDuVolet";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { sansMarquesDeLumiere } from "@/src/core/rules/lumieres";
import { conditionLabel } from "@/src/core/rules/weaponMastery";
import { etatsDe, fractionsAnneau, libellePv, type FractionsAnneau } from "./initiative";
import type { SecondTourDansLOrdre } from "@/src/core/rules/roublard";
import { ordreAvecSecondsTours } from "./secondTour";
import type { DureeDeZone, ZoneDurable } from "./planCombat";

/**
 * V4-158 — la logique pure de l'écran de bataille du MJ : quand passer aux
 * trois colonnes, ce que montre une ligne compacte de l'ordre du tour, ce que
 * contiennent le journal et la liste « Zones et effets ». Aucun réseau ici.
 */

/** Sous cette largeur d'écran, la bascule Liste / Plan reste (CHARTE-UI : 1024 px). */
export const LARGEUR_GRAND_ECRAN_PX = 1024;
/** L'outil peut vivre dans une fenêtre étroite sur un grand écran : trois colonnes demandent aussi de la place. */
export const LARGEUR_MIN_CONTENEUR_PX = 900;

export function estGrandEcran(ecranLarge: boolean, largeurConteneur: number): boolean {
  return ecranLarge && largeurConteneur >= LARGEUR_MIN_CONTENEUR_PX;
}

// ---- l'ordre du tour compact ---------------------------------------------------

export interface LigneCompacte {
  id: string;
  rang: number;
  nom: string;
  ca: number | null;
  premierEtat: string | null;
  /** Les états en plus du premier (« +2 »). */
  autresEtats: number;
  pv: string | null;
  anneau: FractionsAnneau | null;
  actif: boolean;
  horsCombat: boolean;
  /** V4-114 (esquisse table A) : la conduite imposée suivie (« Confusion · d10 = 4 : ne bouge pas, ne fait rien »). */
  conduite?: string | null;
  /** V4-173 (esquisse 4A) : le Savoir du chasseur sur la proie marquée (rendu à la seule rôdeuse). */
  savoir?: string;
  /** V4-126 : la ligne « 2e tour » d'un Voleur (même `id` que sa ligne ; à rendre en pointillés avec l'étiquette). */
  second?: boolean;
  /** V4-188 (esquisse 1A) : une monture contrôlée, en retrait sous son cavalier. */
  enRetrait?: boolean;
}

/**
 * V4-126 (esquisse A) : insère, d'après l'ordre du premier round, la ligne « 2e tour » de chaque Voleur
 * (même jeton, mêmes PV, rang = Initiative moins 10) et reprend `actif` du helper. Sans second tour : les lignes telles quelles.
 * `lignes` suit `participants` terme à terme.
 */
export function avecSecondsToursCompacts(
  lignes: readonly LigneCompacte[],
  participants: readonly { id: string; initiative: number | null }[],
  secondsTours: readonly SecondTourDansLOrdre[],
  tour: { turnIndex: number; enCours: boolean }
): LigneCompacte[] {
  if (secondsTours.length === 0) return [...lignes];
  return ordreAvecSecondsTours(participants, secondsTours, tour).flatMap((e) => {
    const ligne = lignes.find((l) => l.id === e.participant.id);
    if (!ligne) return [];
    return [e.second ? { ...ligne, rang: e.initiative ?? ligne.rang, actif: e.actif, second: true } : { ...ligne, actif: e.actif }];
  });
}

export function lignesCompactes(participants: readonly CombatParticipantRow[], actifId: string | null, conduites: readonly { participantId: string; texte: string }[] = []): LigneCompacte[] {
  return participants.map((p, i) => {
    const etats = etatsDe(p);
    return {
      id: p.id,
      rang: i + 1,
      nom: p.label,
      ca: p.ac,
      premierEtat: etats[0] ? conditionLabel(etats[0]) : null,
      autresEtats: Math.max(0, etats.length - 1),
      pv: libellePv(p),
      anneau: fractionsAnneau(p),
      actif: p.id === actifId,
      horsCombat: p.hp_max !== null && p.hp_max > 0 && (p.hp_current ?? 0) <= 0,
      conduite: conduites.filter((c) => c.participantId === p.id).map((c) => c.texte).join(" ; ") || null,
    };
  });
}

/** V4-166 : les auras à dessiner sur le plan, avec le nom de leur porteur (une ligne disparue n'en dessine pas). */
export function aurasNommees(auras: readonly { porteurId: string; rayonM: number }[], participants: readonly Pick<CombatParticipantRow, "id" | "label">[]): { porteurId: string; nom: string; rayonM: number }[] {
  return auras.flatMap((a) => {
    const nom = participants.find((x) => x.id === a.porteurId)?.label;
    return nom === undefined ? [] : [{ ...a, nom }];
  });
}

// ---- le journal ----------------------------------------------------------------

export type MarqueJournal = "jet" | "effet" | "main";

export interface EntreeJournal {
  id: string;
  /** Date ISO : l'ordre du journal. */
  quand: string;
  texte: string;
  marque: MarqueJournal;
  total?: number | null;
  verdict?: "success" | "fail" | null;
}

/** Une correction faite à la main depuis cet écran (le serveur ne rend pas encore sa note dans le fil). */
export interface CorrectionLocale {
  id: string;
  quand: string;
  texte: string;
}

/**
 * Les jets et les effets du fil, depuis le début du combat, plus les
 * corrections « à la main » faites sur cet écran, dans l'ordre. Le récit, les
 * actions de la joueuse et le reste du fil de la session n'y sont pas.
 */
export function entreesDuJournal(items: readonly FilItem[], depuis: string, corrections: readonly CorrectionLocale[]): EntreeJournal[] {
  const debut = Date.parse(depuis);
  const out: (EntreeJournal & { seq: number })[] = [];
  for (const it of items) {
    if (Date.parse(it.createdAt) < debut) continue;
    if (it.kind === "roll") {
      out.push({ id: it.id, seq: it.seq, quand: it.createdAt, texte: it.facts.length > 0 ? it.facts.join(" · ") : "—", marque: "jet", total: it.total, verdict: it.verdict });
    } else if (it.kind === "rule_application" && (it.changes.length > 0 || it.hints.length > 0)) {
      out.push({ id: it.id, seq: it.seq, quand: it.createdAt, texte: [...it.changes, ...it.hints].join(" · "), marque: "effet" });
    } else if (it.kind === "world_update" && it.note.trim() !== "") {
      // V4-166 : un jet contre la mort s'écrit en note de monde (« Jet contre la mort : 15 ») ; le journal le montre.
      out.push({ id: it.id, seq: it.seq, quand: it.createdAt, texte: it.note, marque: "effet" });
    } else if (it.kind === "combat_note") {
      // V4-166 : les notes du combat (le MJ seul les reçoit) ; une correction à la main garde sa marque.
      out.push({ id: it.id, seq: it.seq, quand: it.createdAt, texte: it.note, marque: it.byHand ? "main" : "effet" });
    } else if (it.kind === "turn_summary" && it.changes.length > 0) {
      out.push({ id: it.id, seq: it.seq, quand: it.createdAt, texte: it.changes.join(" · "), marque: "effet" });
    }
  }
  for (const c of corrections) out.push({ id: c.id, seq: Number.MAX_SAFE_INTEGER, quand: c.quand, texte: c.texte, marque: "main" });
  out.sort((a, b) => Date.parse(a.quand) - Date.parse(b.quand) || a.seq - b.seq);
  return out.map((e) => ({ id: e.id, quand: e.quand, texte: e.texte, marque: e.marque, ...(e.total !== undefined ? { total: e.total } : {}), ...(e.verdict !== undefined ? { verdict: e.verdict } : {}) }));
}

// ---- zones et effets -----------------------------------------------------------

export interface LigneEffet {
  id: string;
  genre: "zone" | "aura" | "etat" | "lumiere" | "savoir";
  titre: string;
  detail: string;
  /** Ce qui reste de la zone ; vide pour une aura, un état, ou une zone sans durée rendue. */
  duree: PartieDuree[];
}

export type PartieDuree = { cle: "tours"; nombre: number } | { cle: "finDeTour"; nom: string } | { cle: "concentration" } | { cle: "repos" };

/** Les morceaux de durée à dire (les mots viennent de `messages/`). Rien quand la durée n'est pas chiffrée. */
export function partiesDeDuree(d: DureeDeZone | undefined, nomDe: (participantId: string) => string): PartieDuree[] {
  if (!d) return [];
  const out: PartieDuree[] = [];
  if (d.tours !== null) out.push({ cle: "tours", nombre: d.tours });
  if (d.finDeTourDe !== null) out.push({ cle: "finDeTour", nom: nomDe(d.finDeTourDe) });
  if (d.concentration) out.push({ cle: "concentration" });
  if (d.repos) out.push({ cle: "repos" });
  return out;
}

/**
 * Une zone de la liste. V4-166 : la lumière qu'une créature porte (`halo`, sans nom) se dit « Lumière · Gobelin · 6 m vive,
 * 6 m faible », jamais par une ligne sans titre ; sa marque d'état (« Torche allumée ») n'est alors pas répétée.
 */
export function ligneDeZone(z: ZoneDurable, nom: (id: string) => string, duree: PartieDuree[]): LigneEffet {
  if (z.halo) return { id: `z:${z.id}`, genre: "lumiere", titre: nom(z.ancreId), detail: `${metres(z.halo.vive)} m + ${metres(z.halo.faible)} m`, duree };
  return { id: `z:${z.id}`, genre: "zone", titre: z.label, detail: `${nom(z.ancreId)} · ${z.taille} m`, duree };
}
const metres = (m: number) => m.toLocaleString("fr-FR");

/**
 * Les zones qui durent, les auras portées et les états posés, avec qui les porte. La durée restante n'existe que pour les zones (les états et les auras n'en ont pas dans la lecture).
 * V4-166 : une aura dont le rayon est connu (`aurasDuPlan`) le dit (« 3 m »).
 */
export function zonesEtEffets(p: { zones: readonly ZoneDurable[]; participants: readonly CombatParticipantRow[]; porteursDAura: readonly string[]; aurasDuPlan?: readonly { porteurId: string; rayonM: number }[] }): LigneEffet[] {
  const nom = (id: string) => p.participants.find((x) => x.id === id)?.label ?? "—";
  const out: LigneEffet[] = [];
  for (const z of p.zones) out.push(ligneDeZone(z, nom, partiesDeDuree(z.duree, nom)));
  for (const id of p.porteursDAura) {
    const rayon = p.aurasDuPlan?.find((a) => a.porteurId === id)?.rayonM;
    out.push({ id: `a:${id}`, genre: "aura", titre: nom(id), detail: rayon === undefined ? "" : `${rayon} m`, duree: [] });
  }
  for (const x of p.participants) {
    for (const e of sansMarquesDeLumiere(etatsDe(x))) out.push({ id: `e:${x.id}:${e}`, genre: "etat", titre: conditionLabel(e), detail: x.label, duree: [] });
  }
  return out;
}

/** V4-188 (esquisse 1A) : chaque monture contrôlée passe sous son cavalier, en retrait (elle n'a plus de tour à elle). */
export function monturesEnRetrait(lignes: readonly LigneCompacte[], participants: readonly CombatParticipantRow[]): LigneCompacte[] {
  const etats = new Map(participants.map((p) => [p.id, p.conditions]));
  return montureSousSonCavalier(lignes.map((l) => ({ ligne: l, participant: { id: l.id, conditions: etats.get(l.id) ?? [] }, second: l.second === true }))).map((e) => ({ ...e.ligne, ...(e.enRetrait ? { enRetrait: true } : {}) }));
}
