# ☑ V4-196 — Le monde répond aux sorts, suite : la table, l'onglet Sac, les plans · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-116 a laissé en limites : les briques G1, G2 et G3 existent dans le noyau et se jouent en solo par la phrase ; la table, l'onglet Sac et les autres plans attendent. Le rangement par la phrase et l'ouverture impossible du Verrou magique ont été faits dans V4-116 avant sa fusion.

**À faire.**
- **À la table** : le MJ voit et règle les objets du monde (porte déverrouillée, Verrou magique), pose et perce les illusions (qui les a percées), et choisit la destination d'une Téléportation (la familiarité, le d100 lancé par le serveur). **Esquisses d'abord**, choix de l'auteur avant tout code.
- **Ranger depuis l'onglet Sac** : la phrase range déjà (V4-116, `contenants.ts`) ; l'onglet Sac doit montrer ce que contient le Sac sans fond et permettre d'y ranger ou d'en sortir d'un geste. C'est un écran : esquisses d'abord. Le volume (64 pieds cubes) reste à compter si les objets reçoivent un volume.
- **Les autres plans** : Changement de plan ne déplace pas la scène tant que le monde ne décrit aucun plan ; décider avec l'auteur ce qu'est un plan dans le monde de la partie.
- **Familiarité** : « objet lié » et « cercle permanent » (Cercle de téléportation, séquence de runes connue) ne sont pas encore suivis ; « grande familiarité » ne vaut que pour le lieu où l'on se tient. Retenir le temps passé dans une ville.
- **PNJ** : un PNJ lanceur qui pose une illusion (sorts de PNJ, `npcSpells.ts`) ; l'illusion du PNJ trompe le personnage jusqu'à son Étude.
- **Briques du corpus** encore à saisir : Terrain hallucinatoire, Tarot fantasmagorique, Mimique (G2) ; Carafe intarissable (G1) ; Cercle de téléportation, Voie végétale (G3).

**Critères d'acceptation**
- [x] Les esquisses de la table et du Sac ont été choisies par l'auteur, puis codées.
- [x] L'onglet Sac montre le contenu du Sac sans fond et y range ou en sort un objet d'un geste.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-116.

**Ce qui a été fait** (fil « Faire répondre le monde aux sorts, suite », 18 décembre 2026 ; esquisses `/mnt/project-files/monde-repond-aux-sorts/esquisses.html`, choix de l'auteur : A partout ; aucune migration).
- **Les plans (choix A)** : un plan est une page de lieu marquée « Autre plan ». Deux pastilles dans l'en-tête d'une page de lieu, MJ seul (`PastillesDuLieu.tsx`, choix A), « Autre plan » et « Cercle de téléportation », rangées dans un bloc neuf `place_traits` hors palette (la colonne `entities.tags` n'existe plus depuis 2026-08). En solo, Changement de plan mène à la page de plan que nomme la phrase ; depuis un plan, il ramène à la ville de la carte nommée ; Téléportation, Cercle et Voie végétale sont refusés depuis un autre plan.
- **Familiarité** (`voyageLointain.ts`) : l'horloge (`advanceSceneTime`) compte le temps passé par ville (`scene.tempsEnVille`, 60 villes au plus) : 7 jours cumulés = grande familiarité, 1 jour ou 2 séjours = vu plusieurs fois, sinon vu une fois. Objet lié : un objet du sac pris là-bas depuis moins de 180 jours (`taken_from` posé par les achats solo, `applyTrade`). Cercle permanent : les cercles connus (`scene.cerclesConnus`) ; chaque capitale et chaque ville réputée qui a un temple en ont un, plus les pages marquées ; le premier Cercle de téléportation donne les deux plus proches par la route, étudier un cercle sur place l'apprend.
- **Briques du corpus** : Cercle de téléportation et Voie végétale (G3 ; un lieu déjà visité, biome sans grande plante exclu), Terrain hallucinatoire (G2, le toucher révèle, texte du SRD FR) dans `spell-effects-2024.json`.
- **Onglet Sac (choix A)** : la ligne d'un contenant se déplie, jauge de poids, « Sortir » par objet, « Ranger » ou « Ranger dans X » ; surcharge et sac dans le sac passent par une confirmation (`rangerDepuisLaFiche`, route `/api/entities/[id]/actions/ranger`). Le poids porté de la fiche compte les contenants (`contenancesDuSac`).
- **La table (choix A)** : bloc « Magie du lieu » (`world_magic`, MJ seul, hors liens de partage, famille récit ; `magieDuLieu.ts`, `magieDuLieuDuMj.ts`, route `/api/campaigns/[id]/magie-du-lieu`, `WorldMagicBlockEditor.tsx`) : objets du monde (ouvrir, fermer, briser, rétablir, Déblocage, Verrou magique, Réparation lancés d'une fiche), illusions (qui les a percées, Étude jouée par le serveur contre le DD de la fiche du lanceur, toucher), et fenêtre de Téléportation (le moteur propose objet lié ou vu une fois, le MJ corrige, d100 du serveur, dégâts d'incident appliqués).

**Compléments avant fusion** (Gab, « Compléter d'abord », 18 décembre ; esquisse A du temps choisie le 19 décembre, `/mnt/project-files/monde-repond-aux-sorts/esquisses-temps.html`).
- **Tarot fantasmagorique** (`objets-2024.json`, `objetsDIllusion.ts`) : 34 lames, action Magie, table d100 du SRD (33 entrées ; `roll_table` admet désormais 40 entrées), illusion d'une créature jusqu'à dissipation, DD 15. En solo, piocher depuis la fiche pose l'illusion dans la pièce (`illusionsDeLObjetEnSolo`, appelé par `activateFeature`) ; à la table, « + Illusion » pioche une lame au d100 du serveur.
- **Carafe intarissable** : Éclaboussure (4 L) et Fontaine (20 L) se racontent ; Geyser vise une créature à 9 m, JS de Force DD 13 ou 1d4 contondants et À terre.
- **Mimique** : à la table, « + Illusion » pose une mimique déguisée (DD 15 = 10 + Discrétion, choix du moteur ; le SRD n'en donne pas) ; la toucher la révèle et pose Agrippé sur la fiche (évasion DD 13).
- **Le temps du lieu** (esquisse A) : le bloc garde `minutes` ; « Ici depuis … » et +1 min, +10 min, +1 h, +8 h ; Illusion mineure 1 min, Images 10 min, Terrain hallucinatoire 24 h, Verrou magique réprimé 10 min finissent seuls (pastille « encore N min »).
- **« Sortir » du sac en combat** dépense l'action Utilisation (SRD 5.2.1) sur le budget du tour.
- **Provenance** : une récompense de quête garde d'où elle vient (les dons et achats du tour la gardaient déjà).

**Deuxième tour** (Gab, « Compléter d'abord », 19 décembre).
- **Mimique en solo** : la première fois dans un lieu, la scène reprend son bloc « Magie du lieu » (`magieDuBlocDansLaScene`, durées décalées à l'horloge de la partie, `magieLue`). Toucher la mimique la révèle : la Mimique du SRD devient une page avec sa fiche, entre au contact, ouvre le combat (ou s'y joint) et tient le personnage Agrippé avec elle pour source (`mimiqueSolo.ts`).
- **Tarot depuis le bloc** : « Piocher une lame » joue l'activation du paquet du personnage (`activateFeature`) : une lame dépensée, refus sans paquet ou sans lame.
- **Rounds** : les rounds du combat qui tourne font passer le temps du lieu, dix par minute (`lesRoundsDuCombat`, tampon `combat` du bloc) ; la vue le montre, le geste suivant l'écrit.

**Troisième tour** (Gab, « Compléter d'abord », 19 décembre). Se dégager de l'Engluage se joue au désavantage, lu dans la fiche de la créature qui agrippe (`evasionAuDesavantage`, « Ability checks made to escape this grapple have Disadvantage » ou sa traduction) ; une lame du Tarot piochée depuis le bloc est rendue au paquet si le bloc ne s'écrit pas (conflit, refus).

**Quatrième tour** (Gab, « Compléter d'abord », 19 décembre). « Je sors X du sac » par la phrase du tour solo dépense l'action Utilisation en combat (`rangerDansLeSacSolo`) ; à la table, une Téléportation fait passer la scène de la campagne (quand elle en tient une, hors combat) à la ville d'arrivée, avec les voyageurs (`setScene`, page de la ville créée au besoin).

**Cinquième tour** (Gab, « Compléter d'abord », 19 décembre). En solo, le moteur cache seul une mimique (`mimiqueTiree`, choix du moteur) : dans un lieu ou une pièce dont le nom dit un endroit sombre (ruine, crypte, caveau, tombeau, catacombe, donjon, souterrain, trésor, réserve, cave, grotte, repaire, mine, oubliette), une fois sur six, à graine fixe (la même pièce redonne le même tirage), déguisée en coffre, malle, porte, tonneau, armoire ou coffret ; le tirage se fait une fois par endroit (`mimiquesTirees`), hors combat.

**Sixième tour** (Gab, « Compléter d'abord », 19 décembre, la PR 402 fusionnée) : V4-198 fait ici, voir sa fiche.

**Septième tour** (Gab, « Compléter d'abord », 19 décembre) : un PNJ se cache aussi dans une illusion, et son image tombe avec sa concentration (fiche de V4-198).

**Huitième tour** (Gab, « Compléter d'abord », 19 décembre) : hors combat, un PNJ hostile piège le lieu d'une illusion, et la concentration des PNJ est suivie hors combat (fiche de V4-198).

**Neuvième tour** (Gab, « Compléter d'abord », 19 décembre) : les usages par jour des PNJ sont décomptés hors combat et d'un combat à l'autre (fiche de V4-198).

**Dixième tour** (Gab, « Compléter d'abord », 19 décembre) : ces usages reviennent au repos long du PNJ (la nuit, levé à l'aube après au moins 8 heures), non plus au changement de jour (fiche de V4-198).

**Onzième tour** (Gab, « Compléter d'abord », 19 décembre) : ce repos suit la routine du PNJ (son archétype de vie) : un garde de nuit se repose de jour (fiche de V4-198).

**Douzième tour** (Gab, « Compléter d'abord », 19 décembre) : son agenda et ses états comptent dans ce repos (un rendez-vous de nuit l'interrompt, en prison ou blessé il se repose) (fiche de V4-198).

**Treizième tour** (Gab, « Compléter d'abord », 19 décembre) : l'agenda complet du PNJ est lu, ses rendez-vous dans d'autres lieux compris (fiche de V4-198).

**Quatorzième tour** (Gab, « Compléter d'abord », 19 décembre) : hors combat, faute d'image, un PNJ hostile qui sait Illusion mineure attire le personnage d'un bruit trompeur (fiche de V4-198).

**Quinzième tour** (Gab, « Compléter d'abord », 19 décembre) : qui suit ce bruit tombe sur son lanceur, caché à l'attendre (surprise selon sa Discrétion contre la Perception passive) (fiche de V4-198).

**Seizième tour** (Gab, « Compléter d'abord », 20 décembre) : sur le plan, il surgit au contact du personnage, de derrière un meuble (fiche de V4-198).

**Dix-septième tour** (Gab, « Compléter d'abord », 20 décembre) : la voix peut venir d'une pièce voisine du wiki ; la suivre y emmène le personnage, où le PNJ l'attend (fiche de V4-198).

**Dix-huitième tour** (Gab, « Compléter d'abord », 20 décembre) : un PNJ qui sait Image majeure pose l'appât en image, une silhouette blessée au fond de la pièce voisine (fiche de V4-198).

**Dix-neuvième tour** (Gab, « Compléter d'abord », 20 décembre) : les autres PNJ hostiles de la pièce suivent le lanceur dans la pièce voisine et se joignent à l'embuscade (fiche de V4-198).

**Vingtième tour** (Gab, « Compléter d'abord », 20 décembre) : un appât percé à jour (Étude réussie) laisse le personnage entrer prêt dans la pièce voisine, et ce sont les PNJ cachés qui sont surpris ; avec la règle des limites comblées d'office, le désavantage d'évasion vaut aussi pour un PNJ que tient une mimique, en solo comme à la table (fiche de V4-198).

**Limites.** Aucune qui demande l'avis de l'auteur. Choix tenus : à la table, le MJ pose lui-même les illusions des PNJ dans « Magie du lieu » ; une table sans scène n'a rien à déplacer à la Téléportation ; l'arrivée sur un plan, comme toute arrivée, se fait sur la page du lieu, la pièce venant ensuite du récit.
