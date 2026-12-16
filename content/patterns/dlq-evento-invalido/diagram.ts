import type { DiagramEdge, DiagramNode, TableSchema } from "@architecture-lab/simulation-engine";

export const withNodes = [
  { id: "input-queue", label: "Fila de entrada", caption: "Pendências" },
  { id: "consumer", label: "Consumidor", caption: "Validação" },
  { id: "completed", label: "Concluídos", caption: "Efeito aceito" },
  { id: "dlq", label: "DLQ", caption: "Isolamento" },
] as const satisfies readonly DiagramNode[];

export const withEdges = [
  { id: "dequeue", source: "input-queue", target: "consumer", label: "próxima" },
  { id: "complete", source: "consumer", target: "completed", label: "válido" },
  { id: "isolate", source: "consumer", target: "dlq", label: "inválido" },
] as const satisfies readonly DiagramEdge[];

export const withTables = [
  {
    id: "entrada",
    title: "Fila de entrada",
    columns: ["EventId", "SchemaVersion", "Payload"],
  },
  {
    id: "concluidos",
    title: "Concluídos",
    columns: ["EventId", "SchemaVersion", "ProcessadoEm"],
  },
  {
    id: "dlq",
    title: "DLQ",
    columns: ["EventId", "Motivo", "MovidoEm", "Payload"],
  },
] as const satisfies readonly TableSchema[];

export const withLayout = {
  "input-queue": { x: 0, y: 60 },
  consumer: { x: 280, y: 60 },
  completed: { x: 560, y: 0 },
  dlq: { x: 560, y: 160 },
} as const;

export const withNodeIds = withNodes.map((node) => node.id);

export const naiveNodes = [
  { id: "input-queue", label: "Fila de entrada", caption: "Pendências" },
  { id: "consumer", label: "Consumidor", caption: "Sem rota de isolamento" },
  { id: "completed", label: "Concluídos", caption: "Efeito aceito" },
] as const satisfies readonly DiagramNode[];

export const naiveEdges = [
  { id: "dequeue", source: "input-queue", target: "consumer", label: "próxima" },
  { id: "complete", source: "consumer", target: "completed", label: "válido" },
  { id: "return", source: "consumer", target: "input-queue", label: "falha" },
] as const satisfies readonly DiagramEdge[];

export const naiveTables = [
  {
    id: "entrada",
    title: "Fila de entrada",
    columns: ["EventId", "SchemaVersion", "Payload", "Estado"],
  },
  {
    id: "concluidos",
    title: "Concluídos",
    columns: ["EventId", "SchemaVersion", "ProcessadoEm"],
  },
] as const satisfies readonly TableSchema[];

export const naiveLayout = {
  "input-queue": { x: 0, y: 80 },
  consumer: { x: 280, y: 80 },
  completed: { x: 560, y: 80 },
} as const;

export const naiveNodeIds = naiveNodes.map((node) => node.id);
