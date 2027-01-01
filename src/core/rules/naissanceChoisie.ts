import { z } from "zod";
import { deriveSeed } from "../worldgen/seed";
import { refusDeLOrigine, terreALaNaissance, type TerreDeNaissance } from "../worldgen/terreDeNaissance";
import type { CompetenceDuJeu } from "./competences";
import { refusDesDons, type DonPorte } from "./dons";
import { FOYERS, type Foyer } from "./foyers";
import { heuresDeDepart, naitre, partageDesHeures, type JeuDeNaissance, type Naissance, type Ne, type OrigineDuJeu } from "./naitre";
import { direLePasse, type EspeceANaitre, type PersonnageNe } from "./personnageNe";
import { jeuDansCeMonde, type ReglagesDeNaissance } from "./reglagesDeNaissance";

/**
 * V5-26 (`specs/regles-sans-classes.md` §5) — la naissance qu'une personne
 * choisit à l'écran de création. Le navigateur s'en sert pour dire au fur et à
 * mesure ce qui reste et ce qui ne se peut pas ; le serveur refait le même
 * calcul avant d'écrire quoi que ce soit. Module PUR.
 */
const zCle = z.string().min(1).max(240);
const zFoyerChoisi = z.object({ home: z.enum(FOYERS), origin: zCle, choices: z.array(zCle).max(12).default([]), lore: zCle.optional() }).strict();
export const zNaissanceChoisie = z
  .object({
    prenom: z.string().trim().min(1, "Un prénom est nécessaire.").max(100),
    nom: z.string().trim().max(100).default(""),
    genre: z.enum(["feminine", "masculine", "neutral", "unspecified"]).default("unspecified"),
    espece: zCle.nullable(),
    /** L'autre parent de sang, d'une autre espèce ; absent : la même. */
    autreParent: zCle.optional(),
    age: z.number().int().min(1).max(100_000),
    /** La page de la ville de naissance ; `null` : ailleurs, la table en décide. */
    ville: z.guid().nullable(),
    foyers: z.array(zFoyerChoisi).min(1).max(2),
    jeunesse: zCle.nullable(),
    libres: z.record(zCle, z.number().min(0).max(1e9)),
    dons: z.array(z.object({ key: zCle, of: zCle.optional() }).strict()).max(20),
  })
  .strict();
export type NaissanceChoisie = z.infer<typeof zNaissanceChoisie>;

/** D'où vient le hasard d'une naissance : la partie et le nom. La même personne naît toujours pareille, qu'on regarde l'aperçu ou qu'on valide. */
export const idDeNaissance = (graine: number, n: Pick<NaissanceChoisie, "prenom" | "nom">): string => `cree:${deriveSeed(graine, "naissance", n.prenom.trim().toLowerCase(), n.nom.trim().toLowerCase())}`;

export interface Berceau {
  /** Les règles entières : ce que le monde ferme s'en retire ici. */
  jeu: JeuDeNaissance;
  especes: readonly EspeceANaitre[];
  reglages: ReglagesDeNaissance;
  graine: number;
  /** Ce que le monde sait de la ville choisie, avec toute sa mémoire. */
  terre: TerreDeNaissance | null;
  /** L'année en cours ; `null` : le calendrier du monde ne la dit pas. */
  annee: number | null;
}

/** L'âge adulte de son espèce ; dix-huit ans quand rien ne le dit. */
export const adulteDe = (especes: readonly EspeceANaitre[], cle: string | null): number => especes.find((e) => e.key === cle)?.adulte ?? 18;
/** L'âge d'un départ ordinaire : un peu passé la majorité. */
export const ageOrdinaire = (adulte: number): number => Math.round((adulte * 20) / 18);

export function naissanceDe(n: NaissanceChoisie, b: Berceau): Naissance {
  const donsDe = (cle: string | null) => (b.especes.find((e) => e.key === cle)?.gifts ?? []).filter((k) => b.jeu.dons.some((d) => d.key === k));
  return {
    id: idDeNaissance(b.graine, n),
    age: n.age,
    adulte: adulteDe(b.especes, n.espece),
    sang: { species: n.espece, ...(n.autreParent && n.autreParent !== n.espece ? { parents: [{ species: n.espece }, { species: n.autreParent }] } : {}) },
    foyers: n.foyers,
    jeunesse: n.jeunesse,
    libres: n.libres,
    dons: n.dons,
    donsDeLEspece: donsDe(n.espece),
    budget: b.reglages.gift_budget,
    heures: b.reglages.starting_hours,
    canalisation: b.reglages.channeling,
  };
}

export function naitreCommeChoisi(n: NaissanceChoisie, b: Berceau): { refus: string[] } | { ne: Ne } {
  const jeu = jeuDansCeMonde(b.jeu, b.reglages.channeling);
  const refus = [
    ...(n.espece !== null && !b.especes.some((e) => e.key === n.espece) ? ["Cette espèce n'existe pas dans ces règles."] : []),
    ...(n.autreParent && !b.especes.some((e) => e.key === n.autreParent) ? ["L'espèce de l'autre parent n'existe pas dans ces règles."] : []),
  ];
  const essai = naitre(naissanceDe(n, b), jeu, terreALaNaissance(b.terre, b.annee === null ? null : { annee: b.annee - n.age, adulte: adulteDe(b.especes, n.espece) }));
  return "refus" in essai || refus.length > 0 ? { refus: [...refus, ...("refus" in essai ? essai.refus : [])] } : essai;
}

/** Les heures à répartir librement : tout ce qui n'est ni l'enfance ni l'apprentissage. */
export function heuresLibres(n: Pick<NaissanceChoisie, "age" | "espece" | "jeunesse">, b: Pick<Berceau, "especes" | "reglages">): number {
  const h = partageDesHeures(b.reglages.starting_hours ?? heuresDeDepart(n.age, adulteDe(b.especes, n.espece)));
  return h.libres + (n.jeunesse === null ? h.jeunesse : 0);
}

/** Une répartition qui tient debout, pour qui ne veut pas choisir : tenir, se protéger, et poursuivre son apprentissage. */
export function repartitionConseillee(jeu: Pick<JeuDeNaissance, "competences">, total: number, jeunesse: string | null): Record<string, number> {
  const trouver = (f: (c: CompetenceDuJeu) => boolean | undefined) => jeu.competences.find(f)?.key;
  const cles = [trouver((c) => c.core === "vigor"), trouver((c) => c.roles?.includes("armor")) ?? trouver((c) => c.core === "reflexes"), jeunesse ?? trouver((c) => (c.weapons?.length ?? 0) > 0)].flatMap((k) => k ?? []);
  const part = Math.floor(total / Math.max(1, cles.length));
  // Ce que le partage laisse va à la première : aucune heure ne se perd.
  return cles.reduce<Record<string, number>>((r, k, i) => ({ ...r, [k]: (r[k] ?? 0) + part + (i === 0 ? total - part * cles.length : 0) }), {});
}

/** Pourquoi ajouter ce don maintenant ne se peut pas ; vide : il se peut. Une tare qui paie déjà un don ne s'enlève pas sans le dire : le refus de l'ensemble le dit. */
export function refusDeCeDon(don: DonPorte, choisis: readonly DonPorte[], recus: readonly DonPorte[], b: Pick<Berceau, "jeu" | "reglages">): string[] {
  const avant = new Set(refusDesDons(b.jeu.dons, b.jeu.competences, { choisis, recus, budget: b.reglages.gift_budget }));
  const nomme = b.jeu.dons.find((d) => d.key === don.key)?.choose && don.of === undefined;
  return refusDesDons(b.jeu.dons, b.jeu.competences, { choisis: [...choisis, don], recus, budget: b.reglages.gift_budget }).filter((r) => !avant.has(r) && !(nomme && r.includes("demande de nommer")));
}

/** Chaque origine, avec ce qui l'empêche ici et chez qui on peut y grandir. */
export const foyersPossibles = (o: Pick<OrigineDuJeu, "raised_by">): Foyer[] => FOYERS.filter((f) => (f !== "none" && f !== "institution") || o.raised_by?.includes(f));
export const originesDIci = (b: Berceau): { origine: OrigineDuJeu; refus: string | null }[] =>
  jeuDansCeMonde(b.jeu, b.reglages.channeling).origines.map((origine) => ({ origine, refus: refusDeLOrigine(origine, b.terre) }));

/** La personne née, dans la forme des personnages tirés au sort (V5-52) : la suite de la création est la même. */
export function personneChoisie(n: NaissanceChoisie, b: Berceau, ville: string | null): { refus: string[] } | { personne: PersonnageNe } {
  const essai = naitreCommeChoisi(n, b);
  if ("refus" in essai) return essai;
  const dernier = n.foyers[n.foyers.length - 1]!;
  const nomme = (cle: string, l: readonly { key: string; name: string }[]) => l.find((x) => x.key === cle)?.name ?? cle;
  const description = [
    ...(ville ? [`Lieu de naissance : ${ville}.`] : []),
    ...n.foyers.map((f, i) => `${i > 0 ? "Puis " : ""}${direLePasse(f.home, n.prenom, nomme(f.origin, b.jeu.origines))}`),
    ...(essai.ne.pourquoi ? [`Pendant son enfance, en ${essai.ne.pourquoi[0]} : ${essai.ne.pourquoi[1]}.`] : []),
    ...(n.jeunesse ? [`Ses années de jeunesse sont allées à ceci : ${nomme(n.jeunesse, b.jeu.competences)}.`] : []),
  ].join(" ");
  return {
    personne: {
      origine: dernier.origin,
      compteur: 0,
      especeKey: n.espece,
      givenName: n.prenom,
      familyName: n.nom,
      gender: n.genre,
      age: n.age,
      home: dernier.home,
      homes: n.foyers.map(({ home, origin }) => ({ home, origin })),
      ne: essai.ne,
      description,
    },
  };
}
