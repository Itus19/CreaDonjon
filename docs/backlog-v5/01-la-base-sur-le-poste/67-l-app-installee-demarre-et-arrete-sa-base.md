# ☐ V5-67 — L'app installée démarre, surveille et arrête sa base · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les pièces de V5-66 ne font rien seules. Une fois le ticket fait, l'app installée sait créer une base sur la machine, la démarrer, la relancer si elle tombe et l'arrêter en fermant. Elle reste **éteinte** jusqu'à V5-72 : personne ne lit encore cette base.

**À faire.**
- Un module de `poste/` sans dépendance nouvelle : créer la base, démarrer Postgres et PostgREST, l'aiguilleur qui leur donne une seule adresse, l'arrêt.
- Tout n'écoute que la machine ; l'aiguilleur refuse une page web étrangère.
- Un secret tiré sur la machine, gardé par Windows comme la clé de V4-5 ; sa perte ne fait pas perdre les parties.
- Après une coupure de courant ou un arrêt forcé : rien ne reste en mémoire, rien ne bloque une mise à jour, la base se répare.
- Les rôles et les schémas que les migrations attendent (`auth`, `storage`, `extensions`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sous Windows : base créée, lue par l'aiguilleur, fermée, rouverte avec ses données.
- [ ] Postgres tué en pleine marche : la base revient seule.
- [ ] Fermeture : aucun processus après 5 s.
- [ ] Sans l'interrupteur, l'app démarre comme avant.

**Dépend de.** V5-66.

**Ce qui a été fait** (à remplir à la clôture).
