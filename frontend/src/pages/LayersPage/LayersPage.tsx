/**
 * LayersPage Component
 * ======================
 * Page for exploring map layers with integrated zoning chat assistant.
 * Features a split view with parcel map on the left and RAG chat on the right.
 * 
 * @component
 */

import { useState } from 'react';
import { DashboardLayout } from '../../layouts/DashboardLayout/DashboardLayout';
import { ParcelMap } from '../../components/map/ParcelMap';
import { Metrics, LandUseZone } from '../../types';
import { ZoningChatPanel } from '../../components/chat/ZoningChatPanel/ZoningChatPanel';
import { ParcelInfoSidebar } from '../../components/sidebar/ParcelInfoSidebar/ParcelInfoSidebar';
import { toast } from 'sonner';
import { usePlannerSettings } from '../../context/PlannerSettingsContext';
import './LayersPage.css';

/** Props for the LayersPage component */
interface LayersPageProps {
  metrics: Metrics;
  simulationTime: number;
  zones: LandUseZone[];
  selectedRegion: string;
}

/**
 * LayersPage component.
 * Provides a split-view interface with the parcel map and zoning chat assistant.
 */
export function LayersPage({
  metrics,
  simulationTime,
  zones,
  selectedRegion,
}: LayersPageProps) {
  const { settings } = usePlannerSettings();
  const [selectedParcelApn, setSelectedParcelApn] = useState<string | null>(null);
  const [selectedParcelProps, setSelectedParcelProps] = useState<any | null>(null);
  const [autoQueryTrigger, setAutoQueryTrigger] = useState<number>(0);

  return (
    <DashboardLayout
      metrics={metrics}
      simulationTime={simulationTime}
      zones={zones}
      selectedRegion={selectedRegion}
    >
      <div className="layers-page">
        <div className="layers-page__content">
          <header className="layers-page__header">
            <h1 className="layers-page__title">Layers & Zoning Assistant</h1>
            <p className="layers-page__description">
              Click parcels on the map to get instant zoning information in the chat.
            </p>
          </header>

          {/* Split View: 50% Map, 50% Chat */}
          <div className="layers-page__split-view">
            {/* Map Section */}
            <section className="layers-panel">
              <div className="layers-panel__header">
                <h2 className="layers-panel__title">
                  <span className="layers-panel__title-dot layers-panel__title-dot--green" />
                  Parcel Map
                </h2>
              </div>
              <div className="layers-panel__content">
                <ParcelMap
                  geoJsonUrl="/parcels_unified.geojson"
                  fallbackGeoJsonUrl="/parcels_env_risk_clipped.geojson"
                  scoresById={new Map()}
                  colorMode="environmental_risk"
                  selectedParcelIds={selectedParcelApn ? [selectedParcelApn] : []}
                  onlyWithZoning={true}
                  zoningProperty="ZONING_CODE"
                  zoningExcludeValues={['', 'UNKNOWN', null, undefined]}
                  onParcelSelect={(apn, props) => {
                    setSelectedParcelApn(apn);
                    setSelectedParcelProps(props);

                    if (settings.regulatoryGuidance.showParcelTagNotifications) {
                      toast.success(`Parcel ${apn} tagged`, {
                        description: 'Regulatory guidance available in chat',
                        duration: 2000,
                      });
                    }

                    if (settings.regulatoryGuidance.autoFetchParcelGuidance) {
                      // Trigger auto-query in ZoningChatPanel
                      setAutoQueryTrigger((prev) => prev + 1);
                    }
                  }}
                />
              </div>
            </section>

            {/* Chat Section */}
            <section className="layers-panel">
              <div className="layers-panel__header">
                <h2 className="layers-panel__title">
                  <span className="layers-panel__title-dot layers-panel__title-dot--cyan" />
                  Zoning RAG Assistant
                </h2>
              </div>
              <div className="layers-panel__content">
                <ZoningChatPanel
                  selectedApn={selectedParcelApn}
                  selectedProps={selectedParcelProps}
                  autoQueryTrigger={autoQueryTrigger}
                />
              </div>
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
