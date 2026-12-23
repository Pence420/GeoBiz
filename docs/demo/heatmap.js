const resolution = 3;
const surface = document.createElement("canvas");
const surfaceContext = surface.getContext("2d", { willReadFrequently: true });
const stamp = document.createElement("canvas");
stamp.width = stamp.height = 32;

const stampContext = stamp.getContext("2d");
const kernel = stampContext.createRadialGradient(16, 16, 0, 16, 16, 16);
kernel.addColorStop(0, "rgba(0,0,0,.28)");
kernel.addColorStop(0.5, "rgba(0,0,0,.10)");
kernel.addColorStop(1, "rgba(0,0,0,0)");
stampContext.fillStyle = kernel;
stampContext.fillRect(0, 0, 32, 32);

const colorStrip = document.createElement("canvas");
colorStrip.width = 256;
colorStrip.height = 1;
const stripContext = colorStrip.getContext("2d");
// Match the density colors of the MapLibre layer in the full dashboard.
const gradient = stripContext.createLinearGradient(0, 0, 256, 0);
gradient.addColorStop(0, "#3157e8");
gradient.addColorStop(0.35, "#6098a9");
gradient.addColorStop(0.65, "#6d9f62");
gradient.addColorStop(1, "#c57f62");
stripContext.fillStyle = gradient;
stripContext.fillRect(0, 0, 256, 1);
const colors = stripContext.getImageData(0, 0, 256, 1).data;

export function drawBusinessHeatmap(context, points, project, [width, height], zoom) {
  if (width < 1 || height < 1) return;
  const columns = Math.ceil(width / resolution);
  const rows = Math.ceil(height / resolution);
  if (surface.width !== columns || surface.height !== rows) {
    surface.width = columns;
    surface.height = rows;
  }
  const radius = Math.min(28, 12 + zoom * 2);
  const diameter = 2 * radius / resolution;
  surfaceContext.clearRect(0, 0, columns, rows);
  surfaceContext.globalCompositeOperation = "lighter";
  for (const point of points) {
    const [x, y] = project(point);
    if (x < -radius || x > width + radius || y < -radius || y > height + radius) continue;
    surfaceContext.drawImage(stamp, (x - radius) / resolution, (y - radius) / resolution, diameter, diameter);
  }

  const pixels = surfaceContext.getImageData(0, 0, columns, rows);
  for (let index = 0; index < pixels.data.length; index += 4) {
    const density = pixels.data[index + 3];
    if (!density) continue;
    const color = density * 4;
    pixels.data[index] = colors[color];
    pixels.data[index + 1] = colors[color + 1];
    pixels.data[index + 2] = colors[color + 2];
    pixels.data[index + 3] = Math.round(density * 0.72);
  }
  surfaceContext.putImageData(pixels, 0, 0);
  context.drawImage(surface, 0, 0, columns * resolution, rows * resolution);
}
