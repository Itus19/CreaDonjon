import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { ESPECE_DE_LA_LANGUE } from "../../../rules/languesDesRegles";
import { FORCES_DE_LANGUE, type ForceDeLangue } from "../../parlers";
import type { AbstractWorld } from "../../world";
import type { WorldSimState } from "./etat";
import { calculerCommerce, travailEconomie } from "./economie";
import { elan, langueDeCour, languesDuJour, languesInitiales, riteDe, travailLangues } from "./langues";
import type { MondeSim } from "./monde";

type Langues = NonNullable<NonNullable<HistorySummary["present"]>["languages"]>;

/** Une langue compte sur la page d'une ville dès un vingtième de ses gens, sept au plus. */
const PART_VISIBLE = 0.05;
const LANGUES_PAR_VILLE = 7;

/**
 * V4-375, V4-380 (`specs/societes.md` §1.10 et §1.10 bis) — qui parle quoi au
 * présent, au réglage `langues` « nées du monde ». Tout se lit dans l'état
 * final, sans dé : la langue des gens d'une ville est la première du foyer,
 * celle de commerce d'une région la plus pesée par le négoce de ses villes,
 * celle de cour la première de la capitale, celle de culte vient de la ville où
 * la religion est née, une langue savante va au peuple le plus ancien de son
 * espèce (le premier que nul autre n'a fait naître). La force d'une langue se
 * déduit ici, elle n'est pas gardée dans l'état.
 */
export function languesDuPresent(state: WorldSimState, monde: MondeSim, world: AbstractWorld, present: number): Langues {
  // Un réglage allumé en cours de partie, avant la première année qui suit : chaque peuple parle encore la sienne.
  const l = languesDuJour(state, monde, state.langues ?? languesInitiales(world, monde, state));
  const travail = travailLangues(world, monde);
  const rang = new Map(l.liste.map((x, k) => [x.key, k]));

  const t = travailEconomie(state, monde);
  calculerCommerce(state, present, monde, t);
  const negoce = new Map<number, Map<number, number>>();
  const ruines = new Map<number, string[]>();
  const parListe = new Map<string, [number[], string[], string]>();
  monde.siteIds.forEach((id, i) => {
    const premiere = l.parle[i]![0]?.[0];
    if (premiere === undefined) return;
    if (!state.sites[i]!.founded) {
      // V4-381 : une ruine dont la dernière langue n'était pas celle que son peuple dit.
      if (premiere !== monde.peuple[i]) ruines.set(premiere, [...(ruines.get(premiere) ?? []), id]);
      return;
    }
    // Une ville sans route pèse un peu : une région coupée de tout garde une langue de commerce.
    let volume = 1e-6;
    for (let v = 0; v < monde.voisins[i]!.length; v++) volume += t.volume[t.debut[i]! + v]!;
    const region = negoce.get(monde.region[i]!) ?? new Map<number, number>();
    region.set(premiere, (region.get(premiere) ?? 0) + volume);
    negoce.set(monde.region[i]!, region);
    const ici = l.parle[i]!.filter(([, part], r) => r === 0 || part >= PART_VISIBLE).slice(0, LANGUES_PAR_VILLE);
    const langues = ici.map(([x]) => x);
    const cle = langues.join(",");
    const parts = ici.length > 1 ? ici.map(([, part]) => Math.min(9, Math.round(10 * part))).join("") : "";
    const deja = parListe.get(cle);
    if (deja) {
      deja[1].push(id);
      deja[2] += parts;
    } else parListe.set(cle, [langues, [id], parts]);
  });
  const trade = [...negoce].sort(([a], [b]) => a - b).map(([r, langues]): [string, number] => {
    const [premiere] = [...langues].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    return [monde.regionIds[r]!, premiere![0]];
  });

  const courts = state.states.flatMap((s, e): [string, number][] => {
    const k = s.founded && s.mort === null ? langueDeCour(state, travail, l, e) : -1;
    return k < 0 ? [] : [[s.id, k]];
  });

  const cults = (state.religions?.ids ?? []).flatMap((id, k): [string, number][] => {
    const rite = riteDe(state, travail, k);
    return rite < 0 ? [] : [[id, rite]];
  });

  const scholarly = Object.entries(ESPECE_DE_LA_LANGUE).flatMap(([langue, espece]): [string, number][] => {
    const siens = world.cultures.filter((c) => c.species?.key === espece);
    const ancien = siens.find((c) => !c.parentId) ?? siens[0];
    return ancien ? [[langue, rang.get(ancien.id)!]] : [];
  });

  // Le groupe le plus nombreux ne nomme pas ses villes : une ville que la liste tait en est.
  const groupes = [...parListe.values()];
  // V4-382 : seulement un groupe d'une langue, où il n'y a pas de parts à dire ville par ville.
  const commun = groupes.filter((g) => g[0].length === 1).reduce<(typeof groupes)[number] | null>((a, b) => (a && a[1].length >= b[1].length ? a : b), null);
  const towns = groupes.map(([langues, villes, parts]): [number[], string[], string?] => (langues === commun?.[0] ? [langues, []] : parts ? [langues, villes, parts] : [langues, villes]));

  const deCommerce = new Set(trade.map(([, k]) => k));
  const strength = elan(state, l).map((e, k): ForceDeLangue => (e === "silent" ? "dead" : e === "falling" ? "receding" : e === "rising" && deCommerce.has(k) ? "dominant" : "established"));

  return {
    peoples: l.liste.map((x) => (x.dead !== undefined ? [x.key, x.name, x.from ?? null, x.mix ?? null, x.dead] : x.mix ? [x.key, x.name, x.from ?? null, x.mix] : [x.key, x.name, x.from ?? null])),
    strength: strength.map((f) => FORCES_DE_LANGUE.indexOf(f)),
    trade,
    courts,
    cults,
    scholarly,
    towns,
    ...(l.lois && l.lois.length > 0 ? { laws: l.lois.map(([e, politique]): [string, number] => [state.states[e]!.id, politique]) } : {}),
    ...(ruines.size > 0 ? { ruins: [...ruines] } : {}),
  };
}
