# ☑ V3.2-61 — « Envers toi » : barres continues avec zone floue · `M` · sans modèle IA · Modèle conseillé : Opus — **codé le 5 décembre ; reste à vérifier à l'écran**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le serveur envoie, pour chaque axe perçu, la valeur perçue arrondie à 5 et une largeur de flou ; jamais la valeur ressentie (règle 5).
- Sept barres continues, zone floue autour du curseur ; l'attirance toujours affichée (« rien de perceptible » sinon) ; « T'appelle » (`known_as`).

**Critères d'acceptation**
- [x] Test : un PNJ qui feint l'amitié envoie la valeur feinte arrondie, et aucune trace de la vraie (`src/core/psyche/enversToi.test.ts`).

**Réalisé.** `enversToi` (`src/core/psyche/enversToi.ts`) : pour chaque axe, la valeur perçue (façade d'abord) arrondie à 5, le flou et le mot de la bande ; un axe jamais touché est inconnu ; l'attirance seulement positive. La scène solo (`loadSceneView`) l'envoie avec chaque présent, avec « T'appelle » (`knownAs` du bloc Relation du présent envers le personnage, seulement s'il est lisible d'une personne qui joue : une lecture groupée de plus). `EnversToi.tsx` dessine les barres (dégradé des crans pour l'amitié, rose pour l'attirance, pointillés pour l'inconnu), planche « Volet d'une personne » du catalogue Solo.

**Écarts.** Le flou est fixe (±15) : rien ne le règle encore (la Perspicacité du personnage, l'habitude de la personne pourraient le resserrer). « T'appelle » ne se montre que si le bloc Relation du PNJ est visible des joueurs ; un bloc réservé au MJ le cache, en attendant que V3.2-64 le note quand il est entendu.
