# Modell-Bewertung: turning_point_baseline_opt 1.0.0

- **Dataset:** `alpaca-stock_msft_5m`
- **Datum:** 2026-12-29T09:09:26Z
- **Parameter:** Threshold=0.5, Cooldown=5
- **Label-Regel:** `swing_high_low` (wl=6, wr=6, min_move_atr=1.5)

## Kennzahlen

| Metrik | Wert |
|---|---|
| Bars / bewertet / ausgeschlossen | 4000 / 3915 / 85 |
| Signale / Signalrate | 531 / 13.56 % |
| gültige Features | 98.02 % |
| Turn-F1 (Macro Hoch/Tief) | 0.3747 |
| Precision / Recall (Macro) | 0.3108 / 0.474 |
| Event-F1 / Precision / Recall | 0.7354 / 0.6516 / 0.8439 |
| Hit-Rate Hoch / Tief / Ø | 0.8266 / 0.8613 / 0.8439 |
| Extra-Rate | 0.3484 (185 von 531) |
| mean ATR-Abstand / ATR-Qualität | 3.5275 / 0.2209 |

## Referenzwerte des Erzeugers

- `val_f1`: 0.419
- `test_f1`: 0.424
- `oot_f1`: 0.439
- `event_f1`: 0.143
- `hit_avg`: 0.837
- `signals`: 8673
- `notes`: Werte aus model_config.json (Run base_05). README/KONZEPT nennen abweichend base_07 mit val_f1=0.411/test_f1=0.412/oot_f1=0.441 und 9335 Referenzsignalen.

## Warnungen

- Dataset-Zeitraum überlappt Trainings-Split 'train'; Ergebnis ist keine Out-of-Sample-Bewertung.
- Dataset-Zeitraum überlappt Trainings-Split 'val'; Ergebnis ist keine Out-of-Sample-Bewertung.
- Dataset-Zeitraum überlappt Trainings-Split 'test'; Ergebnis ist keine Out-of-Sample-Bewertung.
- Dataset-Zeitraum überlappt Trainings-Split 'oot' (Symbol nicht in Split-Symbolen, Zeitraum überlappt); Ergebnis ist keine Out-of-Sample-Bewertung.
