import { useMemo, useRef } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAppStore } from '@/store/useAppStore';
import { useEffect } from 'react';

const pinIcon = L.divIcon({
  className: 'cs-div-icon',
  iconSize: [34, 42],
  iconAnchor: [17, 40],
  html: `<svg width="34" height="42" viewBox="0 0 34 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M17 2C8.7 2 2 8.7 2 17c0 10.7 13.6 22.1 14.2 22.6a1.2 1.2 0 0 0 1.6 0C18.4 39.1 32 27.7 32 17 32 8.7 25.3 2 17 2z" fill="#0F766E" stroke="#fff" stroke-width="2.5"/>
    <circle cx="17" cy="16.5" r="5" fill="#fff"/>
  </svg>`,
});

function PickerEvents({
  lat,
  lng,
  onChange,
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  const markerRef = useRef<L.Marker>(null);

  useEffect(() => {
    map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: 0.35 });
  }, [lat, lng, map]);

  useMapEvents({
    click: (e) => {
      onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });

  const handlers = useMemo(
    () => ({
      dragend: () => {
        const m = markerRef.current;
        if (!m) return;
        const p = m.getLatLng();
        onChange(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
      },
    }),
    [onChange]
  );

  return <Marker ref={markerRef} draggable position={[lat, lng]} icon={pinIcon} eventHandlers={handlers} />;
}

export function LocationPickerMap({
  lat,
  lng,
  onChange,
  height = '300px',
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  height?: string;
}) {
  const theme = useAppStore((s) => s.theme);
  const url =
    import.meta.env.VITE_MAP_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  void theme;

  return (
    <div style={{ height }} className="overflow-hidden rounded-lg border border-border bg-surface-muted">
      <MapContainer center={[lat, lng]} zoom={14} className="h-full w-full">
        <TileLayer url={url} attribution="&copy; OpenStreetMap contributors" maxZoom={19} />
        <PickerEvents lat={lat} lng={lng} onChange={onChange} />
      </MapContainer>
    </div>
  );
}
