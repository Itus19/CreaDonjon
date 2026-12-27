# 0187 — Le poste n'a aucun secret : clés d'IA sur la machine, signatures demandées au portail

**Date :** 2026-12-27
**Statut :** acceptée (V4-4 ; les deux choix ci-dessous sont de l'auteur). Précise l'ADR 0142, points 2 et 3, et l'ADR 0041.

## Contexte

L'app installée (le « poste ») est la même app que le portail, mais elle vit sur l'ordinateur de qui mène ou joue en solo : tout ce qu'elle contient est lisible. Elle ne peut donc porter ni `SUPABASE_SERVICE_ROLE_KEY`, ni `AI_SECRETS_KEY`, ni `ENGINE_SIGNING_KEY`. L'inventaire du code a corrigé la spec sur un point : le solo et la table menée ont bien besoin de signatures, dès qu'une réaction peut interrompre un jet.

## Options

**Les clés d'IA d'un poste.** A, un fichier chiffré avec une clé propre à la machine (retenu). B, seulement le coffre de Windows : rien ne marcherait avant l'installateur, ni ailleurs que sous Windows.

**Les signatures du moteur.** A, le portail signe à la demande (retenu, sans migration). B, une migration qui laisse la personne qui mène écrire sans signature : sept fonctions de la base à rouvrir.

## Décision

1. `MODE_POSTE=1` et `POSTE_PORTAIL_URL` (serveur seulement, ignorées sur Vercel) font d'une app un poste. `lib/poste/mode.ts` est le seul endroit qui le sait.
2. La clé service-role n'a plus qu'un lecteur, `lib/supabase/cleService.ts`, qui refuse sur un poste même si la variable est posée. Partage, invitations, comptes et mots de passe se font sur le portail : `proxy.ts` y renvoie les pages, et répond 409 avec une phrase aux gestes.
3. Une clé d'IA saisie sur un poste ne va jamais en base. Elle rejoint `cles-ia.json`, chiffré avec `cle-machine`, tous deux dans le dossier de la personne (`src/server/ai/clesDuPoste.ts`). Une clé posée sur le portail est à retaper.
4. `POST /api/moteur/signature` (portail) signe une demande dont le corps passe le schéma fermé de son genre, et seulement pour une personne qui **administre le monde** de la partie. Le poste s'y présente avec le jeton de session de la personne.
5. Les jetons qu'un serveur se signe à lui-même (dégâts, placement, réserve) prennent, sur un poste, une clé jetable tirée au démarrage.

## Conséquences

- Aucune protection ne repose sur le poste. Qui possède un poste peut le modifier : il obtient les signatures de ses propres mondes, où il peut déjà tout écrire, et rien ailleurs.
- Une réaction demande le portail : s'il ne répond pas, l'action échoue avec une phrase. Un tour ordinaire n'en dépend pas.
- `cles-ia.json` copié seul est illisible. Copié avec `cle-machine`, il s'ouvre : une personne ou un programme qui a la main sur la session de l'ordinateur lit les clés. V4-5 pourra confier `cle-machine` à Windows.
- Une joueuse à la table d'une autre personne joue sur le portail ; le poste l'y renvoie.
