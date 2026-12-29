# Modell-Bewertung: turning_point_baseline_opt 1.0.0

- **Dataset:** `alpaca-stock_goog_15m__turning_point_baseline_opt-m-0e671d`
- **Datum:** 2026-12-29T15:08:29Z
- **Parameter:** Threshold=0.5, Cooldown=20
- **Label-Regel:** `swing_high_low` (wl=6, wr=6, min_move_atr=1.5)

## Kennzahlen

| Metrik | Wert |
|---|---|
| Bars / bewertet / ausgeschlossen | 4000 / 3915 / 85 |
| Signale / Signalrate | 261 / 6.67 % |
| gültige Features | 98.02 % |
| Turn-F1 (Macro Hoch/Tief) | 0.4496 |
| Precision / Recall (Macro) | 0.5107 / 0.4017 |
| Event-F1 / Precision / Recall | 0.6967 / 0.7816 / 0.6284 |
| Hit-Rate Hoch / Tief / Ø | 0.6325 / 0.6242 / 0.6284 |
| Extra-Rate | 0.2184 (57 von 261) |
| mean ATR-Abstand / ATR-Qualität | 4.0603 / 0.1976 |

## Referenzwerte des Erzeugers

- `val_f1`: 0.411
- `test_f1`: 0.412
- `oot_f1`: 0.441
- `threshold`: 0.5
- `cooldown_bars`: 5
- `hit_avg`: 0.8474033706060555
- `extra_rate`: 0.910337439742903
- `signals`: 9335
- `notes`: Referenzlauf base_07 (baseline_opt) mit Threshold 0.50 / Cooldown 5.

## Warnungen

- Dataset-Zeitraum überlappt Trainings-Split 'train'; Ergebnis ist keine Out-of-Sample-Bewertung.
- Dataset-Zeitraum überlappt Trainings-Split 'val'; Ergebnis ist keine Out-of-Sample-Bewertung.
- Dataset-Zeitraum überlappt Trainings-Split 'test'; Ergebnis ist keine Out-of-Sample-Bewertung.
- Dataset-Zeitraum überlappt Trainings-Split 'oot' (Symbol nicht in Split-Symbolen, Zeitraum überlappt); Ergebnis ist keine Out-of-Sample-Bewertung.
