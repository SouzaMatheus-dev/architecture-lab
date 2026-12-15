import type { DiagramEdge, DiagramNode, TableSchema } from "@architecture-lab/simulation-engine";

export const sharedNodes = [
  { id: "client", label: "Cliente", caption: "HTTP" },
  { id: "api", label: "API", caption: "Entrada" },
  { id: "model", label: "Modelo", caption: "Compartilhado" },
  { id: "database", label: "Banco", caption: "Pedido" },
] as const satisfies readonly DiagramNode[];

export const sharedEdges = [
  { id: "ask", source: "client", target: "api", label: "pedido" },
  { id: "use", source: "api", target: "model", label: "modelo" },
  { id: "store", source: "model", target: "database", label: "gravação" },
] as const satisfies readonly DiagramEdge[];

export const sharedTables = [
  {
    id: "pedido",
    title: "Pedido",
    columns: ["Pedido", "Cliente", "Valor", "Estado", "Versão"],
  },
  { id: "consulta", title: "Consulta", columns: ["Estado", "Versão", "Origem"] },
] as const satisfies readonly TableSchema[];

export const sharedLayout = {
  client: { x: 0, y: 80 },
  api: { x: 260, y: 80 },
  model: { x: 520, y: 80 },
  database: { x: 780, y: 80 },
} as const;

export const sharedNodeIds = sharedNodes.map((node) => node.id);

export const sameNodes = [
  { id: "client", label: "Cliente", caption: "HTTP" },
  { id: "command", label: "Comando", caption: "Escrita" },
  { id: "query", label: "Consulta", caption: "Leitura" },
  { id: "database", label: "Banco", caption: "Compartilhado" },
] as const satisfies readonly DiagramNode[];

export const sameEdges = [
  { id: "approve", source: "client", target: "command", label: "aprovação" },
  { id: "write", source: "command", target: "database", label: "escrita" },
  { id: "ask", source: "client", target: "query", label: "consulta" },
  { id: "read", source: "query", target: "database", label: "leitura" },
] as const satisfies readonly DiagramEdge[];

export const sameTables = [
  {
    id: "pedido",
    title: "Pedido",
    columns: ["Pedido", "Cliente", "Valor", "Estado", "Versão"],
  },
  {
    id: "resumo",
    title: "Resumo",
    columns: ["Pedido", "Cliente", "Valor", "Estado", "Versão"],
  },
  { id: "consulta", title: "Consulta", columns: ["Estado", "Versão", "Fonte"] },
] as const satisfies readonly TableSchema[];

export const sameLayout = {
  client: { x: 0, y: 120 },
  command: { x: 280, y: 0 },
  query: { x: 280, y: 240 },
  database: { x: 580, y: 120 },
} as const;

export const sameNodeIds = sameNodes.map((node) => node.id);

export const asyncNodes = [
  { id: "client", label: "Cliente", caption: "HTTP" },
  { id: "command", label: "Comando", caption: "Escrita" },
  { id: "writeDb", label: "Escrita", caption: "Banco" },
  { id: "broker", label: "Broker", caption: "Fila" },
  { id: "query", label: "Consulta", caption: "Leitura" },
  { id: "readDb", label: "Leitura", caption: "Banco" },
  { id: "projector", label: "Projetor", caption: "Projeção" },
] as const satisfies readonly DiagramNode[];

export const asyncEdges = [
  { id: "approve", source: "client", target: "command", label: "aprovação" },
  { id: "write", source: "command", target: "writeDb", label: "escrita" },
  { id: "publish", source: "writeDb", target: "broker", label: "evento" },
  { id: "deliver", source: "broker", target: "projector", label: "entrega" },
  { id: "project", source: "projector", target: "readDb", label: "projeção" },
  { id: "ask", source: "client", target: "query", label: "consulta" },
  { id: "read", source: "query", target: "readDb", label: "leitura" },
  { id: "reread", source: "writeDb", target: "projector", label: "cópia" },
] as const satisfies readonly DiagramEdge[];

export const asyncTables = [
  {
    id: "escrita",
    title: "Escrita",
    columns: ["Pedido", "Cliente", "Valor", "Estado", "Versão"],
  },
  { id: "eventos", title: "Eventos", columns: ["Evento", "Versão", "Estado"] },
  { id: "leitura", title: "Leitura", columns: ["Estado", "Versão", "Total"] },
  { id: "consulta", title: "Consulta", columns: ["Estado", "Versão", "Total"] },
] as const satisfies readonly TableSchema[];

export const asyncLayout = {
  client: { x: 0, y: 130 },
  command: { x: 250, y: 0 },
  writeDb: { x: 520, y: 0 },
  broker: { x: 790, y: 0 },
  query: { x: 250, y: 250 },
  readDb: { x: 520, y: 250 },
  projector: { x: 790, y: 250 },
} as const;

export const asyncNodeIds = asyncNodes.map((node) => node.id);
