# Modell-Bewertung: turning_point_baseline_opt 1.0.0

- **Dataset:** `alpaca-stock_goog_5m`
- **Datum:** 2026-12-29T15:33:40Z
- **Parameter:** Threshold=0.1, Cooldown=40
- **Label-Regel:** `swing_high_low` (wl=6, wr=6, min_move_atr=1.5)

## Kennzahlen

| Metrik | Wert |
|---|---|
| Bars / bewertet / ausgeschlossen | 4000 / 3915 / 85 |
| Signale / Signalrate | 137 / 3.5 % |
| gültige Features | 98.02 % |
| Turn-F1 (Macro Hoch/Tief) | 0.2351 |
| Precision / Recall (Macro) | 0.4191 / 0.1637 |
| Event-F1 / Precision / Recall | 0.4162 / 0.7299 / 0.2911 |
| Hit-Rate Hoch / Tief / Ø | 0.2781 / 0.3063 / 0.2922 |
| Extra-Rate | 0.2701 (37 von 137) |
| mean ATR-Abstand / ATR-Qualität | 4.5763 / 0.1793 |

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
