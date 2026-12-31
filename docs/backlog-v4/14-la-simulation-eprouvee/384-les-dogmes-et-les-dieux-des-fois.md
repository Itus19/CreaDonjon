# ☑ V4-384 — Les dogmes, les rites et les dieux des fois, déduits de l'histoire et montrés dès la création · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Demande de l'auteur** (31 décembre 2026) : « l'esquisse A est bien mais il faudrait pouvoir voir les dogmes, les valeurs, les rites, les dieux que cela implique. Donc il faudrait rendre émergeant tout ça ».

**Objectif.** Sous la liste des fois de l'étape Identité, dire ce que la foi choisie implique ; rien n'est écrit d'avance, tout sort de la carte, du peuple et de l'histoire.

**Critères d'acceptation**
- [x] Les dieux viennent de la carte quand elle en nomme, sinon du peuple, du climat et de la forme de la foi ; un courant garde ceux de sa religion mère.
- [x] Les dogmes, valeurs et interdits suivent ce que tiennent les fidèles et les écarts du courant : ils changent avec l'histoire.
- [x] Une foi pratiquée seulement en cachette reste absente de la liste.
- [x] Un monde déjà créé en profite sans rejouer son histoire.

**Ce qui a été fait** (31 décembre 2026). Aucune migration. Spec : `specs/histoire-du-monde.md` §25.7.
- **Noyau** : `doctrineFaits.ts` (ce que le présent garde), `doctrine.ts` (ce qu'on en déduit, à chaque lecture), `src/i18n/doctrineFr.ts` (les mots). L'import d'Azgaar lit la forme et le dieu de chaque religion.
- **Écran** : `DoctrineDeLaFoi.tsx`, sous la liste de l'étape Identité et repliée sous chaque foi du bloc « Ville ». Trois formes pesées : tout affiché en lignes (retenue, on compare en changeant de foi), en onglets, en fenêtre à part.
- **En jeu** : demander les coutumes d'une ville dit aussi qui l'on y prie et ce qu'on y enseigne ; le récit reçoit la même ligne, réservée au MJ.

**Mesuré sur Anteau** (24 fois, 400 ans) : 7 ko de plus au présent. Pour un monde d'avant ce ticket, 75 ko lus en plus à l'ouverture de l'assistant ; 24 fois sur 24 y ont les mêmes dieux que si l'histoire était rejouée.

**Choix maison**, à ajuster si besoin : douze formes de foi, vingt-quatre domaines, six dieux et quatre dogmes de mœurs au plus.

**Reste.**
- Un monde importé avant ce ticket n'a pas gardé les noms de dieux de sa carte : ils sont tirés dans la langue du peuple.
- Un tel monde ne dit ni la naissance de ses courants, ni ce qu'ils tiennent de leur mère ; ses pages « Ville » n'ont le détail qu'après une nouvelle histoire.
- La foi du personnage n'a pas encore d'effet propre à ses dogmes (une faute commise, un jeûne tenu).
- Pas essayé en vraie partie.
