# ☑ V3.2-95 — La quête avance avec l'histoire · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Les étapes d'une quête (objectifs du bloc `quest`) se cochent quand le récit les accomplit : l'IA propose « étape accomplie », le moteur vérifie ce qu'il peut vérifier (l'objet est dans l'inventaire, le PNJ est mort, le lieu est atteint) et refuse le reste.
- Réussite, échec (le donneur est mort, le délai est passé) et abandon passent par le moteur, avec la récompense prévue au bloc (or, objet, XP) remise par le moteur, jamais chiffrée par l'IA (règle 8).
- Le journal garde chaque changement d'état : la chronique de fin (V3.2-78) les lit.

**Critères d'acceptation**
- [x] Tests : une étape « rapporter l'anneau » ne se coche pas sans l'anneau dans l'inventaire.
- [x] La récompense arrive une seule fois, même si le tour est rejoué.

**Fait (ADR 0128, § V3.2-95).** L'IA nomme l'étape par un jeton court (`quest_step`, `E1`) borné aux étapes ouvertes ; la vérification vit sur l'étape (`check` : objet, PNJ mort, lieu), un objet exigé par une quête inventée se vérifie au sac. Échec constaté par le moteur à chaque tour (donneur mort, `deadline` passée) ; abandon par la phrase (« j'abandonne la quête »). `bilanDesQuetes` compte réussies, échouées et abandonnées pour l'écran de fin (V3.2-98).
