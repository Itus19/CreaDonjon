import type { Ecart } from "../../../rules/donjonsEtat";
import type { Rang } from "../../../rules/rangs";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import type { AbstractWorld } from "../../world";
import type { Artefact } from "../artefacts";
import { DE_LA_PUISSANCE, puissanceAuFond, puissanceDuLieu } from "../grandDonjon";
import type { LieuDAventure } from "../lieuxAventure";
import { contenuDuLieu, type Occupant } from "../pagesDesLieux";
import { alerteDuRang, dangerDuNiveau, indiceDuNiveau, pense, rangDuPersonnage, type Alerte, type Danger } from "./danger";
import { besoinDuGroupe, fondDuLieu, groupesDuNiveau, rapportEntre, type AuFond, type Besoin, type Groupe, type OccupantVivant, type Rapport } from "./ecologie";
import { autresChemins, enigmeDuNiveau, type AutreChemin, type Enigme } from "./enigmes";
import { avecLesEcarts, niveauDe, type Niveau } from "./niveau";
import { profondeurDe } from "./profondeur";
import { apresLaFuite, repeuplementDuNiveau, tracesDesCompagnies, type Alentour, type Passage, type TraceDeCompagnie } from "./retour";
import { tresorDUneCompagnie, tresorsDuNiveau, type Tresor } from "./tresors";

/**
 * V4-357 — un niveau tel qu'on le trouve ce jour-là : ses salles et ce qu'on y
 * a changé, son danger, qui y vit et ce qu'il veut, ce qui s'y cache, et ce
 * que d'autres y ont laissé. Le serveur seul le lit : rien de tout cela n'est
 * dit tel quel à l'écran (règle absolue 5). Module PUR.
 */
export interface GroupeEnVie extends Groupe {
  /** `ambush` : il a fui, et attend au passage le plus étroit ; `salle` dit où. */
  etat: "calm" | "ambush";
  rapports: { de: OccupantVivant; rapport: Rapport; vers: OccupantVivant }[];
  /** Ce qu'il veut ; `null` : il ne pense pas. */
  besoin: Besoin | null;
}

export interface NiveauVivant {
  niveau: Niveau;
  danger: Danger;
  /** Le signe à l'entrée, au réglage `monde` ; `null` : rien ne menace ici, ou le danger est à la mesure du personnage. */
  alerte: Alerte | null;
  groupes: GroupeEnVie[];
  tresors: Tresor[];
  /** Au dernier niveau d'un lieu profond ; dans un lieu d'un seul niveau, ils restent où V4-43 les met. */
  artefacts: Artefact[];
  fond: AuFond | null;
  traces: TraceDeCompagnie[];
  /** V4-358 : l'énigme dont la porte est encore fermée, et tout ce qui l'ouvre autrement. */
  enigme: (Enigme & { chemins: AutreChemin[] }) | null;
}

/** V4-360 — le groupe que mène la puissance d'un grand donjon, au fond ; `null` : ce n'est pas ce niveau-là, ou pas un tel lieu. */
export const groupeDeLaPuissance = (lieu: LieuDAventure, rang: number, profondeur: number): string | null => (puissanceDuLieu(lieu) && rang === profondeur ? `n${rang}-g0` : null);

/** V4-360 — le personnage l'a-t-il vaincue ? Lu sur ce que la scène garde du fond : la salle où elle se tenait est vide. */
export function puissanceVaincue(lieu: LieuDAventure, sources: { world: AbstractWorld; resume: HistorySummary }, ecartsDuNiveau: (rang: number) => readonly Ecart[]): boolean {
  if (!puissanceDuLieu(lieu)) return false;
  const profondeur = profondeurDe(lieu, sources.world, sources.resume);
  const morts = ecartsDuNiveau(profondeur).filter((e) => e.kind === "occupant" && e.how === "killed");
  if (morts.length === 0) return false;
  const chef = groupesDuNiveau(niveauDe(lieu, profondeur, sources)!, lieu, contenuDuLieu(lieu, sources.world, sources.resume), sources).find((g) => g.id === groupeDeLaPuissance(lieu, profondeur, profondeur));
  return morts.some((e) => e.kind === "occupant" && e.room === chef?.salle);
}

export function niveauVivant(p: {
  lieu: LieuDAventure;
  rang: number;
  world: AbstractWorld;
  resume: HistorySummary;
  ecarts: readonly Ecart[];
  jour: number;
  /** Le personnage d'abord (à sa première entrée dans ce niveau), puis ses compagnons. */
  niveaux: readonly number[];
  alentour: Alentour;
  passages?: readonly Passage[];
  /** Ces occupants pensent-ils ? Les gens, toujours ; les autres, selon les fiches que le serveur a tirées. */
  pensent?: (o: Occupant) => boolean;
  /** V4-360 : le personnage a vaincu, au fond, la puissance d'un grand donjon ; le monde ne l'apprendra qu'à l'année suivante. */
  vaincue?: boolean;
}): NiveauVivant | null {
  const { lieu, rang, world, resume, ecarts } = p;
  const tire = niveauDe(lieu, rang, p);
  if (!tire) return null;
  const profondeur = profondeurDe(lieu, world, resume);
  const contenu = contenuDuLieu(lieu, world, resume);
  const monde = world.letalite === "monde";
  const indices = Array.from({ length: profondeur }, (_, k): Rang => indiceDuNiveau(lieu, k + 1, profondeur));
  const traces = tracesDesCompagnies(p.passages ?? [], rang, indices);
  // Une compagnie force les portes qu'elle voit ; un passage caché reste à trouver.
  const forces: Ecart[] = traces.some((t) => t.portes) ? tire.liens.filter((l) => l.acces === "closed").map((l) => ({ kind: "door", link: [tire.salles[l.salles[0]]!.id, tire.salles[l.salles[1]]!.id], how: "forced", day: p.jour })) : [];
  const niveau = avecLesEcarts(tire, [...forces, ...ecarts]);
  const danger = dangerDuNiveau({ lieu, rang, profondeur, letalite: world.letalite, niveaux: p.niveaux, graine: world.seed });

  const deDepart = groupesDuNiveau(tire, lieu, contenu, p);
  const creusePar = puissanceDuLieu(lieu);
  const puissance = creusePar && (!p.vaincue && puissanceAuFond(lieu, resume) ? DE_LA_PUISSANCE[creusePar] : ("vaincue" as const));
  const venu = repeuplementDuNiveau({ puissance, niveau, groupes: deDepart, ecarts, jour: p.jour, repeuplement: world.repeuplement, alentour: p.alentour, graine: world.seed });
  const vivants = [...deDepart.filter((g) => !ecarts.some((e) => e.kind === "occupant" && e.room === g.salle)), ...(venu ? [venu.groupe] : [])];
  const pensent = p.pensent ?? ((o: Occupant) => pense(o, []));
  const partis = new Set<string>();
  const restes = vivants.flatMap((g) => {
    // Qui s'est installé depuis n'a pas connu le personnage d'avant.
    const siens = g === venu?.groupe ? ecarts.filter((e) => e.day >= venu.depuis) : ecarts;
    // V4-360 : celle qui creuse ne quitte pas son fond.
    const suite = apresLaFuite({ niveau, groupe: g, pense: g.id !== groupeDeLaPuissance(lieu, rang, profondeur) && pensent(g.occupant), jour: p.jour, ecarts: siens, graine: world.seed });
    if (suite.etat !== "gone") return [{ ...g, ...suite }];
    partis.add(g.id);
    return [];
  });
  const groupes = restes.map((g): GroupeEnVie => {
    const voisins = restes.filter((x) => x !== g).map((x) => x.occupant);
    return { ...g, rapports: voisins.flatMap((v) => rapportEntre(g.occupant, v) ?? []), besoin: pensent(g.occupant) ? besoinDuGroupe(g.occupant, voisins) : null };
  });

  const tresors = tresorsDuNiveau({ lieu, niveau: tire, profondeur, resume, tenuPar: contenu.occupant === "personne" ? null : contenu.occupant, rangMax: monde ? indices.at(-1)! : rangDuPersonnage(p.niveaux[0] ?? 1) });
  // Qui tenait le niveau est parti avec ce qu'il gardait ; un trésor caché, il ne l'avait pas trouvé.
  const emporte = partis.has(`n${rang}-g0`);
  const videe = new Set(niveau.salles.filter((s) => s.etat.videe).map((s) => s.id));
  const enigme = enigmeDuNiveau(lieu, tire, p);
  const fermee = enigme !== null && niveau.liens.some((l) => l.acces === "closed" && l.salles.every((k) => enigme.porte.includes(niveau.salles[k]!.id)));
  // Le mécanisme dont le piège est parti ne fait plus que revenir à zéro.
  const piegeParti = ecarts.some((e) => e.kind === "trap" && e.room === enigme?.salle);
  return {
    niveau,
    danger,
    alerte: monde && groupes.length > 0 ? alerteDuRang(danger.rang) : null,
    groupes,
    tresors: [...tresors.filter((t) => !(emporte && !t.cache)), ...traces.flatMap((t, k) => (t.perdue ? [tresorDUneCompagnie(tire, t.rang, k)] : []))].filter((t) => !videe.has(t.salle)),
    artefacts: profondeur > 1 && niveau.fond ? contenu.artefacts : [],
    fond: profondeur > 1 && niveau.fond ? (fondDuLieu(lieu, contenu, resume)?.quoi ?? null) : null,
    traces,
    enigme: enigme && fermee ? { ...enigme, piege: piegeParti ? null : enigme.piege, chemins: autresChemins(niveau, enigme, groupes) } : null,
  };
}
