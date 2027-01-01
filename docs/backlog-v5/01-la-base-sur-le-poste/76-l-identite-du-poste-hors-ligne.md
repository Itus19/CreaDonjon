# ☑ V5-76 — L'identité du poste hors ligne, et la signature du moteur faite sur place · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Sans Internet, personne ne peut ouvrir de session : les comptes sont en ligne. Une fois le ticket fait, la base du poste connaît une seule personne, celle qui s'est connectée au moins une fois en ligne, et lui signe sa session.

**À faire.**
- Un petit service de comptes dans l'aiguilleur (`/auth/v1`) : session, renouvellement, lecture du compte. Il remplace GoTrue et ne fait rien d'autre.
- Le même identifiant de compte que la base en ligne, pour que les sauvegardes restent à la même personne (ADR 0140).
- La signature du moteur (`ENGINE_SIGNING_KEY`) faite avec le secret de la machine, qui n'ouvre que la base de la machine (ADR 0187, à compléter).
- Un ADR : ce que protège cette identité, et ce qu'elle ne protège pas.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] `supabase-js` ouvre et renouvelle une session contre la base du poste.
- [x] Une réaction se signe sans Internet.
- [x] La session du poste n'ouvre rien en ligne (test).

**Dépend de.** V5-67.

**Ce qui a été fait** (1er janvier 2027).

- `poste/src/noyau/comptes.ts` : le service de comptes, dans l'aiguilleur. ADR 0234.
- `src/server/services/engineSigning.ts` : une session émise par la machine fait signer sur place ; toute autre passe par le portail, comme avant.
- **Essayé avec le client de l'app** (`supabase-js`, celui du dépôt) contre la base neuve : ouvrir, renouveler et relire la session, créer un monde et le relire sous RLS, ne rien voir sans session. La base accepte une signature faite sur place et refuse une fausse.
- **Trouvé par cet essai** : les fonctions signées cherchent `pgcrypto` dans le schéma `extensions`, où Supabase la pose d'avance. Le socle fait de même.

**Reste à V5-72.** Passer au serveur les clés `comptes` et `moteur` (`POSTE_CLE_MOTEUR`), et décider quand l'app ouvre la session de la machine.
