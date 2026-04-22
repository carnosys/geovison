import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import DeckGL from '@deck.gl/react';
import { PolygonLayer, ScatterplotLayer } from '@deck.gl/layers';
import { TerrainLayer } from '@deck.gl/geo-layers';
import { LightingEffect, AmbientLight, DirectionalLight } from '@deck.gl/core';
import type { MapViewState } from '@deck.gl/core';
import type { LandUseAssignment, ParcelSuitabilityScores } from '../../../types';
import { Loader2 } from 'lucide-react';

interface DeckGLMapProps {
  geoJsonUrl: string;
  fallbackGeoJsonUrl?: string;
  scoresById: Map<string, ParcelSuitabilityScores>;
  colorMode:
    | 'environmental_risk'
    | 'residential'
    | 'commercial'
    | 'industrial'
    | 'green'
    | 'best'
    | 'dominant'
    | 'land_use_plan';
  onParcelSelect?: (apn: string, properties: any, feature: any) => void;
  onFeaturesLoaded?: (features: any[]) => void;
  selectedParcelIds?: string[];
  onBulkParcelSelect?: (parcelIds: string[], featureById: Map<string, any>) => void;
  enableRightDragBulkSelect?: boolean;
  landUsePlanByParcel?: Map<string, LandUseAssignment>;
  autoFitToData?: boolean;
  lockViewportToData?: boolean;
}

interface FeatureProperties {
  APN?: string;
  apn?: string;
  parcel_id?: string;
  parcelId?: string;
  PARCELID?: string;
  PARNO?: string;
  id?: string;
  OBJECTID?: string;
  xgb_risk_score?: number;
  rule_risk_score?: number;
  building_height?: number;
  elevation?: number;
  zoning_code?: string;
  land_use?: string;
  [key: string]: any;
}

const PARCEL_ID_KEYS = [
  'APN', 'apn', 'parcel_id', 'parcelId', 'PARCELID', 'PARNO', 'id', 'OBJECTID'
] as const;

function getParcelId(feature: any): string {
  const props = (feature?.properties || {}) as Record<string, unknown>;
  for (const key of PARCEL_ID_KEYS) {
    const value = props[key];
    if (value !== null && value !== undefined) {
      const id = String(value).trim();
      if (id) return id;
    }
  }
  const fallback = feature?.id;
  if (fallback !== null && fallback !== undefined) {
    const id = String(fallback).trim();
    if (id) return id;
  }
  return '';
}

function polygonToCoordinates(geometry: any): [number, number][] {
  if (!geometry || !geometry.coordinates) return [];
  
  // GeoJSON Polygons are arrays of LinearRings: [[[lng, lat], [lng, lat], ...]]
  // The first element is the outer ring
  const coords = geometry.coordinates;
  
  if (Array.isArray(coords) && Array.isArray(coords[0])) {
    // coords[0] is the outer ring (array of [lng, lat] pairs)
    const outerRing = coords[0];
    if (Array.isArray(outerRing) && outerRing.length >= 3) {
      // Validate that we have [number, number] pairs
      const valid = outerRing.every((pt: any) => 
        Array.isArray(pt) && 
        typeof pt[0] === 'number' && 
        typeof pt[1] === 'number'
      );
      if (valid) {
        return outerRing as [number, number][];
      }
    }
  }
  return [];
}

function getPolygonCenter(coordinates: [number, number][]): [number, number] {
  if (coordinates.length === 0) return [0, 0];
  let sumX = 0, sumY = 0;
  for (const [x, y] of coordinates) {
    sumX += x;
    sumY += y;
  }
  return [sumX / coordinates.length, sumY / coordinates.length];
}

function buildFallbackGeoJson(rowCount = 5, colCount = 5) {
  const centerLat = 32.8;
  const centerLon = -117.0;
  const cellSize = 0.01;
  const lon0 = centerLon - (colCount * cellSize) / 2;
  const lat0 = centerLat - (rowCount * cellSize) / 2;

  const features = [];
  let index = 1;
  for (let r = 0; r < rowCount; r += 1) {
    for (let c = 0; c < colCount; c += 1) {
      const minLon = lon0 + c * cellSize;
      const minLat = lat0 + r * cellSize;
      const maxLon = minLon + cellSize;
      const maxLat = minLat + cellSize;
      const risk = (index * 7) % 50;
      const height = Math.random() * 100 + 20;

      features.push({
        type: 'Feature',
        properties: {
          APN: `DEMO-${String(index).padStart(4, '0')}`,
          xgb_risk_score: risk,
          rule_risk_score: risk,
          building_height: height,
          source: 'fallback-demo',
        },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [minLon, minLat],
            [maxLon, minLat],
            [maxLon, maxLat],
            [minLon, maxLat],
            [minLon, minLat],
          ]],
        },
      });
      index += 1;
    }
  }

  return { type: 'FeatureCollection', features };
}

function getRiskColor(score: number): [number, number, number, number] {
  const r = Math.max(0, Math.min(1, score));
  if (r <= 0.10) return [22, 101, 52, 200];
  if (r <= 0.20) return [74, 222, 128, 200];
  if (r <= 0.30) return [234, 179, 8, 200];
  if (r <= 0.40) return [249, 115, 22, 200];
  return [239, 68, 68, 200];
}

function getLandUseColor(assignment: LandUseAssignment): [number, number, number, number] {
  const colors: Record<LandUseAssignment, [number, number, number, number]> = {
    residential: [59, 199, 245, 220],
    commercial: [255, 184, 108, 220],
    industrial: [239, 68, 68, 220],
    green: [79, 255, 167, 220],
  };
  return colors[assignment] || [71, 85, 105, 180];
}

export function DeckGLMap({
  geoJsonUrl,
  fallbackGeoJsonUrl,
  scoresById,
  colorMode,
  onParcelSelect,
  onFeaturesLoaded,
  selectedParcelIds = [],
  landUsePlanByParcel,
  autoFitToData = false,
}: DeckGLMapProps) {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadWarning, setLoadWarning] = useState<string | null>(null);
  const [usingFallbackData, setUsingFallbackData] = useState(false);
  const [viewState, setViewState] = useState<MapViewState>({
    longitude: -117.0,
    latitude: 32.8,
    zoom: 12,
    pitch: 45,
    bearing: 0,
  });
  const [hoveredParcelId, setHoveredParcelId] = useState<string | null>(null);
  const deckRef = useRef<any>(null);

  const selectedIdSet = useMemo(() => new Set(selectedParcelIds), [selectedParcelIds]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setLoadWarning(null);
    setUsingFallbackData(false);

    const candidateUrls = [geoJsonUrl, fallbackGeoJsonUrl].filter(
      (value, index, arr): value is string => Boolean(value) && arr.indexOf(value) === index
    );

    const applyLoadedData = (json: any) => {
      setData(json);
      if (onFeaturesLoaded) {
        onFeaturesLoaded(Array.isArray(json.features) ? json.features : []);
      }
      setLoading(false);

      if (autoFitToData && json?.features?.length > 0) {
        const coords: [number, number][] = [];
        for (const feature of json.features.slice(0, 100)) {
          const polyCoords = polygonToCoordinates(feature.geometry);
          if (polyCoords.length > 0) {
            coords.push(...polyCoords);
          }
        }
        if (coords.length > 0) {
          const center = getPolygonCenter(coords);
          setViewState(prev => ({
            ...prev,
            longitude: center[0],
            latitude: center[1],
            zoom: 13,
          }));
        }
      }
    };

    const loadData = async () => {
      let primaryError: string | null = null;
      let finalError: string | null = null;

      for (let index = 0; index < candidateUrls.length; index += 1) {
        const url = candidateUrls[index];
        try {
          const res = await fetch(url);
          if (!res.ok) {
            throw new Error(`HTTP ${res.status} while loading ${url}`);
          }
          const json = await res.json();
          if (!json?.features || !Array.isArray(json.features) || json.features.length === 0) {
            throw new Error(`No parcel features found in ${url}`);
          }
          if (cancelled) return;

          if (index > 0) {
            const warningPrefix = primaryError
              ? `Primary parcel dataset failed (${primaryError}).`
              : 'Primary parcel dataset failed.';
            setLoadWarning(`${warningPrefix} Loaded fallback dataset from ${url}.`);
          }

          applyLoadedData(json);
          return;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          finalError = message;
          if (index === 0) {
            primaryError = message;
          }
          console.error('Failed to load parcels GeoJSON:', err);
        }
      }

      if (cancelled) return;

      const errorMessage =
        primaryError && finalError && finalError !== primaryError
          ? `Primary error: ${primaryError}. Fallback error: ${finalError}`
          : finalError || primaryError || 'Unknown parcel data loading error';

      setLoadError(errorMessage);
      const fallback = buildFallbackGeoJson();
      setData(fallback);
      setUsingFallbackData(true);
      if (onFeaturesLoaded) {
        onFeaturesLoaded(fallback.features);
      }
      setLoading(false);
    };

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [geoJsonUrl, fallbackGeoJsonUrl, onFeaturesLoaded, autoFitToData]);

  const parcelPolygons = useMemo(() => {
    if (!data?.features) {
      console.log('[DeckGL] No data features');
      return [];
    }

    console.log('[DeckGL] Processing', data.features.length, 'features');
    
    const processed = data.features.map((feature: any, index: number) => {
      const apn = getParcelId(feature);
      const props = feature.properties || {};
      const coords = polygonToCoordinates(feature.geometry);
      
      if (coords.length < 3) {
        if (index < 3) {
          console.log('[DeckGL] Feature', index, 'has insufficient coords:', coords.length, 'geometry:', feature.geometry?.type);
        }
        return null;
      }

      let color: [number, number, number, number] = [71, 85, 105, 180];
      let height = props.building_height || props.elevation || Math.random() * 50 + 10;
      
      if (colorMode === 'environmental_risk') {
        const scores = scoresById.get(apn);
        let score = 0;
        if (scores?.environmental_risk !== undefined) {
          score = scores.environmental_risk;
        } else if (props.xgb_risk_score !== undefined) {
          score = props.xgb_risk_score / 100;
        } else if (props.rule_risk_score !== undefined) {
          score = props.rule_risk_score / 100;
        }
        color = getRiskColor(score);
        height = 20 + score * 80;
      } else if (colorMode === 'land_use_plan' && landUsePlanByParcel) {
        const assignment = landUsePlanByParcel.get(apn);
        if (assignment) {
          color = getLandUseColor(assignment);
          height = 40 + Math.random() * 60;
        } else {
          color = [71, 85, 105, 100];
          height = 10;
        }
      }

      const isSelected = selectedIdSet.has(apn);
      const isHovered = hoveredParcelId === apn;

      return {
        polygon: coords,
        properties: props,
        apn,
        index,
        color,
        height,
        isSelected,
        isHovered,
      };
    }).filter(Boolean);
    
    console.log('[DeckGL] Processed', processed.length, 'valid polygons');
    return processed;
  }, [data, scoresById, colorMode, landUsePlanByParcel, selectedIdSet, hoveredParcelId]);

  // Set up lighting effects for better 3D appearance
  const effects = useMemo(() => {
    const ambientLight = new AmbientLight({
      color: [255, 255, 255],
      intensity: 1.2,
    });
    
    const directionalLight = new DirectionalLight({
      color: [255, 255, 255],
      intensity: 2.0,
      direction: [1, 1, -1],
    });
    
    const lightingEffect = new LightingEffect({
      ambientLight,
      directionalLight,
    });
    
    return [lightingEffect];
  }, []);

  const layers = useMemo(() => {
    if (parcelPolygons.length === 0) {
      console.log('[DeckGL] No polygons to render');
      return [];
    }

    console.log('[DeckGL] Rendering', parcelPolygons.length, 'polygons');

    // Filter selected parcels for the glow effect
    const selectedParcels = parcelPolygons.filter((p: any) => p.isSelected);

    return [
      // Glow layer - renders a larger, semi-transparent base under selected parcels
      new PolygonLayer({
        id: 'selected-parcels-glow',
        data: selectedParcels,
        pickable: false,
        extruded: true,
        wireframe: false,
        filled: true,
        getPolygon: (d: any) => d.polygon,
        getElevation: 5, // Low height base glow
        elevationScale: 1,
        getFillColor: [79, 255, 167, 80], // Semi-transparent cyan glow
        getLineColor: [79, 255, 167, 200],
        getLineWidth: 3,
        lineWidthMinPixels: 2,
        material: {
          ambient: 1.0,
          diffuse: 0.5,
          shininess: 128,
        },
        parameters: {
          depthTest: false, // Draw on top
          blend: true,
        },
      }),
      // Main parcel layer
      new PolygonLayer({
        id: 'parcels-3d',
        data: parcelPolygons,
        pickable: true,
        extruded: true,
        wireframe: false,
        filled: true,
        getPolygon: (d: any) => d.polygon,
        // Selected parcels are taller to pop out visually
        getElevation: (d: any) => d.isSelected ? d.height * 1.5 : d.height,
        elevationScale: 8,
        // Bright cyan glow color for selected parcels
        getFillColor: (d: any) => d.isSelected 
          ? [79, 255, 167, 240]  // Bright cyan-green for selected
          : d.color,
        // White border for selected, green for hover, subtle for normal
        getLineColor: (d: any) => d.isSelected 
          ? [255, 255, 255, 255]  // Bright white border
          : d.isHovered 
            ? [79, 255, 167, 255] 
            : [100, 116, 139, 100],
        // Much thicker border for selected parcels
        getLineWidth: (d: any) => d.isSelected ? 8 : d.isHovered ? 3 : 0.5,
        lineWidthMinPixels: 1,
        lineWidthMaxPixels: 12,
        material: {
          ambient: 0.8,
          diffuse: 0.9,
          shininess: 64,
          specularColor: [255, 255, 255],
        },
        getElevationScale: 1,
        transitions: {
          getFillColor: 400,
          getElevation: 500,
          getLineColor: 300,
          getLineWidth: 200,
        },
        parameters: {
          depthTest: true,
          blend: true,
        },
        autoHighlight: true,
        highlightColor: [79, 255, 167, 150],
        onHover: (info: any) => {
          if (info.object) {
            setHoveredParcelId(info.object.apn);
          } else {
            setHoveredParcelId(null);
          }
        },
        onClick: (info: any) => {
          if (info.object && onParcelSelect) {
            const { apn, properties } = info.object;
            onParcelSelect(apn, properties, { properties, geometry: { coordinates: [info.object.polygon] } });
          }
        },
      }),
    ];
  }, [parcelPolygons, onParcelSelect]);

  const handleViewStateChange = useCallback(({ viewState }: { viewState: MapViewState }) => {
    setViewState(viewState);
  }, []);

  return (
    <div className="relative w-full h-full">
      {loading && (
        <div className="absolute inset-0 bg-[#0B1E39]/80 flex items-center justify-center z-[1000]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-[#4FFFA7] animate-spin" />
            <span className="text-sm text-[#D8E2F0]">Loading 3D parcels...</span>
          </div>
        </div>
      )}
      
      {loadError && (
        <div className="absolute top-3 left-3 right-3 z-[1001] rounded-md border border-[#f97316]/50 bg-[#7c2d12]/70 px-3 py-2 text-xs text-[#FED7AA]">
          Failed to load parcel GeoJSON. Using demo fallback parcels. Details: {loadError}
        </div>
      )}
      
      {!loadError && loadWarning && (
        <div className="absolute top-3 left-3 right-3 z-[1001] rounded-md border border-[#facc15]/50 bg-[#713f12]/65 px-3 py-2 text-xs text-[#fde68a]">
          {loadWarning}
        </div>
      )}
      
      {usingFallbackData && (
        <div className="absolute bottom-3 right-3 z-[1001] rounded-md border border-[#3BC7F5]/50 bg-[#0B1E39]/80 px-2 py-1 text-[11px] text-[#3BC7F5]">
          Demo parcel data
        </div>
      )}

      <DeckGL
        ref={deckRef}
        viewState={viewState}
        onViewStateChange={handleViewStateChange}
        controller={true}
        layers={layers}
        effects={effects}
        getTooltip={({ object }: { object?: any }) => {
          if (!object) return null;
          return {
            text: `APN: ${object.apn}\nHeight: ${object.height.toFixed(1)}m`,
            style: {
              backgroundColor: '#0B1E39',
              color: '#D8E2F0',
              fontSize: '12px',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid rgba(79, 255, 167, 0.3)',
              boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
            },
          };
        }}
        style={{ width: '100%', height: '100%' }}
        parameters={{
          clearColor: [8 / 255, 20 / 255, 40 / 255, 1],
          antialias: true,
        }}
      />

      {/* 3D Controls */}
      <div className="absolute bottom-4 left-4 z-10 flex flex-col gap-2.5">
        <button
          onClick={() => setViewState(prev => ({ 
            ...prev, 
            pitch: 0, 
            bearing: 0,
            transitionDuration: 800,
          }))}
          className="flex items-center gap-2.5 px-4 py-3 bg-[#0B1E39] border-2 border-[#4FFFA7]/60 rounded-lg text-sm font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.4)] hover:bg-[#162a4a] hover:border-[#4FFFA7] hover:text-[#4FFFA7] hover:shadow-[0_0_25px_rgba(79,255,167,0.4)] active:scale-95 transition-all duration-200"
        >
          <span className="text-lg">🗺️</span>
          <span className="tracking-wide">2D View</span>
        </button>
        <button
          onClick={() => setViewState(prev => ({ 
            ...prev, 
            pitch: 45, 
            bearing: 0,
            transitionDuration: 800,
          }))}
          className="flex items-center gap-2.5 px-4 py-3 bg-[#0B1E39] border-2 border-[#4FFFA7]/60 rounded-lg text-sm font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.4)] hover:bg-[#162a4a] hover:border-[#4FFFA7] hover:text-[#4FFFA7] hover:shadow-[0_0_25px_rgba(79,255,167,0.4)] active:scale-95 transition-all duration-200"
        >
          <span className="text-lg">🧊</span>
          <span className="tracking-wide">3D View</span>
        </button>
        <button
          onClick={() => setViewState(prev => ({ 
            ...prev, 
            pitch: 60, 
            bearing: 30,
            transitionDuration: 800,
          }))}
          className="flex items-center gap-2.5 px-4 py-3 bg-[#0B1E39] border-2 border-[#4FFFA7]/60 rounded-lg text-sm font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.4)] hover:bg-[#162a4a] hover:border-[#4FFFA7] hover:text-[#4FFFA7] hover:shadow-[0_0_25px_rgba(79,255,167,0.4)] active:scale-95 transition-all duration-200"
        >
          <span className="text-lg">📐</span>
          <span className="tracking-wide">Isometric</span>
        </button>
      </div>

      {/* Height legend */}
      <div className="absolute bottom-4 right-4 z-10 bg-[#0B1E39]/95 border border-[#4FFFA7]/40 rounded-lg px-4 py-3 text-xs text-[#D8E2F0] backdrop-blur-sm shadow-xl">
        <div className="font-semibold mb-2 text-[#4FFFA7]">Environmental Risk</div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm shadow-sm" style={{ backgroundColor: '#166534' }} />
            <span>Very Low (0-10%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm shadow-sm" style={{ backgroundColor: '#4ade80' }} />
            <span>Low (10-20%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm shadow-sm" style={{ backgroundColor: '#eab308' }} />
            <span>Medium (20-30%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm shadow-sm" style={{ backgroundColor: '#f97316' }} />
            <span>High (30-40%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm shadow-sm" style={{ backgroundColor: '#ef4444' }} />
            <span>Very High (40%+)</span>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t border-[#4FFFA7]/20 text-[10px] text-[#94a3b8]">
          3D Height represents risk level
        </div>
      </div>
    </div>
  );
}
