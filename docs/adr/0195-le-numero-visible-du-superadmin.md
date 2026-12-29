# 0195 — Le numéro d'un compte est visible dans l'Administration

**Date :** 2026-12-29
**Statut :** acceptée — amende l'ADR 0032 et la règle 2 de V3.1-87

## Contexte

L'Administration liste des comptes de même nom (deux « Tamara ») sans rien qui les distingue, et propose sur chacun des gestes qui ne se rattrapent pas (forcer une réinitialisation, supprimer). L'ADR 0032 disait le numéro déjà visible du superadmin ; le code ne l'envoyait pas.

## Options

Garder le numéro caché ; ou l'afficher au superadmin.

## Décision

Demande de l'auteur : **`Nom#0000` partout dans l'Administration**, recherche comprise.

## Conséquences

- Filtrage côté serveur inchangé : la page et `/api/admin/accounts` ne répondent qu'au superadmin.
- Aucune migration. Le commentaire de colonne `profiles.handle_tag` ne cite pas le superadmin : il sera mis à jour par la prochaine migration qui touche `profiles`.
