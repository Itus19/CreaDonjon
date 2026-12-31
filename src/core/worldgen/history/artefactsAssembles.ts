import { BASES } from "../../butin/bases";
import type { Intention } from "../../butin/elements";
import { traitConvient, traitsDeLaFacture } from "../../butin/objetAssemble";
import { lireDefaut, lirePropriete, poidsDe } from "../../butin/proprietes";
import { auPoids, tirerUneFacture } from "../../butin/provenance";
import { poidsDeMagie, rareteDe } from "../../butin/rarete";
import { FACTURES, PANOPLIE_MAX, PANOPLIE_MIN, type ObjetFait, type PieceDePanoplie } from "../../butin/recette";
import { posesDeBase, refusDeLaRecette } from "../../butin/refus";
import { matiereConvient, TABLES_DU_BUTIN, type TablesDuButin } from "../../butin/tables";
import { reglagesPossibles } from "../../butin/tirage";
import { SeededRng, type Rng } from "../../dice/rng";
import type { Rarete } from "../../rules/fabricationSrd";
import { figureDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import type { InventoryItem } from "../../schemas/blocks/inventory";
import { deriveSeed } from "../seed";
import { artefactDuResume, de, type Artefact, type GenreDArtefact } from "./artefacts";
import { BUTS, natureDe, type But, type HistoireDesArtefacts, type NatureDArtefact, type Puissance } from "./natureDesArtefacts";

/**
 * V4-411 (specs/butin-procedural.md §12, ADR 0218) — au réglage `assembled`, un artefact ne prend plus une fiche du
 * Manuel : ses propriétés se composent dans le fonds, d'après sa puissance (qui l'a fait, V4-51) et son but. Et les
 * artefacts d'un même État forment une panoplie. Rien n'est gardé dans le résumé du monde (son budget ne bouge pas) :
 * tout se redéduit, à graine fixe. Module PUR.
 */

/** Les bases de chaque genre : une fiche d'équipement, ou une base sans fiche (`made.base`) et le nom qu'on lui donne. */
const BASES_DU_GENRE: Readonly<Record<GenreDArtefact, readonly string[] | { base: string; label: string }>> = {
  epee: ["longsword", "greatsword"],
  armure: ["chain-mail", "scale-mail", "plate-armor"],
  baton: ["quarterstaff"],
  livre: ["book"],
  instrument: ["horn"],
  relique: ["reliquary", "amulet"],
  couronne: { base: "crown", label: "Couronne" },
  sceau: { base: "signet", label: "Sceau" },
};

/** Les points de magie de chaque puissance : les crans de rareté du §6. Un légendaire de l'histoire va plus loin qu'une ville. */
const POINTS: Readonly<Record<Puissance, readonly [number, number]>> = { 0: [0, 0], 1: [3, 5], 2: [6, 9], 3: [10, 14], 4: [15, 20] };

/** Ce qui sert chaque but : ces intentions viennent bien plus souvent. */
const INTENTIONS_DU_BUT: Readonly<Record<But, readonly Intention[]>> = {
  vaincre: ["harm", "strengthen", "hinder"],
  proteger: ["protect", "undo"],
  regner: ["compel", "strengthen", "perceive", "deceive"],
  guerir: ["heal", "protect"],
  sceller: ["undo", "hinder", "protect"],
};
const PENCHANT_DU_BUT = 8;
/** Qui pratiquait la magie y enferme volontiers un sort. */
const SORT_D_UN_MAGE = 4;
const PROPRIETES_MAX = 6;
const ESSAIS = 40;
/** Un artefact magique sur cinq a son défaut. */
const UN_DEFAUT_SUR = 5;
/** Le niveau de qui travaille pour une figure de l'histoire : une belle pièce, qu'elle ait de la magie ou non. */
const NIVEAU_DE_L_ARTISAN = 14;

const avec = (key: string, set: Readonly<Record<string, number | string>>) => ({ key, ...(Object.keys(set).length > 0 ? { set: { ...set } } : {}) });

/** Des propriétés du fonds qui font ensemble ce poids ; la capacité de la matière ne borne pas un artefact (§6). */
function composer(brut: ObjetFait, lu: Parameters<typeof refusDeLaRecette>[1], p: { points: readonly [number, number]; but: But; mage: boolean }, rng: Rng, tables: TablesDuButin): ObjetFait {
  const [min, max] = p.points;
  const poses = posesDeBase(lu.base, lu.arme, lu.armure);
  const va = (made: ObjetFait) => { const r = refusDeLaRecette(made, lu, tables); return r === null || r.cause === "over_capacity"; };
  const servies = new Set(INTENTIONS_DU_BUT[p.but]);
  let made = brut;
  if (rng.nextInt(UN_DEFAUT_SUR) === 0) {
    const defauts = [...tables.defauts.values()].flatMap((d) => reglagesPossibles(d.settings).map((set) => ({ ...brut, flaws: [avec(d.key, set)] }))).filter(va);
    if (defauts.length > 0) made = defauts[rng.nextInt(defauts.length)]!;
  }
  let reste = min + rng.nextInt(max - min + 1);
  while (reste > 0 && (made.props?.length ?? 0) < PROPRIETES_MAX) {
    const possibles = [...tables.proprietes.values()].flatMap((f) => {
      if (!f.tags.some((t) => poses.includes(t))) return [];
      const reglages = reglagesPossibles(f.settings).filter((set) => { const n = poidsDe(f, set); return n > 0 && n <= reste && va({ ...made, props: [...(made.props ?? []), avec(f.key, set)] }); });
      return reglages.map((set) => {
        const penchant = (servies.has(lirePropriete(f, set).intention) ? PENCHANT_DU_BUT : 1) * (p.mage && f.bind === "charges" ? SORT_D_UN_MAGE : 1);
        return [{ f, set }, (penchant * poidsDe(f, set)) / reglages.length] as const;
      });
    });
    const choix = auPoids(possibles, rng);
    if (!choix) break;
    made = { ...made, props: [...(made.props ?? []), avec(choix.f.key, choix.set)] };
    reste -= poidsDe(choix.f, choix.set);
  }
  return made;
}

/** L'artefact composé : sa base, et sa recette. Même histoire, même graine, même objet. */
export function artefactAssemble(a: Artefact, nature: NatureDArtefact, seed: number, tables: TablesDuButin = TABLES_DU_BUTIN): { base: { key: string } | { label: string }; made: ObjetFait } {
  const graine = deriveSeed(seed, "history:artefact-assemble", a.id);
  const des = (etape: string, k = 0) => new SeededRng(deriveSeed(graine, etape, k));
  const genre = BASES_DU_GENRE[a.genre];
  const cle = "base" in genre ? genre.base : genre[des("base").nextInt(genre.length)]!;
  const fiche = BASES.get(cle);
  const lu = { base: cle, arme: fiche?.arme ?? null, armure: fiche?.armure ?? false };

  // La matière et la facture ne disent rien de la magie : elles se voient avant qu'on ait rien reconnu (règle 5).
  const matieres = [...tables.matieres.values()].filter((m) => matiereConvient(m, cle) && m.craft_min <= NIVEAU_DE_L_ARTISAN + 2);
  const matiere = auPoids(matieres.map((m) => [m, m.capacity] as const), des("matiere"))!;
  const craft = FACTURES[Math.max(FACTURES.indexOf("careful"), FACTURES.indexOf(tirerUneFacture(NIVEAU_DE_L_ARTISAN, des("facture"))))]!;
  const libres = [...tables.traits.values()].filter((t) => t.key !== "ornate" && traitConvient(t, cle, lu.arme, lu.armure));
  const dTraits = des("traits");
  const traits: string[] = [];
  while (traits.length < traitsDeLaFacture(craft) && libres.length > 0) traits.push(libres.splice(dTraits.nextInt(libres.length), 1)[0]!.key);
  const brut: ObjetFait = { material: matiere.key, craft, ...(traits.length > 0 ? { traits } : {}), seed: graine, ...("base" in genre ? { base: genre.base } : {}) };

  let made = brut;
  if (nature.puissance > 0) {
    const points = POINTS[nature.puissance];
    // Jamais plus fort que sa puissance ; un essai qui n'y arrive pas se refait.
    for (let k = 0; k < ESSAIS && poidsDeMagie(made, tables) < points[0]; k++) {
      const essai = composer(brut, lu, { points, but: nature.but, mage: nature.mage }, des("magie", k), tables);
      if (poidsDeMagie(essai, tables) > poidsDeMagie(made, tables)) made = essai;
    }
  }
  return { base: "base" in genre ? { label: genre.label } : { key: cle }, made };
}

/**
 * La panoplie d'un artefact : ceux qu'un même État a laissés, un par genre, cinq au plus. Son bonus vient du but que ses
 * pièces partagent le plus. `null` : il est seul.
 */
export function panoplieDe(a: Artefact, seed: number, h: HistoireDesArtefacts & Partial<Pick<HistorySummary, "states">>): PieceDePanoplie | null {
  if (a.stateId === null) return null;
  const pieces: Artefact[] = [];
  for (const x of (h.artefacts ?? []).map(artefactDuResume)) if (x.stateId === a.stateId && pieces.length < PANOPLIE_MAX && !pieces.some((y) => y.genre === x.genre)) pieces.push(x);
  if (pieces.length < PANOPLIE_MIN || !pieces.some((x) => x.id === a.id)) return null;
  const buts = pieces.map((x) => natureDe(x, seed, h).but);
  const purpose = [...BUTS].sort((x, y) => buts.filter((b) => b === y).length - buts.filter((b) => b === x).length)[0]!;
  const etat = h.states?.find((s) => s[0] === a.stateId)?.[1];
  return { id: a.stateId, name: etat ? `Legs ${de(etat)}` : "Un legs de l'histoire", size: pieces.length, piece: a.genre, purpose };
}

/**
 * La ligne du sac : on tient l'objet et l'on sait son nom ; ce qu'il fait se reconnaît propriété par propriété (V4-407),
 * d'où il vient et sa panoplie se lisent. `origine` : la page de la ville où il dormait.
 */
export function ligneAssemblee(a: Artefact, p: { id: string; page: string | null; origine: string | null; seed: number; histoire: HistoireDesArtefacts & Partial<Pick<HistorySummary, "states">> }): InventoryItem {
  const { base, made } = artefactAssemble(a, natureDe(a, p.seed, p.histoire), p.seed);
  const set = panoplieDe(a, p.seed, p.histoire);
  const figure = (p.histoire.figures ?? []).map(figureDuResume).find((f) => f.id === a.figureId)?.name;
  return {
    id: p.id,
    qty: 1,
    identified: false,
    artefact: { id: a.id, name: a.name, ...(p.page ? { page: p.page } : {}) },
    made: { ...made, name: a.name, named: true, ...(p.page ? { page: p.page } : {}), ...(p.origine ? { origin: p.origine } : {}), ...(figure ? { deeds: [{ year: a.year, kind: "borne", ref: figure }] } : {}), ...(set ? { set } : {}) },
    ...("key" in base ? { ref: { kind: "rule" as const, key: base.key } } : { label: base.label }),
  } as InventoryItem;
}

/** Ce que fait un artefact composé, en mots, pour qui mène la partie et pour sa page ; `null` : aucune magie. */
export function pouvoirsDe(made: ObjetFait, tables: TablesDuButin = TABLES_DU_BUTIN): { rarete: Rarete; textes: string[] } | null {
  const rarete = rareteDe(made, tables);
  if (!rarete) return null;
  const textes = [
    ...(made.props ?? []).flatMap((p) => { const f = tables.proprietes.get(p.key); return f ? [lirePropriete(f, p.set).texte] : []; }),
    ...(made.flaws ?? []).flatMap((d) => { const f = tables.defauts.get(d.key); return f ? [lireDefaut(f, d.set).texte] : []; }),
  ];
  return { rarete, textes };
}
