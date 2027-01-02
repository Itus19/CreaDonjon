import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BLOCK_TYPES, type BlockType } from "@/src/core/schemas/blocks/registry";

/**
 * Garde-fou de non-regression sur `publicShare.ts` (audit B-16).
 *
 * Ce fichier est le seul du projet autorise a construire un client
 * `service_role` pour la LECTURE : la RLS y est contournee par
 * construction, et le filtrage applicatif est donc la SEULE barriere
 * entre la base et un visiteur anonyme. Il grossit d'une section a chaque
 * nouveau type de bloc, et chaque ajout demande de se souvenir d'y
 * appliquer le bon traitement. Le vingt-deuxieme type sera ajoute un soir
 * de fatigue.
 *
 * Ce test ne verifie pas que le filtrage est CORRECT — il verifie qu'une
 * decision a ete PRISE pour chaque type de bloc. Ajouter un type au
 * registre sans le classer ci-dessous fait echouer la suite, au bon
 * moment : a l'ajout, pas six mois plus tard quand quelqu'un ouvre un
 * lien de partage.
 *
 * Pur : lit le fichier source, ne touche ni la base ni le reseau. Il
 * s'execute donc partout, y compris sans `.env.local`.
 */

/**
 * Categorie 1 — sous-visibilite INTERNE au bloc.
 *
 * La visibilite du bloc ne suffit pas : chaque fragment porte la sienne
 * (SCHEMA.md §7.1). Un bloc public peut contenir un segment `gm`. Sans
 * filtrage interne, ce segment quitte le serveur.
 *
 * C'est la categorie la plus dangereuse : l'oubli n'est pas visible a
 * l'ecran, la donnee est simplement PRESENTE dans le JSON envoye.
 */
// "note_tree" (V2.1-2) partage la meme forme de risque que "text" : chaque
// page de l'arbre porte ses propres segments avec leur propre visibilite.
// Inatteignable en pratique via ce chemin (l'entite qui le porte,
// `entity_kind: "notes"`, n'est jamais rendue publique — aucune UI ne le
// permet), mais classe ici par prudence plutot qu'exempte sur la base d'une
// hypothese non verifiee par ce test.
const NEEDS_INNER_FILTERING: readonly BlockType[] = ["text", "timeline", "note_tree"];

/**
 * Categorie 2 — enrichi par une resolution cote serveur.
 *
 * La donnee du bloc ne porte que des identifiants ; le nom, le slug ou
 * l'arbre correspondant sont resolus ici. Chaque resolution doit
 * revalider la visibilite de ce qu'elle rapporte, jamais faire confiance
 * a l'identifiant stocke — une fiche masquee ne doit pas fuiter par la
 * relation, la quete ou la punaise qui la cite.
 */
const NEEDS_SERVER_RESOLUTION: readonly BlockType[] = [
  "genealogy",
  "quest",
  "relationship",
  "relations_graph",
  "personality",
  "worldview",
  "map",
  "image",
  // generated_world (G-7b) : toute la carte d'un monde généré et les fiches
  // qu'elle a déjà créées. Écarté de la réponse publique avant tout filtrage.
  "generated_world",
  // world_pages (V4-285) : les fiches que la carte d'un monde généré a déjà créées. Toujours réservé au MJ, et
  // écarté de la réponse publique avant tout filtrage, comme la carte.
  "world_pages",
  // intrigue (V3.2-109) : l'état d'une intrigue, qui cite ses protagonistes par
  // identifiant. Toujours réservée au MJ, et écartée de la réponse publique
  // avant tout filtrage, comme la carte d'un monde généré.
  "intrigue",
  // space_plan (V3.2-124) : les retouches des plans d'un lieu, dont les objets
  // posés (« la bourse de Garin ») et leur place. Toujours réservé au MJ, et
  // écarté de la réponse publique avant tout filtrage, comme une intrigue.
  "space_plan",
  // map_edits (V5-14) : les retouches de la carte par le MJ, dont les pages épinglées par identifiant. Toujours
  // réservé au MJ, et écarté de la réponse publique avant tout filtrage, comme les retouches des plans.
  "map_edits",
  // map_backup (V5-78) : la carte entière d'avant le dernier réimport, compressée. Mêmes raisons, même sort.
  "map_backup",
  // price_list (V3.2-9, V4-85) : les prix sont calculés ici d'après la carte du
  // monde, réservée au MJ. Seules les offres sortent (ADR 0185).
  "price_list",
];

/**
 * Categorie 3 — donnee autoportante, envoyee telle quelle.
 *
 * Aucun identifiant a resoudre, aucune sous-visibilite : la visibilite du
 * bloc entier suffit, `filterBlocks` fait tout le travail. Le contenu est
 * du texte, des nombres ou des references de REGLES (publiques par
 * nature, `is_official_base`).
 *
 * Y inscrire un type est une decision : cela affirme qu'aucun champ de sa
 * donnee ne peut contenir un secret que la visibilite du bloc ne couvre
 * pas deja.
 */
const SELF_CONTAINED: readonly BlockType[] = [
  "infobox",
  "custom_table",
  "character",
  "inventory",
  "spellcasting",
  "resources",
  "statblock",
  "random_table",
  "generator",
  "music",
  // equippable (AG-19) : modificateurs, clés de sorts du ruleset, actions à
  // charges. Aucun identifiant d'entité à résoudre : la visibilité du bloc suffit.
  "equippable",
  // settlement (G-3) : agrégats d'une ville (population, rang, biome, peuples,
  // métiers) et graine ; aucun identifiant d'entité, la visibilité du bloc suffit.
  "settlement",
  // regime (V3.2-33) : agrégats et groupes d'intérêt (clés de métiers), aucun
  // identifiant d'entité. Toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`) : il
  // n'atteint jamais un lien public, la visibilité du bloc suffit.
  "regime",
  // map_geometry (V3.2-141) : cellules, routes, côtes et position des villes,
  // aucun identifiant d'entité. Toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`),
  // et écarté de la réponse publique avant tout filtrage.
  "map_geometry",
  // world_season (V4-285) : le présent de l'histoire et l'instantané, par identifiant de ville de la carte,
  // aucun identifiant d'entité. Toujours réservé au MJ, et écarté de la réponse publique avant tout filtrage.
  "world_season",
  // traps (V4-96) : les pièges d'un lieu (clés de fiches du SRD, pièce, objet, état),
  // aucun identifiant d'entité. Toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`), et
  // écarté de la réponse publique avant tout filtrage.
  "traps",
  // dungeon (V4-359) : la profondeur et les réponses des énigmes d'un lieu, aucun identifiant.
  // Toujours réservé au MJ, et écarté de la réponse publique avant tout filtrage.
  "dungeon",
  // place_traits (V4-196) : deux booléens (autre plan, cercle de téléportation),
  // aucun identifiant ni secret : la visibilité du bloc suffit.
  "place_traits",
  // world_magic (V4-196) : objets et illusions d'un lieu (noms, états, identifiants
  // de qui a percé). Toujours réservé au MJ, et écarté de la réponse publique avant tout filtrage.
  "world_magic",
  // wrongs (V4-235) : la mémoire des torts d'une ville (victimes, auteurs, témoins
  // par identifiant). Toujours réservée au MJ, et écartée de la réponse publique avant tout filtrage.
  "wrongs",
  // threat (V4-240) : l'état d'une menace (sa source, ses victimes par identifiant).
  // Toujours réservé au MJ, et écarté de la réponse publique avant tout filtrage.
  "threat",
  // species et place_finds (V4-76) : ce que le personnage a trouvé, et la page du lieu
  // ou de l'espèce par identifiant. Écartés de la réponse publique avant tout filtrage :
  // un lien de partage nommerait un lieu que la visibilité de sa propre page cache.
  "species",
  "place_finds",
  // language (V4-382) : les villes où le personnage a entendu une langue, par identifiant. Écarté de même.
  "language",
  // known_prices (V4-86) : denrées, niveaux, prix et dates que le personnage a
  // appris. Aucun identifiant d'entité ni secret du monde : la visibilité du bloc suffit.
  "known_prices",
  // rooms (V3.2-19) : noms et descriptions de pièces, prose publique du bloc. Aucun
  // identifiant interne, aucun secret : une pièce secrète vit dans un bloc MJ.
  "rooms",
  // session_journal_meta (V2.1-3 suite) : instantane pose une seule fois par
  // assignJournalEntry (id + libelle deja resolus, ex. { userId, name }) —
  // aucun champ n'est une reference a revalider, la visibilite du bloc
  // entier suffit deja.
  "session_journal_meta",
];

const PUBLIC_SHARE_SOURCE = readFileSync(
  fileURLToPath(new URL("./publicShare.ts", import.meta.url)),
  "utf8"
);

describe("publicShare : couverture des types de bloc (garde-fou B-16)", () => {
  it("classe chaque type du registre dans exactement une categorie", () => {
    const classified = [...NEEDS_INNER_FILTERING, ...NEEDS_SERVER_RESOLUTION, ...SELF_CONTAINED];

    // Un type ajoute au registre et oublie ici : c'est le cas que ce test
    // existe pour attraper.
    const unclassified = BLOCK_TYPES.filter((t) => !classified.includes(t));
    expect(unclassified, "type(s) de bloc non classe(s) — voir l'en-tete de ce fichier").toEqual([]);

    // Un type classe deux fois, ou un type retire du registre et laisse ici.
    expect(new Set(classified).size, "un type est classe dans deux categories").toBe(classified.length);
    const unknown = classified.filter((t) => !BLOCK_TYPES.includes(t));
    expect(unknown, "type(s) classe(s) mais absent(s) du registre").toEqual([]);
  });

  it("traite reellement, dans publicShare.ts, chaque type qui l'exige", () => {
    // Les deux premieres categories DOIVENT laisser une trace dans le
    // fichier : un `blockType === "x"`, un schema de bloc importe, un
    // champ de `PublicBlock`. Retirer ce traitement sans reclasser le type
    // fait echouer ce test.
    for (const blockType of [...NEEDS_INNER_FILTERING, ...NEEDS_SERVER_RESOLUTION]) {
      expect(
        PUBLIC_SHARE_SOURCE.includes(`"${blockType}"`),
        `le type "${blockType}" est declare comme traite mais n'apparait plus dans publicShare.ts`
      ).toBe(true);
    }
  });

  it("applique filterBlocks avant de construire la reponse publique", () => {
    // La garde de base, celle sans laquelle toutes les autres sont
    // inutiles : la visibilite du bloc lui-meme.
    expect(PUBLIC_SHARE_SOURCE).toContain("filterBlocks");
    // Et le filtrage fin des fragments, pour la categorie 1.
    expect(PUBLIC_SHARE_SOURCE).toContain("filterSegments");
  });
});
