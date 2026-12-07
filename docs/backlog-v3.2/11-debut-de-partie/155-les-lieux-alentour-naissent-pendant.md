# ☑ V3.2-155 — Les lieux alentour naissent pendant la partie · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Demande de l'auteur (5 décembre) : en partant d'une carte importée, les villages autour de la ville de départ doivent exister sans geste de MJ.
- **Aujourd'hui (vérifié le 5 décembre)** : l'import ne crée la page que des villes notables (capitales et cités d'Azgaar, 74 sur Anteau). Les autres lieux de la carte dorment dans le bloc `generated_world` de la frise. Ils ne naissent que par le bouton MJ « Révéler les lieux alentour » (`revealPlacesAround`, `src/server/services/worldReveal.ts`, rayon 25, 50 ou 100 km par la route, 30 lieux au plus). Le tour solo ne l'appelle jamais : un personnage qui part vers un hameau voisin ne le trouve pas dans le wiki, et le récit risque d'inventer un lieu hors de la carte.
- **Le moteur, pas l'IA, fait naître les lieux** (ADR 0104, « Des espaces abstraits avant toute grille ») :
  - à l'ouverture de la partie (`ouvrirLaPartie`), autour de la ville de départ ;
  - à l'arrivée dans une ville qui a un `siteId` (même point d'accroche que le chapitre du fil rouge, V3.2-144), autour de cette ville ;
  - rayon par défaut : une journée de marche par la route (environ 30 km), réglable dans le code ; même plafond de 30 lieux par geste ; la carte retient les lieux déjà nés, donc un second passage ne crée rien.
- Les pages nées ainsi restent masquées au personnage, comme aujourd'hui. Il les découvre par le récit, un témoignage (V3.2-38) ou en y arrivant. Elles portent leur bloc Ville réservé au MJ, avec la même graine qu'à l'import.
- **Le récit** : quand la personne qui joue nomme un lieu de la carte qui n'a pas encore de page, le déplacement (V3.2-19) le fait naître depuis la carte plutôt que d'en inventer un. Un lieu absent de la carte reste une proposition, validée comme aujourd'hui.
- Le geste ne s'appelle qu'à un changement de ville, jamais à chaque tour. Une partie sans carte (monde vierge, monde recopié sans `generated_world`) ne fait rien.
- Coût (docs/QUOTAS.md) : une lecture de la frise et de son bloc par arrivée dans une ville ; au plus 30 pages et leurs blocs la première fois, rien ensuite.

**Critères d'acceptation**
- [x] Test de service : ouvrir une partie sur une petite carte de test fait naître les lieux à portée de la ville de départ ; arriver une seconde fois ne crée rien.
- [x] Test : un lieu de la carte nommé dans un déplacement naît depuis la carte, avec son bloc Ville et son `siteId`.
- [x] Monde sans carte : aucune lecture de plus, aucune erreur.
- [x] « Annuler ce tour » : les pages nées pendant le tour restent (elles sont des faits du monde, pas du tour), et le dit dans le compte rendu du ticket.

**Dépend de.** V3.2-92 (la carte importée), G-7b (`revealPlacesAround`).

**Ce qui a été fait** (7 décembre 2026).
- Noyau : `src/core/worldgen/reveal.ts` (`ALENTOUR_KM` = 30, `carteProche` : les lieux de la carte à 100 km au plus, 40 au plus, avec leur page ; `lieuxNommes` : un nom de la carte cité en mot entier, sans accents ni casse). La scène garde `alentour` (la ville déjà faite, la carte proche), champ facultatif sans `__v`.
- Serveur : `src/server/services/lieuxAlentour.ts`. `faireNaitreAlentour`, appelé par `setScene` à chaque changement de lieu (donc à l'ouverture comme à l'arrivée), lit le `siteId` dans la vie du lieu déjà lue : une ville sans `siteId` ne lit rien ; la même ville que la dernière fois non plus. `lieuxDeLaCarteNommes`, appelé à la construction du contexte du tour : un lieu de la carte proche nommé dans l'action naît depuis la carte s'il n'a pas de page, puis rejoint les lieux où `move_to` peut mener. La création des pages est celle du geste du MJ, sortie en `creerLesPagesDesVilles` (`worldReveal.ts`).
- Critères : `lieuxAlentour.test.ts` (base simulée) pour la naissance à l'ouverture, la seconde arrivée, le lieu nommé avec son bloc Ville et son `siteId`, le monde sans carte et la ville sans `siteId` (aucune lecture).
- « Annuler ce tour » : les pages nées restent. Elles sont des faits du monde, écrits hors du relevé du tour (comme la découverte d'un lieu par `setScene`) ; la carte retient qu'elles existent, un tour rejoué ne les double pas.
- Écart : un lieu nommé devient un lieu où aller même hors des voisins `part_of` ; le voyage entre villes reste un simple déplacement de scène.

