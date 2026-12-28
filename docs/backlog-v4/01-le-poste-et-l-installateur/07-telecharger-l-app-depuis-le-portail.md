# ☑ V4-7 — Télécharger l'app depuis le portail · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-256

**Objectif.** Une fois le ticket fait, une personne qui mène une table trouve sur le site un bouton qui télécharge la dernière version de l'app à installer.

**À faire.**
- **Des esquisses d'abord**, et le choix de l'auteur avant de coder : où vit ce bouton (page Compte, accueil des MJ), et qui le voit.
- Le lien pointe vers la dernière version publiée sur GitHub (V4-6) ; le portail n'héberge pas le fichier. Afficher le numéro de version et sa date.
- Libellés dans `messages/`, écriture inclusive ; chercher les éléments au catalogue.

**Sous-tâches Haiku** : planche du catalogue, libellés.

**Critères d'acceptation**
- [x] Le bouton télécharge l'installateur de la dernière version.
- [x] Une personne qui joue sans mener de table ne le voit pas, si c'est le choix retenu aux esquisses.

**Dépend de.** V4-6.

**Ce qui a été fait** (27 décembre 2026 ; aucune migration).
- **Esquisse retenue : A**, une section « L'app sur ton ordinateur » de la page Compte, juste après « Mon fournisseur d'IA », parce que les deux servent la même personne : celle qui fait tourner une IA chez elle. Écartées : B, une carte sur l'accueil (elle prendrait la place des mondes à chaque visite, pour un geste qu'on fait une fois) ; C, une ligne dans les outils du MJ (qui joue en solo ne la trouverait pas).
- **Qui la voit** : qui mène une table ou joue en solo. Ni une personne qui joue seulement à la table d'une autre, ni l'app déjà installée, qui se met à jour seule.
- **D'où vient la version** : `src/server/services/versionPubliee.ts` demande la dernière version à GitHub, une fois par heure au plus pour tout le portail (1,5 s au plus, réponse validée par Zod). Seule une adresse de fichier de ce dépôt est acceptée. Sans version publiée, ou si GitHub ne répond pas, la section n'apparaît pas.

**Comment c'est vérifié.** Tests du noyau et des sections ; à l'écran avec une version fictive : « Testeur MJ » voit le bouton (ordinateur et 390 px), « Testeur B » ne le voit pas. La section paraîtra pour de vrai à la première version publiée (`docs/PUBLIER-UNE-VERSION.md`).
