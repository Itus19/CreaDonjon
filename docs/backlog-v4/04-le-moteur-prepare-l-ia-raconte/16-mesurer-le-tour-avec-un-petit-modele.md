# ☐ V4-16 — Mesurer ce que pèse un tour pour un petit modèle, sur la Surface · `M` · **avec modèle IA** · Modèle conseillé : Sonnet

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La relecture V4-15 estime qu'un tour envoie 8 000 à 12 000 jetons au modèle, et qu'un modèle de 4 milliards de paramètres lit 20 à 40 jetons par seconde sur la Surface. Ce sont des estimations. Une fois le ticket fait, on a les vrais chiffres, et un banc qu'on rejoue après chaque ticket du thème.

**À faire.**
- Sous `CREADONJON_MESURE=1` (V3.2-246), relever pour l'appel du récit et celui du classement : la taille en caractères et en jetons de chaque partie (consigne système, schéma de sortie, chaque section du contexte), les jetons lus depuis le cache, le temps avant le premier jeton, le temps total. Ce relevé ne porte que des tailles, jamais le texte d'une partie.
- Sur la Surface (session à distance, avec l'accord de l'auteur), sous `next start` (V4-3) : jouer les cinq tours types de `docs/historique/cablage-mesures.md` §8 avec trois modèles de 3 à 4 milliards de paramètres, non censurés, en Q4, à 4 096 et 8 192 de contexte, réflexion éteinte. Noter la mémoire de chaque processus.
- Les candidats se choisissent le jour de l'essai (les modèles changent vite) ; au moins un qui écrit bien le français. Juger aussi la langue : dix récits lus par l'auteur.
- Compte rendu dans `docs/historique/cablage-mesures.md` (§9) et dans ce ticket. Aucun changement de comportement.

**Sous-tâches Haiku** : mettre les mesures en tableau.

**Critères d'acceptation**
- [ ] Le tableau des tailles par section, pour un tour réel.
- [ ] Pour chaque modèle et chaque contexte : jetons lus et écrits par seconde, mémoire, durée d'un tour.
- [ ] Une recommandation de modèle et de réglages de LM Studio, reportée dans `docs/LANCER-EN-LOCAL.md`.
- [ ] Le budget de l'ADR 0148 (600 et 900 jetons) confirmé ou corrigé d'après les mesures.

**Dépend de.** V4-3.

**Ce qui a été fait** (à remplir à la clôture).
