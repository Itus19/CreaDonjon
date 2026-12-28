# 0188 — L'installateur : une fenêtre Electron, le serveur de l'app dedans, aucune migration

**Date :** 2026-12-27
**Statut :** acceptée (V4-5). Suit l'ADR 0142 (Electron, choisi par l'auteur) et l'ADR 0187 (le poste n'a aucun secret). Les choix ci-dessous sont ceux du fil, sous l'autonomie donnée le 27 décembre ; l'auteur peut les reprendre.

## Contexte

Un seul fichier doit installer l'app sur un Windows nu, sans Git ni Node, et ouvrir le jeu dans sa fenêtre. L'ADR 0142 laissait trois points : l'outil d'empaquetage, la protection de `cle-machine`, et comment savoir que la base en ligne est plus ancienne que l'app.

## Options

- **L'empaquetage.** electron-builder (MIT) : un installateur NSIS par personne, et la même famille d'outils pour les mises à jour de V4-6. Electron Forge (MIT) : son installateur Windows, Squirrel, est peu entretenu. À la main : écrire un script NSIS, réécrire l'en-tête de l'exécutable et refaire la mise à jour nous-mêmes.
- **L'âge de la base.** A, une fonction SQL qui rend le numéro de la dernière migration : une migration de plus, et un registre que l'application à la main laisse souvent en retard. B, demander à la base des **témoins** : les dernières tables et colonnes que les migrations créent.
- **`cle-machine`.** Un fichier en clair (l'existant), ou le coffre de Windows (DPAPI, par `safeStorage` d'Electron).

## Décision

1. **electron-builder**, dans `poste/`, avec son propre `package.json` : 280 paquets de construction, aucun livré dans l'app, aucun installé par Vercel.
2. **Le serveur de l'app tourne tel quel** dans un processus fils d'Electron, depuis la sortie autonome de Next (`output: "standalone"`, demandée par `CONSTRUIRE_LE_POSTE=1` seulement). Il n'hérite pas de l'environnement de l'ordinateur : il reçoit une liste fermée.
3. **Le port se garde d'une fois sur l'autre** quand il est libre : les préférences d'écran sont rangées par adresse, port compris.
4. **Les témoins (B)** : huit questions sans ligne au démarrage, relevées dans `supabase/migrations/` à la construction. Aucune migration.
5. **`cle-machine` est confiée à Windows.** Le processus principal l'ouvre et la passe au serveur (`POSTE_CLE_MACHINE`) ; l'ancien fichier en clair est repris puis effacé.
6. **L'adresse de la base et sa clé publique sont dans le dépôt** (`poste/base-en-ligne.json`). Tout visiteur du portail les reçoit déjà ; la construction refuse une clé qui ne serait pas la publique.

## Conséquences

- Une migration qui ne change qu'une fonction ou une règle d'accès ne laisse pas de témoin : l'app ne la voit pas manquer.
- Un mot de passe Windows réinitialisé par une autre personne, ou un dossier copié sur un autre ordinateur, rend les clés d'IA illisibles : on les retape dans la page Compte.
- Désinstaller laisse `%APPDATA%\CreaDonjon` (clés, réglages, journal).
- L'exécutable n'est pas signé : Windows avertit à l'installation (ADR 0142).
