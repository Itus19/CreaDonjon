# ☐ V5-76 — L'identité du poste hors ligne, et la signature du moteur faite sur place · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Sans Internet, personne ne peut ouvrir de session : les comptes sont en ligne. Une fois le ticket fait, la base du poste connaît une seule personne, celle qui s'est connectée au moins une fois en ligne, et lui signe sa session.

**À faire.**
- Un petit service de comptes dans l'aiguilleur (`/auth/v1`) : session, renouvellement, lecture du compte. Il remplace GoTrue et ne fait rien d'autre.
- Le même identifiant de compte que la base en ligne, pour que les sauvegardes restent à la même personne (ADR 0140).
- La signature du moteur (`ENGINE_SIGNING_KEY`) faite avec le secret de la machine, qui n'ouvre que la base de la machine (ADR 0187, à compléter).
- Un ADR : ce que protège cette identité, et ce qu'elle ne protège pas.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] `supabase-js` ouvre et renouvelle une session contre la base du poste.
- [ ] Une réaction se signe sans Internet.
- [ ] La session du poste n'ouvre rien en ligne (test).

**Dépend de.** V5-67.

**Ce qui a été fait** (à remplir à la clôture).
