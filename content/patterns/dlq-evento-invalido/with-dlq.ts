import type { TableRow } from "@architecture-lab/simulation-engine";
import { stage, step } from "../transactional-outbox/builders";
import {
  DLQ_REASON,
  DLQ_TIME,
  PROCESS_TIME_1,
  PROCESS_TIME_2,
  PROCESS_TIME_3,
  completedRow,
  dlqRow,
  preparedQueue,
  queueRow,
} from "./builders";
import { withNodeIds } from "./diagram";

const nodes = withNodeIds;

function prepareTables(secondVersion: string): Record<string, TableRow[]> {
  return {
    entrada: preparedQueue(secondVersion),
    concluidos: [],
    dlq: [],
  };
}

export function withDlqInitial(secondVersion = "1") {
  const incompatible = secondVersion !== "1";
  return {
    title: "Preparar",
    narrative: incompatible
      ? "A fila recebe evt-001, evt-002 e evt-003. O segundo evento já entra com a versão 2 do contrato, incompatível com o consumidor."
      : "A fila de entrada recebe três solicitações fictícias de emissão de nota: evt-001, evt-002 e evt-003. Cada cartão mostra EventId e SchemaVersion.",
    components: stage(nodes, {
      "input-queue": { status: "success", detail: "3 mensagens" },
      consumer: { status: "waiting", detail: "Aguardando" },
      completed: { status: "inactive" },
      dlq: { status: "inactive" },
    }),
    tables: prepareTables(secondVersion),
    notes: ["Nenhuma solicitação foi processada ainda."],
  };
}

function afterFirstProcessed(secondVersion: string) {
  return {
    entrada: [queueRow("evt-002", secondVersion), queueRow("evt-003", "1")],
    concluidos: [completedRow("evt-001", "1", PROCESS_TIME_1)],
    dlq: [] as TableRow[],
  };
}

const processFirst = step({
  id: "process-first",
  title: "Processar o primeiro",
  narrative:
    "evt-001 usa a versão 1 do contrato. A validação aceita o payload e a solicitação aparece em Concluídos.",
  event: {
    id: "dlq-process-001",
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
    dlq: { status: "inactive" },
  }),
  activeEdgeIds: ["dequeue", "complete"],
  tables: afterFirstProcessed("1"),
});

const processFirstInvalid = step({
  ...processFirst,
  id: "process-first-invalid",
  tables: afterFirstProcessed("2"),
});

const afterTwoHappy = {
  entrada: [queueRow("evt-003", "1")],
  concluidos: [
    completedRow("evt-001", "1", PROCESS_TIME_1),
    completedRow("evt-002", "1", PROCESS_TIME_2),
  ],
  dlq: [] as TableRow[],
};

const processSecondHappy = step({
  id: "process-second-happy",
  title: "Processar o segundo",
  narrative: "evt-002 também usa a versão 1. A fila segue para a terceira solicitação.",
  event: {
    id: "dlq-process-002-ok",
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
    dlq: { status: "inactive" },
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
  dlq: [] as TableRow[],
};

const processThirdHappy = step({
  id: "process-third-happy",
  title: "Continuar",
  narrative:
    "evt-003 é concluído. O painel termina com três solicitações processadas e nenhum registro na DLQ.",
  event: {
    id: "dlq-process-003-ok",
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
    dlq: { status: "inactive" },
  }),
  activeEdgeIds: ["dequeue", "complete"],
  tables: afterThreeHappy,
  notes: ["Fluxo normal: as três versões 1 foram aceitas."],
});

const validationFail = step({
  id: "validation-fail",
  title: "Encontrar a falha",
  narrative:
    "evt-002 chega ao consumidor com a versão 2 do contrato. A validação destaca SchemaVersion não suportada.",
  event: {
    id: "dlq-validate-002",
    type: "consumer.validate",
    description: "evt-002 falha na validação.",
    source: "input-queue",
    target: "consumer",
    outcome: "failure",
  },
  components: stage(nodes, {
    "input-queue": { status: "success", detail: "evt-002 na vez" },
    consumer: { status: "failure", detail: "Versão não suportada" },
    completed: { status: "success", detail: "1 concluída" },
    dlq: { status: "waiting", detail: "aguardando isolamento" },
  }),
  activeEdgeIds: ["dequeue"],
  tables: {
    entrada: [queueRow("evt-002", "2"), queueRow("evt-003", "1")],
    concluidos: [completedRow("evt-001", "1", PROCESS_TIME_1)],
    dlq: [],
  },
  notes: ["A falha ocorre antes de qualquer efeito de negócio."],
});

const afterIsolate = {
  entrada: [queueRow("evt-003", "1")],
  concluidos: [completedRow("evt-001", "1", PROCESS_TIME_1)],
  dlq: [dlqRow("evt-002", DLQ_REASON, DLQ_TIME, "2")],
};

const isolate = step({
  id: "isolate",
  title: "Isolar",
  narrative:
    "O evento aparece na DLQ com payload original, motivo e horário. Sua remoção da fila e inclusão na DLQ são confirmadas juntas.",
  event: {
    id: "dlq-move-002",
    type: "consumer.isolate",
    description: "evt-002 sai da fila e entra na DLQ.",
    source: "consumer",
    target: "dlq",
    outcome: "failure",
  },
  components: stage(nodes, {
    "input-queue": { status: "success", detail: "1 pendente" },
    consumer: { status: "processing", detail: "isolando evt-002" },
    completed: { status: "success", detail: "1 concluída" },
    dlq: { status: "failure", detail: "1 isolada" },
  }),
  activeEdgeIds: ["isolate"],
  tables: afterIsolate,
  notes: [
    "Inspecione a tabela DLQ em Registros para ver o payload original, o EventId, o motivo e o horário.",
  ],
});

const afterThirdFailure = {
  entrada: [] as TableRow[],
  concluidos: [
    completedRow("evt-001", "1", PROCESS_TIME_1),
    completedRow("evt-003", "1", PROCESS_TIME_3),
  ],
  dlq: [dlqRow("evt-002", DLQ_REASON, DLQ_TIME, "2")],
};

const processThirdAfterDlq = step({
  id: "process-third-after-dlq",
  title: "Continuar",
  narrative:
    "evt-003 é concluído depois do isolamento. O painel termina com duas solicitações processadas e uma na DLQ.",
  event: {
    id: "dlq-process-003",
    type: "consumer.process",
    description: "evt-003 passa pela validação.",
    source: "input-queue",
    target: "consumer",
    outcome: "success",
  },
  components: stage(nodes, {
    "input-queue": { status: "inactive", detail: "vazia" },
    consumer: { status: "success", detail: "fila vazia" },
    completed: { status: "success", detail: "2 concluídas" },
    dlq: { status: "failure", detail: "1 para investigar" },
  }),
  activeEdgeIds: ["dequeue", "complete"],
  tables: afterThirdFailure,
});

export const withDlqHappyFrames = [processFirst, processSecondHappy, processThirdHappy];

export const withDlqInvalidFrames = [
  processFirstInvalid,
  validationFail,
  isolate,
  processThirdAfterDlq,
];
