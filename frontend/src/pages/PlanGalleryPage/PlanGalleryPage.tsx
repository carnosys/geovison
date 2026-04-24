/**
 * PlanGalleryPage Component
 * =========================
 * Page for browsing generated land-use plans, comparing alternatives,
 * and visualizing plan outcomes on the map.
 * 
 * @component
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  SpatialAssignmentExplanation,
  SpatialOptimizationPlan,
} from '../../types';
import { getOverlayCandidatePlanId, resolveOverlayPlanId } from '../../utils/overlayPlanResolver';
import { toast } from 'sonner';
import { usePlannerSettings } from '../../context/PlannerSettingsContext';
import { usePlannerWorkspace } from '../../context/PlannerWorkspaceContext';
import { apiClient } from '../../utils/api';
import './PlanGalleryPage.css';

/** Props for the PlanGalleryPage component */
interface PlanGalleryPageProps {
  metrics: Metrics;
  simulationTime: number;
  zones: LandUseZone[];
  selectedRegion: string;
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

/** Convert objective name to readable label */
function toReadableObjectiveLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatAssignmentUseLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatPercentScore(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${(value * 100).toFixed(0)}%`;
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
}: PlanGalleryPageProps) {
  const { settings } = usePlannerSettings();
  const {
    generatedPlans,
    objectiveNames,
    activePlanIndex,
    latestOptimization,
    loadedFeatureById,
    totalLoadedParcels,
    registerLoadedParcelFeatures,
    setActivePlanIndex,
  } = usePlannerWorkspace();
  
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
  const [hoveredPlanParcel, setHoveredPlanParcel] = useState<{
    apn: string;
    assignedUse: LandUseAssignment;
  } | null>(null);
  const [pinnedPlanParcel, setPinnedPlanParcel] = useState<{
    apn: string;
    assignedUse: LandUseAssignment | null;
  } | null>(null);
  const [assignmentExplanation, setAssignmentExplanation] =
    useState<SpatialAssignmentExplanation | null>(null);
  const [isLoadingAssignmentExplanation, setIsLoadingAssignmentExplanation] = useState(false);
  const [assignmentExplanationMessage, setAssignmentExplanationMessage] = useState<string | null>(
    null
  );
  const assignmentRequestIdRef = useRef(0);

  useEffect(() => {
    assignmentRequestIdRef.current += 1;
    setHoveredPlanParcel(null);
    setPinnedPlanParcel(null);
    setAssignmentExplanation(null);
    setAssignmentExplanationMessage(null);
    setIsLoadingAssignmentExplanation(false);
  }, [selectedPlan]);

  const handlePlanParcelHover = useCallback(
    (apn: string | null) => {
      if (!apn) {
        setHoveredPlanParcel(null);
        return;
      }

      const assignedUse = selectedPlanAssignments.get(apn);
      if (!assignedUse) {
        setHoveredPlanParcel(null);
        return;
      }

      setHoveredPlanParcel({ apn, assignedUse });
    },
    [selectedPlanAssignments]
  );

  const handlePlanParcelSelect = useCallback(
    (apn: string, properties: any, feature: any) => {
      const assignedUse = selectedPlanAssignments.get(apn);
      const nextRequestId = assignmentRequestIdRef.current + 1;
      assignmentRequestIdRef.current = nextRequestId;
      setPinnedPlanParcel({ apn, assignedUse: assignedUse ?? null });
      setAssignmentExplanation(null);

      if (!assignedUse) {
        setIsLoadingAssignmentExplanation(false);
        setAssignmentExplanationMessage(`Parcel ${apn} is not assigned in the selected plan.`);
        return;
      }

      setAssignmentExplanationMessage(null);
      setIsLoadingAssignmentExplanation(true);

      const loadedFeature = loadedFeatureById.get(apn);
      const parcelProperties =
        properties ?? feature?.properties ?? loadedFeature?.properties ?? {};

      void apiClient
        .explainSpatialAssignment({
          parcel_id: apn,
          parcel_properties: parcelProperties,
          assigned_use: assignedUse,
          target_mix: latestOptimization?.settings?.target_mix ?? {},
        })
        .then((result) => {
          if (assignmentRequestIdRef.current !== nextRequestId) return;
          setAssignmentExplanation(result);
          setAssignmentExplanationMessage(null);
        })
        .catch((error: any) => {
          if (assignmentRequestIdRef.current !== nextRequestId) return;
          const message =
            typeof error?.message === 'string'
              ? error.message
              : 'Failed to load assignment explanation.';
          setAssignmentExplanation(null);
          setAssignmentExplanationMessage(message);
        })
        .finally(() => {
          if (assignmentRequestIdRef.current !== nextRequestId) return;
          setIsLoadingAssignmentExplanation(false);
        });
    },
    [latestOptimization?.settings?.target_mix, loadedFeatureById, selectedPlanAssignments]
  );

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

      addSectionTitle('Performance Indicators');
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
              No plans yet. Generate plans from the Environmental Agent to view them here.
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
                      onClick={() => setActivePlanIndex(index)}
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
                  Total parcels loaded: {totalLoadedParcels} | mapped assignments: {mappedAssignmentsCount}/{selectedPlanAssignmentCount}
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
                  onParcelHover={handlePlanParcelHover}
                  onParcelSelect={handlePlanParcelSelect}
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
                  onFeaturesLoaded={registerLoadedParcelFeatures}
                  onParcelHover={handlePlanParcelHover}
                  onParcelSelect={handlePlanParcelSelect}
                  autoFitToData={true}
                  lockViewportToData={true}
                />
              )}
              {hoveredPlanParcel && (
                <div className="plan-assignment-hover" aria-live="polite">
                  <div className="plan-assignment-hover__label">Assigned Parcel</div>
                  <div className="plan-assignment-hover__apn">{hoveredPlanParcel.apn}</div>
                  <div className="plan-assignment-hover__use">
                    {formatAssignmentUseLabel(hoveredPlanParcel.assignedUse)}
                  </div>
                </div>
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

            {/* Pinned Assignment Explanation */}
            <div className="plan-assignment-explanation">
              <div className="plan-assignment-explanation__header">
                <div>
                  <h3 className="plan-assignment-explanation__title">
                    Assignment Explanation
                  </h3>
                  <p className="plan-assignment-explanation__subtitle">
                    Click an assigned parcel in the selected plan map.
                  </p>
                </div>
                {pinnedPlanParcel?.assignedUse && (
                  <span className="plan-assignment-explanation__badge">
                    {formatAssignmentUseLabel(pinnedPlanParcel.assignedUse)}
                  </span>
                )}
              </div>

              {isLoadingAssignmentExplanation ? (
                <p className="plan-assignment-explanation__state">
                  Loading explanation for parcel {pinnedPlanParcel?.apn}...
                </p>
              ) : assignmentExplanationMessage ? (
                <p className="plan-assignment-explanation__state">
                  {assignmentExplanationMessage}
                </p>
              ) : assignmentExplanation ? (
                <div className="plan-assignment-explanation__body">
                  <div className="plan-assignment-explanation__parcel">
                    Parcel {assignmentExplanation.parcel_id ?? pinnedPlanParcel?.apn}
                  </div>
                  <p className="plan-assignment-explanation__headline">
                    {assignmentExplanation.headline}
                  </p>
                  <div className="plan-assignment-explanation__metrics">
                    <div>
                      <span>Best use</span>
                      <strong>
                        {formatAssignmentUseLabel(assignmentExplanation.best_suitability_use)}
                      </strong>
                    </div>
                    <div>
                      <span>Risk</span>
                      <strong>{assignmentExplanation.risk_level}</strong>
                    </div>
                    <div>
                      <span>Assigned score</span>
                      <strong>
                        {formatPercentScore(assignmentExplanation.scores.assigned_use_score)}
                      </strong>
                    </div>
                    <div>
                      <span>Environmental risk</span>
                      <strong>
                        {formatPercentScore(assignmentExplanation.scores.environmental_risk)}
                      </strong>
                    </div>
                  </div>
                  {assignmentExplanation.reasons.length > 0 && (
                    <div className="plan-assignment-explanation__details">
                      <div className="plan-assignment-explanation__details-title">Reasons</div>
                      <ul>
                        {assignmentExplanation.reasons.slice(0, 3).map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {assignmentExplanation.warnings.length > 0 && (
                    <div className="plan-assignment-explanation__details plan-assignment-explanation__details--warning">
                      <div className="plan-assignment-explanation__details-title">Warnings</div>
                      <ul>
                        {assignmentExplanation.warnings.slice(0, 2).map((warning) => (
                          <li key={warning}>{warning}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="plan-assignment-explanation__state">
                  Hover parcels for quick assignment context. Click one to pin the full explanation.
                </p>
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
                {generatedPlans.map((plan, index) => {
                  const mix = computeMix(plan);
                  const objectiveTotal = plan.objectives.reduce((sum, value) => sum + value, 0);
                  const isActive = index === activePlanIndex;

                  return (
                    <div
                      key={`compare-${index}`}
                      className={`comparison-card ${isActive ? 'comparison-card--active' : ''}`}
                    >
                      <div className="comparison-card__header">
                        <button
                          type="button"
                          onClick={() => setActivePlanIndex(index)}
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

                      <div
                        className="objective-score"
                        title="Combined objective value used for quick reference across all optimization criteria."
                      >
                        Composite Objective Score: {objectiveTotal.toFixed(4)}
                      </div>

                      <div className="objectives-list">
                        {plan.objectives.map((value, objectiveIndex) => {
                          const rawObjectiveName =
                            objectiveNames[objectiveIndex] || `objective_${objectiveIndex}`;
                          const objectiveMeta = getObjectiveMeta(rawObjectiveName);
                          return (
                            <div key={objectiveIndex} className="objective-item">
                              <span title={objectiveMeta.description}>{objectiveMeta.label}</span>
                              <span>{value.toFixed(4)}</span>
                            </div>
                          );
                        })}
                      </div>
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
