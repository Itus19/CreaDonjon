# ☐ V4-367 — Concevoir les images du monde : le moteur d'exécution, la charte d'image, où vivent les fichiers · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [16-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §3 à §6.

**Objectif.** Trois moteurs d'exécution, trois propositions d'usage et plusieurs endroits où ranger les fichiers sont possibles. Une fois le ticket fait, un ADR tranche et une spec donne leurs contrats aux tickets de code.

**À faire.**
- ADR : le moteur d'exécution (OpenVINO Model Server, OpenVINO GenAI lancé par l'app, ou stable-diffusion.cpp), d'après V4-366 ; la dépendance dite comme le veut `docs/SECURITE.md` §6 (licence, taille, pourquoi pas à la main).
- Spec `specs/images-du-monde.md` : la charte d'image d'un monde (modèle, phrase de style, cadrages, graine, mots écartés) et où elle se règle ; le contrat de la consigne (V4-368) et du fournisseur (V4-369) ; les crans (aucune image, bibliothèque, images générées).
- Où vivent les fichiers : `assets` et le stockage en ligne pour le wiki de la table, le disque du poste pour une partie solo ; ce que chaque choix consomme (`docs/QUOTAS.md`).
- Les contenus matures : ce que la consigne écarte selon les réglages de la partie.
- Vérifier si un changement de schéma est nécessaire ; s'il l'est, s'arrêter et le dire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un ADR accepté par l'auteur.
- [ ] Une spec que V4-368 à V4-373 citent par section.

**Dépend de.** V4-366, et le choix de l'auteur entre les propositions A, B et C.

**Ce qui a été fait** (à remplir à la clôture).
