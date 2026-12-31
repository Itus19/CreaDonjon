import { z } from "zod";
import { liensDeVoyage, terrainDuLien } from "../voyage/itineraire";
import { HEURES_DE_MARCHE, kmParHeureEnMer, rythmeTenu, vitesseDuMoyen } from "../voyage/vitesse";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { deriveSeed } from "./seed";
import { VOIX } from "./voixListe";
import type { AbstractWorld, WorldLink } from "./world";

/**
 * V4-46 (specs/vie-du-monde.md §8.1) — les nouvelles voyagent à la vitesse des
 * routes : à cheval sur terre, à la voile en mer, par le réseau des voyages
 * (ADR 0139), plus lentement l'hiver et là où la guerre ou la maladie coupe
 * les chemins. En route elles se déforment, puis une suivante les corrige ; et
 * qui arrive avant elles peut les annoncer. Module PUR.
 */

/** Le temps qu'une nouvelle met à partir : on la vérifie, on l'écrit, on trouve qui la porte. Qui part aussitôt à cheval arrive avant elle. */
export const HEURES_DE_DEPART = 24;
/**
 * V4-344 (specs/societes.md §8.7) — le message au loin : deux capitales qui ont
 * chacune un mage se parlent dans la journée. Le reste du pays l'apprend
 * ensuite par ses routes, depuis sa capitale.
 */
export const HEURES_DU_MESSAGE = 8;
/** L'hiver : la neige et la boue sur terre, les tempêtes en mer. */
const HIVER: Record<WorldLink["kind"], number> = { road: 1.25, trail: 1.5, sea: 2 };
/** On contourne une ville en guerre ; on évite une ville malade. */
const GUERRE = 1.5;
const EPIDEMIE = 2;
/** Une étape de voyage : l'unité des portées écrites en « sauts » avant les routes. */
const HEURES_PAR_SAUT = 36;

/** Les villes que la guerre ou l'épidémie ferme à moitié, lues dans le présent de l'histoire. */
export function villesTroublees(world: AbstractWorld, resume: HistorySummary | null | undefined): { guerre: ReadonlySet<string>; epidemie: ReadonlySet<string> } {
  const present = resume?.present;
  const enGuerre = new Set((present?.states ?? []).filter((s) => s[2] !== null).map((s) => s[0]));
  return {
    guerre: new Set(world.sites.filter((s) => s.stateId !== null && enGuerre.has(s.stateId)).map((s) => s.id)),
    epidemie: new Set((present?.towns ?? []).filter((t) => t[2] !== null && t[2][1] === null).map((t) => t[0])),
  };
}

/** Le temps d'un tronçon, en heures de l'horloge : un cheval ne marche que le jour, un navire vogue jour et nuit. */
function heuresDuLien(world: AbstractWorld, link: WorldLink, hiver: boolean): number {
  const lenteur = hiver ? HIVER[link.kind] : 1;
  if (link.kind === "sea") return (link.distanceKm / kmParHeureEnMer()) * lenteur;
  const kmParHeure = vitesseDuMoyen(rythmeTenu("normal", terrainDuLien(world, link), link.kind === "road"), "monture");
  return ((link.distanceKm / kmParHeure) * 24 * lenteur) / HEURES_DE_MARCHE;
}

/**
 * Le délai d'une nouvelle entre `siteId` et chaque ville du réseau, en heures,
 * départ compris (0 pour la ville même) ; une ville hors du réseau n'y est
 * pas : rien n'y parvient. Les liens vont dans les deux sens : le délai vers
 * une ville est aussi celui depuis elle. L'hiver ralentit tout. `mages` : les
 * capitales qui s'écrivent de mage à mage, sans route ni saison.
 */
export function heuresDesNouvelles(world: AbstractWorld, siteId: string, p: { hiver?: boolean; resume?: HistorySummary | null; mages?: ReadonlySet<string> } = {}): Map<string, number> {
  const { guerre, epidemie } = villesTroublees(world, p.resume);
  const voisins = new Map<string, { vers: string; heures: number }[]>();
  for (const l of liensDeVoyage(world)) {
    const freins = (epidemie.has(l.a) || epidemie.has(l.b) ? EPIDEMIE : 1) * (guerre.has(l.a) || guerre.has(l.b) ? GUERRE : 1);
    const heures = heuresDuLien(world, l, p.hiver === true) * freins;
    voisins.set(l.a, [...(voisins.get(l.a) ?? []), { vers: l.b, heures }]);
    voisins.set(l.b, [...(voisins.get(l.b) ?? []), { vers: l.a, heures }]);
  }
  const best = new Map([[siteId, 0]]);
  const ouvert = new Set([siteId]);
  const mages = p.mages ?? new Set<string>();
  while (ouvert.size > 0) {
    let ici = "";
    let h = Infinity;
    for (const id of ouvert) if (best.get(id)! < h || (best.get(id)! === h && id < ici)) [ici, h] = [id, best.get(id)!];
    ouvert.delete(ici);
    const parMage = mages.has(ici) ? [...mages].filter((id) => id !== ici).map((vers) => ({ vers, heures: HEURES_DU_MESSAGE })) : [];
    for (const v of [...(voisins.get(ici) ?? []), ...parMage]) {
      if (h + v.heures >= (best.get(v.vers) ?? Infinity)) continue;
      best.set(v.vers, h + v.heures);
      ouvert.add(v.vers);
    }
  }
  // De capitale à capitale, le mage est sur place : personne n'attend un cavalier.
  const depart = (id: string) => (mages.has(siteId) && mages.has(id) && best.get(id) === HEURES_DU_MESSAGE ? 0 : HEURES_DE_DEPART);
  return new Map([...best].map(([id, h]) => [id, id === siteId ? 0 : Math.round(h + depart(id))]));
}

/** La distance d'une nouvelle en étapes, pour les portées (« la région » : trois) : une au moins hors de la ville même. */
export function etapesDesHeures(heures: number): number {
  return heures <= 0 ? 0 : Math.max(1, Math.round((heures - HEURES_DE_DEPART) / HEURES_PAR_SAUT));
}

/**
 * Ce que la scène garde des délais vers la ville où l'on est, par page de
 * ville : `null` pour une ville de la carte que rien ne relie. Une ville
 * absente n'est pas sur la carte : son délai suit l'arbre des lieux, comme
 * avant V4-46. Recalculé en changeant de ville, et chaque mois (la saison).
 */
export const zDelaisDeNouvelles = z.object({
  cityId: z.string().min(1).max(64),
  week: z.number().int(),
  heures: z.record(z.string().min(1).max(64), z.number().int().min(0).max(1_000_000).nullable()),
  /** V4-325 : le délai depuis la capitale de l'État dont dépend la ville, `null` si rien n'en vient ; absent hors carte, ou sans État. */
  trone: z.number().int().min(0).max(1_000_000).nullable().optional(),
  /** V4-325 : où tombe l'année au calendrier (`troneEnVille.ts`) ; absent sans date réglée au jour. */
  annee: z.object({ an: z.number().int(), premierJour: z.number().int(), longueur: z.number().int().positive() }).optional(),
  /** V4-347 : au réglage `parole` vivant, les pages des villes du même État, et les villes qu'on vient de prendre (`gagnee` : par le nôtre). */
  parole: z
    .object({
      memeEtat: z.array(z.string().min(1).max(64)).max(500),
      defaites: z.array(z.object({ cityId: z.string().min(1).max(64), ville: z.string().min(1).max(120), an: z.number().int(), vainqueur: z.string().min(1).max(160), perdue: z.boolean(), gagnee: z.boolean() })).max(20),
    })
    .optional(),
});
export type DelaisDeNouvelles = z.infer<typeof zDelaisDeNouvelles>;
/** Au bout de quatre semaines, on relit la carte : la saison ou la guerre ont pu changer. */
export const SEMAINES_DE_VALIDITE = 4;

export function delaisPerimes(delais: DelaisDeNouvelles | undefined, cityId: string, week: number): boolean {
  return !delais || delais.cityId !== cityId || week < delais.week || week - delais.week >= SEMAINES_DE_VALIDITE;
}

/** Le délai vers la ville `cityId` : des heures, `null` si rien n'y parvient, `undefined` si la carte ne le dit pas. */
export function delaiConnu(delais: DelaisDeNouvelles | undefined, ici: string | null, cityId: string): number | null | undefined {
  return delais && delais.cityId === ici ? delais.heures[cityId] : undefined;
}

// --- La déformation, puis la correction ------------------------------------

export const VERSIONS_DE_NOUVELLE = ["fidele", "exageree", "attenuee", "mauvais_lieu"] as const;
export type VersionDeNouvelle = (typeof VERSIONS_DE_NOUVELLE)[number];

const unit = (seed: number): number => seed / 0x100000000;

/**
 * Comment la nouvelle `id` se raconte dans la ville `ici`, à graine fixe :
 * d'autant plus déformée qu'elle vient de loin. Une nouvelle déformée est
 * corrigée une à trois semaines plus tard (`corrigeeApres`).
 */
export function versionDeLaNouvelle(id: string, ici: string, etapes: number | null): { version: VersionDeNouvelle; corrigeeApres: number } {
  const tirage = deriveSeed(0, "nouvelle", id, ici);
  const chance = Math.min(0.6, 0.08 + 0.06 * (etapes ?? 6));
  if (unit(tirage) >= chance) return { version: "fidele", corrigeeApres: 0 };
  return { version: VERSIONS_DE_NOUVELLE[1 + (deriveSeed(tirage, "sorte") % 3)]!, corrigeeApres: 1 + (deriveSeed(tirage, "correction") % 3) };
}

const sansPoint = (s: string): string => s.replace(/[.\s]+$/, "");

/** Ce qu'on entend ici. `autreVille` : la ville qu'on nomme par erreur ; sans elle, la nouvelle arrive exagérée. */
export function phraseDeLaNouvelle(p: { ville: string; phrase: string; version: VersionDeNouvelle; autreVille: string | null }): string {
  const lieu = p.version === "mauvais_lieu" && p.autreVille ? p.autreVille : p.ville;
  const fait = sansPoint(p.phrase);
  const dit = p.version === "attenuee" ? `${fait}, mais ce serait peu de chose` : p.version === "exageree" || (p.version === "mauvais_lieu" && !p.autreVille) ? `${fait}, et pire encore` : fait;
  return `Une rumeur arrive de ${lieu} : « ${dit}. »`;
}

/** La nouvelle suivante, qui contredit la première. */
export function phraseDeLaCorrection(p: { ville: string; phrase: string; version: Exclude<VersionDeNouvelle, "fidele">; autreVille: string | null }): string {
  const vrai = `« ${sansPoint(p.phrase)}. »`;
  if (p.version === "mauvais_lieu" && p.autreVille) return `On s'était trompé de ville : c'est à ${p.ville}, et non à ${p.autreVille}, que cela s'est passé : ${vrai}`;
  return p.version === "attenuee" ? `Des voyageurs venus de ${p.ville} disent que l'affaire était plus grave qu'on ne le croyait ici : ${vrai}` : `Des voyageurs venus de ${p.ville} disent qu'on avait exagéré : ${vrai}`;
}

// --- Ce que le personnage sait, et que l'on ignore encore ici ---------------

/** Les nouvelles que le personnage a vues ou entendues, et peut porter ailleurs. */
export const zNouvelleSue = z.object({
  /** L'événement (`ev-…`). */
  id: z.string().min(1).max(120),
  key: z.string().min(1).max(60),
  /** La page de la ville où cela s'est passé, et son nom. */
  cityId: z.string().min(1).max(64),
  ville: z.string().min(1).max(120),
  phrase: z.string().min(1).max(300),
  /** L'heure de jeu du fait. */
  heure: z.number().int(),
  /** Les villes où le personnage l'a annoncée avant que la route ne l'apporte. */
  dites: z.array(z.string().min(1).max(64)).max(20).default([]),
  /** V4-347 : la voix par laquelle il l'a sue ; absente de ce qu'il a vu, et au réglage `parole` simple. */
  voix: z.enum(VOIX).optional(),
});
export type NouvelleSue = z.infer<typeof zNouvelleSue>;
/** Une nouvelle que le personnage portera quand elle lui aura été dite (V4-222 : elle attend dans la réserve du tamis). */
export const zNouvelleQuIlPorterait = zNouvelleSue.omit({ dites: true });
export type NouvelleQuIlPorterait = z.infer<typeof zNouvelleQuIlPorterait>;
export const NOUVELLES_SUES_MAX = 12;
/** Une nouvelle de plus d'une saison n'en est plus une. */
const HEURES_DE_FRAICHEUR = 24 * 91;

export function apprendreLesNouvelles(sues: readonly NouvelleSue[] | undefined, neuves: readonly NouvelleSue[], heure: number): NouvelleSue[] {
  const deja = new Set((sues ?? []).map((n) => n.id));
  return [...(sues ?? []), ...neuves.filter((n) => !deja.has(n.id))].filter((n) => heure - n.heure < HEURES_DE_FRAICHEUR).slice(-NOUVELLES_SUES_MAX);
}

export interface NouvelleEnAvance {
  nouvelle: NouvelleSue;
  /** Dans combien d'heures la route l'apportera ; `null` : jamais. */
  dans: number | null;
}

/** Ce que le personnage sait et que la ville où il est ignore encore, à cette heure. */
export function nouvellesEnAvance(p: { sues: readonly NouvelleSue[] | undefined; delais: DelaisDeNouvelles | undefined; cityId: string | null; heure: number; /** V4-347 : combien de fois son délai de route met une nouvelle qu'on tait ici. */ retard?: (n: NouvelleSue) => number }): NouvelleEnAvance[] {
  if (!p.cityId) return [];
  return (p.sues ?? []).flatMap((nouvelle) => {
    if (nouvelle.cityId === p.cityId || nouvelle.dites.includes(p.cityId!) || p.heure - nouvelle.heure >= HEURES_DE_FRAICHEUR) return [];
    const delai = delaiConnu(p.delais, p.cityId, nouvelle.cityId);
    // Sans carte, on ne sait pas qui va le plus vite : le personnage n'a pas d'avance.
    if (delai === undefined) return [];
    const dans = delai === null ? null : nouvelle.heure + delai * (p.retard?.(nouvelle) ?? 1) - p.heure;
    return dans === null || dans > 0 ? [{ nouvelle, dans }] : [];
  });
}

const norme = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

const ANNONCER = /\b(annonce|annoncer|raconte|raconter|apprends|apprendre|previens|prevenir|avertis|avertir|informe|informer|rapporte|rapporter|explique|expliquer|dis|dire|crie|crier|alerte|alerter|nouvelles?)\b/;
/** Les mots qui désignent chaque sorte de fait. */
const MOTS: Record<string, RegExp> = {
  emeute: /\b(emeutes?|revoltes?|soulevements?)\b/,
  incendie: /\b(incendies?|feu|brule)\b/,
  epidemie: /\b(epidemies?|fievres?|maladies?|peste)\b/,
  foire: /\bfoires?\b/,
  execution_publique: /\b(executions?|execute|pendu|decapite)\b/,
  mort_notable: /\b(mort|morte|deces|notable)\b/,
  disette: /\b(disette|famine|pain|grain)\b/,
  complot_decouvert: /\b(complots?|conspirations?)\b/,
  refugies: /\brefugies?\b/,
  defaite: /\b(defaites?|prise|pris|tombee?|conquise?|perdue?)\b/,
};

/** V4-348 — la phrase parle-t-elle d'un fait de cette sorte ? */
export const parleDuFait = (texte: string, key: string): boolean => MOTS[key]?.test(norme(texte)) ?? false;

/** La phrase nomme-t-elle cette ville ? */
export function nommeLaVille(texte: string, ville: string): boolean {
  const v = norme(ville);
  return v.length >= 3 && ` ${norme(texte)} `.includes(` ${v} `);
}

/**
 * La nouvelle que cette phrase annonce, parmi celles qu'on ignore ici : un
 * verbe qui annonce, et la ville ou la chose nommée. « J'apporte des nouvelles »
 * suffit quand il n'y en a qu'une. Une question ou une négation n'annonce rien.
 */
export function nouvelleAnnoncee(texte: string, enAvance: readonly NouvelleEnAvance[]): NouvelleEnAvance | null {
  const t = norme(texte);
  if (enAvance.length === 0 || !ANNONCER.test(t) || /\?\s*["»]?\s*$/.test(texte) || /\b(ne|n'\w*) ?(dis|raconte|annonce|parle|previens|\w+) (rien|pas)\b/.test(t)) return null;
  const notes = enAvance.map((e) => {
    const nommee = nommeLaVille(texte, e.nouvelle.ville);
    const dite = MOTS[e.nouvelle.key]?.test(t) ?? false;
    return { e, note: (nommee ? 1 : 0) + (dite ? 2 : 0) };
  });
  const mieux = notes.reduce((a, b) => (b.note > a.note ? b : a));
  if (mieux.note > 0) return mieux.e;
  return enAvance.length === 1 && /\bnouvelles?\b/.test(t) ? enAvance[0]! : null;
}

/** Les faits dont on se garde quand on les apprend à temps : la nouvelle vaut un vrai service. */
const UTILES: ReadonlySet<string> = new Set(["epidemie", "disette", "emeute", "refugies"]);
export const nouvelleUtile = (key: string): boolean => UTILES.has(key);

/** Le personnage l'a dite ici : la ville la sait. */
export function marquerLAnnonce(sues: readonly NouvelleSue[], id: string, cityId: string): NouvelleSue[] {
  return sues.map((n) => (n.id === id && !n.dites.includes(cityId) ? { ...n, dites: [...n.dites, cityId].slice(-20) } : n));
}

const jours = (h: number): string => {
  const n = Math.max(1, Math.ceil(h / 24));
  return `${n} jour${n > 1 ? "s" : ""}`;
};

/** Pour le MJ seul : ce que les gens d'ici ne peuvent pas savoir. */
export function phraseDeLIgnorance(e: NouvelleEnAvance): string {
  return `Personne ici ne sait encore ce qui s'est passé à ${e.nouvelle.ville} (« ${sansPoint(e.nouvelle.phrase)}. ») : ${e.dans === null ? "aucune route n'en apportera la nouvelle" : `la nouvelle n'arrivera pas avant ${jours(e.dans)}`}. Aucun présent n'en parle ni n'y fait allusion ; seul le personnage peut l'apprendre aux gens.`;
}

/** Le fait établi du tour où il l'annonce. */
export function phraseDeLAnnonce(n: NouvelleSue): string {
  return `Le personnage annonce ce qui s'est passé à ${n.ville} : « ${sansPoint(n.phrase)}. » Personne ici ne le savait ; la nouvelle va courir la ville, et l'on se souviendra de qui l'a apportée.`;
}
