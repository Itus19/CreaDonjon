# ☐ V4-4 — L'app tourne sur un poste sans aucun secret du serveur · `L` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-254

**Objectif.** Une app distribuée ne peut contenir ni `SUPABASE_SERVICE_ROLE_KEY` ni `AI_SECRETS_KEY`. Aujourd'hui l'app suppose les deux. Une fois le ticket fait, l'app démarre et se joue avec la seule adresse de la base et sa clé publique (ADR 0142, points 2 et 3).

**À faire.**
- **Inventaire d'abord, puis plan soumis à l'auteur** : tout ce qui lit la clé service-role (`src/server/services/publicShare.ts`, `accountAuth.ts`, `accountProvisioning.ts`, `lib/supabase/service*.ts`) et tout ce qui lit `AI_SECRETS_KEY` (`src/server/ai/secrets.ts`). Pour chacun : reste au portail, est demandé au portail par le poste, ou n'existe pas sur un poste.
- Un mode « poste », décidé par une variable d'environnement serveur, où ces fonctions répondent proprement qu'elles vivent sur le portail au lieu d'échouer. La connexion doit marcher sur un poste : si elle passe aujourd'hui par la clé service-role, dis-le et propose.
- Les clés de fournisseur d'IA sur un poste : gardées sur la machine, jamais chiffrées avec un secret que le poste ne peut pas avoir. Deux implémentations sont raisonnables (fichier local protégé par le système, ou clé de chiffrement propre à la machine) : arrête-toi et demande.
- Règles absolues 1, 2, 12 et 13 ; liste de contrôle de `docs/SECURITE.md` §2 et §4 ; `docs/ARCHITECTURE.md` mis à jour (une frontière se déplace).

**Sous-tâches Haiku** : recenser les usages, lancer les vérifications.

**Critères d'acceptation**
- [ ] Sans clé service-role ni `AI_SECRETS_KEY`, en mode poste : connexion, wiki, fiche et un tour solo narré par une IA fonctionnent.
- [ ] Un test échoue si un fichier chargé en mode poste lit la clé service-role.
- [ ] Le portail se comporte exactement comme avant.

**Dépend de.** V4-3.

**Ce qui a été fait** (à remplir à la clôture).
