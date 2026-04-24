"""Rule-based explanation service for parcel-level plan assignments."""

from __future__ import annotations

from typing import Any, Dict, Mapping, Optional

from services.risk_explainer import RiskExplainer

try:
    from agent.spatial_agent.spatial.geo import infer_allowed_use_labels
except Exception:  # pragma: no cover - defensive import guard
    infer_allowed_use_labels = None  # type: ignore[assignment]

try:
    from services.spatial_cache import normalize_target_mix
except Exception:  # pragma: no cover - defensive import guard
    normalize_target_mix = None  # type: ignore[assignment]


LAND_USE_LABELS = ("residential", "commercial", "industrial", "green")


def _as_float(value: Any) -> Optional[float]:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if parsed != parsed:
        return None
    return parsed


def _normalize_risk(value: Any) -> Optional[float]:
    parsed = _as_float(value)
    if parsed is None or parsed < 0.0:
        return None
    if parsed <= 1.0:
        return parsed
    if parsed <= 100.0:
        return parsed / 100.0
    return None


def _score_label(score: Optional[float]) -> str:
    if score is None:
        return "unknown"
    if score >= 0.70:
        return "high"
    if score >= 0.40:
        return "moderate"
    return "low"


def _risk_label(risk: Optional[float]) -> str:
    if risk is None:
        return "unknown"
    if risk >= 0.70:
        return "high"
    if risk >= 0.40:
        return "moderate"
    return "low"


def _get_suitability_scores(parcel_properties: Mapping[str, Any]) -> Dict[str, float]:
    scores: Dict[str, float] = {}
    for label in LAND_USE_LABELS:
        scores[label] = _normalize_risk(parcel_properties.get(label)) or 0.0
    return scores


def _get_risk(parcel_properties: Mapping[str, Any]) -> Optional[float]:
    risk = _normalize_risk(parcel_properties.get("environmental_risk"))
    if risk is not None:
        return risk
    return _normalize_risk(parcel_properties.get("xgb_risk_score"))


def _normalize_target_mix_safe(target_mix: Mapping[str, Any] | None) -> Dict[str, float]:
    raw = dict(target_mix or {})
    if not raw:
        return {}
    if normalize_target_mix is not None:
        try:
            return normalize_target_mix(raw)
        except Exception:
            pass

    filtered: Dict[str, float] = {}
    for key, value in raw.items():
        parsed = _as_float(value)
        if parsed is None or parsed < 0.0:
            continue
        normalized_key = str(key).strip().lower()
        if not normalized_key:
            continue
        filtered[normalized_key] = parsed
    total = sum(filtered.values())
    if total <= 0.0:
        return {}
    return {key: value / total for key, value in filtered.items()}


def _append_unique(items: list[str], message: str) -> None:
    if message and message not in items:
        items.append(message)


def explain_assignment(
    parcel_properties: Mapping[str, Any],
    assigned_use: str,
    target_mix: Mapping[str, float] | None = None,
) -> Dict[str, Any]:
    assigned = str(assigned_use).strip().lower()
    if assigned not in LAND_USE_LABELS:
        raise ValueError(f"Unsupported assigned use: {assigned_use}")

    properties = dict(parcel_properties or {})
    suitability_scores = _get_suitability_scores(properties)
    assigned_score = suitability_scores.get(assigned, 0.0)
    best_suitability_use = max(LAND_USE_LABELS, key=lambda label: suitability_scores.get(label, 0.0))
    best_score = suitability_scores.get(best_suitability_use, 0.0)
    risk = _get_risk(properties)
    risk_level = _risk_label(risk)
    normalized_target_mix = _normalize_target_mix_safe(target_mix)

    reasons: list[str] = []
    warnings: list[str] = []

    use_title = assigned.replace("_", " ").title()
    assigned_upper = assigned.upper()

    score_label = _score_label(assigned_score)
    if assigned_score >= 0.70:
        _append_unique(
            reasons,
            f"{use_title} suitability is high for this parcel ({assigned_score:.2f}).",
        )
    elif assigned_score >= 0.40:
        _append_unique(
            reasons,
            f"{use_title} suitability is moderate for this parcel ({assigned_score:.2f}).",
        )
    else:
        _append_unique(
            warnings,
            f"{use_title} suitability is low for this parcel ({assigned_score:.2f}).",
        )

    suitability_gap = best_score - assigned_score
    if assigned == best_suitability_use:
        _append_unique(
            reasons,
            f"{use_title} has the highest suitability score among available land-use options.",
        )
    elif suitability_gap >= 0.25:
        _append_unique(
            warnings,
            f"{use_title} was selected even though {best_suitability_use.title()} has a much higher suitability score.",
        )
    else:
        _append_unique(reasons, f"{use_title} is close to the best suitability option.")

    if risk is not None and assigned == "green" and risk >= 0.60:
        _append_unique(
            reasons,
            f"Environmental risk is {risk_level} ({risk:.2f}), so keeping this parcel as green/open space can reduce exposure.",
        )
    elif risk is not None and assigned != "green" and risk >= 0.70:
        _append_unique(
            warnings,
            f"This parcel has high environmental risk; assigning it to {assigned} may require extra review.",
        )
    elif risk is not None and assigned != "green" and risk <= 0.35:
        _append_unique(
            reasons,
            "Environmental risk is low, making built use more feasible.",
        )

    active_hazard_labels: list[str] = []
    try:
        explained = RiskExplainer().explain(properties)
        active_hazard_labels = [
            item["label"]
            for item in explained.get("contributions", [])
            if item.get("active")
        ]
    except Exception:
        active_hazard_labels = []

    if active_hazard_labels:
        hazard_text = ", ".join(active_hazard_labels[:3])
        if assigned == "green":
            _append_unique(
                reasons,
                f"Active hazard factors also support conservation/open-space treatment: {hazard_text}.",
            )
        else:
            _append_unique(
                warnings,
                f"Active hazard factors on this parcel require additional review for built use: {hazard_text}.",
            )

    allowed_uses: list[str] = []
    zoning_signal_present = any(
        properties.get(key) not in (None, "")
        for key in ("allowed_uses", "ZONING_CODE", "GP_LAND_USE", "zoning_code", "gp_land_use")
    )
    if zoning_signal_present and infer_allowed_use_labels is not None:
        try:
            inferred = infer_allowed_use_labels(properties, LAND_USE_LABELS)
            allowed_uses = [label for label in inferred if label in LAND_USE_LABELS]
        except Exception:
            allowed_uses = []

    if allowed_uses and assigned in allowed_uses:
        _append_unique(reasons, f"Zoning information appears compatible with {assigned} use.")
    elif allowed_uses and assigned not in allowed_uses:
        _append_unique(warnings, f"Zoning information may not clearly allow {assigned}.")

    target_pct = normalized_target_mix.get(assigned)
    if target_pct is not None and target_pct > 0.0:
        _append_unique(
            reasons,
            f"The selected planning scenario targets about {target_pct * 100:.0f}% {assigned} land use, so this assignment helps satisfy the target mix.",
        )

    headline_parts: list[str] = []
    if assigned == best_suitability_use and assigned_score > 0:
        headline_parts.append(f"it has {score_label} {assigned} suitability")
    elif assigned_score > 0:
        headline_parts.append(f"its suitability profile still supports {assigned}")
    if assigned == "green" and risk is not None and risk >= 0.60:
        headline_parts.append("environmental risk makes open-space treatment safer")
    elif assigned != "green" and risk is not None and risk <= 0.35:
        headline_parts.append("environmental risk is low enough for built use")
    elif target_pct is not None and target_pct > 0.0:
        headline_parts.append("the scenario mix benefits from this allocation")
    if not headline_parts:
        headline_parts.append("its parcel conditions and scenario balance favored this use")

    headline = (
        f"This parcel was assigned as {assigned_upper} mainly because "
        + " and ".join(headline_parts)
        + "."
    )

    return {
        "assigned_use": assigned,
        "headline": headline,
        "reasons": reasons,
        "warnings": warnings,
        "risk_level": risk_level,
        "best_suitability_use": best_suitability_use,
        "scores": {
            "suitability": suitability_scores,
            "assigned_use_score": assigned_score,
            "environmental_risk": risk,
            "allowed_uses": allowed_uses,
        },
    }
