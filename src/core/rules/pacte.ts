import type { PacteGarde } from "../schemas/pacte";
import { PUISSANCES, type GenreDePuissance } from "../worldgen/puissances";
import type { CatalogueDeCompetences } from "./competences";
import { prixDeLaPriere, reserveDeFaveur } from "./foi";
import { heuresPour } from "./pratique";
import type { PrixDUnSort } from "./recettes";

/**
 * V5-35 (`specs/regles-sans-classes.md` §7.7) — le pacte avec une puissance du
 * monde. Les sorts s'y paient comme des prières, mais l'ordre est inverse : la
 * foi donne après les actes, la puissance prête d'abord et réclame ensuite.
 * Son crédit ne revient pas au repos : on demande davantage, et la dette
 * s'alourdit, ou on rend le service. Module PUR.
 *
 * Les durées et les poids sont des choix maison, à régler au jeu.
 */

/** Signer suffit à ouvrir le Lien : la puissance prête tout de suite. */
export const LIEN_A_LA_SIGNATURE = 3;
/** La dette se réclame au plus tôt, et au plus tard, après la signature : toujours dans l'année. */
export const ECHEANCE = { min: 60, max: 240 } as const;
const ECHEANCE_RAPPROCHEE = 30;
export const DETTE_MAX = 5;
export const HEURES_DU_SERVICE = 40;
const TRAHIES_MAX = 20;

export const reserveDuPacte = reserveDeFaveur;
export const estActif = (p: PacteGarde | null | undefined): p is PacteGarde & { ended?: undefined } => p !== null && p !== undefined && p.ended === undefined;

const echeance = (jour: number | null, graine: number): number | null => (jour === null ? null : jour + ECHEANCE.min + ((graine >>> 0) % (ECHEANCE.max - ECHEANCE.min + 1)));

/** Les heures du Lien à la signature : le premier niveau qui sert, et la moitié de ce qu'un autre pacte avait laissé. */
export const heuresALaSignature = (heures: number, avant: PacteGarde | undefined, source: string): number => Math.max(heuresPour(LIEN_A_LA_SIGNATURE), avant && avant.power.source !== source ? heures / 2 : heures);

export type RefusDePacte = "deja_lie" | "trahie" | "dette_en_cours";

/** Signer. `niveau` : celui du Lien une fois signé ; `jour` : `null` à la table, où le MJ tient l'horloge. */
export function sceller(avant: PacteGarde | undefined, power: PacteGarde["power"], p: { niveau: number; jour: number | null; graine: number }): { ok: true; pacte: PacteGarde } | { ok: false; refus: RefusDePacte } {
  if (estActif(avant)) return { ok: false, refus: "deja_lie" };
  if (avant?.betrayed.includes(power.source)) return { ok: false, refus: "trahie" };
  // On ne signe pas ailleurs pour échapper à qui vient réclamer son dû.
  if (avant?.debt && avant.debt.seed === undefined && avant.debt.due !== null) return { ok: false, refus: "dette_en_cours" };
  const memePuissance = avant?.power.source === power.source;
  return { ok: true, pacte: { power, points: reserveDuPacte(p.niveau), debt: { weight: 1, due: echeance(p.jour, p.graine) }, served: memePuissance ? avant.served : 0, betrayed: avant?.betrayed ?? [] } };
}

export type RefusDePuiser = "sans_pacte" | "reclamee" | "trop_lourde" | "pleine";

/** Demander davantage : la réserve se remplit, la dette s'alourdit et se rapproche. Jamais quand la puissance a déjà réclamé son dû. */
export function puiser(pacte: PacteGarde | undefined, p: { niveau: number; jour: number | null; graine: number }): { ok: true; pacte: PacteGarde } | { ok: false; refus: RefusDePuiser } {
  if (!estActif(pacte)) return { ok: false, refus: "sans_pacte" };
  const { debt } = pacte;
  if (debt?.seed !== undefined) return { ok: false, refus: "reclamee" };
  if (debt && debt.weight >= DETTE_MAX) return { ok: false, refus: "trop_lourde" };
  const max = reserveDuPacte(p.niveau);
  if (pacte.points >= max) return { ok: false, refus: "pleine" };
  const due = debt ? (debt.due === null || p.jour === null ? null : Math.max(p.jour + 1, debt.due - ECHEANCE_RAPPROCHEE)) : echeance(p.jour, p.graine);
  return { ok: true, pacte: { ...pacte, points: max, debt: { weight: (debt?.weight ?? 0) + 1, due } } };
}

/** La dette à réclamer ce jour-là, même à qui vient de rompre : c'est ainsi que la puissance devient une ennemie. */
export const detteDue = (pacte: PacteGarde | undefined, jour: number): boolean => pacte !== undefined && pacte.ended !== "gone" && pacte.debt !== null && pacte.debt.seed === undefined && pacte.debt.due !== null && jour >= pacte.debt.due;
export const reclamer = (pacte: PacteGarde, seed: number): PacteGarde => (pacte.debt ? { ...pacte, debt: { ...pacte.debt, seed } } : pacte);

/** Le service est rendu : elle est quitte, la réserve se remplit, et le Lien y gagne. */
export function servir(pacte: PacteGarde, niveau: number): { pacte: PacteGarde; heures: number } {
  if (!estActif(pacte) || !pacte.debt) return { pacte, heures: 0 };
  return { pacte: { ...pacte, debt: null, served: pacte.served + 1, points: Math.max(pacte.points, reserveDuPacte(niveau)) }, heures: HEURES_DU_SERVICE * pacte.debt.weight };
}

/** Le pacte se rompt : par son refus, et la puissance ne signera plus, mais réclamera aussitôt ce qu'on lui doit ; ou parce qu'elle n'est plus, et personne ne réclame rien. `jour` : `null` à la table. */
export function rompre(pacte: PacteGarde, comment: "refused" | "gone", jour: number | null = null): PacteGarde {
  if (pacte.ended === "gone" || pacte.ended === comment) return pacte;
  const betrayed = comment === "refused" ? [...new Set([...pacte.betrayed, pacte.power.source])].slice(-TRAHIES_MAX) : pacte.betrayed;
  const debt = comment === "refused" && pacte.debt ? { ...pacte.debt, ...(pacte.debt.due !== null && jour !== null ? { due: Math.min(pacte.debt.due, jour) } : {}) } : null;
  return { ...pacte, points: 0, debt, ended: comment, betrayed };
}

/** Une puissance nommée à la table n'est pas de l'histoire du monde : seul le MJ dit qu'elle n'est plus. */
export const SOURCE_DE_LA_TABLE = "table:";

/** La puissance est-elle encore du monde ? `presentes` : les sources de l'histoire ; `finies` : ce que le jeu a mis à bas depuis. */
export function puissanceDisparue(pacte: PacteGarde, presentes: ReadonlySet<string>, finies: ReadonlySet<string> = new Set()): boolean {
  const { source } = pacte.power;
  return finies.has(source) || (!source.startsWith(SOURCE_DE_LA_TABLE) && !presentes.has(source));
}

// ——— Les sorts prêtés ————————————————————————————————————————————————————————

/** Ce que doit dire l'adresse d'un service : un message, ou un coup. */
export type Service = "message" | "garde" | "mort";
/** Ce qu'une puissance demande pour cette dette. */
export const serviceDu = (poids: number, hostile: boolean): Service => (poids <= 2 ? "message" : hostile ? "mort" : "garde");

export const competenceDePacte = (catalogue: CatalogueDeCompetences): CatalogueDeCompetences[number] | null => catalogue.find((c) => c.roles?.includes("pact")) ?? null;

/** Les sorts que prête une puissance de ce genre, sans doublon : ceux de tout pacte, et ceux de ses natures. */
export function pretsDe(catalogue: CatalogueDeCompetences, genre: GenreDePuissance): string[] {
  const m = competenceDePacte(catalogue)?.magic;
  return m?.kind === "pact" ? [...new Set([...m.common, ...PUISSANCES[genre].teintes.flatMap((t) => m.natures[t] ?? [])])] : [];
}

/** Un sort prêté coûte ce que coûte une prière de ce niveau, et ne se force pas plus. */
export const prixDuPret = (cle: string, lien: number, niveauDuSort: number): PrixDUnSort => ({ ...prixDeLaPriere(cle, lien, niveauDuSort), pret: "pacte" });

/** Ce que la fiche garde sous la main du pacte d'une entité. */
export interface PacteEnJeu {
  cle: string;
  nom: string;
  /** Le niveau du Lien. */
  niveau: number;
  /** Le dernier pacte, même rompu ; `null` : elle n'en a jamais signé. */
  pacte: PacteGarde | null;
  max: number;
  /** Les sorts prêtés, ni appris, ni déjà dus à sa foi. */
  prets: ReadonlySet<string>;
}

/** `null` : ce ruleset n'a pas de compétence de pacte. `siens` : les sorts qu'elle tient d'ailleurs. */
export function pacteEnJeu(catalogue: CatalogueDeCompetences, p: { propres: Readonly<Record<string, number>>; pacte: PacteGarde | undefined; siens: Iterable<string> }): PacteEnJeu | null {
  const c = competenceDePacte(catalogue);
  if (!c) return null;
  const niveau = p.propres[c.key] ?? 0;
  const siens = new Set(p.siens);
  return { cle: c.key, nom: c.name, niveau, pacte: p.pacte ?? null, max: reserveDuPacte(niveau), prets: new Set(estActif(p.pacte) && niveau > 0 ? pretsDe(catalogue, p.pacte.power.kind).filter((k) => !siens.has(k)) : []) };
}
