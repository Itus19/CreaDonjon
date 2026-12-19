import { normalizeForMatching } from "../linker/normalize";
import { seedFromId } from "./priceList";
import { appliquerSurObjet, cleDObjet, FERMETURES, OBJETS_DU_MONDE_GARDES, phraseSurObjet, type EffetSurObjet, type Fermeture, type ObjetDuMonde } from "./objetDuMonde";
import { examinerIllusion, ILLUSIONS_GARDEES, toucherIllusion, type Illusion } from "./illusion";
import { lameDuTarot, MIMIQUE, phraseDEngluage, TAROT } from "./objetsDIllusion";
import { MAX_ILLUSIONS_DU_LIEU, MAX_OBJETS_DU_LIEU, type WorldMagicBlockData } from "../schemas/blocks/worldMagic";

/**
 * V4-196 — les gestes du MJ sur le bloc « Magie du lieu », à la table.
 * Fonctions PURES : le serveur fournit les dés (règle 8), le DD des sorts du
 * lanceur et les noms ; il écrit le bloc rendu.
 *
 * Les sorts sur un objet reprennent les charges du SRD (`spell-effects-2024.json`,
 * vérifiées par le test) : Déblocage, Verrou magique, Réparation.
 */

/** Les sorts qu'on joue sur un objet du lieu, avec leur effet (`object_effect`). */
export const SORTS_SUR_OBJET = {
  knock: { nom: "Déblocage", effet: { op: "open", releases: ["lock", "bar", "stuck"], suppress_minutes: 10, noise_m: 90 } },
  "arcane-lock": { nom: "Verrou magique", effet: { op: "lock", magic: true } },
  mending: { nom: "Réparation", effet: { op: "repair", max_size_m: 0.3 } },
} as const satisfies Record<string, { nom: string; effet: EffetSurObjet }>;
export type SortSurObjet = keyof typeof SORTS_SUR_OBJET;

/** Les sorts d'illusion qu'on pose à la table, avec ce que dit leur charge (`create_illusion`) et leur durée (SRD 5.2.1). */
export const SORTS_D_ILLUSION = {
  "minor-illusion": { nom: "Illusion mineure", sens: "image_or_sound", tailleM: 1.5, transparente: false, concentration: false, minutes: 1 },
  "silent-image": { nom: "Image silencieuse", sens: "image", tailleM: 4.5, transparente: true, concentration: true, minutes: 10 },
  "major-image": { nom: "Image majeure", sens: "image_sound", tailleM: 6, transparente: true, concentration: true, minutes: 10 },
  "hallucinatory-terrain": { nom: "Terrain hallucinatoire", sens: "image_sound", tailleM: 45, transparente: false, concentration: false, minutes: 24 * 60 },
} as const;
export type SortDIllusion = keyof typeof SORTS_D_ILLUSION;

/**
 * Une table sans horloge à la minute : le bloc garde son temps écoulé
 * (`minutes`), que le MJ avance (« Le temps passe ») ; une illusion d'objet
 * (Tarot, mimique) tient jusqu'à ce qu'on la dissipe.
 */
const TOUJOURS = Number.MAX_SAFE_INTEGER;
export const PAS_DE_TEMPS = [1, 10, 60, 480] as const;

export type GesteDeMagieDuLieu =
  | { kind: "objet_poser"; nom: string; piece: string | null; fermetures: Fermeture[] }
  | { kind: "objet_sort"; cle: string; sort: SortSurObjet; lanceurId: string; lanceurNom: string }
  | { kind: "objet_etat"; cle: string; etat: "ouvrir" | "fermer" | "briser" | "retablir" | "retirer" }
  | { kind: "illusion_poser"; sort: SortDIllusion; lanceurId: string; apparence: string; piece: string | null; son: boolean; dd: number; id: string }
  | { kind: "illusion_etude"; illusionId: string; parId: string; parNom: string; total: number }
  | { kind: "illusion_touchee"; illusionId: string; parId: string; parNom: string }
  | { kind: "illusion_percee"; illusionId: string; parId: string; percee: boolean }
  | { kind: "illusion_retirer"; illusionId: string }
  /** V4-196 : une lame du Tarot fantasmagorique tirée par `lanceurId`, le d100 lancé par le serveur. */
  | { kind: "illusion_tarot"; lanceurId: string; lanceurNom: string; d100: number; piece: string | null; id: string }
  /** V4-196 : une mimique sous sa forme d'objet (Changement d'aspect). */
  | { kind: "mimique_poser"; apparence: string; piece: string | null; id: string }
  /** V4-196 : le temps passe dans ce lieu ; ce qui a fini tombe. */
  | { kind: "temps"; minutes: number };

/** `agrippe` : la créature qu'une mimique touchée vient d'engluer (le service lui pose l'état). */
export type IssueDeMagieDuLieu = { data: WorldMagicBlockData; fait: string; agrippe?: { id: string; evasionDd: number } } | { erreur: string };

/** Le temps écoulé du bloc, en minutes. */
export function tempsDuLieu(data: WorldMagicBlockData): number {
  return data.minutes ?? 0;
}

/** Ce qu'il reste d'une durée, en mots (« encore 8 min ») ; `null` : elle tient jusqu'à dissipation. */
export function resteEnMots(jusquA: number, maintenant: number): string | null {
  if (jusquA >= TOUJOURS) return null;
  const m = Math.max(0, jusquA - maintenant);
  return m >= 120 ? `encore ${Math.round(m / 60)} h` : `encore ${m} min`;
}

/**
 * V4-196 (compléments) — en solo, la scène reprend une fois la magie que le
 * bloc « Magie du lieu » garde (une mimique posée par le MJ, un Verrou
 * magique) : les durées se décalent du temps du bloc à l'horloge de la
 * partie (`maintenant`, minutes absolues), ce qui a fini tombe, et ce que la
 * scène sait déjà (même illusion, même objet) l'emporte.
 */
export function magieDuBlocDansLaScene(
  scene: { illusions: readonly Illusion[]; objetsDuMonde: Readonly<Record<string, ObjetDuMonde>> },
  data: WorldMagicBlockData,
  maintenant: number
): { illusions: Illusion[]; objetsDuMonde: Record<string, ObjetDuMonde> } {
  const t = tempsDuLieu(data);
  const decale = (jusquA: number) => (jusquA >= TOUJOURS ? TOUJOURS : maintenant + (jusquA - t));
  const venues = data.illusions.filter((i) => i.jusquA > t && !scene.illusions.some((x) => x.id === i.id)).map((i) => ({ ...i, jusquA: decale(i.jusquA) }));
  const objets: Record<string, ObjetDuMonde> = { ...scene.objetsDuMonde };
  for (const o of data.objets) {
    const cle = cleDObjet(o);
    if (objets[cle] || Object.keys(objets).length >= OBJETS_DU_MONDE_GARDES) continue;
    const leve = o.verrouMagique?.leveJusquA;
    objets[cle] = leve === undefined || !o.verrouMagique ? o : { ...o, verrouMagique: { ...o.verrouMagique, leveJusquA: Math.max(0, decale(leve)) } };
  }
  return { illusions: [...scene.illusions, ...venues].slice(-ILLUSIONS_GARDEES), objetsDuMonde: objets };
}

/** Le nom d'un objet tel que le noyau le compare (sans accents ni casse). */
export function nomDObjet(nom: string): string {
  return normalizeForMatching(nom).trim().slice(0, 40);
}

const article = (nom: string) => `« ${nom} »`;

export function jouerSurLaMagieDuLieu(data: WorldMagicBlockData, locationId: string, g: GesteDeMagieDuLieu): IssueDeMagieDuLieu {
  switch (g.kind) {
    case "objet_poser": {
      const nom = nomDObjet(g.nom);
      if (!nom) return { erreur: "Il faut un nom d'objet." };
      const objet: ObjetDuMonde = { locationId, piece: g.piece, nom, fermetures: [...new Set(g.fermetures.filter((f) => (FERMETURES as readonly string[]).includes(f)))] };
      if (data.objets.some((o) => cleDObjet(o) === cleDObjet(objet))) return { erreur: `${article(nom)} est déjà dans ce lieu.` };
      if (data.objets.length >= MAX_OBJETS_DU_LIEU) return { erreur: `Ce lieu garde au plus ${MAX_OBJETS_DU_LIEU} objets.` };
      return { data: { ...data, objets: [...data.objets, objet] }, fait: `${article(nom)} est posé dans ce lieu.` };
    }
    case "objet_sort": {
      const objet = data.objets.find((o) => cleDObjet(o) === g.cle);
      if (!objet) return { erreur: "Objet introuvable." };
      const sort = SORTS_SUR_OBJET[g.sort];
      // Déblocage réprime le Verrou magique 10 minutes du temps du lieu ; « Rétablir » le fait tenir plus tôt.
      const r = appliquerSurObjet(objet, sort.effet, { lanceurId: g.lanceurId, maintenant: tempsDuLieu(data) });
      return { data: remplacerObjet(data, g.cle, r.objet), fait: phraseSurObjet(r.issue, { qui: g.lanceurNom, sort: `${g.lanceurNom}, ${sort.nom}`, nom: article(objet.nom), ...("noise_m" in sort.effet ? { bruitM: sort.effet.noise_m } : {}) }) };
    }
    case "objet_etat": {
      const objet = data.objets.find((o) => cleDObjet(o) === g.cle);
      if (!objet) return { erreur: "Objet introuvable." };
      const nom = article(objet.nom);
      switch (g.etat) {
        case "retirer":
          return { data: { ...data, objets: data.objets.filter((o) => cleDObjet(o) !== g.cle) }, fait: `${nom} est retiré du lieu.` };
        case "ouvrir":
          if (objet.verrouMagique && objet.verrouMagique.leveJusquA === undefined) return { erreur: `${nom} porte un Verrou magique : seule la magie l'ouvre (Déblocage, Dissipation de la magie).` };
          return { data: remplacerObjet(data, g.cle, { ...objet, fermetures: [] }), fait: `${nom} est ouvert.` };
        case "fermer":
          return { data: remplacerObjet(data, g.cle, { ...objet, fermetures: objet.fermetures.includes("lock") ? objet.fermetures : [...objet.fermetures, "lock"] }), fait: `${nom} est fermé à clé.` };
        case "briser":
          return { data: remplacerObjet(data, g.cle, { ...objet, degrade: true, fermetures: [] }), fait: `${nom} est brisé ; il ne ferme plus.` };
        case "retablir": {
          if (!objet.verrouMagique) return { erreur: `${nom} n'a pas de Verrou magique.` };
          const v = { ...objet.verrouMagique };
          delete v.leveJusquA;
          return { data: remplacerObjet(data, g.cle, { ...objet, verrouMagique: v }), fait: `Le Verrou magique de ${nom} tient de nouveau.` };
        }
      }
      return { erreur: "Geste inconnu." };
    }
    case "illusion_poser": {
      const s = SORTS_D_ILLUSION[g.sort];
      const apparence = g.apparence.trim().slice(0, 200);
      if (!apparence) return { erreur: "Dis ce que montre l'illusion." };
      // Le même lanceur qui relance le même sort remplace la précédente (comme en solo, `poserIllusion`).
      const autres = data.illusions.filter((i) => !(i.lanceurId === g.lanceurId && i.sortCle === g.sort));
      if (autres.length >= MAX_ILLUSIONS_DU_LIEU) return { erreur: `Ce lieu garde au plus ${MAX_ILLUSIONS_DU_LIEU} illusions.` };
      const illusion: Illusion = {
        id: g.id,
        lanceurId: g.lanceurId,
        sortCle: g.sort,
        sortNom: s.nom,
        apparence,
        sens: s.sens === "image_or_sound" ? (g.son ? "sound" : "image") : s.sens,
        tailleM: s.tailleM,
        dd: g.dd,
        locationId,
        piece: g.piece,
        jusquA: tempsDuLieu(data) + s.minutes,
        concentration: s.concentration,
        transparenteUneFoisPercee: s.transparente,
        percee: [],
        examinee: [],
      };
      return { data: { ...data, illusions: [...autres, illusion] }, fait: `${s.nom} : ${apparence} (DD ${g.dd}).` };
    }
    case "illusion_etude": {
      const i = data.illusions.find((x) => x.id === g.illusionId);
      if (!i) return { erreur: "Illusion introuvable." };
      const r = examinerIllusion(i, g.parId, g.total);
      return { data: remplacerIllusion(data, r.illusion), fait: `Étude de ${g.parNom} (Investigation ${g.total} contre DD ${i.dd}) : ${r.percee ? "l'illusion est percée" : "elle y croit encore"}.` };
    }
    case "illusion_touchee": {
      const i = data.illusions.find((x) => x.id === g.illusionId);
      if (!i) return { erreur: "Illusion introuvable." };
      if (i.engluage !== undefined) {
        // La mimique touchée se révèle (elle n'est plus un objet pour personne) et adhère à qui l'a touchée.
        return { data: { ...data, illusions: data.illusions.filter((x) => x.id !== i.id) }, fait: phraseDEngluage(g.parNom, i.apparence, i.engluage), agrippe: { id: g.parId, evasionDd: i.engluage } };
      }
      const r = toucherIllusion(i, g.parId);
      return { data: remplacerIllusion(data, r.illusion), fait: r.percee ? `${g.parNom} touche ${i.apparence} : la main passe au travers, l'illusion est percée.` : `${g.parNom} ne peut rien toucher : un son ne se touche pas.` };
    }
    case "illusion_percee": {
      const i = data.illusions.find((x) => x.id === g.illusionId);
      if (!i) return { erreur: "Illusion introuvable." };
      const percee = g.percee ? [...new Set([...i.percee, g.parId])] : i.percee.filter((x) => x !== g.parId);
      return { data: remplacerIllusion(data, { ...i, percee }), fait: g.percee ? "Marquée percée." : "Marquée trompée." };
    }
    case "illusion_tarot": {
      if (data.illusions.length >= MAX_ILLUSIONS_DU_LIEU) return { erreur: `Ce lieu garde au plus ${MAX_ILLUSIONS_DU_LIEU} illusions.` };
      const apparence = lameDuTarot(g.d100).replace("la personne qui a tiré la lame", g.lanceurNom);
      const illusion: Illusion = { ...illusionDObjet(g.id, g.piece, locationId, apparence), lanceurId: g.lanceurId, sortCle: TAROT.cle, sortNom: TAROT.nom, dd: TAROT.dd };
      return { data: { ...data, illusions: [...data.illusions, illusion] }, fait: `${g.lanceurNom} pioche une lame du ${TAROT.nom} (d100 = ${g.d100}) : apparaît ${apparence} (DD ${TAROT.dd} pour la percer, jusqu'à dissipation).` };
    }
    case "mimique_poser": {
      const apparence = g.apparence.trim().slice(0, 200);
      if (!apparence) return { erreur: "Dis l'objet que la mimique imite." };
      if (data.illusions.length >= MAX_ILLUSIONS_DU_LIEU) return { erreur: `Ce lieu garde au plus ${MAX_ILLUSIONS_DU_LIEU} illusions.` };
      const illusion: Illusion = { ...illusionDObjet(g.id, g.piece, locationId, apparence), lanceurId: `${MIMIQUE.cle}:${g.id}`, sortCle: MIMIQUE.cle, sortNom: `${MIMIQUE.nom} (Changement d'aspect)`, dd: MIMIQUE.dd, engluage: MIMIQUE.evasionDd };
      return { data: { ...data, illusions: [...data.illusions, illusion] }, fait: `Une mimique imite ${apparence} (DD ${MIMIQUE.dd} pour la reconnaître).` };
    }
    case "temps": {
      const minutes = Math.trunc(g.minutes);
      if (!(minutes >= 1 && minutes <= 7 * 24 * 60)) return { erreur: "Entre 1 minute et 7 jours." };
      const maintenant = tempsDuLieu(data) + minutes;
      const finies = data.illusions.filter((i) => i.jusquA <= maintenant);
      const reverrouilles = data.objets.filter((o) => o.verrouMagique?.leveJusquA !== undefined && o.verrouMagique.leveJusquA <= maintenant);
      const objets = data.objets.map((o) => {
        if (!reverrouilles.includes(o) || !o.verrouMagique) return o;
        const v = { ...o.verrouMagique };
        delete v.leveJusquA;
        return { ...o, verrouMagique: v };
      });
      const faits = [...finies.map((i) => `${i.sortNom} se dissipe : ${i.apparence} disparaît`), ...reverrouilles.map((o) => `le Verrou magique de ${article(o.nom)} tient de nouveau`)];
      const duree = minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`;
      return { data: { ...data, minutes: maintenant, objets, illusions: data.illusions.filter((i) => !finies.includes(i)) }, fait: faits.length > 0 ? `+${duree} : ${faits.join(" ; ")}.` : `+${duree} : rien ne prend fin.` };
    }
    case "illusion_retirer": {
      const i = data.illusions.find((x) => x.id === g.illusionId);
      if (!i) return { erreur: "Illusion introuvable." };
      return { data: { ...data, illusions: data.illusions.filter((x) => x.id !== g.illusionId) }, fait: `${i.sortNom} se dissipe : ${i.apparence} disparaît.` };
    }
  }
}

/** Les rounds d'un combat durent 6 secondes : dix font une minute. */
export const ROUNDS_PAR_MINUTE = 10;

/**
 * V4-196 (compléments) — les rounds du combat de la campagne font passer le
 * temps du lieu, par minutes pleines (le reste attend les rounds suivants).
 * Un combat que le bloc ne connaît pas encore compte depuis son premier round
 * (le bloc existait avant lui), sauf pour un bloc `neuf`, qui part du round en
 * cours. Ce qui finit tombe comme au geste « Le temps passe ».
 */
export function lesRoundsDuCombat(
  data: WorldMagicBlockData,
  locationId: string,
  combat: { id: string; round: number } | null,
  o: { neuf: boolean } = { neuf: false }
): { data: WorldMagicBlockData; minutes: number; fait: string | null } {
  if (!combat) return { data, minutes: 0, fait: null };
  const depuis = data.combat?.id === combat.id ? data.combat.round : o.neuf ? combat.round : 1;
  const minutes = Math.floor(Math.max(0, combat.round - depuis) / ROUNDS_PAR_MINUTE);
  const tampon = { id: combat.id, round: depuis + minutes * ROUNDS_PAR_MINUTE };
  if (minutes === 0) return { data: { ...data, combat: tampon }, minutes: 0, fait: null };
  const r = jouerSurLaMagieDuLieu(data, locationId, { kind: "temps", minutes: Math.min(minutes, 7 * 24 * 60) });
  if ("erreur" in r) return { data: { ...data, combat: tampon }, minutes: 0, fait: null };
  return { data: { ...r.data, combat: tampon }, minutes, fait: `Les rounds du combat : ${r.fait}` };
}

/** V4-196 — les lieux et pièces où une mimique peut attendre (ruines, cryptes, caves, trésors…), sur le nom sans accents. */
export const LIEUX_A_MIMIQUE = /\b(ruines?|cryptes?|caveaux?|tombeaux?|tombes?|catacombes?|donjons?|souterrains?|tresors?|reserves?|caves?|grottes?|repaires?|mines?|oubliettes?)\b/;
/** Une fois sur six dans un tel endroit (choix du moteur, V4-196). */
const UNE_MIMIQUE_SUR = 6;
const DEGUISEMENTS = ["un coffre cerclé de fer", "une malle cloutée", "une porte de bois renforcée", "un tonneau cerclé", "une armoire massive", "un coffret orné"] as const;

/**
 * V4-196 (compléments) — en solo, le moteur cache seul une mimique : dans un
 * lieu ou une pièce dont le nom dit un endroit sombre (`LIEUX_A_MIMIQUE`),
 * une fois sur six, à graine fixe (ADR 0104 : la même pièce redonne le même
 * tirage, rien n'est stocké avant). `cle` : ce qui marque l'endroit tiré dans
 * la scène ; `apparence` `null` : pas de mimique ici.
 */
export function mimiqueTiree(p: { locationId: string; lieuNom: string; piece: string | null }): { cle: string; apparence: string | null } {
  const graine = seedFromId(`${p.locationId}|${p.piece ?? ""}|mimique`);
  const cle = `mimique:${graine.toString(36)}`;
  const sombre = LIEUX_A_MIMIQUE.test(normalizeForMatching(p.lieuNom)) || (p.piece !== null && LIEUX_A_MIMIQUE.test(normalizeForMatching(p.piece)));
  if (!sombre || graine % UNE_MIMIQUE_SUR !== 0) return { cle, apparence: null };
  return { cle, apparence: DEGUISEMENTS[Math.floor(graine / UNE_MIMIQUE_SUR) % DEGUISEMENTS.length]! };
}

/** Le gabarit d'une illusion posée par un objet ou une créature : une image, qui tient jusqu'à dissipation. */
function illusionDObjet(id: string, piece: string | null, locationId: string, apparence: string): Omit<Illusion, "lanceurId" | "sortCle" | "sortNom" | "dd"> {
  return { id, apparence, sens: "image", tailleM: 3, locationId, piece, jusquA: TOUJOURS, concentration: false, transparenteUneFoisPercee: false, percee: [], examinee: [] };
}

function remplacerObjet(data: WorldMagicBlockData, cle: string, objet: ObjetDuMonde): WorldMagicBlockData {
  return { ...data, objets: data.objets.map((o) => (cleDObjet(o) === cle ? objet : o)) };
}

function remplacerIllusion(data: WorldMagicBlockData, illusion: Illusion): WorldMagicBlockData {
  return { ...data, illusions: data.illusions.map((i) => (i.id === illusion.id ? illusion : i)) };
}

/** L'état d'un objet en mots, pour la pastille de sa ligne. */
export function etatDObjet(o: ObjetDuMonde): { texte: string; ton: "ok" | "mal" | "or" | "gris" } {
  if (o.verrouMagique) return o.verrouMagique.leveJusquA !== undefined ? { texte: "Verrou magique réprimé", ton: "gris" } : { texte: "Verrou magique", ton: "or" };
  if (o.degrade) return { texte: "brisé", ton: "mal" };
  if (o.fermetures.length > 0) return { texte: `fermé (${o.fermetures.map((f) => ({ lock: "serrure", bar: "barre", stuck: "coincé" })[f]).join(", ")})`, ton: "gris" };
  return { texte: "ouvert", ton: "ok" };
}
