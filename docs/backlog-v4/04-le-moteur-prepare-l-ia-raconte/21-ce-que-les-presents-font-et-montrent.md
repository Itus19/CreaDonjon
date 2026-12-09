# ☐ V4-21 — Le moteur décide ce que les présents font et montrent · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le récit propose aujourd'hui ce qu'un PNJ tente (`npc_check`), tient (`npc_item`), laisse voir (`observations`, `npc_facade`), et ce que la pièce contient (`room_feature`, `new_character`). Une fois le ticket fait, le moteur le tire avant le récit et le donne à raconter : « l'aubergiste essuie une chope, l'air soucieux ».

**Symétrie PNJ et PJ** (`docs/CAP.md` §2 ter) : ce ticket fait passer au moteur ce qu'un PNJ tente, tient et montre, avec les mêmes dés qu'un joueur. Aujourd'hui, hors combat, c'est encore l'IA qui le propose.

**À faire.**
- Dans `src/core`, tests d'abord : un tirage par présent et par tour, à graine fixe (partie, tour, PNJ).
  - **Ce qu'il fait** : d'après sa routine de l'heure (vie du monde), son but et son attitude. Une tentative à l'issue incertaine se joue comme aujourd'hui (`jouerJetDePnj`), avant le récit.
  - **Ce qu'il montre** : une émotion tirée de sa psyché et de ce qu'il ressent, ou sa façade s'il en a une ; sa façon de parler, tirée une fois et gardée sur sa fiche.
  - **Ce qu'il tient** : un objet de son inventaire ou de son métier, jamais une arme qu'il n'a pas.
  - **Le décor** : deux ou trois détails pris au plan de la pièce (ADR 0132).
- Peu de chose par tour : un fait par présent au plus, et rien pour qui n'a rien à faire. Le budget de V4-19 tient.
- Un nouveau venu naît du tirage de figurants (V3.2-266) quand la phrase appelle quelqu'un.
- Sert les deux rôles (ADR 0148, point 8).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le même tour rejoué donne les mêmes faits (test).
- [ ] Aucun objet hors de la fiche, aucune sortie hors du plan (tests).
- [ ] Une façade posée par le MJ l'emporte sur l'émotion tirée (test).
- [ ] En rôle « conteuse », dix tours dans une auberge : les présents font des choses différentes (vérification à la main).

**Dépend de.** V4-17.

**Ce qui a été fait** (à remplir à la clôture).
