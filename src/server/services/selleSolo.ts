import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import {
  actionDeMontureControlee,
  chuteDeSelle,
  descendreDeSelle,
  lireGesteDeSelle,
  lireSelle,
  marquesDeSelle,
  MARQUE_SELLE_SECOUEE,
  monterEnSelle,
  montureDressee,
  type CauseDeChute,
  type GesteDeSelle,
} from "@/src/core/rules/combatsParticuliers";
import { DODGE_MARKER } from "@/src/core/rules/actionsCommunes";
import { interditParEtats } from "@/src/core/rules/etats";
import { CONTACT_METRES, distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import { speedInMetres } from "@/src/core/rules/npcPlanMoves";
import { resoudreJetPnj } from "@/src/core/rules/npcRolls";
import type { SceneState } from "@/src/core/rules/scene";
import { tailleDe, TAILLE_PJ_PAR_DEFAUT, type Taille } from "@/src/core/rules/tailles";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { grantTurnBudget, spendMovement, type TurnBudget } from "@/src/core/rules/turnBudget";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { GESTES_DE_SELLE_FR } from "@/src/i18n/fr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getActiveCombatForCampaign, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { serverRng } from "@/src/server/services/rng";
import { etatsDeLaLigne, lireTourDuPj, nomDeLInterdit, type Interdit } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;
type TourLu = NonNullable<Awaited<ReturnType<typeof lireTourDuPj>>>;

/**
 * V4-188 — le combat monté du personnage solo, par la phrase (esquisse A) :
 * « je saute en selle », « je mets pied à terre », « mon cheval fonce ».
 * Lexique fermé, aucun modèle (ADR 0145) ; le moteur arbitre, les dés au
 * serveur (règle 8).
 *
 * Le lien cavalier-monture vit dans les états des deux lignes du combat
 * (`en_selle_sur:<monture>[:<bonus>]`, `monture_de:<cavalier>:<mode>`), sans
 * migration. Une monture contrôlée (dressée : un cheval, une mule) n'a plus
 * de tour à elle (`soloNpcTurns` la saute) ; le cavalier se déplace à sa
 * vitesse (`mouvementEnSelle`, lu au tour neuf) et elle le suit sur le plan.
 * Une monture libre (un loup) garde son tour.
 *
 * Coût (docs/QUOTAS.md) : seulement quand la phrase ressemble à un geste de
 * selle, en combat. Le combat et ses lignes ; la fiche allégée de la monture
 * (monter) ; une écriture de chaque ligne touchée.
 */

const etatsDe = (row: CombatParticipantRow): string[] => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
const pos = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
/** L'action de la monture contrôlée, une par tour de son cavalier : la clé de son compte de tour (`once`). */
const CLE_ACTION_DE_MONTURE = "monture:action";
const metresFr = (m: number) => `${String(m).replace(".", ",")} m`;

/** Les mots qui désignent une monture sans la nommer (« mon cheval », « la monture »). */
const MOTS_DE_MONTURE = ["cheval", "monture", "destrier", "poney", "mule", "selle"];

/** La monture que la phrase désigne : son nom, ou un mot de monture quand une seule est possible. */
function montureNommee(reste: string, candidates: readonly CombatParticipantRow[]): CombatParticipantRow | null {
  const r = ` ${normalizeForMatching(reste)} `;
  const parNom = candidates.find((c) => normalizeForMatching(c.label).split(/\s+/).some((m) => m.length >= 3 && r.includes(` ${m} `)));
  if (parNom) return parNom;
  const dressees = candidates.filter((c) => montureDressee(c.label));
  if (dressees.length === 1 && (MOTS_DE_MONTURE.some((m) => r.includes(` ${m} `)) || r.trim() === "")) return dressees[0]!;
  return null;
}

/** La taille et la vitesse de la monture, d'après sa fiche allégée ; sans fiche, un cheval (G, 18 m) si son nom en est un. */
async function profilDeMonture(supabase: TypedClient, ligne: CombatParticipantRow): Promise<{ taille: Taille | null; vitesseM: number | null }> {
  if (ligne.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (lu?.success) return { taille: tailleDe(lu.data.size), vitesseM: speedInMetres(lu.data.speed) };
  }
  return montureDressee(ligne.label) ? { taille: "large", vitesseM: feetToPlanMetres(60) } : { taille: null, vitesseM: null };
}

/** Au contact l'un de l'autre ? Sur le plan, la distance ; sinon la zone de l'autre vis-à-vis du personnage. */
function distanceDe(pj: CombatParticipantRow, autre: CombatParticipantRow, scene: SceneState | null): { distanceM: number | null; auContact: boolean } {
  const a = pos(pj);
  const b = pos(autre);
  if (a && b) return { distanceM: distance(a, b), auContact: distance(a, b) <= CONTACT_METRES + 1e-6 };
  return { distanceM: null, auContact: autre.entity_id === null || (scene?.present.some((p) => p.entityId === autre.entity_id && p.zone === "engaged") ?? false) };
}

/**
 * Pour la route du tour : la phrase est-elle un geste de selle du personnage
 * en combat ? Alors rien à classer ; la boucle du tour le joue.
 */
export async function selleEnCombat(supabase: TypedClient, p: { campaignId: string; entityId: string; text: string }): Promise<boolean> {
  if (!lireGesteDeSelle(p.text, GESTES_DE_SELLE_FR)) return false;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return false;
  const lu = await lireTourDuPj(supabase, p);
  return lu !== null && geste(p.text, lu) !== null;
}

/** Le geste de la phrase, s'il s'applique : monter vise une monture présente ; le reste demande d'être en selle. */
function geste(text: string, lu: TourLu): { geste: GesteDeSelle; reste: string; monture: CombatParticipantRow | null } | null {
  const lue = lireGesteDeSelle(text, GESTES_DE_SELLE_FR);
  if (!lue) return null;
  const selle = lireSelle(etatsDe(lu.ligne));
  if (lue.geste === "monter") {
    if (selle) return null;
    const candidates = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0 && !lireSelle(etatsDe(l)));
    const monture = montureNommee(lue.reste, candidates);
    return monture ? { ...lue, monture } : null;
  }
  if (selle?.role !== "cavalier") return null;
  return { ...lue, monture: lu.lignes.find((l) => l.id === selle.autreId) ?? null };
}

export interface SelleJouee {
  geste: { budget: TurnBudget; over: boolean; neuf: boolean; lu: TourLu } & Interdit;
  fait: string;
}

/**
 * Jouer le geste de selle de la phrase sur le tour de combat du personnage.
 * `null` : pas un geste de selle (ou aucune monture à quoi il s'applique) :
 * la phrase suit son chemin habituel.
 */
export async function jouerSelleSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; callerId: string; text: string; scene: SceneState | null; ctx: CharacterActionContext },
): Promise<SelleJouee | null> {
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const g = geste(params.text, lu);
  if (!g) return null;
  const pj = lu.ligne;
  const qui = pj.label;
  const neuf = !suiteDuTour(lu.budget, lu.stamp);
  const sansCout = (fait: string): SelleJouee => ({ geste: { budget: lu.budget, over: false, neuf, lu }, fait });
  const vitesse = feetToPlanMetres(params.ctx.sheet.speed.value);
  const reste = vitesse + (lu.budget.extraMovement ?? 0) - (lu.budget.moved ?? 0);
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const profilPj = etatsDeLaLigne(pj, undefined, definitions);
  const monture = g.monture;

  if (g.geste === "monter" && monture) {
    const immobile = interditParEtats(profilPj, "movement", lu.budget);
    if (immobile) return sansCout(`${qui} ne peut pas monter en selle : sa Vitesse est de 0 (${nomDeLInterdit(immobile, definitions)}).`);
    const profil = await profilDeMonture(supabase, monture);
    if (!profil.taille) return sansCout(`${monture.label} ne peut pas servir de monture.`);
    const r = monterEnSelle({ vitesseM: vitesse, restantM: reste, cavalier: params.ctx.sheet.size.value ? (tailleDe(params.ctx.sheet.size.value) ?? TAILLE_PJ_PAR_DEFAUT) : TAILLE_PJ_PAR_DEFAUT, monture: { taille: profil.taille, ...distanceDe(pj, monture, params.scene) } });
    if ("refus" in r) {
      const pourquoi = { mount_too_far: `${monture.label} est trop loin (il faut être à 1,5 m)`, mount_too_small: `${monture.label} n'est pas assez grand pour le porter`, not_enough_movement: "il n'a plus assez de mouvement (il faut la moitié de sa Vitesse)" }[r.refus];
      return sansCout(`${qui} ne peut pas monter en selle : ${pourquoi}.`);
    }
    // Contrôlée si dressée, et du même camp ; sinon elle le porte mais agit à sa guise.
    const controlee = montureDressee(monture.label) && monture.is_ally === pj.is_ally;
    const bonusM = controlee && profil.vitesseM !== null ? Math.max(0, Math.round((profil.vitesseM - vitesse) * 10) / 10) : 0;
    const marques = marquesDeSelle({ cavalierId: pj.id, montureId: monture.id, controlee, bonusM });
    const paye = spendMovement(lu.budget, r.cout, vitesse);
    // Le reste du tour se fait à la vitesse de la monture (contrôlée : elle bouge et agit dès ce tour-ci).
    const budget = bonusM > 0 ? grantTurnBudget(paye.budget, { kind: "movement", amount: bonusM }) : paye.budget;
    await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...lu.usage, budget } as unknown as Json });
    // Les états du personnage passent par sa ligne ET son état de jeu (`patchCombatParticipant`), recopiés l'un sur l'autre.
    await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: [...etatsDe(pj), marques.cavalier] }, actorUserId: params.callerId, note: `En selle sur ${monture.label}` });
    await updateCombatParticipant(supabase, monture.id, { conditions: [...etatsDe(monture), marques.monture] as unknown as Json });
    const mode = controlee
      ? `monture contrôlée : elle agit à son tour, et ne prend que Foncer, Se désengager ou Esquiver${bonusM > 0 ? ` ; il se déplace à sa vitesse (+${metresFr(bonusM)})` : ""}`
      : "monture libre : elle garde son tour et agit à sa guise";
    return { geste: { budget, over: false, neuf, lu: { ...lu, budget } }, fait: `${qui} monte ${monture.label} (${metresFr(r.cout)} de déplacement). ${mode[0]!.toUpperCase()}${mode.slice(1)}.` };
  }

  const selle = lireSelle(etatsDe(pj));
  if (selle?.role !== "cavalier") return null;

  if (g.geste === "descendre") {
    const r = descendreDeSelle({ vitesseM: vitesse, restantM: reste });
    if ("refus" in r) return sansCout(`${qui} n'a plus assez de mouvement pour descendre de selle ce tour-ci (il faut la moitié de sa Vitesse).`);
    // Sa vitesse redevient la sienne : le bonus de la monture, déjà accordé, se retire de ce qui reste.
    const paye = spendMovement(lu.budget, r.cout, vitesse);
    const budget = selle.bonusM > 0 ? { ...paye.budget, extraMovement: Math.max(0, (paye.budget.extraMovement ?? 0) - selle.bonusM) } : paye.budget;
    await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...lu.usage, budget } as unknown as Json });
    await descendre(supabase, { pj, monture, callerId: params.callerId, note: "Met pied à terre" });
    return { geste: { budget, over: false, neuf, lu: { ...lu, budget } }, fait: `${qui} met pied à terre (${metresFr(r.cout)} de déplacement).` };
  }

  // Un ordre à la monture.
  if (!monture) return null;
  const sienne = lireSelle(etatsDe(monture));
  if (sienne?.role !== "monture" || !sienne.controlee) return sansCout(`${monture.label} n'obéit pas : c'est une monture libre, elle agit à son tour, à sa guise.`);
  if (g.geste === "autre" || !actionDeMontureControlee(g.geste)) return sansCout(`${monture.label}, monture contrôlée, ne prend que Foncer, Se désengager ou Esquiver : l'ordre ne se fait pas.`);
  // Une action de monture par round : son propre compte de tour, au tour de son cavalier.
  const usageMonture = turnUsageOf(monture.turn_usage);
  if (usageMonture.once[CLE_ACTION_DE_MONTURE] === lu.stamp) return sansCout(`${monture.label} a déjà agi ce tour-ci.`);
  await updateCombatParticipant(supabase, monture.id, { turnUsage: { ...usageMonture, once: { ...usageMonture.once, [CLE_ACTION_DE_MONTURE]: lu.stamp } } as unknown as Json });
  let budget = lu.budget;
  let effet: string;
  if (g.geste === "dash") {
    const vitesseMonture = (await profilDeMonture(supabase, monture)).vitesseM ?? vitesse;
    budget = grantTurnBudget(budget, { kind: "movement", amount: vitesseMonture });
    effet = `${monture.label} fonce : +${metresFr(vitesseMonture)} de déplacement ce tour-ci`;
  } else if (g.geste === "disengage") {
    budget = { ...budget, disengaged: true };
    effet = `${monture.label} se désengage : s'éloigner ne provoque aucune attaque d'opportunité ce tour-ci`;
  } else {
    if (!etatsDe(monture).includes(DODGE_MARKER)) await updateCombatParticipant(supabase, monture.id, { conditions: [...etatsDe(monture), DODGE_MARKER] as unknown as Json });
    effet = `${monture.label} esquive : jusqu'au début du prochain tour de ${qui}, les attaques contre elle ont le désavantage`;
  }
  // Le geste de la monture n'entame pas l'action du cavalier ; il ne compte que comme un geste du tour.
  if (budget !== lu.budget) await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...lu.usage, budget } as unknown as Json });
  return { geste: { budget, over: false, neuf, lu: { ...lu, budget } }, fait: `${effet}.` };
}

/** Lever le lien des deux côtés ; la monture garde sa place. */
async function descendre(supabase: TypedClient, p: { pj: CombatParticipantRow; monture: CombatParticipantRow | null; callerId: string; note: string; etatsEnPlus?: readonly string[] }): Promise<void> {
  const selle = lireSelle(etatsDe(p.pj));
  const etats = etatsDe(p.pj).filter((e) => e !== selle?.marque);
  await patchCombatParticipant(supabase, { participantId: p.pj.id, patch: { conditions: [...etats, ...(p.etatsEnPlus ?? []).filter((e) => !etats.includes(e))] }, actorUserId: p.callerId, note: p.note });
  if (p.monture) {
    const sienne = lireSelle(etatsDe(p.monture));
    if (sienne) await updateCombatParticipant(supabase, p.monture.id, { conditions: etatsDe(p.monture).filter((e) => e !== sienne.marque && e !== MARQUE_SELLE_SECOUEE) as unknown as Json });
  }
}

/**
 * Les chutes de selle à trancher, après un tour : la monture déplacée de
 * force (marque `selle_secouee`), le cavalier ou la monture À terre. Le
 * cavalier fait une sauvegarde de Dextérité DD 10 (dé du serveur) ; ratée,
 * il tombe À terre et quitte la selle. Réussie : il reste en selle (et ne
 * reste pas À terre) ; si c'est la monture qui tombe, il saute à terre sur
 * ses pieds. Une monture à 0 PV le jette à bas sans jet.
 *
 * Coût : rien sans cavalier au combat (les lignes déjà lues) ; sinon une
 * écriture par ligne touchée.
 */
export async function trancherLesSelles(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; lignes?: readonly CombatParticipantRow[]; bonusDex: (ligne: CombatParticipantRow) => Promise<number> },
): Promise<string[]> {
  const lignes = p.lignes ?? (await (async () => {
    const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
    return combat ? listCombatParticipants(supabase, combat.id) : [];
  })());
  const faits: string[] = [];
  for (const cavalier of lignes) {
    const selle = lireSelle(etatsDe(cavalier));
    if (selle?.role !== "cavalier") continue;
    const monture = lignes.find((l) => l.id === selle.autreId) ?? null;
    if (!monture || (monture.hp_current ?? 1) <= 0) {
      await descendre(supabase, { pj: cavalier, monture, callerId: p.callerId, note: "Monture tombée", etatsEnPlus: ["prone"] });
      faits.push(`${cavalier.label} est jeté à bas de sa monture et tombe À terre.`);
      continue;
    }
    const etats = etatsDe(cavalier);
    const secouee = etatsDe(monture).includes(MARQUE_SELLE_SECOUEE);
    const cause: CauseDeChute | null = etatsDe(monture).includes("prone") ? "monture_a_terre" : secouee ? "monture_deplacee" : etats.includes("prone") ? "cavalier_a_terre" : null;
    if (!cause) continue;
    if (secouee) await updateCombatParticipant(supabase, monture.id, { conditions: etatsDe(monture).filter((e) => e !== MARQUE_SELLE_SECOUEE) as unknown as Json });
    const regle = chuteDeSelle(cause);
    const jet = resoudreJetPnj(await p.bonusDex(cavalier), regle.dd, serverRng);
    const lu = `sauvegarde de Dextérité : ${jet.total} (dé : ${jet.naturel}) contre DD ${regle.dd}`;
    if (!jet.reussi) {
      await descendre(supabase, { pj: cavalier, monture, callerId: p.callerId, note: "Chute de selle", etatsEnPlus: ["prone"] });
      faits.push(`${cavalier.label} : ${regle.raison} ; ${lu}, ratée : il tombe de selle, À terre à 1,5 m de ${monture.label}.`);
    } else if (cause === "monture_a_terre") {
      await descendre(supabase, { pj: cavalier, monture, callerId: p.callerId, note: "Saute de selle" });
      faits.push(`${cavalier.label} : ${regle.raison} ; ${lu}, réussie : il saute à terre et retombe sur ses pieds.`);
    } else {
      if (etats.includes("prone")) await patchCombatParticipant(supabase, { participantId: cavalier.id, patch: { conditions: etats.filter((e) => e !== "prone") }, actorUserId: p.callerId, note: "Reste en selle" });
      faits.push(`${cavalier.label} : ${regle.raison} ; ${lu}, réussie : il reste en selle.`);
    }
  }
  return faits;
}

/**
 * La monture déplacée de force : la marque sur sa ligne, son cavalier devra
 * tenir en selle (tranché par `trancherLesSelles`, après le tour). Rien hors selle.
 */
export async function secouerLaSelle(supabase: TypedClient, monture: CombatParticipantRow): Promise<void> {
  const sienne = lireSelle(etatsDe(monture));
  if (sienne?.role !== "monture" || etatsDe(monture).includes(MARQUE_SELLE_SECOUEE)) return;
  await updateCombatParticipant(supabase, monture.id, { conditions: [...etatsDe(monture), MARQUE_SELLE_SECOUEE] as unknown as Json });
}
