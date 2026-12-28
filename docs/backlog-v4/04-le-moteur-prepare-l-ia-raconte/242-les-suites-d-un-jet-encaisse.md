# ☐ V4-242 — Les suites du tour se jouent aussi après un jet · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Une Investigation réussie au dé révèle son indice (test), une ratée non.
- [ ] Après un jet encaissé, les présents agissent une fois, pas deux (test).
- [ ] « Annuler ce tour » défait ces suites (test).
- [ ] Aucune lecture de plus pour un tour sans jet.

**Dépend de.** V4-21, V4-22.

**Ce qui a été fait** (à remplir à la clôture).
