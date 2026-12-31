import { MOTIF_FR } from "@/src/i18n/cultureFr";
import { BESOIN_FR, MECANISME_FR } from "@/src/i18n/donjonsFr";
import { thingDc, thingLabelFr } from "@/src/core/rules/fineDc";
import { lireLInscription, type InscriptionVue } from "@/src/core/rules/inscriptions";
import type { LangueEcrite } from "@/src/core/rules/etudesEtat";
import type { CompetenceDEnigme, EtatDeMecanisme, FamilleDOffrande, Mecanisme, Solution } from "@/src/core/rules/mecanismes";
import type { Motif } from "@/src/core/worldgen/culture/peuple";
import { enigmeDuNiveau, type AutreChemin, type Enigme, type FaitDEnigme, type FeteDuFeu } from "@/src/core/worldgen/history/donjons/enigmes";
import { niveauDe, type SourcesDuNiveau } from "@/src/core/worldgen/history/donjons/niveau";
import { profondeurDe } from "@/src/core/worldgen/history/donjons/profondeur";
import { deNom, type LieuDAventure } from "@/src/core/worldgen/history/lieuxAventure";
import type { AbstractWorld } from "@/src/core/worldgen/world";
import { etatDuResume } from "@/src/core/schemas/blocks/historySummary";

/**
 * V4-358 (`specs/histoire-du-monde.md` §32.5) — une énigme en phrases.
 * `vueDeLEnigme` est la seule porte vers l'écran : ni la solution, ni le fait
 * dont elle sort, ni le piège n'y sont (règle absolue 5). `faitEnMots` et
 * `reponseEnMots` sont pour le MJ.
 */

const FLEAU_FR: Readonly<Record<string, string>> = {
  epidemic: "l'épidémie", famine: "la famine", flood: "la crue", storm: "la tempête", earthquake: "le séisme", fire: "l'incendie", locusts: "les sauterelles", eruption: "l'éruption", ruin: "l'abandon", land_ruined: "la terre à bout", magic_disaster: "le sortilège",
};
const FEU_FR: Readonly<Record<FeteDuFeu, string>> = { longest_night: "le feu de la plus longue nuit", sowing: "le feu des semailles", longest_day: "le feu du plus long jour", harvest: "le feu de la moisson" };
const OFFRANDE_FR: Readonly<Record<FamilleDOffrande, string>> = { food: "de quoi manger ou boire", flame: "de quoi faire une flamme", metal: "du métal", water: "ce qui vient de l'eau", cloth: "du fil ou du tissu", bone: "ce qui vient d'une bête", gem: "du verre ou de la pierre" };
const VANNE_FR = ["la petite vanne", "la moyenne vanne", "la grande vanne"] as const;

const enListe = (l: readonly string[]): string => (l.length <= 1 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} et ${l.at(-1)}`);
const capitale = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const an = (a: number): string => `l'an ${a}`;

/** Ce que porte une plaque, un feu, une figure ; le nom d'un pouvoir vient du fait ou du monde. */
function nomDuChoix(e: Pick<Enigme, "fait" | "choix">, cle: string, nomDEtat: (id: string) => string | null): string {
  if (e.fait.genre === "scourges") return FLEAU_FR[cle] ?? cle;
  if ("suite" in e.fait) return e.fait.suite.find((d) => d.id === cle)?.nom ?? cle;
  if (e.choix.of === "key_lock") return nomDEtat(cle) ?? cle;
  return FEU_FR[cle as FeteDuFeu] ?? MOTIF_FR[cle as Motif] ?? cle;
}

/** Ce qui est gravé : la question, jamais la réponse. */
function enonce(e: Enigme): string {
  const f = e.fait;
  switch (f.genre) {
    case "masters":
      return `Dans l'ordre où ces pouvoirs tinrent ${f.sujet.nom}.`;
    case "scourges":
      return `Dans l'ordre où ces malheurs frappèrent ${f.sujet.nom}.`;
    case "capitals":
      return `Dans l'ordre où ces villes furent capitales ${deNom(f.sujet.nom)}.`;
    case "last_master":
      return `Que la clé porte le nom du pouvoir qui tenait ${f.sujet.nom} quand on ferma ce lieu, en ${an(f.annee)}.`;
    case "figure":
      return `Dis le nom ${quiEtaitCe(f)}.`;
    case "old_name":
      return `Dis le nom que portait ${f.sujet.nom} avant ${an(f.annee)}.`;
    case "count":
      return `Autant de pains de plomb que ${{ masters: `${f.sujet.nom} avait connu de pouvoirs différents quand on ferma ce lieu`, capitals: `l'on compte de capitales dans l'histoire ${deNom(f.sujet.nom)}`, centuries: `${f.sujet.nom} avait vécu de siècles entiers quand on ferma ce lieu` }[f.quoi]}.`;
    case "year":
      return `Que l'eau monte jusqu'à l'année où ${{ founding: `l'on fonda ${f.sujet.nom}`, taken: `${f.sujet.nom} changea de maître pour la dernière fois`, emptied: "ce lieu se vida de ses gens" }[f.quoi]}.`;
    case "feasts":
      return "Allume les feux que nous fêtons, eux seuls, et tourne leur lumière vers notre signe.";
    case "motifs":
      return e.mecanisme === "offering" ? "Dépose ce qui porte notre signe." : "Que chaque roue montre le nôtre.";
    case "written":
      return f.question;
  }
}

function quiEtaitCe(f: Extract<FaitDEnigme, { genre: "figure" }>): string {
  const pour = f.etat ? `, au temps ${deNom(f.etat.nom)}` : "";
  switch (f.role) {
    case "fondateur":
      return f.maison ? `de qui fonda la maison ${f.maison}` : `de qui laissa son œuvre, en ${an(f.annee)}${pour}`;
    case "general":
      return `de qui mena l'armée, en ${an(f.annee)}${pour}`;
    case "chef":
      return `de qui prit la tête des gens soulevés, en ${an(f.annee)}${pour}`;
    case "heros":
      return `de qui s'illustra dans le malheur, en ${an(f.annee)}${pour}`;
    case "guide":
      return `de qui guida les gens partis, en ${an(f.annee)}${pour}`;
    case "prophete":
      return `de qui prêcha, en ${an(f.annee)}${pour}`;
  }
}

/** Le fait en une phrase, réponse comprise : pour le MJ, et pour ce que la page du lieu dit une fois la porte ouverte. */
export function faitEnMots(f: FaitDEnigme): string {
  switch (f.genre) {
    case "masters":
      return `${f.sujet.nom} a été tenue, dans l'ordre, par ${enListe(f.suite.map((d) => `${d.nom} (dès ${an(d.annee)})`))}.`;
    case "scourges":
      return `Ce qui a frappé ${f.sujet.nom}, dans l'ordre : ${enListe(f.suite.map((d) => `${FLEAU_FR[d.id] ?? d.id} (${an(d.annee)})`))}.`;
    case "capitals":
      return `Les capitales ${deNom(f.sujet.nom)}, dans l'ordre : ${enListe(f.suite.map((d) => `${d.nom} (dès ${an(d.annee)})`))}.`;
    case "last_master":
      return `En ${an(f.annee)}, ${f.sujet.nom} était sous l'autorité ${deNom(f.maitre.nom)}.`;
    case "figure":
      return `C'est le nom ${quiEtaitCe(f)} : ${f.figure.nom}.`;
    case "old_name":
      return `Avant ${an(f.annee)}, ${f.sujet.nom} se nommait ${f.nom}.`;
    case "count":
      return { masters: `${f.sujet.nom} avait connu ${f.nombre} pouvoirs différents quand on ferma le lieu.`, capitals: `L'histoire ${deNom(f.sujet.nom)} compte ${f.nombre} capitales.`, centuries: `${f.sujet.nom} avait vécu ${f.nombre} siècles entiers quand on ferma le lieu.` }[f.quoi];
    case "year":
      return { founding: `${f.sujet.nom} a été fondée en ${an(f.annee)}.`, taken: `${f.sujet.nom} a changé de maître pour la dernière fois en ${an(f.annee)}.`, emptied: `Les dernières personnes ont quitté ${f.sujet.nom} en ${an(f.annee)}.` }[f.quoi];
    case "motifs":
      return `Les signes du peuple ${deNom(f.peuple.nom)} : ${enListe(f.motifs.map((m) => MOTIF_FR[m]))}.`;
    case "written":
      return `La réponse était : ${f.reponse}.`;
    case "feasts":
      return `Le peuple ${deNom(f.peuple.nom)} fête ${enListe(f.fetes.map((x) => FEU_FR[x].replace(/^le feu /, "").replace(/^des /, "les ").replace(/^du /, "le ").replace(/^de la /, "la ")))} ; son premier signe est ${MOTIF_FR[f.motifs[0]!]}.`;
  }
}

type NomDEtat = (id: string) => string | null;

/** Une réponse en mots, la bonne ou celle qui trompe. */
export function reponseEnMots(e: Pick<Enigme, "fait" | "choix">, s: Solution, nomDEtat: NomDEtat): string {
  const nom = (cle: string) => nomDuChoix(e, cle, nomDEtat);
  switch (s.of) {
    case "key_lock":
      return `la clé au nom ${deNom(nom(s.key))}`;
    case "lever_order":
      return s.order.map(nom).join(", puis ");
    case "weight_plate": {
      const n = e.choix.of === "weight_plate" ? Math.round((s.min + s.max) / 2 / e.choix.unit) : 0;
      return `${n} pain${n > 1 ? "s" : ""} de plomb`;
    }
    case "symbol_match":
      return s.wheels.map(nom).join(", puis ");
    case "light_beam":
      return `${enListe(s.lit.map(nom))}, vers ${nom(s.mirror)}`;
    case "water_level":
      return `l'eau à la marque de ${an(e.choix.of === "water_level" ? e.choix.marks[s.level - 1]! : s.level)}`;
    case "password":
      return `« ${s.name} »`;
    case "offering":
      return enListe(s.families.map((x) => OFFRANDE_FR[x]));
  }
}

/** Ce qu'on raconte de travers, au village : la réponse d'à côté. Seulement quand le fait est vieux (`legende`). */
export const rumeurDeLEnigme = (e: Enigme, nomDEtat: NomDEtat): string | null => (e.legende ? `On raconte que ce qui ouvre, là-dessous, c'est ${reponseEnMots(e, e.leurre, nomDEtat)}.` : null);
/** Un monde sans énigme ni profondeur n'a pas de légende à raconter : rien à tirer. */
export const aDesEnigmes = (w: Pick<AbstractWorld, "enigmes" | "profondeur">): boolean => (w.enigmes ?? "aucune") !== "aucune" && (w.profondeur ?? "plats") !== "plats";
/** V4-359 — ce que les gens d'à côté racontent de travers sur la première porte d'un lieu profond (§32.5) ; `null` : rien. */
export function legendeDuLieu(lieu: LieuDAventure, sources: SourcesDuNiveau): string | null {
  const { world, resume } = sources;
  const nomDEtat = (id: string): string | null => {
    const e = resume.states.find((x) => x[0] === id);
    return e ? etatDuResume(e).name : null;
  };
  const profondeur = profondeurDe(lieu, world, resume);
  for (let rang = 1; profondeur > 1 && rang <= profondeur; rang++) {
    const enigme = enigmeDuNiveau(lieu, niveauDe(lieu, rang, sources)!, sources);
    if (enigme) return rumeurDeLEnigme(enigme, nomDEtat);
  }
  return null;
}
/** Ce que le lieu répond à la légende, gravé à côté du mécanisme. */
const dementi = (e: Enigme, nomDEtat: NomDEtat): string => `Qu'on n'écoute pas les chansons : ce n'est pas ${reponseEnMots(e, e.leurre, nomDEtat)}.`;

/** Le premier indice d'un jet : Investigation montre un bout du mécanisme, Histoire dit où chercher. */
function premierIndice(e: Enigme, competence: CompetenceDEnigme, nomDEtat: NomDEtat): string {
  if (competence === "history") return `Qui a bâti ceci pensait ${ouChercher(e.fait)}.`;
  const { solution: s, choix: c } = e;
  const nom = (cle: string) => nomDuChoix(e, cle, nomDEtat);
  switch (s.of) {
    case "key_lock": {
      const autre = c.of === s.of ? c.keys.find((k) => k !== s.key && e.leurre.of === s.of && k !== e.leurre.key) : undefined;
      return autre ? `La clé au nom ${deNom(nom(autre))} n'a jamais servi : son métal est neuf.` : "Une seule clé est usée, mais l'usure ne se voit qu'une fois dans la serrure.";
    }
    case "lever_order":
      return `Le levier « ${nom(s.order[0]!)} » est le plus poli : on commençait par lui.`;
    case "weight_plate":
      return `Le ressort de la dalle est court : ${c.of === s.of && (s.min + s.max) / 2 / c.unit > c.pieces / 2 ? `il en faut plus de ${c.pieces / 2}` : "il n'en faut pas plus de six"}.`;
    case "symbol_match":
      return `La première roue a une encoche usée, sous ${nom(s.wheels[0]!)}.`;
    case "light_beam":
      return `La suie est plus épaisse au-dessus d'une vasque : ${nom(s.lit[0]!)}.`;
    case "water_level":
      return s.level <= 3 ? "Le tartre ne monte pas au-dessus de la troisième marque." : "Le tartre monte au-dessus de la troisième marque.";
    case "password":
      return `La gravure est usée à l'endroit d'une lettre qu'on suivait du doigt : ${s.words[0]![0]!.toUpperCase()}.`;
    case "offering":
      return `Le creux de la table garde une trace, et ce n'est pas celle d'une offrande comme celle-ci : ${OFFRANDE_FR[(Object.keys(OFFRANDE_FR) as FamilleDOffrande[]).find((f) => !s.families.includes(f) && !(e.leurre.of === s.of && e.leurre.families.includes(f)))!]}.`;
  }
}

/** La page du wiki où est la réponse, sans la dire. */
function ouChercher(f: FaitDEnigme): string {
  switch (f.genre) {
    case "masters":
    case "last_master":
      return `à l'histoire ${deNom(f.sujet.nom)}, et à qui l'a tenue`;
    case "scourges":
      return `à ce que ${f.sujet.nom} a subi`;
    case "capitals":
      return `à l'histoire ${deNom(f.sujet.nom)}, et à ses capitales`;
    case "figure":
      return f.etat ? `à une personne de l'histoire ${deNom(f.etat.nom)}` : "à une personne dont on a gardé le nom";
    case "old_name":
      return `à un nom que ${f.sujet.nom} ne porte plus`;
    case "count":
    case "year":
      return `à l'histoire ${deNom(f.sujet.nom)}`;
    case "motifs":
      return `aux signes que portent les villes du peuple ${deNom(f.peuple.nom)}`;
    case "written":
      return "à un mot, et à lui seul";
    case "feasts":
      return `à ce que fête le peuple ${deNom(f.peuple.nom)}, et à son signe`;
  }
}

/** Le second indice : deux réponses possibles, dans un ordre qui ne dit pas laquelle. */
function secondIndice(e: Enigme, nomDEtat: NomDEtat): string {
  const deux = [reponseEnMots(e, e.solution, nomDEtat), reponseEnMots(e, e.leurre, nomDEtat)].sort((a, b) => a.localeCompare(b, "fr"));
  return `Il ne reste que deux réponses : ${deux[0]} ; ou bien ${deux[1]}.`;
}

/** Les indices déjà gagnés, dans l'ordre. */
export const indicesDuJet = (e: Enigme, trouves: readonly CompetenceDEnigme[], nomDEtat: NomDEtat): string[] =>
  trouves.map((c, k) => (k === 0 ? premierIndice(e, c, nomDEtat) : secondIndice(e, nomDEtat)));

/** Le coût se dit avant (§32.5). */
function cheminEnMots(c: AutreChemin): string {
  switch (c.genre) {
    case "force":
      return `Forcer : ${thingLabelFr("forcible", c.qualite)}, Force DD ${thingDc("forcible", c.qualite)}. Tout le niveau l'entendra.`;
    case "pick":
      return `Démonter ou crocheter : ${thingLabelFr("lock", c.qualite)}, outils de voleur, DD ${thingDc("lock", c.qualite)}, ${c.minutes} minutes. Un échec vaut une mauvaise réponse.`;
    case "detour":
      return `Faire le tour : on arrive derrière la porte par un autre côté, en ${c.par.length} salles.`;
    case "magic":
      return `Un sort qui ouvre ou qui traverse : ${enListe(c.sorts.map((s) => SORT_FR[s.cle]))}. Déblocage s'entend de loin.`;
    case "someone":
      return `Demander à qui vit là et connaît le passage. Le prix : ${BESOIN_FR[c.besoin]}.`;
  }
}
const SORT_FR = { knock: "Déblocage", "gaseous-form": "Forme gazeuse", "stone-shape": "Façonnage de la pierre", "dimension-door": "Porte dimensionnelle", passwall: "Passe-muraille" } as const;

export interface VueDEnigme {
  salle: string;
  mecanisme: Mecanisme;
  forme: "demande" | "plan";
  nom: string;
  vue: string;
  /** Ce qui est gravé ; illisible, il n'en reste que la langue. */
  enonce: InscriptionVue<string>;
  /** La réponse du lieu à la légende, gravée à côté. */
  dementi: InscriptionVue<string> | null;
  /** Ce qu'on peut toucher : une rangée par roue, une seule ailleurs ; vide pour un mot ou une offrande. */
  choix: { cle: string; libelle: string }[][];
  /** Le mécanisme tel qu'on l'a laissé ; `null` : intact. */
  etat: EtatDeMecanisme | null;
  indices: string[];
  chemins: string[];
}

/** Ce que voit qui se tient devant. `rencontres` : les groupes déjà vus, les seuls dont on puisse dire qu'ils savent. */
export function vueDeLEnigme(p: {
  enigme: Enigme & { chemins: AutreChemin[] };
  etat: EtatDeMecanisme | null;
  trouves: readonly CompetenceDEnigme[];
  saitLire: (l: LangueEcrite) => boolean;
  nomDEtat: NomDEtat;
  rencontres: ReadonlySet<string>;
  /** Les clés de cette serrure que le personnage a dans son sac : les seules qu'il puisse tourner. */
  cles: ReadonlySet<string>;
}): VueDEnigme {
  const { enigme: e, nomDEtat } = p;
  const nommer = (cles: readonly string[]) => cles.map((cle) => ({ cle, libelle: capitale(nomDuChoix(e, cle, nomDEtat)) }));
  const c = e.choix;
  const choix =
    c.of === "key_lock" ? [nommer(c.keys.filter((k) => p.cles.has(k)))]
    : c.of === "lever_order" ? [nommer(c.levers)]
    : c.of === "symbol_match" ? c.wheels.map(nommer)
    : c.of === "light_beam" ? [nommer(c.sources), nommer(c.targets)]
    : c.of === "water_level" ? [VANNE_FR.map((v, k) => ({ cle: String(k + 1), libelle: capitale(v) })), c.marks.map((a, k) => ({ cle: `cran-${k + 1}`, libelle: String(a) }))]
    : [];
  return {
    salle: e.salle,
    mecanisme: e.mecanisme,
    forme: e.forme,
    ...MECANISME_FR[e.mecanisme],
    enonce: lireLInscription({ langue: e.langue, dit: enonce(e) }, p.saitLire),
    dementi: e.legende ? lireLInscription({ langue: e.langue, dit: dementi(e, nomDEtat) }, p.saitLire) : null,
    choix,
    etat: p.etat,
    indices: indicesDuJet(e, p.trouves, nomDEtat),
    // Un passage caché ou des gens qu'on n'a pas vus ne se disent pas : ce serait les révéler.
    chemins: e.chemins.filter((x) => (x.genre === "detour" ? !x.cache : x.genre !== "someone" || p.rencontres.has(x.groupe))).map(cheminEnMots),
  };
}

/** Le nom des clés, dans la salle où elles pendent (`Enigme.cles`) : des choses qu'on prend, une par une. */
export const clesDeLEnigme = (e: Enigme, nomDEtat: NomDEtat): { cle: string; nom: string }[] => (e.choix.of === "key_lock" ? e.choix.keys.map((k) => ({ cle: k, nom: `Clé au nom ${deNom(nomDuChoix(e, k, nomDEtat))}` })) : []);
