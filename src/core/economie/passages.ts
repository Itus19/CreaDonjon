import type { SceneState } from "../rules/scene";
import { passagesDuJour, type GenreDePassage } from "../worldgen/passages";
import { DENREES_NOMMEES, FAMILLES_DE_DENREES, FAMILLES_NOURRICIERES, NIVEAUX_D_ABONDANCE, type FamilleDeDenree } from "./familles";
import { FACTEUR_DU_NIVEAU, FACTEUR_MAX, type CommerceDuMonde, type DenreeAuMarche, type Marche, type RaisonDePrix } from "./prix";

/**
 * V4-215 (specs/histoire-du-monde.md §13.3) — Ce que les gens qui passent font
 * au marché de la ville où l'on est : la foire apporte ce qui manque
 * d'ordinaire (un cran d'abondance de plus aux denrées rares), les réfugiés
 * font monter le prix de ce qui se mange. Recalculé à la lecture, jamais gardé
 * (règle 16). Pur.
 */
const NOURRITURE_AVEC_LES_REFUGIES = 1.1;

/** Les passages de la ville de la scène, cette semaine. */
export function passagesDeLaScene(scene: SceneState): ReadonlySet<GenreDePassage> {
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  return new Set(passagesDuJour(life?.settlement.history_present?.passages, scene.time.day, life?.annee).map((p) => p.genre));
}

/** Les raisons qui tombent quand la foire comble le manque ; la monnaie et la politique de l'État, elles, restent vraies. */
const RAISONS_DU_MANQUE: ReadonlySet<RaisonDePrix> = new Set(["guerre", "bande", "embargo", "accord", "loin", "manque"]);

function coteDuPassage(d: DenreeAuMarche, famille: FamilleDeDenree, genres: ReadonlySet<GenreDePassage>): DenreeAuMarche {
  // V4-87 : ni la foire ni la foule ne touchent un prix officiel ou une denrée interdite.
  const prixLibre = d.politique !== "price_cap" && d.politique !== "ban";
  let out = d;
  // Une famine ne se comble pas en une semaine de foire : la nourriture garde son prix.
  if (d.politique !== "ban" && genres.has("foire") && (d.niveau === "penurie" || d.niveau === "rare") && d.raison !== "famine") {
    const niveau = NIVEAUX_D_ABONDANCE[NIVEAUX_D_ABONDANCE.indexOf(d.niveau) + 1];
    // La monnaie affaiblie et la surcote de l'État pèsent encore sur le prix de foire.
    const facteur = prixLibre ? FACTEUR_DU_NIVEAU[niveau] * (d.monnaie ?? 1) * (d.surcote ?? 1) : d.facteur;
    const raison = niveau !== "rare" && d.raison !== null && RAISONS_DU_MANQUE.has(d.raison) ? null : d.raison;
    out = { ...d, niveau, facteur, raison };
  }
  if (prixLibre && genres.has("refugies") && FAMILLES_NOURRICIERES.has(famille)) out = { ...out, facteur: Math.min(FACTEUR_MAX, out.facteur * NOURRITURE_AVEC_LES_REFUGIES) };
  return out;
}

/** Le marché d'une ville, avec ceux qui y passent. */
export function marcheAvecPassages(marche: Marche, genres: ReadonlySet<GenreDePassage>): Marche {
  const out = {} as Record<FamilleDeDenree, DenreeAuMarche>;
  for (const f of FAMILLES_DE_DENREES) out[f] = coteDuPassage(marche[f], f, genres);
  return out;
}

/** Le commerce du monde vu de la scène : la ville où l'on est vit sa foire ou reçoit ses réfugiés, les autres gardent leur cours. */
export function commerceDeLaScene(duMonde: CommerceDuMonde, scene: SceneState, siteId: string | null): CommerceDuMonde {
  // V4-289 : une bande que le personnage a dispersée ne pille plus, sans attendre que l'année tourne.
  const commerce = duMonde.apresLesFaits(scene.faitsQuiPesent ?? []);
  const genres = passagesDeLaScene(scene);
  if (!siteId || !(genres.has("foire") || genres.has("refugies"))) return commerce;
  const familleDe = (cle: string) => DENREES_NOMMEES.find((d) => d.cle === cle)?.famille;
  return {
    ...commerce,
    marche: (id, politiques) => {
      const marche = commerce.marche(id, politiques);
      return marche && id === siteId ? marcheAvecPassages(marche, genres) : marche;
    },
    nommee: (id, cle, politiques) => {
      const denree = commerce.nommee(id, cle, politiques);
      const famille = familleDe(cle);
      return denree && famille && id === siteId ? coteDuPassage(denree, famille, genres) : denree;
    },
  };
}
