import type {
  ComponentSnapshot,
  FrameDefinition,
  TableRow,
} from "@architecture-lab/simulation-engine";
import { stage, step } from "../transactional-outbox/builders";
import { asyncNodeIds } from "./diagram";

const nodes = asyncNodeIds;

type Pose = Record<string, { status: ComponentSnapshot["status"]; detail?: string } | undefined>;

function pose(overrides: Pose) {
  return stage(nodes, overrides);
}

function escrita(estado: string, versao: string): TableRow {
  return {
    id: "1042",
    cells: {
      Pedido: "1042",
      Cliente: "Ana",
      Valor: "R$ 350,00",
      Estado: estado,
      Versão: versao,
    },
  };
}

function leitura(estado: string, versao: string, total: string): TableRow {
  return { id: "1042", cells: { Estado: estado, Versão: versao, Total: total } };
}

function evento(id: string, nome: string, versao: string, estado: string): TableRow {
  return { id, cells: { Evento: nome, Versão: versao, Estado: estado } };
}

function consulta(estado: string, versao: string, total: string): TableRow {
  return { id: "1042", cells: { Estado: estado, Versão: versao, Total: total } };
}

function tables(input: {
  escrita: TableRow[];
  leitura: TableRow[];
  eventos?: TableRow[];
  consulta?: TableRow[];
}) {
  return {
    escrita: input.escrita,
    eventos: input.eventos ?? [],
    leitura: input.leitura,
    consulta: input.consulta ?? [],
  };
}

const writeV1 = [escrita("Pendente", "1")];
const writeV2 = [escrita("Aprovado", "2")];
const writeV3 = [escrita("Enviado", "3")];
const readV1 = [leitura("Pendente", "1", "R$ 0,00")];
const readV2 = [leitura("Aprovado", "2", "R$ 350,00")];
const readV3 = [leitura("Enviado", "3", "R$ 350,00")];
const readDoubled = [leitura("Aprovado", "2", "R$ 700,00")];
const staleAnswer = [consulta("Pendente", "1", "R$ 0,00")];
const currentAnswer = [consulta("Aprovado", "2", "R$ 350,00")];
const shippedAnswer = [consulta("Enviado", "3", "R$ 350,00")];
const doubledAnswer = [consulta("Aprovado", "2", "R$ 700,00")];
const missingAnswer = [consulta("Sem projeção", "nenhuma", "nenhum")];

const approvedPending = evento("approved", "OrderApproved", "2", "Pendente");
const approvedPublished = evento("approved", "OrderApproved", "2", "Publicado");
const approvedApplied = evento("approved", "OrderApproved", "2", "Aplicado");
const approvedAgain = evento("approved-again", "OrderApproved", "2", "Aplicado de novo");
const approvedIgnored = evento("approved-again", "OrderApproved", "2", "Ignorado");
const shippedPending = evento("shipped", "OrderShipped", "3", "Pendente");
const shippedPublished = evento("shipped", "OrderShipped", "3", "Publicado");
const shippedApplied = evento("shipped", "OrderShipped", "3", "Aplicado");
const shippedHeld = evento("shipped", "OrderShipped", "3", "Retido");

function frame(input: {
  id: string;
  title: string;
  narrative: string;
  event: FrameDefinition["event"];
  components: Pose;
  activeEdgeIds: string[];
  tables: ReturnType<typeof tables>;
  notes?: string[];
}): FrameDefinition {
  return step({
    id: input.id,
    title: input.title,
    narrative: input.narrative,
    event: input.event,
    components: pose(input.components),
    activeEdgeIds: input.activeEdgeIds,
    tables: input.tables,
    notes: input.notes,
  });
}

export const asyncInitial = {
  title: "Escrita e leitura no v1",
  narrative:
    "O pedido 1042, de Ana, vale R$ 350,00. A escrita e a leitura estão Pendente na versão 1. O total aprovado está em R$ 0,00. Nenhum evento espera o projetor.",
  components: pose({}),
  tables: tables({ escrita: writeV1, leitura: readV1 }),
  notes: [] as string[],
};

const down: Pose = { projector: { status: "failure", detail: "indisponível" } };

export const asyncHappy = [
  frame({
    id: "happy-ask",
    title: "Aprovação pedida",
    narrative: "Ana pede a aprovação. O comando ainda não gravou. A leitura continua no v1.",
    event: {
      id: "happy-ask",
      type: "command.request",
      description: "Ana pede a aprovação do pedido 1042.",
      source: "client",
      target: "command",
      outcome: "success",
    },
    components: {
      client: { status: "success", detail: "aprovar" },
      command: { status: "processing", detail: "1042" },
    },
    activeEdgeIds: ["approve"],
    tables: tables({ escrita: writeV1, leitura: readV1 }),
  }),
  frame({
    id: "happy-validate",
    title: "Comando validado",
    narrative:
      "O comando lê o pedido e confere se o pendente pode ser aprovado. A versão continua 1. A consulta não entra nessa regra.",
    event: {
      id: "happy-validate",
      type: "command.validate",
      description: "O comando lê a escrita para validar a aprovação.",
      source: "command",
      target: "writeDb",
      outcome: "pending",
    },
    components: {
      client: { status: "waiting" },
      command: { status: "processing", detail: "valida" },
      writeDb: { status: "processing", detail: "v1" },
    },
    activeEdgeIds: ["write"],
    tables: tables({ escrita: writeV1, leitura: readV1 }),
  }),
  frame({
    id: "happy-commit",
    title: "Escrita confirmada",
    narrative:
      "A escrita passa a Aprovado v2 e guarda a intenção de publicar OrderApproved. A leitura continua Pendente v1. O broker ainda não recebeu o evento.",
    event: {
      id: "happy-commit",
      type: "command.commit",
      description: "O comando confirma Aprovado v2. O evento fica pendente.",
      source: "command",
      target: "writeDb",
      outcome: "success",
    },
    components: {
      client: { status: "waiting" },
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["write"],
    tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPending] }),
    notes: [
      "Gravar a mudança e a intenção na mesma transação é o assunto do Outbox. O ack do broker fica fora dessa transação.",
    ],
  }),
  frame({
    id: "happy-query",
    title: "Consulta pedida",
    narrative:
      "Ana consulta o pedido. A aprovação já foi confirmada na escrita. A consulta ainda não leu o banco de leitura.",
    event: {
      id: "happy-query",
      type: "query.request",
      description: "Ana consulta o pedido enquanto a projeção espera.",
      source: "client",
      target: "query",
      outcome: "success",
    },
    components: {
      client: { status: "success", detail: "consultar" },
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
      query: { status: "processing", detail: "1042" },
    },
    activeEdgeIds: ["ask"],
    tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPending] }),
  }),
  frame({
    id: "happy-stale",
    title: "Leitura antiga",
    narrative:
      "A consulta devolve o que está no banco de leitura: Pendente v1 e total R$ 0,00. A escrita já está Aprovado v2. A aprovação não falhou. A projeção é que ainda não andou.",
    event: {
      id: "happy-stale",
      type: "query.read",
      description: "A consulta devolve Pendente v1. A escrita já está Aprovado v2.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      client: { status: "waiting" },
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
      query: { status: "success", detail: "v1" },
      readDb: { status: "success", detail: "Pendente" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV2,
      leitura: readV1,
      eventos: [approvedPending],
      consulta: staleAnswer,
    }),
    notes: [
      "Essa janela vem da projeção assíncrona. No mesmo banco, o resumo acompanharia o commit.",
    ],
  }),
  frame({
    id: "happy-publish",
    title: "Evento publicado",
    narrative:
      "OrderApproved segue para o broker. A leitura continua no v1, e a consulta já respondida continua Pendente.",
    event: {
      id: "happy-publish",
      type: "event.publish",
      description: "A escrita publica OrderApproved no broker.",
      source: "writeDb",
      target: "broker",
      outcome: "success",
    },
    components: {
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
      broker: { status: "success", detail: "publicado" },
      query: { status: "success", detail: "v1" },
      readDb: { status: "success", detail: "Pendente" },
    },
    activeEdgeIds: ["publish"],
    tables: tables({
      escrita: writeV2,
      leitura: readV1,
      eventos: [approvedPublished],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "happy-project",
    title: "Projeção atualizada",
    narrative:
      "O projetor grava Aprovado v2 e soma R$ 350,00 no total aprovado. A consulta anterior continua Pendente, porque aquela resposta já foi dada.",
    event: {
      id: "happy-project",
      type: "projection.applied",
      description: "O projetor grava Aprovado v2 na leitura.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
      broker: { status: "success", detail: "publicado" },
      projector: { status: "success", detail: "v2" },
      readDb: { status: "success", detail: "Aprovado" },
      query: { status: "success", detail: "v1" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV2,
      leitura: readV2,
      eventos: [approvedApplied],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "happy-query-again",
    title: "Nova consulta",
    narrative: "Ana consulta de novo. A leitura já está no v2. Esta chamada ainda não leu o banco.",
    event: {
      id: "happy-query-again",
      type: "query.request",
      description: "Ana consulta o pedido outra vez.",
      source: "client",
      target: "query",
      outcome: "success",
    },
    components: {
      client: { status: "success", detail: "consultar" },
      writeDb: { status: "success", detail: "Aprovado" },
      projector: { status: "success", detail: "v2" },
      readDb: { status: "success", detail: "Aprovado" },
      query: { status: "processing", detail: "1042" },
    },
    activeEdgeIds: ["ask"],
    tables: tables({
      escrita: writeV2,
      leitura: readV2,
      eventos: [approvedApplied],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "happy-fresh",
    title: "Leitura atual",
    narrative:
      "A nova consulta devolve Aprovado v2 e total R$ 350,00. A leitura alcançou a escrita.",
    event: {
      id: "happy-fresh",
      type: "query.read",
      description: "A consulta devolve Aprovado v2.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      client: { status: "waiting" },
      writeDb: { status: "success", detail: "Aprovado" },
      projector: { status: "success", detail: "v2" },
      readDb: { status: "success", detail: "Aprovado" },
      query: { status: "success", detail: "v2" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV2,
      leitura: readV2,
      eventos: [approvedApplied],
      consulta: currentAnswer,
    }),
  }),
  frame({
    id: "happy-response",
    title: "Resposta entregue",
    narrative:
      "Ana recebe Aprovado v2. A primeira consulta, no meio da janela, tinha recebido Pendente v1.",
    event: {
      id: "happy-response",
      type: "query.response",
      description: "A consulta entrega Aprovado v2 para Ana.",
      source: "query",
      target: "client",
      outcome: "success",
    },
    components: {
      client: { status: "success", detail: "Aprovado v2" },
      writeDb: { status: "success", detail: "Aprovado" },
      readDb: { status: "success", detail: "Aprovado" },
      query: { status: "success", detail: "respondido" },
      projector: { status: "success", detail: "v2" },
    },
    activeEdgeIds: ["ask"],
    tables: tables({
      escrita: writeV2,
      leitura: readV2,
      eventos: [approvedApplied],
      consulta: currentAnswer,
    }),
  }),
];

export const projectorDown = [
  frame({
    id: "down-stop",
    title: "Projetor parado",
    narrative:
      "O projetor deixa de responder antes da alteração. A escrita e a consulta continuam no ar. As duas estão no v1.",
    event: {
      id: "down-stop",
      type: "projector.unavailable",
      description: "O broker não obtém resposta do projetor.",
      source: "broker",
      target: "projector",
      outcome: "failure",
    },
    components: { ...down, broker: { status: "failure", detail: "sem resposta" } },
    activeEdgeIds: ["deliver"],
    tables: tables({ escrita: writeV1, leitura: readV1 }),
  }),
  frame({
    id: "down-ask",
    title: "Aprovação pedida",
    narrative: "Ana pede a aprovação mesmo com o projetor parado. O comando não depende dele.",
    event: {
      id: "down-ask",
      type: "command.request",
      description: "Ana pede a aprovação com o projetor parado.",
      source: "client",
      target: "command",
      outcome: "success",
    },
    components: {
      ...down,
      client: { status: "success", detail: "aprovar" },
      command: { status: "processing", detail: "1042" },
    },
    activeEdgeIds: ["approve"],
    tables: tables({ escrita: writeV1, leitura: readV1 }),
  }),
  frame({
    id: "down-commit",
    title: "Escrita no v2",
    narrative:
      "A escrita confirma Aprovado v2 e deixa OrderApproved pendente. A leitura permanece Pendente v1. O projetor não processa o evento.",
    event: {
      id: "down-commit",
      type: "command.commit",
      description: "O comando confirma Aprovado v2 com o projetor parado.",
      source: "command",
      target: "writeDb",
      outcome: "success",
    },
    components: {
      ...down,
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["write"],
    tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPending] }),
  }),
  frame({
    id: "down-query",
    title: "Consulta no v1",
    narrative:
      "A consulta responde. O dado está atrasado, não ausente: Pendente v1. Disponibilidade da leitura não é atualidade.",
    event: {
      id: "down-query",
      type: "query.read",
      description: "A consulta devolve Pendente v1 com o projetor parado.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      ...down,
      writeDb: { status: "success", detail: "Aprovado" },
      query: { status: "success", detail: "v1" },
      readDb: { status: "success", detail: "Pendente" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV2,
      leitura: readV1,
      eventos: [approvedPending],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "down-ship",
    title: "Envio no v3",
    narrative:
      "Um segundo comando marca o pedido como Enviado v3. A defasagem passa de uma versão para duas. A leitura segue no v1.",
    event: {
      id: "down-ship",
      type: "command.commit",
      description: "O comando confirma Enviado v3. A leitura continua no v1.",
      source: "command",
      target: "writeDb",
      outcome: "success",
    },
    components: {
      ...down,
      command: { status: "success", detail: "v3" },
      writeDb: { status: "success", detail: "Enviado" },
      query: { status: "success", detail: "v1" },
    },
    activeEdgeIds: ["write"],
    tables: tables({
      escrita: writeV3,
      leitura: readV1,
      eventos: [approvedPending, shippedPending],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "down-back",
    title: "Projetor no ar",
    narrative:
      "O projetor volta a responder. Os dois eventos continuam pendentes. Estar no ar não aplica a fila.",
    event: {
      id: "down-back",
      type: "projector.available",
      description: "O projetor volta a responder ao broker.",
      source: "broker",
      target: "projector",
      outcome: "success",
    },
    components: {
      broker: { status: "success", detail: "no ar" },
      projector: { status: "waiting", detail: "fila" },
      writeDb: { status: "success", detail: "Enviado" },
      readDb: { status: "success", detail: "Pendente" },
    },
    activeEdgeIds: ["deliver"],
    tables: tables({
      escrita: writeV3,
      leitura: readV1,
      eventos: [approvedPending, shippedPending],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "down-v2",
    title: "Projeção do v2",
    narrative:
      "O projetor aplica OrderApproved. A leitura sobe de Pendente v1 para Aprovado v2 e o total vai a R$ 350,00. OrderShipped continua pendente.",
    event: {
      id: "down-v2",
      type: "projection.applied",
      description: "O projetor grava Aprovado v2 e deixa o v3 pendente.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      projector: { status: "success", detail: "v2" },
      readDb: { status: "success", detail: "Aprovado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV2,
      eventos: [approvedApplied, shippedPending],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "down-v3",
    title: "Projeção do v3",
    narrative:
      "O projetor aplica OrderShipped. A leitura chega a Enviado v3, no mesmo ponto da escrita. O total aprovado não soma de novo.",
    event: {
      id: "down-v3",
      type: "projection.applied",
      description: "O projetor grava Enviado v3 na leitura.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      projector: { status: "success", detail: "v3" },
      readDb: { status: "success", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV3,
      eventos: [approvedApplied, shippedApplied],
      consulta: staleAnswer,
    }),
  }),
  frame({
    id: "down-fresh",
    title: "Consulta atual",
    narrative:
      "Uma nova consulta devolve Enviado v3. A leitura atrasada convergiu. A resposta antiga não muda sozinha.",
    event: {
      id: "down-fresh",
      type: "query.read",
      description: "A consulta devolve Enviado v3 depois da recuperação.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      query: { status: "success", detail: "v3" },
      readDb: { status: "success", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
      projector: { status: "success", detail: "v3" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV3,
      leitura: readV3,
      eventos: [approvedApplied, shippedApplied],
      consulta: shippedAnswer,
    }),
  }),
];

function projectedOnce(id: string): FrameDefinition[] {
  return [
    frame({
      id: `${id}-commit`,
      title: "Escrita confirmada",
      narrative:
        "O comando confirma Aprovado v2 e deixa OrderApproved pendente. A leitura continua no v1.",
      event: {
        id: `${id}-commit`,
        type: "command.commit",
        description: "O comando confirma Aprovado v2.",
        source: "command",
        target: "writeDb",
        outcome: "success",
      },
      components: {
        command: { status: "success", detail: "v2" },
        writeDb: { status: "success", detail: "Aprovado" },
      },
      activeEdgeIds: ["write"],
      tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPending] }),
    }),
    frame({
      id: `${id}-publish`,
      title: "Evento publicado",
      narrative: "OrderApproved chega ao broker. A leitura ainda não mudou.",
      event: {
        id: `${id}-publish`,
        type: "event.publish",
        description: "A escrita publica OrderApproved.",
        source: "writeDb",
        target: "broker",
        outcome: "success",
      },
      components: {
        writeDb: { status: "success", detail: "Aprovado" },
        broker: { status: "success", detail: "publicado" },
      },
      activeEdgeIds: ["publish"],
      tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPublished] }),
    }),
    frame({
      id: `${id}-once`,
      title: "Projeção do v2",
      narrative: "O projetor grava Aprovado v2 e soma R$ 350,00 uma vez. O pedido vale R$ 350,00.",
      event: {
        id: `${id}-once`,
        type: "projection.applied",
        description: "O projetor grava Aprovado v2 e total R$ 350,00.",
        source: "projector",
        target: "readDb",
        outcome: "success",
      },
      components: {
        writeDb: { status: "success", detail: "Aprovado" },
        projector: { status: "success", detail: "v2" },
        readDb: { status: "success", detail: "R$ 350,00" },
      },
      activeEdgeIds: ["project"],
      tables: tables({ escrita: writeV2, leitura: readV2, eventos: [approvedApplied] }),
    }),
    frame({
      id: `${id}-redeliver`,
      title: "Entrega repetida",
      narrative:
        "O broker entrega OrderApproved de novo. A leitura ainda está em Aprovado v2 e R$ 350,00. A repetição chegou, e o projetor ainda não a aplicou.",
      event: {
        id: `${id}-redeliver`,
        type: "event.redeliver",
        description: "O broker entrega OrderApproved outra vez.",
        source: "broker",
        target: "projector",
        outcome: "pending",
      },
      components: {
        broker: { status: "processing", detail: "repetido" },
        projector: { status: "processing", detail: "repetido" },
        readDb: { status: "success", detail: "R$ 350,00" },
        writeDb: { status: "success", detail: "Aprovado" },
      },
      activeEdgeIds: ["deliver"],
      tables: tables({
        escrita: writeV2,
        leitura: readV2,
        eventos: [approvedApplied, evento("approved-again", "OrderApproved", "2", "Recebido")],
      }),
    }),
  ];
}

export const duplicateTotal = [
  ...projectedOnce("dup"),
  frame({
    id: "dup-apply",
    title: "Total somado de novo",
    narrative:
      "O projetor aplica o mesmo evento outra vez. O pedido continua Aprovado v2, porque gravar Aprovado de novo é o mesmo estado. O total aprovado vai a R$ 700,00.",
    event: {
      id: "dup-apply",
      type: "projection.applied",
      description: "O projetor soma R$ 350,00 de novo. O pedido continua Aprovado v2.",
      source: "projector",
      target: "readDb",
      outcome: "failure",
    },
    components: {
      projector: { status: "failure", detail: "R$ 700,00" },
      readDb: { status: "failure", detail: "total dobrado" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV2,
      leitura: readDoubled,
      eventos: [approvedApplied, approvedAgain],
    }),
    notes: ["O estado do pedido é idempotente. O acumulador não é. O CQRS não impede esta soma."],
  }),
  frame({
    id: "dup-query",
    title: "Consulta do total",
    narrative:
      "A consulta devolve Aprovado v2 e total R$ 700,00. Há um pedido de R$ 350,00. O total mentiu.",
    event: {
      id: "dup-query",
      type: "query.read",
      description: "A consulta devolve total R$ 700,00 para um pedido de R$ 350,00.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      query: { status: "success", detail: "R$ 700,00" },
      readDb: { status: "failure", detail: "total dobrado" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV2,
      leitura: readDoubled,
      eventos: [approvedApplied, approvedAgain],
      consulta: doubledAnswer,
    }),
  }),
];

export const duplicateIgnored = [
  ...projectedOnce("idem"),
  frame({
    id: "idem-ignore",
    title: "Repetição ignorada",
    narrative:
      "O projetor reconhece OrderApproved e não soma de novo. O total permanece R$ 350,00. O pedido continua Aprovado v2.",
    event: {
      id: "idem-ignore",
      type: "projection.ignored",
      description: "O projetor ignora a segunda entrega de OrderApproved.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      projector: { status: "success", detail: "ignorado" },
      readDb: { status: "success", detail: "R$ 350,00" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV2,
      leitura: readV2,
      eventos: [approvedApplied, approvedIgnored],
    }),
    notes: [
      "Guardar o identificador da entrega junto com o efeito é o assunto da Inbox. O CQRS não faz isso sozinho.",
    ],
  }),
  frame({
    id: "idem-query",
    title: "Consulta do total",
    narrative:
      "A consulta devolve Aprovado v2 e total R$ 350,00. A repetição não criou outro efeito.",
    event: {
      id: "idem-query",
      type: "query.read",
      description: "A consulta devolve total R$ 350,00 depois da repetição.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      query: { status: "success", detail: "R$ 350,00" },
      readDb: { status: "success", detail: "Aprovado" },
      writeDb: { status: "success", detail: "Aprovado" },
      projector: { status: "success", detail: "ignorado" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV2,
      leitura: readV2,
      eventos: [approvedApplied, approvedIgnored],
      consulta: currentAnswer,
    }),
  }),
];

function bothCommitted(id: string): FrameDefinition[] {
  return [
    frame({
      id: `${id}-v2`,
      title: "Escrita no v2",
      narrative:
        "O comando confirma Aprovado v2. OrderApproved fica pendente. A leitura continua no v1.",
      event: {
        id: `${id}-v2`,
        type: "command.commit",
        description: "O comando confirma Aprovado v2.",
        source: "command",
        target: "writeDb",
        outcome: "success",
      },
      components: {
        command: { status: "success", detail: "v2" },
        writeDb: { status: "success", detail: "Aprovado" },
      },
      activeEdgeIds: ["write"],
      tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPending] }),
    }),
    frame({
      id: `${id}-v3`,
      title: "Escrita no v3",
      narrative:
        "O comando confirma Enviado v3. Os dois eventos continuam na escrita. A leitura segue no v1.",
      event: {
        id: `${id}-v3`,
        type: "command.commit",
        description: "O comando confirma Enviado v3.",
        source: "command",
        target: "writeDb",
        outcome: "success",
      },
      components: {
        command: { status: "success", detail: "v3" },
        writeDb: { status: "success", detail: "Enviado" },
      },
      activeEdgeIds: ["write"],
      tables: tables({
        escrita: writeV3,
        leitura: readV1,
        eventos: [approvedPending, shippedPending],
      }),
    }),
    frame({
      id: `${id}-publish`,
      title: "Eventos publicados",
      narrative:
        "Os dois eventos chegam ao broker. A ordem da fila ainda não foi lida pelo projetor.",
      event: {
        id: `${id}-publish`,
        type: "event.publish",
        description: "A escrita publica OrderApproved e OrderShipped.",
        source: "writeDb",
        target: "broker",
        outcome: "success",
      },
      components: {
        writeDb: { status: "success", detail: "Enviado" },
        broker: { status: "success", detail: "dois eventos" },
      },
      activeEdgeIds: ["publish"],
      tables: tables({
        escrita: writeV3,
        leitura: readV1,
        eventos: [approvedPublished, shippedPublished],
      }),
    }),
    frame({
      id: `${id}-v3-first`,
      title: "v3 chega antes",
      narrative:
        "O broker entrega OrderShipped primeiro. A leitura ainda está no v1. O evento é incremental: ele diz que o pedido foi enviado, e não traz a aprovação.",
      event: {
        id: `${id}-v3-first`,
        type: "event.deliver",
        description: "O broker entrega OrderShipped antes de OrderApproved.",
        source: "broker",
        target: "projector",
        outcome: "pending",
      },
      components: {
        broker: { status: "processing", detail: "v3" },
        projector: { status: "processing", detail: "v3 antes do v2" },
        writeDb: { status: "success", detail: "Enviado" },
        readDb: { status: "success", detail: "Pendente" },
      },
      activeEdgeIds: ["deliver"],
      tables: tables({
        escrita: writeV3,
        leitura: readV1,
        eventos: [approvedPublished, evento("shipped", "OrderShipped", "3", "Recebido")],
      }),
    }),
  ];
}

export const versionRegressed = [
  ...bothCommitted("reg"),
  frame({
    id: "reg-apply-v3",
    title: "v3 aplicado no buraco",
    narrative:
      "O projetor grava Enviado v3 em cima de Pendente v1. A aprovação não está na leitura, e o total continua R$ 0,00.",
    event: {
      id: "reg-apply-v3",
      type: "projection.applied",
      description: "O projetor grava Enviado v3 sem ter o v2.",
      source: "projector",
      target: "readDb",
      outcome: "failure",
    },
    components: {
      projector: { status: "failure", detail: "pulou o v2" },
      readDb: { status: "failure", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: [leitura("Enviado", "3", "R$ 0,00")],
      eventos: [approvedPublished, shippedApplied],
    }),
  }),
  frame({
    id: "reg-v2-arrives",
    title: "v2 atrasado",
    narrative:
      "OrderApproved chega depois. A leitura está em Enviado v3. A escrita também está no v3.",
    event: {
      id: "reg-v2-arrives",
      type: "event.deliver",
      description: "O broker entrega OrderApproved depois do v3.",
      source: "broker",
      target: "projector",
      outcome: "pending",
    },
    components: {
      broker: { status: "processing", detail: "v2" },
      projector: { status: "processing", detail: "v2 atrasado" },
      readDb: { status: "failure", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["deliver"],
    tables: tables({
      escrita: writeV3,
      leitura: [leitura("Enviado", "3", "R$ 0,00")],
      eventos: [evento("approved", "OrderApproved", "2", "Recebido"), shippedApplied],
    }),
  }),
  frame({
    id: "reg-overwrite",
    title: "Leitura regrediu",
    narrative:
      "O projetor aplica o v2 por cima do v3. A consulta passa a ver Aprovado v2. A escrita continua Enviado v3.",
    event: {
      id: "reg-overwrite",
      type: "projection.applied",
      description: "O v2 atrasado grava Aprovado por cima de Enviado.",
      source: "projector",
      target: "readDb",
      outcome: "failure",
    },
    components: {
      projector: { status: "failure", detail: "regrediu" },
      readDb: { status: "failure", detail: "Aprovado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV2,
      eventos: [approvedApplied, evento("shipped", "OrderShipped", "3", "Coberto pelo v2")],
    }),
    notes: [
      "Sem controle de versão, o evento atrasado regride a projeção. O envio deixa de aparecer na consulta.",
    ],
  }),
  frame({
    id: "reg-query",
    title: "Consulta regredida",
    narrative:
      "A consulta devolve Aprovado v2 e total R$ 350,00. Quem lê não vê o envio que a escrita já confirmou.",
    event: {
      id: "reg-query",
      type: "query.read",
      description: "A consulta devolve Aprovado v2 enquanto a escrita está Enviado v3.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      query: { status: "success", detail: "v2" },
      readDb: { status: "failure", detail: "Aprovado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV3,
      leitura: readV2,
      eventos: [approvedApplied, evento("shipped", "OrderShipped", "3", "Coberto pelo v2")],
      consulta: currentAnswer,
    }),
  }),
];

export const versionGap = [
  ...bothCommitted("gap"),
  frame({
    id: "gap-hold",
    title: "v3 retido",
    narrative:
      "A leitura está no v1 e o evento é o v3. O projetor não grava Enviado. Aplicar agora pularia a aprovação, e o v2 seguinte poderia voltar a consulta para Aprovado.",
    event: {
      id: "gap-hold",
      type: "projection.held",
      description: "O projetor segura OrderShipped porque falta o v2.",
      source: "projector",
      target: "readDb",
      outcome: "pending",
    },
    components: {
      projector: { status: "waiting", detail: "falta v2" },
      readDb: { status: "waiting", detail: "Pendente" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV1,
      eventos: [approvedPublished, shippedHeld],
    }),
    notes: [
      "Um snapshot completo do v3 poderia atualizar o estado corrente e ignorar um v2 posterior. Um evento incremental precisa do v2 para reconstruir a passagem.",
    ],
  }),
  frame({
    id: "gap-v2",
    title: "v2 aplicado",
    narrative:
      "OrderApproved chega e é aplicado. A leitura vai a Aprovado v2 e o total a R$ 350,00. OrderShipped continua retido.",
    event: {
      id: "gap-v2",
      type: "projection.applied",
      description: "O projetor grava Aprovado v2 e mantém o v3 retido.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      projector: { status: "processing", detail: "v2" },
      readDb: { status: "success", detail: "Aprovado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV2,
      eventos: [approvedApplied, shippedHeld],
    }),
  }),
  frame({
    id: "gap-v3",
    title: "v3 aplicado",
    narrative:
      "Com a leitura no v2, o projetor aplica o v3 retido. A leitura chega a Enviado v3, igual à escrita.",
    event: {
      id: "gap-v3",
      type: "projection.applied",
      description: "O projetor grava o v3 que estava retido.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      projector: { status: "success", detail: "v3" },
      readDb: { status: "success", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV3,
      eventos: [approvedApplied, shippedApplied],
    }),
  }),
  frame({
    id: "gap-query",
    title: "Consulta alinhada",
    narrative:
      "A consulta devolve Enviado v3. O v2 não foi descartado: sem ele o total e a aprovação não existiriam.",
    event: {
      id: "gap-query",
      type: "query.read",
      description: "A consulta devolve Enviado v3, igual à escrita.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      query: { status: "success", detail: "v3" },
      readDb: { status: "success", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
      projector: { status: "success", detail: "v3" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV3,
      leitura: readV3,
      eventos: [approvedApplied, shippedApplied],
      consulta: shippedAnswer,
    }),
  }),
];

export const projectionRebuilt = [
  frame({
    id: "rebuild-commit",
    title: "Escrita no v2",
    narrative:
      "O comando confirma Aprovado v2. OrderApproved fica pendente. A leitura ainda está no v1.",
    event: {
      id: "rebuild-commit",
      type: "command.commit",
      description: "O comando confirma Aprovado v2.",
      source: "command",
      target: "writeDb",
      outcome: "success",
    },
    components: {
      command: { status: "success", detail: "v2" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["write"],
    tables: tables({ escrita: writeV2, leitura: readV1, eventos: [approvedPending] }),
  }),
  frame({
    id: "rebuild-project",
    title: "Projeção do v2",
    narrative: "O projetor alinha a leitura: Aprovado v2 e total R$ 350,00.",
    event: {
      id: "rebuild-project",
      type: "projection.applied",
      description: "O projetor grava Aprovado v2.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      writeDb: { status: "success", detail: "Aprovado" },
      projector: { status: "success", detail: "v2" },
      readDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({ escrita: writeV2, leitura: readV2, eventos: [approvedApplied] }),
  }),
  frame({
    id: "rebuild-lost",
    title: "Projeção perdida",
    narrative:
      "A linha da leitura some. A escrita continua Aprovado v2. A tabela de eventos não guarda o pedido para um replay.",
    event: {
      id: "rebuild-lost",
      type: "projection.lost",
      description: "O banco de leitura perde a linha do pedido.",
      source: "projector",
      target: "readDb",
      outcome: "failure",
    },
    components: {
      writeDb: { status: "success", detail: "Aprovado" },
      projector: { status: "failure", detail: "sem linha" },
      readDb: { status: "failure", detail: "vazia" },
    },
    activeEdgeIds: ["project"],
    tables: tables({ escrita: writeV2, leitura: [], eventos: [approvedApplied] }),
    notes: ["Esta tabela acompanha a entrega. Ela não é um event store, e a Outbox também não é."],
  }),
  frame({
    id: "rebuild-query-miss",
    title: "Consulta sem linha",
    narrative:
      "A consulta não devolve Pendente. Ela não encontra a projeção. Ausência é diferente de atraso.",
    event: {
      id: "rebuild-query-miss",
      type: "query.read",
      description: "A consulta não encontra a projeção do pedido.",
      source: "query",
      target: "readDb",
      outcome: "failure",
    },
    components: {
      query: { status: "failure", detail: "sem linha" },
      readDb: { status: "failure", detail: "vazia" },
      writeDb: { status: "success", detail: "Aprovado" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV2,
      leitura: [],
      eventos: [approvedApplied],
      consulta: missingAnswer,
    }),
  }),
  frame({
    id: "rebuild-copy",
    title: "Cópia do v2",
    narrative:
      "O projetor lê a escrita e segura uma cópia Aprovado v2. A leitura ainda está vazia. A cópia não foi gravada.",
    event: {
      id: "rebuild-copy",
      type: "projection.copy",
      description: "A escrita entrega ao projetor uma cópia Aprovado v2.",
      source: "writeDb",
      target: "projector",
      outcome: "pending",
    },
    components: {
      writeDb: { status: "success", detail: "Aprovado" },
      projector: { status: "processing", detail: "cópia v2" },
      readDb: { status: "failure", detail: "vazia" },
    },
    activeEdgeIds: ["reread"],
    tables: tables({
      escrita: writeV2,
      leitura: [],
      eventos: [approvedApplied],
      consulta: missingAnswer,
    }),
  }),
  frame({
    id: "rebuild-ship",
    title: "Envio concorrente",
    narrative:
      "Enquanto a cópia v2 espera, o comando confirma Enviado v3. A leitura continua vazia. Gravar a cópia agora poria um estado velho na consulta.",
    event: {
      id: "rebuild-ship",
      type: "command.commit",
      description: "O comando confirma Enviado v3 durante a reconstrução.",
      source: "command",
      target: "writeDb",
      outcome: "success",
    },
    components: {
      command: { status: "success", detail: "v3" },
      writeDb: { status: "success", detail: "Enviado" },
      projector: { status: "waiting", detail: "cópia v2" },
      readDb: { status: "failure", detail: "vazia" },
    },
    activeEdgeIds: ["write"],
    tables: tables({
      escrita: writeV3,
      leitura: [],
      eventos: [approvedApplied, shippedPending],
      consulta: missingAnswer,
    }),
  }),
  frame({
    id: "rebuild-refuse",
    title: "Cópia recusada",
    narrative:
      "O projetor compara a cópia v2 com a escrita, que já está no v3, e não grava Aprovado. A leitura segue vazia.",
    event: {
      id: "rebuild-refuse",
      type: "projection.rejected",
      description: "O projetor recusa gravar a cópia Aprovado v2.",
      source: "projector",
      target: "readDb",
      outcome: "failure",
    },
    components: {
      projector: { status: "failure", detail: "cópia velha" },
      readDb: { status: "failure", detail: "vazia" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: [],
      eventos: [approvedApplied, shippedPending],
      consulta: missingAnswer,
    }),
  }),
  frame({
    id: "rebuild-reread",
    title: "Nova cópia",
    narrative: "O projetor lê a escrita de novo e segura Enviado v3. Ainda não gravou a leitura.",
    event: {
      id: "rebuild-reread",
      type: "projection.copy",
      description: "A escrita entrega ao projetor uma cópia Enviado v3.",
      source: "writeDb",
      target: "projector",
      outcome: "pending",
    },
    components: {
      writeDb: { status: "success", detail: "Enviado" },
      projector: { status: "processing", detail: "cópia v3" },
      readDb: { status: "failure", detail: "vazia" },
    },
    activeEdgeIds: ["reread"],
    tables: tables({
      escrita: writeV3,
      leitura: [],
      eventos: [approvedApplied, shippedPending],
      consulta: missingAnswer,
    }),
  }),
  frame({
    id: "rebuild-write",
    title: "Projeção refeita",
    narrative:
      "A leitura volta como Enviado v3 e total R$ 350,00, copiados do estado atual da escrita. Não houve replay de histórico.",
    event: {
      id: "rebuild-write",
      type: "projection.applied",
      description: "O projetor grava Enviado v3 a partir da escrita.",
      source: "projector",
      target: "readDb",
      outcome: "success",
    },
    components: {
      projector: { status: "success", detail: "v3" },
      readDb: { status: "success", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
    },
    activeEdgeIds: ["project"],
    tables: tables({
      escrita: writeV3,
      leitura: readV3,
      eventos: [approvedApplied, evento("shipped", "OrderShipped", "3", "Fora da cópia")],
      consulta: missingAnswer,
    }),
    notes: [
      "Snapshot e replay são outras estratégias. Este cenário reconstrói pelo estado atual. Event Sourcing é outro módulo.",
    ],
  }),
  frame({
    id: "rebuild-query",
    title: "Consulta refeita",
    narrative:
      "A consulta encontra a projeção e devolve Enviado v3. A escrita e a leitura voltaram a concordar.",
    event: {
      id: "rebuild-query",
      type: "query.read",
      description: "A consulta devolve Enviado v3 depois da reconstrução.",
      source: "query",
      target: "readDb",
      outcome: "success",
    },
    components: {
      query: { status: "success", detail: "v3" },
      readDb: { status: "success", detail: "Enviado" },
      writeDb: { status: "success", detail: "Enviado" },
      projector: { status: "success", detail: "v3" },
    },
    activeEdgeIds: ["read"],
    tables: tables({
      escrita: writeV3,
      leitura: readV3,
      eventos: [approvedApplied, evento("shipped", "OrderShipped", "3", "Fora da cópia")],
      consulta: shippedAnswer,
    }),
  }),
];
