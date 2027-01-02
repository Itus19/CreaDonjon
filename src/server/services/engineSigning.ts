import "server-only";
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { modePoste } from "@/lib/poste/mode";
import { corpsASigner, type DemandeDeSignature } from "@/src/core/rules/demandeDeSignature";
import { canonicalJson, zEngineChange, zEngineReadRequest, type EngineChange } from "@/src/core/rules/engineChange";
import { applyEngineChange, readCombatTrapsSigned, springTrapSigned, placeSpellTrapSigned, openRollWindowSigned, readCombatEffectsSigned, readCombatSigned, raiseDeadSigned, readCombatStatblocksSigned, resumeRollWindowSigned, setParticipantUsageSigned, type CombatParticipantRow } from "@/src/server/repos/engineChanges";
import { demanderSignatureAuPortail } from "@/src/server/services/signatureAuPortail";
import type { ActiveEffectRow } from "@/src/server/repos/activeEffects";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-104 (ADR 0041, option B) — Le serveur signe les changements que le
 * moteur produit au nom d'un joueur ; la base ne les applique qu'avec une
 * signature valide. La clé : `ENGINE_SIGNING_KEY` (64 caractères hexadécimaux,
 * 32 octets) et `ENGINE_SIGNING_KEY_ID`, serveur uniquement (jamais
 * `NEXT_PUBLIC_`), la même que la ligne de `app_private.engine_signing_keys`
 * (docs/CLE-MOTEUR.md).
 */
export interface EngineSigningKey {
  id: string;
  secret: Buffer;
}

/** La clé de l'environnement. Absente ou mal formée : une erreur explicite, jamais un repli silencieux. */
export function engineSigningKeyFromEnv(env: NodeJS.ProcessEnv = process.env): EngineSigningKey {
  const id = env.ENGINE_SIGNING_KEY_ID;
  const hex = env.ENGINE_SIGNING_KEY;
  if (!id || !hex) throw new Error("ENGINE_SIGNING_KEY et ENGINE_SIGNING_KEY_ID doivent être posées (docs/CLE-MOTEUR.md).");
  if (!/^[0-9a-fA-F]{64,}$/.test(hex) || hex.length % 2 !== 0) throw new Error("ENGINE_SIGNING_KEY doit être hexadécimale, 32 octets au moins.");
  return { id, secret: Buffer.from(hex, "hex") };
}

export type EngineChangeLine = EngineChange["changes"][number];

/** Construit, valide et signe un changement : le texte canonique exact, et son HMAC-SHA256 en hexadécimal. */
export function signEngineChange(
  params: { campaignId: string; changes: EngineChangeLine[]; now?: Date; nonce?: string },
  key: EngineSigningKey
): { payload: string; signature: string } {
  const change = zEngineChange.parse({
    key_id: key.id,
    nonce: params.nonce ?? randomUUID(),
    issued_at: (params.now ?? new Date()).toISOString(),
    campaign_id: params.campaignId,
    changes: params.changes,
  });
  const payload = canonicalJson(change);
  return { payload, signature: createHmac("sha256", key.secret).update(payload, "utf8").digest("hex") };
}

/**
 * V5-76 — la clé de la base de la machine (`POSTE_CLE_MOTEUR`), si c'est à elle
 * que parle cette session. L'émetteur se lit sans être vérifié : une clé prise
 * à tort ne signe que pour une base qui la refusera.
 */
export function cleDeLaMachine(jeton: string, env: NodeJS.ProcessEnv = process.env): EngineSigningKey | null {
  const hex = env.POSTE_CLE_MOTEUR;
  if (!hex || emetteur(jeton) !== "creadonjon-poste") return null;
  return engineSigningKeyFromEnv({ ...env, ENGINE_SIGNING_KEY: hex, ENGINE_SIGNING_KEY_ID: "poste" });
}

const zEmetteur = z.object({ iss: z.string() });
function emetteur(jeton: string): string | null {
  try {
    return zEmetteur.parse(JSON.parse(Buffer.from(jeton.split(".")[1] ?? "", "base64url").toString("utf8"))).iss;
  } catch {
    // catch-attendu : un jeton illisible n'est pas de la machine, le portail le refusera.
    return null;
  }
}

/** V4-4 : signe une demande avec cette clé ; jette si son corps ne respecte pas le schéma de son genre. */
export function signerAvecLaCle(demande: DemandeDeSignature, key: EngineSigningKey): { payload: string; signature: string } {
  return signBody(corpsASigner(demande, { key_id: key.id, nonce: randomUUID(), issued_at: new Date().toISOString() }), key);
}

/**
 * V4-4 (ADR 0187) : le portail signe avec sa clé ; un poste, qui ne l'a pas, le lui demande.
 * V5-76 (ADR 0234) : une partie de la base de la machine se signe sur place, sans Internet.
 */
async function signer(supabase: TypedClient, demande: DemandeDeSignature): Promise<{ payload: string; signature: string }> {
  if (modePoste()) {
    const { data } = await supabase.auth.getSession();
    const surPlace = data.session ? cleDeLaMachine(data.session.access_token) : null;
    return surPlace ? signerAvecLaCle(demande, surPlace) : demanderSignatureAuPortail(supabase, demande);
  }
  return signerAvecLaCle(demande, engineSigningKeyFromEnv());
}

/**
 * V4-4 — la clé des jetons que CE serveur signe et relit lui-même (dégâts,
 * placement, téléportation, réserve) : la base ne les voit pas. Sur un poste,
 * une clé jetable tirée au démarrage suffit ; un jeton ne survit pas à un
 * redémarrage. Gardée sur `globalThis` : chaque route a sa copie du module.
 */
const PORTE_CLE = globalThis as typeof globalThis & { cleDesJetonsDuPoste?: EngineSigningKey };
export function cleDesJetons(): EngineSigningKey {
  if (!modePoste()) return engineSigningKeyFromEnv();
  return (PORTE_CLE.cleDesJetonsDuPoste ??= { id: "poste", secret: randomBytes(32) });
}

/** Signe avec la clé de l'environnement et applique, avec le client de l'utilisateur. */
export async function applySignedEngineChange(supabase: TypedClient, params: { campaignId: string; changes: EngineChangeLine[]; nonce?: string }): Promise<void> {
  const { payload, signature } = await signer(supabase, { genre: "changement", ...(params.nonce ? { nonce: params.nonce } : {}), corps: { campaign_id: params.campaignId, changes: params.changes } });
  await applyEngineChange(supabase, payload, signature);
}

/** V3.1-107 (ADR 0069) — signe une demande de lecture des participants d'un combat. */
export function signEngineRead(params: { campaignId: string; combatId: string; now?: Date; nonce?: string }, key: EngineSigningKey): { payload: string; signature: string } {
  const request = zEngineReadRequest.parse({
    key_id: key.id,
    nonce: params.nonce ?? randomUUID(),
    issued_at: (params.now ?? new Date()).toISOString(),
    campaign_id: params.campaignId,
    combat_id: params.combatId,
  });
  const payload = canonicalJson(request);
  return { payload, signature: createHmac("sha256", key.secret).update(payload, "utf8").digest("hex") };
}

function demandeDeLecture(params: { campaignId: string; combatId: string }): DemandeDeSignature {
  return { genre: "lecture", corps: { campaign_id: params.campaignId, combat_id: params.combatId } };
}

function signBody(body: unknown, key: EngineSigningKey): { payload: string; signature: string } {
  const payload = canonicalJson(body);
  return { payload, signature: createHmac("sha256", key.secret).update(payload, "utf8").digest("hex") };
}

/** V3.1-160 (ADR 0075) — ouvre une fenêtre de réaction : partie lisible et état figé, signés ensemble. Rend son identifiant. */
export async function openRollWindow(
  supabase: TypedClient,
  params: { campaignId: string; window: { combat_id: string | null; kind: "attack" | "save" | "check" | "damage"; label: string; view: Record<string, unknown>; choices: ({ user_id: string | null } & Record<string, unknown>)[]; state: Record<string, unknown> } },
): Promise<string> {
  const { payload, signature } = await signer(supabase, { genre: "fenetre_ouvrir", corps: { campaign_id: params.campaignId, window: params.window } });
  return openRollWindowSigned(supabase, payload, signature);
}

/** V3.1-160 — l'état figé d'une fenêtre fermée, une seule fois, pour l'auteur du jet. */
export async function resumeRollWindowState(supabase: TypedClient, params: { campaignId: string; windowId: string }): Promise<unknown> {
  const { payload, signature } = await signer(supabase, { genre: "fenetre_reprendre", corps: { campaign_id: params.campaignId, window_id: params.windowId } });
  return resumeRollWindowSigned(supabase, payload, signature);
}

/** Lit les participants d'un combat au nom d'un joueur : la base ne les rend qu'à une demande signée. */
/** V3.1-130 (ADR 0073) : les effets du combat, pour un joueur qui ne les lit pas (même demande signée que les participants). */
export async function readCombatEffectsForEngine(supabase: TypedClient, params: { campaignId: string; combatId: string }): Promise<ActiveEffectRow[]> {
  const { payload, signature } = await signer(supabase, demandeDeLecture(params));
  return readCombatEffectsSigned(supabase, payload, signature);
}

/**
 * V4-128 — les blocs de stats des participants d'un combat, lus pour le moteur au nom d'une joueuse :
 * un PNJ du wiki au bloc réservé au MJ. Ce que le moteur en tire (« peut contrer ») n'est jamais rendu tel quel.
 */
export async function readCombatStatblocksForEngine(supabase: TypedClient, params: { campaignId: string; combatId: string }): Promise<{ entity_id: string; data: unknown }[]> {
  const { payload, signature } = await signer(supabase, demandeDeLecture(params));
  return readCombatStatblocksSigned(supabase, payload, signature);
}

/** V4-127 — écrit les usages et la concentration d'un participant au nom d'une joueuse. */
export async function setParticipantUsageForEngine(
  supabase: TypedClient,
  params: { campaignId: string; participantId: string; resourcesUsed?: Record<string, number>; concentration?: { label: string } | null }
): Promise<void> {
  const { payload, signature } = await signer(supabase, {
    genre: "usages",
    corps: {
      campaign_id: params.campaignId,
      participant_id: params.participantId,
      ...(params.resourcesUsed ? { resources_used: params.resourcesUsed } : {}),
      ...(params.concentration !== undefined ? { concentration: params.concentration } : {}),
    },
  });
  await setParticipantUsageSigned(supabase, payload, signature);
}

/** V4-175 — relever une fiche ou une ligne au nom d'une joueuse : PV rendus, jets contre la mort remis à zéro, Inconscient levé. */
export async function raiseDeadForEngine(supabase: TypedClient, params: { campaignId: string; target: { entityId: string } | { participantId: string }; hp: number }): Promise<void> {
  const { payload, signature } = await signer(supabase, {
    genre: "relever",
    corps: {
      campaign_id: params.campaignId,
      ...("entityId" in params.target ? { entity_id: params.target.entityId } : { participant_id: params.target.participantId }),
      hp: params.hp,
    },
  });
  await raiseDeadSigned(supabase, payload, signature);
}

export async function readCombatParticipantsSigned(supabase: TypedClient, params: { campaignId: string; combatId: string }): Promise<CombatParticipantRow[]> {
  const { payload, signature } = await signer(supabase, demandeDeLecture(params));
  return readCombatSigned(supabase, payload, signature);
}

/**
 * V3.1-107 — Le jeton de dégâts. Chez le MJ, une demande de dégâts suit une
 * attaque qui a touché sur parole. Un joueur, lui, pourrait demander des dégâts
 * (critiques) sans avoir touché : l'attaque qui touche lui rend un jeton signé
 * (acteur, action, cible, critique), et la demande de dégâts doit le présenter.
 * Son `nonce` devient celui de l'écriture signée : la base refuse qu'il serve
 * deux fois. Valable dix minutes.
 */
const zJetonDegats = z
  .object({
    k: z.literal("damage"),
    actor: z.string().uuid(),
    action: z.string().min(1).max(500),
    target: z.string().uuid(),
    critical: z.boolean(),
    /** V4-125 : la condition de l'Attaque sournoise, constatée à l'attaque. */
    edge: z.boolean().optional(),
    /** V4-133 : le d20 naturel de l'attaque valait 20 (Frappe écrasante). */
    natural20: z.boolean().optional(),
    /** V4-179 : le pan de mur touché ; les dégâts ne vont qu'à lui. */
    pan: z.number().int().min(0).max(200).optional(),
    iat: z.string().datetime(),
    nonce: z.string().uuid(),
  })
  .strict();
export type JetonDegats = z.infer<typeof zJetonDegats>;

const DUREE_JETON_MS = 10 * 60 * 1000;

export function signDamageToken(
  params: { actorEntityId: string; action: unknown; targetId: string; critical: boolean; edge?: boolean; natural20?: boolean; pan?: number; now?: Date },
  key: EngineSigningKey
): string {
  const jeton: JetonDegats = zJetonDegats.parse({
    k: "damage",
    actor: params.actorEntityId,
    action: canonicalJson(params.action),
    target: params.targetId,
    critical: params.critical,
    ...(params.edge !== undefined ? { edge: params.edge } : {}),
    ...(params.natural20 ? { natural20: true } : {}),
    ...(params.pan !== undefined ? { pan: params.pan } : {}),
    iat: (params.now ?? new Date()).toISOString(),
    nonce: randomUUID(),
  });
  const texte = canonicalJson(jeton);
  const signature = createHmac("sha256", key.secret).update(texte, "utf8").digest("hex");
  return `${Buffer.from(texte, "utf8").toString("base64url")}.${signature}`;
}

/** Le jeton s'il est signé par cette clé, intact et frais ; sinon `null`. */
export function verifyDamageToken(token: string, key: EngineSigningKey, now: Date = new Date()): JetonDegats | null {
  const [corps, signature] = token.split(".");
  if (!corps || !signature || !/^[0-9a-f]{64}$/.test(signature)) return null;
  const texte = Buffer.from(corps, "base64url").toString("utf8");
  const attendue = createHmac("sha256", key.secret).update(texte, "utf8").digest();
  if (!timingSafeEqual(attendue, Buffer.from(signature, "hex"))) return null;
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch (erreur) {
    console.error("Jeton de dégâts illisible", erreur);
    return null;
  }
  const jeton = zJetonDegats.safeParse(brut);
  if (!jeton.success) return null;
  const age = now.getTime() - Date.parse(jeton.data.iat);
  return age >= 0 && age <= DUREE_JETON_MS ? jeton.data : null;
}

/** V4-96 (esquisse C) — les blocs « Pièges » posés sur le plan de ce combat, lus au nom de la personne qui bouge son jeton. */
export async function readCombatTrapsForEngine(supabase: TypedClient, params: { campaignId: string; combatId: string }): Promise<{ block_id: string; entity_id: string; version: number; data: unknown }[]> {
  const { payload, signature } = await signer(supabase, demandeDeLecture(params));
  return readCombatTrapsSigned(supabase, payload, signature);
}

/** V4-96 (esquisse C) — écrit le piège qui a joué (état d'après, facette, obstacles du combat), au nom de la personne qui bouge son jeton. */
export async function springTrapForEngine(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; blockId: string; expectedVersion: number; trap: unknown; obstacles: unknown },
): Promise<void> {
  const { payload, signature } = await signer(supabase, {
    genre: "piege",
    corps: {
      campaign_id: params.campaignId,
      combat_id: params.combatId,
      block_id: params.blockId,
      expected_version: params.expectedVersion,
      trap: params.trap,
      obstacles: params.obstacles,
    },
  });
  await springTrapSigned(supabase, payload, signature);
}

/** V4-195 (Glyphe de garde) — le glyphe tracé par une personne qui joue : signé, puis ajouté par la base. Rend son identifiant. */
export async function placeSpellTrapForEngine(
  supabase: TypedClient,
  params: { campaignId: string; locationId: string; userId: string; trap: unknown; detections: readonly string[]; display: Record<string, unknown> },
): Promise<string> {
  const { payload, signature } = await signer(supabase, {
    genre: "glyphe",
    corps: { campaign_id: params.campaignId, location_id: params.locationId, user_id: params.userId, trap: params.trap, detections: [...params.detections], display: params.display },
  });
  return placeSpellTrapSigned(supabase, payload, signature);
}
