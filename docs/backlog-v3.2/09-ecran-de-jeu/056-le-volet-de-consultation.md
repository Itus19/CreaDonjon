# ☑ V3.2-56 — Le volet de consultation · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- La colonne gauche de `SoloShell` devient un volet de 380 px, fermé à 0 px, animé en 320 ms (deux bornes `minmax()` de même forme, piège noté dans le code). Fermé, le fil prend toute la largeur.
- Le volet montre l'entrée choisie dans le rail, sans onglets : un titre, un bouton de fermeture. Un second clic sur l'entrée active le ferme. Il reste ouvert pendant les tours.
- L'ancienne bande du Monde replié n'existe plus sur la page solo (le rail porte les présents).

**Critères d'acceptation**
- [ ] Clic sur Quêtes : le volet s'ouvre sur les quêtes ; second clic : il se ferme et le fil s'élargit.
- [ ] Le choix ouvert/fermé survit à un rechargement (même clé `localStorage` que l'ancien pli du Monde) ; l'entrée, elle, repart sur Wiki.

**Fait.** `SoloShell` : quand la page passe `railJeu` et que l'emplacement existe, colonne gauche `minmax(380px,380px)` ↔ `minmax(0px,0px)` en 320 ms, contenu à largeur fixe (`inert` une fois fermé), barre de titre et ×. `ColonneMonde` perd ses onglets (`voletDeJeu` dans le contexte). Le MJ à distance, sans emplacement, ne change pas.
