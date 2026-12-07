# ☐ V3.2-177 — La carte s'agrandit sur place au lieu de sauter à un autre écran · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** « Agrandir » une carte affiche d'un coup une vue plein écran : on perd le fil de l'endroit d'où l'on vient. Une fois le ticket fait, la carte grandit depuis sa place jusqu'au plein écran, et revient à sa place en sens inverse à la fermeture. Demande de l'auteur, 7 décembre.

**À faire.**
- Esquisses : agrandissement depuis le bloc (morphing), fondu et zoom, panneau qui glisse ; l'auteur choisit.
- Piste technique : l'API View Transitions du navigateur (`document.startViewTransition`, sans dépendance), derrière un petit hook partagé `useAgrandissement` dans `components/shared/` ; repli instantané quand le navigateur ne la connaît pas ou que les animations sont réduites. Nom de transition unique par bloc (`useId`), porté par le bloc ou par la vue agrandie, jamais les deux à la fois.
- Appliquer à `components/blocks/MapBlockEditor.tsx` et `components/entities/public/PublicMapBlock.tsx`.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] « Agrandir » fait grandir la carte depuis sa place ; « ✕ », Échap ou un clic sur le voile la ramène à sa place.
- [ ] Deux cartes sur la même fiche s'agrandissent chacune depuis la sienne.
- [ ] Sans View Transitions ou avec « réduire les animations », l'ouverture reste instantanée et fonctionne.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
