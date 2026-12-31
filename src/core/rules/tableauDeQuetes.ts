import { bourseDuCommanditaire } from "../economie/recompense";
import type { FamilleNegociee } from "../worldgen/approvisionnement";
import { AFFICHES_FR, FETES_FR, RENDRE_COMPTE_FR } from "@/src/i18n/tableauFr";
import { SeededRng } from "../dice/rng";
import type { BandeDeVille } from "../worldgen/bandes";
import type { FormeDeMaison } from "../worldgen/guilde";
import { deriveSeed } from "../worldgen/seed";
import type { SettlementWealth } from "../schemas/blocks/settlement";
import { GENRES_D_AFFICHE, dangerDeLaMenace, type GenreDAffiche, partDeLaGuilde, RANGS, rangDeLaQuete, type Danger, type Rang } from "./rangs";
import type { AnnonceProposee, EtapeProposee } from "./soloQuests";

/**
 * V4-353 (`specs/societes.md` §11.6) — le tableau d'une maison : une vue
 * calculée des faits que le moteur tient déjà, à portée de la maison, et que
 * quelqu'un peut payer. Rien n'est tiré d'un générateur à part : sans fait, pas
 * d'affiche. Chacune cite le sien, et devient une quête par le chemin de
 * toutes les autres (`construireQueteProposee`). Module PUR.
 */
export { GENRES_D_AFFICHE, type GenreDAffiche };

export interface MaisonAuTableau {
  /** La page de la ville. */
  cityId: string;
  nom: string;
  forme: FormeDeMaison;
  /** De 1 à 10. */
  force: number;
  population: number;
  richesse: SettlementWealth;
}

/** Où cela se passe, vu de la maison ; `memePays` : dans le même État. */
interface Portee {
  jours: number;
  memePays: boolean;
}
type Personne = { id: string; nom: string };

/** Les faits, tels que le moteur les tient. Une liste vide n'affiche rien. */
export interface FaitsDuTableau {
  jour: number;
  menaces: readonly (Portee & { seed: number; nom: string; ville: string; etape: number; /** Le jour où elle empire. */ empire: number; prime: boolean; /** Une quête en est déjà née, que personne n'a prise. */ titre?: string })[];
  bandes: readonly BandeDeVille[];
  convois: readonly (Portee & { vers: Personne; denree: FamilleNegociee; nomDeLaDenree: string; bande: boolean })[];
  lieux: readonly (Portee & { id: string; nom: string; fp: number })[];
  /** V4-360 : les grands donjons des environs, et le prochain niveau où le personnage n'est pas descendu ; `lieuId` : le lieu, `id` : sa page. */
  donjons: readonly (Portee & { id: string; lieuId: string; nom: string; niveau: number; rang: Rang })[];
  /** Une bête d'ici là où les prédateurs ne manquent pas ; `peau` : l'objet que donne son dépeçage. */
  bete: { cle: string; nom: string; peau: string; fp: number } | null;
  plante: { cle: string; nom: string; rare: boolean; pour: Personne } | null;
  disparus: readonly Personne[];
  intrigues: readonly { seed: number; victime: Personne; /** Ce que la victime peut payer, en cuivre. */ bourseCp: number; titre?: string }[];
  liens: readonly { de: Personne; vers: Personne }[];
  fetes: readonly { genre: keyof typeof FETES_FR; fin: number }[];
  /** V4-354 : les compagnies parties et pas rentrées. */
  perdues: readonly (Portee & { nom: string; titre: string; rang: Rang; membre: Personne; depuis: number })[];
  /** Une épidémie court ici, et quelqu'un soigne avec cette plante. */
  epidemie: { plante: { cle: string; nom: string }; pour: Personne } | null;
}
export const SANS_FAIT: Omit<FaitsDuTableau, "jour"> = { menaces: [], bandes: [], convois: [], lieux: [], donjons: [], bete: null, plante: null, disparus: [], intrigues: [], liens: [], fetes: [], perdues: [], epidemie: null };

export interface Affiche {
  genre: GenreDAffiche;
  rang: Rang;
  /** Le fait dont elle sort, en mots, et de quoi le retrouver. */
  fait: string;
  source: string;
  quete: AnnonceProposee;
  primeCp: number;
  /** Le dernier jour. */
  echeance: number;
  /** L'objet confié en la prenant. */
  confie?: string;
  /** L'affaire à laquelle la quête se lie. */
  affaire?: { genre: "menace" | "intrigue"; seed: number };
  /** Tous les rangs sont appelés. */
  pourTous?: true;
}

/** Jusqu'où une maison affiche, en jours de route ; une salle affiche pour tout le pays. */
const PORTEE: Readonly<Record<FormeDeMaison, number>> = { board: 1, counter: 3, hall: 3 };
/** Une affiche sans date propre est reclouée toutes les deux semaines. */
const RECLOUEE = 14;
/** Le dernier rang des étapes d'une menace : le lieu perdu. */
const LIEU_PERDU = 3;
/** Une bande assez nombreuse vaut qu'on y aille à plusieurs. */
const BANDE_NOMBREUSE = 60;
const CP_PAR_PO = 100;
/** Ce qu'une ville peut mettre dans une prime : une pièce d'argent par tête, à la mesure de sa richesse (choix maison : le présent ne garde pas son trésor). */
const CP_PAR_TETE = 10;
const RICHESSE: Readonly<Record<SettlementWealth, number>> = { modeste: 0.5, correcte: 1, reputee: 2 };

type Payeur = "town" | "guild" | "workshop" | "land" | "house" | { bourseCp: number };

function bourseDe(payeur: Payeur, m: MaisonAuTableau): number {
  if (typeof payeur === "object") return payeur.bourseCp;
  switch (payeur) {
    case "town":
      return Math.round(m.population * CP_PAR_TETE * RICHESSE[m.richesse]);
    case "guild":
      return bourseDuCommanditaire({ aisance: "poor", archetype: null, institution: m.force / 10 });
    case "workshop":
      return bourseDuCommanditaire({ aisance: "comfortable", archetype: null, institution: null });
    case "land":
      return Math.round(bourseDuCommanditaire({ aisance: "enough", archetype: null, institution: null }) / 3);
    case "house":
      return bourseDuCommanditaire({ aisance: "wealthy", archetype: null, institution: null });
  }
}

/** Ce que la prime laisse à qui la gagne : l'usage du rang, à un quart près, jamais plus que la bourse, la part de la guilde ôtée. */
function primeDe(rang: Rang, payeur: Payeur, m: MaisonAuTableau, source: string): number {
  const ecart = 0.75 + new SeededRng(deriveSeed(0, "prime", source)).nextInt(51) / 100;
  const promis = Math.min(RANGS[rang]!.primePo * CP_PAR_PO * RICHESSE[m.richesse] * ecart, bourseDe(payeur, m));
  return Math.floor((promis * (1 - (m.forme === "board" ? 0 : partDeLaGuilde(rang)))) / CP_PAR_PO) * CP_PAR_PO;
}

const TITRE_MAX = 80;
const court = (t: string) => (t.length > TITRE_MAX ? `${t.slice(0, TITRE_MAX - 1).trimEnd()}…` : t);

/** Le tableau, le plus haut rang d'abord. */
export function tableauDe(m: MaisonAuTableau, f: FaitsDuTableau): Affiche[] {
  const reclouee = (Math.floor(f.jour / RECLOUEE) + 1) * RECLOUEE;
  const aPortee = (x: Portee) => x.jours <= PORTEE[m.forme] || (m.forme === "hall" && x.memePays);
  const auRetour: EtapeProposee = { text: RENDRE_COMPTE_FR(m.nom), check: { kind: "convoy_arrived", entity_id: m.cityId } };
  const afficher = (a: { genre: GenreDAffiche; source: string; danger: Danger | Rang; titre: string; fait: string; etapes: EtapeProposee[]; payeur: Payeur; echeance: number } & Pick<Affiche, "confie" | "affaire" | "pourTous">): Affiche => {
    const { genre, source, danger, titre, fait, etapes, payeur, echeance, ...plus } = a;
    const rang = typeof danger === "number" ? danger : rangDeLaQuete(danger);
    return { genre, rang, fait, source, quete: { title: court(titre), stakes: RANGS[rang]!.enjeu, objectives: etapes }, primeCp: primeDe(rang, payeur, m, source), echeance, ...plus };
  };
  const [T, out] = [AFFICHES_FR, [] as Affiche[]];

  for (const x of f.menaces.filter(aPortee)) {
    const perdu = x.etape >= LIEU_PERDU;
    if (!perdu && !x.prime) continue;
    const etapes: EtapeProposee[] = [{ text: "Trouver d'où vient le mal" }, { text: "Se rendre à sa source" }, { text: "Détruire la source", check: { kind: "threat_destroyed", seed: x.seed } }];
    out.push(afficher({ genre: perdu ? "call" : "threat", source: `menace:${x.seed}`, danger: dangerDeLaMenace(x.etape), titre: x.titre ?? (perdu ? T.call.titre(x.ville) : T.threat.titre(x.nom)), fait: perdu ? T.call.fait(x.ville) : T.threat.fait(x.ville, x.etape), etapes, payeur: "town", echeance: perdu ? reclouee + 30 : x.empire, affaire: { genre: "menace", seed: x.seed }, ...(perdu ? { pourTous: true as const } : {}) }));
  }
  if (f.epidemie) {
    const { plante, pour } = f.epidemie;
    out.push(afficher({ genre: "call", source: `epidemie:${m.cityId}`, danger: { dd: 10 }, titre: T.remedes.titre(m.nom), fait: T.remedes.fait(m.nom), etapes: cueillir(plante.nom, pour), payeur: "town", echeance: reclouee + 7, pourTous: true }));
  }
  for (const b of f.bandes) {
    const chef = b.chefs[0]!;
    out.push(afficher({ genre: "bounty_band", source: b.id, danger: { fp: b.effectif >= BANDE_NOMBREUSE ? 3 : 2 }, titre: T.bounty_band.titre(b.genre, chef), fait: T.bounty_band.fait(b.genre, chef, b.vers.filter((v) => v !== m.nom)), etapes: [{ text: T.bounty_band.briser(chef), check: { kind: "band_broken", band: b.id, strength: b.effectif } }], payeur: "town", echeance: reclouee + 60 }));
  }
  for (const c of f.convois.filter(aPortee)) {
    out.push(afficher({ genre: "escort", source: `accord:${c.denree}:${c.vers.id}`, danger: c.bande ? { fp: 2 } : { fp: 0.5 }, titre: T.escort.titre(c.vers.nom), fait: T.escort.fait(c.nomDeLaDenree, c.vers.nom, c.bande), etapes: [{ text: T.escort.arriver(c.vers.nom), check: { kind: "convoy_arrived", entity_id: c.vers.id } }], payeur: "house", echeance: reclouee + 2 * c.jours + 7 }));
  }
  for (const l of f.lieux.filter(aPortee)) {
    out.push(afficher({ genre: "survey", source: l.id, danger: { fp: l.fp }, titre: T.survey.titre(l.nom), fait: T.survey.fait(l.nom, l.jours), etapes: [{ text: T.survey.aller(l.nom), check: { kind: "reach_location", entity_id: l.id } }, auRetour], payeur: "guild", echeance: reclouee + 2 * l.jours + 14 }));
  }
  for (const d of f.donjons.filter(aPortee)) {
    // V4-360 : chaque niveau est une affiche à lui : qu'une autre compagnie en revienne ne décloue pas la suivante.
    out.push(afficher({ genre: "survey", source: `${d.id}#${d.niveau}`, danger: d.rang, titre: T.descent.titre(d.nom, d.niveau), fait: T.descent.fait(d.nom, d.jours), etapes: [{ text: T.descent.descendre(d.nom, d.niveau), check: { kind: "level_reached", place: d.lieuId, level: d.niveau } }, auRetour], payeur: "town", echeance: reclouee + 2 * d.jours + 14 }));
  }
  if (f.bete) {
    out.push(afficher({ genre: "hunt", source: `bete:${f.bete.cle}`, danger: { fp: f.bete.fp }, titre: T.hunt.titre(f.bete.nom), fait: T.hunt.fait(f.bete.nom), etapes: [{ text: T.hunt.preuve(f.bete.nom), check: { kind: "have_item", name: f.bete.peau } }, auRetour], payeur: "land", echeance: reclouee + 14 }));
  }
  if (f.plante && !f.epidemie) {
    const { nom, rare, pour, cle } = f.plante;
    out.push(afficher({ genre: "gather", source: `plante:${cle}`, danger: { dd: rare ? 15 : 10 }, titre: T.gather.titre(nom, pour.nom), fait: T.gather.fait(nom), etapes: cueillir(nom, pour), payeur: "workshop", echeance: reclouee + 21 }));
  }
  for (const d of f.disparus) {
    out.push(afficher({ genre: "missing", source: `disparition:${d.id}`, danger: { dd: 15 }, titre: T.missing.titre(d.nom), fait: T.missing.fait(d.nom), etapes: [{ text: T.missing.trouver(d.nom), check: { kind: "talked_to", entity_id: d.id } }, auRetour], payeur: "house", echeance: reclouee + 30 }));
  }
  for (const i of f.intrigues) {
    const [a, b, c] = T.inquiry.etapes;
    out.push(afficher({ genre: "inquiry", source: `intrigue:${i.seed}`, danger: { dd: 15 }, titre: i.titre ?? T.inquiry.titre(i.victime.nom), fait: T.inquiry.fait(i.victime.nom), etapes: [{ text: a }, { text: b }, { text: c, check: { kind: "intrigue_foiled", seed: i.seed } }], payeur: { bourseCp: i.bourseCp }, echeance: reclouee + 30, affaire: { genre: "intrigue", seed: i.seed } }));
  }
  for (const { de, vers } of f.liens) {
    const pli = T.delivery.pli(vers.nom).slice(0, TITRE_MAX);
    out.push(afficher({ genre: "delivery", source: `lien:${de.id}:${vers.id}`, danger: { dd: 10 }, titre: T.delivery.titre(vers.nom), fait: T.delivery.fait(de.nom, vers.nom), etapes: [{ text: T.delivery.remettre(vers.nom), check: { kind: "item_given", name: pli, entity_id: vers.id } }], payeur: "workshop", echeance: reclouee + 30, confie: pli }));
  }
  for (const g of f.fetes) {
    out.push(afficher({ genre: "guard", source: `fete:${g.genre}:${g.fin}`, danger: { fp: 0.5 }, titre: T.guard.titre(FETES_FR[g.genre], m.nom), fait: T.guard.fait(FETES_FR[g.genre]), etapes: [{ text: T.guard.tenir, check: { kind: "guard_held", entity_id: m.cityId, day: g.fin } }], payeur: "town", echeance: g.fin + 1 }));
  }
  for (const c of f.perdues.filter(aPortee)) {
    out.push(afficher({ genre: "rescue", source: `compagnie:${c.nom}:${c.depuis}`, danger: c.rang, titre: T.rescue.titre(c.nom), fait: T.rescue.fait(c.nom, c.titre), etapes: [{ text: T.rescue.trouver(c.nom), check: { kind: "talked_to", entity_id: c.membre.id } }, auRetour], payeur: "guild", echeance: reclouee + 2 * c.jours + 14 }));
  }
  return out.filter((a) => a.echeance > f.jour).sort((a, b) => b.rang - a.rang || (a.source < b.source ? -1 : 1));
}

const cueillir = (plante: string, pour: Personne): EtapeProposee[] => [
  { text: AFFICHES_FR.gather.trouver(plante), check: { kind: "have_item", name: plante } },
  { text: `Le remettre à ${pour.nom}`, check: { kind: "item_given", name: plante, entity_id: pour.id } },
];
