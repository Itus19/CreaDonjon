# 0142 — L'app s'installe sur le poste du MJ ; en ligne, la base et le portail des joueurs

**Date :** 2026-12-07
**Statut :** acceptée le 7 décembre 2026 pour la direction (choix de l'auteur : « la solution B pour préparer la solution C », fil « Préparer la sauvegarde de partie solo »). Le point 4 (la dépendance d'enrobage) est tranché le même jour : **Electron**, choisi par l'auteur. Suit les ADR 0140 et 0141, qu'elle ne modifie pas.

## Contexte

L'auteur veut que l'app tourne « dans sa majorité » sur son ordinateur, lancée par un exécutable qui vérifie les mises à jour, et que seuls restent en ligne la base de données et le portail des joueurs avec le wiki. Les joueurs restent dans leur navigateur. L'app doit pouvoir se télécharger depuis le portail, pour lui (changement d'ordinateur) et pour d'éventuels futurs MJ. Il veut aussi le hors ligne, mais accepte de l'obtenir en second.

Constats : le dépôt est public sur GitHub ; Vercel a atteint le 7 décembre sa limite de 100 déploiements par jour, à cause d'un aperçu par branche ; l'app en production refuse les adresses privées d'IA (V4-3) ; trois endroits du serveur utilisent la clé service-role (`publicShare`, `accountAuth`, `accountProvisioning`), et les clés de fournisseur d'IA sont chiffrées en base avec `AI_SECRETS_KEY`.

## Options

(A) Le hors ligne d'abord, par Docker, sur la seule machine de l'auteur (V4-10 à V4-12). (B) Un installateur complet d'abord, qui parle à la base en ligne. (C) Un installateur avec sa base embarquée, hors ligne pour tout le monde, d'emblée.

## Décision

(B), en préparant (C). (A) reste possible en parallèle pour l'auteur, sans rien contredire.

1. **Une seule base de code, deux façons de la faire tourner** : « le poste » (l'app installée chez un MJ) et « le portail » (la même app sur Vercel, pour les joueurs). Pas de second client, pas de moteur dupliqué (ADR 0140, point 1).
2. **Le poste ne contient aucun secret du serveur.** Il ne porte que l'adresse de la base et sa clé publique, celles que tout navigateur reçoit déjà ; la RLS reste la barrière. Ce qui exige la clé service-role (liens de partage, et ce que `accountAuth` et `accountProvisioning` en font) reste servi par le portail, ou est demandé au portail par le poste. Règles absolues 1 et 2 inchangées.
3. **Les clés de fournisseur d'IA d'un poste ne dépendent pas du secret du portail.** Un poste ne peut pas connaître `AI_SECRETS_KEY`. La façon de garder ces clés sur la machine se conçoit dans V4-4.
4. **L'enrobage : Electron** (licence MIT), choisi par l'auteur le 7 décembre, plutôt que Tauri (MIT et Apache 2.0). Un installateur complet doit embarquer Node pour le serveur de l'app : Electron l'a déjà, dans le langage du projet, avec un installateur et une mise à jour automatique éprouvés ; Tauri demanderait d'embarquer Node à part et du Rust, pour un écart de mémoire devenu faible. L'outil d'empaquetage et de mise à jour qui l'accompagne reste à nommer, avec sa licence et sa taille, par le ticket V4-5 avant de l'ajouter.
5. **Les mises à jour passent par GitHub** : chaque version publiée y dépose l'installateur ; le lanceur demande au démarrage s'il y a plus récent ; le portail n'affiche qu'un lien vers la dernière version. Le travail sur le code ne dépend pas de Vercel.
6. **Vercel ne déploie plus que la version publiée** : plus d'aperçu par branche.
7. **Vers (C)** : un essai court dit si les services de Supabase tournent sous Windows sans Docker, pour chiffrer la base embarquée avant de s'y engager. L'installateur, la mise à jour et la fenêtre de jeu resservent tels quels.

## Conséquences

- En (B), pas de hors ligne et le solo consomme encore la base en ligne ; les tickets du thème 23 (flux et quotas) gardent tout leur intérêt.
- Un exécutable non signé déclenche un avertissement de Windows à l'installation. Un certificat de signature est payant : pas maintenant.
- Les migrations de la base en ligne restent appliquées à la main par l'auteur ; un poste plus récent que la base doit le dire clairement au lieu d'échouer.
- Un futur MJ utilise la base en ligne de l'auteur avec son propre compte ; la RLS sépare déjà les mondes.
- Tickets : le backlog V4 (`docs/BACKLOG_V4.md`), V4-1 à V4-14.
