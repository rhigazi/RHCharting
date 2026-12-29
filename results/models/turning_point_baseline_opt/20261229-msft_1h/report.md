# Modell-Bewertung: turning_point_baseline_opt 1.0.0

- **Dataset:** `alpaca-stock_msft_1h`
- **Datum:** 2026-12-29T09:09:35Z
- **Parameter:** Threshold=0.5, Cooldown=5
- **Label-Regel:** `swing_high_low` (wl=6, wr=6, min_move_atr=1.5)

## Kennzahlen

| Metrik | Wert |
|---|---|
| Bars / bewertet / ausgeschlossen | 1874 / 1789 / 85 |
| Signale / Signalrate | 274 / 15.32 % |
| gültige Features | 95.78 % |
| Turn-F1 (Macro Hoch/Tief) | 0.5095 |
| Precision / Recall (Macro) | 0.4227 / 0.6424 |
| Event-F1 / Precision / Recall | 0.7628 / 0.6715 / 0.8827 |
| Hit-Rate Hoch / Tief / Ø | 0.8778 / 0.8876 / 0.8827 |
| Extra-Rate | 0.3285 (90 von 274) |
| mean ATR-Abstand / ATR-Qualität | 2.8315 / 0.261 |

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
