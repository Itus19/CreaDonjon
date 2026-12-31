import { etatDuResume, villeDuResume, type HistorySummary } from "../../../schemas/blocks/historySummary";
import { GENRES_DE_PUISSANCE, type GenreDePuissance } from "../../puissances";
import { COMMERCE_MINIMUM } from "../../savoirs";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import { NIVEAUX_DU_GRAND_DONJON, puissanceDuLieu } from "../grandDonjon";
import type { LieuDAventure } from "../lieuxAventure";

/**
 * V4-356 (`specs/histoire-du-monde.md` §32.2, ADR 0210) — combien de niveaux a
 * un lieu d'aventure. Déduit de son genre et de son histoire, jamais gardé, et
 * plafonné par le réglage du monde : à son défaut, tout lieu a un seul niveau.
 * Les nombres sont des choix maison. Module PUR.
 */

/** L'antre descend d'après ce qui l'a tenu. */
const NIVEAUX_DE_L_ANTRE: Readonly<Record<GenreDePuissance, number>> = { dragon: 4, archmage: 3, undead_lord: 5, fiend: 4, guardian: 2 };
const PLAFOND = { plats: 1, ordinaires: 3, profonds: Number.POSITIVE_INFINITY } as const;
/** Un lieu sur tant prend sa profondeur. */
const UN_SUR = { rares: 4, ordinaires: 2, nombreux: 1 } as const;

const entre = (min: number, x: number, max: number): number => Math.min(max, Math.max(min, x));

/** Les niveaux que l'histoire du lieu lui donne, sans aucun réglage. */
export function niveauxDeLHistoire(lieu: LieuDAventure, resume: HistorySummary): number {
  const passe = (id: string) => {
    const v = resume.towns.find((x) => x[0] === id);
    return v ? villeDuResume(v) : null;
  };
  const genreDuFait = lieu.factId.split(":")[0]!;
  switch (lieu.genre) {
    case "camp":
    case "village":
      return 1;
    case "lazaret":
      // La fosse : l'épidémie compte parmi les plus graves fléaux que la ville ait connus.
      return passe(lieu.anchorSiteId)?.scourges.some((f) => f.kind === "epidemic" && f.year === lieu.year) ? 2 : 1;
    case "forteresse": {
      // Un niveau par siècle entamé de qui la tenait quand elle est tombée.
      const v = passe(lieu.anchorSiteId);
      const depuis = v?.masters.filter((m) => m[0] < lieu.year).at(-1)?.[0] ?? v?.foundedYear ?? resume.startYear;
      return entre(1, Math.ceil((lieu.year - depuis) / 100), 3);
    }
    case "temple":
      // Une crypte sous la foi qui régnait sur l'État ; un niveau scellé après un schisme.
      return 1 + (lieu.stateId === null ? 0 : 1) + (genreDuFait === "schism" ? 1 : 0);
    case "tombeau": {
      const e = resume.states.find((x) => x[0] === lieu.stateId);
      const etat = e ? etatDuResume(e) : null;
      return entre(2, Math.floor(((etat?.endYear ?? lieu.year) - (etat?.bornYear ?? resume.startYear)) / 100), 4);
    }
    case "ville_morte": {
      const id = lieu.ruinSiteId ?? lieu.anchorSiteId;
      if (resume.states.some((e) => etatDuResume(e).capitals.some(([, ville]) => ville === id))) return 4;
      return (passe(id)?.peakPopulation ?? 0) >= COMMERCE_MINIMUM ? 3 : 2;
    }
    case "mine":
      return entre(2, Math.floor((lieu.year - (passe(lieu.anchorSiteId)?.foundedYear ?? resume.startYear)) / 50), 6);
    case "antre": {
      const puissance = GENRES_DE_PUISSANCE.find((g) => g === lieu.factId.split(":").at(-1));
      return puissance ? NIVEAUX_DE_L_ANTRE[puissance] : 2;
    }
  }
}

/** Combien de niveaux a ce lieu dans ce monde. */
export function profondeurDe(lieu: LieuDAventure, world: Pick<AbstractWorld, "seed" | "profondeur" | "lieuxProfonds">, resume: HistorySummary): number {
  // V4-359 : ce que le MJ a écrit l'emporte, même quand les lieux du monde sont plats.
  if (lieu.main?.depth) return lieu.main.depth;
  // V4-360 : qui creuse un grand donjon ne regarde pas les autres réglages.
  const puissance = puissanceDuLieu(lieu);
  if (puissance) return NIVEAUX_DU_GRAND_DONJON[puissance];
  const plafond = PLAFOND[world.profondeur ?? "plats"];
  if (plafond === 1 || deriveSeed(world.seed, "donjon:profond", lieu.id) % UN_SUR[world.lieuxProfonds ?? "ordinaires"] !== 0) return 1;
  return Math.min(plafond, niveauxDeLHistoire(lieu, resume));
}
