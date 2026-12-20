# Historique des versions

## [Non publié]

### Modifié

- `studiodock_ia` n'est plus copié dans l'app : il vient du paquet partagé `studiodock-contrat` (Studio Dock).
  Workflow « Mises à jour de la suite » : chaque jour, PR automatique si Night Navy ou ce contrat ont une nouvelle
  version (tests passés, sans changement de version).
- Interface simplifiée : deux écrans au lieu de trois étapes. « Préparer » ne garde que le document, le public
  et la durée (le reste passe dans « Plus d'options ») ; l'« Atelier » montre les miniatures, la slide en grand et
  ses seuls réglages. Exporter devient un menu, les thèmes vont dans un panneau « Apparence », « Présenter » ouvre
  la présentation en plein écran, et les modifications s'enregistrent seules dans l'historique.
### Ajouté

- Workflows GitHub : tests à chaque push, fabrication de l'exe, et release automatique à la fusion d'une PR qui
  change de version (`scripts/bump_version.py`).

## [0.1.0]

- Première version, créée depuis le modèle d'app de la suite Studio Dock.
