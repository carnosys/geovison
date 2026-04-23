import React, { useState, useCallback } from 'react';
import { useCopilotStream } from '../../hooks/useCopilotStream';
import { CopilotChatPanel } from '../../components/copilot/CopilotChatPanel';
import { AgentTimeline } from '../../components/copilot/AgentTimeline';
import { ExplanationDrawer } from '../../components/copilot/ExplanationDrawer';
import { DeckGLMap } from '../../components/map/DeckGLMap/DeckGLMap';
import { BarChart3, Map as MapIcon } from 'lucide-react';
import type { LandUseAssignment, ParcelSuitabilityScores } from '../../types';

const PARCEL_GEOJSON_URL = '/parcels_env_risk_clipped.geojson';
const FALLBACK_GEOJSON_URL = '/parcels_env_risk.geojson';

type RightPanelTab = 'map' | 'results';

export function CopilotPage() {
  const {
    messages,
    agentSteps,
    landUsePlan,
    explanations,
    isStreaming,
    error,
    sendQuery,
    reset,
  } = useCopilotStream();

  const [selectedParcelIds, setSelectedParcelIds] = useState<string[]>([]);
  const [allFeatures, setAllFeatures] = useState<any[]>([]);
  const [rightTab, setRightTab] = useState<RightPanelTab>('map');
  const [showExplanation, setShowExplanation] = useState(false);

  // Build scoresById from environment agent results (if any)
  const scoresById = React.useMemo<Map<string, ParcelSuitabilityScores>>(() => {
    const envStep = agentSteps.find(s => s.agent === 'analyze_environment');
    if (!envStep?.result?.results) return new Map();
    const map = new Map<string, ParcelSuitabilityScores>();
    for (const r of envStep.result.results) {
      if (r.parcel_id) {
        map.set(String(r.parcel_id), {
          residential:       r.residential       ?? 0,
          commercial:        r.commercial        ?? 0,
          industrial:        r.industrial        ?? 0,
          green:             r.green             ?? 0,
          environmental_risk: r.environmental_risk ?? 0,
        });
      }
    }
    return map;
  }, [agentSteps]);

  // Build landUsePlanByParcel from spatial optimization (if any)
  const landUsePlanByParcel = React.useMemo<Map<string, LandUseAssignment> | undefined>(() => {
    if (!landUsePlan || landUsePlan.length === 0) return undefined;
    const valid = new Set<LandUseAssignment>(['residential', 'commercial', 'industrial', 'green']);
    const map = new Map<string, LandUseAssignment>();
    for (const a of landUsePlan) {
      const use = a.use_label as LandUseAssignment;
      if (valid.has(use)) map.set(String(a.parcel_id), use);
    }
    return map.size > 0 ? map : undefined;
  }, [landUsePlan]);

  const colorMode = landUsePlanByParcel ? 'land_use_plan' : 'environmental_risk';

  const handleParcelSelect = useCallback((apn: string) => {
    setSelectedParcelIds(prev =>
      prev.includes(apn) ? prev.filter(id => id !== apn) : [...prev, apn]
    );
  }, []);

  const handleBulkSelect = useCallback(
    (parcelIds: string[]) => setSelectedParcelIds(parcelIds),
    []
  );

  const handleFeaturesLoaded = useCallback((features: any[]) => {
    setAllFeatures(features);
  }, []);

  // Gather properties of selected parcels for explanations
  const selectedParcelProps = React.useMemo(() => {
    if (!allFeatures.length || !selectedParcelIds.length) return {};
    const feat = allFeatures.find(f => {
      const props = f.properties ?? {};
      const id = props.APN || props.apn || props.parcel_id || props.PARCELID || props.id || '';
      return String(id) === selectedParcelIds[0];
    });
    return feat?.properties ?? {};
  }, [allFeatures, selectedParcelIds]);

  const handleSend = (query: string) => {
    // Gather feature properties for selected parcels
    const features = selectedParcelIds.slice(0, 20).map(pid => {
      const feat = allFeatures.find(f => {
        const props = f.properties ?? {};
        const id = props.APN || props.apn || props.parcel_id || props.PARCELID || props.id || '';
        return String(id) === pid;
      });
      return feat?.properties ?? {};
    });
    sendQuery(query, selectedParcelIds, features);
    setRightTab('results');
  };

  const hasExplanations = explanations.length > 0;

  return (
    <div style={{
      display: 'flex',
      height: '100%',
      background: '#0A1630',
      gap: 0,
      overflow: 'hidden',
    }}>
      {/* Left: Chat Panel */}
      <div style={{
        width: 380,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: '16px',
        borderRight: '1px solid rgba(255,255,255,0.06)',
      }}>
        <CopilotChatPanel
          messages={messages}
          isStreaming={isStreaming}
          error={error}
          onSend={handleSend}
          onReset={reset}
        />
      </div>

      {/* Right: Map + Results */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Tab bar */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 0,
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          padding: '0 16px',
          flexShrink: 0,
        }}>
          {([
            { id: 'map',     icon: MapIcon,  label: 'Live Map' },
            { id: 'results', icon: BarChart3, label: 'Agent Results' },
          ] as const).map(tab => (
            <button
              key={tab.id}
              onClick={() => setRightTab(tab.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '12px 16px',
                background: 'none', border: 'none', cursor: 'pointer',
                borderBottom: `2px solid ${rightTab === tab.id ? '#4FFFA7' : 'transparent'}`,
                color: rightTab === tab.id ? '#4FFFA7' : '#555',
                fontSize: 12, fontWeight: 500,
                transition: 'all 0.2s',
              }}
            >
              <tab.icon size={14} />
              {tab.label}
            </button>
          ))}

          {hasExplanations && (
            <button
              onClick={() => setShowExplanation(true)}
              style={{
                marginLeft: 'auto',
                padding: '6px 14px',
                background: 'rgba(180,142,255,0.12)',
                border: '1px solid rgba(180,142,255,0.3)',
                borderRadius: 6,
                color: '#B48EFF', fontSize: 11, cursor: 'pointer',
              }}
            >
              View Risk Explanation
            </button>
          )}

          {selectedParcelIds.length > 0 && (
            <div style={{
              marginLeft: hasExplanations ? 8 : 'auto',
              padding: '4px 10px',
              background: 'rgba(79,255,167,0.08)',
              border: '1px solid rgba(79,255,167,0.2)',
              borderRadius: 12, fontSize: 11, color: '#4FFFA7',
            }}>
              {selectedParcelIds.length} parcel{selectedParcelIds.length !== 1 ? 's' : ''} selected
            </div>
          )}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
          {/* Map tab */}
          <div style={{
            position: 'absolute', inset: 0,
            display: rightTab === 'map' ? 'block' : 'none',
          }}>
            <DeckGLMap
              geoJsonUrl={PARCEL_GEOJSON_URL}
              fallbackGeoJsonUrl={FALLBACK_GEOJSON_URL}
              scoresById={scoresById}
              colorMode={colorMode}
              landUsePlanByParcel={landUsePlanByParcel}
              selectedParcelIds={selectedParcelIds}
              onParcelSelect={handleParcelSelect}
              onBulkParcelSelect={handleBulkSelect}
              onFeaturesLoaded={handleFeaturesLoaded}
              enableRightDragBulkSelect
              autoFitToData
            />

            {/* Selection hint overlay */}
            {selectedParcelIds.length === 0 && !isStreaming && messages.length === 0 && (
              <div style={{
                position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
                background: 'rgba(10,22,48,0.85)', backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8,
                padding: '8px 16px', fontSize: 12, color: '#888',
                pointerEvents: 'none',
              }}>
                Right-click drag to select parcels, then ask a question
              </div>
            )}
          </div>

          {/* Results tab */}
          {rightTab === 'results' && (
            <div style={{
              position: 'absolute', inset: 0,
              overflowY: 'auto', padding: 16,
              display: 'flex', flexDirection: 'column', gap: 16,
            }}>
              {agentSteps.length === 0 ? (
                <EmptyResultsState />
              ) : (
                <>
                  <AgentTimeline steps={agentSteps} />
                  {landUsePlan && <LandUseSummary plan={landUsePlan} />}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Explanation Drawer */}
      {showExplanation && explanations.length > 0 && (
        <ExplanationDrawer
          explanations={explanations}
          originalProperties={selectedParcelProps}
          onClose={() => setShowExplanation(false)}
        />
      )}
    </div>
  );
}

function EmptyResultsState() {
  return (
    <div style={{
      flex: 1, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      color: '#444', gap: 12,
    }}>
      <BarChart3 size={36} color="#2a3a55" />
      <div style={{ fontSize: 13 }}>Agent results will appear here</div>
      <div style={{ fontSize: 11, color: '#333' }}>Ask a question in the chat panel to get started</div>
    </div>
  );
}

function LandUseSummary({ plan }: { plan: Array<{ parcel_id: string; use_label: string }> }) {
  const counts: Record<string, number> = {};
  for (const a of plan) {
    counts[a.use_label] = (counts[a.use_label] ?? 0) + 1;
  }
  const colors: Record<string, string> = {
    residential: '#3BC7F5',
    commercial:  '#FFB86C',
    industrial:  '#ff6b6b',
    green:       '#4FFFA7',
  };

  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.07)',
      borderRadius: 12, padding: '16px 20px',
    }}>
      <div style={{ fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 }}>
        Optimized Land-Use Plan
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {Object.entries(counts).map(([use, count]) => (
          <div key={use} style={{
            padding: '8px 14px', borderRadius: 8,
            background: `${colors[use] ?? '#888'}15`,
            border: `1px solid ${colors[use] ?? '#888'}30`,
          }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: colors[use] ?? '#888' }}>{count}</div>
            <div style={{ fontSize: 11, color: '#888', textTransform: 'capitalize' }}>{use}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, color: '#444', marginTop: 10 }}>
        Applied to map · switch to Live Map tab to view
      </div>
    </div>
  );
}
