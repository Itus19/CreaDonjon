# ☑ V3.2-24 — Le classement joue le tour, la pastille propose · `M` · sans modèle IA pour le cœur · Modèle conseillé : Opus — **codé le 26 novembre ; reste à vérifier en jouant**

Thème : [06-jet-ou-pas](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le tour libre passe d'abord par le classifieur : `none` joue le tour directement ; `trivial` ou réussite automatique joue un tour réussi sans dé, avec un fait « réussite automatique » ; `check` pose la demande de jet avec le DD du moteur.
- La pastille (V3.2-20) gagne « Sans jet » et « Changer » (autre action de la fiche, même palier). Le DD reste caché sauf `solo_show_outcome`.
- Le narrateur reçoit DD et verdict dans le fait du jet ; l'affichage masqué reste de la mise en forme (`factSansIssue`).
- Un indicateur d'attente pendant le classement ; planche `pastille-jet` du catalogue mise à jour.

**Fait.** La route du tour (`app/api/solo/tour/route.ts`) classe la phrase avant de jouer, sauf choix corrigé à la main, attaque ou DD saisi ; `none` joue une action libre, `trivial` une action libre avec le fait « réussite sans jet », `check` pose la demande avec le palier, et `proposeIntentRequest` en tire le DD ou rend une réussite automatique (jouée sans dé, avec son fait). « Sans jet » abandonne la demande au journal et joue la phrase ; « Changer » repose un autre test au même DD (`rejouerDemande`). L'attente du classement est celle du tour (les trois points du fil).

**Critères d'acceptation**
- [ ] « je négocie : trois pièces, pas plus » : pastille Persuasion, DD fixé par le moteur, verdict transmis au récit.
- [ ] « j'ouvre la porte » (non verrouillée) : pas de pastille, le récit suit.
- [ ] « Sans jet » joue le tour comme une action libre ; « Changer » relance la proposition avec l'action choisie.
- [ ] Sans fournisseur : comportement de V3.2-21, inchangé.
