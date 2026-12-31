import { SeededRng } from "../../dice/rng";
import type { Langue } from "../langue";
import { ageAdulte, facteurDeVie, VIE_DE_REFERENCE, type EspeceDePeuple } from "../longevite";
import { deriveSeed } from "../seed";
import { givenName, houseIdOf, houseName, warLosers, type Lineages } from "./lineages";
import { graineDeBande, nomDuChef } from "./sim/chefs";
import { idOf, type SimEvent } from "./sim/journal";
import { prenomDuTitulaire, titulairesDuJournal, type Titulaire } from "./titulaires";
import type { Raison, SiegeTenu } from "../sieges";
import { ROLES_DU_RESUME, type ResumeFigure } from "../../schemas/blocks/historySummary";

/**
 * V3.2-200 — Les figures de l'histoire (spec §5.7, lignes directrices de
 * Fable) : au-delà des souverains (V3.2-146), un événement qui en appelle une
 * fait naître une figure — le général d'une victoire nette, le chef d'une
 * révolte, le fondateur d'un État, le héros d'un fléau, la personne qui mène
 * un exode.
 *
 * **Après coup, pas dans le pas** : les figures se tirent du journal déjà
 * écrit, avec une graine par événement (`history:figures`, identifiant de
 * l'événement). Elles ne changent aucun tirage des couches ni le sort d'une
 * bataille, et on peut régler leur nombre sans toucher à l'histoire.
 *
 * Une vie en quatre dates au plus : naissance, l'événement, parfois un second
 * événement du même État dans les vingt ans (une carrière), la mort.
 *
 * Module PUR et déterministe : même journal, même monde, mêmes figures.
 */

/** Les rôles, dans l'ordre du résumé compact. */
export const ROLES_DE_FIGURE = ROLES_DU_RESUME;
export type RoleDeFigure = (typeof ROLES_DE_FIGURE)[number];

/** Le genre se tire à part du rôle : aucun rôle n'est réservé à un genre (écriture inclusive du projet). */
export const GENRES_DE_FIGURE = ["f", "m", "n"] as const;
export type GenreDeFigure = (typeof GENRES_DE_FIGURE)[number];

export interface Figure {
  /** `figure:` puis l'identifiant de l'événement qui l'a fait naître. */
  id: string;
  name: string;
  genre: GenreDeFigure;
  role: RoleDeFigure;
  cultureId: string | null;
  /** La maison, quand la figure en fonde une ou appartient à la maison fondatrice de son État. */
  houseId: string | null;
  houseName: string | null;
  /** L'État qu'elle a servi (ou fondé) ; personne pour un héros d'un fléau ou un exode. */
  stateId: string | null;
  /** Sa ville : celle de son événement ; au présent, pour une figure vivante, une ville de la carte. */
  siteId: string | null;
  birthYear: number;
  /** `null` : vivante au présent. */
  deathYear: number | null;
  /** Les événements de sa vie (`idOf`), un ou deux, dans l'ordre. */
  events: string[];
  /** L'importance de son plus grand événement, plus 1 par événement de plus (le tamis). */
  importance: number;
  /** V4-362 — le siège qu'elle tenait, au réglage `personnes` « mobiles » ; absent : une figure tirée après coup, sans siège. */
  siege?: SiegeTenu;
  /** V4-268 — la vraie raison de ses faits, quand la simulation l'a fait décider : `[événement, raison]`. Pour le MJ seul. */
  raisons?: [string, Raison][];
}

/** Ce que les figures lisent du monde, sans rien d'autre de la simulation. */
export interface MondeDesFigures {
  seed: number;
  presentYear: number;
  /** Villes de la carte (`b-…`) et emplacements hors carte (`h-…`, avec la ville de la carte la plus proche). */
  sites: ReadonlyArray<{ id: string; name: string; cultureId: string | null; regionId?: string; nearestMapSiteId?: string; mapSite: boolean; notable?: boolean }>;
  /** Tous les États de l'histoire : `capitals` en `[année, ville]`, dans l'ordre ; `onMap` : un État de la carte, vivant au présent. */
  states: ReadonlyArray<{ id: string; cultureId: string | null; capitals: ReadonlyArray<readonly [number, string]>; onMap: boolean }>;
  lineages: Lineages;
  /** V4-37 — la langue de chaque peuple, d'où sortent les noms. */
  langues?: ReadonlyMap<string, Langue>;
  /** V4-41 — l'espèce de chaque peuple qui en a une. */
  especes?: ReadonlyMap<string, EspeceDePeuple>;
  /** V4-362 — les mœurs d'une ville vers une année ; présent, un fait qui a un siège appelle qui le tenait. */
  moeursDe?: (siteId: string | null, annee: number) => readonly number[];
}

/** Un exode fait naître la personne qui le mène dès tant de partants. */
export const EXODE_MENE = 5_000;
/** Un fléau (épidémie, famine, séisme) a son héros dès cette importance. */
export const FLEAU_HEROIQUE = 6;
/** V4-216 — le chef d'une bande compte dès qu'elle a réuni tant de gens. */
export const BANDE_NOTABLE = 100;
/** Le tamis : au plus une figure pour tant d'entrées de frise. */
export const ENTREES_PAR_FIGURE = 10;
/** Le tamis : la part des places qu'un rôle peut prendre tant que d'autres rôles attendent. */
export const PART_MAX_D_UN_ROLE = 0.4;
/** Le tamis : la part des places réservée aux figures vivantes au présent. */
export const PART_DES_VIVANTES = 0.2;
/** Une carrière : le second événement vient au plus tant d'années après le premier. */
const CARRIERE_ANS = 20;
/** Une figure ne reprend pas un second événement au-delà de cet âge. */
const AGE_MAX_CARRIERE = 70;

interface Candidat {
  event: SimEvent;
  eventId: string;
  role: RoleDeFigure;
  stateId: string | null;
  siteId: string | null;
  cultureId: string | null;
  /** Une défaite ou un fléau : la figure y meurt une fois sur trois. */
  perilleux: boolean;
  /** La maison qu'elle porte, si elle en a une. */
  house: { id: string; name: string } | null;
  /** V4-216 — son nom, quand il se sait déjà ailleurs : le chef d'une bande que l'on croise sur la route. */
  nom?: string;
}

/** Les figures d'un journal, déjà tamisées : au plus une pour `ENTREES_PAR_FIGURE` entrées. */
export function figuresOf(journal: readonly SimEvent[], monde: MondeDesFigures, entrees = journal.length): Figure[] {
  const max = Math.floor(entrees / ENTREES_PAR_FIGURE);
  const parImportance = [...toutesLesFigures(journal, monde)].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
  // Aucun rôle ne prend plus de 40 % des places tant que d'autres attendent (comme les familles de la frise, spec §12.10).
  const parRole = Math.ceil(max * PART_MAX_D_UN_ROLE);
  const compte = new Map<RoleDeFigure, number>();
  const gardees: Figure[] = [];
  const attente: Figure[] = [];
  // Les figures vivantes au présent passent d'abord, jusqu'à un cinquième des places : ce sont les PNJ que le jeu peut rencontrer.
  const vivantes = parImportance.filter((f) => f.deathYear === null).slice(0, Math.floor(max * PART_DES_VIVANTES));
  const reservees = new Set(vivantes.map((f) => f.id));
  for (const f of [...vivantes, ...parImportance.filter((x) => !reservees.has(x.id))]) {
    if (gardees.length >= max) break;
    if ((compte.get(f.role) ?? 0) < parRole) {
      gardees.push(f);
      compte.set(f.role, (compte.get(f.role) ?? 0) + 1);
    } else attente.push(f);
  }
  gardees.push(...attente.slice(0, Math.max(0, max - gardees.length)));
  return gardees.sort((a, b) => a.birthYear - b.birthYear || a.id.localeCompare(b.id));
}

/** Toutes les figures que le journal appelle, avant le tamis. */
export function toutesLesFigures(journal: readonly SimEvent[], monde: MondeDesFigures): Figure[] {
  const site = new Map(monde.sites.map((s) => [s.id, s]));
  const etat = new Map(monde.states.map((s) => [s.id, s]));
  const cultureDe = (siteId: string | null | undefined) => (siteId ? (site.get(siteId)?.cultureId ?? null) : null);
  const capitaleEn = (stateId: string, annee: number): string | null => {
    const capitales = etat.get(stateId)?.capitals ?? [];
    let out: string | null = capitales[0]?.[1] ?? null;
    for (const [a, s] of capitales) if (a <= annee) out = s;
    return out;
  };
  const cultureDEtat = (stateId: string, annee: number) => cultureDe(capitaleEn(stateId, annee)) ?? etat.get(stateId)?.cultureId ?? null;
  const fondateurs = new Map(journal.filter((e) => e.kind === "founding").map((e) => [idOf(e), e.kind === "founding" ? e.siteId : ""]));
  const maisonFondatrice = (stateId: string, annee: number) => {
    const h = monde.lineages.houses.find((m) => m.stateId === stateId && m.foundedYear === annee);
    return h ? { id: h.id, name: h.name } : null;
  };

  const candidats: Candidat[] = [];
  const ajouter = (event: SimEvent, c: Omit<Candidat, "event" | "eventId">) => candidats.push({ event, eventId: idOf(event), ...c });

  // Index par État : les villes prises, les capitales perdues, les victoires (un journal de 2 000 ans compte des dizaines de milliers d'événements).
  const parEtat = <T extends SimEvent>(garder: (e: SimEvent) => e is T, cle: (e: T) => string) => {
    const out = new Map<string, T[]>();
    for (const e of journal) if (garder(e)) out.set(cle(e), [...(out.get(cle(e)) ?? []), e]);
    return out;
  };
  type Prise = Extract<SimEvent, { kind: "town_taken" }>;
  type Victoire = Extract<SimEvent, { kind: "war_end" }>;
  const prises = parEtat((e): e is Prise => e.kind === "town_taken", (e) => e.toStateId);
  const capitalesPerdues = parEtat((e): e is Extract<SimEvent, { kind: "capital_moved" }> => e.kind === "capital_moved", (e) => e.stateId);
  const vainqueurDe = (v: Victoire) => (v.winner === "attackers" ? v.attackers : v.defenders)[0] ?? "";
  const victoires = parEtat((e): e is Victoire => e.kind === "war_end" && e.winner !== null, vainqueurDe);
  // Les villes prises pendant une guerre gagnée appartiennent à la carrière de son général.
  const couverte = (e: Prise) => (victoires.get(e.toStateId) ?? []).some((v) => e.year >= v.warYear && e.year <= v.year);

  for (const event of journal) {
    switch (event.kind) {
      case "war_end": {
        if (event.winner === null) break;
        const vainqueur = (event.winner === "attackers" ? event.attackers : event.defenders)[0];
        if (vainqueur === undefined) break;
        const prise = (prises.get(vainqueur) ?? []).find((e) => e.year >= event.warYear && e.year <= event.year);
        const siteId = prise?.siteId ?? event.siteIds[0] ?? capitaleEn(vainqueur, event.year);
        ajouter(event, { role: "general", stateId: vainqueur, siteId, cultureId: cultureDEtat(vainqueur, event.year), perilleux: false, house: null });
        // Le général du vaincu, si la défaite lui a coûté sa capitale.
        const vaincu = warLosers(event)[0];
        const capitalePerdue = vaincu ? (capitalesPerdues.get(vaincu) ?? []).find((e) => e.year >= event.warYear && e.year <= event.year) : undefined;
        if (vaincu && capitalePerdue) {
          candidats.push({
            event,
            eventId: `${idOf(event)}:${vaincu}`,
            role: "general",
            stateId: vaincu,
            siteId: capitalePerdue.fromSiteId,
            cultureId: cultureDEtat(vaincu, event.warYear),
            perilleux: true,
            house: null,
          });
        }
        break;
      }
      case "town_taken":
        if (!couverte(event)) ajouter(event, { role: "general", stateId: event.toStateId, siteId: event.siteId, cultureId: cultureDEtat(event.toStateId, event.year), perilleux: false, house: null });
        break;
      case "state_birth": {
        const secession = event.fromStateId !== null;
        const maison = maisonFondatrice(event.stateId, event.year);
        ajouter(event, {
          role: secession ? "chef" : "fondateur",
          stateId: event.stateId,
          siteId: event.capitalSiteId,
          cultureId: cultureDe(event.capitalSiteId) ?? etat.get(event.stateId)?.cultureId ?? null,
          perilleux: false,
          // Le chef d'une sécession fonde la maison du nouvel État (en accord avec `lineages.ts` quand elle y est).
          house: maison ?? (secession ? { id: "", name: "" } : null),
        });
        break;
      }
      case "independence":
        ajouter(event, { role: "chef", stateId: null, siteId: event.siteId, cultureId: cultureDe(event.siteId), perilleux: false, house: null });
        break;
      case "uprising":
        ajouter(event, { role: "chef", stateId: event.toStateId, siteId: event.siteIds[0] ?? null, cultureId: cultureDe(event.siteIds[0]), perilleux: false, house: null });
        break;
      case "founding": {
        const notable = site.get(event.siteId)?.notable === true;
        if (!event.isStateFounding && !notable) break;
        const mere = event.cause && "because" in event.cause ? event.cause.because.map((id) => fondateurs.get(id)).find((s) => s) : undefined;
        ajouter(event, {
          role: "fondateur",
          stateId: event.stateId,
          siteId: event.siteId,
          cultureId: cultureDe(mere) ?? cultureDe(event.siteId),
          perilleux: false,
          house: event.isStateFounding && event.stateId ? maisonFondatrice(event.stateId, event.year) : null,
        });
        break;
      }
      case "epidemic":
      case "famine":
      case "earthquake": {
        if (event.importance < FLEAU_HEROIQUE) break;
        const ville = event.kind === "epidemic" ? event.originSiteId : (event.siteIds[0] ?? null);
        ajouter(event, { role: "heros", stateId: null, siteId: ville, cultureId: cultureDe(ville), perilleux: true, house: null });
        break;
      }
      case "exodus": {
        if (event.people <= EXODE_MENE) break;
        ajouter(event, { role: "guide", stateId: null, siteId: event.toSiteIds[0] ?? null, cultureId: cultureDeRegion(monde, event.regionId) ?? cultureDe(event.toSiteIds[0]), perilleux: false, house: null });
        break;
      }
      case "band": {
        // Une bande devenue seigneur a déjà sa figure : celle qui fonde l'État.
        if (event.size < BANDE_NOTABLE || event.end === "seigneur") break;
        const cultureId = cultureDe(event.siteId);
        ajouter(event, {
          role: "chef",
          stateId: null,
          siteId: event.siteId,
          cultureId,
          perilleux: event.end === "detruite" || event.end === "personnage",
          house: null,
          nom: nomDuChef(graineDeBande(monde.seed, event.year, event.bandId), 0, cultureId === null ? null : monde.langues?.get(cultureId)),
        });
        break;
      }
      // V4-52 : un malheur, un exil ou une cour qui change : quelqu'un a prêché ; ailleurs, c'est le pouvoir ou la guerre qui a tranché.
      case "schism": {
        if (event.motive !== "crise" && event.motive !== "exode" && event.motive !== "moeurs") break;
        const ville = event.siteIds[0] ?? null;
        ajouter(event, { role: "prophete", stateId: event.stateId, siteId: ville, cultureId: cultureDe(ville), perilleux: false, house: null });
        break;
      }
      default:
        break;
    }
  }

  candidats.sort((a, b) => a.event.year - b.event.year || a.eventId.localeCompare(b.eventId));
  const figures: Figure[] = [];
  const pris = new Set<string>();
  const titulaires = monde.moeursDe ? titulairesDuJournal(journal, { ...monde, moeursDe: monde.moeursDe }) : null;
  const parSiege = new Map<string, Figure>();
  for (const c of candidats) {
    const rng = new SeededRng(deriveSeed(monde.seed, "history:figures", c.eventId));
    const annee = c.event.year;
    // V4-362 : un fait qui a un siège est celui de qui le tenait ; un même règne ne fait qu'une figure, de deux faits au plus.
    const titulaire = titulaires && titulaireDuFait(c, titulaires);
    if (titulaire) {
      const { siege } = titulaire;
      const cle = `${siege.genre}:${siege.id}:${siege.rang}`;
      const deja = parSiege.get(cle);
      const par = c.perilleux ? undefined : c.event.cause?.par;
      const raison: [string, Raison] | null = par && par.genre === siege.genre && par.id === siege.id && par.rang === siege.rang ? [c.eventId, par.raisons[0]!] : null;
      if (deja) {
        if (deja.events.length === 1) {
          deja.events.push(c.eventId);
          if (raison) deja.raisons = [...(deja.raisons ?? []), raison];
        }
        deja.importance = Math.round(Math.max(deja.importance, c.event.importance + 1) * 100) / 100;
        continue;
      }
      const langue = c.cultureId === null ? null : monde.langues?.get(c.cultureId);
      const seul = c.nom ?? titulaire.nom ?? `${prenomDuTitulaire(monde.seed, siege, langue)} ${titulaire.maison?.name ?? prenomDu(rng, monde, c.cultureId)}`;
      let name = seul;
      for (let n = 2; pris.has(name); n++) name = `${seul} ${n}`;
      pris.add(name);
      const f: Figure = {
        id: `figure:${c.eventId}`,
        name,
        genre: genreDe(rng),
        role: c.role,
        cultureId: c.cultureId,
        houseId: titulaire.maison?.id ?? null,
        houseName: titulaire.maison?.name ?? null,
        stateId: c.stateId,
        siteId: c.siteId,
        birthYear: titulaire.naissance,
        // Un règne écourté l'année même du fait : la figure vit au moins jusqu'à lui.
        deathYear: titulaire.mort === null ? null : Math.max(titulaire.mort, annee),
        events: [c.eventId],
        importance: c.event.importance,
        siege,
        ...(raison ? { raisons: [raison] } : {}),
      };
      parSiege.set(cle, f);
      figures.push(f);
      continue;
    }
    const espece = c.cultureId === null ? undefined : monde.especes?.get(c.cultureId);
    const vie = facteurDeVie(espece);
    // Une carrière : une figure du même rôle et du même État, vivante, d'un seul événement, le reprend une fois sur trois.
    const reprise =
      c.stateId === null
        ? undefined
        : figures.find(
            (f) =>
              f.role === c.role &&
              f.stateId === c.stateId &&
              f.events.length === 1 &&
              annee - premiereAnnee(f) <= CARRIERE_ANS * vie &&
              annee - f.birthYear <= AGE_MAX_CARRIERE * vie &&
              (f.deathYear === null || f.deathYear > annee),
          );
    if (reprise && rng.nextInt(3) === 0) {
      reprise.events.push(c.eventId);
      reprise.importance = Math.round((reprise.importance + 1) * 100) / 100;
      reprise.importance = Math.max(reprise.importance, Math.round((c.event.importance + 1) * 100) / 100);
      continue;
    }
    // V4-41 : les âges d'une vie de référence, étirés à la longueur de celle de son espèce.
    const adulte = espece?.adult ?? ageAdulte(VIE_DE_REFERENCE);
    const birthYear = annee - Math.max(adulte, Math.round((25 + rng.nextInt(26)) * vie));
    const meurtALEvenement = c.perilleux && rng.nextInt(3) === 0;
    const mort = meurtALEvenement ? annee : Math.max(annee, birthYear + Math.round((55 + rng.nextInt(26)) * vie));
    const genre = genreDe(rng);
    const prenom = prenomDu(rng, monde, c.cultureId);
    let house = c.house;
    if (house !== null && house.id === "") {
      const name = houseName(rng, c.cultureId === null ? null : monde.langues?.get(c.cultureId));
      house = { id: houseIdOf(name), name };
    }
    const surname = house?.name ?? prenomDu(rng, monde, c.cultureId);
    let name = c.nom ?? `${prenom} ${surname}`;
    for (let n = 2; pris.has(name) && c.nom === undefined; n++) name = `${prenom} ${surname} ${n}`;
    pris.add(name);
    figures.push({
      id: `figure:${c.eventId}`,
      name,
      genre,
      role: c.role,
      cultureId: c.cultureId,
      houseId: house?.id ?? null,
      houseName: house?.name ?? null,
      stateId: c.stateId,
      siteId: c.siteId,
      birthYear,
      deathYear: mort >= monde.presentYear ? null : mort,
      events: [c.eventId],
      importance: c.event.importance,
    });
  }

  // Au présent, une figure vivante habite une ville de la carte : la capitale de son État s'il vit encore, sinon la ville de la carte la plus proche de la sienne.
  for (const f of figures) {
    if (f.deathYear !== null) continue;
    f.siteId = residenceAuPresent(f, monde, site, etat);
    // Sans ville de la carte où vivre, elle meurt la veille du présent, jamais avant son dernier événement.
    if (f.siteId === null) f.deathYear = Math.max(monde.presentYear - 1, derniereAnneeConnue(f));
  }
  return figures;
}

/** V4-362 — qui tenait le siège d'où vient ce fait ; `null` : le fait n'en a pas, ou c'est le vaincu qu'il montre. */
function titulaireDuFait(c: Candidat, t: ReturnType<typeof titulairesDuJournal>): Titulaire | null {
  const { event, stateId, siteId, cultureId } = c;
  const annee = event.year;
  // V4-268 : quand la simulation a fait décider quelqu'un, c'est cette personne, pas une autre tirée après coup.
  const par = c.perilleux ? undefined : event.cause?.par;
  if (par && (par.genre === "faith" || par.id === stateId)) {
    const nommee = t.nommee(par, event.kind === "war_end" ? event.warYear : annee, siteId, cultureId);
    // Une guerre peut survivre à qui l'a déclarée : sa victoire revient alors à qui la finit.
    if (nommee && (nommee.mort === null || nommee.mort >= annee)) return nommee;
  }
  if (event.kind === "band") return t.origine("band", event.bandId, annee, siteId, cultureId);
  if (event.kind === "schism") return t.origine("faith", event.religionId, annee, siteId, cultureId);
  if (stateId === null) return null;
  if (event.kind === "state_birth" || (event.kind === "founding" && event.isStateFounding)) return t.trone(stateId, annee, siteId, cultureId);
  if (event.kind === "war_end" || event.kind === "town_taken") return c.perilleux ? null : t.armee(stateId, annee, siteId, cultureId);
  return null;
}

function premiereAnnee(f: Figure): number {
  return Number(f.events[0]?.split(":")[1] ?? f.birthYear);
}

/** La dernière année de sa vie connue : celle de son dernier événement (l'identifiant porte l'année). */
function derniereAnneeConnue(f: Figure): number {
  return Math.max(f.birthYear, ...f.events.map((id) => Number(id.split(":")[1])));
}

function residenceAuPresent(
  f: Figure,
  monde: MondeDesFigures,
  site: ReadonlyMap<string, MondeDesFigures["sites"][number]>,
  etat: ReadonlyMap<string, MondeDesFigures["states"][number]>,
): string | null {
  const s = f.stateId ? etat.get(f.stateId) : undefined;
  if (s?.onMap) {
    const capitale = s.capitals.at(-1)?.[1];
    if (capitale && site.get(capitale)?.mapSite) return capitale;
  }
  const ici = f.siteId ? site.get(f.siteId) : undefined;
  if (ici?.mapSite) return ici.id;
  if (ici?.nearestMapSiteId && site.get(ici.nearestMapSiteId)?.mapSite) return ici.nearestMapSiteId;
  return null;
}

function genreDe(rng: SeededRng): GenreDeFigure {
  const n = rng.nextInt(20);
  return n < 9 ? "f" : n < 18 ? "m" : "n";
}

/** Le peuple le plus présent parmi les villes d'une région (l'ordre des identifiants départage). */
function cultureDeRegion(monde: MondeDesFigures, regionId: string): string | null {
  const compte = new Map<string, number>();
  for (const s of monde.sites) if (s.regionId === regionId && s.cultureId) compte.set(s.cultureId, (compte.get(s.cultureId) ?? 0) + 1);
  return [...compte].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}

/** V4-37 — un nom dans la langue de son peuple ; sans langue, les syllabes des souverains. */
function prenomDu(rng: SeededRng, monde: MondeDesFigures, cultureId: string | null): string {
  return givenName(rng, cultureId === null ? null : monde.langues?.get(cultureId));
}

/** Le monde des figures d'après le monde abstrait et les États de la simulation. */
export function mondeDesFigures(
  world: {
    seed: number;
    presentYear: number;
    sites: ReadonlyArray<{ id: string; name: string; cultureId: string | null; regionId?: string; notable?: boolean }>;
    freeSites?: ReadonlyArray<{ id: string; name: string; cultureId: string | null; regionId?: string; link: { siteId: string } }>;
    states: ReadonlyArray<{ id: string }>;
  },
  states: ReadonlyArray<{ id: string; cultureId: string | null; capitales: ReadonlyArray<readonly [number, string]>; passe: boolean }>,
  lineages: Lineages,
  langues?: ReadonlyMap<string, Langue>,
  especes?: ReadonlyMap<string, EspeceDePeuple>,
  moeursDe?: MondeDesFigures["moeursDe"],
): MondeDesFigures {
  const surLaCarte = new Set(world.states.map((s) => s.id));
  return {
    seed: world.seed,
    presentYear: world.presentYear,
    sites: [
      ...world.sites.map((s) => ({ id: s.id, name: s.name, cultureId: s.cultureId, ...(s.regionId ? { regionId: s.regionId } : {}), mapSite: true, notable: s.notable === true })),
      ...(world.freeSites ?? []).map((f) => ({ id: f.id, name: f.name, cultureId: f.cultureId, ...(f.regionId ? { regionId: f.regionId } : {}), nearestMapSiteId: f.link.siteId, mapSite: false })),
    ],
    states: states.map((s) => ({ id: s.id, cultureId: s.cultureId, capitals: s.capitales, onMap: !s.passe && surLaCarte.has(s.id) })),
    lineages,
    ...(langues ? { langues } : {}),
    ...(especes && especes.size > 0 ? { especes } : {}),
    ...(moeursDe ? { moeursDe } : {}),
  };
}

/** V3.2-200 — une figure en tuple compact, pour le résumé de l'histoire (`generated_world.history.figures`). */
export function figureEnResume(f: Figure): ResumeFigure {
  return [
    f.name,
    GENRES_DE_FIGURE.indexOf(f.genre),
    ROLES_DU_RESUME.indexOf(f.role),
    f.cultureId,
    f.houseId !== null && f.houseName !== null ? [f.houseId, f.houseName] : null,
    f.stateId,
    f.siteId,
    f.birthYear,
    f.deathYear,
    f.events,
    Math.round(f.importance * 100) / 100,
  ];
}
