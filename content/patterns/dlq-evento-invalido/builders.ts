import type { TableRow } from "@architecture-lab/simulation-engine";

const SUPPORTED_VERSION = "1";

export function payload(eventId: string, schemaVersion: string): string {
  return JSON.stringify({ eventId, schemaVersion: Number(schemaVersion) });
}

export function queueRow(eventId: string, schemaVersion: string): TableRow {
  return {
    id: eventId,
    cells: {
      EventId: eventId,
      SchemaVersion: schemaVersion,
      Payload: payload(eventId, schemaVersion),
    },
  };
}

export function queueRowWithState(
  eventId: string,
  schemaVersion: string,
  estado: string,
): TableRow {
  return {
    id: eventId,
    cells: {
      EventId: eventId,
      SchemaVersion: schemaVersion,
      Payload: payload(eventId, schemaVersion),
      Estado: estado,
    },
  };
}

export function completedRow(
  eventId: string,
  schemaVersion: string,
  processedAt: string,
): TableRow {
  return {
    id: eventId,
    cells: {
      EventId: eventId,
      SchemaVersion: schemaVersion,
      ProcessadoEm: processedAt,
    },
  };
}

export function dlqRow(
  eventId: string,
  motivo: string,
  movedAt: string,
  schemaVersion: string,
): TableRow {
  return {
    id: eventId,
    cells: {
      EventId: eventId,
      Motivo: motivo,
      MovidoEm: movedAt,
      Payload: payload(eventId, schemaVersion),
    },
  };
}

export function preparedQueue(secondVersion: string): TableRow[] {
  return [
    queueRow("evt-001", SUPPORTED_VERSION),
    queueRow("evt-002", secondVersion),
    queueRow("evt-003", SUPPORTED_VERSION),
  ];
}

export const DLQ_REASON = "SchemaVersion não suportada";
export const PROCESS_TIME_1 = "2026-12-16T14:02:11Z";
export const PROCESS_TIME_2 = "2026-12-16T14:02:18Z";
export const PROCESS_TIME_3 = "2026-12-16T14:02:24Z";
export const DLQ_TIME = "2026-12-16T14:02:19Z";
