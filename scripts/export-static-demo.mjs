import { writeFile } from "node:fs/promises";

const base = process.env.GEOBIZ_API ?? "http://localhost:8000/api";
const categories = ["fnb", "retail", "services"];
async function request(path) {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json();
}
const { release_id: id, release_key: release } = await request("/map-config");
const areas = await request(`/layers/population?expected_release_id=${id}`);
const business = {};
const round = number => Number(number.toFixed(5));
for (const category of categories) {
  const records = new Map();
  for (let offset = 0; ; offset += 1000) {
    const { features } = await request(`/businesses?category=${category}&limit=1000&offset=${offset}&expected_release_id=${id}`);
    for (const item of features) {
      if (records.has(item.id)) throw new Error("Repeated business ID");
      const { name, business_subtype: subtype } = item.properties;
      records.set(item.id, [...item.geometry.coordinates.map(round), name || null, subtype]);
    }
    if (features.length < 1000) break;
  }
  if (!records.size) throw new Error(`Missing category ${category}`);
  business[category] = [...records.values()];
}
const outline = areas.features.flatMap(({ geometry, properties }) => {
  if (!["Polygon", "MultiPolygon"].includes(geometry?.type)) return [];
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return [[properties.name, properties.population_density, polygons.map(polygon =>
    polygon.map(ring => ring.map(point => point.slice(0, 2).map(round))))]];
});
if (!outline.length) throw new Error("Missing kelurahan boundary data");
await writeFile(new URL("../docs/demo/snapshot.json", import.meta.url), JSON.stringify({ release, outline, business }) + "\n");
console.log("Exported", release, outline.length, Object.fromEntries(categories.map(key => [key, business[key].length])));
