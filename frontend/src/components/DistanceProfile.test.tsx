import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { BusinessFeature } from "../lib/api";
import { DistanceProfile, distanceMeters } from "./DistanceProfile";

it("separates rings, excludes distant points and opens the nearest", () => {
  const center = { latitude: -6.2, longitude: 106.8 };
  const points = [0.006, 0.01, 0.001].map(offset => ({
    geometry: { coordinates: [106.8, center.latitude + offset] },
    properties: { name: String(offset) },
  } as BusinessFeature));
  expect(distanceMeters(center, points[2].geometry.coordinates)).toBeCloseTo(111.195, 2);
  const onInspect = vi.fn();
  const props = { center, businesses: points, category: "Retail", onInspect };
  const { rerender } = render(<DistanceProfile {...props} radius={1000} />);
  expect(screen.getAllByRole("progressbar").map(el => el.getAttribute("value"))).toEqual(["1", "1"]);
  fireEvent.click(screen.getByText(/terdekat/));
  expect(onInspect).toHaveBeenCalledWith(points[2]);
  rerender(<DistanceProfile {...props} radius={100} />);
  expect(screen.getByText(/Belum ada usaha/)).toBeTruthy();
});
