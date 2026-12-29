---
type: Feature
title: Austauschbare Modell-Plattform
description: Modellpakete per ZIP laden, isoliert installieren, im Chart anwenden, unabhängig bewerten, vergleichen und wieder entfernen.
status: in Umsetzung
priority: hoch
tags: [feature, modelle, ki, chart]
---

# Ziel

RHCharting soll beliebige trainierte Modelle als selbstbeschreibende Modellpakete
(`rhcharting.model` v1) aufnehmen können – ohne feste Integration und ohne Codeänderung je
Modell. Der Upload erfolgt als ZIP über einen Dialog; Installation und Smoke-Test laufen
isoliert, Ergebnisse werden im Chart dargestellt und unabhängig bewertet.

# Aufgaben

- [A24: Austauschbare Modell-Pakete – Registry, ZIP-Upload, Installation, Inferenz, Bewertung und erstes Turning-Point-Modell](/aufgaben/a24-modellplattform.md)

# Akzeptanz

- Modellpaket-Vertrag inkl. Manifest, Artefakt-Hashes, Adapter-Protokoll, Smoke-Test.
- „Modelle“-Dialog mit ZIP-Upload, Prüfansicht, Installieren & testen, Status, Anwenden,
  Bewerten und Entfernen.
- Isolierte `.venv` pro Modell, keine Setup-Skripte, keine Modell-Imports in den Server.
- Unabhängige Turning-Point-Bewertung mit Labels aus den Bars und Vergleichsreports.
- Erstes echtes Modell (`baseline_opt`) eingebunden und analysiert.

# Verwandt

- [US-7: Austauschbare Modellpakete](/projekt/user-stories/us-7-austauschbare-modelle.md)
- [Vertrag: RHCharting Model Package v1](/docs/rhcharting-model-package-v1.md)
- [External Bundles v1](/docs/rhcharting-bundle-v1.md)
