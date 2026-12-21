import { useMemo } from "react";
import type { BusinessFeature } from "../lib/api";

type Center = { longitude: number; latitude: number };

export function distanceMeters(center: Center, [lng, lat]: number[]) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat - center.latitude) * rad / 2) ** 2 +
    Math.cos(center.latitude * rad) * Math.cos(lat * rad) *
    Math.sin((lng - center.longitude) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function DistanceProfile({ center, radius, businesses, category, onInspect }: {
  center: Center; radius: number; businesses: BusinessFeature[];
  category: string; onInspect: (business: BusinessFeature) => void;
}) {
  const nearby = useMemo(() => businesses.map(business => ({
    business, meters: distanceMeters(center, business.geometry.coordinates),
  })).filter(item => item.meters <= radius).sort((a, b) => a.meters - b.meters),
  [businesses, center, radius]);
  const inner = nearby.filter(item => item.meters <= radius / 2).length;
  const closest = nearby[0];
  return <section className="locations-panel distance-profile" aria-label="Jarak pesaing">
    <h2>Jarak pesaing {category}</h2>
    <p>{nearby.length} usaha dalam radius {radius} m berdasarkan jarak lurus dari titik pilihan.</p>
    {[[0, inner], [1, nearby.length - inner]].map(([zone, count]) =>
      <div key={zone}>
        <span>{zone ? ">" : ""}{zone * radius / 2}–{(zone + 1) * radius / 2} m</span>
        <progress value={count} max={nearby.length || 1} aria-label={zone ? "Zona luar" : "Zona dalam"} />
        <strong>{count}</strong>
      </div>)}
    {closest ? <button type="button" onClick={() => onInspect(closest.business)}>
      Lihat yang terdekat · {closest.business.properties.name || closest.business.properties.business_subtype} ({Math.round(closest.meters)} m)
    </button> : <p>Belum ada usaha tercatat di radius ini. Coba perluas radius.</p>}
    <small>Garis putus-putus menandai setengah radius. Luas zona luar tiga kali zona dalam. Data OpenStreetMap terbatas pada DKI Jakarta.</small>
  </section>;
}
