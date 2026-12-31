import { TABLES_DU_BUTIN } from "../../butin/tables";
import { lireDefaut, lirePropriete } from "../../butin/proprietes";
import { tirerDeRarete } from "../../butin/sources";
import { nomAssemble } from "@/src/i18n/butinFr";
import type { Rarete } from "../../rules/fabricationSrd";
import type { RandomTableData, TableEntry } from "../../tables/types";
import { deriveSeed } from "../../worldgen/seed";
import type { GeneratorData } from "../types";
import { tableDEntrees } from "./ecrire";

/**
 * V4-259 — Le contenu fourni de l'outil « Butin » : tous les objets magiques du
 * SRD 5.2.1 à rareté unique, plus les potions de guérison et les parchemins de
 * sort à la rareté que leur donne leur fiche. Chaque ligne, « nom | clé », mène
 * à sa fiche de règle. Aucun prix : le SRD ne donne pas de grille par rareté.
 */

export const SECTIONS_BUTIN: readonly GeneratorData[] = [
  {
    key: "butin-objets",
    slots: [{ key: "objets", table: "butin-objets-magiques", count: 4, tier: { axis: "rarity", match: "ceiling" } }],
    template: "{objets}",
  },
  {
    key: "butin-assembles",
    slots: [{ key: "assembles", table: "butin-objets-assembles", count: 2, tier: { axis: "rarity", match: "ceiling" } }],
    template: "{assembles}",
  },
];

const OBJETS: Readonly<Record<string, string>> = {
  commun: `
    Potion d'escalade | potion-of-climbing
    Potion de guérison | potion-of-healing
    Parchemin de sort mineur | spell-scroll-cantrip
    Parchemin de sort du 1er niveau | spell-scroll-level-1`,
  "peu-commun": `
    Amulette de bonne santé | periapt-of-health
    Amulette de cicatrisation | periapt-of-wound-closure
    Amulette d'antidétection | amulet-of-proof-against-detection-and-location
    Anneau de barrière mentale | ring-of-mind-shielding
    Anneau de chaleur constante | ring-of-warmth
    Anneau de marche sur l'eau | ring-of-water-walking
    Anneau de nage | ring-of-swimming
    Anneau de saut | ring-of-jumping
    Arme +1 | weapon-1
    Arme vigilante | weapon-of-warning
    Armure de mithral | mithral-armor
    Armure en adamantium | adamantine-armor
    Baguette de détection de la magie | wand-of-magic-detection
    Baguette de projectiles magiques | wand-of-magic-missiles
    Baguette des secrets | wand-of-secrets
    Baguette des toiles | wand-of-web
    Baguette du mage de guerre +1 | wand-of-the-war-mage-1
    Balai volant | broom-of-flying
    Bandeau d'intelligence | headband-of-intellect
    Bottes ailées | winged-boots
    Bottes de sept lieues | boots-of-striding-and-springing
    Bottes des terres gelées | boots-of-the-winterlands
    Bottes elfiques | boots-of-elvenkind
    Bouclier +1 | shield-1
    Bracelets d'archer | bracers-of-archery
    Broche de défense | brooch-of-shielding
    Bâton du python | staff-of-the-python
    Cape de la raie manta | cloak-of-the-manta-ray
    Cape de protection | cloak-of-protection
    Cape elfique | cloak-of-elvenkind
    Carafe intarissable | decanter-of-endless-water
    Carquois efficace | efficient-quiver
    Chapeau de déguisement | hat-of-disguise
    Chaussons de l'araignée | slippers-of-spider-climbing
    Collier d'adaptation | necklace-of-adaptation
    Corde d'ascension | rope-of-climbing
    Diadème de destruction | circlet-of-blasting
    Flûte des égouts | pipes-of-the-sewers
    Flûte terrifiante | pipes-of-haunting
    Gantelets de puissance d'ogre | gauntlets-of-ogre-power
    Gants de nage et d'escalade | gloves-of-swimming-and-climbing
    Gants piégeurs de projectiles | gloves-of-missile-snaring
    Gemme d'illumination | gem-of-brightness
    Gemme élémentaire | elemental-gem
    Heaume de compréhension des langues | helm-of-comprehending-languages
    Heaume de télépathie | helm-of-telepathy
    Huile d'insaisissabilité | oil-of-slipperiness
    Javeline de foudre | javelin-of-lightning
    Lanterne de révélation | lantern-of-revealing
    Lentilles de netteté | eyes-of-minute-seeing
    Lunettes du nyctalope | goggles-of-night
    Médaillon des pensées | medallion-of-thoughts
    Perle de thaumaturgie | pearl-of-power
    Philtre d'amour | philter-of-love
    Pierre porte-bonheur | stone-of-good-luck-(luckstone)
    Potion de respiration aquatique | potion-of-water-breathing
    Potion de résistance | potion-of-resistance
    Potion d'agrandissement | potion-of-growth
    Potion d'amitié avec les animaux | potion-of-animal-friendship
    Potion toxique | potion-of-poison
    Poudre dessiccative | dust-of-dryness
    Poudre à éternuer | dust-of-sneezing-and-choking
    Poussière de disparition | dust-of-disappearance
    Regard charmeur | eyes-of-charming
    Robe du camelot | robe-of-useful-items
    Sac sans fond | bag-of-holding
    Sac à malices | bag-of-tricks
    Sceptre inamovible | immovable-rod
    Tarot fantasmagorique | deck-of-illusions
    Trident de domination aquatique | trident-of-fish-command
    Urne fumigène | eversmoking-bottle
    Yeux de lynx | eyes-of-the-eagle
    Éventail enchanté | wind-fan
    Potion de guérison supérieure | potions-of-healing
    Parchemin de sort du 2e niveau | spell-scroll
    Parchemin de sort du 3e niveau | spell-scroll`,
  rare: `
    Amulette de protection contre le poison | periapt-of-proof-against-poison
    Amulette de santé | amulet-of-health
    Anneau de feuille morte | ring-of-feather-falling
    Anneau de protection | ring-of-protection
    Anneau de rayons X | ring-of-x-ray-vision
    Anneau de résistance | ring-of-resistance
    Anneau de stockage de sort | ring-of-spell-storing
    Anneau du bélier | ring-of-the-ram
    Anneau d'action libre | ring-of-free-action
    Anneau d'esquive | ring-of-evasion
    Anneau d'influence animale | ring-of-animal-influence
    Arme +2 | weapon-2
    Arme ardente | flame-tongue
    Arme brutale | vicious-weapon
    Armure +1 | armor-1
    Armure de cuir clouté enchantée | glamoured-studded-leather
    Armure de mailles elfique | elven-chain
    Armure de résistance | armor-of-resistance
    Armure de vulnérabilité | armor-of-vulnerability
    Baguette de boules de feu | wand-of-fireballs
    Baguette de détection de l'ennemi | wand-of-enemy-detection
    Baguette de paralysie | wand-of-paralysis
    Baguette de terreur | wand-of-fear
    Baguette des entraves | wand-of-binding
    Baguette des merveilles | wand-of-wonder
    Baguette du mage de guerre +2 | wand-of-the-war-mage-2
    Baguette d'éclairs | wand-of-lightning-bolts
    Bateau pliable | folding-boat
    Bottes de lévitation | boots-of-levitation
    Bottes de rapidité | boots-of-speed
    Bouclier +2 | shield-2
    Bouclier antiprojectiles | arrow-catching-shield
    Bouclier d'attraction des projectiles | shield-of-missile-attraction
    Bracelets de défense | bracers-of-defense
    Brasero de contrôle des élémentaires du feu | brazier-of-commanding-fire-elementals
    Bâton de flétrissement | staff-of-withering
    Bâton de guérison | staff-of-healing
    Bâton des forêts | staff-of-the-woodlands
    Bâton du grand essaim | staff-of-swarming-insects
    Bâton d'envoûtement | staff-of-charming
    Cape de déplacement | cloak-of-displacement
    Cape de la chauve-souris | cloak-of-the-bat
    Cape de vol | wings-of-flying
    Cape du prestidigitateur | cape-of-the-mountebank
    Carillon d'ouverture | chime-of-opening
    Ceinturon des nains | belt-of-dwarvenkind
    Chapelet mystique | necklace-of-prayer-beads
    Collier de boules de feu | necklace-of-fireballs
    Cor de dévastation | horn-of-blasting
    Cor du Valhalla en argent | horn-of-valhalla-1
    Cor du Valhalla en laiton | horn-of-valhalla-2
    Corde d'enchevêtrement | rope-of-entanglement
    Cube de force | cube-of-force
    Dague venimeuse | dagger-of-venom
    Encensoir de contrôle des élémentaires de l'air | censer-of-controlling-air-elementals
    Fers de rapidité | horseshoes-of-speed
    Forteresse instantanée | instant-fortress
    Gemme de vision | gem-of-seeing
    Hache du berserker | berserker-axe
    Havresac magique | handy-haversack
    Heaume de téléportation | helm-of-teleportation
    Huile éthérée | oil-of-etherealness
    Jatte de contrôle des élémentaires de l'eau | bowl-of-commanding-water-elementals
    Liens de fer | iron-bands
    Manteau de résistance aux sorts | mantle-of-spell-resistance
    Masse destructrice | mace-of-smiting
    Masse d'anéantissement | mace-of-disruption
    Masse terrifiante | mace-of-terror
    Menottes dimensionnelles | dimensional-shackles
    Perle de force | bead-of-force
    Pierre de contrôle des élémentaires | stone-of-controlling-earth-elementals
    Potion de clairvoyance | potion-of-clairvoyance
    Potion de diminution | potion-of-diminution
    Potion de forme gazeuse | potion-of-gaseous-form
    Potion de lecture des pensées | potion-of-mind-reading
    Potion d'héroïsme | potion-of-heroism
    Potion d'invisibilité | potion-of-invisibility
    Puits portable | portable-hole
    Robe de vision totale | robe-of-eyes
    Sac de haricots magiques | bag-of-beans
    Sceptre de suzeraineté | rod-of-rulership
    Tueuse de dragons | dragon-slayer
    Tueuse de géants | giant-slayer
    Épée mordante | sword-of-wounding
    Épée radieuse | sun-blade
    Épée voleuse de vie | sword-of-life-stealing
    Potion de guérison excellente | potions-of-healing
    Parchemin de sort du 4e niveau | spell-scroll
    Parchemin de sort du 5e niveau | spell-scroll`,
  "tres-rare": `
    Amulette des plans | amulet-of-the-planes
    Anneau de feu d'étoiles | ring-of-shooting-stars
    Anneau de régénération | ring-of-regeneration
    Anneau de télékinésie | ring-of-telekinesis
    Arc du serment | oathbow
    Arme +3 | weapon-3
    Armure +2 | armor-2
    Armure démoniaque | demon-armor
    Armure d'écailles de dragon | dragon-scale-mail
    Baguette de métamorphose | wand-of-polymorph
    Baguette du mage de guerre +3 | wand-of-the-war-mage-3
    Bouclier +3 | shield-3
    Bouclier animé | animated-shield
    Bouclier gardesort | spellguard-shield
    Boule de cristal | crystal-ball
    Bouteille du mauvais génie | efreeti-bottle
    Bâton de feu | staff-of-fire
    Bâton de givre | staff-of-frost
    Bâton de surpuissance | staff-of-power
    Bâton de tonnerre et de foudre | staff-of-thunder-and-lightning
    Bâton percussif | staff-of-striking
    Cape de l'arachnide | cloak-of-arachnida
    Cierge d'invocation | candle-of-invocation
    Cimeterre de célérité | scimitar-of-speed
    Cor du Valhalla en bronze | horn-of-valhalla-3
    Fer gelé | frost-brand
    Fers du zéphyr | horseshoes-of-a-zephyr
    Harnois nain | dwarven-plate
    Heaume scintillant | helm-of-brilliance
    Huile d'affûtage | oil-of-sharpness
    Manuel de vitalité | manual-of-bodily-health
    Manuel de vivacité | manual-of-quickness-of-action
    Manuel des golems | manual-of-golems
    Manuel d'exercices physiques | manual-of-gainful-exercise
    Marteau volant des nains | dwarven-thrower
    Miroir d'emprisonnement | mirror-of-life-trapping
    Pigments merveilleux | marvelous-pigments
    Potion de vitesse | potion-of-speed
    Potion de vol | potion-of-flying
    Projectile tueur | ammunition-of-slaying
    Robe aux étoiles | robe-of-stars
    Robe prismatique | robe-of-scintillating-colors
    Sac dévoreur | bag-of-devouring
    Sceptre de sécurité | rod-of-security
    Sceptre de vigilance | rod-of-alertness
    Sceptre d'absorption | rod-of-absorption
    Tapis volant | carpet-of-flying
    Traité de compréhension | tome-of-understanding
    Traité de perspicacité | tome-of-clear-thought
    Traité d'autorité et d'influence | tome-of-leadership-and-influence
    Voleuse de vie | nine-lives-stealer
    Épée acérée | sword-of-sharpness
    Épée dansante | dancing-sword
    Potion de guérison suprême | potions-of-healing
    Parchemin de sort du 6e niveau | spell-scroll
    Parchemin de sort du 7e niveau | spell-scroll
    Parchemin de sort du 8e niveau | spell-scroll`,
  legendaire: `
    Anneau de convocation de djinn | ring-of-djinni-summoning
    Anneau de maîtrise élémentaire | ring-of-elemental-command
    Anneau de renvoi des sorts | ring-of-spell-turning
    Anneau de triple souhait | ring-of-three-wishes
    Anneau d'invisibilité | ring-of-invisibility
    Armure +3 | armor-3
    Armure d'invulnérabilité | armor-of-invulnerability
    Boule de cristal de lecture des pensées | crystal-ball-of-mind-reading
    Boule de cristal de télépathie | crystal-ball-of-telepathy
    Boule de cristal de vision suprême | crystal-ball-of-true-seeing
    Bâton du thaumaturge | staff-of-the-magi
    Colle universelle | sovereign-glue
    Cor du Valhalla en fer | horn-of-valhalla-4
    Cube des plans | cubic-gate
    Flasque de fer | iron-flask
    Gardienne | defender
    Harnois éthéré | plate-armor-of-etherealness
    Lame porte-bonheur | luck-blade
    Marteau de tonnerre | hammer-of-thunderbolts
    Puits des mondes | well-of-many-worlds
    Robe de l'archimage | robe-of-the-archmagi
    Scarabée de protection | scarab-of-protection
    Sceptre de puissance seigneuriale | rod-of-lordly-might
    Solvant universel | universal-solvent
    Sphère d'annihilation | sphere-of-annihilation
    Submersible du Crabe | apparatus-of-the-crab
    Talisman de la sphère | talisman-of-the-sphere
    Talisman du bien ultime | talisman-of-pure-good
    Talisman du mal absolu | talisman-of-ultimate-evil
    Tarot mystérieux | mysterious-deck
    Vengeresse sacrée | holy-avenger
    Épée vorpale | vorpal-sword
    Parchemin de sort du 9e niveau | spell-scroll`,
};

export const TABLES_BUTIN = [
  tableDEntrees(
    "butin-objets-magiques",
    Object.entries(OBJETS).flatMap(([tier, texte]) =>
      texte
        .split("\n")
        .filter((l) => l.trim() !== "")
        .map((ligne) => {
          const [text = "", key = ""] = ligne.split("|").map((s) => s.trim());
          return { range: { min: 1, max: 1 }, weight: 1, text, tier, refs: [{ kind: "rule" as const, key }] };
        }),
    ),
  ),
];

/** V4-404 — la clé de la table que le moteur écrit à chaque tirage. */
export const CLE_DES_ASSEMBLES = "butin-objets-assembles";
const RARETES: readonly (readonly [tier: string, Rarete])[] = [["commun", "common"], ["peu-commun", "uncommon"], ["rare", "rare"], ["tres-rare", "very_rare"], ["legendaire", "legendary"]];
const PAR_RARETE = 3;

/**
 * V4-404 — des armes, des armures et des bijoux assemblés pièce par pièce, à chaque rareté : leur nom, puis ce qu'ils
 * font. Même graine, même table.
 */
export function tableDesAssembles(graine: number): RandomTableData {
  const entrees = RARETES.flatMap(([tier, rarete]) =>
    Array.from({ length: PAR_RARETE }, (_, i): TableEntry[] => {
      const o = tirerDeRarete(rarete, deriveSeed(graine >>> 0, "outil-du-mj", i));
      if (!o) return [];
      const effets = [
        ...(o.made.props ?? []).map((p) => lirePropriete(TABLES_DU_BUTIN.proprietes.get(p.key)!, p.set).texte),
        ...(o.made.flaws ?? []).map((d) => `défaut : ${lireDefaut(TABLES_DU_BUTIN.defauts.get(d.key)!, d.set).texte}`),
      ];
      return [{ range: { min: 1, max: 1 }, weight: 1, text: `${nomAssemble(o.base.nom, o)} : ${effets.join(" ; ")}`, tier, refs: [{ kind: "rule", key: o.base.key }] }];
    }).flat(),
  );
  return tableDEntrees(CLE_DES_ASSEMBLES, entrees);
}
