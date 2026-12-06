# V3.2 — 10. Les trois correctifs du moteur : contexte de scène, oracle, sortie JSON

**Origine :** l'audit du 18 novembre (fil « Auditer le moteur solo et les prompts IA ») et le backlog de réflexion du solo <https://claude.ai/artifact/13LNhAWDRnZiwXZ7TKsYxi>, manques M1 à M4, M8 et M9. Mis en attente le 18 novembre, lancés par l'auteur le 28 novembre.

**Décision :** [ADR 0125](../../adr/0125-l-oracle-des-actions-libres.md) pour l'oracle.

Une bonne part de ce que l'audit demandait a été livrée entre-temps : le nom et les pronoms du personnage, la description du lieu, le rôle des PNJ et les dernières actions du joueur (V3.2-17), le classement « faut-il un jet ? » et la réussite automatique (V3.2-22 à 24, ADR 0113). Ces trois tickets ferment ce qui restait.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-100](100-le-recit-connait-l-etat-du.md) | ☑ | Opus | **avec** | Le récit connaît l'état du personnage et le tempérament des présents |
| [V3.2-101](101-un-oracle-oui-non-pour-les.md) | ☑ | Opus | **avec** | Un oracle oui/non pour les actions libres incertaines |
| [V3.2-102](102-une-sortie-json-garantie-pour-le.md) | ☑ | Opus | **avec** | Une sortie JSON garantie pour le modèle local |
