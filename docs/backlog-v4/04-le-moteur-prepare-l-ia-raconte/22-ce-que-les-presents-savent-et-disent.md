# ☐ V4-22 — Le moteur décide ce que les présents savent et disent · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Un PNJ sans confiance ne se confie pas ; avec, il finit par le faire, et l'aspiration apparaît dans son volet (tests).
- [ ] Un PNJ ne répète que ce que le moteur sait qu'il sait (test).
- [ ] Le rendez-vous annoncé est celui de l'agenda (test).
- [ ] Le contexte ne porte que le secret qui agit ce tour (test, avec V4-19).

**Dépend de.** V4-17, V4-21.

**Ce qui a été fait** (à remplir à la clôture).
