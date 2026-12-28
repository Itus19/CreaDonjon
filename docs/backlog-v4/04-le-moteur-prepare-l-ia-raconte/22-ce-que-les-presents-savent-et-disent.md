# ☑ V4-22 — Le moteur décide ce que les présents savent et disent · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Confidences, rumeurs, rendez-vous et témoignages sont aujourd'hui proposés par le récit (`npc_confide`, `npc_share`, `npc_rumour`, `pc_hears_rumour`, `schedule`, `testimony`). Une fois le ticket fait, le moteur décide qu'un présent se confie, répète, ment ou donne rendez-vous, et l'IA le fait dire avec ses mots.

**À faire.**
- Dans `src/core`, tests d'abord, à graine fixe :
  - **Se confier** : selon la confiance et la psyché (V3.2-154) ; le moteur choisit l'élément, et le marque découvert.
  - **Répéter ou mentir** : selon le savoir du PNJ sur le personnage (ADR 0122) et ce qu'il ressent ; la rumeur fausse vient d'une table.
  - **Dire ce qu'on raconte du personnage** : d'après sa réputation (V3.2-169).
  - **Rendez-vous** : pris dans l'agenda de la vie (V3.2-32), que le PNJ annonce.
  - **Témoignage sur un absent** : quand la phrase demande où trouver quelqu'un (V3.2-38) ; la page naît avec « Selon … ».
  - **Une légende du monde** (V3.2-199) peut se dire ainsi : elle est déjà dans le résumé du monde.
- Une question directe à un PNJ sur ce qu'il sait : le moteur donne la réponse à dire, ou « il ne sait pas ». L'IA ne décide jamais de ce qu'un PNJ sait.
- Sert les deux rôles (ADR 0148, point 8).

**Partage avec la conversation par sujets (ADR 0183, V4-227).** Ce ticket garde ce qui part du PNJ : se confier de lui-même, répéter, donner rendez-vous, témoigner. Il fournit à V4-228 la table des versions fausses, et lit les lignes `asked:` de `npc_knowledge` pour faire répéter à un PNJ ce qu'on lui a demandé. La « question directe à un PNJ » ci-dessus se joue par V4-228 (`specs/module-joueur-et-solo.md` §B4.4).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un PNJ sans confiance ne se confie pas ; avec, il finit par le faire, et l'aspiration apparaît dans son volet (tests).
- [x] Un PNJ ne répète que ce que le moteur sait qu'il sait (test).
- [x] Le rendez-vous annoncé est celui de l'agenda (test).
- [x] Le contexte ne porte que le secret qui agit ce tour (test, avec V4-19).

**Dépend de.** V4-17, V4-21.

**Ce qui a été fait** (27 décembre 2026).
- **Une parole au plus par tour**, tirée dans `src/core/rules/parolesDuTour.ts` (tests d'abord), sur les mots de `src/i18n/parolesFr.ts` : ce que la phrase demande d'abord, puis ce qui vient de la personne à qui l'on parle, puis ce que deux présents se disent.
  - **Se confier** : seulement si la confiance ressentie est au moins « confiant » ; un tour sur quatre quand on lui parle, plus pour une personne franche, moins pour une personne qui dissimule. L'élément est découvert, il apparaît dans son volet.
  - **Répéter** : un fait que le moteur sait qu'il sait, à un présent qui l'ignore ; jamais un chiffre de fiche ni un objet caché. Qui se défie parle bas : le personnage voit le geste, pas les mots. Les lignes `asked:` de V4-228 se répètent d'abord à la personne concernée.
  - **Inventer** : une personne hostile dit à une autre une rumeur fausse de la table.
  - **La réputation** : demandée (« que dit-on de moi ? ») ou d'elle-même, une rumeur vraiment entendue.
  - **Rendez-vous** : elle annonce celui de l'agenda (lieu et heure, jamais la raison) ; « retrouvons-nous demain matin au Fanal » s'inscrit à l'agenda, sauf hostilité ou créneau pris.
  - **Où trouver quelqu'un** : la réponse vient de la routine et des états de l'absent ; « il ne sait pas », un refus, ou un mensonge quand il protège un proche et sait mentir. La page naît avec « Selon … ».
  - **Une légende** : une ligne de l'histoire de la ville que la simulation a gardée en légende, déformée comme elle le dit.
- **Pour V4-228** : `versionsFausses.ts` (table des versions fausses) et `dispositionEnvers` (`src/core/psyche/disposition.ts`, la table de la spec §B4.4).
- **Branchement** : `src/server/services/parolesDuTour.ts`, appelé par `presentsDuTour`. Les services qui jugeaient les propositions de l'IA appliquent le choix du moteur ; les faits vont au journal, « raconter autrement » les relit, « Annuler ce tour » défait leurs effets.
- **Les deux rôles** : `npc_confide`, `npc_share`, `npc_rumour`, `pc_hears_rumour`, `schedule` et `testimony` sortent du schéma, de la consigne et du contexte du rôle complet, comme la liste des absents, celle des confidences possibles et ce que chaque PNJ sait du personnage.
- Vérifié : tests du noyau et du câblage ; sur la base réelle, un rendez-vous inscrit et lié au tour, et la lecture des légendes. Pas encore lu raconté par un modèle.
- **Limites** : un mensonge n'est signalé nulle part, même au MJ, puisqu'en solo la personne qui joue lit le journal ; le déceler (Intuition passive) vient avec V4-228. Un rendez-vous dans un lieu que le personnage ne peut pas rejoindre d'ici ne s'annonce pas.
