---
type: Feature
title: Lokales Backup und Sync ohne Cloud
description: Lokales Sicherungsziel für Workspace-State, Pine, Ergebnisse, Datasets und Daten inkl. Restore, Export/Import und lokalem Data-Sync.
status: in Umsetzung
priority: hoch
tags: [feature, backup, storage, lokal]
---

# Ziel

RHCharting soll auch ohne Cloud (GitHub/Google Drive) vollständig lokal sicherbar und
wiederherstellbar sein: ein frei wählbarer lokaler Backup-Ordner mit auswählbarem Umfang,
manueller/automatischer Sicherung, Restore mit Rollback, portabler ZIP-Export/Import und
lokalem Data-Sync – Secrets bleiben außen vor.

# Aufgaben

- [A23: Lokal speichern ohne Cloud – lokales Backup/Sync für State, Pine, Ergebnisse und Daten](/aufgaben/a23-lokales-backup.md)

# Akzeptanz

- Speicher-Dialog trennt Lokal-State und lokales Backup/Ziel mit Umfang, Status und Auto-Option.
- „Jetzt lokal sichern“, „Wiederherstellen“ (Bestätigung + Rollback) und ZIP-Export/Import.
- Data-Sync kann opt-in statt Git-Push in den lokalen Ordner spiegeln; GitHub-Modus bleibt.
- Secrets (Tokens, Service-Accounts, `.env`, Chat-/KI-Konfiguration) werden nie gesichert.
- Endpunkte sind authentifiziert und auditieren ohne Secrets; Tests decken Fehlerfälle ab.

# Verwandt

- [US-1: Gemeinsam am Chart arbeiten](/projekt/user-stories/us-1-gemeinsam-am-chart.md)
- [Agent-Aktionslog](/features/agent-aktionslog.md)
