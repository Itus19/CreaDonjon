# ☑ V4-242 — Les suites du tour se jouent aussi après un jet · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quand un tour demande un jet, la personne lance le dé et le tour se termine par `POST /api/solo/tour/encaisser` ou `.../encaisser-fiche`. Ces deux routes n'appellent pas `jouerApresTour`, que seule `POST /api/solo/tour` appelle, au moment où aucun jet n'est encore fait. *Constaté à la lecture du code pendant V4-23, pas encore reproduit en jeu.* Après un jet, il manquerait donc :
- les indices qu'une réussite révèle (V3.2-50) et la quête d'intrigue qu'ils ouvrent (V3.2-112) ;
- la CA de la cible d'une attaque (V3.2-62) ;
- l'objet caché par « je cache ma dague » (V3.2-80) ;
- le désamorçage d'un piège (V4-96) et le marchandage (V4-86) quand ils passent par un dé ;
- ce que les présents font et disent (V4-21, V4-22).

**À faire.**
- **Reproduire d'abord** : un test par suite, sur le chemin encaissé, qui échoue aujourd'hui. Une suite qui se joue déjà par un autre chemin sort de la liste.
- Appeler les suites depuis les deux routes d'encaissement, avec la phrase d'origine et le détail du jet, avant le récit. Une seule fois par tour : le jet d'attaque puis le jet de dégâts ne les rejouent pas.
- La négociation d'une quête, déjà traitée à part dans `encaisser`, ne se joue pas deux fois, et marche aussi depuis `encaisser-fiche`.
- L'inspiration héroïque et le récit demandé après coup (`.../[eventId]/raconter`) suivent le même chemin.
- Une demande de jet posée ne joue pas les suites avant son dé.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une Investigation réussie au dé révèle son indice (test), une ratée non.
- [x] Après un jet encaissé, les présents agissent une fois, pas deux (test).
- [x] « Annuler ce tour » défait ces suites (test).
- [x] Aucune lecture de plus pour un tour sans jet.

**Dépend de.** V4-21, V4-22.

**Ce qui a été fait** (28 décembre 2026).
- **Confirmé** : aucune des quatre routes qui finissent un jet (`encaisser`, `encaisser-fiche`, `inspiration`, et la reprise après une réaction) n'appelait les suites. Toutes passent maintenant par `jouerLesSuitesDuJet` (`src/server/services/suitesDuJet.ts`).
- **Une fois par geste** : une attaque qui touche attend son jet de dégâts ; seules la CA et les indices vus en chemin se retiennent dès l'attaque. L'initiative n'a pas de suites.
- **Le journal garde les faits des suites** (`suitesAuJournal.ts`) : la pastille affiche le dé avant de demander le récit, qui relit le journal. « Raconter autrement » les retrouve aussi, et le cran « sans récit » les montre, sans leurs consignes.
- **Un seul dé par geste** : désarmer, couper le fil, effacer un glyphe ou sortir d'un filet se joue au DD du piège, sans demande de jet à part ; un jet déjà lancé avec la bonne compétence sert. Un crochetage raté ne déclenche pas le piège de la serrure.
- **Trois défauts trouvés en chemin, corrigés** :
  - le texte d'un indice d'intrigue remarqué sans chercher partait au navigateur après un jet (règle 5) ;
  - depuis V4-20, un piège au sol ne jouait plus quand on entrait dans une pièce ;
  - « je fouille toute la pièce » devant une seule personne la fouillait, elle.
- Vérifié : tests unitaires ; sur la base réelle, une fouille de la demande au dé révèle un piège, les présents agissent une fois, l'annulation retire la découverte. L'écran n'a pas été ouvert.
- **Limite** : après un jet, le dé s'affiche une fois les suites jouées, donc un peu plus tard qu'avant ; pas chronométré.
