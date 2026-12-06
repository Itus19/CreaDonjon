# ☑ V3.2-55 — En jeu, le rail devient le rail de jeu · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 27 novembre ; reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Sur `/joueur/solo` (ordinateur), `PlayerShell` remplace ses destinations par : Quitter (vers Personnage), puis un emplacement que la page remplit par un portail (Quêtes, Changements, Wiki, Règles, Notes, puis les présents), puis Réglages (apparence), l'atelier pour qui administre, et la dalle du dé. Chat et Prochaine session disparaissent en jeu.
- Les présents : six visages au plus, rangés par distance (au contact, proche, loin), esquisses en pointillés, puis « +x » qui ouvre la liste groupée dans le volet. Rail déplié : nom et attitude perçue à côté de chaque visage.
- Le repli du rail (204 ↔ 64 px) et son animation restent ceux de `Rail.tsx`.
- `/mj/distance` et `/joueur/distance` ne changent pas (ADR 0103).

**Critères d'acceptation**
- [ ] Sur la page solo, le rail ne montre plus Chat ni Prochaine session ; Quitter ramène à Personnage.
- [ ] Huit présents : six visages puis « +2 ».
- [ ] Une page solo sans personnage garde un rail avec Quitter.

**Fait.** `PlayerShell` laisse, sur `/joueur/solo`, une ligne Quitter et un emplacement ; `RailJeu.tsx` le remplit par un portail (`FournisseurRail` repose l'état replié, qu'un portail ne traverse pas). `rondsDuRail` (`lib/ui/railJeu.ts`, testé) range et coupe les visages. Les entrées et les visages ouvrent le volet par `basculerVolet` de `SoloShell`. Huit présents : six visages et « +2 » (test).
