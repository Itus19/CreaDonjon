# 0234 — Qui joue sur la base du poste : l'identité en ligne, sans mot de passe

**Date :** 2027-01-01
**Statut :** acceptée (V5-76). Complète les ADR 0187 et 0232.

## Contexte

Les comptes vivent en ligne. Sans Internet, aucune session ne s'ouvre, et le moteur ne peut pas faire signer une réaction par le portail.

## Options

- **GoTrue, le service de comptes de Supabase** : 41 Mo, une ligne à retirer pour Windows, et un second mot de passe à retenir.
- **Un service à nous**, réduit à ce que le client de l'app demande.

## Décision

Un service à nous, dans l'aiguilleur (`poste/src/noyau/comptes.ts`). Il ouvre, renouvelle et lit une session ; tout le reste répond « cela se fait en ligne ».

- **Le même identifiant de compte qu'en ligne** : une partie qui passe d'une base à l'autre reste à la même personne.
- **Une session s'ouvre avec la clé des comptes**, que seul le serveur de l'app reçoit. La page ne la voit pas. Aucun mot de passe n'est gardé ni demandé.
- **Trois clés tirées du secret de la machine** : les sessions, les comptes, le moteur. En connaître une n'apprend pas les autres.
- **Le moteur signe sur place** pour une session émise par la machine, et demande au portail dans tous les autres cas.

## Conséquences

- Hors ligne, c'est la session Windows qui protège les parties. Une personne assise devant l'ordinateur ouvert joue sous le nom de la dernière personne connectée. C'est déjà vrai de l'app en ligne, dont la session reste ouverte.
- Une session de la machine n'ouvre rien en ligne : elle est signée par une clé que la base en ligne ne connaît pas. L'inverse est vrai aussi.
- Une session ne se révoque pas à distance. Changer le secret de la machine les ferme toutes.
