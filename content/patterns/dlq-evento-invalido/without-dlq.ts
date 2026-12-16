import type { TableRow } from "@architecture-lab/simulation-engine";
import { stage, step } from "../transactional-outbox/builders";
import {
  PROCESS_TIME_1,
  PROCESS_TIME_2,
  PROCESS_TIME_3,
  completedRow,
  preparedQueue,
  queueRowWithState,
} from "./builders";
import { naiveNodeIds } from "./diagram";

const nodes = naiveNodeIds;

function prepareTables(secondVersion: string): Record<string, TableRow[]> {
  return {
    entrada: preparedQueue(secondVersion).map((row) => ({
      ...row,
      cells: { ...row.cells, Estado: "Pendente" },
    })),
    concluidos: [],
  };
}

export function withoutDlqInitial(secondVersion = "1") {
  const incompatible = secondVersion !== "1";
  return {
    title: "Preparar",
    narrative: incompatible
      ? "A fila recebe três solicitações. evt-002 já usa a versão 2. Sem DLQ, essa mensagem permanece na frente e impede o lote."
      : "A fila de entrada recebe três solicitações. Sem uma DLQ, uma mensagem inválida permanece na frente e impede o restante do lote.",
    components: stage(nodes, {
      "input-queue": { status: "success", detail: "3 mensagens" },
      consumer: { status: "waiting", detail: "Aguardando" },
      completed: { status: "inactive" },
    }),
    tables: prepareTables(secondVersion),
    notes: ["Não há rota para isolar mensagens permanentemente inválidas."],
  };
}

function afterFirstProcessed(secondVersion: string) {
  return {
    entrada: [
      queueRowWithState("evt-002", secondVersion, "Pendente"),
      queueRowWithState("evt-003", "1", "Pendente"),
    ],
    concluidos: [completedRow("evt-001", "1", PROCESS_TIME_1)],
  };
}

const processFirst = step({
  id: "naive-process-first",
  title: "Processar o primeiro",
  narrative: "evt-001 passa pela validação e sai da fila.",
  event: {
    id: "naive-process-001",
    type: "consumer.process",
    description: "evt-001 passa pela validação.",
    source: "input-queue",
    target: "consumer",
    outcome: "success",
  },
  components: stage(nodes, {
    "input-queue": { status: "success", detail: "2 pendentes" },
    consumer: { status: "success", detail: "evt-001 válido" },
    completed: { status: "success", detail: "1 concluída" },
  }),
  activeEdgeIds: ["dequeue", "complete"],
  tables: afterFirstProcessed("1"),
});

const processFirstInvalid = step({
  ...processFirst,
  id: "naive-process-first-invalid",
  tables: afterFirstProcessed("2"),
});

const afterTwoHappy = {
  entrada: [queueRowWithState("evt-003", "1", "Pendente")],
  concluidos: [
    completedRow("evt-001", "1", PROCESS_TIME_1),
    completedRow("evt-002", "1", PROCESS_TIME_2),
  ],
};

const processSecondHappy = step({
  id: "naive-process-second-happy",
  title: "Processar o segundo",
  narrative: "evt-002 também é aceito quando todas as versões são compatíveis.",
  event: {
    id: "naive-process-002-ok",
    type: "consumer.process",
    description: "evt-002 passa pela validação.",
    source: "input-queue",
    target: "consumer",
    outcome: "success",
  },
  components: stage(nodes, {
    "input-queue": { status: "success", detail: "1 pendente" },
    consumer: { status: "success", detail: "evt-002 válido" },
    completed: { status: "success", detail: "2 concluídas" },
  }),
  activeEdgeIds: ["dequeue", "complete"],
  tables: afterTwoHappy,
});

const afterThreeHappy = {
  entrada: [] as TableRow[],
  concluidos: [
    completedRow("evt-001", "1", PROCESS_TIME_1),
    completedRow("evt-002", "1", PROCESS_TIME_2),
    completedRow("evt-003", "1", PROCESS_TIME_3),
  ],
};

const processThirdHappy = step({
  id: "naive-process-third-happy",
  title: "Continuar",
  narrative: "evt-003 conclui o lote. Três solicitações processadas e fila vazia.",
  event: {
    id: "naive-process-003-ok",
    type: "consumer.process",
    description: "evt-003 passa pela validação.",
    source: "input-queue",
    target: "consumer",
    outcome: "success",
  },
  components: stage(nodes, {
    "input-queue": { status: "inactive", detail: "vazia" },
    consumer: { status: "success", detail: "fila vazia" },
    completed: { status: "success", detail: "3 concluídas" },
  }),
  activeEdgeIds: ["dequeue", "complete"],
  tables: afterThreeHappy,
});

const blockedQueue = step({
  id: "blocked-head",
  title: "Fila bloqueada",
  narrative:
    "evt-002 usa a versão 2. O consumidor recusa o payload, mas a mensagem permanece na frente da fila. evt-003 aguarda atrás dela.",
  event: {
    id: "naive-validate-002",
    type: "consumer.validate",
    description: "evt-002 falha e permanece na fila.",
    source: "input-queue",
    target: "consumer",
    outcome: "failure",
  },
  components: stage(nodes, {
    "input-queue": { status: "failure", detail: "evt-002 na frente" },
    consumer: { status: "failure", detail: "Versão não suportada" },
    completed: { status: "success", detail: "1 concluída" },
  }),
  activeEdgeIds: ["dequeue"],
  tables: {
    entrada: [
      queueRowWithState("evt-002", "2", "Bloqueando fila"),
      queueRowWithState("evt-003", "1", "Aguardando atrás"),
    ],
    concluidos: [completedRow("evt-001", "1", PROCESS_TIME_1)],
  },
  notes: ["Retries transitórios não corrigem um contrato incompatível."],
});

const stillBlocked = step({
  id: "still-blocked",
  title: "Sem avanço",
  narrative:
    "Um novo ciclo tenta de novo evt-002. evt-003 continua sem processamento enquanto a mensagem inválida ocupar a cabeça da fila.",
  event: {
    id: "naive-retry-002",
    type: "consumer.retry",
    description: "evt-002 continua na frente da fila.",
    source: "consumer",
    target: "input-queue",
    outcome: "failure",
  },
  components: stage(nodes, {
    "input-queue": { status: "failure", detail: "2 pendentes" },
    consumer: { status: "failure", detail: "mesma falha" },
    completed: { status: "success", detail: "1 concluída" },
  }),
  activeEdgeIds: ["dequeue"],
  tables: {
    entrada: [
      queueRowWithState("evt-002", "2", "Bloqueando fila"),
      queueRowWithState("evt-003", "1", "Aguardando atrás"),
    ],
    concluidos: [completedRow("evt-001", "1", PROCESS_TIME_1)],
  },
});

export const withoutDlqHappyFrames = [processFirst, processSecondHappy, processThirdHappy];

export const withoutDlqInvalidFrames = [processFirstInvalid, blockedQueue, stillBlocked];
