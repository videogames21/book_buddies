import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RadarChart } from "./radar-chart";
import { CHART_RADIUS, radarGeometry } from "./radar-geometry";

// UC-SHLF-kid-dashboard 5, chart (design/shlf.md, Tests): the pinned geometry, with
// fixed input, and the chart's rendered markup.

const points = (shape: string) =>
  shape.split(" ").map((p) => p.split(",").map(Number));

describe("radarGeometry", () => {
  it("puts the axes in the fixed interest-list order, whatever order the strengths come in, and each point at 0.25 + 0.75 × strength of the radius", () => {
    // Strongest first, as the profile returns them.
    const shape = radarGeometry([
      { key: "mystery", strength: 1 },
      { key: "animals", strength: 0.5 },
      { key: "fantasy", strength: 0 },
    ]);
    // Genres before subjects: fantasy, mystery, then the subject animals.
    expect(shape.axes.map((a) => a.key)).toEqual([
      "fantasy",
      "mystery",
      "animals",
    ]);
    // First axis straight up, then clockwise every 120°.
    expect(points(shape.points)).toEqual([
      [0, -22.5],
      [77.9, 45],
      [-48.7, 28.1],
    ]);
    expect(shape.axes[0].end).toEqual({ x: 0, y: -CHART_RADIUS });
    expect(shape.axes[0].label.anchor).toBe("middle");
    expect(shape.axes[1].label.anchor).toBe("start");
    expect(shape.axes[2].label.anchor).toBe("end");
  });

  it("does not rescale to the strongest: weak interests stay small", () => {
    const shape = radarGeometry([
      { key: "fantasy", strength: 0.2 },
      { key: "mystery", strength: 0.2 },
      { key: "adventure", strength: 0.2 },
      { key: "space", strength: 0.2 },
    ]);
    for (const [x, y] of points(shape.points)) {
      expect(Math.hypot(x, y)).toBeCloseTo(CHART_RADIUS * 0.4, 0);
    }
  });

  it("ties keep the fixed list's order", () => {
    const keys = (input: { key: string; strength: number }[]) =>
      radarGeometry(input).axes.map((a) => a.key);
    const tied = [
      { key: "space", strength: 0.5 },
      { key: "realistic fiction", strength: 0.5 },
      { key: "dinosaurs", strength: 0.5 },
    ];
    expect(keys(tied)).toEqual(["realistic fiction", "space", "dinosaurs"]);
    expect(keys([...tied].reverse())).toEqual(keys(tied));
  });
});

describe("RadarChart markup", () => {
  const six = [
    { key: "fantasy", label: "fantasy", strength: 1 },
    {
      key: "magic & mythical creatures",
      label: "magic & mythical creatures",
      strength: 0.8,
    },
    { key: "mystery", label: "mystery", strength: 0.5 },
    { key: "space", label: "space", strength: 0.5 },
    { key: "adventure", label: "adventure", strength: 0.3 },
    { key: "dinosaurs", label: "dinosaurs", strength: 0.1 },
  ];
  const html = renderToStaticMarkup(
    createElement(RadarChart, { interests: six }),
  );

  it("draws one labelled axis per interest and a hidden list of the names, strongest first", () => {
    expect(html.match(/<line /g)).toHaveLength(6);
    expect(html.match(/<text /g)).toHaveLength(6);
    const hidden = (/<ul[^>]*>(.*)<\/ul>/.exec(html)?.[1] ?? "").replaceAll(
      "&amp;",
      "&",
    );
    expect(hidden.split(/<[^>]*>/).filter(Boolean)).toEqual([
      "Fantasy",
      "Magic & mythical creatures",
      "Mystery",
      "Space",
      "Adventure",
      "Dinosaurs",
    ]);
  });

  it("shows only the interest names: no number, tick, scale label or strength", () => {
    const text = html
      .split(/<[^>]*>/)
      .filter(Boolean)
      .join(" ")
      .replaceAll("&amp;", "&");
    expect(text).not.toMatch(/\d|%/);
    for (const { label } of six) {
      for (const word of label.split(" ")) {
        expect(text.toLowerCase()).toContain(word);
      }
    }
    expect(html).not.toMatch(/strength|<circle|grid|tick/i);
  });
});
