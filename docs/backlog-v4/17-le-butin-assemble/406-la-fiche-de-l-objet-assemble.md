# ☐ V4-406 — La carte de butin au sac, la fiche en strates sur la page · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, un objet assemblé se lit d'un coup d'œil au sac et se compare à celui qu'on porte, et sa page montre d'où vient chaque chiffre.

**À faire.**
- Esquisses dans les fichiers du projet (`butin-procedural/esquisses.html`) : B (carte de butin : nom à la couleur de la rareté, chiffres en gros, une ligne par propriété, prérequis, provenance) au sac, au butin trouvé et à l'étal, avec deux cartes côte à côte pour comparer ; A (une ligne par strate, jauge de capacité, prérequis comparés au personnage) sur la page ; la frise de C comme section « Son histoire » des objets nommés.
- Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9) : carte d'effet de la fiche d'objet (V4-59), tableau soigné. Jamais d'émoji. La couleur ne porte jamais seule la rareté : le mot est écrit.
- Une propriété non reconnue arrive du serveur comme « inconnue », sans rien d'autre (règle 5).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] La hachette et l'objet complexe des esquisses s'affichent, au sac et sur leur page.
- [ ] Une propriété non reconnue n'est dans aucune réponse du serveur (test).
- [ ] Les planches du catalogue sont à jour.

**Dépend de.** V4-401, V4-402 ; V4-405 pour le nom.

**Ce qui a été fait** (à remplir à la clôture).
