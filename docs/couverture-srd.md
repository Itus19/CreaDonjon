# Couverture du SRD 5.2

Généré le 2026-12-19.

Pour régénérer (lecture seule, à la main) : `npx tsx --env-file=.env.local scripts/couverture-srd.ts`

Ce que « jouable » veut dire : voir l'ADR 0100. Fichier généré, ne pas l'éditer à la main.

## Par catégorie

| Catégorie | Jouables | Partielles | Non évaluées | Total | % jouable |
|---|---:|---:|---:|---:|---:|
| Aptitudes et dons | 296 | 6 | 89 | 391 | 76 % |
| Sorts | 198 | 41 | 100 | 339 | 58 % |
| Objets magiques | 29 | 0 | 274 | 303 | 10 % |
| Armes | 38 | 0 | 0 | 38 | 100 % |
| Armures | 13 | 0 | 0 | 13 | 100 % |
| Classes | 12 | 0 | 0 | 12 | 100 % |
| Sous-classes | 12 | 0 | 0 | 12 | 100 % |
| Espèces | 5 | 22 | 6 | 33 | 15 % |
| Monstres | 124 | 210 | 0 | 334 | 37 % |
| États | 8 | 6 | 1 | 15 | 53 % |
| **Ensemble** | 735 | 285 | 470 | 1490 | 49 % |

## Lacunes par brique

Chaque lacune compte une fois, sur la fiche qui la porte : une espèce ou une sous-classe est partielle à cause de ses aptitudes, sans recompter leurs lacunes.

| Brique | Lacunes |
|---|---:|
| `timing` (Moment ou limite) | 0 |
| `duration` (Durée) | 0 |
| `choice` (Choix) | 0 |
| `spell_slots` (Emplacements de sort) | 0 |
| `turn_restriction` (Restriction de tour) | 1 |
| `target_filter` (Cibles filtrées) | 1 |
| `scaling` (Progression par niveau) | 0 |
| `area_damage` (Dégâts de zone) | 5 |
| `equipment_condition` (Condition d'équipement) | 0 |
| `ending_event` (Événement de fin) | 0 |
| `monster_action` (Action de monstre) | 11 |
| `monster_trait` (Trait de monstre) | 339 |
| `other` (Autre) | 63 |

## Règles concernées, par brique

### `turn_restriction` (Restriction de tour) — 1

- Empoigneur (`grappler`) : vous pouvez recourir simultanément aux options Dégâts et Lutte

### `target_filter` (Cibles filtrées) — 1

- Empoigneur (`grappler`) : Vous avez l’Avantage aux jets d’attaque contre une créature à laquelle vous imposez l’état Agrippé

### `area_damage` (Dégâts de zone) — 5

- Souffle : Acide (`draconic-breath-weapon-acid`) : En cas de réussite, elle ne subit que la moitié de ces dégâts.
- Souffle : Froid (`draconic-breath-weapon-cold`) : En cas de réussite, elle ne subit que la moitié de ces dégâts.
- Souffle : Feu (`draconic-breath-weapon-fire`) : En cas de réussite, elle ne subit que la moitié de ces dégâts.
- Souffle : Foudre (`draconic-breath-weapon-lightning`) : En cas de réussite, elle ne subit que la moitié de ces dégâts.
- Souffle : Poison (`draconic-breath-weapon-poison`) : En cas de réussite, elle ne subit que la moitié de ces dégâts.

### `monster_action` (Action de monstre) — 11

- Esprit draconique (`draconic-spirit`) : Multiattack
- Hydre (`hydra`) : Multiattack
- Mimique (`mimic`) : Shape-Shift
- Vampire (`vampire`) : Multiattack (Vampire Form Only)
- Vampire (`vampire`) : Shape-Shift
- Ours-garou (`werebear`) : Multiattack
- Sanglier-garou (`wereboar`) : Multiattack
- Rat-garou (`wererat`) : Multiattack
- Tigre-garou (`weretiger`) : Multiattack
- Loup-garou (`werewolf`) : Multiattack
- Âme-en-peine (`wraith`) : Create Specter

### `monster_trait` (Trait de monstre) — 339

- Aboleth (`aboleth`) : Amphibious
- Aboleth (`aboleth`) : Eldritch Restoration
- Aboleth (`aboleth`) : Legendary Resistance
- Aboleth (`aboleth`) : Mucous Cloud
- Aboleth (`aboleth`) : Probing Telepathy
- Dragon noir adulte (`adult-black-dragon`) : Amphibious
- Dragon noir adulte (`adult-black-dragon`) : Legendary Resistance
- Dragon bleu adulte (`adult-blue-dragon`) : Legendary Resistance
- Dragon d’airain adulte (`adult-brass-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon de bronze adulte (`adult-bronze-dragon`) : Amphibious
- Dragon de bronze adulte (`adult-bronze-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon de cuivre adulte (`adult-copper-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon d’or adulte (`adult-gold-dragon`) : Amphibious
- Dragon d’or adulte (`adult-gold-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon vert adulte (`adult-green-dragon`) : Amphibious
- Dragon vert adulte (`adult-green-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon rouge adulte (`adult-red-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon d’argent adulte (`adult-silver-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Dragon blanc adulte (`adult-white-dragon`) : Ice Walk
- Dragon blanc adulte (`adult-white-dragon`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Élémentaire de l’air (`air-elemental`) : Air Form
- Dragon noir vénérable (`ancient-black-dragon`) : Amphibious
- Dragon noir vénérable (`ancient-black-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon bleu vénérable (`ancient-blue-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon d’airain vénérable (`ancient-brass-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon de bronze vénérable (`ancient-bronze-dragon`) : Amphibious
- Dragon de bronze vénérable (`ancient-bronze-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon de cuivre vénérable (`ancient-copper-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon d’or vénérable (`ancient-gold-dragon`) : Amphibious
- Dragon d’or vénérable (`ancient-gold-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon vert vénérable (`ancient-green-dragon`) : Amphibious
- Dragon vert vénérable (`ancient-green-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon rouge vénérable (`ancient-red-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon d’argent vénérable (`ancient-silver-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Dragon blanc vénérable (`ancient-white-dragon`) : Ice Walk
- Dragon blanc vénérable (`ancient-white-dragon`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Sphinx valeureux (`androsphinx`) : Inscrutable
- Sphinx valeureux (`androsphinx`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Ankheg (`ankheg`) : Tunneler
- Archélon (`archelon`) : Amphibious
- Archimage (`archmage`) : Magic Resistance
- Assassin (`assassin`) : Evasion
- Azer (`azer`) : Fire Aura
- Azer (`azer`) : Illumination
- Babouin (`baboon`) : Pack Tactics
- Balor (`balor`) : Death Throes
- Balor (`balor`) : Fire Aura
- Balor (`balor`) : Legendary Resistance (3/Day)
- Balor (`balor`) : Magic Resistance
- Diable barbelé (`barbed-devil`) : Barbed Hide
- Diable barbelé (`barbed-devil`) : Diabolical Restoration
- Diable barbelé (`barbed-devil`) : Magic Resistance
- Diable barbu (`bearded-devil`) : Magic Resistance
- Berserker (`berserker`) : Bloodied Frenzy
- Dragonnet noir (`black-dragon-wyrmling`) : Amphibious
- Pouding noir (`black-pudding`) : Amorphous
- Pouding noir (`black-pudding`) : Corrosive Form
- Pouding noir (`black-pudding`) : Spider Climb
- Faucon de sang (`blood-hawk`) : Pack Tactics
- Sanglier (`boar`) : Bloodied Fury
- Diable osseux (`bone-devil`) : Diabolical Restoration
- Diable osseux (`bone-devil`) : Magic Resistance
- Dragonnet de bronze (`bronze-dragon-wyrmling`) : Amphibious
- Traqueur gobelours (`bugbear-stalker`) : Abduct
- Combattant gobelours (`bugbear-warrior`) : Abduct
- Chat (`cat`) : Jumper
- Diable des chaînes (`chain-devil`) : Diabolical Restoration
- Diable des chaînes (`chain-devil`) : Magic Resistance
- Chtuul (`chuul`) : Amphibious
- Chtuul (`chuul`) : Sense Magic
- Golem d’argile (`clay-golem`) : Acid Absorption
- Golem d’argile (`clay-golem`) : Berserk
- Golem d’argile (`clay-golem`) : Immutable Form
- Golem d’argile (`clay-golem`) : Magic Resistance
- Manteleur (`cloaker`) : Light Sensitivity
- Roturier (`commoner`) : Training
- Couatl (`couatl`) : Shielded Mind
- Crabe (`crab`) : Amphibious
- Crocodile (`crocodile`) : Hold Breath
- Petit cervidé (`deer`) : Agile
- Déva (`deva`) : Exalted Restoration
- Déva (`deva`) : Magic Resistance
- Loup sanguinaire (`dire-wolf`) : Pack Tactics
- Djinn (`djinni`) : Elemental Restoration
- Djinn (`djinni`) : Magic Resistance
- Djinn (`djinni`) : Wishes
- Esprit draconique (`draconic-spirit`) : Shared Resistances
- Dragon-tortue (`dragon-turtle`) : Amphibious
- Drider (`drider`) : Spider Climb
- Drider (`drider`) : Sunlight Sensitivity
- Drider (`drider`) : Web Walker
- Dryade (`dryad`) : Magic Resistance
- Dryade (`dryad`) : Speak with Beasts and Plants
- Méphite poussiéreux (`dust-mephit`) : Death Burst
- Élémentaire de la terre (`earth-elemental`) : Earth Glide
- Élémentaire de la terre (`earth-elemental`) : Siege Monster
- Éfrit (`efreeti`) : Elemental Restoration
- Éfrit (`efreeti`) : Magic Resistance
- Éfrit (`efreeti`) : Wishes
- Érinye (`erinyes`) : Diabolical Restoration
- Érinye (`erinyes`) : Magic Resistance
- Érinye (`erinyes`) : Magic Rope
- Ettercap (`ettercap`) : Spider Climb
- Ettercap (`ettercap`) : Web Walker
- Élémentaire du feu (`fire-elemental`) : Fire Aura
- Élémentaire du feu (`fire-elemental`) : Fire Form
- Élémentaire du feu (`fire-elemental`) : Illumination
- Élémentaire du feu (`fire-elemental`) : Water Susceptibility
- Golem de chair (`flesh-golem`) : Aversion to Fire
- Golem de chair (`flesh-golem`) : Berserk
- Golem de chair (`flesh-golem`) : Immutable Form
- Golem de chair (`flesh-golem`) : Lightning Absorption
- Golem de chair (`flesh-golem`) : Magic Resistance
- Serpent volant (`flying-snake`) : Flyby
- Grenouille (`frog`) : Amphibious
- Grenouille (`frog`) : Standing Leap
- Gargouille (`gargoyle`) : Flyby
- Cube gélatineux (`gelatinous-cube`) : Ooze Cube
- Cube gélatineux (`gelatinous-cube`) : Transparent
- Blême (`ghast`) : Stench
- Fantôme (`ghost`) : Ethereal Sight
- Fantôme (`ghost`) : Incorporeal Movement
- Sanglier géant (`giant-boar`) : Bloodied Fury
- Crabe géant (`giant-crab`) : Amphibious
- Crocodile géant (`giant-crocodile`) : Hold Breath
- Scarabée de feu géant (`giant-fire-beetle`) : Illumination
- Grenouille géante (`giant-frog`) : Amphibious
- Grenouille géante (`giant-frog`) : Standing Leap
- Lézard géant (`giant-lizard`) : Spider Climb
- Pieuvre géante (`giant-octopus`) : Water Breathing
- Chouette géante (`giant-owl`) : Flyby
- Rat géant (`giant-rat`) : Pack Tactics
- Hippocampe géant (`giant-sea-horse`) : Water Breathing
- Requin géant (`giant-shark`) : Water Breathing
- Araignée géante (`giant-spider`) : Spider Climb
- Araignée géante (`giant-spider`) : Web Walker
- Crapaud géant (`giant-toad`) : Amphibious
- Crapaud géant (`giant-toad`) : Standing Leap
- Vautour géant (`giant-vulture`) : Pack Tactics
- Guêpe géante (`giant-wasp`) : Flyby
- Araignée-loup géante (`giant-wolf-spider`) : Spider Climb
- Babélien (`gibbering-mouther`) : Aberrant Ground
- Babélien (`gibbering-mouther`) : Gibbering
- Glabrezu (`glabrezu`) : Demonic Restoration
- Glabrezu (`glabrezu`) : Magic Resistance
- Dragonnet d’or (`gold-dragon-wyrmling`) : Amphibious
- Vase grise (`gray-ooze`) : Amorphous
- Vase grise (`gray-ooze`) : Corrosive Form
- Dragonnet vert (`green-dragon-wyrmling`) : Amphibious
- Guenaude verte (`green-hag`) : Amphibious
- Guenaude verte (`green-hag`) : Coven Magic
- Guenaude verte (`green-hag`) : Mimicry
- Naga gardien (`guardian-naga`) : Celestial Restoration
- Sphinx érudit (`gynosphinx`) : Inscrutable
- Sphinx érudit (`gynosphinx`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Demi-dragon (`half-dragon`) : Draconic Origin
- Molosse infernal (`hell-hound`) : Pack Tactics
- Hezrou (`hezrou`) : Demonic Restoration
- Hezrou (`hezrou`) : Magic Resistance
- Hezrou (`hezrou`) : Stench
- Hippogriffe (`hippogriff`) : Flyby
- Hippopotame (`hippopotamus`) : Hold Breath
- Capitaine hobgobelin (`hobgoblin-captain`) : Aura of Authority
- Combattant hobgobelin (`hobgoblin-warrior`) : Pack Tactics
- Homoncule (`homunculus`) : Telepathic Bond
- Diable cornu (`horned-devil`) : Diabolical Restoration
- Diable cornu (`horned-devil`) : Magic Resistance
- Requin-chasseur (`hunter-shark`) : Water Breathing
- Hydre (`hydra`) : Hold Breath
- Hydre (`hydra`) : Multiple Heads
- Hydre (`hydra`) : Reactive Heads
- Hyène (`hyena`) : Pack Tactics
- Diable gelé (`ice-devil`) : Diabolical Restoration
- Diable gelé (`ice-devil`) : Magic Resistance
- Méphite gelé (`ice-mephit`) : Death Burst
- Diablotin (`imp`) : Magic Resistance
- Incube (`incubus`) : Succubus Form
- Traqueur invisible (`invisible-stalker`) : Air Form
- Traqueur invisible (`invisible-stalker`) : Invisibility
- Golem de fer (`iron-golem`) : Fire Absorption
- Golem de fer (`iron-golem`) : Immutable Form
- Golem de fer (`iron-golem`) : Magic Resistance
- Épaulard (`killer-whale`) : Hold Breath
- Kobold (`kobold`) : Pack Tactics
- Kobold (`kobold`) : Sunlight Sensitivity
- Kraken (`kraken`) : Amphibious
- Kraken (`kraken`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Kraken (`kraken`) : Siege Monster
- Lémure (`lemure`) : Hellish Restoration
- Liche (`lich`) : Legendary Resistance (4/Day, or 5/Day in Lair)
- Liche (`lich`) : Spirit Jar
- Lion (`lion`) : Pack Tactics
- Lion (`lion`) : Running Leap
- Lézard (`lizard`) : Spider Climb
- Méphite magmatique (`magma-mephit`) : Death Burst
- Magmatique (`magmin`) : Death Burst
- Marilith (`marilith`) : Demonic Restoration
- Marilith (`marilith`) : Magic Resistance
- Marilith (`marilith`) : Reactive
- Thalasséen (homme-poisson) (`merfolk`) : Amphibious
- Merrow (`merrow`) : Amphibious
- Mimique (`mimic`) : Adhesive (Object Form Only)
- Mule (`mule-monster`) : Beast of Burden
- Momie auguste (`mummy-lord`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Momie auguste (`mummy-lord`) : Magic Resistance
- Momie auguste (`mummy-lord`) : Undead Restoration
- Nalfeshnie (`nalfeshnee`) : Demonic Restoration
- Nalfeshnie (`nalfeshnee`) : Magic Resistance
- Guenaude nocturne (tormante) (`night-hag`) : Coven Magic
- Guenaude nocturne (tormante) (`night-hag`) : Magic Resistance
- Guenaude nocturne (tormante) (`night-hag`) : Soul Bag
- Horriflamme (destrier noir) (`nightmare`) : Confer Fire Resistance
- Horriflamme (destrier noir) (`nightmare`) : Illumination
- Gelée ocre (`ochre-jelly`) : Amorphous
- Gelée ocre (`ochre-jelly`) : Spider Climb
- Pieuvre (`octopus`) : Compression
- Pieuvre (`octopus`) : Water Breathing
- Ogre zombi (`ogre-zombie`) : Undead Fortitude
- Oni (`oni`) : Regeneration
- Monture d’outre-monde (`otherworldly-steed`) : Life Bond
- Chouette (`owl`) : Flyby
- Araignée de phase (`phase-spider`) : Ethereal Sight
- Araignée de phase (`phase-spider`) : Spider Climb
- Araignée de phase (`phase-spider`) : Web Walker
- Piranha (`piranha`) : Water Breathing
- Diantrefosse (`pit-fiend`) : Diabolical Restoration
- Diantrefosse (`pit-fiend`) : Fear Aura
- Diantrefosse (`pit-fiend`) : Legendary Resistance (4/Day)
- Diantrefosse (`pit-fiend`) : Magic Resistance
- Planétar (`planetar`) : Divine Awareness
- Planétar (`planetar`) : Exalted Restoration
- Planétar (`planetar`) : Magic Resistance
- Plésiosaure (`plesiosaurus`) : Hold Breath
- Pseudodragon (`pseudodragon`) : Magic Resistance
- Ptéranodon (`pteranodon`) : Flyby
- Ver pourpre (`purple-worm`) : Tunneler
- Quasit (`quasit`) : Magic Resistance
- Rakshasa (`rakshasa`) : Greater Magic Resistance
- Rakshasa (`rakshasa`) : Fiendish Restoration
- Rat (`rat`) : Agile
- Corbeau (`raven`) : Mimicry
- Requin de récif (`reef-shark`) : Pack Tactics
- Requin de récif (`reef-shark`) : Water Breathing
- Remorhaz (`remorhaz`) : Heat Aura
- Enlaceur (`roper`) : Spider Climb
- Oxydeur (`rust-monster`) : Iron Scent
- Tigre à dents de sabre (`saber-toothed-tiger`) : Running Leap
- Sahuagin (`sahuagin`) : Blood Frenzy
- Sahuagin (`sahuagin`) : Limited Amphibiousness
- Sahuagin (`sahuagin`) : Shark Telepathy
- Salamandre (`salamander`) : Fire Aura
- Satyre (`satyr`) : Magic Resistance
- Guenaude marine (`sea-hag`) : Amphibious
- Guenaude marine (`sea-hag`) : Coven Magic
- Guenaude marine (`sea-hag`) : Vile Appearance
- Hippocampe (`sea-horse`) : Water Breathing
- Ombre (`shadow`) : Amorphous
- Ombre (`shadow`) : Sunlight Weakness
- Tertre errant (`shambling-mound`) : Lightning Absorption
- Garde animé (`shield-guardian`) : Bound
- Garde animé (`shield-guardian`) : Regeneration
- Garde animé (`shield-guardian`) : Spell Storing
- Solar (`solar`) : Divine Awareness
- Solar (`solar`) : Exalted Restoration
- Solar (`solar`) : Legendary Resistance (4/Day)
- Solar (`solar`) : Magic Resistance
- Spectre (`specter`) : Incorporeal Movement
- Spectre (`specter`) : Sunlight Sensitivity
- Sphinx merveilleux (`sphinx-of-wonder`) : Magic Resistance
- Araignée (`spider`) : Spider Climb
- Araignée (`spider`) : Web Walker
- Naga corrupteur (`spirit-naga`) : Fiendish Restoration
- Méphite vaporeux (`steam-mephit`) : Blurred Form
- Méphite vaporeux (`steam-mephit`) : Death Burst
- Golem de pierre (`stone-golem`) : Immutable Form
- Golem de pierre (`stone-golem`) : Magic Resistance
- Géant des tempêtes (`storm-giant`) : Amphibious
- Succube (`succubus`) : Incubus Form
- Nuée de chauves-souris (`swarm-of-bats`) : Swarm
- Nuée de sénestres (`swarm-of-crawling-claws`) : Swarm
- Nuée d’insectes (`swarm-of-insects`) : Spider Climb
- Nuée d’insectes (`swarm-of-insects`) : Swarm
- Nuée de piranhas (`swarm-of-piranhas`) : Swarm
- Nuée de piranhas (`swarm-of-piranhas`) : Water Breathing
- Nuée de rats (`swarm-of-rats`) : Swarm
- Nuée de corbeaux (`swarm-of-ravens`) : Swarm
- Nuée de serpents venimeux (`swarm-of-venomous-snakes`) : Swarm
- Tarasque (`tarrasque`) : Legendary Resistance (6/Day)
- Tarasque (`tarrasque`) : Magic Resistance
- Tarasque (`tarrasque`) : Reflective Carapace
- Tarasque (`tarrasque`) : Siege Monster
- Gros-bras (`tough`) : Pack Tactics
- Chef gros-bras (`tough-boss`) : Pack Tactics
- Sylvanien (`treant`) : Siege Monster
- Troll (`troll`) : Loathsome Limbs (4/Day)
- Troll (`troll`) : Regeneration
- Abattis de troll (`troll-limb`) : Regeneration
- Abattis de troll (`troll-limb`) : Troll Spawn
- Licorne (`unicorn`) : Legendary Resistance (3/Day)
- Licorne (`unicorn`) : Magic Resistance
- Vampire (`vampire`) : Legendary Resistance (3/Day, or 4/Day in Lair)
- Vampire (`vampire`) : Misty Escape
- Vampire (`vampire`) : Spider Climb
- Vampire (`vampire`) : Vampire Weakness
- Vampire (`vampire`) : Forbiddance
- Vampire (`vampire`) : Running Water
- Vampire (`vampire`) : Stake to the Heart
- Vampire (`vampire`) : Sunlight
- Familier de vampire (`vampire-familiar`) : Vampiric Connection
- Vampirien (`vampire-spawn`) : Spider Climb
- Vampirien (`vampire-spawn`) : Vampire Weakness
- Vampirien (`vampire-spawn`) : Forbiddance
- Vampirien (`vampire-spawn`) : Running Water
- Vampirien (`vampire-spawn`) : Stake to the Heart
- Vampirien (`vampire-spawn`) : Sunlight
- Vrock (`vrock`) : Demonic Restoration
- Vrock (`vrock`) : Magic Resistance
- Vautour (`vulture`) : Pack Tactics
- Fantassin (`warrior-infantry`) : Pack Tactics
- Élémentaire de l’eau (`water-elemental`) : Freeze
- Élémentaire de l’eau (`water-elemental`) : Water Form
- Loup-garou (`werewolf`) : Pack Tactics
- Dragonnet blanc (`white-dragon-wyrmling`) : Ice Walk
- Nécronte (`wight`) : Sunlight Sensitivity
- Feu follet (`will-o-wisp`) : Ephemeral
- Feu follet (`will-o-wisp`) : Illumination
- Feu follet (`will-o-wisp`) : Incorporeal Movement
- Loup arctique (`winter-wolf`) : Pack Tactics
- Loup (`wolf`) : Pack Tactics
- Âme-en-peine (`wraith`) : Incorporeal Movement
- Âme-en-peine (`wraith`) : Sunlight Sensitivity
- Xorn (`xorn`) : Earth Glide
- Xorn (`xorn`) : Treasure Sense
- Jeune dragon noir (`young-black-dragon`) : Amphibious
- Jeune dragon de bronze (`young-bronze-dragon`) : Amphibious
- Jeune dragon d’or (`young-gold-dragon`) : Amphibious
- Jeune dragon vert (`young-green-dragon`) : Amphibious
- Jeune dragon blanc (`young-white-dragon`) : Ice Walk
- Zombi (`zombie`) : Undead Fortitude

### `other` (Autre) — 63

- Modification d’apparence (`alter-self`) : ils infligent 1d6 dégâts quand ils touchent, du type indiqué entre parenthèses, et vous ajoutez votre modificateur de caractéristique d’incantation
- Animation des morts (`animate-dead`) : La créature reste sous votre contrôle pendant 24 heures
- Lueur d’espoir (`beacon-of-hope`) : récupère le maximum possible de points de vie chaque fois qu’on la soigne
- Malédiction (`bestow-curse`) : La cible a le Désavantage aux jets d’attaque contre vous.
- Malédiction (`bestow-curse`) : Si vous lancez ce sort par un emplacement du 4e niveau, vous pouvez maintenir votre Concentration un maximum de 10 minutes.
- Malédiction (`bestow-curse`) : par un jet d’attaque ou un sort
- Clignotement (`blink`) : Lancez 1d6 à la fin de chacun de vos tours
- Flou (`blur`) : Un assaillant qui vous perçoit par la Vision aveugle ou la Vision lucide est immunisé contre cet effet.
- Apaisement des émotions (`calm-emotions`) : Si la créature était déjà Charmée ou Effrayée, ces états sont réprimés pour toute la durée.
- Apaisement des émotions (`calm-emotions`) : celle-ci devient indifférente à leur égard
- Charmé (`charmed`) : L'avantage de la source aux tests sociaux contre le porteur
- Invocation d’animaux (`conjure-animals`) : Vous avez l’Avantage aux jets de sauvegarde de Force tant que vous êtes dans un rayon de 1,50 m de la meute
- Flamme éternelle (`continual-flame`) : Une flamme jaillit d’un objet que vous touchez physiquement.
- Ténèbres (`darkness`) : vous pouvez lancer le sort sur un objet porté par personne
- Ténèbres (`darkness`) : Si tout ou partie de ce sort chevauche la zone de Lumière vive ou faible créée par un sort du 2e niveau ou inférieur
- Lumière du jour (`daylight`) : vous pouvez lancer le sort sur un objet porté par personne
- Lumière du jour (`daylight`) : Si tout ou partie de ce sort chevauche la zone de Ténèbres créée par un sort du 3e niveau ou inférieur
- Détection des pensées (`detect-thoughts`) : la cible effectue un jet de sauvegarde de Sagesse
- Murmures dissonants (`dissonant-whispers`) : doit aussitôt jouer sa Réaction si disponible pour s’éloigner de vous
- Souffle du dragon (`dragon-s-breath`) : Vous touchez physiquement une créature consentante
- Agrandissement/rapetissement (`enlarge-reduce`) : Si la cible est une créature non consentante, elle effectue un jet de sauvegarde de Constitution.
- Discours captivant (`enthrall`) : Toute créature que vous ou vos compagnons êtes en train d’affronter réussit automatiquement ce JS.
- Terreur (`fear`) : sous peine de lâcher ce qu’elle tient
- Terreur (`fear`) : Si la créature termine son tour en un espace d’où elle ne vous a plus dans son champ de vision, elle effectue un jet de sauvegarde de Sagesse.
- Forme gazeuse (`gaseous-form`) : Elle peut se glisser dans les ouvertures les plus étroites, mais les liquides sont traités dans son cas comme des surfaces solides.
- Empoigneur (`grappler`) : Votre Vitesse n’est pas réduite de moitié lorsque vous déplacez une créature à laquelle vous imposez l’état Agrippé
- Hâte (`haste`) : bénéficie d’une action supplémentaire à chacun de ses tours
- Fou rire (`hideous-laughter`) : chaque fois qu’elle subit des dégâts, la cible réitère le JS Sagesse. Elle a l’Avantage à ce JS
- Fou rire (`hideous-laughter`) : ne peut se relever d’elle-même
- Motif hypnotique (`hypnotic-pattern`) : si quelqu’un d’autre consacre une action à la sortir de son hébétude
- Motif hypnotique (`hypnotic-pattern`) : Chaque créature prise dans la zone, si elle voit le motif
- Couteau de glace (`ice-knife`) : toutes les créatures situées dans un rayon de 1,50 m d’elle doivent réussir un jet de sauvegarde de Dextérité
- Neutralisé (`incapacitated`) : Ne peut pas parler : pas encore signalé
- Lévitation (`levitate`) : monte verticalement d’un maximum de 6 m et y reste, en suspension
- Lumière (`light`) : Vous touchez physiquement un objet de taille G ou inférieure qui n’est porté par personne d’autre
- Épine mentale (`mind-spike`) : vous connaissez également la position de la cible tant que le sort persiste
- Image miroir (`mirror-image`) : Chaque fois qu’une créature vous touche avec une attaque
- Paralysé (`paralyzed`) : Ne peut pas parler : pas encore signalé
- Passage sans trace (`pass-without-trace`) : ne laisse pas de traces
- Pétrifié (`petrified`) : Ne peut pas parler : pas encore signalé
- Pétrifié (`petrified`) : L'immunité à l'état Empoisonné
- Force fantasmagorique (`phantasmal-force`) : une telle force fantasmatique peut lui infliger 2d8 dégâts psychiques
- Résistance (`resistance`) : elle réduit les dégâts subis de 1d4
- Sanctuaire (`sanctuary`) : toute créature qui cible la créature protégée avec un jet d’attaque ou un sort nuisible doit réussir un jet de sauvegarde de Sagesse
- Crosse des druides (`shillelagh`) : il peut s’agir de dégâts de force ou des dégâts normaux de l’arme (à votre convenance)
- Tempête de neige (`sleet-storm`) : sous peine de subir l’état À terre et de perdre sa Concentration
- Lenteur (`slow`) : elle ne peut effectuer qu’une attaque dans le cadre de l’action Attaque
- Lenteur (`slow`) : il y a 25 % de chances que le sort échoue
- Croissance d’épines (`spike-growth`) : doit entreprendre l’action Observation et réussir un test de Sagesse (Perception ou Survie)
- Esprits gardiens (`spirit-guardians`) : Toutes les autres créatures voient leur Vitesse réduite de moitié dans la zone
- Étourdi (`stunned`) : Ne peut pas parler : pas encore signalé
- Coup au but (`true-strike`) : Les jets d’attaque et de dégâts correspondants se basent sur
- Inconscient (`unconscious`) : Ne peut pas parler : pas encore signalé
- Inconscient (`unconscious`) : Lâche ce qu'il tient
- Mur de force (`wall-of-force`) : composée de dix pans de 3 m sur 3
- Mur de glace (`wall-of-ice`) : la créature est repoussée du côté du mur que vous choisissez
- Mur de pierre (`wall-of-stone`) : Le mur peut prendre toute forme de votre choix
- Mur de pierre (`wall-of-stone`) : Si vous maintenez la Concentration sur ce sort jusqu’au terme de sa durée maximale, le mur devient permanent
- Mur de pierre (`wall-of-stone`) : ce qui peut en outre provoquer l’effondrement de pans contigus, à l’appréciation du MJ
- Lien de protection (`warding-bond`) : Tant que la cible se trouve dans un rayon de 18 m de vous
- Lien de protection (`warding-bond`) : chaque fois qu’elle subit des dégâts, vous en subissez autant
- Toile d’araignée (`web`) : Si les fils ne peuvent pas se fixer à deux volumes solides
- Toile d’araignée (`web`) : La toile est inflammable

## Fréquentes d'abord

### Aptitudes non jouables, niveaux 1 à 5 — 0


### Sorts non jouables, niveaux 0 à 3 — 40

- niveau 2 : Modification d’apparence (`alter-self`), partielle
- niveau 3 : Animation des morts (`animate-dead`), partielle
- niveau 3 : Lueur d’espoir (`beacon-of-hope`), partielle
- niveau 3 : Malédiction (`bestow-curse`), partielle
- niveau 3 : Clignotement (`blink`), partielle
- niveau 2 : Flou (`blur`), partielle
- niveau 2 : Apaisement des émotions (`calm-emotions`), partielle
- niveau 3 : Invocation d’animaux (`conjure-animals`), partielle
- niveau 2 : Flamme éternelle (`continual-flame`), partielle
- niveau 2 : Ténèbres (`darkness`), partielle
- niveau 3 : Lumière du jour (`daylight`), partielle
- niveau 2 : Détection des pensées (`detect-thoughts`), partielle
- niveau 1 : Murmures dissonants (`dissonant-whispers`), partielle
- niveau 2 : Souffle du dragon (`dragon-s-breath`), partielle
- niveau 2 : Agrandissement/rapetissement (`enlarge-reduce`), partielle
- niveau 2 : Discours captivant (`enthrall`), partielle
- niveau 3 : Terreur (`fear`), partielle
- niveau 3 : Forme gazeuse (`gaseous-form`), partielle
- niveau 3 : Glyphe de garde (`glyph-of-warding`), non évaluée
- niveau 3 : Hâte (`haste`), partielle
- niveau 1 : Fou rire (`hideous-laughter`), partielle
- niveau 3 : Motif hypnotique (`hypnotic-pattern`), partielle
- niveau 1 : Couteau de glace (`ice-knife`), partielle
- niveau 1 : Identification (`identify`), non évaluée
- niveau 2 : Lévitation (`levitate`), partielle
- niveau 0 : Lumière (`light`), partielle
- niveau 2 : Épine mentale (`mind-spike`), partielle
- niveau 2 : Image miroir (`mirror-image`), partielle
- niveau 2 : Passage sans trace (`pass-without-trace`), partielle
- niveau 2 : Force fantasmagorique (`phantasmal-force`), partielle
- niveau 0 : Résistance (`resistance`), partielle
- niveau 1 : Sanctuaire (`sanctuary`), partielle
- niveau 0 : Crosse des druides (`shillelagh`), partielle
- niveau 3 : Tempête de neige (`sleet-storm`), partielle
- niveau 3 : Lenteur (`slow`), partielle
- niveau 2 : Croissance d’épines (`spike-growth`), partielle
- niveau 3 : Esprits gardiens (`spirit-guardians`), partielle
- niveau 0 : Coup au but (`true-strike`), partielle
- niveau 2 : Lien de protection (`warding-bond`), partielle
- niveau 2 : Toile d’araignée (`web`), partielle

## Par classe et par niveau

Aptitudes de la classe et de sa sous-classe du SRD, au niveau où elles s'obtiennent ; « À rendre jouable » nomme celles qui ne le sont pas, sous-classe entre parenthèses. Sorts : la liste de la classe telle que l'import l'a lue. Les fiches d'aptitude venues de la base 2014 sont comptées à part.

### Barbare

aptitudes : 24 jouable(s) sur 24

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 3 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 2 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 2 | 0 | 0 | – |
| 9 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 13 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 17 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

### Barde

aptitudes : 16 jouable(s) sur 16 ; sorts : 70 jouable(s) sur 116

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 2 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 0 | 8 | 10 | 80 % |
| 1 | 17 | 20 | 85 % |
| 2 | 16 | 20 | 80 % |
| 3 | 11 | 15 | 73 % |
| 4 | 3 | 9 | 33 % |
| 5 | 6 | 16 | 38 % |
| 6 | 0 | 7 | 0 % |
| 7 | 4 | 10 | 40 % |
| 8 | 3 | 5 | 60 % |
| 9 | 2 | 4 | 50 % |

### Clerc

aptitudes : 16 jouable(s) sur 16 ; sorts : 64 jouable(s) sur 107

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 2 | 0 | 0 | – |
| 2 | 1 | 0 | 0 | – |
| 3 | 4 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 17 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 0 | 5 | 7 | 71 % |
| 1 | 14 | 15 | 93 % |
| 2 | 14 | 17 | 82 % |
| 3 | 13 | 19 | 68 % |
| 4 | 2 | 9 | 22 % |
| 5 | 5 | 13 | 38 % |
| 6 | 4 | 10 | 40 % |
| 7 | 4 | 8 | 50 % |
| 8 | 0 | 4 | 0 % |
| 9 | 3 | 5 | 60 % |

### Druide

aptitudes : 18 jouable(s) sur 18 ; sorts : 67 jouable(s) sur 111

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 3 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 0 | 7 | 9 | 78 % |
| 1 | 16 | 17 | 94 % |
| 2 | 15 | 17 | 88 % |
| 3 | 9 | 12 | 75 % |
| 4 | 7 | 17 | 41 % |
| 5 | 3 | 14 | 21 % |
| 6 | 3 | 9 | 33 % |
| 7 | 3 | 5 | 60 % |
| 8 | 2 | 7 | 29 % |
| 9 | 2 | 4 | 50 % |

### Guerrier

aptitudes : 21 jouable(s) sur 21

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 3 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 2 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 9 | 2 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 13 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

### Moine

aptitudes : 26 jouable(s) sur 26

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 2 | 0 | 0 | – |
| 2 | 3 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 2 | 0 | 0 | – |
| 5 | 2 | 0 | 0 | – |
| 6 | 2 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 9 | 1 | 0 | 0 | – |
| 10 | 2 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 13 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 17 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

### Paladin

aptitudes : 22 jouable(s) sur 22 ; sorts : 27 jouable(s) sur 34

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 3 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 4 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 2 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 9 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 1 | 13 | 13 | 100 % |
| 2 | 8 | 8 | 100 % |
| 3 | 5 | 6 | 83 % |
| 4 | 0 | 4 | 0 % |
| 5 | 1 | 3 | 33 % |

### Rôdeur

aptitudes : 22 jouable(s) sur 22 ; sorts : 28 jouable(s) sur 38

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 3 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 9 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 13 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 17 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 1 | 12 | 12 | 100 % |
| 2 | 9 | 11 | 82 % |
| 3 | 7 | 9 | 78 % |
| 4 | 0 | 4 | 0 % |
| 5 | 0 | 2 | 0 % |

### Roublard

aptitudes : 23 jouable(s) sur 23

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 4 | 0 | 0 | – |
| 2 | 1 | 0 | 0 | – |
| 3 | 4 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 2 | 0 | 0 | – |
| 7 | 2 | 0 | 0 | – |
| 9 | 1 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 13 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 15 | 1 | 0 | 0 | – |
| 17 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

### Ensorceleur

aptitudes : 15 jouable(s) sur 15 ; sorts : 86 jouable(s) sur 130

Hors du compte : 8 fiche(s) d'aptitude héritée(s) du SRD 2014, que le tri de V4-69 a gardées exprès (options de métamagie, de pacte et d'invocation qui existent en 2024 ; leur texte 2014 est à réécrire en V4-57).

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 2 | 0 | 0 | – |
| 2 | 2 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 7 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 0 | 14 | 16 | 88 % |
| 1 | 19 | 20 | 95 % |
| 2 | 13 | 24 | 54 % |
| 3 | 12 | 20 | 60 % |
| 4 | 7 | 12 | 58 % |
| 5 | 5 | 11 | 45 % |
| 6 | 4 | 9 | 44 % |
| 7 | 6 | 8 | 75 % |
| 8 | 4 | 5 | 80 % |
| 9 | 2 | 5 | 40 % |

### Occultiste

aptitudes : 14 jouable(s) sur 14 ; sorts : 41 jouable(s) sur 67

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 2 | 0 | 0 | – |
| 2 | 1 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 9 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 11 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 0 | 6 | 7 | 86 % |
| 1 | 8 | 8 | 100 % |
| 2 | 7 | 11 | 64 % |
| 3 | 8 | 11 | 73 % |
| 4 | 3 | 5 | 60 % |
| 5 | 2 | 4 | 50 % |
| 6 | 1 | 7 | 14 % |
| 7 | 2 | 4 | 50 % |
| 8 | 3 | 5 | 60 % |
| 9 | 1 | 5 | 20 % |

### Magicien

aptitudes : 15 jouable(s) sur 15 ; sorts : 116 jouable(s) sur 214

| Niveau | Jouables | Partielles | Non évaluées | À rendre jouable |
|---:|---:|---:|---:|---|
| 1 | 3 | 0 | 0 | – |
| 2 | 1 | 0 | 0 | – |
| 3 | 3 | 0 | 0 | – |
| 4 | 1 | 0 | 0 | – |
| 5 | 1 | 0 | 0 | – |
| 6 | 1 | 0 | 0 | – |
| 10 | 1 | 0 | 0 | – |
| 14 | 1 | 0 | 0 | – |
| 18 | 1 | 0 | 0 | – |
| 19 | 1 | 0 | 0 | – |
| 20 | 1 | 0 | 0 | – |

| Niveau de sort | Jouables | Total | % jouable |
|---:|---:|---:|---:|
| 0 | 13 | 15 | 87 % |
| 1 | 27 | 30 | 90 % |
| 2 | 22 | 34 | 65 % |
| 3 | 18 | 28 | 64 % |
| 4 | 11 | 25 | 44 % |
| 5 | 6 | 24 | 25 % |
| 6 | 5 | 19 | 26 % |
| 7 | 6 | 15 | 40 % |
| 8 | 5 | 12 | 42 % |
| 9 | 3 | 12 | 25 % |
