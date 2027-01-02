# Lancer CreaDonjon sur ton ordinateur (Windows)

L'app en ligne (Vercel) ne peut pas joindre LM Studio sur ton PC. Pour jouer avec l'IA locale, l'app doit tourner sur ta machine. Deux façons : **l'app installée**, pour jouer, et **le script du dépôt**, pour travailler sur le code.

## L'app installée (V4-5)

Ni Git, ni Node, ni fichier de réglages.

1. Lance `CreaDonjon-Installation-….exe`. Windows prévient que l'éditeur est inconnu (l'app n'est pas signée, un certificat est payant) : « Informations complémentaires », puis « Exécuter quand même ».
2. L'app s'installe pour toi seul·e, sans droit d'administration, pose une icône sur le Bureau et s'ouvre. Connecte-toi avec ton compte habituel.
3. Dans la page Compte, déclare LM Studio : `http://127.0.0.1:1234/v1` (ou 1235), sans clé.

**La table en ligne et cette machine** : en bas du menu, l'app dit de quel côté tu es, et mène de l'autre. Tes tables restent en ligne. Une partie solo commencée en ligne se copie ici par son onglet « Sauvegarde », « Descendre sur cette machine ». « Jouer en solo sur cette machine » crée une partie qui vit sur ton ordinateur et se joue sans Internet, avec tes règles une fois copiées (Compte, « Mes règles de la table ») ; la première fois, passe par la table pour dire qui tu es. Sans connexion, l'app s'ouvre directement de ce côté. Si la base de la machine pose problème, `POSTE_BASE=0` dans l'environnement de Windows la laisse éteinte.

**La même partie des deux côtés** : à l'ouverture, toutes les vingt minutes et à la fermeture, la version la plus récente d'une partie de cette machine remplace l'autre, en ligne ou ici. Si les deux ont avancé, l'accueil de la machine te demande laquelle garder. Les trois dernières versions remplacées restent dans l'onglet « Sauvegarde ». `POSTE_SYNCHRO=0` dans l'environnement de Windows éteint cet échange.

Fermer la fenêtre arrête tout, après vingt secondes au plus d'échange. Les comptes, les invitations et les partages s'ouvrent dans ton navigateur, sur le site.

**Les mises à jour** : l'app les propose après s'être ouverte, les télécharge pendant que tu joues, et les installe quand tu redémarres ou fermes. Publier une version : [`PUBLIER-UNE-VERSION.md`](PUBLIER-UNE-VERSION.md).

**Ce qui vit sur ta machine**, dans `%APPDATA%\CreaDonjon` : ta session, tes parties de cette machine (dossier `base`), les versions remplacées (`versions-remplacees`), tes clés d'IA (chiffrées, protégées par ta session Windows), et `journal.log`, qui dit les étapes du démarrage, les pannes et la mémoire occupée. Désinstaller l'app laisse ce dossier.

**Construire l'installateur** : `npm ci`, puis dans `poste/`, `npm ci` et `npm run construire` (cinq minutes). Il sort dans `poste/sortie/`. `npm run essayer` l'installe et vérifie qu'il s'ouvre et se ferme proprement. GitHub fait les deux sur une machine Windows à chaque PR qui touche `poste/`, et garde l'installateur deux semaines (onglet « Actions », « Installateur »). Pour essayer la fenêtre sans installer : `npm run essai`, puis `npx electron .`.

## Le script du dépôt

`scripts/windows/lancer-en-local.bat` lance l'app en mode développement.

### Utilisation

1. Copie `lancer-en-local.bat` où tu veux (le Bureau, par exemple). Il peut aussi rester dans `scripts\windows` du dépôt.
2. Double-clique dessus.
3. Le script, dans l'ordre : vérifie que Git et Node sont installés ; télécharge le dépôt dans `C:\Users\<toi>\CreaDonjon` la première fois, ou le met à jour (`git pull` sur `master`) ; lance `npm install` seulement si `package-lock.json` a changé ; vérifie `.env.local` ; vérifie que LM Studio répond ; démarre `npm run dev` et ouvre http://localhost:3000.
4. Pour arrêter l'app, ferme la fenêtre noire.

### Ce qui peut t'arrêter

- **Git ou Node absents** : le script donne le lien de téléchargement (git-scm.com, nodejs.org).
- **Modifications locales** : la mise à jour est annulée pour ne rien écraser.
- **`.env.local` manquant** : il est créé depuis `.env.example` et s'ouvre dans le Bloc-notes. Renseigne `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`, laisse `AI_SECRETS_KEY` vide (ne mets jamais une valeur différente de celle de Vercel), puis relance. Ce fichier n'est jamais commité.
- **LM Studio muet** : simple avertissement. Démarre le serveur (onglet Développeur, port 1234 ou 1235) et charge le modèle avec un contexte de 32768.

### Réglage de l'IA

Dans la page Compte de l'app locale, l'adresse du fournisseur doit finir par `/v1`, par exemple `http://127.0.0.1:1234/v1`. Sous `npm run dev`, les adresses privées sont toujours acceptées ; c'est le mode que lance le script.

### Jouer en mode production (plus léger)

Le mode développement prend environ 1,4 Go de mémoire pour Node, contre 0,3 Go en production, et peut mettre jusqu'à une minute à ouvrir chaque page la première fois. En production, l'app refuse par défaut toute adresse privée de fournisseur d'IA, donc LM Studio. Pour l'accepter sur ta machine :

1. Ajoute à `.env.local` la ligne `AI_ALLOW_PRIVATE_ADDRESSES=1`. La valeur doit être exactement `1`.
2. Dans une invite de commandes, dans le dossier du dépôt : `npm run build` (quelques minutes, à refaire après chaque mise à jour), puis `npm run start`.
3. Ouvre http://localhost:3000.

Ne pose **jamais** cette variable sur Vercel ni sur un serveur hébergé : elle laisserait le serveur appeler son propre réseau privé sur ordre de n'importe quel compte (`docs/SECURITE.md` §4). L'app l'ignore d'ailleurs quand elle tourne sur Vercel. L'app installée pose ce réglage elle-même.

## Remplir une base locale neuve (V5-3)

Pour jouer ou lancer le banc de partie contre une base **locale**, avec ses adresses et ses clés dans `.env.local` (jamais celles de la base en ligne). Dans cet ordre :

1. Les migrations : `supabase db reset` (il vide la base locale).
2. Les règles du SRD : `npm run ingest:srd`.
3. Les fiches écrites à part, que l'import ne crée pas : le budget de rencontre, puis le commerce et la monnaie, puis le train de vie.
   ```bash
   npx tsx --env-file=.env.local scripts/write-encounter-budget-2024.ts --write
   npx tsx --env-file=.env.local scripts/write-commerce-2024.ts --write
   npx tsx --env-file=.env.local scripts/write-lifestyle-expenses-2024.ts --write
   ```

4. Le français (V5-75) : les traductions des règles officielles, de `data/srd/traductions-fr.json`. Une seconde.
   ```bash
   npx tsx --env-file=.env.local scripts/traductions-officielles.ts poser
   ```

Les étapes 2 à 4 se relancent sans rien doubler. « Poser » remplace les traductions en place, et refuse donc toute base qui n'est pas sur cette machine. Après avoir retouché des traductions en ligne, `traductions-officielles.ts exporter` refait le fichier (des lectures seulement).
