#!/usr/bin/env python3
"""RHCharting Model Package v1 Adapter – Turning Point Baseline (baseline_opt).

Lädt Checkpoint/Scaler aus artifacts/, berechnet die 16 Baseline-Features aus den
gelieferten OHLCV-Bars (kein Lookahead) und schreibt rhcharting.model-output v1.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import talib
import torch
import torch.nn as nn

PACKAGE_ROOT = Path(__file__).resolve().parent.parent
CLASS_MAP = {0: -1, 1: 0, 2: 1}


class TurningPointMLP(nn.Module):
    def __init__(self, in_features, hidden_dims, dropout=0.35, num_classes=3):
        super().__init__()
        layers = []
        prev = in_features
        for h in hidden_dims:
            layers.extend([nn.Linear(prev, h), nn.BatchNorm1d(h), nn.SiLU(), nn.Dropout(dropout)])
            prev = h
        layers.append(nn.Linear(prev, num_classes))
        self.net = nn.Sequential(*layers)

    def forward(self, x):
        return self.net(x)


def suppress_signal_clusters(probs, threshold, cooldown_bars=5):
    n = len(probs)
    raw = np.ones(n, dtype=int)
    high_mask = probs[:, 0] >= threshold
    low_mask = probs[:, 2] >= threshold
    both = high_mask & low_mask
    high_mask = high_mask & (~both | (probs[:, 0] >= probs[:, 2]))
    low_mask = low_mask & (~both | (probs[:, 2] > probs[:, 0]))
    raw[high_mask] = 0
    raw[low_mask] = 2

    filtered = raw.copy()
    for cls in (0, 2):
        cand = np.where(raw == cls)[0]
        order = cand[np.argsort(probs[cand, cls])[::-1]]
        kept = []
        for idx in order:
            if all(abs(idx - k) >= cooldown_bars for k in kept):
                kept.append(idx)
            else:
                filtered[idx] = 1
    return filtered


def compute_features(df):
    o = df["o"].to_numpy(dtype=float)
    h = df["h"].to_numpy(dtype=float)
    l = df["l"].to_numpy(dtype=float)
    c = df["c"].to_numpy(dtype=float)
    v = df["v"].to_numpy(dtype=float)
    vw = df["vw"].to_numpy(dtype=float)
    n = len(df)

    rsi = talib.RSI(c, timeperiod=21)
    sma38 = talib.SMA(c, timeperiod=38)
    sma80 = talib.SMA(c, timeperiod=80)

    cross_sma = np.zeros(n, dtype=int)
    diff = sma38 - sma80
    prev = np.roll(diff, 1)
    prev[0] = np.nan
    up_cross = (diff > 0) & (prev <= 0) & np.isfinite(diff) & np.isfinite(prev)
    down_cross = (diff < 0) & (prev >= 0) & np.isfinite(diff) & np.isfinite(prev)
    cross_sma[up_cross] = 1
    cross_sma[down_cross] = -1

    atr = talib.ATR(h, l, c, timeperiod=14)
    adx = talib.ADX(h, l, c, timeperiod=14)
    stoch_k, stoch_d = talib.STOCH(h, l, c)
    vol_sma20 = talib.SMA(v, timeperiod=20)

    feat = {}
    feat["feat_body_atr"] = (c - o) / atr
    feat["feat_upper_wick_atr"] = (h - np.maximum(o, c)) / atr
    feat["feat_lower_wick_atr"] = (np.minimum(o, c) - l) / atr
    feat["feat_close_pos_in_candle"] = (c - l) / (h - l + 1e-8)
    feat["feat_dist_sma38_atr"] = (c - sma38) / atr
    feat["feat_dist_sma80_atr"] = (c - sma80) / atr
    feat["feat_diff_sma38_80_atr"] = (sma38 - sma80) / atr
    feat["feat_dist_vwap_atr"] = (c - vw) / atr
    sma38_shifted = np.roll(sma38, 3)
    sma38_shifted[:3] = np.nan
    feat["feat_sma38_slope"] = (sma38 - sma38_shifted) / atr
    feat["feat_rsi21"] = rsi
    rsi_shifted = np.roll(rsi, 1)
    rsi_shifted[0] = np.nan
    feat["feat_rsi21_diff"] = rsi - rsi_shifted
    feat["feat_cross_sma"] = cross_sma
    feat["feat_adx14"] = adx
    feat["feat_stoch_k"] = stoch_k
    feat["feat_stoch_d"] = stoch_d
    feat["feat_rel_volume"] = v / vol_sma20

    for k, val in feat.items():
        df[k] = val
    df = df.replace([np.inf, -np.inf], np.nan)
    return df, bool(df.iloc[0:0].empty)


def load_model(manifest):
    ckpt = torch.load(PACKAGE_ROOT / "artifacts" / "turning_point_mlp.pt",
                      map_location="cpu", weights_only=False)
    scaler = joblib.load(PACKAGE_ROOT / "artifacts" / "feature_scaler.joblib")
    feature_cols = list(ckpt["feature_cols"])
    manifest_cols = [o["key"] for o in manifest["outputs"] if o["key"].startswith("prob_")]
    model = TurningPointMLP(
        in_features=len(feature_cols),
        hidden_dims=ckpt["hidden_dims"],
        dropout=ckpt["dropout"],
        num_classes=3,
    )
    model.load_state_dict(ckpt["model_state_dict"])
    model.eval()
    return ckpt, scaler, feature_cols, model


def run(request, manifest, model_bundle):
    t0 = time.time()
    bars = request.get("bars") or []
    min_bars = int(manifest["inputs"]["min_bars"])
    if len(bars) < min_bars:
        raise ValueError(f"Zu wenige Bars ({len(bars)} < {min_bars})")
    df = pd.DataFrame(bars)
    for col in ("t", "o", "h", "l", "c", "v"):
        if col not in df.columns:
            raise ValueError(f"Pflichtspalte fehlt: {col}")
    warnings = []
    if "vw" not in df.columns or df["vw"].isna().all():
        df["vw"] = df["c"]
        warnings.append("vw fehlt – Close als VWAP verwendet")
    else:
        df["vw"] = df["vw"].fillna(df["c"])
    df, _ = compute_features(df)

    ckpt, scaler, feature_cols, model = model_bundle
    missing = [c for c in feature_cols if c not in df.columns]
    if missing:
        raise ValueError("Feature-Spalten fehlen: " + ", ".join(missing))
    X = df[feature_cols].to_numpy(dtype=np.float32)
    valid = np.isfinite(X).all(axis=1)
    X = np.where(np.isfinite(X), X, 0.0)
    Xs = scaler.transform(X)
    Xs = np.nan_to_num(Xs, nan=0.0, posinf=0.0, neginf=0.0)

    probs = np.zeros((len(df), 3), dtype=np.float32)
    if valid.any():
        with torch.no_grad():
            logits = model(torch.tensor(Xs[valid], dtype=torch.float32))
            probs[valid] = torch.softmax(logits, dim=-1).numpy()

    ev = manifest.get("evaluation") or {}
    params = request.get("params") or {}
    threshold = float(params.get("threshold", ev.get("threshold", ckpt.get("best_threshold", 0.5))))
    cooldown = int(params.get("cooldown_bars", ev.get("cooldown_bars", ckpt.get("cooldown_bars", 5))))
    raw_idx = suppress_signal_clusters(probs, threshold, cooldown_bars=1)
    filt_idx = suppress_signal_clusters(probs, threshold, cooldown_bars=cooldown)
    raw_idx = np.where(valid, raw_idx, 1)
    filt_idx = np.where(valid, filt_idx, 1)

    def prob_list(col):
        return [float(probs[i, col]) if valid[i] else None for i in range(len(df))]

    confidence = [float(probs[i].max()) if valid[i] else None for i in range(len(df))]
    outputs = {
        "prob_high": prob_list(0),
        "prob_neutral": prob_list(1),
        "prob_low": prob_list(2),
        "signal": [int(CLASS_MAP[int(i)]) for i in filt_idx],
        "raw_signal": [int(CLASS_MAP[int(i)]) for i in raw_idx],
        "confidence": confidence,
        "valid_features": [bool(x) for x in valid],
    }
    response = {
        "schema": "rhcharting.model-output",
        "schema_version": 1,
        "model_id": manifest["id"],
        "model_version": manifest["version"],
        "bars": len(bars),
        "outputs": outputs,
        "warnings": warnings,
        "meta": {
            "runtime_ms": int((time.time() - t0) * 1000),
            "threshold": threshold,
            "cooldown_bars": cooldown,
            "valid_bars": int(valid.sum()),
            "signals": int((filt_idx != 1).sum()),
        },
    }
    return response


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--request", required=True)
    ap.add_argument("--response", required=True)
    args = ap.parse_args()
    try:
        manifest = json.loads((PACKAGE_ROOT / "model.json").read_text(encoding="utf-8"))
        request = json.loads(Path(args.request).read_text(encoding="utf-8"))
        bundle = load_model(manifest)
        response = run(request, manifest, bundle)
        Path(args.response).write_text(
            json.dumps(response, ensure_ascii=False, allow_nan=False), encoding="utf-8"
        )
    except Exception as e:  # noqa: BLE001
        print(f"Adapter-Fehler: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
