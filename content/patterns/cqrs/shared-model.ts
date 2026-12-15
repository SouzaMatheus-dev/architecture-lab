import type { TableRow } from "@architecture-lab/simulation-engine";
import { stage, step } from "../transactional-outbox/builders";
import { sharedNodeIds } from "./diagram";

const nodes = sharedNodeIds;

function pedido(estado: string, versao: string): TableRow {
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

function consulta(estado: string, versao: string): TableRow {
  return {
    id: "1042",
    cells: { Estado: estado, Versão: versao, Origem: "Mesma linha" },
  };
}

function tables(pedidoRows: TableRow[], consultaRows: TableRow[] = []) {
  return { pedido: pedidoRows, consulta: consultaRows };
}

const pending = tables([pedido("Pendente", "1")]);
const approved = tables([pedido("Aprovado", "2")]);
const answered = tables([pedido("Aprovado", "2")], [consulta("Aprovado", "2")]);

export const sharedInitial = {
  title: "Pedido 1042 pendente",
  narrative:
    "O pedido 1042, de Ana, vale R$ 350,00 e está Pendente na versão 1. A API usa esse mesmo modelo para alterar e para consultar. Nenhuma consulta foi feita.",
  components: stage(nodes, {}),
  tables: pending,
  notes: [] as string[],
};

export const sharedFrames = [
  step({
    id: "approval-requested",
    title: "Aprovação pedida",
    narrative: "Ana pede a aprovação. A API ainda não carregou o pedido. A versão continua 1.",
    event: {
      id: "shared-ask",
      type: "command.request",
      description: "Ana pede a aprovação do pedido 1042.",
      source: "client",
      target: "api",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "success", detail: "aprovar" },
      api: { status: "processing", detail: "1042" },
    }),
    activeEdgeIds: ["ask"],
    tables: pending,
  }),
  step({
    id: "model-loaded",
    title: "Modelo carregado",
    narrative:
      "A API entrega o pedido ao modelo compartilhado. A consulta, quando vier, vai usar esse mesmo objeto.",
    event: {
      id: "shared-load",
      type: "command.load",
      description: "A API carrega o modelo compartilhado do pedido.",
      source: "api",
      target: "model",
      outcome: "pending",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      api: { status: "processing", detail: "carrega" },
      model: { status: "processing", detail: "v1" },
    }),
    activeEdgeIds: ["use"],
    tables: pending,
  }),
  step({
    id: "order-approved",
    title: "Pedido aprovado",
    narrative:
      "O modelo grava Aprovado na versão 2. Não há resumo separado para atualizar. A consulta ainda não foi feita.",
    event: {
      id: "shared-commit",
      type: "command.commit",
      description: "O modelo confirma Aprovado v2 no banco.",
      source: "model",
      target: "database",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      api: { status: "waiting" },
      model: { status: "success", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["store"],
    tables: approved,
  }),
  step({
    id: "query-requested",
    title: "Consulta pedida",
    narrative: "Ana consulta o pedido. Esta chamada não altera a versão, que continua 2.",
    event: {
      id: "shared-query",
      type: "query.request",
      description: "Ana consulta o pedido 1042.",
      source: "client",
      target: "api",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "success", detail: "consultar" },
      api: { status: "processing", detail: "consulta" },
      model: { status: "success", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["ask"],
    tables: approved,
  }),
  step({
    id: "same-model",
    title: "Mesmo modelo",
    narrative:
      "A consulta volta ao mesmo modelo que aprovou o pedido. Não existe um objeto só de leitura.",
    event: {
      id: "shared-query-model",
      type: "query.load",
      description: "A API consulta o mesmo modelo do comando.",
      source: "api",
      target: "model",
      outcome: "pending",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      api: { status: "processing", detail: "consulta" },
      model: { status: "processing", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["use"],
    tables: approved,
  }),
  step({
    id: "query-answered",
    title: "Consulta respondida",
    narrative:
      "A leitura devolve a linha que o commit acabou de gravar. A consulta vê Aprovado v2 porque não há outra cópia.",
    event: {
      id: "shared-read",
      type: "query.read",
      description: "O banco devolve Aprovado v2 pela mesma linha.",
      source: "database",
      target: "model",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      api: { status: "processing", detail: "consulta" },
      model: { status: "success", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["store"],
    tables: answered,
  }),
  step({
    id: "response-sent",
    title: "Resposta entregue",
    narrative:
      "Ana recebe Aprovado v2. Para esta tela, o modelo compartilhado chega no mesmo resultado de negócio de um CQRS com commit imediato.",
    event: {
      id: "shared-response",
      type: "query.response",
      description: "A API entrega Aprovado v2 para Ana.",
      source: "api",
      target: "client",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "success", detail: "Aprovado v2" },
      api: { status: "success", detail: "respondido" },
      model: { status: "success", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["ask"],
    tables: answered,
    notes: [
      "Separar os modelos não mudaria este resultado. A separação passa a importar quando a tela e a regra deixam de caber no mesmo objeto.",
    ],
  }),
];
