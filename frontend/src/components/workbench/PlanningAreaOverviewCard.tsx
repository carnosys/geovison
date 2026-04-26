import { ParcelMap } from '../map/ParcelMap';

interface PlanningAreaOverviewCardProps {
  selectedParcelIds: string[];
  totalLoadedParcels: number;
  primarySelectedParcelId: string | null;
  selectedNearbyRadius: number | null;
  primaryConstraint: string;
  constrainedParcels: string;
  protectedParcels: string;
  multiConstraintParcels: string;
  onParcelSelect: (parcelId: string, properties: any, feature: any) => void;
  onBulkParcelSelect: (parcelIds: string[], featureById: Map<string, any>) => void;
  onFeaturesLoaded: (features: any[]) => void;
  onNearbyRadiusSelect: (radiusM: number) => void;
  isNearbyLoading: boolean;
  nearbyStatusMessage: string | null;
  nearbyErrorMessage: string | null;
}

const EMPTY_SCORES = new Map();
const NEARBY_RADII = [
  { label: '100m', value: 100 },
  { label: '250m', value: 250 },
  { label: '500m', value: 500 },
  { label: '1km', value: 1000 },
];

export function PlanningAreaOverviewCard({
  selectedParcelIds,
  totalLoadedParcels,
  primarySelectedParcelId,
  selectedNearbyRadius,
  primaryConstraint,
  constrainedParcels,
  protectedParcels,
  multiConstraintParcels,
  onParcelSelect,
  onBulkParcelSelect,
  onFeaturesLoaded,
  onNearbyRadiusSelect,
  isNearbyLoading,
  nearbyStatusMessage,
  nearbyErrorMessage,
}: PlanningAreaOverviewCardProps) {
  return (
    <section className="workbench-card workbench-map-card">
      <header className="workbench-section-header">
        <div>
          <h2 className="workbench-section-title">Planning Area Overview</h2>
          <p className="workbench-section-description">
            Neutral parcel workspace for selection, scoping, and workflow handoff.
          </p>
        </div>
      </header>

      {/* Pill group with consistent 28px height sizing */}
      <div className="workbench-map-meta">
        <span className="pill pill--default">Dataset: parcels_env_risk_clipped.geojson</span>
        <span className="pill pill--secondary">Source: Static GeoJSON</span>
        <span className="pill pill--primary">Loaded Parcels: {totalLoadedParcels || '—'}</span>
        <span className="pill pill--default">Primary Constraint: {primaryConstraint}</span>
        <span className="pill pill--warning">Constrained Parcels: {constrainedParcels}</span>
        <span className="pill pill--primary">Protected Parcels: {protectedParcels}</span>
        <span className="pill pill--warning">
          Multi-Constraint Parcels: {multiConstraintParcels}
        </span>
      </div>

      <div className="workbench-nearby-controls">
        <div className="workbench-section-description">
          Select nearby parcels around the primary parcel using Redis GEO centroid lookup.
        </div>
        <div className="btn-group btn-group--compact">
          {NEARBY_RADII.map((radius) => (
            <button
              key={radius.value}
              type="button"
              className={`btn ${selectedNearbyRadius === radius.value ? 'btn--primary' : 'btn--secondary'} btn--sm`}
              onClick={() => onNearbyRadiusSelect(radius.value)}
              disabled={!primarySelectedParcelId || isNearbyLoading}
              aria-pressed={selectedNearbyRadius === radius.value}
            >
              {isNearbyLoading ? 'Selecting...' : radius.label}
            </button>
          ))}
        </div>
        <div className="workbench-nearby-feedback">
          {nearbyStatusMessage ? <span className="pill pill--primary">{nearbyStatusMessage}</span> : null}
          {nearbyErrorMessage ? <span className="pill pill--warning">{nearbyErrorMessage}</span> : null}
          {!primarySelectedParcelId ? (
            <span className="pill pill--muted">Pick a primary parcel to enable nearby selection.</span>
          ) : null}
        </div>
      </div>

      <div className="workbench-map-frame">
        <ParcelMap
          geoJsonUrl="/parcels_env_risk_clipped.geojson"
          scoresById={EMPTY_SCORES}
          colorMode="neutral"
          selectedParcelIds={selectedParcelIds}
          onParcelSelect={onParcelSelect}
          onBulkParcelSelect={onBulkParcelSelect}
          onFeaturesLoaded={onFeaturesLoaded}
          enableRightDragBulkSelect
          autoFitToData
          lockViewportToData
        />
      </div>
    </section>
  );
}
