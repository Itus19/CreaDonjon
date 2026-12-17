# ☐ V4-193 — Les restes des sorts de paladin et de rôdeur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** V4-192 a rendu jouables les listes du paladin et du rôdeur des niveaux 1 à 3, avec des parties jouées à la main. Ce ticket les reprend dans le moteur.

**À faire.**
- Un PNJ à fiche allégée lit les modificateurs des effets qui durent qu'il porte (Bénédiction, Bouclier de la foi sur un allié PNJ), en solo et à la table.
- Une zone donne des jets subis à qui s'y trouve (Cercle magique : Désavantage des attaques des types retenus) et une barrière d'entrée par type.
- Une immunité d'état limitée à une source d'un type (Protection contre le mal et le bien, Cercle magique), au lieu de l'Avantage.
- Se libérer d'un effet qui dure par une action et un test (Frappe piégeuse : Force (Athlétisme) contre le DD), comme `escape` des zones (V4-108).
- Avantage à la sauvegarde selon la taille de la cible (Frappe piégeuse : taille G ou plus).
- Dégâts par distance parcourue dans une zone (Croissance d'épines : 2d4 par 1,50 m) ; la zone d'un objet déplacé frappe qui elle approche (Invocation d'animaux).
- Une interface nouvelle passe d'abord par des esquisses montrées à l'auteur.

**Critères d'acceptation**
- [ ] Chaque point ci-dessus a son test du noyau, puis son branchement en solo et à la table.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-192, V4-108, V4-175.

**Ce qui a été fait** (même PR que V4-192, « Compléter d'abord » du 17 décembre).
- Un PNJ sans fiche de personnage lit ses effets qui durent (`effetsDuPnj.ts`) : Bénédiction (1d4 à ses attaques et sauvegardes), Bouclier de la foi, Peau d'écorce (CA) ; en solo (tour des PNJ) et à la table (attaque de monstre, CA du monstre visé, `targetSaveBonus`).
- Immunité d'état selon le type de la source (`condition_immunity_vs`, lue par `profilDEtats` avec `typeDeLaSource`) : Protection contre le mal et le bien, Cercle magique ; un Charmé ou un Effrayé posé par un Fiélon n'a aucun effet.
- Une zone donne des jets subis et cette immunité à qui s'y tient (`briquesDesZones`) : Cercle magique, en solo et à la table.
- Se libérer d'un effet qui dure (`escape`, DD figé à la pose) : Frappe piégeuse, par le bouton « Se libérer » existant à la table et par le tour des PNJ en solo ; Avantage à la sauvegarde d'une grande cible (`advantage_if_size_at_least`).
- Dégâts par distance parcourue dans une zone (`per_metres`, `coupsAuParcours`) : Croissance d'épines à la table ; la meute d'Invocation d'animaux se déplace (9 m par tour) et frappe qui elle approche.
- Tests : `effetsDuPnj.test.ts`, `restesDesSortsV4193.test.ts`, `etats.test.ts`.

*Deuxième « Compléter d'abord » (17 décembre).*
- La barrière par type (`barrier`, `barriereQuiArrete`, lue par `murQuiBloqueLePas`) : un Céleste, un Élémentaire, une Fée, un Fiélon ou un Mort-vivant s'arrête au bord du Cercle magique (tour des PNJ en solo ; pas du MJ signalé au journal à la table). Le cercle inversé est une variante (`magic-circle-reversed`) : il retient les types retenus dedans et protège qui se tient dehors (`protects_outside`).
- Frappe piégeuse : une créature à 1,50 m peut tenter de libérer la cible (`escape.others_within`, `Liberation.porteur`) ; en solo, le personnage se libère ou libère un allié par sa phrase (« j'arrache les lianes », « je libère Brann »), par le même service que le bouton de la table.
- En solo, la Croissance d'épines frappe aussi un PNJ pendant son pas (`coupsDuPasEnMemoire`), sans double coup au relevé de fin de tour.
- À la table, une joueuse qui attaque lit les effets de son propre personnage : sa protection selon la source, et la source de ses états.

*Troisième « Compléter d'abord » (17 décembre).*
- Se téléporter à travers la barrière : une sauvegarde de Charisme contre le DD figé à la pose (`barrier.teleport_save_dc`, `barrieresALaTeleportation`), au tour des PNJ en solo ; ratée, le PNJ reste où il est.
- À la table (esquisse A choisie par l'auteur) : « Libérer Brann de la Frappe piégeuse (DD 14) », un bouton par allié pris à 1,50 m, chez la joueuse et sur la ligne du MJ ; une joueuse retire l'effet d'une autre créature par une écriture signée (`effect_remove`).

*Quatrième « Compléter d'abord » (17 décembre).* À la table, le MJ qui fait franchir le Cercle à un monstre des types retenus le téléporte : sauvegarde de Charisme lancée par le serveur ; ratée, le jeton revient à sa place (journal annulable).

*Cinquième « Compléter d'abord » (17 décembre), après la PR 394 (V4-175).* À la table, une carte d'activation qui fait cesser un état (Protection contre le poison : Empoisonné) passe par la fin d'effet de la table (`finDEffetsSolo`) : l'effet qui le porte tombe avec lui, sinon l'état seul ; une joueuse, par écritures signées.

**Limites.** Aucune connue.
