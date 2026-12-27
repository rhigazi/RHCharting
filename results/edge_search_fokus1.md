# Edge-Suche Fokus #1 (DIA 15m · alpaca-stock_dia_15m)

Indikatoren: SMA fast/slow, RSI 21 (Chart-Linien 67,18 / 33,75). Hebel, SL/TP und Filter frei variiert.
Datensatz: 4000 Bars (2026-05-14 → 2026-12-24, 500,98 → 504,51 = +0,7 % Buy&Hold).
Fenster #1: 2026-11-17 15:30 → 2026-12-07 20:15 UTC (347 Bars, 512,91 → 503,64).

## Fenster #1 (In-Sample) – Auswahl
| Regel | Lev | SL/TP | Netto % | Trades | WR % | PF | DD % |
|---|---|---|---|---|---|---|---|
| Ketten-Basis (kein Filter) | 30 | 30/30 | -44,5 | 15 | 46,7 | 0,68 | 85 |
| Trend: SMA38>SMA80 | 30 | 30/30 | +72,9 | 7 | 71,4 | 1,67 | 35 |
| + Trendflip-Exit | 30 | 30/30 | +127,8 | 7 | 71,4 | 3,35 | 35 |
| + Trendflip, SMA38>SMA60 | 30 | 30/30 | +174,8 | 7 | 85,7 | 6,83 | 30 |
| + Trendflip, SMA38>SMA60, RSI21<55 | 30 | 30/30 | +249,9 | 7 | 85,7 | 7,41 | 30 |
| wie oben | 30 | 20/30 | +299,9 | 7 | 85,7 | 12,5 | 20 |
| Trend + Flip + RSI-Exit >60 (SMA38/80) | 30 | 30/30 | +164,9 | 44 | 61,4 | 2,21 | 44 |

## Gesamtdatensatz (Out-of-Sample, 4000 Bars) – dasselbe Regelwerk
| Regel | Netto % | Trades | WR % |
|---|---|---|---|
| Ketten-Basis | -97,1 | 86 | 50,0 |
| Trend + Flip (SMA38/80) | -93,5 | 68 | 42,7 |
| Trend + Flip (SMA38/60) | -93,9 | 67 | 38,8 |
| Trend + Flip + RSI<55, SL20/TP30 | -86,3 | 67 | 40,3 |
| Trend + Flip + RSI-Exit >67 | -94,8 | 200 | 58,0 |
| RSI21>45 Momentum (ohne Trendfilter) | +37,1 | 63 | 57,1 | PF 1,03, DD 95 % |
| Trend + RSI-Cross über 30 | +2,7 | 8 | 62,5 | PF 1,01, DD 73 % |
| Rest (Lev 2–100, SL/TP 10–300 %, SMA 10–200, RSI 25–70, Cooldown, Dip, Counter-Trend) | -40 … -99 | | |

## Fazit
Kein out-of-sample belastbarer Edge mit diesen Indikatoren. Break-even bei symmetrischem
30 %/30 %-Exit auf volles Eigenkapital braucht ~57,6 % Trefferquote; erreicht werden 40–50 %.
Die positiven Fenster-Ergebnisse stammen aus der Aufwärtsphase 24.11.–02.12. und der
RSI-Filter passt nur in-sample.
