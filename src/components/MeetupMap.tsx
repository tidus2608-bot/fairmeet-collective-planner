import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, CircleMarker, Circle, Popup, useMap } from 'react-leaflet';
import { useEffect, useMemo } from 'react';
import { Participant, VenueSuggestion } from '@/types/meetup';

interface MeetupMapProps {
  participants: Participant[];
  venues: VenueSuggestion[];
  midpoint?: { lat: number; lng: number };
  fairZoneRadius?: number;
}

// OpenStreetMap's standard tiles. The OSMF tile policy requires the visible
// attribution below and normal browser caching.
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function Recenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom());
  }, [map, center.lat, center.lng]);
  return null;
}

export default function MeetupMap({ participants, venues, midpoint, fairZoneRadius = 2000 }: MeetupMapProps) {
  const center = useMemo(() => {
    if (midpoint) return midpoint;
    const locs = participants.filter((p) => p.location).map((p) => p.location!);
    if (locs.length === 0) return { lat: 21.0285, lng: 105.8542 }; // Hanoi default
    const lat = locs.reduce((s, l) => s + l.lat, 0) / locs.length;
    const lng = locs.reduce((s, l) => s + l.lng, 0) / locs.length;
    return { lat, lng };
  }, [participants, midpoint]);

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={13}
      scrollWheelZoom={false}
      className="w-full h-64 sm:h-72 lg:h-80 rounded-medium overflow-hidden z-0"
    >
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
      <Recenter center={center} />

      {midpoint && (
        <Circle
          center={[midpoint.lat, midpoint.lng]}
          radius={fairZoneRadius}
          pathOptions={{ color: '#494bd6', weight: 2, opacity: 0.3, fillColor: '#494bd6', fillOpacity: 0.1 }}
        />
      )}

      {participants.filter((p) => p.location).map((p) => (
        <CircleMarker
          key={p.id}
          center={[p.location!.lat, p.location!.lng]}
          radius={8}
          pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 }}
        >
          <Popup>
            <div className="text-body-medium font-medium">{p.userName}<br /><span className="text-body-small opacity-70">{p.address}</span></div>
          </Popup>
        </CircleMarker>
      ))}

      {venues.map((v) => (
        <CircleMarker
          key={v.id}
          center={[v.location.lat, v.location.lng]}
          radius={7}
          pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#dc2626', fillOpacity: 1 }}
        >
          <Popup>
            <div className="text-body-medium">
              <strong>{v.name}</strong><br />{v.category}{v.rating ? ` · ⭐ ${v.rating}` : ''}<br />
              <span className="text-body-small">{v.address}</span>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
