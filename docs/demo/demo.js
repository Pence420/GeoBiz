const element = id => document.getElementById(id);
const canvas = element("map");
const context = canvas.getContext("2d");
const categories = { fnb: "F&B", retail: "Retail", services: "Services" };
const format = new Intl.NumberFormat("id-ID");
const origin = [106.8272, -6.1754];
const radians = Math.PI / 180;
const longitudeScale = Math.cos(origin[1] * radians);
const metersPerDegree = 6371000 * radians;
const latitudeBounds = [-6.39, -4.98];
let selected = [...origin];
let center = [...origin];
let zoom = 1;
let size = [0, 0];
let scale = 1;
let snapshot;
let gesture;
let highlighted;

function project([longitude, latitude]) {
  return [size[0] / 2 + (longitude - center[0]) * scale * longitudeScale,
    size[1] / 2 - (latitude - center[1]) * scale];
}

function unproject(x, y) {
  return [center[0] + (x - size[0] / 2) / (scale * longitudeScale),
    center[1] - (y - size[1] / 2) / scale];
}

function distance([longitude, latitude]) {
  const [fromLongitude, fromLatitude] = selected;
  const a = Math.sin((latitude - fromLatitude) * radians / 2) ** 2
    + Math.cos(latitude * radians) * Math.cos(fromLatitude * radians)
    * Math.sin((longitude - fromLongitude) * radians / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function circle(x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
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
  if (highlighted) {
    const [px, py] = project(highlighted);
    circle(px, py, 6);
    context.fillStyle = "#b76b34";
    context.fill();
    context.strokeStyle = "#fff";
    context.stroke();
  }
  circle(x, y, 5);
  context.fillStyle = "#713214";
  context.fill();
  context.strokeStyle = "#fff";
  context.stroke();
}

function updateResults() {
  if (!snapshot) return;
  const radius = Number(element("radius").value);
  const category = element("category").value;
  const nearby = snapshot.business[category].map(point => ({ point, meters: distance(point) }))
    .filter(item => item.meters <= radius).sort((a, b) => a.meters - b.meters);
  const inner = nearby.filter(item => item.meters <= radius / 2).length;
  element("location").textContent = `${selected[1].toFixed(4)}, ${selected[0].toFixed(4)}`;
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
    name.textContent = point[2] || point[3].replaceAll("_", " ");
    value.textContent = `${format.format(Math.round(meters))} m`;
    button.append(name, value);
    button.addEventListener("click", () => {
      highlighted = point;
      center = point.slice(0, 2);
      render();
    });
    item.append(button);
    nearest.append(item);
  }
  highlighted = undefined;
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

function choose(point) {
  selected = [Math.max(106.29, Math.min(107, point[0])),
    Math.max(latitudeBounds[0], Math.min(latitudeBounds[1], point[1]))];
  updateResults();
}

async function initialize() {
  if (!context) throw new Error("Canvas unavailable");
  const response = await fetch("./snapshot.json");
  if (!response.ok) throw new Error(`Snapshot returned ${response.status}`);
  snapshot = await response.json();
  new ResizeObserver(resize).observe(canvas);
  resize();
  updateResults();
  element("status").hidden = true;
  element("results").hidden = false;

  element("category").addEventListener("change", updateResults);
  element("radius").addEventListener("change", updateResults);
  element("density").addEventListener("change", render);
  function changeZoom(multiplier) {
    zoom = Math.min(20, Math.max(0.35, zoom * multiplier));
    resize();
  }
  element("plus").addEventListener("click", () => changeZoom(1.45));
  element("minus").addEventListener("click", () => changeZoom(1 / 1.45));
  element("reset").addEventListener("click", () => {
    center = [...origin];
    zoom = 1;
    resize();
    choose(origin);
  });
  canvas.addEventListener("pointerdown", event => {
    if (gesture || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, start: [...center], moved: false };
  });
  canvas.addEventListener("pointermove", event => {
    if (gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.hypot(dx, dy) > 5) gesture.moved = true;
    if (!gesture.moved) return;
    center = [gesture.start[0] - dx / (scale * longitudeScale), gesture.start[1] + dy / scale];
    render();
  });
  canvas.addEventListener("pointerup", event => {
    if (gesture?.id !== event.pointerId) return;
    if (!gesture.moved) {
      const rect = canvas.getBoundingClientRect();
      choose(unproject(event.clientX - rect.left, event.clientY - rect.top));
    }
    gesture = undefined;
  });
  canvas.addEventListener("pointercancel", event => {
    if (gesture?.id === event.pointerId) gesture = undefined;
  });
  canvas.addEventListener("keydown", event => {
    const offsets = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,1], ArrowDown: [0,-1] };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    choose(selected.map((coordinate, index) => coordinate + offset[index] * 0.002));
  });
}

initialize().catch(error => {
  console.error(error);
  element("status").textContent = "Snapshot belum bisa dibuka. Muat ulang halaman untuk mencoba lagi.";
});
