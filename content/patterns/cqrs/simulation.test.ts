import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createInitialRunState,
  getSnapshot,
  reduceSimulation,
  resolveFrames,
} from "@architecture-lab/simulation-engine";
import type {
  FrameDefinition,
  SimulationDefinition,
  TableRow,
} from "@architecture-lab/simulation-engine";
import { describe, expect, it } from "vitest";
import { patternCatalog } from "../../catalog";
import { projectorSource, sameDatabaseSource, sharedOrderSource } from "./example";
import metadata from "./metadata.json";
import {
  asyncProjectionSimulation,
  sameDatabaseSimulation,
  sharedModelSimulation,
} from "./simulation";

function readNormalized(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8")
    .replace(/\r\n/g, "\n")
    .trim();
}

function play(definition: SimulationDefinition, failureId: string | null = null, speed = 1) {
  let state = reduceSimulation(definition, createInitialRunState(), {
    type: "selectFailure",
    failureId,
  });
  state = reduceSimulation(definition, state, { type: "setSpeed", speed });
  const frames = resolveFrames(definition, failureId);
  for (let index = 0; index < frames.length; index += 1) {
    state = reduceSimulation(definition, state, { type: "stepForward" });
  }
  return getSnapshot(definition, state);
}

function cell(rows: TableRow[] | undefined, rowId: string, column: string): string | undefined {
  return rows?.find((row) => row.id === rowId)?.cells[column];
}

function assertQueriesDoNotChangeWrite(
  definition: SimulationDefinition,
  failureId: string | null,
  writeTableId: string,
) {
  const frames = resolveFrames(definition, failureId);
  let previous = definition.initial.tables[writeTableId];
  for (const frame of frames) {
    if (frame.event.type.startsWith("query.")) {
      expect(frame.tables[writeTableId], `${failureId ?? "happy"}:${frame.id}`).toEqual(previous);
    }
    previous = frame.tables[writeTableId];
  }
}

function versionsBeforeApply(frames: FrameDefinition[], writeTable: string, readTable: string) {
  const applyIndex = frames.findIndex((frame) => frame.event.type === "projection.applied");
  expect(applyIndex).toBeGreaterThan(0);
  const committed = frames.find(
    (frame) => cell(frame.tables[writeTable], "1042", "Versão") === "2",
  );
  expect(committed).toBeDefined();
  const beforeApply = frames.slice(0, applyIndex);
  for (const frame of beforeApply) {
    if (cell(frame.tables[writeTable], "1042", "Versão") === "2") {
      expect(cell(frame.tables[readTable], "1042", "Versão")).toBe("1");
    }
  }
}

describe("cqrs simulations", () => {
  it("reads the same row after the shared model commits", () => {
    const frames = resolveFrames(sharedModelSimulation, null);
    const commit = frames.find((frame) => frame.id === "order-approved");
    expect(cell(commit?.tables.pedido, "1042", "Estado")).toBe("Aprovado");
    expect(cell(commit?.tables.pedido, "1042", "Versão")).toBe("2");
    expect(commit?.tables.consulta).toEqual([]);
    const last = frames.at(-1);
    expect(cell(last?.tables.consulta, "1042", "Estado")).toBe("Aprovado");
    expect(cell(last?.tables.consulta, "1042", "Versão")).toBe("2");
    expect(cell(last?.tables.consulta, "1042", "Origem")).toBe("Mesma linha");
    expect(last?.tables.pedido).toEqual(commit?.tables.pedido);
  });

  it("keeps the summary on the same commit and lets the query only read", () => {
    const frames = resolveFrames(sameDatabaseSimulation, null);
    const commit = frames.find((frame) => frame.id === "command-committed");
    expect(commit?.tables.pedido).toEqual(commit?.tables.resumo);
    expect(cell(commit?.tables.resumo, "1042", "Estado")).toBe("Aprovado");
    expect(commit?.tables.consulta).toEqual([]);
    const read = frames.find((frame) => frame.id === "summary-read");
    expect(read?.tables.pedido).toEqual(commit?.tables.pedido);
    expect(read?.tables.resumo).toEqual(commit?.tables.resumo);
    expect(cell(read?.tables.consulta, "1042", "Fonte")).toBe("Resumo");
    expect(cell(read?.tables.consulta, "1042", "Versão")).toBe("2");
  });

  it("returns the previous version until the projector applies the event", () => {
    const frames = resolveFrames(asyncProjectionSimulation, null);
    versionsBeforeApply(frames, "escrita", "leitura");
    const stale = frames.find((frame) => frame.id === "happy-stale");
    expect(cell(stale?.tables.escrita, "1042", "Estado")).toBe("Aprovado");
    expect(cell(stale?.tables.escrita, "1042", "Versão")).toBe("2");
    expect(cell(stale?.tables.leitura, "1042", "Versão")).toBe("1");
    expect(cell(stale?.tables.consulta, "1042", "Estado")).toBe("Pendente");
    expect(cell(stale?.tables.eventos, "approved", "Estado")).toBe("Pendente");
    const projected = frames.find((frame) => frame.id === "happy-project");
    expect(cell(projected?.tables.leitura, "1042", "Estado")).toBe("Aprovado");
    expect(cell(projected?.tables.consulta, "1042", "Estado")).toBe("Pendente");
    const last = frames.at(-1);
    expect(cell(last?.tables.consulta, "1042", "Estado")).toBe("Aprovado");
    expect(cell(last?.tables.consulta, "1042", "Versão")).toBe("2");
    expect(cell(last?.tables.leitura, "1042", "Total")).toBe("R$ 350,00");
  });

  it("keeps the read model at v1 while the projector is down and converges after recovery", () => {
    const frames = resolveFrames(asyncProjectionSimulation, "projector-down");
    const widened = frames.find((frame) => frame.id === "down-ship");
    expect(cell(widened?.tables.escrita, "1042", "Versão")).toBe("3");
    expect(cell(widened?.tables.leitura, "1042", "Versão")).toBe("1");
    expect(widened?.components.find((item) => item.id === "projector")?.status).toBe("failure");
    const back = frames.find((frame) => frame.id === "down-back");
    expect(cell(back?.tables.leitura, "1042", "Versão")).toBe("1");
    expect(back?.tables.eventos?.every((row) => row.cells.Estado === "Pendente")).toBe(true);
    const last = frames.at(-1);
    expect(cell(last?.tables.escrita, "1042", "Estado")).toBe("Enviado");
    expect(cell(last?.tables.leitura, "1042", "Estado")).toBe("Enviado");
    expect(cell(last?.tables.leitura, "1042", "Versão")).toBe("3");
    expect(cell(last?.tables.consulta, "1042", "Versão")).toBe("3");
  });

  it("doubles an accumulator and leaves the order status unchanged", () => {
    const frames = resolveFrames(asyncProjectionSimulation, "duplicate-total");
    const redelivery = frames.find((frame) => frame.id === "dup-redeliver");
    expect(cell(redelivery?.tables.leitura, "1042", "Total")).toBe("R$ 350,00");
    const last = frames.at(-1);
    expect(cell(last?.tables.escrita, "1042", "Valor")).toBe("R$ 350,00");
    expect(cell(last?.tables.escrita, "1042", "Estado")).toBe("Aprovado");
    expect(cell(last?.tables.escrita, "1042", "Versão")).toBe("2");
    expect(cell(last?.tables.leitura, "1042", "Estado")).toBe("Aprovado");
    expect(cell(last?.tables.leitura, "1042", "Total")).toBe("R$ 700,00");
    expect(cell(last?.tables.consulta, "1042", "Total")).toBe("R$ 700,00");
  });

  it("ignores a duplicate delivery without adding to the total", () => {
    const frames = resolveFrames(asyncProjectionSimulation, "duplicate-ignored");
    const last = frames.at(-1);
    expect(cell(last?.tables.leitura, "1042", "Total")).toBe("R$ 350,00");
    expect(cell(last?.tables.leitura, "1042", "Versão")).toBe("2");
    expect(cell(last?.tables.consulta, "1042", "Total")).toBe("R$ 350,00");
    expect(last?.tables.eventos?.some((row) => row.cells.Estado === "Ignorado")).toBe(true);
    expect(frames.filter((frame) => frame.event.type === "projection.applied")).toHaveLength(1);
  });

  it("regresses the projection when a late incremental event is applied", () => {
    const frames = resolveFrames(asyncProjectionSimulation, "version-regressed");
    const jumped = frames.find((frame) => frame.id === "reg-apply-v3");
    expect(cell(jumped?.tables.leitura, "1042", "Versão")).toBe("3");
    expect(cell(jumped?.tables.leitura, "1042", "Total")).toBe("R$ 0,00");
    const last = frames.at(-1);
    expect(cell(last?.tables.escrita, "1042", "Estado")).toBe("Enviado");
    expect(cell(last?.tables.escrita, "1042", "Versão")).toBe("3");
    expect(cell(last?.tables.leitura, "1042", "Estado")).toBe("Aprovado");
    expect(cell(last?.tables.leitura, "1042", "Versão")).toBe("2");
    expect(cell(last?.tables.consulta, "1042", "Estado")).toBe("Aprovado");
  });

  it("holds the gap and then applies versions in order", () => {
    const frames = resolveFrames(asyncProjectionSimulation, "version-gap");
    const held = frames.find((frame) => frame.id === "gap-hold");
    expect(cell(held?.tables.leitura, "1042", "Versão")).toBe("1");
    expect(cell(held?.tables.eventos, "shipped", "Estado")).toBe("Retido");
    const versions = frames.map((frame) => cell(frame.tables.leitura, "1042", "Versão"));
    expect(versions.indexOf("3")).toBeGreaterThan(versions.indexOf("2"));
    expect(versions.includes("3") && versions.indexOf("3") < versions.indexOf("2")).toBe(false);
    const last = frames.at(-1);
    expect(cell(last?.tables.escrita, "1042", "Versão")).toBe("3");
    expect(cell(last?.tables.leitura, "1042", "Estado")).toBe("Enviado");
    expect(cell(last?.tables.leitura, "1042", "Versão")).toBe("3");
    expect(cell(last?.tables.leitura, "1042", "Total")).toBe("R$ 350,00");
  });

  it("rebuilds the lost projection from the current write model", () => {
    const frames = resolveFrames(asyncProjectionSimulation, "projection-rebuilt");
    const lost = frames.find((frame) => frame.id === "rebuild-lost");
    expect(cell(lost?.tables.escrita, "1042", "Versão")).toBe("2");
    expect(lost?.tables.leitura).toEqual([]);
    const copy = frames.find((frame) => frame.id === "rebuild-ship");
    expect(cell(copy?.tables.escrita, "1042", "Versão")).toBe("3");
    expect(copy?.tables.leitura).toEqual([]);
    const refused = frames.find((frame) => frame.id === "rebuild-refuse");
    expect(refused?.tables.leitura).toEqual([]);
    const last = frames.at(-1);
    expect(cell(last?.tables.escrita, "1042", "Estado")).toBe("Enviado");
    expect(cell(last?.tables.leitura, "1042", "Estado")).toBe("Enviado");
    expect(cell(last?.tables.leitura, "1042", "Versão")).toBe("3");
    expect(cell(last?.tables.consulta, "1042", "Versão")).toBe("3");
    expect(last?.tables.eventos?.some((row) => row.cells.Estado === "Fora da cópia")).toBe(true);
    expect(frames.some((frame) => frame.event.type === "projection.copy")).toBe(true);
  });

  it("does not let a query change the write model", () => {
    assertQueriesDoNotChangeWrite(sharedModelSimulation, null, "pedido");
    assertQueriesDoNotChangeWrite(sameDatabaseSimulation, null, "pedido");
    assertQueriesDoNotChangeWrite(asyncProjectionSimulation, null, "escrita");
    for (const failure of asyncProjectionSimulation.failures) {
      assertQueriesDoNotChangeWrite(asyncProjectionSimulation, failure.id, "escrita");
    }
  });

  it("finishes every script at the same snapshot twice, including a faster clock", () => {
    const definitions = [sharedModelSimulation, sameDatabaseSimulation, asyncProjectionSimulation];
    for (const definition of definitions) {
      const once = play(definition);
      const twice = play(definition, null, 2);
      expect(once.status).toBe("completed");
      expect(twice.frame.tables).toEqual(once.frame.tables);
      expect(twice.stepIndex).toBe(once.stepIndex);
      for (const failure of definition.failures) {
        const snapshot = play(definition, failure.id);
        expect(snapshot.status).toBe("completed");
        expect(snapshot.stepIndex).toBe(failure.frames.length - 1);
      }
    }
  });

  it("restores the previous records when the step goes back", () => {
    const frames = resolveFrames(asyncProjectionSimulation, null);
    const staleIndex = frames.findIndex((frame) => frame.id === "happy-stale");
    let state = createInitialRunState();
    for (let index = 0; index <= staleIndex; index += 1) {
      state = reduceSimulation(asyncProjectionSimulation, state, { type: "stepForward" });
    }
    const stale = getSnapshot(asyncProjectionSimulation, state);
    expect(cell(stale.frame.tables.consulta, "1042", "Estado")).toBe("Pendente");
    state = reduceSimulation(asyncProjectionSimulation, state, { type: "stepBack" });
    const previous = getSnapshot(asyncProjectionSimulation, state);
    expect(previous.frame.tables.consulta).toEqual([]);
    expect(cell(previous.frame.tables.escrita, "1042", "Versão")).toBe("2");
  });

  it("matches the catalog metadata and the C# examples", () => {
    const summary = patternCatalog.find((pattern) => pattern.slug === "cqrs");
    expect(summary).toMatchObject(metadata);
    expect(summary?.status).toBe("available");
    expect(readNormalized("./examples/dotnet/SharedOrder.cs")).toBe(sharedOrderSource.trim());
    expect(readNormalized("./examples/dotnet/SameDatabase.cs")).toBe(sameDatabaseSource.trim());
    expect(readNormalized("./examples/dotnet/ProjectOrderApproved.cs")).toBe(
      projectorSource.trim(),
    );
  });
});
