import { SeededRng } from "../dice/rng";
import { deNom } from "../plume/accord";
import { deriveSeed } from "../worldgen/seed";
import { familleDeLaBete, laisseDesTraces, vitIci } from "./betes";
import { estAlteree } from "./betesAlterees";
import { ANIMALS, type Animal, type ReserveFamily } from "./catalogue";
import { reconnaitre, type Savoir } from "./reconnaitre";
import { especesPossibles, type EspecePossible } from "./recolte";
import { saisonDesNaissances } from "./periode";
import { NIVEAUX_DE_RESERVE, meteoRecente, niveauxDeLaContree, periodeDe, type Contree, type DateDeNature, type NiveauDeReserve, type Pression } from "./reserve";

/**
 * V4-81 (specs/faune-et-flore.md §5, ADR 0148) — ce que le récit d'une scène
 * dehors peut dire de la nature : trois détails vrais au plus, du plus utile
 * au moins utile, le cran du récit en garde un, deux ou trois. Pur, à graine
 * fixe : même endroit, même jour, mêmes détails.
 *
 * Une plante que le personnage ne reconnaît pas n'y est jamais nommée (règle
 * 11) : seulement ce qu'il en voit.
 */
export const DETAILS_MAX = 3;

const FAMILLES_DE_PLANTES = ["wood", "herbs", "fruits", "roots", "mushrooms"] as const satisfies readonly ReserveFamily[];

/** Ce qui se voit d'une plante ; après le point-virgule, le catalogue dit ce qu'il faut savoir (« l'écorce calme la fièvre »). */
const ceQuiSeVoit = (signes: string): string => signes.split(/\s*;/)[0]!;

type Niveaux = Readonly<Record<ReserveFamily, NiveauDeReserve>>;

/** Les plantes communes en vue ce jour-là ; sous la neige, il ne reste que les arbres. */
function plantesEnVue(c: Contree, date: DateDeNature, niveaux: Niveaux, neige: boolean): EspecePossible[] {
  const periode = periodeDe(c.climat, date.phase);
  const familles = neige ? (["wood"] as const) : FAMILLES_DE_PLANTES.filter((f) => niveaux[f] !== "rien");
  const toutes = familles.flatMap((f) => especesPossibles(c, periode, f, { paysage: true })).filter((e) => e.kind === "plant");
  const communes = toutes.filter((e) => e.rarity === "common");
  return communes.length > 0 ? communes : toutes.filter((e) => e.rarity === "uncommon");
}

/** Les traces d'une famille de bêtes, d'après ce que la réserve en laisse. */
function phraseDeLaFaune(c: Contree, famille: "small_game" | "big_game" | "predators", niveau: NiveauDeReserve, neige: boolean, naissances: boolean, rng: SeededRng, nommer: Nommer): string | null {
  const betes = ANIMALS.filter((a) => familleDeLaBete(a.role) === famille && !estAlteree(a.key) && laisseDesTraces(a) && vitIci(a, c));
  if (betes.length === 0 || niveau === "rien") return null;
  const nom = deNom(nomDeLaBete(betes[rng.nextInt(betes.length)]!, nommer));
  const ou = neige ? "Dans la neige, " : "";
  const phrase = {
    rare: `une seule trace ${nom}, déjà ancienne ; à part elle, presque aucun signe de bête`,
    ordinaire: `quelques traces ${nom}`,
    abondant: `des traces ${nom} en plusieurs endroits`,
    foisonnant: `beaucoup de traces ${nom}, partout`,
  }[niveau];
  // V4-385 : rien n'est compté bête par bête, mais la saison des petits se voit.
  const jeunes = naissances && famille !== "small_game" && niveau !== "rare" ? ", et de plus petites à côté : c'est la saison des naissances" : "";
  return `${ou}${phrase}${jeunes}`.replace(/^./, (l) => l.toUpperCase()) + ".";
}

type Nommer = (key: string, nomReel: string) => string;
/** Une créature du SRD garde son nom de règle (spec §3.7). */
const nomDeLaBete = (a: Animal, nommer: Nommer): string => (a.srd ? a.name : nommer(a.key, a.name)).toLowerCase();

const cran = (n: NiveauDeReserve) => NIVEAUX_DE_RESERVE.indexOf(n);

export function natureARaconter(p: {
  contree: Contree;
  date: DateDeNature;
  pression: Pression;
  /** Ce qui distingue deux endroits d'une même contrée. */
  lieu: string;
  /** On n'y voit rien : ni plante, ni trace. */
  nuitNoire: boolean;
  savoir: Pick<Savoir, "connues" | "origine">;
  /** Le nom de ce monde. */
  nommer: Nommer;
}): string[] {
  const { contree: c, date } = p;
  const niveaux = niveauxDeLaContree(c, date, p.pression);
  const gibier: "small_game" | "big_game" = cran(niveaux.big_game) > cran(niveaux.small_game) ? "big_game" : "small_game";
  const desert = niveaux.small_game === "rien" && niveaux.big_game === "rien";
  if (p.nuitNoire) return [desert ? "Pas un bruit de bête dans le noir." : cran(niveaux[gibier]) >= cran("abondant") ? "Dans le noir, des froissements et des petits cris de bêtes, tout autour." : "De loin en loin, un froissement de bête dans le noir."];

  const rng = new SeededRng(deriveSeed(c.graineMeteo, "nature-a-raconter", c.id, p.lieu, date.jour));
  const { neige } = meteoRecente(c, date);
  const naissances = saisonDesNaissances(c.climat, date.phase);
  const plantes = plantesEnVue(c, date, niveaux, neige);
  const tirerUnePlante = (parmi: readonly EspecePossible[]): { espece: EspecePossible; phrase: string } | null => {
    if (parmi.length === 0) return null;
    const espece = parmi[rng.nextInt(parmi.length)]!;
    // Sans jet : ce qu'il sait déjà, et ce qui pousse dans son pays (`reconnaitre`).
    const reconnue = reconnaitre(espece, { ...p.savoir, total: Number.NEGATIVE_INFINITY, materiel: false }).kind === "reconnue";
    const vu = ceQuiSeVoit(espece.signs);
    return { espece, phrase: reconnue ? `Une plante du pays, bien en vue : ${p.nommer(espece.key, espece.name)} (${vu}).` : `Une plante que le personnage ne sait pas nommer : ${vu}.` };
  };

  const premiere = tirerUnePlante(plantes);
  const faune = desert ? "Pas un chant d'oiseau, pas une trace de bête." : phraseDeLaFaune(c, gibier, niveaux[gibier], neige, naissances, rng, p.nommer);
  const rodeur = cran(niveaux.predators) >= cran("ordinaire") ? phraseDeLaFaune(c, "predators", niveaux.predators, neige, naissances, rng, p.nommer) : null;
  const seconde = tirerUnePlante(plantes.filter((e) => e.key !== premiere?.espece.key && e.family !== premiere?.espece.family));
  // Le petit cran n'en garde qu'un : tantôt la plante, tantôt les bêtes.
  const debut = rng.nextInt(2) === 0 ? [premiere?.phrase, faune] : [faune, premiere?.phrase];
  return [...debut, rodeur ?? seconde?.phrase].filter((x): x is string => typeof x === "string").slice(0, DETAILS_MAX);
}
