import { SeededRng } from "../../dice/rng";
import type { GameDate } from "../../calendar/types";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import type { SuccessionRacontee } from "../../rules/annees";
import { deriveSeed } from "../seed";
import type { Langue } from "../langue";
import { facteurDeVie, regneMaximal, type EspeceDePeuple } from "../longevite";
import { givenName, houseIdOf, houseName } from "./lineages";
import { houseNameOfTitle, houseTitle } from "./timeline";

/**
 * V3.2-158 (ADR 0135) — L'histoire après le présent : pendant une absence,
 * les souverains meurent et d'autres leur succèdent, parfois d'une autre
 * maison (usurpation). La chronique d'avant reste figée (ADR 0109) : on ne
 * relance pas le simulateur, on relit la frise du monde, où il a écrit les
 * fins de règne, les maisons et les usurpations, puis on y ajoute les
 * avènements. Les frontières ne bougent pas : les conquêtes viendront avec
 * la couche 3 vers l'avant.
 *
 * Pur et déterministe : même frise, même graine, mêmes successions.
 */

export interface Regne {
  stateId: string;
  /** Le numéro du règne en cours, à la suite de ceux de la chronique. */
  ordinal: number;
  houseId: string;
  houseName: string;
  /** `null` : le nom du souverain en place au présent n'est pas écrit dans la frise. */
  name: string | null;
  /** V4-41 — l'année où le règne a commencé, quand la frise la dit : personne ne règne plus longtemps qu'il ne vit. */
  depuis?: number | null;
}

/** Une succession, avec ce qu'il faut pour écrire la frise et raconter. */
export interface Succession extends SuccessionRacontee {
  stateId: string;
  ordinal: number;
  houseId: string;
}

/** Un règne finit, en moyenne, une année sur tant (règnes de 5 à 40 ans dans la chronique). */
const FIN_DE_REGNE = 20;
/** Une succession sur tant tourne à l'usurpation, comme dans la chronique (`lineages.ts`). */
const USURPATION = 7;

/** Le titre d'un avènement d'après le présent ; `rulerNameOfTitle` y relit le nom. */
export function accessionTitle(name: string, stateName: string): string {
  return `Avènement de ${name} (${stateName})`;
}

export function rulerNameOfTitle(title: string): string | null {
  return /^Avènement de (.+) \([^()]*\)$/.exec(title)?.[1] ?? null;
}

/**
 * Le règne en cours de chaque État, relu dans la frise : le dernier
 * avènement écrit par une absence (`apres:succession:<État>:<n>:<maison>`)
 * s'il y en a un ; sinon le règne qui suit la dernière fin de règne de la
 * chronique, dans la maison de la dernière usurpation, ou à défaut la
 * maison la plus ancienne de l'État. Un État sans maison connue n'a pas de
 * règne : rien n'est inventé.
 */
export function regnesDeLaFrise(entries: readonly TimelineEntry[], etats: readonly { id: string; name: string }[]): Record<string, Regne> {
  const nomDeMaison = new Map<string, string>();
  const maisonsDeLEtat = new Map<string, { id: string; year: number }[]>();
  for (const e of entries) {
    const m = /^(?:history|apres):house:([^:]+):(.+)$/.exec(e.id);
    const nom = m ? houseNameOfTitle(e.title) : null;
    if (!m || !nom) continue;
    nomDeMaison.set(m[1]!, nom);
    maisonsDeLEtat.set(m[2]!, [...(maisonsDeLEtat.get(m[2]!) ?? []), { id: m[1]!, year: e.date.year }]);
  }

  const regnes: Record<string, Regne> = {};
  for (const etat of etats) {
    let finsDeRegne = 0;
    let depuis: number | null = null;
    let usurpation: { year: number; houseId: string } | null = null;
    let avenement: { ordinal: number; houseId: string; name: string | null } | null = null;
    for (const e of entries) {
      const fin = /^history:ruler_death:(.+):(\d+)$/.exec(e.id);
      if (fin && fin[1] === etat.id) {
        finsDeRegne = Math.max(finsDeRegne, Number(fin[2]));
        depuis = Math.max(depuis ?? e.date.year, e.date.year);
      }
      const u = /^(?:history|apres):usurpation:(-?\d+):(.+):([^:]+):([^:]+)$/.exec(e.id);
      if (u && u[2] === etat.id && (!usurpation || Number(u[1]) >= usurpation.year)) usurpation = { year: Number(u[1]), houseId: u[3]! };
      const a = /^apres:succession:(.+):(\d+):([^:]+)$/.exec(e.id);
      if (a && a[1] === etat.id && (!avenement || Number(a[2]) > avenement.ordinal)) {
        avenement = { ordinal: Number(a[2]), houseId: a[3]!, name: rulerNameOfTitle(e.title) };
        depuis = Math.max(depuis ?? e.date.year, e.date.year);
      }
    }
    const fondatrice = [...(maisonsDeLEtat.get(etat.id) ?? [])].sort((x, y) => x.year - y.year)[0]?.id ?? null;
    const houseId = avenement?.houseId ?? usurpation?.houseId ?? fondatrice;
    if (!houseId) continue;
    regnes[etat.id] = {
      stateId: etat.id,
      ordinal: avenement?.ordinal ?? finsDeRegne + 1,
      houseId,
      houseName: nomDeMaison.get(houseId) ?? houseId,
      name: avenement?.name ?? null,
      depuis,
    };
  }
  return regnes;
}

function annee(year: number): GameDate {
  return { year, month: null, day: null, precision: "year", end: null, label: null };
}

/**
 * Les successions pendant `mois` mois à partir de l'année `depuisAnnee` :
 * chaque État tire à sa propre graine, année après année, la fin du règne
 * en cours. Le successeur est de la même maison, ou d'une maison neuve
 * (usurpation, une fois sur sept). Rend les règnes à jour, les successions
 * dans l'ordre des années, et les entrées à ajouter à la frise : publiques,
 * car un changement de règne est une nouvelle que tout le monde apprend.
 */
export function successionsApres(p: {
  regnes: Readonly<Record<string, Regne>>;
  etats: readonly { id: string; name: string }[];
  depuisAnnee: number;
  mois: number;
  graine: number;
  depuisJour: number;
  /** Les noms de maison déjà pris dans le monde : une maison neuve n'en reprend aucun. */
  maisons: readonly string[];
  /** V4-37 — la langue du peuple de chaque État, pour nommer qui règne. */
  langues?: ReadonlyMap<string, Langue>;
  /** V4-41 — l'espèce du peuple de chaque État, qui dit combien de temps on y règne. */
  vies?: ReadonlyMap<string, EspeceDePeuple>;
}): { regnes: Record<string, Regne>; successions: Succession[]; entrees: TimelineEntry[] } {
  const regnes: Record<string, Regne> = { ...p.regnes };
  const successions: Succession[] = [];
  const entrees: TimelineEntry[] = [];
  const pris = new Set(p.maisons.map((m) => m.toLowerCase()));
  const visibility: TimelineEntry["visibility"] = { level: "public", scopeId: null };

  for (const etat of [...p.etats].sort((a, b) => a.id.localeCompare(b.id))) {
    let regne = regnes[etat.id];
    if (!regne) continue;
    const espece = p.vies?.get(etat.id);
    const finMoyenne = FIN_DE_REGNE * facteurDeVie(espece);
    // La frise ne garde pas toutes les fins de règne : un début trop ancien pour cette espèce en cache d'autres, et le règne se compte d'aujourd'hui.
    const connu = typeof regne.depuis === "number" && p.depuisAnnee - regne.depuis < regneMaximal(espece);
    if (!connu) regne = { ...regne, depuis: p.depuisAnnee };
    const rng = new SeededRng(deriveSeed(p.graine >>> 0, "absence-regnes", p.depuisJour, etat.id));
    for (let debut = 0; debut < p.mois; debut += 12) {
      const duree = Math.min(12, p.mois - debut);
      const chance = 1 - Math.pow(1 - 1 / finMoyenne, duree / 12);
      const tirage = rng.nextInt(1_000_000);
      const auBoutDeSaVie = p.depuisAnnee + Math.floor(debut / 12) - (regne.depuis ?? p.depuisAnnee) >= regneMaximal(espece);
      if (!auBoutDeSaVie && tirage >= chance * 1_000_000) continue;
      const year = p.depuisAnnee + Math.floor((debut + rng.nextInt(duree)) / 12);
      let houseId = regne.houseId;
      let nomMaison = regne.houseName;
      const usurpation = rng.nextInt(USURPATION) === 0;
      if (usurpation) {
        let nom = houseName(rng, p.langues?.get(etat.id));
        for (let n = 2; pris.has(nom.toLowerCase()); n++) nom = `${nom.replace(/ \d+$/, "")} ${n}`;
        pris.add(nom.toLowerCase());
        nomMaison = nom;
        houseId = houseIdOf(nom);
        entrees.push({ id: `apres:house:${houseId}:${etat.id}`, date: annee(year), kind: "founding", title: houseTitle(nom), summary: "", visibility, scope: "detail" });
      }
      const nouveau = `${givenName(rng, p.langues?.get(etat.id))} ${nomMaison}`;
      const ordinal = regne.ordinal + 1;
      const succession: Succession = {
        stateId: etat.id,
        ordinal,
        houseId,
        year,
        etat: etat.name,
        ancien: regne.name,
        nouveau,
        usurpation,
        maisonDechue: usurpation ? regne.houseName : null,
      };
      successions.push(succession);
      entrees.push({
        id: `apres:succession:${etat.id}:${ordinal}:${houseId}`,
        date: annee(year),
        kind: usurpation ? "betrayal" : "death",
        title: accessionTitle(nouveau, etat.name),
        summary: usurpation ? `La maison ${nomMaison} renverse la maison ${regne.houseName}.` : `Succède à ${regne.name ?? "son prédécesseur"}.`,
        visibility,
        scope: usurpation ? "major" : "notable",
      });
      regne = { stateId: etat.id, ordinal, houseId, houseName: nomMaison, name: nouveau, depuis: year };
      regnes[etat.id] = regne;
    }
  }
  successions.sort((a, b) => a.year - b.year || a.stateId.localeCompare(b.stateId));
  return { regnes, successions, entrees };
}
