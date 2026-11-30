/**
 * Der tägliche Portal-Check soll zwei Fälle getrennt melden: Das Portal war
 * nicht erreichbar (5xx, Netzfehler) oder es hat sich wirklich geändert.
 * classifyReport() liest dafür den JSON-Bericht von Playwright.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyReport, UNREACHABLE } from "../../scripts/portal-check-kind.mjs";

function report(...tests) {
  return {
    errors: [],
    suites: [
      {
        title: "selectors.spec.ts",
        suites: [{ title: "Gruppe", specs: tests.map((t, i) => ({ title: `Test ${i}`, tests: [t] })) }],
      },
    ],
  };
}

const passed = { status: "expected", results: [{ status: "passed", errors: [] }] };
const flaky = {
  status: "flaky",
  results: [
    { status: "failed", errors: [{ message: `Error: ${UNREACHABLE}: HTTP 503` }] },
    { status: "passed", errors: [] },
  ],
};
const unreachable = {
  status: "unexpected",
  results: [
    { status: "failed", errors: [{ message: `Error: ${UNREACHABLE}: HTTP 503 für https://x` }] },
    { status: "failed", errors: [{ message: `Error: ${UNREACHABLE}: HTTP 502 für https://x` }] },
  ],
};
const contract = {
  status: "unexpected",
  results: [{ status: "failed", errors: [{ message: "Error: expect(received).toContain(expected)" }] }],
};

describe("classifyReport", () => {
  it("meldet ok, wenn nichts gescheitert ist (auch bei flaky Tests)", () => {
    expect(classifyReport(report(passed, flaky))).toBe("ok");
  });

  it("meldet unreachable, wenn alle Fehlschläge am Portal-Ausfall liegen", () => {
    expect(classifyReport(report(passed, unreachable, unreachable))).toBe("unreachable");
  });

  it("meldet contract, sobald ein Test aus anderem Grund scheitert", () => {
    expect(classifyReport(report(unreachable, contract))).toBe("contract");
  });

  it("wertet nur den letzten Versuch eines Tests", () => {
    const lastContract = {
      status: "unexpected",
      results: [unreachable.results[0], contract.results[0]],
    };
    expect(classifyReport(report(lastContract))).toBe("contract");
  });

  it("nutzt denselben Marker wie tests/selectors.spec.ts", () => {
    const spec = readFileSync(new URL("../selectors.spec.ts", import.meta.url), "utf8");
    expect(spec).toContain(`const UNREACHABLE = "${UNREACHABLE}";`);
  });

  it("meldet contract bei globalen Fehlern oder fehlendem Bericht", () => {
    expect(classifyReport({ ...report(passed), errors: [{ message: "SyntaxError" }] })).toBe("contract");
    expect(classifyReport(null)).toBe("contract");
  });
});
