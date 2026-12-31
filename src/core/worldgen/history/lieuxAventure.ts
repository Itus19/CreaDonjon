import type { MainDuMj } from "../../schemas/blocks/dungeon";
import { SeededRng } from "../../dice/rng";
import type { ResumeLieu } from "../../schemas/blocks/historySummary";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { idOf } from "./sim/journal";
import type { HistoryEvent } from "./simulate";

/**
 * V4-43 — Les lieux d'aventure naissent de l'histoire (spec
 * `histoire-du-monde.md` §19) : une ville morte, le tombeau d'un royaume
 * disparu, une forteresse tombée, le lazaret d'une épidémie, une mine que la
 * crise a fermée, le temple d'une religion quittée, un village vidé par un
 * fléau, le camp d'une révolte, l'antre d'une puissance (V4-42). Un ou deux par région, chacun né d'un fait
 * GARDÉ dans la frise : sa cause s'y lit toujours.
 *
 * Fonction pure, après la simulation (pas une couche du pas) : elle ne coûte
 * rien au pas annuel et ne change pas l'histoire. Graine par région : ajouter
 * une région ne change pas les lieux des autres. Le résumé ne garde que le
 * lieu et son fait ; son contenu se redéduit (`contenuDuLieu`).
 */
export const GENRES_DE_LIEU = ["ville_morte", "tombeau", "forteresse", "lazaret", "mine", "temple", "village", "camp", "antre"] as const;
export type GenreDeLieu = (typeof GENRES_DE_LIEU)[number];

/** Au plus tant de lieux par région. */
export const LIEUX_PAR_REGION = 2;
/** Une région sur tant (en pour cent) en reçoit deux quand ses faits le permettent. */
const CHANCE_D_UN_SECOND = 45;
/** La distance à la ville la plus proche, en km : une demi-journée de marche au plus. */
export const KM_MIN = 3;
export const KM_MAX = 18;
/** À partir de cette altitude, une ville a pu vivre d'une mine. */
export const ALTITUDE_D_UNE_MINE_M = 500;

export interface LieuDAventure {
  /** `lieu:` + son rang de genre + l'identifiant de sa ville ; pour une ville morte, son emplacement. Stable. */
  id: string;
  genre: GenreDeLieu;
  name: string;
  /** La ville de la carte d'où l'on y va, et la distance. */
  anchorSiteId: string;
  km: number;
  /** Le fait de la frise qui l'a vidé (`idOf`). */
  factId: string;
  year: number;
  /** Une ville morte : son emplacement (elle a peut-être déjà sa page de ruine). */
  ruinSiteId: string | null;
  /** L'État du fait (le royaume disparu, l'État qui a perdu la place), quand il y en a un. */
  stateId: string | null;
  /** V4-359 : ce que le MJ a fixé sur la page du lieu ; posé à la lecture, jamais gardé dans le résumé. */
  main?: MainDuMj;
}

type Ruine = readonly [siteId: string, name: string, pres: readonly [string, number] | null, ...reste: unknown[]];

export interface SourcesDesLieux {
  events: readonly HistoryEvent[];
  ruins: readonly Ruine[];
  /** Les royaumes disparus, leur nom et leur dernière capitale. */
  pastStates: ReadonlyArray<{ id: string; name: string; endYear: number | null; capitals: ReadonlyArray<{ siteId: string }> }>;
}

interface Candidat {
  genre: GenreDeLieu;
  anchorSiteId: string;
  event: HistoryEvent;
  km: number | null;
  ruinSiteId: string | null;
  ruinName: string | null;
  stateId: string | null;
  /** Le nom du royaume ou de la religion que le nom du lieu cite. */
  cite: string | null;
}

/** « du Royaume de… », « de la Marche de… », « d'Ostral », « du Gué », « des Trois-Ponts ». */
export function deNom(name: string): string {
  if (/^(Royaume|Duché|Comté|Rite|Culte|Clan) /.test(name)) return `du ${name}`;
  if (/^(Cité|Marche|République|Principauté) /.test(name)) return `de la ${name}`;
  if (/^(Empire|Église|Ordre|Union) /.test(name)) return `de l'${name}`;
  if (/^Le /.test(name)) return `du ${name.slice(3)}`;
  if (/^Les /.test(name)) return `des ${name.slice(4)}`;
  return /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

const NOMS: Readonly<Record<GenreDeLieu, readonly string[]>> = {
  ville_morte: [""],
  tombeau: ["Tombeau royal", "Nécropole", "Crypte royale"],
  forteresse: ["Fort en ruine", "Tour brisée", "Vieux donjon"],
  lazaret: ["Lazaret", "Vieux lazaret", "Charnier"],
  mine: ["Mine perdue", "Vieille mine", "Mine noyée"],
  temple: ["Temple oublié", "Sanctuaire désert", "Vieux temple"],
  village: ["Village mort", "Hameau désert", "Vieux bourg"],
  camp: ["Camp des révoltes", "Vieux camp", "Retranchement"],
  antre: ["Antre", "Repaire", "Demeure"],
};

const FLEAUX: ReadonlySet<HistoryEvent["kind"]> = new Set(["famine", "drought", "flood", "earthquake", "storm", "locusts", "eruption", "fire", "exodus", "game_collapse", "wolf_winter"]);

/** Les lieux d'aventure de toutes les régions habitées, triés par région puis par rang. */
export function lieuxDAventureOf(world: AbstractWorld, sources: SourcesDesLieux): LieuDAventure[] {
  const regionDe = new Map(world.sites.map((s) => [s.id, s.regionId ?? s.id]));
  const site = new Map(world.sites.map((s) => [s.id, s]));
  const villesDe = new Map<string, string[]>();
  for (const s of world.sites) {
    const r = regionDe.get(s.id)!;
    const liste = villesDe.get(r);
    if (liste) liste.push(s.id);
    else villesDe.set(r, [s.id]);
  }
  const capitale = new Map(world.states.map((s) => [s.id, s.capitalSiteId]));
  const villesDEtat = new Map<string, string[]>();
  for (const s of world.sites) if (s.stateId !== null) villesDEtat.set(s.stateId, [...(villesDEtat.get(s.stateId) ?? []), s.id]);
  // Une ville hors carte (un emplacement libre) se rattache à sa ville de la carte.
  const ancre = new Map((world.freeSites ?? []).map((f) => [f.id, f.link.siteId]));
  const ruines = new Map(sources.ruins.map((r) => [r[0], r]));
  const disparus = new Map(sources.pastStates.map((s) => [s.id, s]));

  const parRegion = new Map<string, Candidat[]>();
  const ajouter = (genre: GenreDeLieu, siteId: string | undefined, event: HistoryEvent, plus: Partial<Candidat> = {}) => {
    const ici = siteId === undefined ? undefined : site.has(siteId) ? siteId : ancre.get(siteId);
    const region = ici === undefined ? undefined : regionDe.get(ici);
    if (ici === undefined || region === undefined) return;
    const c: Candidat = { genre, anchorSiteId: ici, event, km: null, ruinSiteId: null, ruinName: null, stateId: null, cite: null, ...plus };
    const liste = parRegion.get(region);
    if (liste) liste.push(c);
    else parRegion.set(region, [c]);
  };
  const uneParRegion = (siteIds: readonly string[]) => {
    const vues = new Set<string>();
    return siteIds.filter((id) => {
      const r = regionDe.get(site.has(id) ? id : (ancre.get(id) ?? ""));
      if (r === undefined || vues.has(r)) return false;
      vues.add(r);
      return true;
    });
  };

  // Les faits qui touchent tout un État, ou le monde : ils ne servent qu'aux régions où rien de local n'est gardé.
  const lointains: HistoryEvent[] = [];
  for (const e of sources.events) {
    switch (e.kind) {
      case "ruin": {
        const r = ruines.get(e.siteId);
        if (r) ajouter("ville_morte", r[2]?.[0] ?? e.siteId, e, { km: r[2]?.[1] ?? null, ruinSiteId: r[0], ruinName: r[1], stateId: e.stateId });
        break;
      }
      case "state_fall": {
        const mort = disparus.get(e.stateId);
        if (mort) ajouter("tombeau", mort.capitals[mort.capitals.length - 1]?.siteId, e, { stateId: e.stateId, cite: mort.name });
        break;
      }
      case "town_taken":
        ajouter("forteresse", e.siteId, e, { stateId: e.fromStateId });
        break;
      case "war_end":
        for (const id of uneParRegion(e.siteIds)) ajouter("forteresse", id, e, { stateId: (e.winner === "defenders" ? e.attackers : e.defenders)[0] ?? null });
        break;
      case "epidemic":
        for (const id of uneParRegion([e.originSiteId, ...e.siteIds])) ajouter("lazaret", id, e);
        break;
      case "economic_era":
        if (e.tone === "crise") {
          const mines = (villesDEtat.get(e.stateId) ?? []).filter((id) => (site.get(id)?.settlement.climate?.elevation_m ?? 0) >= ALTITUDE_D_UNE_MINE_M);
          for (const id of uneParRegion(mines)) ajouter("mine", id, e, { stateId: e.stateId });
        }
        break;
      case "state_religion":
        ajouter("temple", capitale.get(e.stateId), e, { stateId: e.stateId, cite: e.fromReligionName });
        break;
      case "schism":
        for (const id of uneParRegion(e.siteIds)) ajouter("temple", id, e, { stateId: e.stateId, cite: e.parentName });
        break;
      case "uprising":
        for (const id of uneParRegion(e.siteIds)) ajouter("camp", id, e, { stateId: e.fromStateId });
        break;
      case "tax_revolt":
      case "servile_revolt":
        ajouter("camp", e.siteId, e, { stateId: e.stateId });
        break;
      case "power_end":
        // V4-42 : le nom de la puissance reste à l'endroit où elle a vécu.
        ajouter("antre", e.siteId, e, { cite: e.name });
        break;
      case "magic_disaster":
        ajouter("village", e.siteId, e);
        break;
      case "war":
      case "climate_era":
        lointains.push(e);
        break;
      default:
        if (FLEAUX.has(e.kind)) {
          const sites = "siteIds" in e ? (e.siteIds ?? []) : "siteId" in e && e.siteId !== null ? [e.siteId] : [];
          const locaux = uneParRegion(sites);
          for (const id of locaux) ajouter("village", id, e);
          // Un exode dit sa région, et les villes où l'on est allé.
          if (e.kind === "exodus") ajouter("village", villesDe.get(e.regionId)?.[0], e);
        }
    }
  }

  const out: LieuDAventure[] = [];
  const pris = new Set<string>();
  for (const [region, villes] of [...villesDe].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const rng = new SeededRng(deriveSeed(world.seed, "history:lieux", region));
    let candidats = parRegion.get(region) ?? [];
    if (candidats.length === 0) {
      const etats = new Set(villes.map((id) => site.get(id)!.stateId));
      const guerres = lointains.filter((e) => e.kind === "war" && [...e.attackers, ...e.defenders].some((s) => etats.has(s)));
      const choisis = guerres.length > 0 ? guerres : lointains.filter((e) => e.kind === "climate_era");
      candidats = choisis.map((event) => ({ genre: event.kind === "war" ? "forteresse" : "village", anchorSiteId: villes[rng.nextInt(villes.length)]!, event, km: null, ruinSiteId: null, ruinName: null, stateId: null, cite: null }));
    }
    const combien = rng.nextInt(100) < CHANCE_D_UN_SECOND ? LIEUX_PAR_REGION : 1;
    const genresVus = new Set<GenreDeLieu>();
    for (let n = 0; n < combien; n++) {
      // Le genre d'abord, le fait ensuite : une région pleine d'épidémies garde une chance d'avoir son temple.
      const genres = GENRES_DE_LIEU.filter((g) => !genresVus.has(g) && candidats.some((c) => c.genre === g));
      if (genres.length === 0) break;
      const genre = genres[rng.nextInt(genres.length)]!;
      genresVus.add(genre);
      const duGenre = candidats.filter((c) => c.genre === genre);
      const c = duGenre[rng.nextInt(duGenre.length)]!;
      const km = c.km ?? KM_MIN + rng.nextInt(KM_MAX - KM_MIN + 1);
      const modeles = NOMS[genre];
      const name = c.ruinName ?? `${modeles[rng.nextInt(modeles.length)]!} ${deNom(c.cite ?? site.get(c.anchorSiteId)!.name)}`;
      const id = `lieu:${GENRES_DE_LIEU.indexOf(genre)}:${c.ruinSiteId ?? c.anchorSiteId}`;
      if (pris.has(id)) continue;
      pris.add(id);
      out.push({ id, genre, name, anchorSiteId: c.anchorSiteId, km, factId: idOf(c.event), year: c.event.year, ruinSiteId: c.ruinSiteId, stateId: c.stateId });
    }
  }
  return out;
}

/** Un lieu en tuple compact, pour le résumé (`generated_world.history.places`). */
export function lieuEnResume(l: LieuDAventure): ResumeLieu {
  return [GENRES_DE_LIEU.indexOf(l.genre), l.name, l.anchorSiteId, l.km, l.factId, l.ruinSiteId, l.stateId];
}

/** Un lieu du résumé, par ses noms ; son année se relit dans l'identifiant du fait. */
export function lieuDuResume(t: ResumeLieu): LieuDAventure {
  const [g, name, anchorSiteId, km, factId, ruinSiteId, stateId] = t;
  return { id: `lieu:${g}:${ruinSiteId ?? anchorSiteId}`, genre: GENRES_DE_LIEU[g] ?? "village", name, anchorSiteId, km, factId, year: Number(factId.split(":")[1]), ruinSiteId, stateId };
}
