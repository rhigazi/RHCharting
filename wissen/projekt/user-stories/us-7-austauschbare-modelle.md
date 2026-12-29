---
type: User Story
title: "US-7: Austauschbare Modellpakete"
description: Trainierte Modelle als ZIP ins Tool laden, im Chart nutzen, unabhängig bewerten, vergleichen und wieder entfernen.
story_status: offen
priority: hoch
---

# Story

Als Projektleitung möchte ich trainierte Modelle als standardisierte Modellpakete in
RHCharting laden und wieder entfernen können, damit ich wechselnde Modelle testen und
miteinander vergleichen kann, ohne das Chart-Tool für jedes Modell umzubauen.

# Akzeptanzkriterien

- Ein Modellpaket (ZIP mit Definition, Artefakten, Adapter, Abhängigkeiten und Referenztest)
  kann über einen Dialog hochgeladen, geprüft, installiert und wieder entfernt werden.
- Die Installation läuft isoliert und führt automatisch einen Smoke-Test aus; Fehler werden
  verständlich angezeigt.
- Ein installiertes Modell lässt sich auf einem Dataset im Chart anwenden (Wahrscheinlichkeiten,
  Signale, Kennzahlen) und unabhängig bewertet/verglichen werden.
- Modelle sind austauschbar: keine fest verdrahtete Modell-ID, mehrere Modelle koexistieren.

# Technische Hinweise

- Vertrag: `docs/rhcharting-model-package-v1.md`
- Aufgabe: [A24: Austauschbare Modell-Pakete](/aufgaben/a24-modellplattform.md)
- Feature: [Austauschbare Modell-Plattform](/features/modell-plattform.md)
