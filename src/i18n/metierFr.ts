import { pluriel } from "@/src/i18n/devoirsFr";
import { formatCpFr } from "@/src/i18n/fr";
import { phraseDuSecours, phraseDuTravail } from "@/src/i18n/travailFr";
import type { IssueDeLEntree, Offre, SuiteDuMetier } from "@/src/core/rules/metier";
import type { Emploi, GenreDEmploi, Metier } from "@/src/core/rules/metierEtat";
import type { PorteDuSecours, Secteur } from "@/src/core/worldgen/travail";
import type { TravailDeLaPage } from "@/src/core/worldgen/travailEnVille";

/**
 * V4-334 — le travail et le secours, dits : au récit (« le personnage ») et sur
 * la carte « Ton travail » (« tu »). Aucun genre écrit : des tournures qui
 * valent pour toute personne.
 */

const OU: Readonly<Record<Secteur, string>> = { land: "aux champs", wilds: "au bois et à l'eau", mines: "à la mine", workshops: "à l'atelier", trade: "au négoce" };

/** « Aux champs : à gages, 2 pa la journée. » */
function direLeGenre(g: Offre["genres"][number]): string {
  const prix = formatCpFr(g.gageCp);
  switch (g.genre) {
    case "hired":
      return `à gages, ${prix} la journée`;
    case "own":
      return `à son compte, environ ${prix} la journée`;
    case "unlicensed":
      return `à son compte sans en avoir le droit, environ ${prix} la journée, au risque d'être vu`;
    case "piece":
      return `à la pièce pour un marchand, ${prix} par journée d'ouvrage, payées quand il est rendu`;
    case "commons":
      return "les journées dues à la commune, contre sa part";
  }
}
const FERME: Readonly<Record<NonNullable<Offre["ferme"]>, string>> = {
  tenancy: "la terre s'y prend à part de fruits, pour des années, et personne n'embauche à la journée",
  family: "on y travaille en famille, et l'on n'a pas besoin d'autres bras",
  reserved: "ce métier revient à qui y est né",
  bonded: "la main asservie fait l'ouvrage ; on n'y cherche que des gens qui savent se faire obéir",
  skill: "chacun y travaille pour son compte, et il faut savoir le métier",
  commons: "tout y est à la commune, et il faut en être",
};
function direLEntree(o: Offre): string {
  if (!o.entree) return "";
  if (o.entree.par === "commons") return " ; l'assemblée accueille qui a vécu là une lune";
  return o.entree.par === "guild" ? ` ; la guilde reçoit qui montre un ouvrage et paie ${formatCpFr(o.entree.droitCp)}` : ` ; le permis coûte ${formatCpFr(o.entree.droitCp)}`;
}
const majuscule = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;
export const phraseDeLOffre = (o: Offre): string => `${majuscule(OU[o.secteur])} : ${o.genres.length > 0 ? o.genres.map(direLeGenre).join(", ou ") : (o.ferme ? FERME[o.ferme] : "on n'y exerce qu'en en ayant le droit")}${direLEntree(o)}.`;

/** Ce qu'on répond à qui cherche du travail : comment on travaille ici, ce qui s'offre, et sur quoi compter sans travail. */
export function phraseDuMarcheDuTravail(t: TravailDeLaPage, offres: readonly Offre[]): string {
  return [phraseDuTravail(Object.fromEntries(t.regimes.map((r) => [r.secteur, r.regime])), t.ville.poids), ...offres.map(phraseDeLOffre), phraseDuSecours(t.portes)].filter((x): x is string => x !== null).join(" ");
}

const AU_TRAVAIL: Readonly<Record<GenreDEmploi, string>> = { hired: "à gages", own: "à son compte", unlicensed: "à son compte, sans en avoir le droit", piece: "à la pièce", commons: "pour la commune" };
const PORTE_DONNE: Readonly<Record<PorteDuSecours, string>> = {
  common_share: "La commune donne sa part au personnage",
  dole: "On donne au personnage le grain des gens inscrits",
  guild_chest: "La caisse de la guilde soutient le personnage",
  temple_share: "Le temple nourrit le personnage",
  kin: "Les siens recueillent le personnage",
  alms: "On fait l'aumône au personnage",
};

export const METIER_FR = {
  prend: (e: Emploi) => `Le personnage travaille désormais ${OU[e.secteur]}, ${AU_TRAVAIL[e.genre]} : ${e.genre === "commons" ? "il y gagne sa part, de quoi vivre pauvrement" : e.genre === "piece" ? `l'ouvrage demande ${pluriel(e.jours ?? 1, "journée")}, et se paie ${formatCpFr(e.gageCp * (e.jours ?? 1))} une fois rendu` : `${formatCpFr(e.gageCp)} par journée faite ici`}.`,
  rienDeTel: "Rien ici ne répond à ce que cherche le personnage.",
  pris: "Le personnage doit déjà ses journées ailleurs : personne ne peut compter sur lui.",
  quitte: (e: Emploi) => (e.genre === "piece" ? "Le personnage rend l'ouvrage inachevé, et n'est pas payé." : "Le personnage quitte son travail."),
  pasDEntree: "Il n'y a ici ni guilde, ni permis, ni assemblée qui doive recevoir le personnage pour cela.",
  entree: {
    recu: (o: Offre) => (o.entree?.par === "commons" ? "L'assemblée accueille le personnage : il est désormais des leurs, doit ses journées et reçoit sa part." : o.entree?.par === "guild" ? `L'ouvrage est bon, le droit de ${formatCpFr(o.entree.droitCp)} est payé : la guilde reçoit le personnage, qui peut exercer à son compte.` : `Le personnage paie ${formatCpFr(o.entree?.par === "permit" ? o.entree.droitCp : 0)} et reçoit son permis.`),
    ouvrage_refuse: () => "Les maîtres tournent l'ouvrage entre leurs mains et le rendent : pas encore. Il faudra attendre une lune pour en montrer un autre.",
    trop_tot: () => "Les maîtres ont déjà vu un ouvrage du personnage il y a peu : ils n'en regarderont pas d'autre avant une lune.",
    bourse: (o: Offre) => `Le personnage n'a pas le droit d'entrée, ${formatCpFr(o.entree && "droitCp" in o.entree ? o.entree.droitCp : 0)}.`,
    nuits: () => "L'assemblée ne connaît pas encore le personnage : elle n'accueille que qui a passé une lune parmi eux.",
  } satisfies Record<IssueDeLEntree, (o: Offre) => string>,
  secours: (porte: PorteDuSecours, cp: number) => `${PORTE_DONNE[porte]} : de quoi tenir une semaine, ${formatCpFr(cp)}.`,
  pasDansLeBesoin: "On regarde le personnage : qui a un travail, ou de quoi vivre une semaine, n'a rien à demander.",
  dejaSecouru: "On a déjà aidé le personnage il y a moins d'une semaine.",
  aucunePorte: "Personne ici n'a de porte à ouvrir au personnage.",
} as const;

export function phraseDeLaSuiteDuMetier(s: SuiteDuMetier): string {
  switch (s.quoi) {
    case "paye":
      return s.emploi.genre === "commons" ? `La commune donne au personnage sa part pour ${pluriel(s.jours, "journée")} : ${formatCpFr(s.cp)}.` : `${majuscule(OU[s.emploi.secteur])}, le personnage gagne ${formatCpFr(s.cp)} pour ${pluriel(s.jours, "journée")}.`;
    case "rendu":
      return `Le personnage rend son ouvrage : le marchand en donne ${formatCpFr(s.cp)}.`;
    case "renvoye":
      return "On n'a plus vu le personnage à son travail : la place est prise.";
    case "vu":
      return "On a vu le personnage exercer sans en avoir le droit. Il ne peut plus continuer ainsi.";
  }
}

export type CleDeGesteDuMetier = "embaucher" | "exercer" | "piece" | "commune" | "entrer" | "quitter" | "secours";
export interface LigneDeMetier {
  /** La première ligne seule nomme la ville. */
  ville?: string;
  texte: string;
  gestes: { cle: CleDeGesteDuMetier; phrase: string }[];
}

const PRENDRE: Readonly<Partial<Record<GenreDEmploi, { cle: CleDeGesteDuMetier; phrase: (s: Secteur) => string }>>> = {
  hired: { cle: "embaucher", phrase: (s) => (s === "workshops" ? "Je m'embauche à l'atelier, chez un maître." : `Je m'embauche ${OU[s]}.`) },
  own: { cle: "exercer", phrase: (s) => `J'exerce mon métier ${OU[s]}, à mon compte.` },
  piece: { cle: "piece", phrase: () => "Je prends de l'ouvrage à la pièce chez un marchand." },
  commons: { cle: "commune", phrase: () => "Je donne mes journées à la commune." },
};

/** Son travail du moment, sinon ce qui s'offre ici ; exercer sans droit n'est jamais proposé, seulement possible à qui le dit. */
export function lignesDuMetier(m: Metier, p: { ici: { cityId: string; offres: readonly Offre[]; secourable: boolean } | null; villeDe: (id: string) => string }): LigneDeMetier[] {
  const e = m.emploi;
  if (e) {
    const texte = e.genre === "piece" ? `Un ouvrage à la pièce : ${e.faits} journées faites sur ${e.jours}.` : `Tu travailles ${OU[e.secteur]}, ${AU_TRAVAIL[e.genre].replace("son compte", "ton compte")} : ${e.genre === "commons" ? "ta part" : formatCpFr(e.gageCp)} par journée passée ici.`;
    return [{ ville: p.villeDe(e.cityId), texte, gestes: p.ici?.cityId === e.cityId ? [{ cle: "quitter", phrase: "Je quitte mon travail." }] : [] }];
  }
  if (!p.ici) return [];
  const ville = p.villeDe(p.ici.cityId);
  const lignes: LigneDeMetier[] = p.ici.offres
    .filter((o) => o.genres.length > 0 || o.entree)
    .map((o, i) => ({
      ...(i === 0 ? { ville } : {}),
      texte: phraseDeLOffre({ ...o, genres: o.genres.filter((g) => g.genre !== "unlicensed") }).replace("son compte", "ton compte"),
      gestes: [
        ...o.genres.flatMap((g) => (PRENDRE[g.genre] ? [{ cle: PRENDRE[g.genre]!.cle, phrase: PRENDRE[g.genre]!.phrase(o.secteur) }] : [])),
        ...(o.entree ? [{ cle: "entrer" as const, phrase: o.entree.par === "guild" ? `Je montre mon ouvrage à la guilde, ${OU[o.secteur]}.` : o.entree.par === "permit" ? `Je demande un permis pour exercer ${OU[o.secteur]}.` : "Je demande à l'assemblée de m'accueillir dans la commune." }] : []),
      ],
    }));
  if (p.ici.secourable) lignes.push({ ...(lignes.length === 0 ? { ville } : {}), texte: "Sans travail ni de quoi vivre, tu peux demander du secours.", gestes: [{ cle: "secours", phrase: "Je demande du secours." }] });
  return lignes;
}
