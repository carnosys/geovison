/**
 * PlanGalleryPage Component
 * =========================
 * Page for browsing generated land-use plans, comparing alternatives,
 * and visualizing plan outcomes on the map.
 * 
 * @component
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DashboardLayout } from '../../layouts/DashboardLayout/DashboardLayout';
import { ParcelMap } from '../../components/map/ParcelMap';
import { DeckGLMap } from '../../components/map/DeckGLMap/DeckGLMap';
import { SpatialMapLegend } from '../../components/map';
import type {
  LandUseAssignment,
  Metrics,
  LandUseZone,
  ReferenceMapLayerVisibility,
  SpatialOverlayLayerKey,
  SpatialOverlayVisibility,
  SpatialOptimizationPlan,
  PlanningMetrics,
  CurrentStatePlanningMetrics,
} from '../../types';
import { getOverlayCandidatePlanId, resolveOverlayPlanId } from '../../utils/overlayPlanResolver';
import { toast } from 'sonner';
import { usePlannerSettings } from '../../context/PlannerSettingsContext';
import './PlanGalleryPage.css';

/** Props for the PlanGalleryPage component */
interface PlanGalleryPageProps {
  metrics: Metrics;
  simulationTime: number;
  zones: LandUseZone[];
  selectedRegion: string;
  generatedPlans: SpatialOptimizationPlan[];
  objectiveNames: string[];
  currentState?: CurrentStatePlanningMetrics;
  activePlanIndex: number;
  onActivePlanIndexChange: (index: number) => void;
}

const EMPTY_SCORES = new Map();

const OVERLAY_LAYER_KEYS: SpatialOverlayLayerKey[] = [
  'roads',
  'networks',
  'blocks',
  'green',
  'buildings',
  'plots',
  'density',
];

const OVERLAY_LAYER_LABELS: Record<SpatialOverlayLayerKey, string> = {
  roads: 'Roads',
  networks: 'Networks',
  blocks: 'Blocks',
  green: 'Green Areas',
  buildings: 'Buildings',
  plots: 'Plots',
  density: 'Density',
};

const DEFAULT_OVERLAY_VISIBILITY: SpatialOverlayVisibility = {
  roads: true,
  networks: true,
  blocks: true,
  green: true,
  buildings: false,
  plots: false,
  density: false,
};

const EMPTY_REFERENCE_LAYER_VISIBILITY: ReferenceMapLayerVisibility = {
  municipal_boundaries: false,
  zoning_base_sd: false,
  zoning_unincorporated: false,
  general_plan_land_use_sd: false,
};

// Simple 3D toggle hook
function use3DMapToggle() {
  const [use3D, setUse3D] = useState(false);
  const toggle = () => setUse3D((v) => !v);
  return { use3D, toggle };
}

const LAND_USE_TERM_META: Record<LandUseAssignment, { label: string; description: string }> = {
  residential: {
    label: 'Housing',
    description: 'Share of parcels allocated for residential neighborhoods and homes.',
  },
  commercial: {
    label: 'Commerce & Services',
    description: 'Share of parcels allocated for business, retail, and service activity.',
  },
  industrial: {
    label: 'Employment & Industry',
    description: 'Share of parcels allocated for production, warehousing, and industrial jobs.',
  },
  green: {
    label: 'Parks & Open Space',
    description: 'Share of parcels allocated for green areas, recreation, and ecological space.',
  },
};

const OBJECTIVE_TERM_META: Record<string, { label: string; description: string }> = {
  zoning_violation_penalty: {
    label: 'Zoning Compliance Gap',
    description: 'Penalty for assignments that conflict with zoning constraints. Lower is better.',
  },
  mean_suitability_loss: {
    label: 'Site Suitability Mismatch',
    description: 'Average mismatch between assigned land use and parcel suitability. Lower is better.',
  },
  environmental_risk_exposure: {
    label: 'Environmental Exposure Impact',
    description: 'Total exposure of the plan to environmental risk. Lower is better.',
  },
  fragmentation_penalty: {
    label: 'Land-Use Fragmentation',
    description: 'Penalty for fragmented, discontinuous land-use patterns. Lower is better.',
  },
  land_use_balance_penalty: {
    label: 'Mix Balance Deviation',
    description: 'Difference between actual land-use mix and target mix. Lower is better.',
  },
};

const LAND_USE_REPORT_COLORS: Record<LandUseAssignment, [number, number, number]> = {
  residential: [59, 199, 245],
  commercial: [255, 184, 108],
  industrial: [239, 68, 68],
  green: [79, 255, 167],
};

/** Format timestamp for display */
function formatTimestamp(date: Date): string {
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Format objective value */
function formatObjectiveValue(value: number): string {
  if (!Number.isFinite(value)) return 'N/A';
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

function fmtTax(usd: number): string {
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M`;
  if (usd >= 1_000) return `$${Math.round(usd / 1_000)}K`;
  return `$${usd}`;
}

function Delta({ base, value, unit = '', lowerIsBetter = false }: {
  base: number; value: number; unit?: string; lowerIsBetter?: boolean;
}) {
  const diff = value - base;
  if (diff === 0) return <span style={{ color: '#8899aa', fontSize: 11 }}>—</span>;
  const positive = lowerIsBetter ? diff < 0 : diff > 0;
  const arrow = diff > 0 ? '↑' : '↓';
  const absVal = Math.abs(diff);
  const formatted = absVal >= 1000 ? `${Math.round(absVal / 1000)}K` : absVal >= 1 ? Math.round(absVal).toString() : absVal.toFixed(1);
  return (
    <span style={{ color: positive ? '#4FFFA7' : '#ef4444', fontSize: 11, fontWeight: 600 }}>
      {arrow} {formatted}{unit}
    </span>
  );
}

function PlanningMetricsCard({ pm, baseline, label }: {
  pm: PlanningMetrics; baseline?: PlanningMetrics | null; label?: string;
}) {
  const whoMet = pm.green_space_per_resident_m2 >= pm.who_green_target_m2;
  const hazardColor = pm.hazard_built_parcels === 0 ? '#4FFFA7' : pm.hazard_built_parcels <= 1 ? '#FFB86C' : '#ef4444';

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', marginTop: 8 }}>
      <MetricRow
        icon="🏠"
        label="Housing Units"
        value={pm.housing_units.toLocaleString()}
        delta={baseline ? <Delta base={baseline.housing_units} value={pm.housing_units} /> : null}
      />
      <MetricRow
        icon="👥"
        label="Est. Residents"
        value={pm.estimated_residents.toLocaleString()}
        delta={baseline ? <Delta base={baseline.estimated_residents} value={pm.estimated_residents} /> : null}
      />
      <MetricRow
        icon="🌿"
        label="Green/Resident"
        value={`${pm.green_space_per_resident_m2} m²`}
        subtext={whoMet ? '✓ WHO target met' : `WHO: ${pm.who_green_target_m2} m²`}
        valueColor={whoMet ? '#4FFFA7' : '#FFB86C'}
        delta={baseline ? <Delta base={baseline.green_space_per_resident_m2} value={pm.green_space_per_resident_m2} unit=" m²" /> : null}
      />
      <MetricRow
        icon="💰"
        label="Est. Tax/Year"
        value={fmtTax(pm.estimated_annual_tax_usd)}
        delta={baseline ? <Delta base={baseline.estimated_annual_tax_usd} value={pm.estimated_annual_tax_usd} /> : null}
      />
      <MetricRow
        icon="⚠️"
        label="Built on Hazard"
        value={`${pm.hazard_built_parcels} / ${pm.total_parcels} parcels`}
        valueColor={hazardColor}
        delta={baseline ? <Delta base={baseline.hazard_built_parcels} value={pm.hazard_built_parcels} lowerIsBetter /> : null}
      />
    </div>
  );
}

function MetricRow({ icon, label, value, subtext, valueColor, delta }: {
  icon: string; label: string; value: string; subtext?: string;
  valueColor?: string; delta?: React.ReactNode;
}) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 6, padding: '6px 8px' }}>
      <div style={{ fontSize: 10, color: '#8899aa', marginBottom: 2 }}>{icon} {label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: valueColor || '#e8f0fc' }}>{value}</span>
        {delta}
      </div>
      {subtext && <div style={{ fontSize: 10, color: valueColor || '#8899aa', marginTop: 1 }}>{subtext}</div>}
    </div>
  );
}

/** Convert objective name to readable label */
function toReadableObjectiveLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Get metadata for an objective */
function getObjectiveMeta(rawObjectiveName: string): { label: string; description: string } {
  const key = rawObjectiveName.trim().toLowerCase();
  const known = OBJECTIVE_TERM_META[key];
  if (known) return known;
  return {
    label: toReadableObjectiveLabel(rawObjectiveName),
    description: 'Optimization criterion used to compare candidate land-use plans.',
  };
}

/** Compute land use mix percentages for a plan */
function computeMix(plan: SpatialOptimizationPlan): Record<LandUseAssignment, number> {
  const counts: Record<LandUseAssignment, number> = {
    residential: 0,
    commercial: 0,
    industrial: 0,
    green: 0,
  };
  for (const assignment of plan.assignments) {
    const label = assignment.use_label as LandUseAssignment;
    if (label in counts) {
      counts[label] += 1;
    }
  }
  const total = Math.max(1, plan.assignments.length);
  return {
    residential: (counts.residential / total) * 100,
    commercial: (counts.commercial / total) * 100,
    industrial: (counts.industrial / total) * 100,
    green: (counts.green / total) * 100,
  };
}

/**
 * PlanGalleryPage component.
 * Allows users to browse and compare generated land-use plans.
 */
export function PlanGalleryPage({
  metrics,
  simulationTime,
  zones,
  selectedRegion,
  generatedPlans,
  objectiveNames,
  currentState,
  activePlanIndex,
  onActivePlanIndexChange,
}: PlanGalleryPageProps) {
  const { settings } = usePlannerSettings();
  const [totalParcels, setTotalParcels] = useState(0);
  
  const selectedPlan =
    generatedPlans.length > 0
      ? generatedPlans[Math.min(activePlanIndex, generatedPlans.length - 1)]
      : null;

  const selectedPlanAssignments = useMemo(() => {
    const assignments = new Map<string, LandUseAssignment>();
    if (!selectedPlan) return assignments;
    for (const assignment of selectedPlan.assignments) {
      const label = assignment.use_label as LandUseAssignment;
      if (
        label === 'residential' ||
        label === 'commercial' ||
        label === 'industrial' ||
        label === 'green'
      ) {
        assignments.set(assignment.parcel_id, label);
      }
    }
    return assignments;
  }, [selectedPlan]);

  const mappedAssignmentsCount = selectedPlanAssignments.size;
  const selectedPlanAssignmentCount = selectedPlan?.assignments.length ?? 0;
  const [showPlanOverlays, setShowPlanOverlays] = useState(false);
  const [overlayVisibility, setOverlayVisibility] =
    useState<SpatialOverlayVisibility>(DEFAULT_OVERLAY_VISIBILITY);
  const [planOverlayLayers, setPlanOverlayLayers] = useState<
    Partial<Record<SpatialOverlayLayerKey, any>>
  >({});
  const overlayLayerCacheRef = useRef<Map<string, any>>(new Map());
  const overlayFallbackWarningsRef = useRef<Set<string>>(new Set());
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const { use3D, toggle: toggle3D } = use3DMapToggle();

  // Load plan overlay layers
  useEffect(() => {
    if (!showPlanOverlays) {
      setPlanOverlayLayers({});
      return;
    }

    const visibleLayers = OVERLAY_LAYER_KEYS.filter((layerKey) => overlayVisibility[layerKey]);
    if (visibleLayers.length === 0) {
      setPlanOverlayLayers({});
      return;
    }

    const candidatePlanId = getOverlayCandidatePlanId(activePlanIndex);
    let cancelled = false;

    const fetchPlanOverlayLayer = async (
      planId: string,
      layerKey: SpatialOverlayLayerKey
    ): Promise<any | null> => {
      const cacheKey = `${planId}:${layerKey}`;
      const cachedLayer = overlayLayerCacheRef.current.get(cacheKey);
      if (cachedLayer) {
        return cachedLayer;
      }

      const layerUrl = `/data/geovision/spatial/layouts/${planId}/${layerKey}.geojson`;
      try {
        const response = await fetch(layerUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const payload = await response.json();
        if (!payload?.features || !Array.isArray(payload.features)) {
          throw new Error('Missing feature array');
        }
        overlayLayerCacheRef.current.set(cacheKey, payload);
        return payload;
      } catch (error) {
        console.warn('[PlanGalleryOverlay] failed to load layer', {
          planId,
          layerKey,
          layerUrl,
          error,
        });
        return null;
      }
    };

    const loadPlanOverlayLayers = async () => {
      const loaded: Partial<Record<SpatialOverlayLayerKey, any>> = {};
      const resolution = await resolveOverlayPlanId({
        candidatePlanId,
        visibleLayers,
        getLayerData: fetchPlanOverlayLayer,
      });
      const resolvedPlanId = resolution.planId;

      if (resolution.usedFallback) {
        const warningKey = `${candidatePlanId}->${resolvedPlanId}:${resolution.validationLayerKey}`;
        if (!overlayFallbackWarningsRef.current.has(warningKey)) {
          overlayFallbackWarningsRef.current.add(warningKey);
          console.warn('[PlanGalleryOverlay] using fallback overlay plan', {
            candidatePlanId,
            resolvedPlanId,
            validationLayerKey: resolution.validationLayerKey,
            reason: resolution.fallbackReason,
          });
        }
      }

      await Promise.all(
        visibleLayers.map(async (layerKey) => {
          const payload = await fetchPlanOverlayLayer(resolvedPlanId, layerKey);
          if (payload) {
            loaded[layerKey] = payload;
          }
        })
      );

      if (!cancelled) {
        setPlanOverlayLayers(loaded);
      }
    };

    loadPlanOverlayLayers();
    return () => {
      cancelled = true;
    };
  }, [showPlanOverlays, overlayVisibility, activePlanIndex]);

  /** Generate PDF report for selected plan */
  const handleGenerateReport = async () => {
    if (!selectedPlan) {
      toast.error('Select a plan before generating a report.');
      return;
    }

    setIsGeneratingReport(true);
    try {
      const { jsPDF } = await import('jspdf');
      const selectedPlanNumber = Math.min(activePlanIndex, generatedPlans.length - 1) + 1;
      const generatedAt = new Date();
      const mix = computeMix(selectedPlan);
      const objectiveTotal = selectedPlan.objectives.reduce((sum, value) => sum + value, 0);
      const activeOverlayLabels = OVERLAY_LAYER_KEYS.filter(
        (layerKey) => overlayVisibility[layerKey]
      ).map((layerKey) => OVERLAY_LAYER_LABELS[layerKey]);
      const overlaySummary = showPlanOverlays
        ? activeOverlayLabels.length > 0
          ? activeOverlayLabels.join(', ')
          : 'Enabled (no overlay layers selected)'
        : 'Disabled';
      const dominantUse = (Object.entries(mix) as Array<[LandUseAssignment, number]>).sort(
        (a, b) => b[1] - a[1]
      )[0];

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4',
      });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 48;
      const contentWidth = pageWidth - margin * 2;
      let cursorY = margin;

      const ensureSpace = (height: number) => {
        if (cursorY + height <= pageHeight - margin) return;
        doc.addPage();
        cursorY = margin;
      };

      const addSectionTitle = (title: string) => {
        ensureSpace(24);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(15, 31, 61);
        doc.text(title, margin, cursorY);
        cursorY += 18;
      };

      const addParagraph = (text: string) => {
        const lines = doc.splitTextToSize(text, contentWidth);
        ensureSpace(lines.length * 12 + 8);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(35, 53, 78);
        doc.text(lines, margin, cursorY);
        cursorY += lines.length * 12 + 6;
      };

      const addKeyValue = (label: string, value: string) => {
        ensureSpace(16);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 31, 61);
        doc.text(label, margin, cursorY);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(35, 53, 78);
        doc.text(value, margin + 180, cursorY);
        cursorY += 14;
      };

      const addDivider = () => {
        ensureSpace(16);
        doc.setDrawColor(202, 214, 233);
        doc.setLineWidth(1);
        doc.line(margin, cursorY, pageWidth - margin, cursorY);
        cursorY += 12;
      };

      doc.setFillColor(15, 31, 61);
      doc.rect(0, 0, pageWidth, 84, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(232, 240, 252);
      doc.text('Land Use Plan Report', margin, 46);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text(`Plan ${selectedPlanNumber} - Planning Summary`, margin, 66);

      cursorY = 110;
      addSectionTitle('Executive Summary');
      addParagraph(
        `This report summarizes Plan ${selectedPlanNumber} for ${selectedRegion}. ` +
          `The scenario assigns ${selectedPlan.assignments.length} parcels and prioritizes ` +
          `${LAND_USE_TERM_META[dominantUse[0]].label.toLowerCase()} (${dominantUse[1].toFixed(1)}%). ` +
          'Use this document as a decision-support brief for stakeholder discussions and policy review.'
      );
      addDivider();

      addSectionTitle('Plan Metadata');
      addKeyValue('Region', selectedRegion || 'N/A');
      addKeyValue('Report Generated', formatTimestamp(generatedAt));
      addKeyValue('Plan Identifier', `Plan ${selectedPlanNumber}`);
      addKeyValue('Total Assignments', selectedPlan.assignments.length.toString());
      addKeyValue('Mapped Assignments', `${mappedAssignmentsCount}/${selectedPlanAssignmentCount}`);
      addKeyValue('Overlay Context', overlaySummary);
      addKeyValue('Prepared By', settings.userAccount.fullName);
      addKeyValue('Role', settings.userAccount.plannerRole);
      addKeyValue('Organization', settings.userAccount.organization);
      addDivider();

      addSectionTitle('Land-Use Mix');
      (
        [
          ['residential', mix.residential],
          ['commercial', mix.commercial],
          ['industrial', mix.industrial],
          ['green', mix.green],
        ] as Array<[LandUseAssignment, number]>
      ).forEach(([key, value]) => {
        ensureSpace(22);
        const [r, g, b] = LAND_USE_REPORT_COLORS[key];
        doc.setFillColor(r, g, b);
        doc.roundedRect(margin, cursorY - 8, 10, 10, 2, 2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 31, 61);
        doc.text(LAND_USE_TERM_META[key].label, margin + 16, cursorY);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(35, 53, 78);
        doc.text(`${value.toFixed(1)}%`, pageWidth - margin - 50, cursorY);
        cursorY += 16;
      });
      addDivider();

      addSectionTitle('Planning Outcomes');
      const pm = selectedPlan.planning_metrics;
      if (pm) {
        addKeyValue('Estimated Housing Units', pm.housing_units.toLocaleString());
        addKeyValue('Estimated Residents', pm.estimated_residents.toLocaleString());
        addKeyValue('Green Space per Resident', `${pm.green_space_per_resident_m2} m² (WHO target: ${pm.who_green_target_m2} m²)`);
        addKeyValue('Est. Annual Tax Revenue', fmtTax(pm.estimated_annual_tax_usd));
        addKeyValue('Built Parcels on Hazard Land', `${pm.hazard_built_parcels} of ${pm.total_parcels}`);
        addKeyValue('Total Area', `${Math.round(pm.area_m2.total).toLocaleString()} m²`);
      }
      addDivider();

      addSectionTitle('Optimization Indicators');
      addKeyValue('Composite Objective Score', formatObjectiveValue(objectiveTotal));
      selectedPlan.objectives.forEach((value, objectiveIndex) => {
        const rawObjectiveName = objectiveNames[objectiveIndex] || `objective_${objectiveIndex}`;
        const objectiveMeta = getObjectiveMeta(rawObjectiveName);
        addKeyValue(objectiveMeta.label, formatObjectiveValue(value));
      });
      addParagraph('Interpretation: lower values generally indicate better objective performance.');

      ensureSpace(30);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(94, 112, 136);
      doc.text(
        `Prepared for ${settings.userAccount.organization} by ${settings.userAccount.fullName}. ` +
          'This report is an analytical aid and should be reviewed with planning policy context.',
        margin,
        pageHeight - margin
      );

      const timestampForFile = generatedAt.toISOString().replace(/[:]/g, '-').slice(0, 16);
      doc.save(`plan-${selectedPlanNumber}-report-${timestampForFile}.pdf`);
      toast.success(`Plan ${selectedPlanNumber} report generated.`);
    } catch (error) {
      console.error('[PlanReport] failed to generate report', error);
      toast.error('Unable to generate plan report PDF.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <DashboardLayout
      metrics={metrics}
      simulationTime={simulationTime}
      zones={zones}
      selectedRegion={selectedRegion}
    >
      <div className="plan-gallery-page custom-scrollbar">
        {/* Header */}
        <header className="gallery-header">
          <div className="gallery-header__content">
            <div className="gallery-header__title-group">
              <h1 className="gallery-header__title">Plan Gallery</h1>
              <p className="gallery-header__description">
                Browse generated plans, visualize allocations on map, and compare outcomes.
              </p>
            </div>
            <span className="gallery-header__count">Plans: {generatedPlans.length}</span>
          </div>

          {generatedPlans.length === 0 ? (
            <div className="empty-plans">
              No plans yet. Generate plans from the Home page to view them here.
            </div>
          ) : (
            <div className="plans-scroll-container">
              <div className="plans-flex">
                {generatedPlans.map((plan, index) => {
                  const mix = computeMix(plan);
                  const isActive = index === activePlanIndex;
                  return (
                    <button
                      key={`plan-card-${index}`}
                      type="button"
                      onClick={() => onActivePlanIndexChange(index)}
                      className={`plan-card ${isActive ? 'plan-card--active' : ''}`}
                      aria-pressed={isActive}
                    >
                      <span className="plan-card__title">Plan {index + 1}</span>
                      <div className="plan-card__mix">
                        <span>Res {mix.residential.toFixed(0)}%</span>
                        <span>Com {mix.commercial.toFixed(0)}%</span>
                        <span>Ind {mix.industrial.toFixed(0)}%</span>
                        <span>Green {mix.green.toFixed(0)}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </header>

        {/* Split View */}
        <div className="gallery-split-view">
          {/* Map Section */}
          <section className="map-section">
            <div className="map-section__header">
              <h2 className="map-section__title">Plan Map Visualization</h2>
              <div className="map-section__actions">
                <span className="map-section__meta">
                  Total parcels loaded: {totalParcels} | mapped assignments: {mappedAssignmentsCount}/{selectedPlanAssignmentCount}
                </span>
                <button
                  type="button"
                  onClick={toggle3D}
                  className="px-3 py-1.5 bg-[#0B1E39]/80 border border-[#4FFFA7]/40 rounded text-xs text-[#4FFFA7] hover:bg-[#4FFFA7]/10 transition-colors"
                >
                  {use3D ? '🗺️ 2D' : '🧊 3D'}
                </button>
                <button
                  type="button"
                  onClick={handleGenerateReport}
                  disabled={!selectedPlan || isGeneratingReport}
                  className="report-btn"
                  title="Generate a concise PDF summary for the currently selected plan."
                >
                  {isGeneratingReport ? 'Generating PDF...' : 'Generate Report (PDF)'}
                </button>
              </div>
            </div>
            <div className="map-wrapper map-container">
              {use3D ? (
                <DeckGLMap
                  geoJsonUrl="/parcels_env_risk_clipped.geojson"
                  scoresById={EMPTY_SCORES}
                  colorMode="land_use_plan"
                  landUsePlanByParcel={selectedPlanAssignments}
                  selectedParcelIds={Array.from(selectedPlanAssignments.keys())}
                  autoFitToData={true}
                />
              ) : (
                <ParcelMap
                  geoJsonUrl="/parcels_env_risk_clipped.geojson"
                  scoresById={EMPTY_SCORES}
                  colorMode="land_use_plan"
                  landUsePlanByParcel={selectedPlanAssignments}
                  selectedParcelIds={Array.from(selectedPlanAssignments.keys())}
                  showPlanOverlays={showPlanOverlays}
                  planOverlayLayers={planOverlayLayers}
                  onTotalParcelsCount={setTotalParcels}
                  autoFitToData={true}
                  lockViewportToData={true}
                />
              )}
              <SpatialMapLegend
                colorMode="land_use_plan"
                showPlanOverlays={showPlanOverlays}
                overlayVisibility={overlayVisibility}
                referenceLayerVisibility={EMPTY_REFERENCE_LAYER_VISIBILITY}
                anchor="top-right"
              />
            </div>
          </section>

          {/* Comparison Section */}
          <aside className="comparison-section custom-scrollbar">
            {/* Overlay Controls */}
            <div className="overlay-controls">
              <label className="overlay-toggle">
                <div className="overlay-toggle__content">
                  <div className="overlay-toggle__title">Show Plan Overlays</div>
                  <div className="overlay-toggle__description">
                    Display plan overlay visualization
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={showPlanOverlays}
                  onChange={(e) => setShowPlanOverlays(e.target.checked)}
                  className="overlay-toggle__checkbox"
                />
              </label>

              {showPlanOverlays && (
                <div className="overlay-layers">
                  <div className="overlay-layers__title">Overlay Layers</div>
                  {OVERLAY_LAYER_KEYS.map((layerKey) => (
                    <label key={layerKey} className="overlay-layer-item">
                      <span>{OVERLAY_LAYER_LABELS[layerKey]}</span>
                      <input
                        type="checkbox"
                        checked={overlayVisibility[layerKey]}
                        onChange={(e) =>
                          setOverlayVisibility((prev) => ({ ...prev, [layerKey]: e.target.checked }))
                        }
                        className="overlay-layer-item__checkbox"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Plan Comparison */}
            <h2
              className="comparison-section__title"
              title="Compare each candidate plan by land-use mix and planning performance indicators."
            >
              Plan Comparison Dashboard
            </h2>

            {generatedPlans.length === 0 ? (
              <p className="empty-plans">No plans available to compare.</p>
            ) : (
              <div className="comparison-list">
                {/* Current State Baseline */}
                {currentState && (
                  <div className="comparison-card" style={{ borderColor: '#4a5568', opacity: 0.85 }}>
                    <div className="comparison-card__header">
                      <span className="comparison-card__title" style={{ color: '#8899aa', cursor: 'default' }}>
                        Current State (Baseline)
                      </span>
                    </div>
                    <p style={{ fontSize: 11, color: '#8899aa', margin: '4px 0 8px' }}>
                      {currentState.total_hazard_parcels} of {currentState.total_parcels} parcels on hazard land.
                      All parcels currently vacant / undeveloped.
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px' }}>
                      <MetricRow icon="🏠" label="Housing Units" value="0" />
                      <MetricRow icon="💰" label="Est. Tax/Year" value="$0" />
                      <MetricRow icon="🌿" label="Green/Resident" value="0 m²" />
                      <MetricRow icon="⚠️" label="Built on Hazard" value={`0 / ${currentState.total_parcels} parcels`} valueColor="#4FFFA7" />
                    </div>
                  </div>
                )}

                {generatedPlans.map((plan, index) => {
                  const mix = computeMix(plan);
                  const isActive = index === activePlanIndex;
                  const pm = plan.planning_metrics;

                  return (
                    <div
                      key={`compare-${index}`}
                      className={`comparison-card ${isActive ? 'comparison-card--active' : ''}`}
                    >
                      <div className="comparison-card__header">
                        <button
                          type="button"
                          onClick={() => onActivePlanIndexChange(index)}
                          className="comparison-card__title"
                          title="Select this plan to preview it on the map."
                        >
                          Plan {index + 1}
                        </button>
                      </div>

                      <div className="mix-breakdown">
                        <span title={LAND_USE_TERM_META.residential.description}>
                          {LAND_USE_TERM_META.residential.label}
                        </span>
                        <span className="mix-breakdown__value">{mix.residential.toFixed(1)}%</span>
                        <span title={LAND_USE_TERM_META.commercial.description}>
                          {LAND_USE_TERM_META.commercial.label}
                        </span>
                        <span className="mix-breakdown__value">{mix.commercial.toFixed(1)}%</span>
                        <span title={LAND_USE_TERM_META.industrial.description}>
                          {LAND_USE_TERM_META.industrial.label}
                        </span>
                        <span className="mix-breakdown__value">{mix.industrial.toFixed(1)}%</span>
                        <span title={LAND_USE_TERM_META.green.description}>
                          {LAND_USE_TERM_META.green.label}
                        </span>
                        <span className="mix-breakdown__value">{mix.green.toFixed(1)}%</span>
                      </div>

                      {pm ? (
                        <PlanningMetricsCard pm={pm} baseline={currentState ?? null} />
                      ) : (
                        <div className="objective-score" style={{ fontSize: 11, color: '#8899aa' }}>
                          Planning metrics unavailable
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      </div>
    </DashboardLayout>
  );
}
