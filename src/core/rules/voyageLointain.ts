import type { Rng } from "../dice/rng";

/**
 * V4-116 (brique G3, `docs/briques-de-regles.md`) — le voyage lointain :
 * déplacer le groupe vers un lieu connu (Téléportation, Mot de retour) ou
 * vers un autre plan (Changement de plan), sans le temps de route.
 * Fonctions PURES ; les dés viennent du serveur (règle 8).
 *
 * Téléportation (SRD 5.2.1) : la familiarité avec la destination règle la
 * table « Résultat de téléportation » au d100 : incident (3d10 dégâts de force
 * à chaque voyageur, puis on relance), zone comparable (l'endroit semblable le
 * plus proche), déviation (2d12 × 1,5 km dans une direction au d8), sur place.
 */

export const FAMILIARITES = ["permanent_circle", "linked_object", "very_familiar", "seen_casually", "viewed_once", "false_destination"] as const;
export type Familiarite = (typeof FAMILIARITES)[number];

export const ISSUES_DE_TELEPORTATION = ["mishap", "similar_area", "off_target", "on_target"] as const;
export type IssueDeTeleportation = (typeof ISSUES_DE_TELEPORTATION)[number];

/**
 * Où va le voyage : un lieu du même plan, un autre plan, le sanctuaire désigné
 * d'avance ; V4-196 : un cercle permanent dont on connaît la séquence
 * (Cercle de téléportation), une plante d'un lieu déjà vu ou touché, sans limite de distance (Voie végétale).
 */
export const DESTINATIONS_LOINTAINES = ["known_place", "plane", "sanctuary", "circle", "plant"] as const;
export type DestinationLointaine = (typeof DESTINATIONS_LOINTAINES)[number];

/**
 * La table du SRD 5.2.1 : pour chaque familiarité, la dernière face de
 * l'incident, de la zone comparable et de la déviation ; au-delà, sur place.
 * `null` : la colonne n'existe pas pour cette familiarité.
 */
const TABLE: Readonly<Record<Familiarite, readonly [number | null, number | null, number | null]>> = {
  permanent_circle: [null, null, null],
  linked_object: [null, null, null],
  very_familiar: [5, 13, 24],
  seen_casually: [33, 43, 53],
  viewed_once: [43, 53, 73],
  false_destination: [50, 100, null],
};

/** L'issue d'un d100 (1 à 100) pour cette familiarité. */
export function issueDeTeleportation(familiarite: Familiarite, d100: number): IssueDeTeleportation {
  const [incident, comparable, deviation] = TABLE[familiarite];
  if (incident !== null && d100 <= incident) return "mishap";
  if (comparable !== null && d100 <= comparable) return "similar_area";
  if (deviation !== null && d100 <= deviation) return "off_target";
  return "on_target";
}

/**
 * V4-196 — le temps passé dans une ville qui vaut « grande familiarité » : une
 * semaine en tout. Le SRD dit « un lieu où vous êtes allé très souvent » sans
 * chiffre ; le moteur tranche à sept jours, cumulés sur tous les séjours.
 */
export const JOURS_DE_GRANDE_FAMILIARITE = 7;
/** V4-196 — une journée entière, ou deux séjours, valent « vu plusieurs fois ». */
const MINUTES_DE_PLUSIEURS_FOIS = 24 * 60;

/** V4-196 — ce que la scène retient d'une ville : le temps qu'on y a passé (minutes de jeu) et le nombre d'arrivées. */
export interface TempsEnVille {
  minutes: number;
  sejours: number;
}

/**
 * La familiarité d'un lieu, d'après ce que le moteur sait : le lieu qu'on voit
 * à l'incantation est de grande familiarité ; V4-196 : le temps qu'on y a
 * passé (une semaine : grande familiarité ; un jour ou deux séjours : vu
 * plusieurs fois ; une halte : vu une fois) ; une partie d'avant ce suivi lit
 * la visite seule (vu plusieurs fois) ; un lieu de la carte jamais visité,
 * décrit (« éventuellement par le biais d'une carte ») ; un lieu qui n'existe
 * pas, une destination factice.
 */
export function familiariteDuLieu(p: { existe: boolean; visible: boolean; visites: number; tempsEnVille?: TempsEnVille | null; cercle?: boolean; objetLie?: boolean }): Familiarite {
  if (!p.existe) return "false_destination";
  if (p.cercle) return "permanent_circle";
  if (p.objetLie) return "linked_object";
  if (p.visible) return "very_familiar";
  const t = p.tempsEnVille;
  if (t) {
    if (t.minutes >= JOURS_DE_GRANDE_FAMILIARITE * 24 * 60) return "very_familiar";
    if (t.minutes >= MINUTES_DE_PLUSIEURS_FOIS || t.sejours >= 2) return "seen_casually";
    return "viewed_once";
  }
  if (p.visites >= 1) return "seen_casually";
  return "viewed_once";
}

/** V4-196 — les villes dont la scène retient le temps passé (les plus fréquentées). */
export const VILLES_SUIVIES = 60;

/**
 * V4-196 — compte le temps passé en ville, à chaque avancée de l'horloge :
 * entrer dans une ville (`avant` différent d'`apres`) ouvre un séjour ; les
 * minutes comptent tant qu'on y est. Hors des villes, rien ne change.
 */
export function compterLeTempsEnVille(
  temps: Readonly<Record<string, TempsEnVille>> | undefined,
  p: { avant: string | null; apres: string | null; minutes: number }
): Record<string, TempsEnVille> | undefined {
  if (!p.apres) return temps as Record<string, TempsEnVille> | undefined;
  const ancien = temps?.[p.apres] ?? { minutes: 0, sejours: 0 };
  const suite = { ...(temps ?? {}), [p.apres]: { minutes: ancien.minutes + Math.max(0, p.minutes), sejours: ancien.sejours + (p.avant === p.apres ? 0 : 1) } };
  const cles = Object.keys(suite);
  if (cles.length <= VILLES_SUIVIES) return suite;
  // On oublie la ville la moins fréquentée (jamais celle où l'on est).
  const oubliee = cles.filter((k) => k !== p.apres).sort((a, b) => suite[a]!.minutes - suite[b]!.minutes)[0]!;
  delete suite[oubliee];
  return suite;
}

/** V4-196 — d'où vient un objet du sac (`taken_from` de l'inventaire). */
export interface ProvenanceDObjet {
  location_id: string;
  site_id?: string;
  day: number;
}

/** SRD 5.2.1 : un objet pris à la destination « au cours des six derniers mois ». */
export const JOURS_D_OBJET_LIE = 180;

/**
 * V4-196 — l'objet lié d'une Téléportation : un objet du sac pris dans la
 * destination (sa page ou sa ville) depuis moins de six mois. Rend son
 * identifiant, ou `null`.
 */
export function objetLie(items: readonly { id: string; taken_from?: ProvenanceDObjet }[], cible: { locationId?: string; siteId?: string }, jour: number): string | null {
  for (const i of items) {
    const t = i.taken_from;
    if (!t || jour - t.day > JOURS_D_OBJET_LIE) continue;
    if ((cible.locationId && t.location_id === cible.locationId) || (cible.siteId && t.site_id === cible.siteId)) return i.id;
  }
  return null;
}

/**
 * V4-196 — marque d'où viennent les objets qui viennent d'entrer dans le sac
 * (achetés, ramassés, reçus) : ceux d'`apres` qui n'étaient pas dans `avant`.
 */
export function marquerLaProvenance<T extends { id: string }>(avant: readonly { id: string }[], apres: readonly T[], ou: { locationId: string; siteId?: string | null; jour: number }): (T & { taken_from?: ProvenanceDObjet })[] {
  const deja = new Set(avant.map((i) => i.id));
  return apres.map((i) => (deja.has(i.id) ? i : { ...i, taken_from: { location_id: ou.locationId, ...(ou.siteId ? { site_id: ou.siteId } : {}), day: ou.jour } }));
}

const norme = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Le lieu (page) que la phrase nomme, par son nom ou un alias ; le plus long nom l'emporte. */
export function lieuNomme<T extends { id: string; name: string; aliases?: readonly string[] }>(texte: string, lieux: readonly T[]): T | null {
  const t = ` ${norme(texte).replace(/[^a-z0-9' ]+/g, " ")} `;
  let meilleur: { lieu: T; long: number } | null = null;
  for (const l of lieux) {
    for (const nom of [l.name, ...(l.aliases ?? [])]) {
      const n = norme(nom).replace(/[^a-z0-9' ]+/g, " ").trim();
      if (n.length < 3) continue;
      // Le nom entier, ou sans son article élidé (« l'Astral » → « astral »).
      const formes = [n, n.replace(/^(l'|le |la |les )/, "")];
      if (formes.some((f) => f.length >= 3 && (t.includes(` ${f} `) || t.includes(`'${f} `))) && (!meilleur || n.length > meilleur.long)) meilleur = { lieu: l, long: n.length };
    }
  }
  return meilleur?.lieu ?? null;
}

/** V4-196 — la phrase qui apprend la séquence d'un cercle permanent (Cercle de téléportation). */
export function veutApprendreLeCercle(texte: string): boolean {
  const t = norme(texte);
  return /\b(memorise|memoriser|apprends|apprendre|recopie|recopier|note|noter|etudie|etudier|retiens|retenir)\b/.test(t) && /\b(cercle|runes?|sequence|symboles?|sigils?)\b/.test(t);
}

/** Un cercle permanent dont un lanceur connaît la séquence : une ville de la carte (`siteId`), une page (`locationId`), ou les deux. */
export interface CercleConnu {
  siteId?: string;
  locationId?: string;
  nom: string;
}

export const CERCLES_CONNUS_MAX = 40;

/** V4-196 — ajoute un cercle aux séquences que connaît ce lanceur (sans doublon). */
export function apprendreLeCercle(connus: Readonly<Record<string, CercleConnu[]>> | undefined, qui: string, cercle: CercleConnu): Record<string, CercleConnu[]> {
  const siens = connus?.[qui] ?? [];
  const meme = (c: CercleConnu) => (cercle.siteId !== undefined && c.siteId === cercle.siteId) || (cercle.locationId !== undefined && c.locationId === cercle.locationId);
  if (siens.some(meme)) return { ...(connus ?? {}) };
  return { ...(connus ?? {}), [qui]: [...siens, cercle].slice(-CERCLES_CONNUS_MAX) };
}

/**
 * V4-196 — une ville de la carte a-t-elle un cercle de téléportation
 * permanent ? SRD 5.2.1 : « de nombreux temples et guildes importants en
 * disposent ». Le moteur le tire des agrégats (CLAUDE.md, le cap du solo) :
 * toute capitale, et toute ville réputée qui a un temple ; une page de lieu
 * peut aussi en porter un par ses « Particularités du lieu » (`place_traits`).
 */
export function villeACercle(settlement: { zone: string; wealth: string; townFeatures?: { temple?: boolean } }): boolean {
  if (settlement.zone === "capitale") return true;
  return settlement.zone === "ville" && settlement.wealth === "reputee" && settlement.townFeatures?.temple === true;
}

/** SRD 5.2.1 : « la première fois que vous acquérez la faculté de lancer ce sort, vous apprenez la séquence de runes de deux destinations ». */
export const CERCLES_DE_DEPART = 2;

/**
 * V4-196 — les deux séquences de départ, choisies par le moteur qui tient le
 * rôle du MJ : les deux villes à cercle les plus proches par les routes, hors
 * celle où l'on est (son cercle s'apprend en l'étudiant).
 */
export function cerclesDeDepart(p: { sites: readonly { id: string; name: string; settlement: Parameters<typeof villeACercle>[0] }[]; liens: readonly { a: string; b: string; distanceKm: number }[]; depart: string | null }): { siteId: string; nom: string }[] {
  const avecCercle = p.sites.filter((s) => villeACercle(s.settlement) && s.id !== p.depart);
  const d = p.depart ? distancesParLesRoutes(p.liens, p.depart) : new Map<string, number>();
  return avecCercle
    .map((s) => ({ siteId: s.id, nom: s.name, km: d.get(s.id) ?? Infinity }))
    .sort((a, b) => a.km - b.km || a.nom.localeCompare(b.nom))
    .slice(0, CERCLES_DE_DEPART)
    .map(({ siteId, nom }) => ({ siteId, nom }));
}

/**
 * V4-196 (Voie végétale) — un lieu offre-t-il une grande plante où ressortir ?
 * Toute ville a des arbres, sauf dans les biomes où rien de grand ne pousse.
 */
export const BIOMES_SANS_GRANDE_PLANTE = ["glacier", "tundra", "hot_desert", "cold_desert", "marine"] as const;
export function lieuAPlantes(biome: string): boolean {
  return !(BIOMES_SANS_GRANDE_PLANTE as readonly string[]).includes(biome);
}

/** V4-196 — la distance par les routes de la carte depuis un site (Dijkstra sur les liens) : la carte abstraite n'a pas de coordonnées. */
export function distancesParLesRoutes(liens: readonly { a: string; b: string; distanceKm: number }[], depart: string): Map<string, number> {
  const voisins = new Map<string, { vers: string; km: number }[]>();
  for (const l of liens) {
    voisins.set(l.a, [...(voisins.get(l.a) ?? []), { vers: l.b, km: l.distanceKm }]);
    voisins.set(l.b, [...(voisins.get(l.b) ?? []), { vers: l.a, km: l.distanceKm }]);
  }
  const d = new Map<string, number>([[depart, 0]]);
  const fait = new Set<string>();
  for (;;) {
    let courant: string | null = null;
    for (const [k, v] of d) if (!fait.has(k) && (courant === null || v < d.get(courant)!)) courant = k;
    if (courant === null) return d;
    fait.add(courant);
    for (const v of voisins.get(courant) ?? []) {
      const nd = d.get(courant)! + v.km;
      if (nd < (d.get(v.vers) ?? Infinity)) d.set(v.vers, nd);
    }
  }
}

export const DIRECTIONS_FR = ["est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest", "nord", "nord-est"] as const;

export interface EtapeDeTeleportation {
  d100: number;
  issue: IssueDeTeleportation;
  /** Incident : les 3d10 dégâts de force de chaque voyageur. */
  degats?: number;
}

export interface TeleportationResolue {
  etapes: EtapeDeTeleportation[];
  /** L'issue finale (jamais `mishap` : on relance après chaque incident). */
  issue: Exclude<IssueDeTeleportation, "mishap">;
  /** Déviation : la distance (km) et la direction depuis la destination. */
  deviation?: { km: number; direction: (typeof DIRECTIONS_FR)[number]; angle: number };
  /** Les dégâts de force totaux qu'a subis chaque voyageur. */
  degats: number;
}

/** Plus d'incidents que cela ne se relancent pas (une table qui tournerait sans fin) : le voyage aboutit sur place. */
export const INCIDENTS_MAX = 10;

const de = (rng: Rng, faces: number) => rng.nextInt(faces) + 1;

/** Joue la table : d100, incidents (3d10 chacun) relancés, puis la déviation (2d12 × 1,5 km, direction au d8). */
export function resoudreTeleportation(familiarite: Familiarite, rng: Rng): TeleportationResolue {
  const etapes: EtapeDeTeleportation[] = [];
  let degats = 0;
  for (let k = 0; k <= INCIDENTS_MAX; k++) {
    const d100 = de(rng, 100);
    const issue = k === INCIDENTS_MAX ? "on_target" : issueDeTeleportation(familiarite, d100);
    if (issue === "mishap") {
      const coup = de(rng, 10) + de(rng, 10) + de(rng, 10);
      degats += coup;
      etapes.push({ d100, issue, degats: coup });
      continue;
    }
    etapes.push({ d100, issue });
    if (issue === "off_target") {
      const km = (de(rng, 12) + de(rng, 12)) * 1.5;
      const d8 = de(rng, 8);
      return { etapes, issue, degats, deviation: { km, direction: DIRECTIONS_FR[d8 - 1]!, angle: (d8 - 1) * 45 } };
    }
    return { etapes, issue, degats };
  }
  return { etapes, issue: "on_target", degats };
}

/** Un point de la carte, en kilomètres (est positif, sud positif : le repère de la carte). */
export interface PointKm {
  x: number;
  y: number;
}

/** Le point d'arrivée d'une déviation : `km` depuis la destination ; l'angle 0 est l'est, 90 le sud (sens de la carte). */
export function pointDeDeviation(destination: PointKm, deviation: { km: number; angle: number }): PointKm {
  const r = (deviation.angle * Math.PI) / 180;
  return { x: destination.x + Math.cos(r) * deviation.km, y: destination.y + Math.sin(r) * deviation.km };
}

/** Le lieu le plus proche d'un point (déviation), ou le plus proche de la destination parmi ceux qui lui ressemblent (zone comparable). */
export function lieuLePlusProche<T extends { id: string; km: PointKm }>(lieux: readonly T[], point: PointKm, exclure?: string): T | null {
  let meilleur: T | null = null;
  let d = Infinity;
  for (const l of lieux) {
    if (l.id === exclure) continue;
    const dl = Math.hypot(l.km.x - point.x, l.km.y - point.y);
    if (dl < d) {
      d = dl;
      meilleur = l;
    }
  }
  return meilleur;
}

/** Le fait du voyage, pour le récit. */
export function phraseDeTeleportation(r: TeleportationResolue, p: { sort: string; destination: string; arrivee: string; voyageurs: number }): string[] {
  const faits: string[] = [];
  for (const e of r.etapes) {
    if (e.issue === "mishap") faits.push(`${p.sort} : d100 ${e.d100}, incident ; la magie se dérobe et chaque voyageur subit ${e.degats} dégâts de force.`);
  }
  const fin = r.etapes[r.etapes.length - 1]!;
  if (r.issue === "on_target") faits.push(`${p.sort} : d100 ${fin.d100}, sur place ; ${p.voyageurs > 1 ? "le groupe arrive" : "le personnage arrive"} à ${p.arrivee}.`);
  if (r.issue === "similar_area") faits.push(`${p.sort} : d100 ${fin.d100}, zone comparable ; au lieu de ${p.destination}, l'arrivée se fait à ${p.arrivee}, qui lui ressemble.`);
  if (r.issue === "off_target" && r.deviation) {
    const vers = /^[eo]/.test(r.deviation.direction) ? `à l'${r.deviation.direction}` : `au ${r.deviation.direction}`;
    faits.push(`${p.sort} : d100 ${fin.d100}, déviation ; l'arrivée se fait à ${r.deviation.km} km ${vers} de ${p.destination}, près de ${p.arrivee}.`);
  }
  return faits;
}
