# 0235 — Les fichiers du poste dans un dossier, sous les droits de la base

**Date :** 2027-01-01
**Statut :** acceptée (V5-69). Complète les ADR 0017 et 0232.

## Contexte

En ligne, les images vivent dans le stockage de Supabase, derrière `src/server/services/storage.ts`. Le ticket demandait un second adaptateur dans l'app.

## Options

- **Un adaptateur de plus dans l'app**, qui écrit sur le disque et refait les contrôles de droits en TypeScript.
- **Un service de fichiers dans l'aiguilleur**, qui répond comme le stockage de Supabase aux gestes que l'app emploie.

## Décision

Le service dans l'aiguilleur. L'app ne change pas d'une ligne, et les droits ne s'écrivent pas une seconde fois : chaque geste passe d'abord par `storage.objects`, avec la session de la personne et les politiques des migrations. Le disque suit si la base a dit oui.

- Gestes servis : déposer, lire, signer une adresse, copier, retirer. Le reste répond 501.
- Un nom de fichier est contrôlé avant de devenir un chemin : ni `..`, ni lecteur, ni nom réservé par Windows.
- Une adresse signée ouvre un fichier, un court moment, avec une clé propre à cet usage.
- PostgREST sert donc aussi le schéma `storage` sur la machine. Ses tables ont les mêmes politiques ; celle des compartiments n'en a aucune, et reste fermée.

## Conséquences

- Copier le dossier `base` copie les parties **et** leurs images.
- Les copies faites avant une mise à niveau (ADR 0233) n'emportent pas les images : une migration ne les touche pas.
- Une coupure au mauvais moment laisse au pire un fichier sans ligne, comme en ligne.
