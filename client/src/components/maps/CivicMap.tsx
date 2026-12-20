import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Polygon,
  Polyline,
  Marker,
  Popup,
  Circle,
  useMap,
  useMapEvents,
  Tooltip as LeafletTooltip,
} from 'react-leaflet';
import L from 'leaflet';
import Supercluster from 'supercluster';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import type { IssueCategory, IssueStatus, PriorityLevel } from '@civicsense/shared';
import { useAppStore } from '@/store/useAppStore';
import { PRIORITY_STYLE, formatCategory } from '@/utils/format';
import { cn } from '@/utils/cn';

export interface MapIssueItem {
  _id: string;
  complaintId: string;
  title: string;
  category: IssueCategory;
  status: IssueStatus;
  priorityLevel: PriorityLevel;
  priorityScore: number;
  wardName?: string;
  address?: string;
  uniqueSupportCount?: number;
  location: { type: 'Point'; coordinates: [number, number] };
  emergencyCorridorImpact?: { corridorName: string; isAffected: boolean; distanceMeters: number };
}

export interface MapWardItem {
  _id: string;
  name: string;
  code: string;
  zone: string;
  center: { type: 'Point'; coordinates: [number, number] };
  boundary: { type: 'Polygon'; coordinates: [number, number][][] };
  monsoonRiskLevel?: string;
  health?: { healthScore: number; activeIssues: number; criticalActive: number } | null;
}

export interface MapAssetItem {
  _id: string;
  name: string;
  type: string;
  description?: string;
  location?: { type: 'Point'; coordinates: [number, number] };
  corridorLine?: { type: 'LineString'; coordinates: [number, number][] };
  metadata?: { alternativeRouteNote?: string; simulatedRoute?: boolean; monsoonRiskNote?: string };
}

const DEFAULT_CENTER: [number, number] = [18.516, 73.856];
const DEFAULT_ZOOM = 12;

function getCategoryGlyphSvg(cat: IssueCategory): string {
  switch (cat) {
    case 'drainage_blockage':
    case 'waterlogging':
    case 'water_leakage':
      return `<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" stroke="white" stroke-width="2" fill="none"/>`;
    case 'open_manhole':
      return `<circle cx="12" cy="12" r="7" stroke="white" stroke-width="2.2" fill="none"/><path d="M9 9l6 6M15 9l-6 6" stroke="white" stroke-width="2"/>`;
    case 'pothole':
    case 'road_damage':
      return `<path d="M12 3l9 16H3z" stroke="white" stroke-width="2" fill="none"/><path d="M12 10v4M12 17h.01" stroke="white" stroke-width="2" stroke-linecap="round"/>`;
    case 'garbage_overflow':
      return `<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" stroke="white" stroke-width="2" fill="none"/>`;
    case 'broken_streetlight':
      return `<path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" stroke="white" stroke-width="1.9" fill="none"/>`;
    case 'fallen_tree':
      return `<path d="M12 2L6 10h4l-3 6h10l-3-6h4zM12 16v6" stroke="white" stroke-width="1.9" fill="none"/>`;
    default:
      return `<circle cx="12" cy="12" r="4" fill="white"/>`;
  }
}

function createIssueIcon(level: PriorityLevel, category: IssueCategory, selected: boolean) {
  const color = PRIORITY_STYLE[level]?.hex ?? '#0F766E';
  const size = selected ? 38 : 30;
  const ring = selected ? `<circle cx="19" cy="19" r="17.5" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="2"/>` : '';
  const cx = selected ? 19 : 15;
  const cy = selected ? 19 : 15;
  const r = selected ? 12.5 : 11.5;
  return L.divIcon({
    className: 'cs-div-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      ${ring}
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="#FFFFFF" stroke-width="2.2"/>
      <g transform="translate(${cx - 7.5}, ${cy - 7.5}) scale(0.625)">
        ${getCategoryGlyphSvg(category)}
      </g>
    </svg>`,
  });
}

function createClusterIcon(count: number, maxSeverity: number) {
  const color = maxSeverity >= 4 ? '#DC2626' : maxSeverity >= 3 ? '#EA580C' : maxSeverity >= 2 ? '#CA8A04' : '#0F766E';
  const size = count >= 25 ? 44 : count >= 10 ? 38 : 32;
  return L.divIcon({
    className: 'cs-div-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #fff;box-shadow:0 2px 10px rgba(16,42,43,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:${size >= 38 ? 13 : 11.5}px;font-family:JetBrains Mono,monospace;">${count}</div>`,
  });
}

function createAssetIcon(type: string) {
  const cfg =
    type === 'hospital'
      ? { bg: '#DC2626', label: 'H' }
      : type === 'fire_station'
        ? { bg: '#EA580C', label: 'F' }
        : type === 'school'
          ? { bg: '#2563EB', label: 'S' }
          : { bg: '#0F766E', label: 'D' };
  return L.divIcon({
    className: 'cs-div-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:6px;background:${cfg.bg};border:1.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:11px;font-family:Inter,sans-serif;">${cfg.label}</div>`,
  });
}

function MapViewportController({
  issues,
  selectedIssueId,
  focusCoords,
  autoFly = true,
  onBoundsChange,
}: {
  issues: MapIssueItem[];
  selectedIssueId?: string | null;
  focusCoords?: [number, number] | null;
  autoFly?: boolean;
  onBoundsChange: (bbox: [number, number, number, number], zoom: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    const sync = () => {
      const b = map.getBounds();
      onBoundsChange([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], map.getZoom());
    };
    sync();
    map.on('moveend zoomend', sync);
    return () => {
      map.off('moveend zoomend', sync);
    };
  }, [map, onBoundsChange]);

  useEffect(() => {
    if (focusCoords) {
      map.flyTo([focusCoords[1], focusCoords[0]], Math.max(map.getZoom(), 14), { duration: 0.55 });
    }
  }, [focusCoords, map]);

  useEffect(() => {
    if (!selectedIssueId || !autoFly) return;
    const hit = issues.find((i) => i._id === selectedIssueId || i.complaintId === selectedIssueId);
    if (hit) {
      map.flyTo([hit.location.coordinates[1], hit.location.coordinates[0]], Math.max(map.getZoom(), 14), {
        duration: 0.45,
      });
    }
  }, [selectedIssueId, issues, map, autoFly]);

  useMapEvents({});
  return null;
}

function ClusteredMarkers({
  issues,
  selectedIssueId,
  bbox,
  zoom,
  onSelectIssue,
  showClusters,
}: {
  issues: MapIssueItem[];
  selectedIssueId?: string | null;
  bbox: [number, number, number, number];
  zoom: number;
  onSelectIssue?: (issue: MapIssueItem) => void;
  showClusters: boolean;
}) {
  const map = useMap();
  const severityNum = (lvl: PriorityLevel) =>
    lvl === 'critical' ? 4 : lvl === 'high' ? 3 : lvl === 'medium' ? 2 : 1;

  const index = useMemo(() => {
    const sc = new Supercluster<{ issue: MapIssueItem; sev: number }, { maxSev: number }>({
      radius: 48,
      maxZoom: 15,
      map: (props) => ({ maxSev: props.sev }),
      reduce: (acc, props) => {
        acc.maxSev = Math.max(acc.maxSev, props.maxSev);
      },
    });
    const points = issues
      .filter((i) => Array.isArray(i.location?.coordinates) && i.location.coordinates.length === 2)
      .map((i) => ({
        type: 'Feature' as const,
        properties: { issue: i, sev: severityNum(i.priorityLevel) },
        geometry: { type: 'Point' as const, coordinates: i.location.coordinates },
      }));
    sc.load(points);
    return sc;
  }, [issues]);

  const clusters = useMemo(() => {
    if (!showClusters || zoom >= 15) return null;
    return index.getClusters(bbox, Math.floor(zoom));
  }, [index, bbox, zoom, showClusters]);

  if (!showClusters || zoom >= 15 || !clusters) {
    return (
      <>
        {issues.map((issue) => (
          <Marker
            key={issue._id}
            position={[issue.location.coordinates[1], issue.location.coordinates[0]]}
            icon={createIssueIcon(issue.priorityLevel, issue.category, selectedIssueId === issue._id)}
            eventHandlers={{ click: () => onSelectIssue?.(issue) }}
          >
            {!onSelectIssue && (
              <Popup>
                <div className="w-56 p-3">
                  <div className="mono-id text-[10.5px] font-semibold text-brand">{issue.complaintId}</div>
                  <div className="mt-0.5 text-[13px] font-semibold leading-snug text-text-primary">{issue.title}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-text-secondary">
                    <span>{formatCategory(issue.category)}</span>
                    <span className="font-semibold text-text-primary">Score {issue.priorityScore}/100</span>
                  </div>
                </div>
              </Popup>
            )}
          </Marker>
        ))}
      </>
    );
  }

  return (
    <>
      {clusters.map((f) => {
        const [lng, lat] = f.geometry.coordinates;
        const props = f.properties as Record<string, unknown>;
        if (props.cluster) {
          const count = Number(props.point_count);
          const maxSev = Number(props.maxSev ?? 1);
          const clusterId = Number(props.cluster_id);
          return (
            <Marker
              key={`c-${clusterId}`}
              position={[lat, lng]}
              icon={createClusterIcon(count, maxSev)}
              eventHandlers={{
                click: () => {
                  const nextZoom = Math.min(index.getClusterExpansionZoom(clusterId), 16);
                  map.flyTo([lat, lng], nextZoom, { duration: 0.4 });
                },
              }}
            />
          );
        }
        const issue = props.issue as MapIssueItem;
        return (
          <Marker
            key={issue._id}
            position={[lat, lng]}
            icon={createIssueIcon(issue.priorityLevel, issue.category, selectedIssueId === issue._id)}
            eventHandlers={{ click: () => onSelectIssue?.(issue) }}
          />
        );
      })}
    </>
  );
}

function MapToolbarControls({ containerRef }: { containerRef: React.RefObject<HTMLDivElement | null> }) {
  const map = useMap();
  const [fs, setFs] = useState(false);

  const locate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => map.flyTo([pos.coords.latitude, pos.coords.longitude], 14, { duration: 0.6 }),
      () => {},
      { timeout: 6000 }
    );
  };

  const toggleFs = () => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().then(() => setFs(true)).catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().then(() => setFs(false)).catch(() => {});
    }
  };

  return (
    <div className="absolute right-3 top-3 z-[400] flex flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
      <button
        type="button"
        onClick={() => map.zoomIn()}
        title="Zoom in"
        aria-label="Zoom in"
        className="flex h-8 w-8 items-center justify-center border-b border-border text-[16px] font-medium text-text-primary hover:bg-surface-muted"
      >
        +
      </button>
      <button
        type="button"
        onClick={() => map.zoomOut()}
        title="Zoom out"
        aria-label="Zoom out"
        className="flex h-8 w-8 items-center justify-center border-b border-border text-[16px] font-medium text-text-primary hover:bg-surface-muted"
      >
        −
      </button>
      <button
        type="button"
        onClick={() => map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.5 })}
        title="Reset Pune View"
        aria-label="Reset map view"
        className="flex h-8 w-8 items-center justify-center border-b border-border text-text-primary hover:bg-surface-muted"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={locate}
        title="Center on my GPS location"
        aria-label="Locate me"
        className="flex h-8 w-8 items-center justify-center border-b border-border text-text-primary hover:bg-surface-muted"
      >
        <LocateFixed className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={toggleFs}
        title={fs ? 'Exit fullscreen' : 'Fullscreen map'}
        aria-label="Toggle fullscreen"
        className="flex h-8 w-8 items-center justify-center text-text-primary hover:bg-surface-muted"
      >
        {fs ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

export interface CivicMapProps {
  issues: MapIssueItem[];
  wards?: MapWardItem[];
  assets?: MapAssetItem[];
  selectedIssueId?: string | null;
  focusCoords?: [number, number] | null;
  onSelectIssue?: (issue: MapIssueItem) => void;
  showClusters?: boolean;
  showHeatmap?: boolean;
  showWards?: boolean;
  showAssets?: boolean;
  showCorridors?: boolean;
  showMonsoonZones?: boolean;
  className?: string;
  height?: string;
  center?: [number, number];
  zoom?: number;
  showLegend?: boolean;
  showControls?: boolean;
  autoFlyOnSelected?: boolean;
}

export function CivicMap({
  issues,
  wards = [],
  assets = [],
  selectedIssueId,
  focusCoords,
  onSelectIssue,
  showClusters = true,
  showHeatmap = false,
  showWards = false,
  showAssets = false,
  showCorridors = false,
  showMonsoonZones = false,
  className,
  height = '100%',
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
  showLegend = true,
  showControls = true,
  autoFlyOnSelected = true,
}: CivicMapProps) {
  const theme = useAppStore((s) => s.theme);
  void theme;
  const containerRef = useRef<HTMLDivElement>(null);
  const [bbox, setBbox] = useState<[number, number, number, number]>([73.72, 18.4, 73.98, 18.62]);
  const [currentZoom, setCurrentZoom] = useState(zoom);
  const [tileError, setTileError] = useState(false);

  // OpenStreetMap standard tiles require no API key and render crisp street geometry.
  // Dark mode applies a CSS filter via .dark .leaflet-tile-pane in globals.css.
  const tileUrl =
    import.meta.env.VITE_MAP_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  const handleBounds = useMemo(
    () => (b: [number, number, number, number], z: number) => {
      setBbox(b);
      setCurrentZoom(z);
    },
    []
  );

  const pointAssets = assets.filter((a) => ['hospital', 'fire_station', 'school'].includes(a.type) && a.location);
  const corridors = assets.filter((a) => a.type === 'emergency_corridor' && a.corridorLine);
  const monsoonZones = assets.filter((a) => ['monsoon_zone', 'drainage_trunk'].includes(a.type) && a.location);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className={cn('relative w-full overflow-hidden bg-surface-muted', className)}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        className="h-full w-full"
        zoomControl={false}
        preferCanvas={true}
      >
        <TileLayer
          url={tileUrl}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
          eventHandlers={{ tileerror: () => setTileError(true) }}
          maxZoom={19}
        />

        <MapViewportController
          issues={issues}
          selectedIssueId={selectedIssueId}
          focusCoords={focusCoords}
          autoFly={autoFlyOnSelected}
          onBoundsChange={handleBounds}
        />

        {/* Ward Boundary Overlays */}
        {showWards &&
          wards.map((ward) => {
            const ring = ward.boundary?.coordinates?.[0]?.map(([lng, lat]) => [lat, lng] as [number, number]);
            if (!ring) return null;
            const score = ward.health?.healthScore ?? 70;
            const stroke = score < 55 ? '#DC2626' : score < 70 ? '#EA580C' : '#0F766E';
            return (
              <Polygon
                key={ward._id}
                positions={ring}
                pathOptions={{ color: stroke, weight: 1.5, fillColor: stroke, fillOpacity: showMonsoonZones && ward.monsoonRiskLevel === 'severe' ? 0.2 : 0.06, dashArray: '4 4' }}
              >
                <LeafletTooltip sticky>
                  <div className="text-[12px]">
                    <div className="font-semibold">{ward.name}</div>
                    <div>Health: {ward.health?.healthScore ?? '—'}/100 · Active: {ward.health?.activeIssues ?? 0}</div>
                  </div>
                </LeafletTooltip>
              </Polygon>
            );
          })}

        {/* Monsoon Risk Zones */}
        {showMonsoonZones && (
          <>
            {monsoonZones.map((mz) => (
              <Circle
                key={mz._id}
                center={[mz.location!.coordinates[1], mz.location!.coordinates[0]]}
                radius={750}
                pathOptions={{ color: '#2563EB', fillColor: '#2563EB', fillOpacity: 0.16, weight: 1.5, dashArray: '6 4' }}
              >
                <LeafletTooltip>{mz.name} (Simulated Monsoon Zone)</LeafletTooltip>
              </Circle>
            ))}
            {issues
              .filter((i) => ['drainage_blockage', 'waterlogging', 'open_manhole'].includes(i.category))
              .slice(0, 40)
              .map((i) => (
                <Circle
                  key={`mz-${i._id}`}
                  center={[i.location.coordinates[1], i.location.coordinates[0]]}
                  radius={260}
                  pathOptions={{
                    color: i.priorityLevel === 'critical' ? '#DC2626' : '#2563EB',
                    fillColor: i.priorityLevel === 'critical' ? '#DC2626' : '#2563EB',
                    fillOpacity: 0.14,
                    weight: 0,
                  }}
                />
              ))}
          </>
        )}

        {/* Emergency Corridors */}
        {showCorridors &&
          corridors.map((c) => {
            const pts = c.corridorLine!.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
            const affected = issues.some(
              (i) => i.emergencyCorridorImpact?.corridorName === c.name && i.emergencyCorridorImpact?.isAffected
            );
            return (
              <Polyline
                key={c._id}
                positions={pts}
                pathOptions={{
                  color: affected ? '#DC2626' : '#2563EB',
                  weight: affected ? 5 : 4,
                  opacity: 0.85,
                  dashArray: '10 6',
                }}
              >
                <LeafletTooltip sticky>
                  <div className="max-w-xs text-[12px]">
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-[11px] opacity-80">Simulated corridor · {affected ? 'Issues detected within buffer' : 'Clear'}</div>
                    {c.metadata?.alternativeRouteNote && (
                      <div className="mt-1 text-[11px]">{c.metadata.alternativeRouteNote}</div>
                    )}
                  </div>
                </LeafletTooltip>
              </Polyline>
            );
          })}

        {/* Density Heatmap Circles */}
        {showHeatmap &&
          issues.map((i) => (
            <Circle
              key={`hm-${i._id}`}
              center={[i.location.coordinates[1], i.location.coordinates[0]]}
              radius={280 + i.priorityScore * 3.2}
              pathOptions={{
                stroke: false,
                fillColor: PRIORITY_STYLE[i.priorityLevel]?.hex ?? '#EA580C',
                fillOpacity: i.priorityLevel === 'critical' ? 0.18 : 0.11,
              }}
            />
          ))}

        {/* Essential Service Markers */}
        {showAssets &&
          pointAssets.map((a) => (
            <Marker
              key={a._id}
              position={[a.location!.coordinates[1], a.location!.coordinates[0]]}
              icon={createAssetIcon(a.type)}
            >
              <LeafletTooltip>{a.name} ({a.type.replace(/_/g, ' ')})</LeafletTooltip>
            </Marker>
          ))}

        {/* Clustered / Individual Issue Markers */}
        <ClusteredMarkers
          issues={issues}
          selectedIssueId={selectedIssueId}
          bbox={bbox}
          zoom={currentZoom}
          onSelectIssue={onSelectIssue}
          showClusters={showClusters}
        />

        {showControls && <MapToolbarControls containerRef={containerRef} />}
      </MapContainer>

      {tileError && (
        <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-md border border-amber-300 bg-amber-50/95 px-2.5 py-1.5 text-[11.5px] text-amber-900 shadow-sm">
          Base map tiles unavailable offline — markers and ward layers remain active. Use list view if needed.
        </div>
      )}

      {showLegend && (
        <div className="absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-surface/95 px-2.5 py-1.5 text-[11px] text-text-secondary shadow-sm backdrop-blur-sm">
          {(['critical', 'high', 'medium', 'low'] as PriorityLevel[]).map((lvl) => (
            <span key={lvl} className="inline-flex items-center gap-1.5 font-medium text-text-primary">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: PRIORITY_STYLE[lvl].hex }} />
              {PRIORITY_STYLE[lvl].label}
            </span>
          ))}
          {showCorridors && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-[#DC2626]" />
              Corridor
            </span>
          )}
        </div>
      )}
    </div>
  );
}
