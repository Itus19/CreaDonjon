# ☑ V4-2 — Vercel ne déploie plus que la version publiée · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-257

**Objectif.** Le 7 décembre, Vercel a refusé tout déploiement pendant 24 heures : la limite gratuite de 100 par jour était atteinte, parce que chaque poussée de chaque branche déclenche un aperçu. Une fois le ticket fait, seul `master` se déploie.

**À faire.**
- Dans `vercel.json`, couper les déploiements des branches autres que `master` (`git.deploymentEnabled`), après avoir relu la documentation de Vercel du jour.
- Mettre à jour `docs/QUOTAS.md` (ligne « Déploiements ») et dire ce que l'on perd : plus d'adresse d'aperçu par demande de fusion ; la vérification se fait en local ou sur le poste.
- Ne pas toucher aux réglages du projet Vercel à la place de l'auteur : s'il faut un geste dans son tableau de bord, le lui décrire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une poussée sur une branche ne crée plus de déploiement (à confirmer sur la PR elle-même : aucune ligne Vercel dans ses vérifications).
- [x] Une fusion sur `master` déploie comme avant.

**Dépend de.** Rien. Peut se faire tout de suite.

**Ce qui a été fait** `vercel.json` : `git.deploymentEnabled` = `{"**": false, "master": true}`. `**` et non `*`, car les branches `claude/...` contiennent une barre oblique que `*` (minimatch) ne couvre pas ; une règle `true` l'emporte sur les `false`, donc `master` se déploie. `docs/QUOTAS.md` mis à jour. Aucun réglage du tableau de bord n'est nécessaire.
