# ☐ V4-423 — La table à MJ humain prend le même chemin, et le solo n'a plus qu'une porte · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La ligne de l'accueil (`CreateWorldForm.tsx`) crée une table sans monde généré ni histoire, et crée aussi un solo sans passer par ses réglages. Une fois le ticket fait, « Créer un monde » ouvre le chemin de V4-422 réglé sur la table, et l'accueil n'offre plus le solo par cette ligne.

**À faire.**
- Le chemin accepte `mode: campaign` et la façon de jouer (ADR 0103) ; les marches propres au solo sont sautées.
- Une table peut naître d'une carte générée ou importée, avec son histoire ; dire ce que cela ajoute en lignes (`docs/QUOTAS.md`).
- L'import d'un monde exporté reste où il est.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [ ] Une table créée sur un monde vierge est identique à celle d'aujourd'hui (test).
- [ ] Le solo ne se crée plus que par le chemin.

**Dépend de.** V4-422.

**Ce qui a été fait** (à remplir à la clôture).
