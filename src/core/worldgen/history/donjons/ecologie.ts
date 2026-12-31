import type { AuFond } from "../../../schemas/blocks/dungeon";
import { SeededRng } from "../../../dice/rng";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { GENRES_DE_PUISSANCE } from "../../puissances";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import { DE_LA_PUISSANCE, puissanceDuLieu } from "../grandDonjon";
import type { LieuDAventure } from "../lieuxAventure";
import { occupantsDuGenre, type ContenuDuLieu, type Occupant } from "../pagesDesLieux";
import { chuteDuFait, type Chute } from "./batisseurs";
import type { Niveau } from "./niveau";

/**
 * V4-357 (`specs/histoire-du-monde.md` §32.4) — qui vit à chaque niveau : le
 * premier est tenu par ce qui s'est installé dans le lieu (V4-43), le fond par
 * ce pour quoi le lieu a été scellé, et entre les deux ce que ce genre de lieu
 * attire. Un à trois groupes, dont les rapports se lisent dans une table et
 * dont le besoin se déduit. Rien n'est gardé. Module PUR.
 */

export type OccupantVivant = Exclude<Occupant, "personne">;

export const RAPPORTS = ["preys_on", "serves", "avoids", "wars", "ignores"] as const;
export type Rapport = (typeof RAPPORTS)[number];

/** Qui fait quoi à qui ; `wars` et `ignores` valent dans les deux sens. Une paire, une ligne. */
const TABLE: readonly (readonly [OccupantVivant, Rapport, OccupantVivant])[] = [
  ["monstres", "preys_on", "brigands"],
  ["monstres", "preys_on", "adeptes"],
  ["vases", "preys_on", "adeptes"],
  ["morts", "serves", "adeptes"],
  ["brigands", "serves", "adeptes"],
  ["brigands", "avoids", "vases"],
  ["brigands", "avoids", "morts"],
  ["monstres", "avoids", "vases"],
  ["monstres", "avoids", "morts"],
  ["adeptes", "wars", "gardiens"],
  ["brigands", "wars", "gardiens"],
  ["monstres", "wars", "gardiens"],
  ["gardiens", "ignores", "vases"],
  ["gardiens", "ignores", "morts"],
  ["morts", "ignores", "vases"],
];

/** Le rapport de deux groupes, dans le sens de la table. */
export function rapportEntre(a: OccupantVivant, b: OccupantVivant): { de: OccupantVivant; rapport: Rapport; vers: OccupantVivant } | null {
  const l = TABLE.find(([x, , y]) => (x === a && y === b) || (x === b && y === a));
  return l ? { de: l[0], rapport: l[1], vers: l[2] } : null;
}

/** Ce que veut un groupe qui pense. */
export const BESOINS = ["food", "passage", "neighbour_dead", "left_alone", "thing_below"] as const;
export type Besoin = (typeof BESOINS)[number];

/** Le besoin d'un groupe, d'après ses voisins puis ce qu'il est ; ne vaut que s'il pense (`pense`). */
export function besoinDuGroupe(o: OccupantVivant, voisins: readonly OccupantVivant[]): Besoin {
  const rapports = voisins.flatMap((v) => rapportEntre(o, v) ?? []);
  // Qui le mange ou lui fait la guerre, il en veut la mort ; qui il évite lui barre le chemin.
  if (rapports.some((r) => r.rapport === "wars" || (r.rapport === "preys_on" && r.vers === o))) return "neighbour_dead";
  if (rapports.some((r) => r.rapport === "avoids" && r.de === o)) return "passage";
  return o === "adeptes" ? "thing_below" : o === "monstres" ? "food" : "left_alone";
}

// ——— Le fond ———

/** Ce pour quoi le lieu a été scellé. */
export { AU_FOND, type AuFond } from "../../../schemas/blocks/dungeon";

/** Ce qui a vidé une ville y est parfois resté. */
const DE_LA_CHUTE: Readonly<Partial<Record<Chute, OccupantVivant>>> = { epidemic: "morts", siege: "morts", spell: "vases" };

/** Ce que garde le dernier niveau, et qui s'y tient ; `null` : le lieu ne descend pas. V4-359 : ce que le MJ a écrit l'emporte, et ce qui s'y tient reste celui de ce fond. */
export function fondDuLieu(lieu: LieuDAventure, contenu: ContenuDuLieu, resume: HistorySummary): { quoi: AuFond; occupant: Occupant } | null {
  const tire = fondDeLHistoire(lieu, contenu, resume);
  const quoi = lieu.main?.bottom ?? tire?.quoi;
  return quoi ? { quoi, occupant: tire?.quoi === quoi ? tire.occupant : QUI_TIENT_CE_FOND[quoi] } : null;
}
/** Quand le fond n'est pas celui que l'histoire donnait. */
const QUI_TIENT_CE_FOND: Readonly<Record<AuFond, Occupant>> = { buried_ruler: "morts", flooded_vein: "vases", unearthed_thing: "monstres", plague_pit: "morts", garrison_pay: "morts", sealed_shrine: "gardiens", town_cistern: "monstres", power_lair: "monstres" };

function fondDeLHistoire(lieu: LieuDAventure, contenu: ContenuDuLieu, resume: HistorySummary): { quoi: AuFond; occupant: Occupant } | null {
  // V4-360 : au fond d'un grand donjon, celle qui le creuse.
  const creusePar = puissanceDuLieu(lieu);
  if (creusePar) return { quoi: "power_lair", occupant: DE_LA_PUISSANCE[creusePar] };
  const maudit = resume.present?.hallows?.some(([id, sacree]) => id === (lieu.ruinSiteId ?? lieu.anchorSiteId) && sacree === 0) ?? false;
  switch (lieu.genre) {
    case "camp":
    case "village":
      return null;
    case "tombeau":
      return { quoi: "buried_ruler", occupant: contenu.occupant === "gardiens" ? "gardiens" : "morts" };
    case "mine":
      return maudit || contenu.artefacts.length > 0 ? { quoi: "unearthed_thing", occupant: "monstres" } : { quoi: "flooded_vein", occupant: "vases" };
    case "lazaret":
      return { quoi: "plague_pit", occupant: maudit || contenu.occupant === "morts" ? "morts" : "personne" };
    case "forteresse":
      return { quoi: "garrison_pay", occupant: "morts" };
    case "temple":
      return { quoi: "sealed_shrine", occupant: "gardiens" };
    case "ville_morte": {
      const cause = resume.ruins.find((r) => r[0] === lieu.ruinSiteId)?.[5] ?? null;
      return { quoi: "town_cistern", occupant: DE_LA_CHUTE[chuteDuFait("ruin", cause)] ?? "monstres" };
    }
    case "antre": {
      const puissance = GENRES_DE_PUISSANCE.find((g) => g === lieu.factId.split(":").at(-1));
      return { quoi: "power_lair", occupant: puissance ? DE_LA_PUISSANCE[puissance] : "monstres" };
    }
  }
}

/** Ce qui tient un niveau : l'occupant du lieu au premier, ce que garde le fond au dernier, et entre les deux ce que le lieu attire. */
export function chefDuNiveau(lieu: LieuDAventure, rang: number, fond: boolean, contenu: ContenuDuLieu, { world, resume }: { world: Pick<AbstractWorld, "seed">; resume: HistorySummary }): Occupant {
  if (rang === 1) return contenu.occupant;
  if (fond) return fondDuLieu(lieu, contenu, resume)?.occupant ?? "personne";
  const possibles = occupantsDuGenre(lieu.genre);
  return possibles[new SeededRng(deriveSeed(world.seed, "donjon:chef", lieu.id, rang)).nextInt(possibles.length)]!;
}

// ——— Les groupes ———

export interface Groupe {
  /** Stable d'une visite à l'autre. */
  id: string;
  occupant: OccupantVivant;
  /** La salle qu'il tient, par son identifiant. */
  salle: string;
}

/** Jusqu'à trois groupes par niveau. */
const DE_PLUS = 2;

/** Les groupes d'un niveau tel qu'il est tiré, avant toute visite : qui le tient d'abord, puis ses voisins. */
export function groupesDuNiveau(niveau: Niveau, lieu: LieuDAventure, contenu: ContenuDuLieu, sources: { world: Pick<AbstractWorld, "seed">; resume: HistorySummary }): Groupe[] {
  const { rang } = niveau;
  const chef = chefDuNiveau(lieu, rang, niveau.fond, contenu, sources);
  // Sans profondeur, le lieu est celui d'hier : un seul occupant, qui attend à l'entrée.
  if (niveau.liens.length === 0) return chef === "personne" ? [] : [{ id: `n${rang}-g0`, occupant: chef, salle: niveau.salles[0]!.id }];
  const rng = new SeededRng(deriveSeed(sources.world.seed, "donjon:groupes", lieu.id, rang));
  const sommet = niveau.salles.find((s) => s.role === "summit")!;
  const groupes: Groupe[] = chef === "personne" ? [] : [{ id: `n${rang}-g0`, occupant: chef, salle: sommet.id }];
  const noyee = niveau.salles.some((s) => s.batisseur === "flooded" || s.batisseur === "well");
  const autres = [...new Set<OccupantVivant>([...occupantsDuGenre(lieu.genre), ...(noyee ? (["vases"] as const) : [])])].filter((o) => o !== chef);
  // On n'entre pas nez à nez avec eux, et ce qu'on gagne n'est gardé que par le sommet.
  const libres = niveau.salles.filter((s) => s.role !== "threshold" && s.role !== "reward" && s !== sommet);
  const combien = Math.min(rng.nextInt(DE_PLUS + 1), autres.length, libres.length);
  for (let k = 1; k <= combien; k++) {
    const occupant = autres.splice(rng.nextInt(autres.length), 1)[0]!;
    const eau = occupant === "vases" ? libres.findIndex((s) => s.batisseur === "flooded" || s.batisseur === "well") : -1;
    const salle = libres.splice(eau >= 0 ? eau : rng.nextInt(libres.length), 1)[0]!;
    groupes.push({ id: `n${rang}-g${k}`, occupant, salle: salle.id });
  }
  return groupes;
}
