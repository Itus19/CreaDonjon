import { denreeAlteree } from "../economie/denreesAlterees";
import type { SecretDObjet } from "../rules/identification";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { CleDAlteration } from "./clesDAlteration";
import { PLANTS, type PlantUse, type ReserveFamily } from "./catalogue";
import { normaliser } from "./lexique";
import { portionEnLivres, seMange, type TrouvailleVue } from "./recolte";

/**
 * V4-77 — les plantes dans le sac, et ce que le moteur sait d'elles à part.
 *
 * Une ligne prise pour un sosie a l'air d'une ligne ordinaire ; son secret
 * (`inventory_item_secrets`) dit combien de portions sont en vérité une autre
 * plante. **Un secret écrit ne change jamais** : une ligne dont la composition
 * change prend un nouvel identifiant et un secret neuf. « Annuler ce tour »
 * rend le sac d'avant, et chaque ligne y retrouve le secret qui était le sien.
 */

export type SecretsDuSac = ReadonlyMap<string, SecretDObjet>;
/** Le sac à écrire, et les secrets à ranger avec lui. */
export interface SacEtSecrets {
  inv: InventoryBlockData;
  secrets: Map<string, SecretDObjet>;
}
type NouvelId = () => string;

export interface VraiePlante {
  species: string;
  label: string;
  portions: number;
  /** Le lieu de la dernière cueillette où l'on s'est trompé : ses « Trouvailles » se corrigeront. */
  place?: string;
}

/** Ce qu'une ligne est en vérité : la plante inconnue, ou la part prise pour un sosie ; `null` : rien à apprendre. */
export function vraiePlante(ligne: InventoryItem, secrets: SecretsDuSac): VraiePlante | null {
  const s = secrets.get(ligne.id);
  if (!ligne.wild || !s?.species || !s.label) return null;
  if (!ligne.wild.known) return { species: s.species, label: s.label, portions: ligne.qty };
  if (!s.portions || !s.total) return null;
  // Vendue ou donnée en partie depuis : ce qui reste est mêlé dans la même proportion.
  const portions = Math.min(ligne.qty, Math.round((s.portions * ligne.qty) / s.total));
  return portions > 0 ? { species: s.species, label: s.label, portions, ...(s.place ? { place: s.place } : {}) } : null;
}

export function usagesDeLEspece(species: string): readonly PlantUse[] {
  return PLANTS.find((p) => p.key === species)?.wild?.uses ?? [];
}

type Apport = Pick<TrouvailleVue, "key" | "nom" | "family" | "known" | "edible" | "uses" | "portions" | "fausses" | "vraie" | "frais" | "altered" | "sign" | "cachee">;

/** Une ligne par espèce qu'on croit connaître, une par suite de signes sinon : la même récolte s'ajoute à la précédente. */
export function ajouterAuSac(depart: SacEtSecrets, apports: readonly Apport[], dejaSecrets: SecretsDuSac, nouvelId: NouvelId): SacEtSecrets {
  const items: InventoryItem[] = [...depart.inv.items];
  const secrets = new Map(depart.secrets);
  const connus: SecretsDuSac = new Map([...dejaSecrets, ...secrets]);
  for (const t of apports) {
    if (t.portions <= 0) continue;
    // V4-78 : une viande d'un autre jour fait un autre tas, et une peau n'est pas de la viande.
    const k = items.findIndex((i) => i.wild && i.wild.known === t.known && i.wild.fresh_until === t.frais && i.wild.altered === t.altered && i.wild.sign === t.sign && !i.wild.uses?.includes("hide") && (t.known ? i.wild.species === t.key : i.wild.family === t.family && "label" in i && i.label === t.nom));
    const ligne = k >= 0 ? items[k]! : null;
    if (ligne && (!t.known || t.altered || t.sign)) {
      items[k] = { ...ligne, qty: ligne.qty + t.portions };
      continue;
    }
    const id = nouvelId();
    const qty = (ligne?.qty ?? 0) + t.portions;
    if (!t.known) {
      if (t.vraie) secrets.set(id, { label: t.vraie.label, species: t.vraie.species });
    } else if (t.cachee) {
      secrets.set(id, { label: t.cachee.label, altered: t.cachee.altered });
    } else {
      const avant = ligne ? vraiePlante(ligne, connus) : null;
      const f = t.fausses ?? avant;
      if (f) secrets.set(id, { label: f.label, species: f.species, portions: (avant?.portions ?? 0) + (t.fausses?.portions ?? 0), total: qty, ...(f.place ? { place: f.place } : {}) });
      if (ligne) secrets.delete(ligne.id);
    }
    const neuve = {
      ...(ligne ?? { weight: { value: portionEnLivres(t.family as ReserveFamily), unit: "lb" as const } }),
      id,
      label: t.nom,
      qty,
      wild: { family: t.family, known: t.known, ...(t.known ? { species: t.key, edible: t.edible, ...(t.uses.length > 0 ? { uses: [...t.uses] } : {}) } : {}), ...(t.frais !== undefined ? { fresh_until: t.frais } : {}), ...(t.altered ? { altered: t.altered } : {}), ...(t.sign ? { sign: t.sign } : {}) },
    } as InventoryItem;
    if (k >= 0) items[k] = neuve;
    else items.push(neuve);
  }
  return { inv: { ...depart.inv, items }, secrets };
}

/** V4-99 — un pied altéré, su ou non : la nourriture et la matière ordinaires n'y puisent jamais d'elles-mêmes. */
export const estUnPiedDuSac = (i: InventoryItem): boolean => i.wild?.altered !== undefined || i.wild?.sign !== undefined;

/** V4-99 — ce que cache l'étrangeté d'une ligne ; `null` : rien, ou c'est déjà su. */
export function alterationCachee(ligne: InventoryItem, secrets: SecretsDuSac): { altered: CleDAlteration; label: string } | null {
  const s = secrets.get(ligne.id);
  return ligne.wild?.sign && s?.altered && s.label ? { altered: s.altered, label: s.label } : null;
}

/** V4-99 — l'altération se sait : la ligne prend le nom de la variante, et rejoint celles qu'on connaissait. */
export function revelerLAlteration(depart: SacEtSecrets, itemId: string, dejaSecrets: SecretsDuSac, nouvelId: NouvelId): SacEtSecrets {
  const ligne = depart.inv.items.find((i) => i.id === itemId);
  const cache = ligne ? alterationCachee(ligne, new Map([...dejaSecrets, ...depart.secrets])) : null;
  const w = ligne?.wild;
  if (!ligne || !cache || !w?.species) return depart;
  const sans: SacEtSecrets = { inv: { ...depart.inv, items: depart.inv.items.filter((i) => i.id !== itemId) }, secrets: new Map([...depart.secrets].filter(([id]) => id !== itemId)) };
  return ajouterAuSac(sans, [{ key: w.species, nom: cache.label, family: w.family, known: true, edible: w.edible ?? false, uses: (w.uses ?? []) as PlantUse[], portions: ligne.qty, altered: cache.altered }], dejaSecrets, nouvelId);
}

/** Combien des `n` portions prises au hasard dans un tas sont les fausses. `de(f)` : un dé du serveur, de 1 à f. */
export function tirerLesFausses(n: number, total: number, fausses: number, de: (faces: number) => number): number {
  let prises = 0;
  for (let i = 0; i < Math.min(n, total); i++) if (de(total - i) <= fausses - prises) prises += 1;
  return prises;
}

/** Retire `n` portions d'une ligne, dont `faussesPrises` de la plante cachée. */
export function retirerDuSac(depart: SacEtSecrets, itemId: string, n: number, faussesPrises: number, dejaSecrets: SecretsDuSac, nouvelId: NouvelId): SacEtSecrets {
  const secrets = new Map(depart.secrets);
  const items = depart.inv.items.flatMap((i): InventoryItem[] => {
    if (i.id !== itemId) return [i];
    const qty = i.qty - n;
    if (qty <= 0) return [];
    const v = i.wild?.known ? vraiePlante(i, new Map([...dejaSecrets, ...secrets])) : null;
    if (!v) return [{ ...i, qty }];
    const id = nouvelId();
    const reste = Math.min(qty, v.portions - faussesPrises);
    if (reste > 0) secrets.set(id, { label: v.label, species: v.species, portions: reste, total: qty, ...(v.place ? { place: v.place } : {}) });
    return [{ ...i, id, qty }];
  });
  return { inv: { ...depart.inv, items }, secrets };
}

/** La vraie nature d'une ligne se sait : l'inconnue prend son nom, la part mal nommée quitte le tas du sosie. */
export function revelerDansLeSac(depart: SacEtSecrets, itemId: string, dejaSecrets: SecretsDuSac, nouvelId: NouvelId): SacEtSecrets {
  const ligne = depart.inv.items.find((i) => i.id === itemId);
  const v = ligne ? vraiePlante(ligne, new Map([...dejaSecrets, ...depart.secrets])) : null;
  if (!ligne?.wild || !v) return depart;
  const uses = usagesDeLEspece(v.species);
  const sans: SacEtSecrets = {
    inv: { ...depart.inv, items: depart.inv.items.flatMap((i) => (i.id !== itemId ? [i] : v.portions >= i.qty ? [] : [{ ...i, id: nouvelId(), qty: i.qty - v.portions }])) },
    secrets: new Map([...depart.secrets].filter(([id]) => id !== itemId)),
  };
  const family = PLANTS.find((p) => p.key === v.species)?.wild?.family ?? ligne.wild.family;
  return ajouterAuSac(sans, [{ key: v.species, nom: v.label, family, known: true, edible: seMange(uses), uses, portions: v.portions }], dejaSecrets, nouvelId);
}

// ——— Ce que la phrase en fait ———

const PLANTE = /\b(plantes?|herbes?|baies?|fruits?|champignons?|racines?|fleurs?|cueillette|recolte|simples)\b/;
const FAMILLE_DU_MOT: Readonly<Record<string, ReserveFamily>> = { baie: "fruits", fruit: "fruits", champignon: "mushrooms", racine: "roots", fleur: "herbs", herbe: "herbs" };
const GOUTER = /\b(goute|gouter|goutant)\b/;
const MANGER = /\b(mange|manger|mangeons|avale|avaler|croque|croquer|devore|grignote)\b/;
/** V4-103 — « je bois le vin de givre » : il faut le nommer (« le bois » n'est pas un geste). */
const BOIRE = /\b(je (?:le |la |en )?bois|(?:on|il|elle|iel) boit|nous buvons|boire|je trinque|je vide (?:ma|la|une) coupe)\b/;
const ETUDIER = /\b(etudi\w*|examin\w*|identifi\w*|inspect\w*|scrut\w*|reconnaitre)\b/;
const MONTRER = /\b(montre|montrer|montrant|presente|fais voir|faire voir)\b|\bdemande\w*\b.*\b(reconn\w*|identifi\w*|connait|connaissent|quel(?:le)?s?|ce que c'est|ce que sont|qu'est|a quoi|nomme\w*|appelle\w*)/;

/** V4-99 — se servir d'un pied altéré sans le manger : il faut le nommer. */
const EMPLOYER = /\b(applique|appliquer|frotte|frotter|etale|etaler|pose|poser|brule|bruler|respire|respirer|porte|porter|garnis|garnir|glisse|glisser|serre|emploie|employer|utilise|utiliser|me sers)\b/;

export type GesteDePlante = "gouter" | "manger" | "etudier" | "montrer" | "employer";

/** Ce que la phrase fait d'une plante du sac, et laquelle ; `null` : elle n'en parle pas. Le nom des lignes est celui que voit le personnage. */
export function gesteSurUnePlante(phrase: string, lignes: readonly InventoryItem[], nommee: (phrase: string, lignes: readonly { id: string; nom: string }[]) => string | null): { geste: GesteDePlante; ligne: InventoryItem | null } | null {
  const plantes = lignes.filter((i) => i.wild && i.qty > 0 && i.wild.family !== "small_game" && i.wild.family !== "fish" && i.wild.family !== "big_game");
  if (plantes.length === 0) return null;
  // Entre parenthèses, les signes de la plante (« la tige se mange ») ne sont pas un geste.
  const t = normaliser(phrase.replace(/\([^)]*\)/g, " "));
  const geste: GesteDePlante | null = MONTRER.test(t) ? "montrer" : GOUTER.test(t) ? "gouter" : MANGER.test(t) ? "manger" : ETUDIER.test(t) ? "etudier" : EMPLOYER.test(t) || BOIRE.test(t) ? "employer" : null;
  if (!geste) return null;
  const id = nommee(phrase, plantes.map((i) => ({ id: i.id, nom: "label" in i ? i.label : "" })));
  if (geste === "employer") {
    const visee = plantes.find((i) => i.id === id);
    return visee && estUnPiedDuSac(visee) ? { geste, ligne: visee } : null;
  }
  const mot = PLANTE.exec(t)?.[1]?.replace(/s$/, "");
  if (!id && !mot) return null;
  const inconnues = plantes.filter((i) => !i.wild!.known || i.wild!.sign !== undefined);
  const famille = mot ? FAMILLE_DU_MOT[mot] : undefined;
  // « Je goûte la plante » vise d'abord ce qu'on ne connaît pas ; « je mange des fruits » n'avale pas une inconnue au hasard.
  const ligne =
    plantes.find((i) => i.id === id) ??
    (geste === "manger" && !/\binconnue?s?\b/.test(t)
      ? plantes.find((i) => i.wild!.known && i.wild!.edible && !estUnPiedDuSac(i) && (!famille || i.wild!.family === famille))
      : (inconnues.find((i) => i.wild!.family === famille) ?? inconnues[0])) ??
    null;
  return { geste, ligne };
}

const OUVRIR = /\b(ouvre|ouvrir|ouvrons|entame|entamer|debouche|deboucher|deballe|deballer|perce|percer)\b/;

/**
 * V4-103 — le lot de denrée altérée que la phrase ouvre : « j'ouvre la caisse
 * de vin de givre », ou « je bois le vin de givre » quand le sac n'en a pas de
 * portion. `consomme` : la phrase en prend aussi une. Il faut le nommer.
 */
export function lotAOuvrir(phrase: string, items: readonly InventoryItem[]): { ligne: InventoryItem; consomme: boolean } | null {
  const t = normaliser(phrase);
  const consomme = GOUTER.test(t) || MANGER.test(t) || BOIRE.test(t);
  if (!consomme && !OUVRIR.test(t)) return null;
  const nomme = (i: InventoryItem) => t.includes(normaliser("label" in i ? i.label : "").split(/[^a-z]+/).at(-1)!);
  const ligne = items.find((i) => i.qty > 0 && i.trade_good && denreeAlteree(i.trade_good)?.portions && nomme(i));
  if (!ligne || (!OUVRIR.test(t) && items.some((i) => i.qty > 0 && i.wild?.species === ligne.trade_good))) return null;
  return { ligne, consomme };
}

const METIERS_DES_PLANTES = /\b(herborist|apothicair|guerisseu|rebouteu|sorcier|druid|botanist|jardinier|garde-chasse|garde-forestier|forestier|alchimist|cueilleu)/;

/** Ce métier (ou ce titre) connaît-il les plantes ? */
export function connaitLesPlantes(metier: string): boolean {
  return METIERS_DES_PLANTES.test(normaliser(metier));
}
