import type { Marche } from "../economie/prix";
import { gererJusqua, PRIME_D_UNE_OFFRE, rivalPour } from "../fonctions/choisir";
import { PRIX_DE_COMMERCE, cranDe, type FonctionTenue, type PrixDeCommerce, type Voisin } from "../fonctions/fonction";
import { prixDeRevente } from "../fonctions/posseder";
import { FACTEUR_DE_PRIX } from "../fonctions/tenir";
import { villeDesFonctions } from "../fonctions/ville";
import { aPlat } from "../psyche/gestesDuTour";
import type { DeedGravity, DeedKind } from "../reputation/natures";
import { direLeFaitDeVie, nomDeLaVie, phraseDuFil } from "../../i18n/filDeVieFr";
import type { SettlementBlockData, SettlementHistoryPresent } from "../schemas/blocks/settlement";
import { conditionDe, ligneRouge, PENTES, type PsycheDeCondition } from "../worldgen/condition";
import { departDuFil, estCache, filDe, poidsDuFait, psycheDeLaVie, type FaitDeVie, type FilDeVie } from "../worldgen/filDeVie";
import { garderLesFaits, VIES_PAR_PARTIE, VIES_PAR_VILLE, type GesteSurUneVie, type Mal, type VieSuivie, type ViesSuivies } from "../worldgen/filDeVieEtat";
import { nEstPlusLa } from "../worldgen/viesDansLeLieu";
import type { SceneState } from "./scene";
import { conditionDuPnj, graineCalculee, personneQuiReste, villeDeLaScene, type FicheDeCondition } from "./sceneLife";

/**
 * V4-274 (specs/vie-du-monde.md §20) — les vies que la partie suit : qui y
 * entre, ce que le personnage leur fait, et ce qui a changé quand il revient.
 * Tout vit dans la scène (`scene.vies`), que « Annuler ce tour » rend telle
 * quelle. Module PUR.
 */

export const VIES_VIDES: ViesSuivies = { gens: [], maux: {} };

const POLES_UTILES = ["altruism_selfishness", "frankness_concealment", "impulse_prudence", "empathy_hardness", "curiosity_caution", "extraversion_reserve"] as const;
const VALEURS_UTILES = ["wealth_honor", "order_freedom", "individual_collective"] as const;
const garder = (cles: readonly string[], de: Readonly<Record<string, number | undefined>>) => Object.fromEntries(cles.flatMap((c) => (de[c] ? [[c, Math.round(de[c]!)]] : [])));

/** Ce que le fil a besoin de savoir de sa psyché ; absent : rien n'est écrit, elle sera calculée. */
function psycheUtile(p: PsycheDeCondition): VieSuivie["psyche"] {
  const [poles, valeurs] = [garder(POLES_UTILES, p.poles), garder(VALEURS_UTILES, p.valeurs)];
  const jamais = PENTES.filter((g) => ligneRouge(p.lignes, g));
  return Object.keys(poles).length + Object.keys(valeurs).length + jamais.length === 0 ? undefined : { poles, valeurs, jamais };
}

/** Qui suit le personnage : sa vie est la sienne, elle n'avance pas sans lui. */
export const suitLePersonnage = (scene: SceneState): ReadonlySet<string> =>
  new Set([
    ...Object.keys(scene.compagnons ?? {}),
    ...Object.values(scene.compagnons ?? {}).map((c) => c.entityId),
    ...Object.values(scene.familiers ?? {}).map((c) => c.entityId),
    ...Object.values(scene.mortsAnimes ?? {}).flatMap((m) => m.map((x) => x.entityId)),
    ...Object.values(scene.compagnies ?? {}).flatMap((c) => c.membres.map((x) => x.entityId)),
    ...Object.values(scene.gages ?? {}).flatMap((g) => g.map((x) => x.entityId)),
  ]);

/** La saison où l'on est dans la ville de la scène : celle de son dernier rattrapage. */
const saisonIci = (scene: SceneState): number | null => {
  const siteId = scene.life?.settlement.siteId;
  return siteId ? (scene.visitesDesVilles?.[siteId]?.quand ?? null) : null;
};

/** Sa ville sans famine : ce qu'est sa vie ordinaire, vers laquelle elle remonte. */
const sansFamine = (v: SettlementBlockData): SettlementBlockData => (v.history_present?.famine ? { ...v, history_present: { ...v.history_present, famine: null } } : v);

/** Ces personnes entrent dans les vies suivies, à la saison de la rencontre (§20.2). Rien au réglage `figees`. */
export function rencontrer(scene: SceneState, fiches: readonly (FicheDeCondition & { name: string })[]): SceneState {
  const [vies, ville, saison, life] = [scene.vies, villeDeLaScene(scene), saisonIci(scene), scene.life];
  if (!vies || !ville || saison === null || !life) return scene;
  const suivis = suitLePersonnage(scene);
  const connus = new Set(vies.gens.map((v) => v.id));
  const nouvelles = fiches
    .filter((f) => !connus.has(f.entityId) && !suivis.has(f.entityId))
    .flatMap((f): VieSuivie[] => {
      // Une personne sans page n'est suivie que si on la retrouvera à sa place.
      const sansPage = graineCalculee(f.entityId) !== null;
      const lue = sansPage ? personneQuiReste(scene, f.entityId) : conditionDuPnj(life, scene.time.day, f);
      if (!lue) return [];
      const { personne, condition } = lue;
      const figee = condition.statut === "enslaved" || personne.archetype === null || personne.archetype === "voyageur";
      const ordinaire = departDuFil(conditionDe(personne, sansFamine(life.settlement)), personne.archetype);
      const psyche = psycheUtile(f.psyche);
      const vie: VieSuivie = {
        id: f.entityId,
        nom: f.name.slice(0, 160) || "Cette personne",
        ...(sansPage ? { sansNom: true as const, lieu: life.locationId } : {}),
        ville,
        seed: personne.seed,
        ...(personne.chef ? { chef: true as const } : {}),
        ...(figee ? { figee: true as const } : {}),
        ...(personne.age === undefined ? {} : { age: personne.age }),
        // `ageAdulte` compte un cinquième de la vie : l'inverse donne ce que vit son espèce.
        ...(personne.adulte ? { adulte: personne.adulte, vie: Math.max(20, personne.adulte * 5) } : {}),
        ...(psyche ? { psyche } : {}),
        depuis: saison,
        depart: departDuFil(condition, personne.archetype),
        ordinaire: { bourse: ordinaire.bourse, toit: ordinaire.toit, travail: ordinaire.travail },
        gestes: [],
        faits: [],
      };
      // V4-301 : ce qu'elle tient, réglé comme elle l'avait réglé avant la rencontre.
      const { gestion } = gererJusqua(vie, { depuis: saison, jusqua: saison, psyche: psycheDeLaVie(vie), ville: villeDesFonctions(life.settlement), marche: null, commerce: null, convoites: [], page: life.settlement });
      return [gestion ? { ...vie, gestion } : vie];
    });
  return nouvelles.length === 0 ? scene : { ...scene, vies: { ...vies, gens: dansLesPlafonds([...vies.gens, ...nouvelles], ville) } };
}

/** Des personnes connues sans leur nom ont maintenant une page : la suite se dira avec lui. */
export function nommerLesVies(scene: SceneState, noms: ReadonlyMap<string, string>): SceneState {
  const { vies } = scene;
  if (!vies?.gens.some((v) => v.sansNom && noms.has(v.id))) return scene;
  return { ...scene, vies: { ...vies, gens: vies.gens.map((v) => (v.sansNom && noms.has(v.id) ? { ...v, nom: noms.get(v.id)!.slice(0, 160) || v.nom, sansNom: undefined } : v)) } };
}

/** Au-delà des plafonds, les vies les moins récentes redeviennent calculées ; jamais celles de qui est mort ou loin, qui reviendrait par oubli. */
function dansLesPlafonds(gens: VieSuivie[], ville: string): VieSuivie[] {
  const oublier = (liste: VieSuivie[], trop: number): Set<string> => new Set(liste.map((v, k) => ({ v, k })).filter(({ v }) => !nEstPlusLa(v)).sort((a, b) => a.v.depuis - b.v.depuis || a.k - b.k).slice(0, Math.max(0, trop)).map(({ v }) => v.id));
  const ici = gens.filter((v) => v.ville === ville);
  const partis = oublier(ici, ici.length - VIES_PAR_VILLE);
  const restent = gens.filter((v) => !partis.has(v.id));
  const deTrop = oublier(restent, restent.length - VIES_PAR_PARTIE);
  return restent.filter((v) => !deTrop.has(v.id)).slice(-VIES_PAR_PARTIE);
}

/** Un mois de vie modeste, une saison : ce que vaut un don pour qui le reçoit (choix maison, d'après le train de vie du SRD : 1 po par jour). */
const MOIS_CP = 3_000;
const forceDUneSomme = (cp: number): 0 | 1 | 2 | 3 => (cp >= 3 * MOIS_CP ? 3 : cp >= MOIS_CP ? 2 : cp >= MOIS_CP / 6 ? 1 : 0);
const FORCE: Record<DeedGravity, 1 | 2 | 3> = { mineur: 1, notable: 2, marquant: 3, legendaire: 3 };
/** Un vol ou une escroquerie dont on se souvient ont été manqués (`gestesFr.ts`) : ceux qui ont réussi viennent à part (`derobes`). */
const ACTE: Partial<Record<DeedKind, GesteSurUneVie>> = { agression: "hurt", sauvetage: "helped", guerison: "helped", charite: "helped", protection: "helped", service_rendu: "helped", liberation: "helped" };

export interface ActesDuTour {
  actes: readonly { kind: DeedKind; gravity: DeedGravity; victimId?: string | null }[];
  /** L'échange et le service du tour, tels que le détail les garde. */
  trade?: unknown;
  service?: unknown;
  /** À qui il vient de prendre quelque chose sans être vu, et ce qu'il a pris. */
  derobes?: readonly { id: string; objet: string | null }[];
  /** La seule autre personne présente, quand il n'y en a qu'une : c'est à elle que l'on donne. */
  seule?: string | null;
}
const SES_ECONOMIES = /bourse|\bor\b|argent|economi|coffre|caisse|recette|pieces|paie|salaire/;
const champ = (o: unknown, cle: string): unknown => (typeof o === "object" && o !== null ? (o as Record<string, unknown>)[cle] : undefined);

/** Ce que le tour a fait à des personnes suivies (§20.8) : `[qui, quoi, force]`. */
export function gestesDuTourSurLesVies(t: ActesDuTour): [string, GesteSurUneVie, 1 | 2 | 3][] {
  const out: [string, GesteSurUneVie, 1 | 2 | 3][] = t.actes.flatMap((a) => {
    const g = ACTE[a.kind];
    // Une gifle ne change pas une vie.
    return g && a.victimId && !(g === "hurt" && a.gravity === "mineur") ? [[a.victimId, g, FORCE[a.gravity]]] : [];
  });
  for (const d of t.derobes ?? []) out.push([d.id, "robbed", d.objet !== null && SES_ECONOMIES.test(aPlat(d.objet)) ? 3 : 1]);
  const [direction, statut, prix] = [champ(t.trade, "direction"), champ(t.trade, "status"), champ(t.trade, "price_cp")];
  const recoit = t.actes.find((a) => a.kind === "charite")?.victimId ?? t.seule;
  const force = typeof prix === "number" ? forceDUneSomme(prix) : 0;
  if (direction === "give" && statut === "settled" && typeof recoit === "string" && force !== 0) out.push([recoit, "given", force]);
  const [genre, qui, fait] = [champ(t.service, "kind"), champ(t.service, "entity_id"), champ(t.service, "status")];
  if (typeof qui === "string" && genre === "hire" && fait === "hired") out.push([qui, "hired", 1]);
  if (typeof qui === "string" && genre === "dismiss" && fait === "dismissed") out.push([qui, "dismissed", 1]);
  return out;
}

/** Les gestes entrent dans les vies de qui les a reçus ; tuer quelqu'un endeuille ceux que la partie sait être ses proches (`proches`). */
export function peserSurLesVies(scene: SceneState, t: ActesDuTour, proches: ReadonlyMap<string, readonly string[]> = new Map()): SceneState {
  const { vies } = scene;
  if (!vies || vies.gens.length === 0) return scene;
  const saison = saisonIci(scene);
  const morts = new Set(t.actes.flatMap((a) => (a.kind === "meurtre" && a.victimId ? [a.victimId] : [])));
  const gestes = [...gestesDuTourSurLesVies(t), ...[...morts].flatMap((m) => (proches.get(m) ?? []).map((id): [string, GesteSurUneVie, 1] => [id, "bereaved", 1]))];
  if (gestes.length === 0 && morts.size === 0) return scene;
  let change = false;
  const gens = vies.gens.map((v): VieSuivie => {
    if (morts.has(v.id)) {
      change = true;
      return { ...v, depart: { ...v.depart, sante: "dead" } };
    }
    const siens = gestes.filter(([id]) => id === v.id);
    if (siens.length === 0) return v;
    change = true;
    // Le même geste, répété dans la saison, ne compte qu'une fois : le plus fort.
    const quand = saison ?? v.depuis;
    let liste = v.gestes;
    for (const [, g, force] of siens) {
      const deja = liste.find(([s, x]) => s === quand && x === g);
      liste = deja ? liste.map((x) => (x === deja ? [quand, g, Math.max(force, deja[2])] : x)) : [...liste, [quand, g, force]];
    }
    return { ...v, gestes: liste.slice(-12) };
  });
  return change ? { ...scene, vies: { ...vies, gens } } : scene;
}

const annee = (source: string): number | null => {
  const m = /^[a-z_]+:(-?\d+):/.exec(source);
  return m ? Number(m[1]) : null;
};

/** Les malheurs de la ville, tels que son présent les dit, ajoutés à ceux que la partie a déjà vus. */
export function mauxDeLaVille(connus: ViesSuivies["maux"][string] | undefined, h: SettlementHistoryPresent | undefined, quand: number): ViesSuivies["maux"][string] {
  const out = [...(connus ?? [])];
  const poser = (m: Mal, debut: number, fin: number | null) => {
    const i = out.findIndex(([g, a, b]) => g === m && (a === debut || b === null));
    if (i >= 0) out[i] = [m, out[i]![1], fin];
    else out.push([m, debut, fin]);
  };
  const finir = (m: Mal) => {
    const i = out.findIndex(([g, , b]) => g === m && b === null);
    if (i >= 0) out[i] = [m, out[i]![1], Math.max(out[i]![1], quand - 1)];
  };
  for (const m of ["famine", "epidemic"] as const) {
    const f = h?.[m];
    if (f) poser(m, f.since * 4, f.end === null ? null : f.end * 4 + 3);
    else finir(m);
  }
  if (h?.war) poser("war", (annee(h.war) ?? Math.floor(quand / 4)) * 4, null);
  else finir("war");
  if ((h?.bands?.length ?? 0) > 0) poser("band", quand, null);
  else finir("band");
  return out.slice(-12);
}

/** Une vie avance jusqu'à la saison `quand` : l'état atteint devient son départ, et ce qu'elle a vécu s'ajoute à ses faits. `fil` : ce qui vient d'arriver, `null` si elle est restée la même. */
export function avancerUneVie(v: VieSuivie, p: { settlement: SettlementBlockData; maux: ViesSuivies["maux"][string]; quand: number; avecLePersonnage: boolean }): { vie: VieSuivie; fil: FilDeVie | null } {
  if (v.depuis >= p.quand) return { vie: v, fil: null };
  const suite: VieSuivie = { ...v, ...(v.age === undefined ? {} : { age: v.age + Math.floor((p.quand - v.depuis) / 4) }), depuis: p.quand, gestes: [], avantLeMj: undefined };
  // Avec le personnage, sa vie est celle de la route : elle reprendra d'ici.
  if (p.avecLePersonnage) return { vie: suite, fil: null };
  const fil = filDe(v, p.quand, { ville: p.settlement, maux: p.maux });
  const faits = garderLesFaits([...v.faits, ...fil.faits.map((f) => ({ saison: f.saison, quoi: f.quoi, cause: f.cause, dit: false }))]);
  return { vie: { ...suite, depart: fil.etat, faits, ...(fil.aidee || v.aidee ? { aidee: true as const } : {}) }, fil };
}

/** V4-301 — combien de saisons une offre tient. */
const SAISONS_D_UNE_OFFRE = 2;
const MURS_A_VENDRE: ReadonlySet<string> = new Set(["house", "shop"]);
/** Les murs que le personnage possède ici, et que personne ne lui dispute. */
const mursDIci = (scene: SceneState, ville: string): FonctionTenue[] =>
  Object.values(scene.fonctions ?? {}).flatMap((l) => l.filter((t) => t.fonction.genre === "owner" && t.fonction.cityId === ville && MURS_A_VENDRE.has(t.fonction.objet) && !t.usurpee && !t.occupee));
/** Le commerce du personnage ici, tel que les autres le voient. */
function commerceEnVue(scene: SceneState, ville: string) {
  const ici = Object.values(scene.fonctions ?? {}).flat().filter((x) => x.fonction.cityId === ville && !x.usurpee);
  const t = ici.find((x) => x.commerce);
  if (!t?.commerce) return null;
  const mains = 1 + (ici.find((x) => x.employes)?.employes?.length ?? 0);
  return { voisinId: t.commerce.voisin.id, vu: { metier: t.commerce.metier, vendeur: { mains, prix: cranDe(t.fonction, "price") as PrixDeCommerce } } };
}

/** Au plus trois nouvelles de personnes connues par retour (§20.9). */
export const NOUVELLES_DES_GENS = 3;

/**
 * Les vies de la ville avancent jusqu'à la saison `quand` : ce que chacune est
 * devenue est désormais son point de départ, et ce qui a le plus changé se dit.
 */
export function avancerLesVies(scene: SceneState, p: { ville: string; settlement: SettlementBlockData; quand: number; marche?: Marche | null }): { vies: ViesSuivies; nouvelles: { id: string; phrase: string }[]; fonctions: SceneState["fonctions"] } {
  const avant = scene.vies ?? VIES_VIDES;
  const maux = mauxDeLaVille(avant.maux[p.ville], p.settlement.history_present, p.quand);
  const suivis = suitLePersonnage(scene);
  const nouvelles: { v: VieSuivie; f: FaitDeVie; phrase: string }[] = [];
  // V4-301 : ce que chacune tient, elle le règle à la saison, comme le personnage règle le sien.
  const lieu = villeDesFonctions(p.settlement);
  const commerce = commerceEnVue(scene, p.ville);
  const murs = mursDIci(scene, p.ville);
  const offres = new Map<string, NonNullable<FonctionTenue["offre"]>>();
  const gens = avant.gens.map((v): VieSuivie => {
    if (v.ville !== p.ville) return v;
    const { vie: vecue, fil } = avancerUneVie(v, { settlement: p.settlement, maux, quand: p.quand, avecLePersonnage: suivis.has(v.id) });
    if (!fil) return vecue;
    // Le commerce d'en face se règle avec celui du personnage (`tenir.ts`), pas deux fois.
    const g = commerce && commerce.voisinId === v.id ? null : gererJusqua(vecue, { depuis: v.depuis, jusqua: p.quand, psyche: psycheDeLaVie(v), ville: lieu, page: p.settlement, marche: p.marche ?? null, commerce: commerce?.vu ?? null, convoites: murs.filter((t) => !t.offre && !offres.has(t.fonction.id)).map((t) => t.fonction.id) });
    const vie: VieSuivie = g ? { ...vecue, ...(g.ruinee ? { depart: { ...vecue.depart, bourse: Math.max(0, vecue.depart.bourse - 1) } } : {}), gestion: g.gestion ?? undefined, faits: garderLesFaits([...vecue.faits, ...g.faits.map((f) => ({ ...f, dit: false }))]) } : vecue;
    const voulu = g?.veut ? murs.find((t) => t.fonction.id === g.veut) : undefined;
    if (voulu) offres.set(voulu.fonction.id, { nom: nomDeLaVie(v).slice(0, 160), cp: Math.max(1, Math.round(prixDeRevente({ ...voulu, duCp: 0 }, lieu) * PRIME_D_UNE_OFFRE)), jusqua: p.quand + SAISONS_D_UNE_OFFRE });
    // Les gestes et la mort en jeu comptent déjà dans le départ ; un fait par genre suffit à raconter une absence.
    const lourds = [...fil.faits, ...((g?.faits ?? []) as FaitDeVie[])].sort((a, b) => poidsDuFait(b) - poidsDuFait(a) || b.saison - a.saison);
    const dit = lourds.find((f) => !estCache(f) && poidsDuFait(f) >= 2 && !(f.quoi === "departure" && fil.etat.absente === null) && direLeFaitDeVie(nomDeLaVie(v), f, fil.etat) !== null);
    if (dit) nouvelles.push({ v, f: dit, phrase: direLeFaitDeVie(nomDeLaVie(v), dit, fil.etat)! });
    return vie;
  });
  const dites = nouvelles.sort((a, b) => poidsDuFait(b.f) - poidsDuFait(a.f) || b.f.saison - a.f.saison).slice(0, NOUVELLES_DES_GENS);
  const apprises = new Map(dites.map((n) => [n.v.id, n.f]));
  const touche = (t: FonctionTenue) => offres.has(t.fonction.id) || (t.offre !== undefined && t.offre.jusqua < p.quand);
  const fonctions = scene.fonctions && Object.values(scene.fonctions).flat().some(touche)
    ? Object.fromEntries(Object.entries(scene.fonctions).map(([pc, l]) => [pc, l.map((t) => (touche(t) ? { ...t, offre: offres.get(t.fonction.id) } : t))]))
    : scene.fonctions;
  return {
    fonctions,
    vies: {
      gens: gens.map((v) => {
        const f = apprises.get(v.id);
        return f ? { ...v, faits: v.faits.map((x) => (x.saison === f.saison && x.quoi === f.quoi ? { ...x, dit: true } : x)) } : v;
      }),
      maux: Object.fromEntries(Object.entries({ ...avant.maux, [p.ville]: maux }).slice(-60)),
    },
    nouvelles: dites.map((n) => ({ id: `vie-${n.v.id}-${n.f.saison}`, phrase: n.phrase })),
  };
}

/** Au plus tant de présents dont la vie se dit en un tour. */
const VIES_DITES = 2;

/** Réservé au MJ : ce que des présents ont vécu, ce qu'ils en cachent. */
export function secretDesVies(scene: SceneState | null, presents: readonly { id: string; name: string }[]): { name: string; text: string }[] {
  if (!scene?.vies) return [];
  const par = new Map(scene.vies.gens.map((v) => [v.id, v]));
  return presents
    .flatMap((p) => {
      const v = par.get(p.id);
      const text = v ? phraseDuFil(p.name, v.faits.slice(-3) as unknown as FaitDeVie[], v.depart, v.aidee === true || v.gestes.some(([, g]) => g === "given" || g === "helped")) : "";
      return text === "" ? [] : [{ name: p.name, text }];
    })
    .slice(0, VIES_DITES);
}

/**
 * V4-301 — ce que les prix de qui tient ce lieu font à sa carte : 1, l'usage.
 * On ne le sait que d'une personne suivie : les autres restent au prix du lieu.
 */
export function facteurDeQuiTient(scene: SceneState): number {
  const [vies, life] = [scene.vies, scene.life];
  if (!vies || !life || life.locationId !== scene.locationId) return 1;
  const deLaMaison = new Set(life.workers.map((w) => w.entityId));
  const chef = vies.gens.find((v) => v.chef && v.gestion?.genre === "keeper" && (v.lieu === life.locationId || deLaMaison.has(v.id)) && !nEstPlusLa(v));
  const prix = chef?.gestion?.decisions.price;
  return PRIX_DE_COMMERCE.includes(prix as PrixDeCommerce) ? FACTEUR_DE_PRIX[prix as PrixDeCommerce] : 1;
}

/** V4-301 — le commerce d'en face est à quelqu'un que le personnage connaît, s'il en est un du même genre ici ; sinon, `null`. */
export function voisinConnu(scene: SceneState, ville: string, objet: string, seed: number): Voisin | null {
  const v = rivalPour((scene.vies?.gens ?? []).filter((x) => !nEstPlusLa(x)), ville, objet);
  if (!v) return null;
  const prix = v.gestion!.decisions.price as PrixDeCommerce;
  return { id: v.id, nom: v.nom.slice(0, 120), seed, prix: PRIX_DE_COMMERCE.includes(prix) ? prix : "usual", creuses: 0 };
}

/** Qui tenait le commerce d'en face est mort, parti, ou n'a plus d'affaire : quelqu'un d'autre l'a repris. Une vie qu'on ne suit plus n'est pas partie pour autant. */
export function voisinParti(scene: SceneState, n: Voisin): boolean {
  if (!n.id || n.ferme !== undefined) return false;
  const v = scene.vies?.gens.find((x) => x.id === n.id);
  return v !== undefined && (nEstPlusLa(v) || v.gestion?.genre !== "keeper");
}

/** V4-301 — ce qui arrive au commerce d'en face arrive à qui le tient : ses prix, ou la fermeture, avec sa cause. */
export function apresLeVoisin(vies: ViesSuivies, id: string, p: { saison: number; prix: PrixDeCommerce; ferme: "you" | "hard_times" | null }): ViesSuivies {
  return {
    ...vies,
    gens: vies.gens.map((v): VieSuivie => {
      if (v.id !== id || !v.gestion) return v;
      const avec = (quoi: FaitDeVie["quoi"], cause: FaitDeVie["cause"]) => garderLesFaits([...v.faits, { saison: p.saison, quoi, cause, dit: true }]);
      if (p.ferme) {
        const bourse = Math.max(0, v.depart.bourse - 1);
        return { ...v, chef: undefined, gestion: undefined, depart: { ...v.depart, bourse, travail: "none" }, faits: avec("shop_closes", p.ferme) };
      }
      if (p.prix === (v.gestion.decisions.price ?? "usual")) return v;
      return { ...v, gestion: { ...v.gestion, decisions: { ...v.gestion.decisions, price: p.prix } }, faits: avec(`price:${p.prix}`, "custom") };
    }),
  };
}
