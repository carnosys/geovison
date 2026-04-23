import React from 'react';
import { AgentStepStatus } from '../../types';
import { CheckCircle, Circle, Loader, AlertCircle, Leaf, Building2, Map, Brain } from 'lucide-react';

interface AgentTimelineProps {
  steps: AgentStepStatus[];
}

const AGENT_ICONS: Record<string, React.ElementType> = {
  orchestrator:        Brain,
  analyze_environment: Leaf,
  query_zoning:        Building2,
  optimize_land_use:   Map,
  explain_risk:        Brain,
};

const AGENT_COLORS: Record<string, string> = {
  orchestrator:        '#4FFFA7',
  analyze_environment: '#4FFFA7',
  query_zoning:        '#3BC7F5',
  optimize_land_use:   '#FFB86C',
  explain_risk:        '#B48EFF',
};

function StatusIcon({ status }: { status: AgentStepStatus['status'] }) {
  const size = 16;
  if (status === 'done')    return <CheckCircle size={size} color="#4FFFA7" />;
  if (status === 'running') return <Loader size={size} color="#FFB86C" style={{ animation: 'spin 1s linear infinite' }} />;
  if (status === 'skipped') return <AlertCircle size={size} color="#666" />;
  return <Circle size={size} color="#444" />;
}

export function AgentTimeline({ steps }: AgentTimelineProps) {
  if (steps.length === 0) return null;

  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 12,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 0,
    }}>
      <div style={{ fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 }}>
        Agent Pipeline
      </div>
      {steps.map((step, idx) => {
        const Icon = AGENT_ICONS[step.agent] ?? Brain;
        const color = AGENT_COLORS[step.agent] ?? '#4FFFA7';
        const isLast = idx === steps.length - 1;

        return (
          <div key={step.agent} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            {/* Timeline line */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 24 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%',
                background: step.status === 'pending' ? 'rgba(255,255,255,0.05)' : `${color}20`,
                border: `1.5px solid ${step.status === 'pending' ? '#333' : color}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.3s ease',
              }}>
                <Icon size={12} color={step.status === 'pending' ? '#555' : color} />
              </div>
              {!isLast && (
                <div style={{
                  width: 1.5, flexGrow: 1, minHeight: 20,
                  background: step.status === 'done' ? `${color}60` : 'rgba(255,255,255,0.08)',
                  margin: '4px 0',
                  transition: 'background 0.3s ease',
                }} />
              )}
            </div>

            {/* Content */}
            <div style={{ paddingBottom: isLast ? 0 : 16, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <span style={{
                  fontSize: 13,
                  fontWeight: 500,
                  color: step.status === 'pending' ? '#555' : '#e0e0e0',
                  transition: 'color 0.3s',
                }}>
                  {step.label}
                </span>
                <StatusIcon status={step.status} />
              </div>

              {step.status === 'running' && (
                <div style={{ fontSize: 11, color: '#888', fontStyle: 'italic' }}>Running…</div>
              )}

              {step.status === 'done' && step.result && (
                <StepResult agent={step.agent} result={step.result} />
              )}
            </div>
          </div>
        );
      })}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

function StepResult({ agent, result }: { agent: string; result: Record<string, any> }) {
  if (agent === 'analyze_environment' && result.results) {
    const risks: number[] = result.results.map((r: any) => r.environmental_risk ?? 0);
    const avg = risks.reduce((a, b) => a + b, 0) / (risks.length || 1);
    return (
      <div style={{ fontSize: 11, color: '#4FFFA7', marginTop: 2 }}>
        {risks.length} parcels · avg risk {(avg * 100).toFixed(0)}%
      </div>
    );
  }
  if (agent === 'query_zoning' && result.chunks_retrieved !== undefined) {
    return (
      <div style={{ fontSize: 11, color: '#3BC7F5', marginTop: 2 }}>
        {result.chunks_retrieved} regulation chunks retrieved
      </div>
    );
  }
  if (agent === 'optimize_land_use' && result.plans) {
    return (
      <div style={{ fontSize: 11, color: '#FFB86C', marginTop: 2 }}>
        {result.plans.length} Pareto-optimal plans generated
      </div>
    );
  }
  if (agent === 'explain_risk' && result.explanations) {
    return (
      <div style={{ fontSize: 11, color: '#B48EFF', marginTop: 2 }}>
        {result.explanations.length} parcel(s) explained
      </div>
    );
  }
  if (result.error) {
    return <div style={{ fontSize: 11, color: '#ff6b6b', marginTop: 2 }}>{result.error}</div>;
  }
  return null;
}
