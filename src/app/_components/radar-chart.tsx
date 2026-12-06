import type { Interest } from "@/server/recommendation/interest-signals";
import styles from "./radar-chart.module.css";
import { CHART_RADIUS, radarGeometry } from "./radar-geometry";

// The interests chart (UC-SHLF-kid-dashboard step 5; design/shlf.md, Components), shared
// with the parent recap (design/par.md, Parent Dashboard components). A server component
// with no client script: the strengths stop here and the browser gets SVG markup. No gridlines, ticks, scale labels or numbers (BR-kid-no-metrics, §8.2.11).
// The visually hidden list says the same in words, strongest first.

/** Labels are wrapped at about this many characters, so long ones fit beside the chart. */
const LINE_LENGTH = 14;
const LINE_HEIGHT = 13;

export function interestName(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function wrap(text: string): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= LINE_LENGTH) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

/** Takes 3 to 6 interests, strongest first. */
export function RadarChart({ interests }: { interests: Interest[] }) {
  const { axes, points } = radarGeometry(interests);
  const names = new Map(interests.map((i) => [i.key, interestName(i.label)]));
  const size = CHART_RADIUS + 110;
  return (
    <figure className={styles.chart}>
      <svg
        viewBox={[-size, -size + 40, size * 2, size * 2 - 80].join(" ")}
        aria-hidden="true"
        focusable="false"
      >
        {axes.map(({ key, end }) => (
          <line
            key={key}
            x1={0}
            y1={0}
            x2={end.x}
            y2={end.y}
            className={styles.axis}
          />
        ))}
        <polygon points={points} className={styles.shape} />
        {axes.map(({ key, label }) => {
          const lines = wrap(names.get(key) ?? key);
          // Centre a multi-line label on its point.
          const top = label.y - ((lines.length - 1) * LINE_HEIGHT) / 2;
          return (
            <text
              key={key}
              x={label.x}
              y={top}
              textAnchor={label.anchor}
              dominantBaseline="middle"
              className={styles.label}
            >
              {lines.map((line, index) => (
                <tspan
                  key={line}
                  x={label.x}
                  dy={index === 0 ? 0 : LINE_HEIGHT}
                >
                  {line}
                </tspan>
              ))}
            </text>
          );
        })}
      </svg>
      <ul className={styles.hidden}>
        {interests.map(({ key, label }) => (
          <li key={key}>{interestName(label)}</li>
        ))}
      </ul>
    </figure>
  );
}
