import {
  AVATAR_KEYS,
  avatarSrc,
  type AvatarKey,
} from "@/server/accounts-family/avatars";

function isAvatarKey(value: string): value is AvatarKey {
  return (AVATAR_KEYS as readonly string[]).includes(value);
}

export const REPORT_FILENAME = "bookbuddies-child-data-report.html";

/** Wrap the already-rendered report without interpolating any child data into code. */
export function createReportDocument(
  reportMarkup: string,
  styleText: string,
): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>BookBuddies child data report</title>
  <style>${styleText}</style>
</head>
<body>
  <main>${reportMarkup}</main>
</body>
</html>`;
}

function readDocumentStyles(): string {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      rules.push(...Array.from(sheet.cssRules, (rule) => rule.cssText));
    } catch {
      // The app only uses same-origin styles. Ignore a browser-injected or
      // cross-origin sheet rather than preventing the parent from exporting.
    }
  }
  return rules.join("\n");
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Profile character could not be embedded"));
      }
    });
    reader.addEventListener("error", () => {
      reject(new Error("Profile character could not be embedded"));
    });
    reader.readAsDataURL(blob);
  });
}

async function embedAvatar(image: HTMLImageElement): Promise<void> {
  const key = image.getAttribute("data-avatar");
  if (!key || !isAvatarKey(key)) {
    throw new Error("Unknown profile character");
  }
  const response = await fetch(avatarSrc(key), { credentials: "same-origin" });
  if (!response.ok) throw new Error("Profile character could not be read");
  const dataUrl = await blobToDataUrl(await response.blob());
  image.setAttribute("src", dataUrl);
  image.setAttribute("loading", "eager");
  image.removeAttribute("srcset");
  image.removeAttribute("sizes");
  image.removeAttribute("data-avatar");
}

/**
 * Clone the visible report after the fresh export snapshot has rendered. Text is
 * serialized by the browser (and therefore escaped), the same CSS is retained,
 * and only the selected public character asset is embedded as a data URL.
 */
export async function createStandaloneReport(
  report: HTMLElement,
): Promise<string> {
  const clone = report.cloneNode(true) as HTMLElement;
  const images = Array.from(
    clone.querySelectorAll<HTMLImageElement>("img[data-avatar]"),
  );
  await Promise.all(images.map(embedAvatar));
  return createReportDocument(clone.outerHTML, readDocumentStyles());
}

/** A temporary blob URL is never added to history and is revoked immediately. */
export function saveReport(html: string): void {
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = REPORT_FILENAME;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1_000);
}
