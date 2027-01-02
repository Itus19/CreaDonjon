# ☑ V5-72 — La table en ligne, le solo sur la machine : deux bases dans une app · `L` · sans modèle IA · Modèle conseillé : Opus, lignes directrices : Fable

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'adresse de la base est aujourd'hui figée à la construction, une seule pour tout. Une fois le ticket fait, la même app lit la table en ligne et les parties solo de la machine, et la personne voit toujours de quel côté elle est.

**À faire.**
- Fable d'abord : où se décide la base d'une requête, ce que deviennent la session, les pages qui mêlent les deux, et ce que voit la personne. Un ADR.
- Aucune donnée d'une base n'entre dans l'autre par accident.
- Sans Internet, l'app s'ouvre sur les parties de la machine au lieu de s'arrêter.
- L'interrupteur de V5-67 s'allume ici.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une partie solo entière se joue câble débranché.
- [x] La table en ligne marche comme avant.
- [x] Un test échoue si une requête part vers la mauvaise base.

**Dépend de.** V5-69 à V5-71, V5-76.

**Ce qui a été fait** (2 janvier 2027, ADR 0238, `specs/deux-bases-une-app.md`, sans migration).
- **Deux adresses, un serveur.** `127.0.0.1:P` lit la table en ligne, `solo.localhost:P` la base de la machine ; l'hôte demandé décide (`lib/poste/cote.ts`), et un hôte inconnu est refusé. `lib/supabase/cote.ts` construit seul les clients du serveur : chacun garde son côté et refuse de parler à une autre base.
- **Rien ne se mêle.** Les mémoires de module sont rangées par côté ; un test échoue si une requête part vers la mauvaise base, si un fichier construit un client ailleurs, ou si une mémoire nouvelle n'est pas recensée (`lib/supabase/cote.test.ts`).
- **La porte.** `/auth/machine` puis `/auth/poste`, par un billet à usage unique : seule l'identité traverse. La session de la machine vit ensuite sans Internet.
- **Les écrans.** Le rail dit « Table en ligne » ou « Cette machine » et mène de l'autre. Sur la machine : les parties solo seulement, pas de déconnexion, d'invitation ni de partage.
- **L'app installée** ouvre sa base d'elle-même (`POSTE_BASE=0` l'éteint), et s'ouvre sur la machine quand la table ne répond pas. Une base qui ne s'ouvre pas laisse la table intacte.
- **Deux défauts trouvés à l'essai.** Le générateur de cartes s'arrêtait sur toute autre adresse que `127.0.0.1`, donc aussi sur le portail : corrigé dans `pont.js`, et `npm run verifier:azgaar` le contrôle. Après une action, Next redemandait la page suivante à l'adresse de la table : l'hôte d'origine est maintenant suivi.
- **Essayé** dans l'app construite, table coupée : monde neuf, personnage tiré, dix-huit gestes (marché, repos, attaque, nuit, départ), sans IA. Sous Windows, GitHub installe l'app et l'ouvre sans réseau.
- **Écart avec la spec (A4).** « Jouer en solo en ligne » reste proposé côté table jusqu'à V5-74 : les règles personnelles et les mondes à copier ne sont pas encore sur la machine.
