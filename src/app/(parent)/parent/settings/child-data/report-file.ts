import type { ChildDataReport } from "./report-model";

export const REPORT_FILENAME = "bookbuddies-child-data-report.html";

const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (match) => HTML_ENTITIES[match]);
}

export function renderChildDataReportHtml(
  report: ChildDataReport,
  embeddedAvatars: ReadonlyMap<string, string>,
) {
  const sections = report
    .map(({ label, purpose, empty, fields, records }) => {
      const definitions = fields
        .map(
          ({ label, explanation }) =>
            `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(explanation)}</dd></div>`,
        )
        .join("");
      const glossary = definitions
        ? `<details><summary>What these fields mean</summary><dl>${definitions}</dl></details>`
        : "";
      const tables = records
        .map(({ heading, summary, rows }) => {
          const body = rows
            .map((row) => {
              const image = row.avatar
                ? embeddedAvatars.get(row.avatar)
                : undefined;
              if (row.avatar && !image?.startsWith("data:image/png;base64,")) {
                throw new Error("Unable to embed the report avatar.");
              }
              const value = image
                ? `<img src="${escapeHtml(image)}" alt="Child's selected character" width="72" height="72">`
                : escapeHtml(row.value);
              return `<tr><th scope="row">${escapeHtml(row.label)}</th><td>${value}</td></tr>`;
            })
            .join("");
          const table = `<table><caption>${escapeHtml(heading)}</caption><thead><tr><th scope="col">Field</th><th scope="col">Value</th></tr></thead><tbody>${body}</tbody></table>`;
          return summary
            ? `<details><summary>${escapeHtml(summary)}</summary>${table}</details>`
            : table;
        })
        .join("");
      return `<section aria-label="${escapeHtml(label)}"><h2>${escapeHtml(label)}</h2><p>${escapeHtml(purpose)}</p>${glossary}${tables || `<p>${escapeHtml(empty)}</p>`}</section>`;
    })
    .join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BookBuddies child data report</title><style>
body{max-width:56rem;margin:auto;padding:1rem;font:1rem/1.5 system-ui,sans-serif;color:#1a2e29}
section{margin-block:1.5rem}table{width:100%;border-collapse:collapse;margin-block:1rem;table-layout:fixed}
caption{text-align:left;font-weight:700;margin-bottom:.25rem}th,td{padding:.4rem;border:1px solid #aab6ae;text-align:left;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}
thead{background:#eef3ed}img{max-width:100%;height:auto}
details{margin-block:.6rem}summary{cursor:pointer;padding-block:.35rem;font-weight:600}
dt{font-weight:600}dd{margin:0 0 .5rem}
@media print{tr{break-inside:avoid}details::details-content{content-visibility:visible}}
</style></head><body><main><h1>Stored information</h1>${sections}</main></body></html>`;
}

async function loadAvatar(src: string) {
  const response = await fetch(src);
  if (!response.ok) throw new Error("Unable to load the report avatar.");
  const image = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error("Unable to embed the report avatar."));
    };
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Unable to embed the report avatar."));
    };
    reader.readAsDataURL(image);
  });
}

export async function buildReportFile(report: ChildDataReport) {
  const avatars = new Set<string>();
  for (const { records } of report) {
    for (const { rows } of records) {
      for (const { avatar } of rows) if (avatar) avatars.add(avatar);
    }
  }
  const entries = await Promise.all(
    [...avatars].map(async (src) => [src, await loadAvatar(src)] as const),
  );
  const html = renderChildDataReportHtml(report, new Map(entries));
  return new Blob([html], { type: "text/html; charset=utf-8" });
}
