import React, { useState } from 'react';
import { X } from 'lucide-react';
import { RiskExplanation, RiskContribution } from '../../types';
import { apiClient } from '../../utils/api';

const HAZARD_FLAGS = [
  { key: 'has_flood',        label: '100-yr Floodplain' },
  { key: 'has_fault',        label: 'Active Fault' },
  { key: 'has_liquefaction', label: 'Liquefaction' },
  { key: 'is_steep',         label: 'Steep Slope' },
  { key: 'is_fire_zone',     label: 'Fire Hazard' },
  { key: 'in_esa',           label: 'ESA' },
  { key: 'in_mscp',          label: 'MSCP Habitat' },
];

interface ExplanationDrawerProps {
  explanations: RiskExplanation[];
  originalProperties?: Record<string, any>;
  onClose: () => void;
}

export function ExplanationDrawer({
  explanations,
  originalProperties = {},
  onClose,
}: ExplanationDrawerProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [whatIf, setWhatIf] = useState<Record<string, number>>({});
  const [cfResult, setCfResult] = useState<{
    original_score: number;
    counterfactual_score: number;
    delta: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const explanation = explanations[selectedIdx];
  if (!explanation) return null;

  const handleToggle = (flagKey: string, current: boolean) => {
    setWhatIf(prev => ({ ...prev, [flagKey]: current ? 0 : 1 }));
    setCfResult(null);
  };

  const handleRunCounterfactual = async () => {
    if (Object.keys(whatIf).length === 0) return;
    setIsLoading(true);
    try {
      const result = await apiClient.riskCounterfactual({
        parcel_id: explanation.parcel_id,
        parcel_properties: {
          ...originalProperties,
          ...Object.fromEntries(
            explanation.contributions.map(c => [c.factor, c.active ? 1 : 0])
          ),
        },
        changes: whatIf,
      });
      setCfResult(result);
    } catch (err) {
      console.error('Counterfactual error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const effectiveFlags = Object.fromEntries(
    explanation.contributions.map(c => [c.factor, c.active ? 1 : 0])
  );
  const mergedFlags = { ...effectiveFlags, ...whatIf };

  return (
    <div style={{
      position: 'fixed', right: 0, top: 0, bottom: 0, width: 360,
      background: '#0f1c30',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRight: 'none',
      zIndex: 1000,
      display: 'flex', flexDirection: 'column',
      boxShadow: '-8px 0 32px rgba(0,0,0,0.4)',
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#e0e0e0' }}>Risk Explanation</div>
          <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>
            Factor attribution · What-if analysis
          </div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#666' }}>
          <X size={18} />
        </button>
      </div>

      {/* Parcel selector */}
      {explanations.length > 1 && (
        <div style={{ padding: '10px 20px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <select
            value={selectedIdx}
            onChange={e => { setSelectedIdx(Number(e.target.value)); setWhatIf({}); setCfResult(null); }}
            style={{
              width: '100%', background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6,
              color: '#ccc', padding: '6px 10px', fontSize: 12,
            }}
          >
            {explanations.map((ex, i) => (
              <option key={ex.parcel_id} value={i}>Parcel {ex.parcel_id}</option>
            ))}
          </select>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Score summary */}
        <div style={{
          background: 'rgba(255,255,255,0.03)', borderRadius: 10,
          padding: '14px 16px', border: '1px solid rgba(255,255,255,0.06)',
        }}>
          <div style={{ fontSize: 11, color: '#666', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>
            Risk Score
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 36, fontWeight: 700, color: riskColor(explanation.total_rule_score) }}>
              {explanation.total_rule_score.toFixed(0)}
            </span>
            <span style={{ fontSize: 13, color: '#666' }}>/100</span>
            {explanation.xgb_risk_score !== undefined && explanation.xgb_risk_score !== null && (
              <span style={{ fontSize: 11, color: '#555', marginLeft: 'auto' }}>
                XGBoost: {Number(explanation.xgb_risk_score).toFixed(1)}
              </span>
            )}
          </div>
          <RiskBar value={explanation.total_rule_score} />
        </div>

        {/* Factor breakdown */}
        <div>
          <div style={{ fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
            Factor Attribution
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {explanation.contributions.map(c => (
              <FactorRow key={c.factor} contribution={c} />
            ))}
          </div>
        </div>

        {/* What-if toggles */}
        <div>
          <div style={{ fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
            What-If Scenario
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {HAZARD_FLAGS.map(({ key, label }) => {
              const currentVal = mergedFlags[key] ?? 0;
              const isActive = currentVal === 1;
              const changed = whatIf[key] !== undefined;
              return (
                <div
                  key={key}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '8px 12px', borderRadius: 8,
                    background: changed ? 'rgba(255,184,108,0.08)' : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${changed ? 'rgba(255,184,108,0.25)' : 'rgba(255,255,255,0.06)'}`,
                    cursor: 'pointer',
                  }}
                  onClick={() => handleToggle(key, isActive)}
                >
                  <span style={{ fontSize: 12, color: '#bbb' }}>{label}</span>
                  <ToggleSwitch active={isActive} changed={changed} />
                </div>
              );
            })}
          </div>

          {Object.keys(whatIf).length > 0 && (
            <button
              onClick={handleRunCounterfactual}
              disabled={isLoading}
              style={{
                marginTop: 12, width: '100%',
                background: 'rgba(255,184,108,0.15)',
                border: '1px solid rgba(255,184,108,0.3)',
                borderRadius: 8, padding: '10px', cursor: 'pointer',
                color: '#FFB86C', fontSize: 12, fontWeight: 500,
              }}
            >
              {isLoading ? 'Computing…' : 'Run What-If Analysis'}
            </button>
          )}

          {cfResult && (
            <div style={{
              marginTop: 12, padding: '14px 16px', borderRadius: 10,
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}>
              <div style={{ fontSize: 11, color: '#666', marginBottom: 8 }}>Counterfactual Result</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, color: '#666' }}>Original</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: riskColor(cfResult.original_score) }}>
                    {cfResult.original_score.toFixed(0)}
                  </div>
                </div>
                <div style={{ fontSize: 20, color: '#444' }}>→</div>
                <div>
                  <div style={{ fontSize: 11, color: '#666' }}>Counterfactual</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: riskColor(cfResult.counterfactual_score) }}>
                    {cfResult.counterfactual_score.toFixed(0)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#666' }}>Change</div>
                  <div style={{
                    fontSize: 16, fontWeight: 700,
                    color: cfResult.delta < 0 ? '#4FFFA7' : '#ff6b6b',
                  }}>
                    {cfResult.delta > 0 ? '+' : ''}{cfResult.delta.toFixed(0)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FactorRow({ contribution }: { contribution: RiskContribution }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      opacity: contribution.active ? 1 : 0.4,
    }}>
      <div style={{
        width: 8, height: 8, borderRadius: '50%',
        background: contribution.active ? riskColor(contribution.contribution_pct * 4) : '#333',
        flexShrink: 0,
      }} />
      <div style={{ fontSize: 11, color: '#bbb', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {contribution.label}
      </div>
      <div style={{ fontSize: 11, color: '#666', flexShrink: 0 }}>
        {contribution.weight * 100}%
      </div>
      <div style={{ width: 60, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, flexShrink: 0 }}>
        {contribution.active && (
          <div style={{
            height: '100%', borderRadius: 2,
            width: `${contribution.contribution_pct / 25 * 100}%`,
            background: riskColor(contribution.contribution_pct * 4),
          }} />
        )}
      </div>
    </div>
  );
}

function RiskBar({ value }: { value: number }) {
  return (
    <div style={{ marginTop: 8, height: 5, background: 'rgba(255,255,255,0.07)', borderRadius: 3 }}>
      <div style={{
        height: '100%', borderRadius: 3,
        width: `${Math.min(value, 100)}%`,
        background: riskColor(value),
        transition: 'width 0.6s ease',
      }} />
    </div>
  );
}

function ToggleSwitch({ active, changed }: { active: boolean; changed: boolean }) {
  return (
    <div style={{
      width: 32, height: 18, borderRadius: 9,
      background: active ? (changed ? '#FFB86C' : '#4FFFA7') : 'rgba(255,255,255,0.1)',
      position: 'relative', transition: 'background 0.2s',
      border: `1px solid ${active ? 'transparent' : 'rgba(255,255,255,0.15)'}`,
    }}>
      <div style={{
        position: 'absolute', top: 2, left: active ? 14 : 2,
        width: 12, height: 12, borderRadius: '50%',
        background: active ? '#0A1630' : '#666',
        transition: 'left 0.2s',
      }} />
    </div>
  );
}

function riskColor(score: number): string {
  if (score < 20) return '#4FFFA7';
  if (score < 40) return '#a8e063';
  if (score < 60) return '#FFB86C';
  if (score < 80) return '#ff8c42';
  return '#ff6b6b';
}
