import { parseSimulationDefinition } from "@architecture-lab/simulation-engine";
import { naiveEdges, naiveNodes, naiveTables, withEdges, withNodes, withTables } from "./diagram";
import { withDlqHappyFrames, withDlqInitial, withDlqInvalidFrames } from "./with-dlq";
import { withoutDlqHappyFrames, withoutDlqInitial, withoutDlqInvalidFrames } from "./without-dlq";

export const withDlqSimulation = parseSimulationDefinition({
  id: "dlq-evento-invalido",
  title: "Com DLQ",
  summary: "A mensagem inválida sai da fila principal numa transação local e o lote continua.",
  lesson:
    "A DLQ tira do caminho feliz um erro permanente de validação sem descartar o payload. Ela não corrige o contrato nem substitui alertas e revisão humana.",
  nodes: [...withNodes],
  edges: [...withEdges],
  tables: [...withTables],
  initial: withDlqInitial("1"),
  frames: withDlqHappyFrames,
  failures: [
    {
      id: "contrato-incompativel",
      name: "Contrato incompatível",
      description: "evt-002 usa a versão 2 e é isolado na DLQ.",
      lesson:
        "Isolar libera evt-003. O registro na DLQ preserva diagnóstico para quem vai corrigir o produtor ou aceitar a mensagem manualmente.",
      initial: withDlqInitial("2"),
      frames: withDlqInvalidFrames,
    },
  ],
});

export const withoutDlqSimulation = parseSimulationDefinition({
  id: "dlq-sem-dlq",
  title: "Sem DLQ",
  summary: "A mensagem inválida permanece na frente da fila e o restante do lote não avança.",
  lesson:
    "Sem rota de isolamento, um erro permanente vira gargalo operacional. Retries só adiam a mesma recusa.",
  nodes: [...naiveNodes],
  edges: [...naiveEdges],
  tables: [...naiveTables],
  initial: withoutDlqInitial("1"),
  frames: withoutDlqHappyFrames,
  failures: [
    {
      id: "contrato-incompativel",
      name: "Contrato incompatível",
      description: "evt-002 bloqueia a fila.",
      lesson:
        "evt-003 fica atrás da mensagem inválida. O time precisa remover ou corrigir manualmente a cabeça da fila.",
      initial: withoutDlqInitial("2"),
      frames: withoutDlqInvalidFrames,
    },
  ],
});
