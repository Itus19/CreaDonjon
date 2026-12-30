import type { MouvementRecu, Point, ZoneDurable } from "@/lib/ui/planCombat";
import { EFFETS_POSES } from "@/lib/ui/activationApi";
import type { maniereDuPas } from "@/lib/ui/allureDuTour";

/**
 * V3.1-170 : l'appel du plan du combat. Il part d'un geste (le lâcher d'un
 * jeton), jamais d'un chargement après affichage, et jamais pendant le glissé :
 * un déplacement = une requête (docs/QUOTAS.md). Un refus lève une
 * `ErreurPlan` dont le message (le champ `error` de la route) est affiché tel quel.
 */

export class ErreurPlan extends Error {}

export interface ReponseDeplacement {
  participantId: string;
  position: Point | null;
  movement: MouvementRecu | null;
}

/** Pose un jeton (`position`) ou le retire du plan (`null`). */
export async function deplacerJeton(
  campaignId: string,
  combatId: string,
  participantId: string,
  position: Point | null,
  parDefaut: string,
  /** V4-182 : l'allure ou le saut choisis dans la capsule du tour (`maniereDuPas`). */
  maniere: ReturnType<typeof maniereDuPas> = {}
): Promise<ReponseDeplacement> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/position`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ participantId, position, ...maniere }),
  });
  const corps: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : parDefaut;
    throw new ErreurPlan(message);
  }
  return corps as ReponseDeplacement;
}

async function poster(url: string, corps: unknown, parDefaut: string): Promise<unknown> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new ErreurPlan(message);
  }
  return lu;
}

/** V4-182 (esquisse A) — monter ou descendre en vol (flèches ▲▼ de la capsule) ; 0 : il se pose. Un geste, une requête. */
export async function changerDeHauteur(campaignId: string, combatId: string, participantId: string, metres: number, parDefaut: string): Promise<void> {
  await poster(`/api/campaigns/${campaignId}/combats/${combatId}/hauteur`, { participantId, metres }, parDefaut);
}

/** V4-182 (esquisse A) — la chute d'un jeton en l'air devenu À terre (MJ) : dés de l'app, total des vrais dés, ou posé sans dommage. */
export async function resoudreLaChute(
  campaignId: string,
  combatId: string,
  participantId: string,
  choix: { resolution: "rouler" | "poser" } | { resolution: "saisir"; total: number },
  parDefaut: string,
): Promise<{ total: number }> {
  const lu = await poster(`/api/campaigns/${campaignId}/combats/${combatId}/chute`, { participantId, ...choix }, parDefaut);
  return { total: lu && typeof lu === "object" && typeof (lu as { total?: unknown }).total === "number" ? (lu as { total: number }).total : 0 };
}

/**
 * V4-108 — les zones qui durent du combat, pour les peindre. Lue à l'ouverture
 * du plan et après un geste ou une bascule de tour, jamais en boucle
 * (docs/QUOTAS.md). Une panne laisse le plan sans zones, et se voit en console.
 */
/** V4-114 (esquisse table A) — la conduite imposée d'une ligne, en une pastille (le MJ seul la reçoit). */
export interface ConduiteDeLigne {
  participantId: string;
  texte: string;
}

export async function lireZonesDurables(campaignId: string, combatId: string): Promise<{ zones: ZoneDurable[]; conduites: ConduiteDeLigne[] }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/zones`);
  if (!res.ok) {
    console.error("Zones du plan illisibles", res.status);
    return { zones: [], conduites: [] };
  }
  const corps: unknown = await res.json().catch(() => null);
  const lu = corps && typeof corps === "object" ? (corps as { zones?: unknown; conduites?: unknown }) : {};
  const conduites = Array.isArray(lu.conduites)
    ? lu.conduites.filter((c): c is ConduiteDeLigne => !!c && typeof c === "object" && typeof (c as ConduiteDeLigne).participantId === "string" && typeof (c as ConduiteDeLigne).texte === "string")
    : [];
  return { zones: Array.isArray(lu.zones) ? (lu.zones as ZoneDurable[]) : [], conduites };
}

/** V4-108 — une libération offerte (Toile) : qui, de quelle zone, quel test. */
export interface LiberationOfferte {
  participantId: string;
  zoneId: string;
  label: string;
  ability: "str" | "dex" | "con" | "int" | "wis" | "cha";
  skill?: string;
  dc: number;
  /** V4-193 (esquisse A) : l'allié qu'elle peut libérer, et le nom de ce qui le retient. */
  allie?: string;
  zone?: string;
}

/** V4-132 (esquisse A) — « Éteindre les flammes » offert à une ligne en feu. */
export interface ExtinctionOfferte {
  participantId: string;
  effetId: string;
  label: string;
}

/** V4-132 — un piège refermé que la ligne peut retendre. */
export interface RetensionOfferte {
  participantId: string;
  zoneId: string;
  label: string;
}

/** V4-132 — un objet posé (chausse-trappes, billes, piège) que la ligne peut ramasser. */
export type RamassageOffert = RetensionOfferte;

/** V4-195 — « Secouer {allié} » offert à une ligne : un allié à son contact, endormi ou hébété. */
export interface ReveilOffert {
  participantId: string;
  allieId: string;
  allie: string;
  dort: boolean;
}

/** V4-195 — une toile où la créature peut porter sa flamme nue (rangée « Mettre le feu à… »). */
export interface IncendieOffert {
  participantId: string;
  zoneId: string;
  toile: string;
}

/** V4-195 — l'objet des Ténèbres, de la Lumière du jour, au contact : « Couvrir l'objet de… » ou « Découvrir… ». */
export interface CouvertureOfferte {
  participantId: string;
  zoneId: string;
  objet: string;
  couvert: boolean;
}

/** Les gestes de secours offerts (se libérer d'une zone, éteindre ses flammes, retendre un piège, ramasser un objet posé), en une lecture des zones du combat. */
export async function lireSecours(campaignId: string, combatId: string): Promise<{ liberations: LiberationOfferte[]; extinctions: ExtinctionOfferte[]; retensions: RetensionOfferte[]; ramassages: RamassageOffert[]; reveils: ReveilOffert[]; incendies: IncendieOffert[]; couvertures: CouvertureOfferte[] }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/zones`);
  if (!res.ok) {
    console.error("Gestes de secours illisibles", res.status);
    return { liberations: [], extinctions: [], retensions: [], ramassages: [], reveils: [], incendies: [], couvertures: [] };
  }
  const corps: unknown = await res.json().catch(() => null);
  const lu = corps && typeof corps === "object" ? (corps as { liberations?: unknown; extinctions?: unknown; retensions?: unknown; ramassages?: unknown; reveils?: unknown; incendies?: unknown; couvertures?: unknown }) : {};
  return {
    liberations: Array.isArray(lu.liberations) ? (lu.liberations as LiberationOfferte[]) : [],
    extinctions: Array.isArray(lu.extinctions) ? (lu.extinctions as ExtinctionOfferte[]) : [],
    retensions: Array.isArray(lu.retensions) ? (lu.retensions as RetensionOfferte[]) : [],
    ramassages: Array.isArray(lu.ramassages) ? (lu.ramassages as RamassageOffert[]) : [],
    reveils: Array.isArray(lu.reveils) ? (lu.reveils as ReveilOffert[]) : [],
    incendies: Array.isArray(lu.incendies) ? (lu.incendies as IncendieOffert[]) : [],
    couvertures: Array.isArray(lu.couvertures) ? (lu.couvertures as CouvertureOfferte[]) : [],
  };
}

/** V4-195 — mettre le feu à une toile : le serveur revérifie la flamme et la portée, paie l'action et pose le feu. Un refus lève son message. */
export async function enflammer(campaignId: string, combatId: string, corps: { participantId: string; zoneId: string }, parDefaut: string): Promise<{ enflamme: boolean; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/set-web-fire`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { enflamme: boolean; phrase: string; over: boolean };
}

/** V4-195 — couvrir ou découvrir l'objet d'un sort : le serveur revérifie le contact, compte l'interaction et pose la marque. Un refus lève son message. */
export async function couvrir(campaignId: string, combatId: string, corps: { participantId: string; zoneId: string }, parDefaut: string): Promise<{ couvert: boolean; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/cover-object`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { couvert: boolean; phrase: string; over: boolean };
}

/** Retendre un piège refermé : le serveur revérifie, paie l'action et réarme le piège. Un refus lève son message. */
export async function retendre(campaignId: string, combatId: string, corps: { participantId: string; zoneId: string }, parDefaut: string): Promise<{ retendu: boolean; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/reset-trap`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { retendu: boolean; phrase: string; over: boolean };
}

/** Ramasser un objet posé : le serveur revérifie, paie l'action, retire l'objet du plan et le remet au sac d'un PJ. Un refus lève son message. */
export async function ramasser(campaignId: string, combatId: string, corps: { participantId: string; zoneId: string }, parDefaut: string): Promise<{ ramasse: boolean; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/pick-up`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { ramasse: boolean; phrase: string; over: boolean };
}

/** V4-195 — secouer un allié : le serveur revérifie, paie l'action et lève le sommeil ou l'hébétude. Un refus lève son message. */
export async function secouer(campaignId: string, combatId: string, corps: { participantId: string; allieId: string }, parDefaut: string): Promise<{ reveille: boolean; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/shake-awake`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { reveille: boolean; phrase: string; over: boolean };
}

/** Éteindre les flammes : le serveur paie l'action, retire « En feu » et met À terre. Un refus lève son message. */
export async function eteindre(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<{ eteint: boolean; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/extinguish`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ participantId }) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { eteint: boolean; phrase: string; over: boolean };
}

/** Se libérer : le serveur paie l'action, lance le dé et rend la phrase du journal. Un refus lève son message. */
export async function seLiberer(campaignId: string, combatId: string, corps: { participantId: string; zoneId: string }, parDefaut: string): Promise<{ reussi: boolean | null; phrase: string; over: boolean }> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/escape-zone`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  return lu as { reussi: boolean | null; phrase: string; over: boolean };
}

/**
 * Le geste de mur du plan : le poser par deux touches (V4-181 : `retournes`, les créatures prises dedans que le
 * lanceur pousse de l'autre côté), retourner son côté actif, ou (le MJ) faire s'effondrer un pan.
 */
export type CorpsDeMur =
  | { zoneId: string; a: Point; b: Point; retournes?: string[] }
  | { zoneId: string; retourner: true }
  | { objetId: string; faireTomber: number }
  /** V4-181 (esquisse A) : un mur à forme libre posé par coudes (Mur de vent). */
  | { zoneId: string; points: Point[] }
  /** V4-181 (esquisse A) : une ligne de vent (Bourrasque) dirigée d'une touche, vers où souffler (route `vent`). */
  | { zoneId: string; vers: Point }
  /** V4-187 (esquisse A) : tourner la lanterne sourde de cette fiche d'une touche (route de la fiche, `lanterne`). */
  | { lanterneDe: string; vers: Point };

/** V4-143 (esquisse A) — poser un mur par deux touches, ou retourner son côté actif. Lève une erreur dont le message s'affiche. */
export async function envoyerMur(campaignId: string, combatId: string, corps: CorpsDeMur): Promise<void> {
  const res =
    "lanterneDe" in corps
      ? await fetch(`/api/entities/${corps.lanterneDe}/actions/lanterne`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, vers: corps.vers }) })
      : await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/${"vers" in corps ? "vent" : "wall"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  if (!res.ok) {
    const lu: unknown = await res.json().catch(() => null);
    const message = lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : "Le mur n'a pas pu être posé.";
    throw new Error(message);
  }
}

/** V4-143 — le geste de mur du plan pour ce combat : envoie, puis fait relire les zones (une lecture, au geste). */
export function gesteDeMur(campaignId: string, combatId: string) {
  return async (corps: CorpsDeMur) => {
    await envoyerMur(campaignId, combatId, corps);
    if (typeof window !== "undefined") window.dispatchEvent(new Event(EFFETS_POSES));
  };
}

/**
 * V4-174 — le MJ montre (ou cache) le plan aux joueuses à distance. Un geste du
 * MJ, une requête ; la route écrit le réglage et prévient les joueuses par le
 * signal du combat (aucune lecture de plus de leur côté qu'un changement de tour).
 */
export async function montrerLePlan(campaignId: string, shown: boolean, parDefaut: string): Promise<boolean> {
  const res = await fetch(`/api/campaigns/${campaignId}/plan-aux-joueuses`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shown }),
  });
  const corps: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : parDefaut;
    throw new ErreurPlan(message);
  }
  return shown;
}
