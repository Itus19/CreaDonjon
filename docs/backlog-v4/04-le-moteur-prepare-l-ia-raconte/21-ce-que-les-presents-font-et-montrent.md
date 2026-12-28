# ☑ V4-21 — Le moteur décide ce que les présents font et montrent · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Le même tour rejoué donne les mêmes faits (test).
- [x] Aucun objet hors de la fiche, aucune sortie hors du plan (tests).
- [x] Une façade posée par le MJ l'emporte sur l'émotion tirée (test).
- [ ] En rôle « conteuse », dix tours dans une auberge : les présents font des choses différentes (vérification à la main).

**Dépend de.** V4-17.

**Ce qui a été fait** (27 décembre 2026).
- **Le tirage** : `src/core/rules/presentsDuTour.ts` (tests d'abord), sur les mots de `src/i18n/presentsFr.ts`. Graine : la partie, le tour, la personne.
  - **Le geste** vient du métier à l'heure et au lieu du travail (la routine de la vie du monde), sinon de ce qu'est la personne, de la table d'auberge ou des gestes de tout le monde. Trois faits par tour au plus, un par personne ; qui n'est pas interpellé agit une fois sur deux, et un geste vu dans les derniers tours ne revient pas tant qu'il en reste d'autres.
  - **L'air** tient trois heures de jeu. Une façade l'emporte entièrement ; sinon un ressenti fort (sauf chez qui dissimule), sinon le tempérament ou l'air du moment. Inchangé, il ne se redit pas. Il se garde dans la scène, sans toucher à une humeur que le moteur n'a pas tirée.
  - **La façon de parler** se tire à la première parole, s'écrit dans le bloc « Personnalité » (réservé au MJ) et se découvre. Celle que le wiki dit déjà l'emporte.
  - **L'objet** : ce que la fiche montre à découvert ; ou un objet ordinaire du métier (une chope), un seul par personne, qui entre dans son inventaire. Une arme n'apparaît que si la fiche l'a.
  - **La tentative** : environ un tour sur six, d'après la défiance, puis le but, puis le métier. `jouerJetDePnj` lance le dé avant le récit.
  - **Le décor**, en entrant : deux repères et une sortie du plan.
- **Le branchement** : `src/server/services/presentsDuTour.ts`, dernière phase de `jouerApresTour`. Rien en combat, ni à terre. Les bêtes, les assommés, ceux qu'un état fige et ceux qui suivent leur maître n'ont pas de geste.
- **Le même tour, les mêmes faits** : ils sont au journal (`source: presents`, `du_tour`), dé compris ; « raconter » et « raconter autrement » les relisent. Au cran « sans récit », ils se lisent dans la ligne du tour.
- **Le nouveau venu** : « j'appelle un garde », « à l'aide ! » (`quiEstAppele`, liste fermée) font entrer un figurant avant le récit ; une personne présente que la phrase désigne répond elle-même.
- **Les deux rôles** : `npc_check`, `npc_item`, `observations`, `npc_facade`, `room_feature` et `new_character` sortent du schéma et de la consigne du rôle complet, avec le code qui les appliquait. « Annuler ce tour » sait encore défaire ce que d'anciens tours ont écrit.
- Vérifié : tests du noyau et du câblage, et deux tours sur la base réelle (`presentsDuTour.integration.test.ts`). Dix tours tirés dans une auberge donnent des gestes différents ; reste à les lire racontés par un modèle, avec les essais de fin de backlog.
- **Limites** : un PNJ ne se met plus à feindre de lui-même, seul le MJ pose une façade. Les gestes ne tiennent pas compte de la météo ni de ce que dit la phrase.
