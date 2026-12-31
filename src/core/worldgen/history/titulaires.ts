import { SeededRng } from "../../dice/rng";
import type { Langue } from "../langue";
import { ageAdulte, facteurDeVie, VIE_DE_REFERENCE, type EspeceDePeuple } from "../longevite";
import { GENERATION_DU_COMMANDEMENT, graineDuSiege, MEMOIRE_D_UNE_DEFAITE, polesDe, type Acces, type Decideur, type GenreDeSiege, type SiegeTenu } from "../sieges";
import { houseIdOf, warLosers, type Lineages } from "./lineages";
import { givenName, houseName } from "./noms";
import type { SimEvent } from "./sim/journal";

/**
 * V4-362 (spec §33.3, §33.4) — qui tient un siège l'année d'un fait, d'après
 * le journal déjà écrit. Rien n'est tiré dans la simulation : les règnes, les
 * défaites et les unions y sont lus, le reste sort de la graine du siège.
 * Module PUR.
 */

interface Regne {
  rang: number;
  prise: number;
  /** L'année où il finit ; `null` : il dure au présent, ou son royaume est tombé avant. */
  fin: number | null;
}

export interface Titulaire {
  siege: SiegeTenu;
  /** `null` : le nom se tire dans la langue du peuple. */
  nom: string | null;
  maison: { id: string; name: string } | null;
  naissance: number;
  /** L'année de sa mort ; `null` : en vie au présent. */
  mort: number | null;
}

export interface MondeDesTitulaires {
  seed: number;
  presentYear: number;
  lineages: Lineages;
  langues?: ReadonlyMap<string, Langue>;
  especes?: ReadonlyMap<string, EspeceDePeuple>;
  /** Les mœurs d'une ville (de −1 à 1) vers cette année-là. */
  moeursDe: (siteId: string | null, annee: number) => readonly number[];
}

export interface Titulaires {
  /** Qui règne sur cet État cette année-là ; `null` avant sa naissance. */
  trone(stateId: string, annee: number, ville: string | null, cultureId: string | null): Titulaire | null;
  /** Qui mène son armée : qui règne, si cette personne penche vers la force ; sinon qui commande pour elle. */
  armee(stateId: string, annee: number, ville: string | null, cultureId: string | null): Titulaire | null;
  /** La personne à l'origine d'une foi ou d'une bande. */
  origine(genre: "faith" | "band", id: string, annee: number, ville: string | null, cultureId: string | null): Titulaire;
  /** V4-268 — la personne que la simulation a fait décider, telle que le journal la nomme ; `null` : son siège n'a pas de règne au journal. */
  nommee(par: Decideur, annee: number, ville: string | null, cultureId: string | null): Titulaire | null;
}

/** L'âge à la prise du siège : adulte, et assez jeune pour vivre jusqu'au dernier fait connu de sa vie. `graine` : celle du siège. */
export function vieDuTitulaire(rng: SeededRng, espece: EspeceDePeuple | undefined, prise: number, jusqua: number, [jeune, vieux]: readonly [number, number]): { naissance: number; mortNaturelle: number } {
  const f = facteurDeVie(espece);
  const adulte = espece?.adult ?? ageAdulte(VIE_DE_REFERENCE);
  const age = Math.round((jeune + rng.nextInt(vieux - jeune + 1)) * f);
  const plafond = Math.floor(85 * f) - (jusqua - prise);
  const naissance = prise - Math.max(adulte, Math.min(age, plafond));
  return { naissance, mortNaturelle: Math.max(jusqua, naissance + Math.round((58 + rng.nextInt(25)) * f)) };
}
/** L'âge où l'on prend un siège, avant la longévité du peuple. */
export const AGES_DE_PRISE = { throne: [20, 45], command: [30, 50], house: [25, 50] } as const;

export function titulairesDuJournal(journal: readonly SimEvent[], monde: MondeDesTitulaires): Titulaires {
  const debuts = new Map<string, number>();
  const fins = new Map<string, number[]>();
  const chutes = new Map<string, number>();
  const defaites = new Map<string, number[]>();
  const unions = new Map<string, { annee: number; etat: string }[]>();
  const ajouter = <T>(m: Map<string, T[]>, k: string, v: T) => void m.set(k, [...(m.get(k) ?? []), v]);
  let premiere = Infinity;
  for (const e of journal) {
    premiere = Math.min(premiere, e.year);
    if (e.kind === "state_birth") debuts.set(e.stateId, e.year);
    else if (e.kind === "founding" && e.isStateFounding && e.stateId !== null) debuts.set(e.stateId, Math.max(e.year, debuts.get(e.stateId) ?? e.year));
    else if (e.kind === "ruler_death") ajouter(fins, e.stateId, e.year);
    else if (e.kind === "state_fall") chutes.set(e.stateId, e.year);
    else if (e.kind === "war_end") for (const s of warLosers(e)) ajouter(defaites, s, e.year);
    else if (e.kind === "succession" && e.outcome === "marriage" && e.otherStateId !== null) {
      ajouter(unions, e.stateId, { annee: e.year, etat: e.otherStateId });
      ajouter(unions, e.otherStateId, { annee: e.year, etat: e.stateId });
    }
  }
  for (const f of fins.values()) f.sort((a, b) => a - b);

  const debutDe = (stateId: string) => debuts.get(stateId) ?? Math.min(premiere, monde.presentYear);
  const regneDe = (stateId: string, annee: number): Regne | null => {
    let prise = debutDe(stateId);
    if (annee < prise) return null;
    const siennes = (fins.get(stateId) ?? []).filter((f) => f >= prise);
    for (const [k, fin] of siennes.entries()) {
      if (annee <= fin) return { rang: k + 1, prise, fin };
      prise = fin;
    }
    return { rang: siennes.length + 1, prise, fin: null };
  };
  const derniereDefaite = (stateId: string, annee: number) => (defaites.get(stateId) ?? []).filter((y) => y <= annee && y >= annee - MEMOIRE_D_UNE_DEFAITE).at(-1) ?? null;

  const vieDe = (rng: SeededRng, cultureId: string | null, prise: number, jusqua: number, ages: readonly [number, number]) =>
    vieDuTitulaire(rng, cultureId === null ? undefined : monde.especes?.get(cultureId), prise, jusqua, ages);
  const auPresent = (mort: number) => (mort >= monde.presentYear ? null : mort);
  const siege = (genre: GenreDeSiege, id: string, rang: number, prise: number, acces: Acces, ville: string | null, defaite: number | null, union: SiegeTenu["union"]): SiegeTenu => ({
    genre,
    id,
    rang,
    prise,
    acces,
    defaite,
    union,
    poles: polesDe(graineDuSiege(monde.seed, genre, id, rang), monde.moeursDe(ville, prise)),
  });

  const trone: Titulaires["trone"] = (stateId, annee, ville, cultureId) => {
    const r = regneDe(stateId, annee);
    if (r === null) return null;
    const rng = new SeededRng(graineDuSiege(monde.seed, "throne", stateId, r.rang));
    const connu = monde.lineages.rulers.find((x) => x.stateId === stateId && x.startYear === r.prise && (x.endYear === null || x.endYear >= annee));
    const prises = monde.lineages.events.filter((e) => e.year === r.prise && "stateId" in e && e.stateId === stateId);
    const acces: Acces = r.rang === 1 ? "founding" : prises.some((e) => e.kind === "usurpation") ? "usurpation" : prises.some((e) => e.kind === "accession") ? "election" : "succession";
    const chute = chutes.get(stateId);
    const { naissance, mortNaturelle } = vieDe(rng, cultureId, r.prise, r.fin ?? Math.min(chute ?? monde.presentYear, monde.presentYear), AGES_DE_PRISE.throne);
    const maison = connu ? monde.lineages.houses.find((h) => h.id === connu.houseId) : undefined;
    const tiree = houseName(rng, cultureId === null ? null : monde.langues?.get(cultureId));
    return {
      siege: siege("throne", stateId, r.rang, r.prise, acces, ville, derniereDefaite(stateId, r.prise), (unions.get(stateId) ?? []).find((u) => u.annee >= r.prise && u.annee <= (r.fin ?? Infinity)) ?? null),
      nom: connu?.name ?? null,
      maison: maison ? { id: maison.id, name: maison.name } : { id: houseIdOf(tiree), name: tiree },
      naissance,
      // Un règne fini finit avec sa vie ; un règne qui dure, avec une personne vivante ; un royaume tombé laisse vieillir la sienne.
      mort: r.fin !== null ? auPresent(r.fin) : chute === undefined ? null : auPresent(mortNaturelle),
    };
  };

  const commandement = (stateId: string, rang: number, ville: string | null, cultureId: string | null): Titulaire => {
    const debut = debutDe(stateId);
    const prise = debut + rang * GENERATION_DU_COMMANDEMENT;
    const { naissance, mortNaturelle } = vieDe(new SeededRng(graineDuSiege(monde.seed, "command", stateId, rang)), cultureId, prise, Math.min(prise + GENERATION_DU_COMMANDEMENT, monde.presentYear), AGES_DE_PRISE.command);
    return { siege: siege("command", stateId, rang, prise, "succession", ville, derniereDefaite(stateId, prise), null), nom: null, maison: null, naissance, mort: auPresent(mortNaturelle) };
  };
  const origine: Titulaires["origine"] = (genre, id, annee, ville, cultureId) => {
    const { naissance, mortNaturelle } = vieDe(new SeededRng(graineDuSiege(monde.seed, genre, id, 0)), cultureId, annee, annee, [22, 50]);
    return { siege: siege(genre, id, 0, annee, "founding", ville, null, null), nom: null, maison: null, naissance, mort: auPresent(mortNaturelle) };
  };

  return {
    trone,
    armee(stateId, annee, ville, cultureId) {
      const regne = trone(stateId, annee, ville, cultureId);
      if (regne === null || regne.siege.poles[0]! > 0) return regne;
      return commandement(stateId, Math.floor((annee - debutDe(stateId)) / GENERATION_DU_COMMANDEMENT), ville, cultureId);
    },
    origine,
    nommee(par, annee, ville, cultureId) {
      // L'année d'une succession a deux règnes : le journal dit lequel.
      const regnant = par.genre === "throne" ? ([annee, annee + 1].map((y) => trone(par.id, y, ville, cultureId)).find((x) => x?.siege.rang === par.rang) ?? null) : null;
      const t = par.genre === "throne" ? regnant : par.genre === "command" ? commandement(par.id, par.rang, ville, cultureId) : par.genre === "faith" ? origine("faith", par.id, annee, ville, cultureId) : null;
      // Le rang du journal fait foi : un autre rang serait une autre personne.
      if (t === null || t.siege.rang !== par.rang) return null;
      return { ...t, siege: { ...t.siege, poles: [...par.poles], defaite: par.defaite ?? t.siege.defaite } };
    },
  };
}

/** Un prénom de titulaire quand personne ne le connaît : toujours le même pour ce siège et ce rang. */
export const prenomDuTitulaire = (graineDuMonde: number, s: Pick<SiegeTenu, "genre" | "id" | "rang">, langue: Langue | null | undefined): string => givenName(new SeededRng(graineDuSiege(graineDuMonde, s.genre, `${s.id}:nom`, s.rang)), langue);
