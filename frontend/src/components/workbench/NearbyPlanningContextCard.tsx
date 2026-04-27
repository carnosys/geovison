import type { NearbyParcelsResponse } from '../../types';
import { formatPercent } from '../../utils/plannerWorkspace';

interface NearbyPlanningContextCardProps {
  primarySelectedParcelId: string | null;
  selectedNearbyRadius: number | null;
  nearbyResponse: NearbyParcelsResponse | null;
  isNearbyLoading: boolean;
  nearbyErrorMessage: string | null;
}

type NearbyPlanningSummary = NonNullable<NearbyParcelsResponse['summary']>;

const HAZARD_LABELS: Array<[keyof NearbyPlanningSummary['hazard_counts'], string]> = [
  ['flood', 'Flood'],
  ['fault', 'Fault'],
  ['liquefaction', 'Liquefaction'],
  ['steep_slope', 'Steep Slope'],
  ['fire', 'Fire'],
  ['esa', 'ESA'],
  ['mscp', 'MSCP'],
];

export function NearbyPlanningContextCard({
  primarySelectedParcelId,
  selectedNearbyRadius,
  nearbyResponse,
  isNearbyLoading,
  nearbyErrorMessage,
}: NearbyPlanningContextCardProps) {
  const summary = nearbyResponse?.summary ?? null;
  const hasSelection = Boolean(primarySelectedParcelId);
  const hasSummary = Boolean(summary);
  const totalLandUse = summary
    ? Object.values(summary.land_use_counts).reduce((sum, count) => sum + count, 0)
    : 0;
  const radiusLabel =
    selectedNearbyRadius === null
      ? '—'
      : selectedNearbyRadius >= 1000
        ? `${selectedNearbyRadius / 1000}km`
        : `${selectedNearbyRadius}m`;

  return (
    <section className="workbench-card workbench-panel-card">
      <header className="workbench-section-header">
        <div>
          <h2 className="workbench-section-title">Nearby Planning Context</h2>
          <p className="workbench-section-description">
            Planner-friendly context around the current primary parcel.
          </p>
        </div>
      </header>

      {!hasSelection ? (
        <div className="workbench-empty-state">
          <div className="workbench-empty-state__title">No parcel selected</div>
          <p className="workbench-empty-state__text">
            Select a parcel to view nearby planning context.
          </p>
        </div>
      ) : isNearbyLoading ? (
        <div className="workbench-empty-state">
          <div className="workbench-empty-state__title">Loading nearby context</div>
          <p className="workbench-empty-state__text">
            Calculating parcels within {radiusLabel} of {primarySelectedParcelId}.
          </p>
        </div>
      ) : nearbyErrorMessage ? (
        <div className="workbench-empty-state">
          <div className="workbench-empty-state__title">Nearby context unavailable</div>
          <p className="workbench-empty-state__text">{nearbyErrorMessage}</p>
        </div>
      ) : !hasSummary ? (
        <div className="workbench-empty-state">
          <div className="workbench-empty-state__title">Choose a radius</div>
          <p className="workbench-empty-state__text">
            Select 100m, 250m, 500m, or 1km to summarize the surrounding parcels.
          </p>
        </div>
      ) : (
        <div className="workbench-data-stack">
          <div className="workbench-kv-grid">
            <div className="workbench-kv-item">
              <span className="workbench-kv-item__label">Center Parcel</span>
              <span className="workbench-kv-item__value">{primarySelectedParcelId ?? '—'}</span>
            </div>
            <div className="workbench-kv-item">
              <span className="workbench-kv-item__label">Radius</span>
              <span className="workbench-kv-item__value">{radiusLabel}</span>
            </div>
            <div className="workbench-kv-item">
              <span className="workbench-kv-item__label">Nearby Parcels</span>
              <span className="workbench-kv-item__value">{nearbyResponse?.count ?? 0}</span>
            </div>
            <div className="workbench-kv-item">
              <span className="workbench-kv-item__label">Average Risk</span>
              <span className="workbench-kv-item__value">{formatPercent(summary.average_risk)}</span>
            </div>
            <div className="workbench-kv-item">
              <span className="workbench-kv-item__label">High-Risk Parcels</span>
              <span className="workbench-kv-item__value">{summary.high_risk_count}</span>
            </div>
            <div className="workbench-kv-item">
              <span className="workbench-kv-item__label">Dominant Zoning</span>
              <span className="workbench-kv-item__value">{summary.dominant_zoning}</span>
            </div>
          </div>

          <div className="workbench-chip-group">
            <span className="workbench-chip-group__label">Land-Use Mix</span>
            {Object.entries(summary.land_use_counts).map(([label, rawCount]) => {
              const count = Number(rawCount) || 0;
              const share = totalLandUse > 0 ? formatPercent(count / totalLandUse) : '0%';
              const tone =
                count > 0
                  ? label === 'residential'
                    ? 'pill--primary'
                    : label === 'commercial'
                      ? 'pill--secondary'
                      : label === 'green'
                        ? 'pill--warning'
                        : 'pill--default'
                  : 'pill--muted';
              return (
                <span key={label} className={`pill ${tone}`}>
                  {label}: {count} ({share})
                </span>
              );
            })}
          </div>

          <div className="workbench-chip-group">
            <span className="workbench-chip-group__label">Hazards</span>
            {HAZARD_LABELS.map(([key, label]) => {
              const count = summary.hazard_counts[key] ?? 0;
              return (
                <span key={label} className={`pill ${count > 0 ? 'pill--warning' : 'pill--muted'}`}>
                  {label}: {count}
                </span>
              );
            })}
          </div>

          <div className="workbench-chip-group">
            <span className="workbench-chip-group__label">Zoning Mix</span>
            {Object.keys(summary.zoning_counts).length > 0 ? (
              Object.entries(summary.zoning_counts).map(([label, count]) => (
                <span key={label} className="pill pill--default">
                  {label}: {count}
                </span>
              ))
            ) : (
              <span className="pill pill--muted">No zoning labels available</span>
            )}
          </div>

          <div className="workbench-empty-state">
            <div className="workbench-empty-state__title">Planning Insight</div>
            <p className="workbench-empty-state__text">{summary.insight}</p>
          </div>

          <div className="workbench-chip-group">
            <span className="pill pill--secondary">Source: {nearbyResponse?.source ?? '—'}</span>
          </div>
        </div>
      )}
    </section>
  );
}
