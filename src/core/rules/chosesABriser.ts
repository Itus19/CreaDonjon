import donnees from "../../../data/srd/armes-et-armures-2024.json";
import { normalizeForMatching } from "../linker/normalize";
import { frapperUnObjet, profilDObjet, type ProfilDObjet, type TailleDObjet } from "./armesEtArmures";
import type { ThingQuality } from "./fineDc";
import { appliquerSurObjet, objetNomme, type ObjetDuMonde } from "./objetDuMonde";

/**
 * V4-189 — briser un objet en jeu (SRD 5.2.1, « Briser des objets ») : « je frappe la porte ». La chose visée est
 * celle que la phrase nomme, dans la pièce où se tient le personnage (`objetDuMonde.ts`) ; sa matière et sa taille
 * viennent de son nom (`data/srd/armes-et-armures-2024.json`, `chosesABriser`), sa solidité de la qualité tirée
 * comme son DD fin (`fineDc.ts`). Les dégâts subis restent sur l'objet de la scène, comme les marques `pan:` d'un
 * mur (V4-179). Forcer reste un test. Fonctions PURES.
 */

type Genre = "lock" | "forcible";
const CHOSES = donnees.objets.chosesABriser.choses as Record<string, { libelle: string; genre: Genre; matiere: string; taille: TailleDObjet }>;

export interface ChoseABriser {
  /** Le nom sans accents (« porte »), celui de l'objet du monde et du DD fin. */
  nom: string;
  /** Le nom à l'écran, avec son article (« la porte »). */
  libelle: string;
  genre: Genre;
  matiere: string;
  taille: TailleDObjet;
}

/**
 * La chose à briser que la phrase nomme, ou `null`. « Je frappe à la porte » toque : ce n'est pas un coup.
 * Un mur n'en est pas une (il se brise par ses pans).
 */
export function choseABriserNommee(texte: string): ChoseABriser | null {
  const net = normalizeForMatching(texte);
  if (/\b(?:frapp\w*|tap\w*|cogn\w*|toqu\w*)\s+(?:a|au|aux)\b/.test(net)) return null;
  const nom = objetNomme(texte);
  const c = nom ? CHOSES[nom] : undefined;
  return nom && c ? { nom, ...c } : null;
}

/** Le rang d'une qualité (basse, moyenne, haute), le même pour une serrure et une fermeture. */
const RANG: Record<string, 0 | 1 | 2> = { simple: 0, good: 1, master: 2, flimsy: 0, sturdy: 1, reinforced: 2 };

/** Le profil de la chose : la qualité basse est fragile, les autres résistantes ; la haute a un seuil de dégâts. */
export function profilDeLaChose(chose: ChoseABriser, qualite: ThingQuality): ProfilDObjet {
  const rang = RANG[qualite] ?? 1;
  const profil = profilDObjet({
    matiere: chose.matiere,
    taille: chose.taille,
    solidite: rang === 0 ? "fragile" : "resilient",
    ...(rang === 2 ? { seuil: donnees.objets.chosesABriser.seuilDeLaQualiteHaute } : {}),
  });
  if (!profil) throw new RangeError(`Matière ${chose.matiere} inconnue pour ${chose.nom}`);
  return profil;
}

const capitale = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « est » ou « sont » (les menottes) : les phrases n'accordent aucun adjectif, seulement le verbe. */
const verbe = (c: ChoseABriser, sg: string, pl: string) => (c.libelle.startsWith("les ") ? pl : sg);

/**
 * Le coup sur la chose : ses dégâts subis montent ; à 0 PV elle cède (brisée, ses fermetures ne tiennent plus).
 * Rend l'objet du monde à ranger et la phrase du journal.
 */
export function frapperLaChose(objet: ObjetDuMonde, chose: ChoseABriser, profil: ProfilDObjet, coup: readonly { type?: string; montant: number }[]): { objet: ObjetDuMonde; fait: string; cede: boolean } {
  if (objet.degrade) return { objet, fait: `${capitale(chose.libelle)} ${verbe(chose, "est", "sont")} déjà en morceaux.`, cede: false };
  const r = frapperUnObjet(profil, objet.degats ?? 0, coup);
  const brut = coup.reduce((s, d) => s + d.montant, 0);
  if (r.subis === 0) {
    const pourquoi = profil.seuil !== null && brut < profil.seuil ? `sous son seuil de dégâts (${profil.seuil}), le coup ne lui fait rien` : "le coup ne lui fait rien";
    return { objet, fait: `${capitale(chose.libelle)} ${verbe(chose, "encaisse", "encaissent")} : ${pourquoi} (${r.restants} PV sur ${profil.hp}).`, cede: false };
  }
  if (r.cede) {
    const brise = appliquerSurObjet({ ...objet, degats: r.degats }, { op: "break" }, { lanceurId: "", maintenant: 0 }).objet;
    return { objet: brise, fait: `${capitale(chose.libelle)} ${verbe(chose, "subit", "subissent")} ${r.subis} dégâts et ${verbe(chose, "cède", "cèdent")} : en morceaux, plus rien ne ferme.`, cede: true };
  }
  return { objet: { ...objet, degats: r.degats }, fait: `${capitale(chose.libelle)} ${verbe(chose, "subit", "subissent")} ${r.subis} dégâts (${r.restants} PV sur ${profil.hp}, CA ${profil.ac}).`, cede: false };
}
