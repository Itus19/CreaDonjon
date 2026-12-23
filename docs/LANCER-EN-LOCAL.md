# Lancer CreaDonjon en local (Windows)

L'app en ligne (Vercel) ne peut pas joindre LM Studio sur ton PC. Pour jouer avec l'IA locale, il faut lancer l'app sur ta machine : c'est ce que fait `scripts/windows/lancer-en-local.bat`.

## Utilisation

1. Copie `lancer-en-local.bat` où tu veux (le Bureau, par exemple). Il peut aussi rester dans `scripts\windows` du dépôt.
2. Double-clique dessus.
3. Le script, dans l'ordre : vérifie que Git et Node sont installés ; télécharge le dépôt dans `C:\Users\<toi>\CreaDonjon` la première fois, ou le met à jour (`git pull` sur `master`) ; lance `npm install` seulement si `package-lock.json` a changé ; vérifie `.env.local` ; vérifie que LM Studio répond ; démarre `npm run dev` et ouvre http://localhost:3000.
4. Pour arrêter l'app, ferme la fenêtre noire.

## Ce qui peut t'arrêter

- **Git ou Node absents** : le script donne le lien de téléchargement (git-scm.com, nodejs.org).
- **Modifications locales** : la mise à jour est annulée pour ne rien écraser.
- **`.env.local` manquant** : il est créé depuis `.env.example` et s'ouvre dans le Bloc-notes. Renseigne `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`, laisse `AI_SECRETS_KEY` vide (ne mets jamais une valeur différente de celle de Vercel), puis relance. Ce fichier n'est jamais commité.
- **LM Studio muet** : simple avertissement. Démarre le serveur (onglet Développeur, port 1234 ou 1235) et charge le modèle avec un contexte de 32768.

## Réglage de l'IA

Dans la page Compte de l'app locale, l'adresse du fournisseur doit finir par `/v1`, par exemple `http://127.0.0.1:1234/v1`. Sous `npm run dev`, les adresses privées sont toujours acceptées ; c'est le mode que lance le script.

## Jouer en mode production (plus léger)

Le mode développement prend environ 1,4 Go de mémoire pour Node, contre 0,3 Go en production, et peut mettre jusqu'à une minute à ouvrir chaque page la première fois. En production, l'app refuse par défaut toute adresse privée de fournisseur d'IA, donc LM Studio. Pour l'accepter sur ta machine :

1. Ajoute à `.env.local` la ligne `AI_ALLOW_PRIVATE_ADDRESSES=1`. La valeur doit être exactement `1`.
2. Dans une invite de commandes, dans le dossier du dépôt : `npm run build` (quelques minutes, à refaire après chaque mise à jour), puis `npm run start`.
3. Ouvre http://localhost:3000.

Ne pose **jamais** cette variable sur Vercel ni sur un serveur hébergé : elle laisserait le serveur appeler son propre réseau privé sur ordre de n'importe quel compte (`docs/SECURITE.md` §4). L'app l'ignore d'ailleurs quand elle tourne sur Vercel. L'installateur (V4-5) posera ce réglage lui-même.
