# ☑ V5-53 — Étudier un générateur d'images léger : ce que ça demande, ce que ça rend, trois propositions · `S` · sans modèle IA · Modèle conseillé : Fable

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`.

**Objectif.** L'auteur demande ce que coûterait un générateur d'images dans l'app, léger et au style cohérent. Une fois le ticket fait, il a des images d'essai, des temps mesurés et des propositions à choisir.

**À faire.**
- Chercher les modèles d'images légers d'aujourd'hui et leurs moteurs d'exécution.
- En essayer sur une machine sans carte graphique : temps, mémoire, rendu, tenue du style.
- Dire les contraintes du projet et proposer des chemins, avec leurs tickets.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Des images d'essai et des temps mesurés, avec la machine et la méthode.
- [x] Des propositions comparées et une recommandation.
- [x] Les tickets de la suite au backlog.

**Dépend de.** Rien.

**Ce qui a été fait.** 30 décembre 2026. Étude `docs/audit/2026-12-30-generateur-d-images.md` ; thème des images (alors thème 16 du V4) et tickets V5-54 à V5-61 (anciens V4-366 à 373). Cinq modèles essayés sur 4 cœurs et 15 Go sans carte graphique, avec OpenVINO GenAI et stable-diffusion.cpp ; planches et mesures dans les fichiers du projet (`generateur-d-images/`). Non mesuré : la Surface, sa puce Iris Xe, la mémoire avec LM Studio chargé, les modèles de 4 à 6 milliards de paramètres (V5-54).
