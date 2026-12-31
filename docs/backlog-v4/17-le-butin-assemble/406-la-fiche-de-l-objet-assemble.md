# ☑ V4-406 — La carte de butin au sac, la fiche en strates sur la page · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, un objet assemblé se lit d'un coup d'œil au sac et se compare à celui qu'on porte, et sa page montre d'où vient chaque chiffre.

**À faire.**
- Esquisses dans les fichiers du projet (`butin-procedural/esquisses.html`) : B (carte de butin : nom à la couleur de la rareté, chiffres en gros, une ligne par propriété, prérequis, provenance) au sac, au butin trouvé et à l'étal, avec deux cartes côte à côte pour comparer ; A (une ligne par strate, jauge de capacité, prérequis comparés au personnage) sur la page ; la frise de C comme section « Son histoire » des objets nommés.
- Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9) : carte d'effet de la fiche d'objet (V4-59), tableau soigné. Jamais d'émoji. La couleur ne porte jamais seule la rareté : le mot est écrit.
- Une propriété non reconnue arrive du serveur comme « inconnue », sans rien d'autre (règle 5).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [x] La hachette et l'objet complexe des esquisses s'affichent, au sac et sur leur page.
- [x] Une propriété non reconnue n'est dans aucune réponse du serveur (test).
- [x] Les planches du catalogue sont à jour.

**Dépend de.** V4-401, V4-402 ; V4-405 pour le nom.

**Ce qui a été fait** (31 décembre 2026, sans migration).
- `src/core/butin/vue.ts` (pur, testé) : la vue d'une ligne assemblée (matière, bonus de facture, chiffres propres, traits, magie, éveils, défauts, rareté, capacité, valeur, provenance) et l'objet porté à lui comparer. `lib/ui/carteDeButin.ts` : les mots.
- `components/blocks/CarteDeButin.tsx` : la carte (B), la fiche en strates (A) et `NomDeButin`, posé au sac de la table et au sac étroit du solo. Le nom prend la couleur de la rareté (jetons `--rarity-*`, une valeur par mode) et ouvre la carte, à côté de celle de l'objet porté. Le mot de la rareté est toujours écrit.
- Au passage : le sac du solo nommait un objet assemblé par sa base seule (« Épée longue ») ; il dit maintenant son nom entier. Le prix de la ligne compte aussi la magie reconnue.
- Règle 5 : tant qu'un objet reste à reconnaître, le serveur retire ses propriétés inconnues, son nom, sa provenance et sa graine (test) ; la carte dit « quelque chose reste à reconnaître » et « au moins peu commun ». Le MJ d'une table, qui reçoit la recette entière, la voit entière.
- La fiche en strates s'ouvre depuis la carte. La page de wiki d'un objet nommé et la frise « Son histoire » naissent avec les hauts faits (V4-410), l'étal avec V4-409 : les deux reprennent ces composants. Les prérequis de compétence attendent les règles sans classes (V5) ; aujourd'hui, la Force d'une armure et l'harmonisation.
