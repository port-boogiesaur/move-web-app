import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const INITIAL_VIEW = [10.3157, 123.8854];
const coordinate = (value) => {
  if (value == null || String(value).trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const markerIcon = L.divIcon({
  className: '',
  iconSize: [24, 24],
  iconAnchor: [12, 24],
  html: '<span style="display:block;width:24px;height:24px;border:3px solid #fff;border-radius:50% 50% 50% 0;background:#006948;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:rotate(-45deg)"></span>',
});

export default function CourtLocationPicker({ latitude, longitude, onSelect }) {
  const mapElement = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const onSelectRef = useRef(onSelect);
  const lat = coordinate(latitude);
  const lng = coordinate(longitude);
  const hasCoordinates = lat !== null && lng !== null &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const leafletMap = L.map(mapElement.current, { scrollWheelZoom: false })
      .setView(INITIAL_VIEW, 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(leafletMap);
    leafletMap.on('click', (event) => {
      onSelectRef.current({
        latitude: Number(event.latlng.lat.toFixed(7)),
        longitude: Number(event.latlng.lng.toFixed(7)),
      });
    });
    map.current = leafletMap;

    return () => {
      leafletMap.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    if (!map.current) return;
    if (!hasCoordinates) {
      marker.current?.remove();
      marker.current = null;
      return;
    }

    const position = [lat, lng];
    if (marker.current) marker.current.setLatLng(position);
    else marker.current = L.marker(position, { icon: markerIcon }).addTo(map.current);
    map.current.panTo(position);
  }, [hasCoordinates, lat, lng]);

  return (
    <div className="md:col-span-2">
      <p className="mb-2 text-sm font-bold">Pin the court location</p>
      <p className="mb-2 text-xs text-[#565e74]">Tap or click the map to place the pin. You can also enter coordinates below.</p>
      <div
        ref={mapElement}
        aria-label="Map picker for the court location"
        className="h-64 w-full overflow-hidden rounded-xl"
      />
    </div>
  );
}
