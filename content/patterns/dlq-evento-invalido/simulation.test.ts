import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createInitialRunState,
  getSnapshot,
  reduceSimulation,
  resolveFrames,
} from "@architecture-lab/simulation-engine";
import type { SimulationDefinition } from "@architecture-lab/simulation-engine";
import { describe, expect, it } from "vitest";
import { patternCatalog } from "../../catalog";
import { dlqMoveSource } from "./example";
import metadata from "./metadata.json";
import { withDlqSimulation, withoutDlqSimulation } from "./simulation";

function readNormalized(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8")
    .replace(/\r\n/g, "\n")
    .trim();
}

function play(definition: SimulationDefinition, failureId: string | null = null) {
  let state = reduceSimulation(definition, createInitialRunState(), {
    type: "selectFailure",
    failureId,
  });
  const frames = resolveFrames(definition, failureId);
  const snapshots = [getSnapshot(definition, state)];
  for (let index = 0; index < frames.length; index += 1) {
    state = reduceSimulation(definition, state, { type: "stepForward" });
    snapshots.push(getSnapshot(definition, state));
  }
  return snapshots;
}

describe("dlq evento invalido simulations", () => {
  it("completes three events on the happy path", () => {
    const last = play(withDlqSimulation, null).at(-1)?.frame;
    expect(last?.tables.entrada).toHaveLength(0);
    expect(last?.tables.concluidos).toHaveLength(3);
    expect(last?.tables.dlq).toHaveLength(0);
  });

  it("isolates incompatible contract and still processes evt-003", () => {
    const snapshots = play(withDlqSimulation, "contrato-incompativel");
    const initial = snapshots[0]?.frame;
    expect(initial?.tables.entrada?.[1]?.cells.SchemaVersion).toBe("2");

    const last = snapshots.at(-1)?.frame;
    expect(last?.tables.entrada).toHaveLength(0);
    expect(last?.tables.concluidos).toHaveLength(2);
    expect(last?.tables.dlq).toHaveLength(1);
    expect(last?.tables.dlq?.[0]?.cells.EventId).toBe("evt-002");
    expect(last?.tables.dlq?.[0]?.cells.Motivo).toBe("SchemaVersion não suportada");
    expect(last?.tables.dlq?.[0]?.cells.Payload).toContain("evt-002");
    expect(last?.tables.concluidos?.map((row) => row.cells.EventId)).toEqual([
      "evt-001",
      "evt-003",
    ]);
  });

  it("blocks the queue without a dlq when the contract is incompatible", () => {
    const last = play(withoutDlqSimulation, "contrato-incompativel").at(-1)?.frame;
    expect(last?.tables.concluidos).toHaveLength(1);
    expect(last?.tables.entrada).toHaveLength(2);
    expect(last?.tables.entrada?.[0]?.cells.EventId).toBe("evt-002");
    expect(last?.tables.entrada?.[1]?.cells.EventId).toBe("evt-003");
  });

  it("matches the catalog metadata and the C# examples", () => {
    const summary = patternCatalog.find((pattern) => pattern.slug === metadata.slug);
    expect(summary).toBeDefined();
    expect(readNormalized("./examples/dotnet/DlqMove.cs")).toBe(dlqMoveSource.trim());
  });
});
