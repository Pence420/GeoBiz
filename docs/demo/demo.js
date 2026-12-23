import { setupLocationSearch } from "./search.js";

const element = id => document.getElementById(id);
const canvas = element("map");
const context = canvas.getContext("2d");
const businessDetails = element("business-details");
const categories = { fnb: "F&B", retail: "Retail", services: "Services" };
const layerColors = { transport: "#245d92", commercial: "#976019", education: "#a13c50" };
const placeTypes = {
  station: "Halte TransJakarta", bus_stop: "Halte TransJakarta",
  mall: "Mal", marketplace: "Pasar", school: "Sekolah", college: "Kampus", university: "Universitas",
};
const format = new Intl.NumberFormat("id-ID");
const origin = [106.8272, -6.1754];
const radians = Math.PI / 180;
const longitudeScale = Math.cos(origin[1] * radians);
const metersPerDegree = 6371000 * radians;
const latitudeBounds = [-6.39, -4.98];
let selected = [...origin];
let selectedName = "";
let center = [...origin];
let zoom = 1;
let size = [0, 0];
let scale = 1;
let snapshot;
let places = {};
let highlighted;
let highlightedLayer;
let frame;
const pointers = new Map();
let press;
let suppressClick = false;
let lastPointerType = "mouse";

function project([longitude, latitude]) {
  return [size[0] / 2 + (longitude - center[0]) * scale * longitudeScale,
    size[1] / 2 - (latitude - center[1]) * scale];
}

function unproject(x, y) {
  return [center[0] + (x - size[0] / 2) / (scale * longitudeScale),
    center[1] - (y - size[1] / 2) / scale];
}

function moveCamera(from, to, multiplier = 1) {
  const anchor = unproject(...from);
  const nextZoom = Math.min(20, Math.max(0.35, zoom * multiplier));
  scale *= nextZoom / zoom;
  zoom = nextZoom;
  const target = unproject(...to);
  center = center.map((coordinate, index) => coordinate + anchor[index] - target[index]);
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = undefined;
      render();
    });
  }
}

function distance([longitude, latitude]) {
  const [fromLongitude, fromLatitude] = selected;
  const a = Math.sin((latitude - fromLatitude) * radians / 2) ** 2
    + Math.cos(latitude * radians) * Math.cos(fromLatitude * radians)
    * Math.sin((longitude - fromLongitude) * radians / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function pointType(point) {
  return placeTypes[point[3]] ?? point[3].replaceAll("_", " ");
}

function visibleLayers() {
  return Object.entries(places).filter(([layer]) => element(layer).checked);
}

function pointAt([x, y], hitRadius = 12) {
  let nearest;
  let limit = hitRadius ** 2;
  const businesses = snapshot.business[element("category").value];
  for (const [layer, points] of [[null, businesses], ...visibleLayers()]) {
    for (const point of points) {
      const [px, py] = project(point);
      if (px < 0 || px > size[0] || py < 0 || py > size[1]) continue;
      const squaredDistance = (px - x) ** 2 + (py - y) ** 2;
      if (squaredDistance <= limit) {
        nearest = { point, layer };
        limit = squaredDistance;
      }
    }
  }
  return nearest;
}

function showPoint(point, layer = null) {
  highlighted = point;
  highlightedLayer = layer;
  const type = pointType(point);
  const meters = format.format(Math.round(distance(point)));
  businessDetails.hidden = false;
  element("business-name").textContent = point[2] || type;
  element("business-description").textContent = [
    point[2] && type, `${meters} m dari lokasi analisis`,
  ].filter(Boolean).join(" · ");
  render();
}

function closeBusiness() {
  if (businessDetails.contains(document.activeElement)) canvas.focus();
  highlighted = undefined;
  highlightedLayer = undefined;
  businessDetails.hidden = true;
  render();
}

function circle(x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
}

function drawPlaceLayer(layer, points) {
  const radius = Math.min(3.6, 1.2 + zoom / 2);
  context.beginPath();
  for (const point of points) {
    const [x, y] = project(point);
    if (x < 0 || x > size[0] || y < 0 || y > size[1]) continue;
    if (layer === "transport") {
      context.rect(x - radius, y - radius, radius * 2, radius * 2);
    } else {
      context.moveTo(x, y - radius);
      context.lineTo(x + radius, layer === "education" ? y + radius : y);
      if (layer === "commercial") context.lineTo(x, y + radius);
      context.lineTo(x - radius, layer === "education" ? y + radius : y);
      context.closePath();
    }
  }
  context.fillStyle = layerColors[layer];
  context.fill();
}

function render() {
  if (!snapshot || !context) return;
  const [width, height] = size;
  context.clearRect(0, 0, width, height);
  for (const [, density, polygons] of snapshot.outline) {
    context.beginPath();
    for (const rings of polygons) {
      for (const ring of rings) {
        ring.forEach((coordinate, index) => {
          const [x, y] = project(coordinate);
          if (index === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        });
        context.closePath();
      }
    }
    const shade = element("density").checked ? Math.min(0.5, 0.1 + density / 110000) : 0.15;
    context.fillStyle = `rgba(54, 116, 74, ${shade})`;
    context.fill("evenodd");
    context.strokeStyle = "#f7fcf6";
    context.lineWidth = 0.7;
    context.stroke();
  }
  const [x, y] = project(selected);
  const radius = Number(element("radius").value) * scale / metersPerDegree;
  context.lineWidth = 1.5;
  context.strokeStyle = "#ad582f";
  circle(x, y, radius);
  context.fillStyle = "#d68d4b33";
  context.fill();
  context.stroke();
  context.setLineDash([4, 3]);
  circle(x, y, radius / 2);
  context.stroke();
  context.setLineDash([]);
  const dots = snapshot.business[element("category").value];
  context.beginPath();
  for (const point of dots) {
    const [px, py] = project(point);
    if (px < 0 || px > width || py < 0 || py > height) continue;
    const r = Math.min(3.5, 1.5 + zoom / 4);
    context.moveTo(px + r, py);
    context.arc(px, py, r, 0, 2 * Math.PI);
  }
  context.fillStyle = "#1c513bbb";
  context.fill();
  for (const [layer, points] of visibleLayers()) drawPlaceLayer(layer, points);
  circle(x, y, 5);
  context.fillStyle = "#713214";
  context.fill();
  context.strokeStyle = "#fff";
  context.stroke();
  if (highlighted) {
    const [px, py] = project(highlighted);
    circle(px, py, 7);
    context.stroke();
    circle(px, py, 8.5);
    context.strokeStyle = "#713214";
    context.stroke();
  }
}

function updateResults() {
  if (!snapshot) return;
  const radius = Number(element("radius").value);
  const category = element("category").value;
  const nearby = snapshot.business[category].map(point => ({ point, meters: distance(point) }))
    .filter(item => item.meters <= radius).sort((a, b) => a.meters - b.meters);
  const inner = nearby.filter(item => item.meters <= radius / 2).length;
  const coordinates = `${selected[1].toFixed(4)}, ${selected[0].toFixed(4)}`;
  element("location").textContent = selectedName ? `${selectedName} · ${coordinates}` : coordinates;
  element("total").textContent = format.format(nearby.length);
  element("scope").textContent = `usaha ${categories[category]} dalam ${format.format(radius)} m`;
  element("inner-label").textContent = `0–${format.format(radius / 2)} m`;
  element("outer-label").textContent = `>${format.format(radius / 2)}–${format.format(radius)} m`;
  element("inner").textContent = format.format(inner);
  element("outer").textContent = format.format(nearby.length - inner);
  const nearest = element("nearest");
  nearest.replaceChildren();
  if (!nearby.length) {
    const item = document.createElement("li");
    item.textContent = "Belum ada titik usaha dalam radius ini. Coba perluas radius.";
    nearest.append(item);
  }
  for (const { point, meters } of nearby.slice(0, 4)) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const name = document.createElement("span");
    const value = document.createElement("strong");
    name.textContent = point[2] || pointType(point);
    value.textContent = `${format.format(Math.round(meters))} m`;
    button.append(name, value);
    button.addEventListener("click", () => {
      center = point.slice(0, 2);
      showPoint(point);
      element("analyze-business").focus();
    });
    item.append(button);
    nearest.append(item);
  }
  render();
}

function resize() {
  size = [canvas.clientWidth, canvas.clientHeight];
  const pixels = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(size[0] * pixels);
  canvas.height = Math.round(size[1] * pixels);
  context.setTransform(pixels, 0, 0, pixels, 0, 0);
  scale = Math.max(1, Math.min(size[0] / 0.29, size[1] / 0.35)) * zoom;
  render();
}

function choose(point, name = "") {
  selected = [Math.max(106.29, Math.min(107, point[0])),
    Math.max(latitudeBounds[0], Math.min(latitudeBounds[1], point[1]))];
  selectedName = name;
  if (highlighted) closeBusiness();
  updateResults();
}

function selectSearchResult({ point, name, label }) {
  center = point.slice(0, 2);
  const radiusInDegrees = Number(element("radius").value) / metersPerDegree;
  const fitZoom = Math.min(...size) * 0.36 / (scale / zoom * radiusInDegrees);
  zoom = Math.max(1.5, Math.min(label === "Kelurahan" ? 5 : 10, fitZoom));
  resize();
  choose(point, name);
  canvas.focus({ preventScroll: true });
  canvas.scrollIntoView({ block: "nearest" });
}

async function loadPlaces() {
  try {
    const response = await fetch("./places.json?v=3");
    if (!response.ok) throw new Error(`Place data returned ${response.status}`);
    const { layers } = await response.json();
    for (const layer of Object.keys(layerColors)) {
      if (!Array.isArray(layers?.[layer]) || !layers[layer].length) {
        throw new Error(`Missing points for ${layer}`);
      }
    }
    return Object.fromEntries(Object.keys(layerColors).map(layer => [layer, layers[layer]]));
  } catch (error) {
    console.error(error);
    element("layer-status").textContent = "Lapisan tambahan belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.";
    element("layer-status").hidden = false;
    return {};
  }
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
}

function movePointer(event) {
  const position = pointerPosition(event);
  const previous = pointers.get(event.pointerId);
  if (!previous) {
    if (!press && event.pointerType === "mouse") {
      canvas.classList.toggle("over-business", Boolean(pointAt(position)));
    }
    return;
  }

  pointers.set(event.pointerId, position);
  if (pointers.size === 2) {
    const [, fixed] = [...pointers].find(([id]) => id !== event.pointerId);
    const from = previous.map((coordinate, index) => (coordinate + fixed[index]) / 2);
    const to = position.map((coordinate, index) => (coordinate + fixed[index]) / 2);
    const before = Math.max(1, Math.hypot(previous[0] - fixed[0], previous[1] - fixed[1]));
    const after = Math.max(1, Math.hypot(position[0] - fixed[0], position[1] - fixed[1]));
    moveCamera(from, to, after / before);
  } else {
    const from = press.moved ? previous : press.start;
    if (!press.moved && Math.hypot(position[0] - from[0], position[1] - from[1]) <= 5) return;
    press.moved = true;
    canvas.classList.add("dragging");
    moveCamera(from, position);
  }
}

function finishPointer(event, canceled = false) {
  if (!pointers.has(event.pointerId)) return;
  pointers.delete(event.pointerId);
  suppressClick ||= canceled || press.moved;
  if (pointers.size) return;
  press = undefined;
  canvas.classList.remove("dragging");
}

async function initialize() {
  if (!context) throw new Error("Canvas unavailable");
  const pendingPlaces = loadPlaces();
  const response = await fetch("./snapshot.json");
  if (!response.ok) throw new Error(`Snapshot returned ${response.status}`);
  snapshot = await response.json();
  new ResizeObserver(resize).observe(canvas);
  resize();
  updateResults();
  element("status").hidden = true;
  element("results").hidden = false;

  element("category").addEventListener("change", () => {
    if (highlighted && !highlightedLayer) closeBusiness();
    updateResults();
  });
  element("radius").addEventListener("change", updateResults);
  element("density").addEventListener("change", render);
  element("close-business").addEventListener("click", closeBusiness);
  element("analyze-business").addEventListener("click", () => choose(highlighted));
  businessDetails.addEventListener("keydown", event => {
    if (event.key === "Escape") closeBusiness();
  });
  function changeZoom(multiplier) {
    const midpoint = size.map(dimension => dimension / 2);
    moveCamera(midpoint, midpoint, multiplier);
  }
  element("plus").addEventListener("click", () => changeZoom(1.45));
  element("minus").addEventListener("click", () => changeZoom(1 / 1.45));
  element("reset").addEventListener("click", () => {
    center = [...origin];
    zoom = 1;
    resize();
    choose(origin);
  });
  let trackpadPinch;
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    if (trackpadPinch && event.ctrlKey) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size[1] : 1;
    const position = pointerPosition(event);
    moveCamera(position, position, Math.exp(-event.deltaY * unit / 300));
  }, { passive: false });
  // Safari reports the trackpad pinch scale cumulatively through gesture events.
  function changeTrackpadPinch(event) {
    event.preventDefault();
    if (!trackpadPinch || !Number.isFinite(event.scale) || event.scale <= 0) return;
    const { anchor, scale: previousScale } = trackpadPinch;
    moveCamera(anchor, anchor, event.scale / previousScale);
    trackpadPinch.scale = event.scale;
  }
  canvas.addEventListener("gesturestart", event => {
    event.preventDefault();
    if (press?.type === "touch") return;
    trackpadPinch = { anchor: pointerPosition(event), scale: 1 };
  }, { passive: false });
  canvas.addEventListener("gesturechange", changeTrackpadPinch, { passive: false });
  canvas.addEventListener("gestureend", event => {
    changeTrackpadPinch(event);
    trackpadPinch = undefined;
  }, { passive: false });

  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0 || pointers.size === 2) return;
    if (press && (press.type !== "touch" || event.pointerType !== "touch")) return;
    const position = pointerPosition(event);
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, position);
    canvas.classList.remove("over-business");
    if (!press) {
      press = { start: position, type: event.pointerType, moved: false };
      lastPointerType = event.pointerType;
      suppressClick = false;
    }
    if (pointers.size === 2) {
      press.moved = true;
      canvas.classList.add("dragging");
    }
  });
  canvas.addEventListener("pointermove", movePointer);
  canvas.addEventListener("pointerup", event => {
    if (pointers.has(event.pointerId)) movePointer(event);
    finishPointer(event);
  });
  canvas.addEventListener("pointercancel", event => finishPointer(event, true));
  canvas.addEventListener("lostpointercapture", event => finishPointer(event, true));
  canvas.addEventListener("click", event => {
    if (suppressClick) return;
    const position = pointerPosition(event);
    const pointerType = event.pointerType || lastPointerType;
    const match = pointAt(position, pointerType === "touch" ? 20 : 12);
    if (match) showPoint(match.point, match.layer);
    else choose(unproject(...position));
  });
  canvas.addEventListener("keydown", event => {
    if (event.key === "Escape" && highlighted) closeBusiness();
    if (["+", "=", "-"].includes(event.key) && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      changeZoom(event.key === "-" ? 1 / 1.45 : 1.45);
      return;
    }
    const offsets = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,1], ArrowDown: [0,-1] };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    choose(selected.map((coordinate, index) => coordinate + offset[index] * 0.002));
  });

  places = await pendingPlaces;
  for (const layer of Object.keys(places)) {
    const checkbox = element(layer);
    checkbox.disabled = false;
    checkbox.addEventListener("change", () => {
      if (highlightedLayer === layer && !checkbox.checked) closeBusiness();
      else render();
    });
  }
  setupLocationSearch({
    snapshot, layers: places, categoryLabels: categories, typeLabel: pointType, onSelect: selectSearchResult,
  });
  render();
}

initialize().catch(error => {
  console.error(error);
  element("status").textContent = "Snapshot belum bisa dibuka. Muat ulang halaman untuk mencoba lagi.";
});
