import { deriveSeed } from "../worldgen/seed";
import { SeededRng } from "../dice/rng";
import type { CranDeViolence, RecitPersonne, RegistreDuRecit, RichesseDeLaPlume } from "../campaigns/recit";
import { accoler, accordable, accordableDe, avecDe, pluriel, pronom, type Accordable } from "./accord";
import { atteinteDite, CORPS_HUMAIN, plaieDite, zoneDuCoup, type CorpsTouche } from "./anatomie";
import { conditionsVraies, estUneCondition, type EtatDuCombat, type Situation, type TypeDeDegats } from "./conditions";
import { situationDuFait, type Circonstance, type FaitNarrable, type Ref } from "./fait";
import { grammairesParPersonne } from "./gesteDuPersonnage";
import { developper, enMemoire, retenir, type Demande, type Developpee } from "./grammaire";
import { INDISPENSABLE, longueurVisee, planifier, redites, sEnchaine, attaqueDe, type ElementDuRecit } from "./plan";
import type { SymboleDuCombat } from "./symboles";
import { TOURNURES_DU_COMBAT } from "@/src/i18n/plume";
import { ARMES_DU_COMBAT, CREATURES_DU_COMBAT } from "@/src/i18n/plume/lexiqueDuCombatFr";
import type { FicheDeNom } from "@/src/i18n/plume/lexiqueFr";

/**
 * Le combat raconté (V4-313, `specs/plume-du-moteur.md` §8) : les faits d'un tour
 * (coups, points de vie, états, fuites…) deviennent deux ou trois phrases. Le
 * coup décisif se raconte, les autres se comptent. Rien ne se chiffre ici : le
 * total, la CA et les dégâts restent sous le texte, dans la ligne du moteur.
 *
 * Module PUR.
 */
export interface CombatADire {
  graine: number;
  /** Ce qui distingue ce texte des autres : l'événement du tour. */
  tour: string;
  personne: RecitPersonne;
  /** V4-390 : `cranDeViolence` du réglage « Récit ». Le sang et la plaie ne se montrent qu'au-dessus du cran sobre. */
  violence: CranDeViolence;
  /** V4-390 : ce que la fiche dit du corps de chacun, par l'identifiant de la personne ; absent, aucune zone ne se nomme. */
  corps?: Readonly<Record<string, CorpsTouche>>;
  /** V4-308 — Le ton réglé pour la partie ; absent, les tournures ordinaires. */
  registre?: RegistreDuRecit;
  /** V4-316 : `breve`, une phrase de moins. */
  richesse?: RichesseDeLaPlume;
  /** Dans l'ordre où ils sont arrivés. */
  faits: readonly FaitNarrable[];
  dejaDites?: readonly string[];
}
export interface CombatDit {
  texte: string;
  phrases: string[];
  tournures: string[];
}

const GRAMMAIRES = grammairesParPersonne<SymboleDuCombat>(TOURNURES_DU_COMBAT);
const NOMBRES = ["", "", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];

interface Dire {
  symbole: SymboleDuCombat;
  situation: Situation;
  qui?: Ref;
  cible?: Ref;
  arme?: string;
  nombre?: number;
  /** V4-390 : « ouvre le ventre », ce que fait le coup ; « le ventre ouvert », ce qu'on en voit. */
  atteinte?: string | null;
  plaie?: string | null;
}
interface Element extends ElementDuRecit {
  /** Plusieurs phrases courtes d'un même fait : le coup, puis ce qu'il fait. */
  dires: Dire[];
}

/** Le personnage peut être nommé par sa fiche ou par sa ligne de combat. */
const memeQue = (a: Ref | undefined, b: Ref | undefined): boolean => a !== undefined && b !== undefined && (a.id === b.id || (a.estLePersonnage && b.estLePersonnage));
const porte = (f: FaitNarrable) => f.issue === "reussite" || f.issue === "critique";
const a = (f: FaitNarrable, c: Circonstance) => f.circonstances?.includes(c) === true;

/** Ce que la fiche dit de ce corps ; du personnage, un corps humain ; de qui l'on ne sait rien, rien. */
const INCONNU: CorpsTouche = { forme: "inconnue", saigne: false };
const corpsDe = (c: Pick<CombatADire, "corps">, r: Ref | undefined): CorpsTouche => (r && c.corps?.[r.id]) ?? (r?.estLePersonnage ? CORPS_HUMAIN : INCONNU);
const saigneDe = (c: Pick<CombatADire, "corps">, f: FaitNarrable): boolean => (a(f, "saigne") || corpsDe(c, f.cible).saigne) && (f.moyen?.cle === "slashing" || f.moyen?.cle === "piercing");
const montre = (c: Pick<CombatADire, "violence">) => ({ crue: c.violence !== "modest", brut: c.violence === "raw" });

function situationDuCoup(f: FaitNarrable, part: Situation["part_pv"], c: CombatADire): Situation {
  const lue = situationDuFait(f);
  const part_pv = lue.part_pv ?? part ?? null;
  const type = f.moyen?.cle;
  const arrete = !porte(f);
  return {
    ...lue,
    // La défense de la cible n'est pas toujours connue : le coup est alors « net », ni de justesse ni de loin (V4-314).
    marge: lue.marge ?? (f.issue === "reussite" || f.issue === "echec" ? "net" : null),
    // Arrêté par une réaction : ni touché, ni raté.
    ...(a(f, "pare") ? { issue: null, marge: null } : {}),
    part_pv,
    degats: porte(f) && type && estUneCondition(`degats:${type}`) ? (type as TypeDeDegats) : null,
    touche: porte(f) && !a(f, "pare"),
    grave: part_pv === "serieux" || part_pv === "terrible",
    benin: part_pv === "egratignure" || part_pv === "leger",
    tir: a(f, "tir"), sort: a(f, "sort"), pare: a(f, "pare"), deja_blesse: a(f, "deja_blesse"),
    bouclier: arrete && a(f, "bouclier"), armure: arrete && a(f, "armure"), abri: arrete && a(f, "abri"),
    ...montre(c), sanglant: saigneDe(c, f),
  };
}

/** Ce que pèse un coup : le personnage d'abord, puis ce qui change le combat. */
function poidsDuCoup(f: FaitNarrable, s: Situation): number {
  if (f.acteur?.estLePersonnage) return 8;
  const dur = s.part_pv === "terrible" ? 3 : s.part_pv === "serieux" ? 2 : 0;
  const base = f.cible?.estLePersonnage ? (s.touche ? 4 : s.marge === "de_peu" || s.pare ? 3 : 2) : s.touche ? 2 : 1;
  return base + dur + (f.issue === "critique" ? 2 : 0);
}

function lireLesFaits(c: CombatADire): Element[] {
  const elements: Element[] = [];
  const poser = (e: Omit<Element, "id" | "ordre">) => {
    elements.push({ ...e, id: String(elements.length), ordre: elements.length });
    return String(elements.length - 1);
  };
  const pvDe = (cible: Ref | undefined) => c.faits.filter((x) => x.sorte === "pv" && memeQue(x.cible, cible) && (x.mesures?.degats ?? 0) > 0);
  const estTombe = (cible: Ref | undefined) => c.faits.some((x) => (a(x, "a_zero") || a(x, "mort")) && memeQue(x.cible, cible));
  const plaieDe = (f: FaitNarrable | undefined, mortel: boolean) => (f ? plaieDite(f.moyen?.cle ?? "", zoneDuCoup(f, corpsDe(c, f.cible).forme, mortel), c.violence) : null);
  /** Le dernier coup porté à chacun : c'est lui qui le fait tomber. */
  const coups: { fait: FaitNarrable; id: string }[] = [];
  const touches: Ref[] = [];
  const tombes: Ref[] = [];

  for (let i = 0; i < c.faits.length; i++) {
    const f = c.faits[i]!;
    const { acteur: qui, cible } = f;
    const pj = cible?.estLePersonnage === true;
    switch (f.sorte) {
      case "coup": {
        if (!qui || !cible) break;
        // Une suite de coups manqués du même contre la même se dit d'un trait.
        let n = 1;
        if (!porte(f) && !a(f, "pare") && !qui.estLePersonnage)
          while (c.faits[i + n]?.sorte === "coup" && !porte(c.faits[i + n]!) && !a(c.faits[i + n]!, "pare") && memeQue(c.faits[i + n]!.acteur, qui) && memeQue(c.faits[i + n]!.cible, cible)) n++;
        if (n > 1) {
          poser({ sorte: "serie", poids: pj ? 3 : 1, espece: "rates", dires: [{ symbole: pj ? "pc_serie_ratee" : "serie_ratee", situation: {}, qui, cible, nombre: n }] });
          i += n - 1;
          break;
        }
        // Les points de vie du même tour disent la gravité, quand un seul coup les explique.
        const pertes = pvDe(cible);
        const part = c.faits.filter((x) => x.sorte === "coup" && porte(x) && memeQue(x.cible, cible)).length === 1 ? situationDuFait({ mesures: { part_pv: pertes[0]?.mesures?.part_pv } }).part_pv : null;
        const situation = situationDuCoup(f, part, c);
        // Qui tombe : c'est la chute qui dit où le coup a porté.
        const atteinte = situation.grave && situation.touche && !estTombe(cible) ? atteinteDite(f.moyen?.cle ?? "", zoneDuCoup(f, corpsDe(c, cible).forme, false), c.violence) : null;
        const commun = { situation, atteinte, qui, cible, ...(f.moyen && !situation.tir && !situation.sort ? { arme: f.moyen.nom } : {}) };
        const symbole = qui.estLePersonnage ? "pc_frappe" : pj ? "pc_recoit" : "coup";
        // Qui tombe n'accuse pas le coup : la chute le dit.
        const plaie = qui.estLePersonnage && situation.touche && situation.part_pv && !estTombe(cible);
        const id = poser({
          sorte: "coup",
          poids: poidsDuCoup(f, situation),
          espece: situation.touche ? "portent" : "rates",
          dires: [{ symbole, ...commun }, ...(plaie ? [{ symbole: "pc_plaie" as const, ...commun }] : [])],
        });
        if (situation.touche) touches.push(cible);
        if (situation.touche) coups.push({ fait: f, id });
        break;
      }
      case "pv": {
        if (!cible) break;
        const soin = f.mesures?.soin ?? 0;
        if (soin > 0) {
          // Un soin dont le geste est déjà dit ne se redit pas.
          poser({ sorte: "soin", poids: pj ? 5 : 3, dires: [qui && !memeQue(qui, cible) ? { symbole: pj ? "pc_soin" : "soin", situation: {}, qui, cible } : { symbole: pj ? "pc_soin_recu" : "soin_recu", situation: {}, cible }] });
          break;
        }
        const part_pv = situationDuFait(f).part_pv ?? null;
        const grave = part_pv === "serieux" || part_pv === "terrible";
        if (a(f, "a_zero")) {
          if (tombes.some((t) => memeQue(t, cible))) break;
          tombes.push(cible);
          const cause = coups.findLast((x) => memeQue(x.fait.cible, cible)) ?? null;
          // Qui se relèvera peut-être (le personnage, les siens) n'a pas la gorge tranchée : la zone d'une blessure grave.
          poser(chute(f, cible, cause, { part_pv, ...montre(c), sanglant: cause !== null && saigneDe(c, cause.fait) }, plaieDe(cause?.fait, !pj && !a(f, "allie"))));
        } else if (!pj && !c.faits.some((x) => ["coup", "sauvegarde_au_sort"].includes(x.sorte) && memeQue(x.cible, cible))) {
          poser({ sorte: "degats", poids: grave ? 4 : 1, espece: "portent", dires: [{ symbole: "subit", situation: { part_pv, grave, benin: part_pv !== null && !grave }, cible }] });
        }
        break;
      }
      case "etat": {
        if (!cible) break;
        if (a(f, "mort")) {
          const fatal = coups.findLast((x) => memeQue(x.fait.cible, cible))?.fait;
          if (!tombes.some((t) => memeQue(t, cible) && !t.estLePersonnage)) poser({ sorte: "mort", poids: INDISPENSABLE, dires: [{ symbole: a(f, "allie") ? "allie_meurt" : "mort", situation: { ...montre(c), sanglant: fatal !== undefined && saigneDe(c, fatal) }, plaie: plaieDe(fatal, true), cible }] });
          break;
        }
        // À terre, inconscient : pour qui vient de tomber, c'est dit.
        const cle = f.moyen?.cle ?? "";
        if (!estUneCondition(`etat:${cle}`) || estTombe(cible)) break;
        poser({ sorte: "etat", poids: pj ? 6 : 4, dires: [{ symbole: pj ? "pc_etat" : "etat", situation: { etat: cle as EtatDuCombat }, cible }] });
        break;
      }
      case "sauvegarde_au_sort": {
        if (!cible) break;
        const part_pv = situationDuFait(f).part_pv ?? situationDuFait({ mesures: { part_pv: pvDe(cible)[0]?.mesures?.part_pv } }).part_pv ?? null;
        const type = f.moyen?.cle ?? "";
        const blesse = (f.mesures?.degats ?? 0) > 0;
        const id = poser({
          sorte: "sort", poids: pj ? 6 : 4, espece: porte(f) ? "rates" : "portent",
          dires: [{ symbole: pj ? "pc_resiste" : "resiste", cible, situation: { issue: porte(f) ? "reussite" : "echec", touche: blesse, part_pv, grave: part_pv === "serieux" || part_pv === "terrible", benin: part_pv === "egratignure" || part_pv === "leger", degats: blesse && estUneCondition(`degats:${type}`) ? (type as TypeDeDegats) : null } }],
        });
        if (blesse) coups.push({ fait: f, id });
        break;
      }
      case "fuite":
        if (qui) poser({ sorte: "fuite", poids: 6, dires: [{ symbole: a(f, "retenu") ? "fuite_retenue" : "fuite", situation: {}, qui }] });
        break;
      case "reddition":
        if (qui) poser({ sorte: "reddition", poids: 7, dires: [{ symbole: "reddition", situation: {}, qui }] });
        break;
      case "tient_bon":
        if (qui) poser({ sorte: "tient_bon", poids: 3, dires: [{ symbole: "tient_bon", situation: {}, qui }] });
        break;
      case "se_releve":
        if (qui) poser({ sorte: "se_releve", poids: 2, dires: [{ symbole: "se_releve", situation: {}, qui }] });
        break;
      case "approche":
        // Qui approche et frappe dans le même tour : le coup suffit.
        if (qui && !c.faits.some((x) => x.sorte === "coup" && memeQue(x.acteur, qui))) poser({ sorte: "approche", poids: 2, dires: [cible && !pj ? { symbole: "approche", situation: {}, qui, cible } : { symbole: "pc_approche", situation: {}, qui }] });
        break;
      case "fin_du_combat":
        poser({ sorte: "fin", poids: INDISPENSABLE, dires: [{ symbole: "fin_du_combat", situation: {} }] });
        break;
    }
  }
  return elements;
}

function chute(f: FaitNarrable, cible: Ref, cause: { id: string } | null, situation: Situation, plaie: string | null): Omit<Element, "id" | "ordre"> {
  const pj = cible.estLePersonnage;
  const allie = a(f, "allie");
  return {
    sorte: "chute",
    poids: pj || allie ? INDISPENSABLE : 8,
    ...(pj || allie ? {} : { espece: "tombent" }),
    ...(cause ? { lien: { vers: cause.id, sorte: "cause" as const } } : {}),
    dires: [{ symbole: pj ? "pc_tombe" : allie ? "allie_tombe" : "abat", situation, plaie, cible }],
  };
}

// --- les noms -----------------------------------------------------------------------

const enPetit = (s: string) => s.charAt(0).toLocaleLowerCase("fr") + s.slice(1);
/** Le premier mot, trait d'union compris : « Ours-hibou ». Au singulier, avec sa fiche. */
function tete(nom: string, table: Readonly<Record<string, FicheDeNom>>): { mot: string; genre: "f" | "m"; pluriel: boolean } | null {
  const mot = /^[\p{L}-]+/u.exec(nom)?.[0].toLocaleLowerCase("fr") ?? "";
  if (Object.hasOwn(table, mot)) return { mot, genre: table[mot]!.genre, pluriel: false };
  const singulier = Object.keys(table).find((x) => pluriel(x, table[x]!.pluriel) === mot);
  return singulier ? { mot: singulier, genre: table[singulier]!.genre, pluriel: true } : null;
}

/** « la hache », « la griffe » pour des Griffes ; `null` : arme inconnue, la tournure s'en passe. */
export function nomDeLArme(nom: string): Accordable | null {
  const t = tete(nom, ARMES_DU_COMBAT);
  if (!t || (t.pluriel && /\s/.test(nom))) return null;
  return { texte: t.pluriel ? t.mot : enPetit(nom), genre: t.genre, nombre: "s", article: "defini" };
}

/** « Loup 2 » se dit « un loup », puis « le loup » quand on ne parle que de lui. */
const base = (nom: string) => nom.replace(/ \d+$/, "");
function nomDeLaCreature(r: Ref, dites: ReadonlyMap<string, string>): Accordable {
  const nom = base(r.nom);
  const t = tete(nom, CREATURES_DU_COMBAT);
  if (!t || t.pluriel || r.estLePersonnage) return accordableDe(r);
  const numero = nom !== r.nom;
  const lui = dites.has(r.id) && [...dites].every(([id, b]) => id === r.id || b !== nom);
  return { texte: enPetit(nom), genre: t.genre, nombre: "s", article: numero && !lui ? "indefini" : "defini" };
}

/** « du loup », « d'un bandit », « de Bran » : à qui était ce corps (V4-390). */
export function deQui(nom: string): string {
  const t = tete(base(nom), CREATURES_DU_COMBAT);
  const x: Accordable = t && !t.pluriel ? { texte: enPetit(base(nom)), genre: t.genre, nombre: "s", article: base(nom) !== nom ? "indefini" : "defini" } : accordable(base(nom));
  return avecDe(x) ?? accoler("de ", base(nom));
}

// --- le texte ------------------------------------------------------------------------

const RESUMES: Readonly<Record<string, SymboleDuCombat>> = { rates: "autres_rates", portent: "autres_portent", tombent: "autres_tombent" };
const majuscule = (s: string) => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

/** `null` : rien de ce tour ne se raconte. */
export function direLeCombat(c: CombatADire): CombatDit | null {
  const elements = lireLesFaits(c);
  // « Le combat est fini » seul ne raconte rien.
  if (elements.length === 0) return null;
  const longueur = longueurVisee("combat", c.registre, c.richesse) + (elements.some((e) => e.sorte === "fin") ? 1 : 0);
  const plan = planifier(elements, { longueur, seFondent: (x, y) => x.lien?.vers === y.id || y.lien?.vers === x.id });

  const grammaire = GRAMMAIRES[c.personne];
  const dejaDites = enMemoire(c.dejaDites ?? []);
  const nommees = new Map<string, string>();
  let personnageDit = false;
  const phrases: string[] = [];
  const tournures: string[] = [];
  /** Ce que ce tour a déjà dit, coup après coup. */
  const ecrites: string[] = [];
  let avant: { texte: string; attaque: string } | null = null;

  const ecrire = (d: Dire, rang: string, derniere: Ref | undefined): Developpee | null => {
    const noms: Record<string, Accordable> = {};
    if (d.qui) noms.qui = nomDeLaCreature(d.qui, nommees);
    // Le personnage touché se reprend à la personne du récit : « te laisse », « lui laisse ».
    if (d.cible) noms.cible = { ...nomDeLaCreature(d.cible, nommees), ...(d.cible.estLePersonnage && c.personne !== "il" ? { personne: c.personne } : {}) };
    const arme = d.arme ? nomDeLArme(d.arme) : null;
    if (arme) noms.arme = arme;
    // Une nuée, des rats : les tournures sont au singulier, la ligne du moteur suffit.
    if (Object.values(noms).some((x) => x.nombre === "p")) return null;
    const pj = [d.qui, d.cible].find((r) => r?.estLePersonnage) ?? c.faits.flatMap((f) => [f.acteur, f.cible]).find((r) => r?.estLePersonnage);
    const nu = pj ? accordableDe(pj) : null;
    const sujet = c.personne !== "il" ? c.personne : nu ? ((personnageDit ? pronom(nu) : null) ?? nu.texte) : null;
    const repris = d.cible !== undefined && memeQue(derniere, d.cible) && pronom(noms.cible!) !== null;
    const attendues = Object.values(noms).map((x) => x.texte);
    const demande: Demande<SymboleDuCombat> = {
      symbole: d.symbole,
      vraies: conditionsVraies({ ...d.situation, repris, registre: c.registre ?? null }),
      cases: { ...(sujet ? { sujet } : {}), ...(d.nombre ? { nombre: NOMBRES[d.nombre] ?? String(d.nombre) } : {}), ...(d.atteinte ? { atteinte: d.atteinte } : {}), ...(d.plaie ? { plaie: d.plaie } : {}) },
      noms,
      dejaDites,
      rng: new SeededRng(deriveSeed(c.graine, "combat", c.tour, rang, d.symbole)),
      // Une plaie à dire se dit toujours : c'est elle qui sépare les crans.
      ...(d.plaie || (repris && d.symbole === "abat") ? { garder: (t) => (!d.plaie || t.texte.includes("{plaie}")) && (d.symbole !== "abat" || !repris || t.si.includes("repris")) } : {}),
      convient: (texte) => sEnchaine(avant, texte, attendues),
      gene: (texte) => redites(ecrites, texte, attendues),
    };
    const dit = developper(grammaire, demande);
    if (!dit) return null;
    for (const x of dit.tournures) retenir(dejaDites, x);
    tournures.push(...dit.tournures);
    for (const r of [d.qui, d.cible]) if (r) nommees.set(r.id, base(r.nom));
    if (sujet && dit.texte.includes(sujet)) personnageDit = true;
    ecrites.push(dit.texte);
    avant = { texte: dit.texte, attaque: attaqueDe(dit.texte, attendues) };
    return dit;
  };

  plan.phrases.forEach(({ elements: es }, i) => {
    let derniere: Ref | undefined;
    const dites = es.flatMap((e) => e.dires).flatMap((d, j) => {
      const dit = ecrire(d, `${i}.${j}`, derniere);
      derniere = d.cible;
      return dit ? [majuscule(dit.texte)] : [];
    });
    if (dites.length > 0) phrases.push(dites.join(" "));
  });
  for (const { espece, nombre } of plan.resumes) {
    const symbole = RESUMES[espece];
    const dit = symbole ? ecrire({ symbole, situation: {}, nombre }, espece, undefined) : null;
    if (dit) phrases.push(majuscule(dit.texte));
  }
  return phrases.length > 0 ? { texte: phrases.join(" "), phrases, tournures } : null;
}
