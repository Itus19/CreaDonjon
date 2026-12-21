# 0183 — La conversation par sujets : le moteur dresse les sujets, décide la réponse et la dit

**Date :** 2026-12-21
**Statut :** proposée le 21 décembre 2026 (V4-227) ; la fusion de sa PR par l'auteur vaut acceptation. Suit les ADR 0148 (le moteur prépare, l'IA raconte), 0111 (attitude perçue), 0122 (ce que les PNJ savent du personnage), 0136 (réputation), 0145 (le lexique tranche) et 0173 (l'Influence classée par le moteur). Détail : `specs/module-joueur-et-solo.md` §B4.

## Contexte

Ce qu'un PNJ dit est aujourd'hui écrit par l'IA. Au cran `aucun` (V4-225), on ne peut donc pas parler aux présents. Demande de l'auteur du 21 décembre 2026 : des dialogues sans IA, où l'on peut aussi taper « je demande à Bran… ». Références : *Ultima* et *Morrowind* pour les sujets, *Dwarf Fortress* pour des répliques tirées de l'état du monde.

Le moteur possède déjà presque toute la matière : l'attitude ressentie et montrée (`entity_attitudes`), la psyché et son pôle franchise ↔ dissimulation, l'agenda de la vie (`life_agenda`), les relations, les rumeurs et la réputation (`pc_deeds`), ce que le personnage a découvert (`entity_discoveries`, `entity_facet_discoveries`), ce que chaque PNJ sait de lui (`npc_knowledge`), et l'action Influence.

## Options

- **A — Des arbres de dialogue écrits à la main**, par PNJ. Impossible : les PNJ naissent d'agrégats, à la découverte (ADR 0104).
- **B — Une seule liste de sujets, la même pour tout le monde**, avec une réponse par métier. Simple, mais personne ne sait rien de particulier : le monde simulé ne sert pas.
- **C — Des sujets déduits, une décision fermée, une réplique par gabarit.** Les sujets sortent du croisement de ce que le PNJ sait et de ce que le personnage connaît ; la réponse est l'une de quatre issues ; la réplique est composée par le moteur. Retenue.

## Décision

1. **Les sujets ne sont jamais écrits à la main.** Quatre sujets fixes (« qui es-tu », « ton métier », « ce lieu », « les nouvelles »), des sujets de circonstance (« le commerce », « du travail », « ce qu'on dit de moi ») et un sujet par entité que le personnage connaît de nom **et** qui entre dans les cercles de savoir du PNJ. Un nom jamais entendu n'est pas un sujet.
2. **Ce qu'un PNJ sait se calcule, par cercles**, et ne se stocke pas (esprit de la règle 16) : lui-même ; ses proches (relations, foyer, lieu de travail) ; son voisinage (les gens en vue et les lieux de sa localité) ; le ouï-dire (rumeurs, nouvelles, légendes). Le métier élargit le voisinage (aubergiste, garde, marchand). Hors des cercles, il ne sait pas, et renvoie si possible vers quelqu'un.
3. **Un sujet a trois couches** : ouverte (ce que le wiki montre à tout le monde), réservée (la vie privée du PNJ et de ses proches), gardée (ce que le wiki réserve au MJ : secret, passage dissimulé, rôle dans une intrigue). Reposer un sujet demande la couche suivante.
4. **Quatre issues fermées** : dit vrai, refuse, ment, ne sait pas. Elles sortent d'une table (couche × disposition), la disposition venant de l'attitude **ressentie** (amitié et confiance). Une case « hésite » propose l'action Influence, demande `renseigner`, jouée telle que l'ADR 0173 la décrit. Ce qui trahirait une personne à qui le PNJ est lié est de la classe `trahir` : toujours refusé.
5. **Quelque chose à protéger ferme la bouche.** Quand la réponse nuirait au PNJ, à un proche ou à sa faction, il refuse, sauf envers une personne acquise. **Le mensonge remplace alors le refus** s'il porte une façade (ADR 0111) ou penche fort vers la dissimulation. La version fausse vient d'une table (V4-22), tirée à graine fixe : le même PNJ redit le même mensonge. Rien dans la forme ne le trahit. Seul le serveur peut le signaler : l'Intuition passive du personnage contre un jet de Tromperie du PNJ, lancé par le serveur.
6. **Ce que la conversation change** : une découverte entre au wiki du personnage, toujours comme un témoignage (« Selon Bran… »), vrai ou faux ; un nom appris devient un sujet auprès des autres ; l'attitude bouge un peu ; l'horloge avance d'une minute par échange ; le PNJ retient ce qu'on lui a demandé et peut le répéter (ADR 0122).
7. **La patience borne la conversation** : un nombre d'échanges tiré de l'axe d'intérêt (trois, cinq ou huit ; sans limite pour une personne acquise). Ensuite la personne prend congé.
8. **Un seul chemin pour les quatre crans.** La décision et la réplique du gabarit sont les mêmes ; avec un modèle, elles sont données à redire. Ce que l'écran affiche comme appris vient du moteur, jamais du texte du récit (ADR 0148, point 4).
9. **La phrase tapée** (choix de l'auteur) se lit par le lexique fermé : verbe de parole, présent visé, sujet. Elle donne la même clé de sujet, donc le même échange, que le choix dans la liste. Sujet non reconnu ou ambigu : le moteur montre les sujets possibles, sans jouer de tour ni appeler de modèle, à tous les crans.
10. **Aucune table nouvelle, aucune migration.** L'échange est un événement de `session_events` (sorte existante) ; « ce PNJ sait qu'on lui a demandé cela » est une ligne de `npc_knowledge` (facette `asked:<clé>-<couche>`, source `told`) ; la conversation ouverte et la patience restante vivent dans l'état de scène (`scene_states`, comme `influencesRatees`) ; les découvertes vont dans les tables de découverte existantes.

## Conséquences

- Tout se teste sans modèle, dans `src/core`, à graine fixe : la même conversation rejouée donne les mêmes réponses.
- La liste des sujets montre que le PNJ a quelque chose à dire d'une entité : c'est voulu (comme *Morrowind*). Elle ne montre jamais qu'une couche gardée existe : seul le geste d'insister le fait apparaître, par une hésitation.
- Règle 5 : le client ne reçoit que les libellés des sujets, leur état (neuf, déjà abordé) et la réplique décidée. Ni les cercles, ni la couche, ni l'issue « ment », ni l'attitude ressentie.
- V4-22 garde ce qui part du PNJ (se confier de lui-même, répéter, donner rendez-vous) et fournit la table des versions fausses ; V4-228 fait ce qui part de la question du personnage. V4-24 garde l'offre de quête ; le sujet « du travail » ne fait que l'appeler.
- Ce que cela ne couvre pas : ce que le personnage **affirme** à un PNJ (se présenter sous un faux nom, raconter un fait), la conversation à plusieurs, et la conversation par sujets en combat (seule l'Influence y reste).
- Si la contrainte de sorte de `session_events` ou la grammaire de facette de `npc_knowledge` refusait ce qui précède, V4-228 s'arrête et demande : ce serait une migration.
