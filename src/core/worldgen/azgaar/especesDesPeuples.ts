import { SeededRng } from "../../dice/rng";
import type { EspeceDePeuple } from "../longevite";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";

/**
 * L'espèce de chaque peuple d'un monde qui naît d'une carte (V4-41, V4-419) :
 * celle que dit sa langue, ou un tirage selon la présence voulue de chaque
 * espèce du jeu de règles, à graine fixe. Une longévité réglée au départ
 * entre dans l'espèce du peuple, jamais dans la fiche (règle 18). Module PUR.
 */

export interface PeupleDeCarte {
  id: string;
  name: string;
  parentId: string | null;
  /** Ses villes sur la carte, pour montrer les grands peuples d'abord. */
  villes: number;
  /** La clé de l'espèce que dit sa langue, `null` si elle n'en dit rien. */
  proposee: string | null;
}

/** L'espèce de référence : un monde sans autre choix est celui d'avant V4-41. */
export const ESPECE_ORDINAIRE = "human";

/** Le choix d'office : l'espèce que dit la langue, sinon l'espèce ordinaire. */
export function choixDOffice(peuples: readonly PeupleDeCarte[]): Record<string, string> {
  return Object.fromEntries(peuples.map((p) => [p.id, p.proposee ?? ESPECE_ORDINAIRE]));
}

/** V4-419 — la place d'une espèce dans un monde. `random` partout redonne le tirage de V4-41. */
export const PRESENCES = ["absent", "rare", "random", "common", "dominant"] as const;
export type Presence = (typeof PRESENCES)[number];
/** La présence de chaque espèce, par clé de fiche ; une espèce tue est « au hasard ». */
export type Presences = Readonly<Record<string, Presence>>;

/** La part des peuples restés de l'espèce ordinaire quand rien n'est réglé. */
const PART_ORDINAIRE = 0.35;
/** Le poids d'une espèce réglée, à côté d'une espèce « au hasard » qui vaut 1 (choix maison). */
const POIDS: Record<Exclude<Presence, "random">, number> = { absent: 0, rare: 0.2, common: 8, dominant: 30 };

const presenceDe = (presences: Presences, cle: string): Presence => presences[cle] ?? "random";

/** Un monde dont toutes les espèces sont absentes n'a personne : l'écran le refuse. */
export const quelquUnPeutNaitre = (cles: readonly string[], presences: Presences): boolean => cles.some((c) => presenceDe(presences, c) !== "absent");

/** Le poids de chaque espèce dans le tirage ; une espèce absente n'y est pas. */
function poidsDesEspeces(cles: readonly string[], presences: Presences): { cle: string; poids: number }[] {
  const autres = Math.max(1, cles.filter((c) => c !== ESPECE_ORDINAIRE).length);
  // L'espèce ordinaire, sans réglage, garde sa part d'avant : l'équivalent de plusieurs espèces à elle seule.
  const ordinaire = (PART_ORDINAIRE / (1 - PART_ORDINAIRE)) * autres;
  return cles.flatMap((cle) => {
    const p = presenceDe(presences, cle);
    const poids = p === "random" ? (cle === ESPECE_ORDINAIRE ? ordinaire : 1) : POIDS[p];
    return poids > 0 ? [{ cle, poids }] : [];
  });
}

/** Une espèce tirée pour chaque peuple, la même pour une même graine ; un peuple issu d'un autre garde son espèce. */
export function tirerLesEspeces(peuples: readonly PeupleDeCarte[], cles: readonly string[], graine: number, presences: Presences = {}): Record<string, string> {
  if (!quelquUnPeutNaitre(cles, presences)) return {};
  const parId = new Map(peuples.map((p) => [p.id, p]));
  const ancetre = (p: PeupleDeCarte): PeupleDeCarte => {
    const vus = new Set([p.id]);
    let a = p;
    for (;;) {
      const parent = a.parentId === null ? undefined : parId.get(a.parentId);
      if (!parent || vus.has(parent.id)) return a;
      vus.add(parent.id);
      a = parent;
    }
  };
  const autres = cles.filter((c) => c !== ESPECE_ORDINAIRE);
  const dAvant = cles.includes(ESPECE_ORDINAIRE) && cles.every((c) => presenceDe(presences, c) === "random");
  const poids = poidsDesEspeces(cles, presences);
  const total = poids.reduce((n, x) => n + x.poids, 0);
  return Object.fromEntries(peuples.map((p) => {
    const u = deriveSeed(graine, `espece:${ancetre(p).id}`);
    if (dAvant) return [p.id, autres.length === 0 || (u % 1_000) / 1_000 < PART_ORDINAIRE ? ESPECE_ORDINAIRE : autres[Math.floor(u / 1_000) % autres.length]!];
    let reste = (new SeededRng(u).nextInt(1_000_000) / 1_000_000) * total;
    return [p.id, (poids.find((x) => (reste -= x.poids) < 0) ?? poids.at(-1)!).cle];
  }));
}

/** V4-419 — « sans âge » : le plus long que l'histoire sache porter sans s'arrêter (mesuré, `specs/histoire-du-monde.md` §22). */
export const SANS_AGE = 10_000;
export const VIE_MINIMALE = 20;
/** Une vie écourtée n'avance jamais l'âge adulte au-dessous de celui-ci. */
const ADULTE_AU_PLUS_TOT = 18;

/** Les espèces, avec les longévités réglées pour ce monde. L'âge adulte de la fiche tient, sauf s'il dépassait la nouvelle vie. */
export function avecLesVies(especes: readonly EspeceDePeuple[], vies: Readonly<Record<string, number>>): EspeceDePeuple[] {
  return especes.map((e) => {
    const vie = vies[e.key];
    if (vie === undefined || vie === e.lifespan) return e;
    const lifespan = Math.min(SANS_AGE, Math.max(VIE_MINIMALE, Math.round(vie)));
    return { ...e, lifespan, adult: Math.min(e.adult, Math.max(Math.min(e.adult, ADULTE_AU_PLUS_TOT), Math.round(lifespan / 5))) };
  });
}

/**
 * Le choix devenu l'espèce de chaque peuple ; rien quand tout le monde est de
 * l'espèce ordinaire (le monde d'avant V4-41), sauf si sa longévité est réglée, ou si son jeu de règles lui donne une langue (V4-420).
 */
export function especesChoisies(choix: Readonly<Record<string, string>>, especes: readonly EspeceDePeuple[], vies: Readonly<Record<string, number>> = {}): Record<string, EspeceDePeuple> | undefined {
  const parCle = new Map(avecLesVies(especes, vies).map((e) => [e.key, e]));
  if (Object.values(choix).every((cle) => (cle === ESPECE_ORDINAIRE && vies[cle] === undefined && !parCle.get(cle)?.language) || !parCle.has(cle))) return undefined;
  return Object.fromEntries(Object.entries(choix).flatMap(([id, cle]) => {
    const e = parCle.get(cle);
    return e ? [[id, e]] : [];
  }));
}

/** Le monde dont chaque peuple a l'espèce choisie. */
export function avecLesEspeces(world: AbstractWorld, especes: Readonly<Record<string, EspeceDePeuple>> | undefined): AbstractWorld {
  if (!especes) return world;
  return { ...world, cultures: world.cultures.map((c) => (especes[c.id] ? { ...c, species: especes[c.id] } : c)) };
}
