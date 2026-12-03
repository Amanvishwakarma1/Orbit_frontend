import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarker {
  id: string;
  latitude: number;
  longitude: number;
  title?: string;
  subtitle?: string;
  color?: string;
  radius?: number;
}

export interface MapCircle {
  id: string;
  latitude: number;
  longitude: number;
  radius: number;
  color?: string;
}

export interface MapPolyline {
  coordinates: Array<{ latitude: number; longitude: number }>;
  color?: string;
  weight?: number;
}

interface OrbitMapProps {
  markers?: MapMarker[];
  circles?: MapCircle[];
  polylines?: MapPolyline[];
  center?: { latitude: number; longitude: number };
  zoom?: number;
  fitBoundsKey?: string | number;
  onMapClick?: (coord: { latitude: number; longitude: number }) => void;
  className?: string;
}

export const OrbitMap: React.FC<OrbitMapProps> = ({
  markers = [],
  circles = [],
  polylines = [],
  center,
  zoom = 13,
  fitBoundsKey,
  onMapClick,
  className = 'h-[420px] w-full rounded-xl',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const clickCbRef = useRef(onMapClick);
  clickCbRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = center
      ? [center.latitude, center.longitude]
      : [22.5, 78.9];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: center ? zoom : 4,
      zoomControl: true,
    });

    // Clean editorial Positron light map tiles with crisp typography
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd',
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (clickCbRef.current) {
        clickCbRef.current({
          latitude: e.latlng.lat,
          longitude: e.latlng.lng,
        });
      }
    });

    mapRef.current = map;
    layerRef.current = group;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: L.LatLngTuple[] = [];

    polylines.forEach((line) => {
      if (line.coordinates.length < 2) return;
      const pts: L.LatLngTuple[] = line.coordinates.map((c) => [c.latitude, c.longitude]);
      pts.forEach((pt) => boundsPoints.push(pt));
      L.polyline(pts, {
        color: line.color || '#15803D',
        weight: line.weight || 4,
        opacity: 0.92,
      }).addTo(layer);
    });

    circles.forEach((circle) => {
      const pt: L.LatLngTuple = [circle.latitude, circle.longitude];
      boundsPoints.push(pt);
      L.circle(pt, {
        radius: circle.radius,
        color: circle.color || '#16A34A',
        fillColor: circle.color || '#22C55E',
        fillOpacity: 0.14,
        weight: 1.75,
      }).addTo(layer);
    });

    markers.forEach((marker) => {
      const pt: L.LatLngTuple = [marker.latitude, marker.longitude];
      boundsPoints.push(pt);
      const circleMarker = L.circleMarker(pt, {
        radius: marker.radius || 7,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: marker.color || '#15803D',
        fillOpacity: 1,
      });

      if (marker.title || marker.subtitle) {
        const html = `<div style="font-family:Inter,sans-serif;min-width:140px;padding:2px 0">
          <div style="font-weight:600;color:#0F1F17;font-size:12.5px">${marker.title || ''}</div>
          ${marker.subtitle ? `<div style="color:#4B5E53;font-size:11px;margin-top:2px">${marker.subtitle}</div>` : ''}
        </div>`;
        circleMarker.bindPopup(html);
      }
      circleMarker.addTo(layer);
    });

    if (center) {
      map.setView([center.latitude, center.longitude], zoom, { animate: true });
    } else if (boundsPoints.length > 0 && fitBoundsKey !== undefined) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 16 });
    }
  }, [markers, circles, polylines, center?.latitude, center?.longitude, zoom, fitBoundsKey]);

  return <div ref={containerRef} className={className} />;
};
