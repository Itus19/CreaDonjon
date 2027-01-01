# ☑ V5-75 — Les règles du SRD en français sur une base neuve · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Sur une base neuve, 49 fiches officielles sur 1 723 sont en français (V5-3) : les traductions ont été posées en ligne, au fil du temps, par une vingtaine de scripts. Une fois le ticket fait, une base neuve parle français.

**À faire.**
- Un export des traductions des seules règles officielles (SRD, CC-BY-4.0) depuis la base en ligne vers un fichier suivi par Git, et son import après le SRD. **L'export lit la base en ligne : demander à l'auteur avant de le lancer.**
- Vérifier qu'aucune fiche d'un ruleset personnel n'y entre : le contenu hors SRD reste hors de Git.
- Un test échoue si le fichier cite une fiche absente du SRD.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une base neuve a autant de fiches en français que la base en ligne.
- [x] Aucun texte hors SRD dans le fichier (test), sauf ceux écrits pour le projet, marqués comme tels.

**Dépend de.** V5-3.

**Ce qui a été fait** (1er janvier 2027).

- **Le fichier** : `data/srd/traductions-fr.json` (3,3 Mo), 1 691 fiches du SRD 5.1 et 1 702 du SRD 5.2.1, lues en ligne une fois avec l'accord de l'auteur. Le script `scripts/traductions-officielles.ts` exporte et pose ; il ne lit que les deux rulesets officiels, et ne pose que sur une base de la machine.
- **Vérifié sur une base neuve** : après l'import, poser prend une seconde, et un nouvel export redonne exactement le fichier tiré de la base en ligne.
- **D'où vient le texte** : 98 % des phrases se retrouvent dans les deux SRD français officiels. Le reste est du projet : des textes d'ambiance (états, classes, historiques) et quelques raccourcis.
- **Les tests** refusent une clé inconnue du SRD et un texte venu d'une variante personnelle.
