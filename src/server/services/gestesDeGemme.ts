import "server-only";
import { serverRng } from "@/src/server/services/rng";
import { BASES } from "@/src/core/butin/bases";
import { chatonsDe, dessertir, lireUnGesteDeGemme, magieDeGemme, nomDeGemme, PHRASES_DE_GEMME, refusDeTailler, sertir, tailler, taillerDansLeSac, type GesteDeGemme } from "@/src/core/butin/gemmes";
import { baseDe, valeurDeGemme } from "@/src/core/butin/objetAssemble";
import { TABLES_DU_BUTIN } from "@/src/core/butin/tables";
import { FABRICATION_SRD } from "@/src/core/rules/fabricationSrd";
import type { PersoArtisan } from "@/src/core/rules/fabrication";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { GEMMES_FR } from "@/src/i18n/butinFr";
import { itemLabel } from "@/src/server/services/characterActions";

/**
 * V4-430 (specs/butin-procedural.md §17) — tailler, sertir et retirer une gemme : le même geste depuis une phrase du solo et
 * depuis l'Atelier. Le dé est jeté ici (règle 8), les règles sont dans `src/core/butin/gemmes.ts` ; qui appelle lit et
 * écrit le sac. Aucune lecture de base.
 */

/** L'outil du métier : tailler le demande toujours, sertir l'accepte d'un joaillier. */
const OUTIL = "jewelers-tools";
const MINUTES_AU_CHATON = 60;

type Noms = Readonly<Record<string, string>>;
type Artisan = Pick<PersoArtisan, "outilsPossedes" | "niveauDeMetier">;

const gemmesDuSac = (inv: InventoryBlockData) => inv.items.flatMap((i) => (i.gem && i.qty > 0 ? [{ ligne: i, gem: i.gem }] : []));
const objetsAChaton = (inv: InventoryBlockData) => inv.items.filter((i) => i.qty > 0 && chatonsDe(i.made) > 0);
const niveauDe = (perso: Artisan): number => perso.niveauDeMetier?.(OUTIL) ?? 0;

export const aLesOutilsDeJoaillier = (perso: Pick<PersoArtisan, "outilsPossedes">): boolean => perso.outilsPossedes.includes(OUTIL);

/** Le geste que la phrase dit, d'après ce qu'il y a dans le sac. */
export function gesteDeLaPhrase(texte: string, inv: InventoryBlockData, noms: Noms): GesteDeGemme | null {
  const gemmes = gemmesDuSac(inv).map(({ ligne, gem }) => ({ id: ligne.id, nom: nomDeGemme(gem), kind: gem.kind }));
  // Le nom de sa base suffit à le désigner ; le nom entier passe devant.
  const objets = objetsAChaton(inv).map((i) => ({ id: i.id, noms: [itemLabel(i, noms), BASES.get(baseDe(i) ?? "")?.nom ?? ""].filter(Boolean) }));
  return gemmes.length === 0 && !objets.some((o) => inv.items.find((i) => i.id === o.id)?.made?.gem) ? null : lireUnGesteDeGemme(texte, { gemmes, objets });
}

const essayer = (inv: InventoryBlockData, objet: InventoryItem, gemme: string, noms: Noms) => {
  const base = BASES.get(baseDe(objet) ?? "");
  return sertir(inv, { objet: objet.id, gemme, arme: base?.arme ?? null, armure: base?.armure ?? false, nomDeLObjet: itemLabel(objet, noms) });
};

export type IssueDuGeste = { inventaire: InventoryBlockData; fait: string; minutes: number } | { refus: string };

export function jouerUnGesteDeGemme(p: { inventaire: InventoryBlockData; geste: GesteDeGemme; perso: Artisan; /** Un joaillier prête son établi. */ joaillier: boolean; noms: Noms }): IssueDuGeste {
  const { inventaire, geste, perso, noms } = p;
  const outille = aLesOutilsDeJoaillier(perso);
  const nouvelId = () => crypto.randomUUID();
  if (geste.kind === "tailler") {
    const gem = inventaire.items.find((i) => i.id === geste.gemId)?.gem;
    if (!gem) return { refus: GEMMES_FR.disparue };
    if (!outille) return { refus: GEMMES_FR.sansOutils };
    const niveau = niveauDe(perso);
    const refus = refusDeTailler(gem, niveau);
    if (refus) return { refus };
    const de = serverRng.nextInt(20) + 1;
    const faite = tailler(gem, de, niveau);
    const jet = `${de} au dé ${niveau < 0 ? "−" : "+"} ${Math.abs(niveau)} de métier : ${de + niveau}`;
    return {
      inventaire: taillerDansLeSac(inventaire, geste.gemId, faite, nouvelId),
      fait: GEMMES_FR.taillee({ avant: nomDeGemme(gem), apres: nomDeGemme(faite), jet, ratee: faite.cut === "cracked" }),
      minutes: FABRICATION_SRD.minutesParJour,
    };
  }
  if (!outille && !p.joaillier) return { refus: GEMMES_FR.sansOutilsNiJoaillier };
  const objet = inventaire.items.find((i) => i.id === geste.itemId);
  if (!objet) return { refus: GEMMES_FR.disparue };
  if (geste.kind === "sertir") {
    const gem = inventaire.items.find((i) => i.id === geste.gemId)?.gem;
    const issue = essayer(inventaire, objet, geste.gemId, noms);
    if ("refus" in issue) return issue;
    return { ...issue, fait: GEMMES_FR.sertie(nomDeGemme(gem!), itemLabel(objet, noms)), minutes: MINUTES_AU_CHATON };
  }
  const issue = dessertir(inventaire, geste.itemId, nouvelId);
  if ("refus" in issue) return issue;
  return { ...issue, fait: GEMMES_FR.dessertie(nomDeGemme(objet.made!.gem!), itemLabel(objet, noms)), minutes: MINUTES_AU_CHATON };
}

/** Ce que l'Atelier montre des gemmes du sac ; `null` : le sac n'en a pas. */
export interface GemmesDeLAtelier {
  pierres: {
    id: string;
    nom: string;
    qty: number;
    texte: string;
    /** Ce que sa magie fera dans un chaton. */
    magie: string | null;
    valeurCp: number;
    /** Brute : ce que demande sa taille. */
    taille: { metier: number; refus: string | null; phrase: string } | null;
    /** Taillée : les objets à chaton du sac, et ce qui en écarte certains. */
    chatons: { itemId: string; nom: string; refus: string | null; phrase: string }[];
  }[];
  serties: { itemId: string; nom: string; gemme: string; phrase: string }[];
  /** Pourquoi rien ne se sertit ici ; `null` : on a de quoi. */
  refusDuChaton: string | null;
}

export function gemmesDeLAtelier(p: { inventaire: InventoryBlockData | undefined; perso: Artisan; joaillier: boolean; noms: Noms }): GemmesDeLAtelier | null {
  const inv = p.inventaire;
  const [pierres, objets] = inv ? [gemmesDuSac(inv), objetsAChaton(inv)] : [[], []];
  const serties = objets.filter((o) => o.made?.gem);
  if (!inv || pierres.length + serties.length === 0) return null;
  const niveau = niveauDe(p.perso);
  const outille = aLesOutilsDeJoaillier(p.perso);
  return {
    pierres: pierres.map(({ ligne, gem }) => ({
      id: ligne.id,
      nom: nomDeGemme(gem),
      qty: ligne.qty,
      texte: TABLES_DU_BUTIN.gemmes.get(gem.kind)?.text ?? "",
      magie: magieDeGemme(gem),
      valeurCp: valeurDeGemme(gem),
      taille: gem.cut === "rough" ? { metier: niveau, refus: outille ? refusDeTailler(gem, niveau) : GEMMES_FR.sansOutils, phrase: PHRASES_DE_GEMME.tailler(nomDeGemme(gem)) } : null,
      chatons:
        gem.cut === "rough"
          ? []
          : objets.map((o) => {
              const issue = essayer(inv, o, ligne.id, p.noms);
              const nom = itemLabel(o, p.noms);
              return { itemId: o.id, nom, refus: "refus" in issue ? issue.refus : null, phrase: PHRASES_DE_GEMME.sertir(nomDeGemme(gem), nom) };
            }),
    })),
    serties: serties.map((o) => ({ itemId: o.id, nom: itemLabel(o, p.noms), gemme: nomDeGemme(o.made!.gem!), phrase: PHRASES_DE_GEMME.dessertir(itemLabel(o, p.noms)) })),
    refusDuChaton: outille || p.joaillier ? null : GEMMES_FR.sansOutilsNiJoaillier,
  };
}
