import type { SimulationDefinition } from "@architecture-lab/simulation-engine";
import { getPatternSummary } from "./catalog";
import type { PatternSummary } from "./catalog";
import { cqrsArticle } from "./patterns/cqrs/article";
import {
  asyncLayout as cqrsAsyncLayout,
  sameLayout as cqrsSameLayout,
  sharedLayout as cqrsSharedLayout,
} from "./patterns/cqrs/diagram";
import {
  asyncProjectionSimulation,
  sameDatabaseSimulation,
  sharedModelSimulation,
} from "./patterns/cqrs/simulation";
import { dlqArticle } from "./patterns/dlq-evento-invalido/article";
import {
  naiveLayout as dlqNaiveLayout,
  withLayout as dlqWithLayout,
} from "./patterns/dlq-evento-invalido/diagram";
import { withDlqSimulation, withoutDlqSimulation } from "./patterns/dlq-evento-invalido/simulation";
import { sagaArticle } from "./patterns/saga/article";
import {
  naiveLayout as sagaNaiveLayout,
  withLayout as sagaWithLayout,
} from "./patterns/saga/diagram";
import { withSagaSimulation, withoutSagaSimulation } from "./patterns/saga/simulation";
import { transactionalInboxArticle } from "./patterns/transactional-inbox/article";
import {
  naiveLayout as inboxNaiveLayout,
  withLayout as inboxWithLayout,
} from "./patterns/transactional-inbox/diagram";
import {
  withInboxSimulation,
  withoutInboxSimulation,
} from "./patterns/transactional-inbox/simulation";
import { transactionalOutboxArticle } from "./patterns/transactional-outbox/article";
import {
  naiveLayout as outboxNaiveLayout,
  withLayout as outboxWithLayout,
} from "./patterns/transactional-outbox/diagram";
import { createOrderSource, dispatcherSource } from "./patterns/transactional-outbox/example";
import {
  withOutboxSimulation,
  withoutOutboxSimulation,
} from "./patterns/transactional-outbox/simulation";

export { listPatterns, patternCatalog } from "./catalog";
export type { PatternAvailability, PatternComplexity, PatternSummary } from "./catalog";
export { createOrderSource, dispatcherSource, transactionalOutboxArticle };
export { transactionalInboxArticle, withInboxSimulation, withoutInboxSimulation };
export { withOutboxSimulation, withoutOutboxSimulation };
export { sagaArticle, withSagaSimulation, withoutSagaSimulation };
export { asyncProjectionSimulation, cqrsArticle, sameDatabaseSimulation, sharedModelSimulation };
export { dlqArticle, withDlqSimulation, withoutDlqSimulation };

export interface PatternWriteup {
  problem: { id: string; title: string; paragraphs: readonly string[] };
  comparison: { id: string; title: string; paragraphs: readonly string[] };
  flow: { id: string; title: string; paragraphs: readonly string[] };
  tradeoffs: { id: string; title: string; pros: readonly string[]; cons: readonly string[] };
  whenToUse: {
    id: string;
    title: string;
    paragraphs: readonly string[];
    use: readonly string[];
    avoid: readonly string[];
  };
  example: {
    intro: string;
    files: readonly { filename: string; source: string }[];
  };
  accuracy: { id: string; title: string; items: readonly string[] };
  related?: readonly { href: string; label: string; detail: string }[];
  exercise: readonly { question: string; answer: string }[];
}

export interface LabContrast {
  problem: string;
  aim: string;
}

export interface PlannedBrief {
  problem: string;
  aim: string;
  limit: string;
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface LabMode {
  id: string;
  label: string;
  role: "pattern" | "baseline";
  limitNote: string;
  definition: SimulationDefinition;
  layout: Readonly<Record<string, NodePosition>>;
  splitOrders: readonly [string, string] | null;
}

export interface AvailablePattern {
  summary: PatternSummary;
  article: PatternWriteup;
  contrast: LabContrast;
  modes: LabMode[];
}

const available: Record<string, AvailablePattern> = {
  "transactional-outbox": {
    summary: requiredSummary("transactional-outbox"),
    article: transactionalOutboxArticle,
    contrast: {
      problem:
        "Gravar o pedido e publicar o evento são operações separadas. O pedido pode ficar sem evento, ou o evento pode ficar sem o pedido.",
      aim: "Confirmar o pedido e a intenção de publicar na mesma transação. A publicação continua depois, e o ack do broker segue fora dela.",
    },
    modes: [
      {
        id: "with-outbox",
        label: "Com Outbox",
        role: "pattern",
        limitNote:
          "Esta é uma simulação no navegador. O Outbox registra a intenção de publicar. Ele não garante entrega exatamente uma vez, e o consumidor precisa tolerar uma mensagem repetida.",
        definition: withOutboxSimulation,
        layout: outboxWithLayout,
        splitOrders: null,
      },
      {
        id: "without-outbox",
        label: "Sem Outbox",
        role: "baseline",
        limitNote:
          "Esta é uma simulação no navegador. Sem a intenção registrada, o pedido pode ficar sem evento, ou o evento pode ficar sem pedido.",
        definition: withoutOutboxSimulation,
        layout: outboxNaiveLayout,
        splitOrders: ["kafka-unavailable", "message-without-order"] as const,
      },
    ],
  },
  "transactional-inbox": {
    summary: requiredSummary("transactional-inbox"),
    article: transactionalInboxArticle,
    contrast: {
      problem:
        "A cobrança não lembra a mensagem. Uma reentrega repete o efeito, e um ack antes da gravação pode perder a cobrança.",
      aim: "Gravar a cobrança e o identificador na mesma transação, e confirmar o broker só depois. A entrega repetida continua possível.",
    },
    modes: [
      {
        id: "with-inbox",
        label: "Com Inbox",
        role: "pattern",
        limitNote:
          "Esta é uma simulação no navegador. A Inbox grava o identificador da mensagem junto com o efeito. Ela não torna o broker exatamente uma vez.",
        definition: withInboxSimulation,
        layout: inboxWithLayout,
        splitOrders: null,
      },
      {
        id: "without-inbox",
        label: "Sem Inbox",
        role: "baseline",
        limitNote:
          "Esta é uma simulação no navegador. Sem o identificador gravado com o efeito, uma reentrega pode repetir a cobrança, e um ack adiantado pode perder o efeito.",
        definition: withoutInboxSimulation,
        layout: inboxNaiveLayout,
        splitOrders: ["redelivery-duplicates", "ack-before-effect"] as const,
      },
    ],
  },
  saga: {
    summary: requiredSummary("saga"),
    article: sagaArticle,
    contrast: {
      problem:
        "Pagamento, estoque e envio são transações separadas. Sem a saga, as duas ordens da operação partida aparecem: efeito sem o processo, quando a captura fica feita e ninguém continua nem compensa; e processo sem o efeito, quando o fluxo segue sem a captura ter ocorrido.",
      aim: "Um orquestrador grava o passo concluído e, se um passo seguinte falha, pede a compensação do que já aconteceu. Cada serviço continua na própria transação local.",
    },
    modes: [
      {
        id: "with-saga",
        label: "Com Saga",
        role: "pattern",
        limitNote:
          "Esta é uma simulação no navegador. A saga grava o passo e compensa com outro passo local. Ela não torna o processo exatamente uma vez nem isolado.",
        definition: withSagaSimulation,
        layout: sagaWithLayout,
        splitOrders: null,
      },
      {
        id: "without-saga",
        label: "Sem Saga",
        role: "baseline",
        limitNote:
          "Esta é uma simulação no navegador. Sem um processo durável, a captura pode ficar sem compensação, ou o fluxo pode seguir sem a captura.",
        definition: withoutSagaSimulation,
        layout: sagaNaiveLayout,
        splitOrders: ["payment-without-process", "process-without-effect"] as const,
      },
    ],
  },
  cqrs: {
    summary: requiredSummary("cqrs"),
    article: cqrsArticle,
    contrast: {
      problem:
        "Comando e consulta usam o mesmo modelo do pedido. A tela recebe a mesma forma que a regra grava. Isso basta quando as duas necessidades coincidem.",
      aim: "O comando altera o pedido e concentra a regra. A consulta lê uma visão própria e não muda o estado.",
    },
    modes: [
      {
        id: "shared-model",
        label: "Modelo compartilhado",
        role: "baseline",
        limitNote:
          "Esta é uma simulação no navegador. O modelo compartilhado confirma a aprovação e a consulta lê essa mesma linha. Ele não separa a forma da tela da forma do comando.",
        definition: sharedModelSimulation,
        layout: cqrsSharedLayout,
        splitOrders: null,
      },
      {
        id: "same-database",
        label: "CQRS no mesmo banco",
        role: "pattern",
        limitNote:
          "Esta é uma simulação no navegador. O comando e a consulta são modelos diferentes no mesmo banco. O resumo entra na mesma transação do pedido, então a consulta vê o commit. CQRS não exige outro banco nem fila.",
        definition: sameDatabaseSimulation,
        layout: cqrsSameLayout,
        splitOrders: null,
      },
      {
        id: "async-projection",
        label: "CQRS com projeção",
        role: "pattern",
        limitNote:
          "Esta é uma simulação no navegador. A projeção assíncrona pode deixar a consulta atrás da escrita. CQRS não entrega o evento, não ordena a fila e não torna o processamento exatamente uma vez.",
        definition: asyncProjectionSimulation,
        layout: cqrsAsyncLayout,
        splitOrders: null,
      },
    ],
  },
  "dlq-evento-invalido": {
    summary: requiredSummary("dlq-evento-invalido"),
    article: dlqArticle,
    contrast: {
      problem:
        "Uma mensagem com contrato incompatível falha na validação e permanece na frente da fila. O restante do lote não avança.",
      aim: "Encaminhar o erro permanente para uma DLQ, preservar payload e motivo, e continuar com as mensagens válidas.",
    },
    modes: [
      {
        id: "without-dlq",
        label: "Sem DLQ",
        role: "baseline",
        limitNote:
          "Esta é uma simulação no navegador. Sem rota de isolamento, a cabeça da fila bloqueia o consumidor. Retries não corrigem um schema incompatível.",
        definition: withoutDlqSimulation,
        layout: dlqNaiveLayout,
        splitOrders: null,
      },
      {
        id: "with-dlq",
        label: "Com DLQ",
        role: "pattern",
        limitNote:
          "Esta é uma simulação no navegador. A DLQ tira o evento inválido do fluxo principal numa transação local. Com broker externo, defina a confirmação do encaminhamento e da mensagem original.",
        definition: withDlqSimulation,
        layout: dlqWithLayout,
        splitOrders: null,
      },
    ],
  },
};

export function getAvailablePattern(slug: string): AvailablePattern | undefined {
  return available[slug];
}

const plannedBriefs: Record<string, PlannedBrief> = {};

export function getPatternPage(
  slug: string,
):
  | { status: "available"; pattern: AvailablePattern }
  | { status: "planned"; summary: PatternSummary; brief?: PlannedBrief }
  | undefined {
  const summary = getPatternSummary(slug);
  if (!summary) {
    return undefined;
  }
  if (summary.status === "planned") {
    return { status: "planned", summary, brief: plannedBriefs[slug] };
  }
  const pattern = getAvailablePattern(slug);
  if (!pattern) {
    return undefined;
  }
  return { status: "available", pattern };
}

function requiredSummary(slug: string): PatternSummary {
  const summary = getPatternSummary(slug);
  if (!summary) {
    throw new Error(`Missing catalog entry for ${slug}`);
  }
  return summary;
}
