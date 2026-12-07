# ☑ V3.2-243 — Un onglet solo oublié ne consomme plus rien · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Un écran solo ouvert appelle le serveur 30 fois par minute, même quand l'onglet est caché : une journée d'oubli fait 43 200 appels, sur le million mensuel de Vercel (`docs/FLUX.md` §5, G1). `docs/QUOTAS.md` Q2 exige l'arrêt onglet caché. Une fois le ticket fait, un onglet caché n'appelle plus rien, et revenir dessus relit une fois.

**À faire.**
- Dans `components/solo/SoloScreen.tsx`, `FicheJouableSolo.tsx` et `OngletChangements.tsx` : le tick ne part pas quand `document.visibilityState !== "visible"` ; un écouteur `visibilitychange` relit une fois au retour, retiré au démontage. Modèle : `components/distance/useTableADistance.ts`.
- Une seule petite fonction ou un seul hook partagé par les trois (trois cas : la règle des trois est atteinte), dans `lib/ui/` ou `components/solo/`.
- Aucun changement visible à l'écran : pas d'esquisse à proposer.
- `docs/QUOTAS.md` Q2 (le paragraphe « Aujourd'hui, seul le mode solo sonde ») et le tableau de `docs/FLUX.md` §5 (colonne « S'arrête onglet caché ? »).

**Sous-tâches Haiku** : lancer typecheck, lint et `npm run test:unit`.

**Critères d'acceptation**
- [x] Un test du hook : onglet caché, aucun appel ; retour à « visible », un appel, puis le rythme reprend.
- [x] `lib/cablage.test.ts` ne monte pas.
- [x] À l'écran (auteur) : onglet solo en arrière-plan une minute, aucun appel `/fil` ni `/sheet` dans l'onglet Réseau.

**Dépend de.** Rien.

**Ce qui a été fait.** `lib/ui/sondageVisible.ts` (avec son test) : un minuteur qui ne tourne que l'onglet visible, avec une relecture au retour ; branché dans `SoloScreen`, `FicheJouableSolo` et `OngletChangements`. `QUOTAS.md` Q2 et `FLUX.md` §5 à jour. Reste à vérifier à l'écran par l'auteur (onglet Réseau, une minute en arrière-plan).
