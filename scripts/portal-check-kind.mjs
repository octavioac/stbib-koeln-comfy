/**
 * Ordnet einen gescheiterten Portal-Check ein, damit der Workflow einen
 * Ausfall des Katalogs nicht als Änderung am Katalog meldet.
 *
 * Aufruf: node scripts/portal-check-kind.mjs <playwright-report.json>
 * Ausgabe: ok | unreachable | contract
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Steht in jeder Fehlermeldung, die tests/selectors.spec.ts bei 5xx oder Netzfehlern wirft. */
export const UNREACHABLE = "Portal nicht erreichbar";

function collectTests(suite, out) {
  for (const spec of suite.specs ?? []) out.push(...(spec.tests ?? []));
  for (const child of suite.suites ?? []) collectTests(child, out);
  return out;
}

/**
 * @param {any} report JSON-Bericht von Playwright (Reporter "json")
 * @returns {"ok" | "unreachable" | "contract"}
 */
export function classifyReport(report) {
  // Ohne Bericht oder bei globalen Fehlern (z. B. Syntaxfehler im Test) lieber laut melden.
  if (!report || (report.errors ?? []).length > 0) return "contract";

  const tests = (report.suites ?? []).flatMap((suite) => collectTests(suite, []));
  const failed = tests.filter((t) => t.status === "unexpected");
  if (failed.length === 0) return "ok";

  const allUnreachable = failed.every((t) => {
    const last = t.results?.at(-1);
    const messages = (last?.errors ?? []).map((e) => e.message ?? "");
    return messages.length > 0 && messages.every((m) => m.includes(UNREACHABLE));
  });
  return allUnreachable ? "unreachable" : "contract";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let report = null;
  try {
    report = JSON.parse(readFileSync(process.argv[2], "utf8"));
  } catch {
    // Kein lesbarer Bericht: classifyReport(null) meldet "contract".
  }
  console.log(classifyReport(report));
}
