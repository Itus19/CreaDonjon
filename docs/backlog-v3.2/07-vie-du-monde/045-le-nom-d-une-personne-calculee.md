# ☑ V3.2-45 — Le nom d'une personne calculée, au premier contact · `S` · sans modèle IA — **fait le 26 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.** Décision de l'auteur (26 novembre 2026).

- Une personne calculée n'a qu'un libellé (« aubergiste, d'âge mûr ») tant qu'on n'a pas interagi avec elle (V3.2-31).
- Quand elle s'ancre (`promoteSketch` : elle parle trois fois, le joueur la nomme, « garder cette fiche »), son nom officiel est tiré au générateur PNJ et gardé sur sa page.
- Tant que le personnage joué ne connaît pas ce nom, sa page et la narration l'appellent par le libellé : même mécanisme que pour les PNJ à table (nom officiel, et nom connu du joueur dans le journal du PNJ ou `known_as`).

**Critères d'acceptation**
- [x] Parler trois fois à « aubergiste, d'âge mûr » crée sa page sous un nom tiré ; le volet et la narration disent toujours « aubergiste, d'âge mûr ». (Tests du câblage ; à rejouer.)
- [x] Quand le personnage apprend le nom, il remplace le libellé partout pour ce joueur.

**Réalisé** : à l'ancrage d'une esquisse `calc-<graine>` (`promoteSketch`), la fiche prend le libellé comme nom pour la table et le nom tiré au générateur PNJ part dans `entity_true_names` (ADR 0105), si la personne qui joue est MJ du monde. Une personne du personnel reçoit un lien `works_at` avec sa graine (`relations.metadata`) ; dans la scène, `life.workers` la garde avec sa graine : elle reprend exactement sa place et son esquisse ne revient jamais (`attachedPeople`, `ancrerPersonneCalculee`). La narration reçoit le vrai nom en secret du MJ (ADR 0117), avec la consigne de ne l'écrire que si le PNJ se présente ; quand une narration l'écrit (nom entier, tête avant la virgule ou prénom de trois lettres et plus, `nomsDitsDans`), le moteur vide le nom pour la table (`revelerNomsDits` → `setTableName`), liens renommés compris.

**Écart** : un habitué ancré n'a pas de lien durable vers le lieu (pas de relation « fréquente ») ; il garde sa place tant que la scène reste dans ce lieu. À revoir avec V3.2-37 (l'archétype sur la fiche).
