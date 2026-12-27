# ☑ V4-4 — L'app tourne sur un poste sans aucun secret du serveur · `L` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-254

**Objectif.** Une app distribuée ne peut contenir ni `SUPABASE_SERVICE_ROLE_KEY` ni `AI_SECRETS_KEY`. Aujourd'hui l'app suppose les deux. Une fois le ticket fait, l'app démarre et se joue avec la seule adresse de la base et sa clé publique (ADR 0142, points 2 et 3).

**À faire.**
- **Inventaire d'abord, puis plan soumis à l'auteur** : tout ce qui lit la clé service-role (`src/server/services/publicShare.ts`, `accountAuth.ts`, `accountProvisioning.ts`, `lib/supabase/service*.ts`) et tout ce qui lit `AI_SECRETS_KEY` (`src/server/ai/secrets.ts`). Pour chacun : reste au portail, est demandé au portail par le poste, ou n'existe pas sur un poste.
- Un mode « poste », décidé par une variable d'environnement serveur, où ces fonctions répondent proprement qu'elles vivent sur le portail au lieu d'échouer. La connexion doit marcher sur un poste : si elle passe aujourd'hui par la clé service-role, dis-le et propose.
- Les clés de fournisseur d'IA sur un poste : gardées sur la machine, jamais chiffrées avec un secret que le poste ne peut pas avoir. Deux implémentations sont raisonnables (fichier local protégé par le système, ou clé de chiffrement propre à la machine) : arrête-toi et demande.
- Règles absolues 1, 2, 12 et 13 ; liste de contrôle de `docs/SECURITE.md` §2 et §4 ; `docs/ARCHITECTURE.md` mis à jour (une frontière se déplace).

**Sous-tâches Haiku** : recenser les usages, lancer les vérifications.

**Critères d'acceptation**
- [x] Sans clé service-role ni `AI_SECRETS_KEY`, en mode poste : connexion, wiki, fiche et un tour solo narré par une IA fonctionnent.
- [x] Un test échoue si un fichier chargé en mode poste lit la clé service-role.
- [x] Le portail se comporte exactement comme avant.

**Dépend de.** V4-3.

**Ce qui a été fait** (27 décembre 2026, ADR 0187 ; plan et deux choix validés par l'auteur avant le code).
- **Mode poste** : `MODE_POSTE=1` et `POSTE_PORTAIL_URL` (`lib/poste/mode.ts`), ignorées sur Vercel. `proxy.ts` renvoie au portail les pages de partage, d'invitation, de mot de passe et d'inscription, et répond une phrase claire aux gestes d'administration des comptes. La connexion ne demande que la clé publique : elle marche telle quelle.
- **Clé service-role** : un seul lecteur, `lib/supabase/cleService.ts`, qui refuse sur un poste même si la variable est posée. `cleService.test.ts` échoue si un autre fichier la lit, et vérifie que les trois services refusent sans appel réseau. L'aperçu public de son propre monde passe par la session de la personne.
- **Clés d'IA** : dans un fichier chiffré de la machine (`src/server/ai/clesDuPoste.ts`), jamais en base. Une clé posée sur le portail est signalée « à retaper sur cet ordinateur ».
- **Signatures du moteur** : l'inventaire a montré que le solo et la table menée en ont besoin, contre ce que disait la spec. Le portail signe à la demande (`POST /api/moteur/signature`), seulement pour qui administre le monde.
- **Liens et emails** : ceux qu'on copie ou reçoit depuis un poste portent l'adresse du portail. Une personne qui joue à la table d'une autre est renvoyée au portail.
- **Essai** : l'app construite, lancée sans aucun secret à côté d'un portail local : connexion par le nom, wiki, fiche, aperçu, un tour solo raconté par une IA d'essai, un tour avec réaction signé par le portail.
- Reste la vérification à la main avec LM Studio (« Vérifications de l'auteur »).
