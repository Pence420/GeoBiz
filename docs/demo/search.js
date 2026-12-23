const normalize = name => name.toLocaleLowerCase("id").normalize("NFKD")
  .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function areaPoint(polygons) {
  let point = polygons[0][0][0];
  let widest = 0;
  // The midpoint of an interior interval avoids placing results in holes.
  for (const rings of polygons) {
    const latitudes = rings[0].map(([, latitude]) => latitude);
    const latitude = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
    const crossings = [];
    for (const ring of rings) {
      for (let index = 1; index < ring.length; index++) {
        const [left, bottom] = ring[index - 1];
        const [right, top] = ring[index];
        if ((bottom > latitude) !== (top > latitude)) {
          crossings.push(left + (right - left) * (latitude - bottom) / (top - bottom));
        }
      }
    }
    crossings.sort((a, b) => a - b);
    for (let index = 1; index < crossings.length; index += 2) {
      const width = crossings[index] - crossings[index - 1];
      if (width <= widest) continue;
      widest = width;
      point = [(crossings[index] + crossings[index - 1]) / 2, latitude];
    }
  }
  return point;
}

function searchIndex(outline, businesses, layers, categoryLabels, typeLabel) {
  const items = outline.map(([name, , polygons]) => ({
    name: name.toLocaleLowerCase("id").replace(/(^|\s)\p{L}/gu, match => match.toLocaleUpperCase("id")),
    point: areaPoint(polygons),
    label: "Kelurahan",
  }));
  for (const [category, points] of Object.entries(businesses)) {
    for (const point of points) {
      if (point[2]) items.push({ name: point[2], point, label: categoryLabels[category] });
    }
  }
  for (const points of Object.values(layers)) {
    for (const point of points) {
      if (point[2]) items.push({ name: point[2], point, label: typeLabel(point) });
    }
  }
  return items.map(item => ({ ...item, key: normalize(item.name) }));
}

function findPlaces(items, query) {
  const words = query.split(" ");
  const ranked = [];
  for (const item of items) {
    if (!words.every(word => item.key.includes(word))) continue;
    const rank = item.key === query ? 0 : item.key.startsWith(query) ? 1 : 2;
    ranked.push({ item, rank });
  }
  ranked.sort((a, b) => a.rank - b.rank
    || a.item.name.length - b.item.name.length
    || a.item.name.localeCompare(b.item.name, "id"));
  const results = [];
  for (const { item } of ranked) {
    // Adjacent platforms for the same named stop only need one search row.
    const samePlace = results.some(result => result.key === item.key && result.label === item.label
      && Math.hypot(result.point[0] - item.point[0], result.point[1] - item.point[1]) < 0.001);
    if (!samePlace) results.push(item);
    if (results.length === 7) break;
  }
  return results;
}

export function setupLocationSearch({ snapshot, layers, categoryLabels, typeLabel, onSelect }) {
  const form = document.getElementById("place-search");
  const input = document.getElementById("place-query");
  const suggestions = document.getElementById("place-suggestions");
  const matches = document.getElementById("place-matches");
  const feedback = document.getElementById("place-feedback");
  const items = searchIndex(snapshot.outline, snapshot.business, layers, categoryLabels, typeLabel);
  let results = [];

  function select(result) {
    input.value = result.name;
    suggestions.hidden = true;
    onSelect(result);
  }

  function update() {
    const query = normalize(input.value);
    matches.replaceChildren();
    results = query.length >= 2 ? findPlaces(items, query) : [];
    suggestions.hidden = query.length < 2;
    feedback.hidden = results.length > 0;
    feedback.textContent = results.length ? "" : "Tempat belum ditemukan. Coba nama lain di Jakarta.";
    for (const result of results) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      const label = document.createElement("small");
      button.type = "button";
      button.textContent = result.name;
      label.textContent = result.label;
      button.append(label);
      button.addEventListener("click", () => select(result));
      item.append(button);
      matches.append(item);
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    update();
    if (results.length) select(results[0]);
  });
  form.addEventListener("keydown", event => {
    if (event.key === "Escape" && !suggestions.hidden) {
      event.preventDefault();
      suggestions.hidden = true;
      input.focus();
    }
    if (event.key === "ArrowDown" && event.target === input && !suggestions.hidden) {
      matches.querySelector("button")?.focus();
      event.preventDefault();
    }
  });
  input.addEventListener("input", update);
  input.addEventListener("click", update);
  for (const eventName of ["pointerdown", "focusin"]) {
    document.addEventListener(eventName, event => {
      if (!form.contains(event.target)) suggestions.hidden = true;
    });
  }
  input.disabled = false;
  document.getElementById("place-submit").disabled = false;
}
