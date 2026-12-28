# ☑ V4-100 — Les bêtes altérées par la magie · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut des variantes magiques d'animaux, comme pour les plantes (9 décembre 2026). Le SRD a déjà leurs fiches : les formes géantes et sanguinaires. Une fois le ticket fait, ces formes sont celles que la magie a données aux bêtes ordinaires, et on les croise surtout dans les terres marquées.

**À faire.**
- La table « Les bêtes altérées » de `docs/nature/faune.md` entre dans `data/nature/` : chaque bête ordinaire et sa forme altérée, avec les variantes selon la teinte (loup : `dire-wolf`, `winter-wolf` sous `cold`, `worg` sous `shadow`).
- Les rencontres (V4-78) tirent une forme altérée d'après l'empreinte de la contrée (V4-98) : rare sous une empreinte nulle, fréquente sous une forte. Le budget de rencontre du ruleset garde la main.
- Aucune fiche inventée, aucun chiffre nouveau (règle 8). Les traits tirés (une résistance, un souffle) attendent les fiches de créatures standard (V4-60) : hors de ce ticket.
- Le butin : une bête altérée laisse une peau, des os ou un organe, comme objets ; leur valeur passe par les connaisseurs (V4-102).
- Dans les faits du tour : ce qui distingue la bête (taille, regard, givre sur le poil), d'après sa teinte, pour le récit.

**Sous-tâches Haiku** : vérifier que chaque clé de la table existe dans le SRD.

**Critères d'acceptation**
- [x] Sur mille rencontres de bêtes, la part des formes altérées croît avec l'empreinte (test, à graine fixe).
- [x] Sous une teinte `cold`, un loup altéré est un `winter-wolf` (test).
- [x] Chaque forme altérée est une fiche du SRD (test).

**Dépend de.** V4-78, V4-98.

**Ce qui a été fait** (28 décembre 2026, sans migration).
- **La table** : `data/nature/betes-alterees.json`, vingt-trois lignes, vingt-neuf formes, toutes au SRD (un test le vérifie). `src/core/nature/betesAlterees.ts` tire la part altérée d'après l'empreinte ; le budget de rencontre filtre d'abord.
- **En jeu** : la route, le campement et la traque. La traque s'est ajoutée au ticket : sans elle, le sanglier géant se pistait partout aussi souvent que le sanglier.
- **Le signe** dans les faits du tour, d'après la teinte.
- **Le butin** : un champ facultatif `remains` sur l'objet du sac. Il se vend aux connaisseurs (goût « restes de bêtes » de V4-102), et tient lieu de matières dans un ouvrage quand la phrase le nomme.
- **Écran** : une ligne grise au sac, dans la forme de celle des plantes ; rien de neuf à esquisser.

**Choix maison** : les parts (5, 15, 35, 65 %), la valeur d'un reste (5 pa par point d'expérience), le DD 13 pour l'estimer. Règles dans la spec, §3.8.

**Laissé à d'autres.** Les traits tirés (une résistance, un souffle), comme le ticket le dit.
