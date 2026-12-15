import type { TableRow } from "@architecture-lab/simulation-engine";
import { stage, step } from "../transactional-outbox/builders";
import { sameNodeIds } from "./diagram";

const nodes = sameNodeIds;

function order(estado: string, versao: string): TableRow {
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

function answer(estado: string, versao: string): TableRow {
  return {
    id: "1042",
    cells: { Estado: estado, Versão: versao, Fonte: "Resumo" },
  };
}

function tables(estado: string, versao: string, consulta: TableRow[] = []) {
  const row = order(estado, versao);
  return { pedido: [row], resumo: [{ ...row }], consulta };
}

const pending = tables("Pendente", "1");
const approved = tables("Aprovado", "2");
const answered = tables("Aprovado", "2", [answer("Aprovado", "2")]);

export const sameInitial = {
  title: "Pedido e resumo no v1",
  narrative:
    "O pedido 1042, de Ana, vale R$ 350,00. O pedido e o resumo estão Pendente na versão 1, no mesmo banco. O comando e a consulta já são modelos diferentes. Nenhuma consulta foi feita.",
  components: stage(nodes, {}),
  tables: pending,
  notes: [] as string[],
};

export const sameFrames = [
  step({
    id: "command-requested",
    title: "Aprovação pedida",
    narrative: "Ana envia o comando de aprovação. A consulta não participa desta chamada.",
    event: {
      id: "same-ask",
      type: "command.request",
      description: "Ana envia o comando de aprovação.",
      source: "client",
      target: "command",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "success", detail: "aprovar" },
      command: { status: "processing", detail: "1042" },
    }),
    activeEdgeIds: ["approve"],
    tables: pending,
  }),
  step({
    id: "command-validated",
    title: "Comando validado",
    narrative:
      "O comando lê o pedido e confere a regra de aprovação. O resumo continua Pendente v1. A consulta não aplica essa regra.",
    event: {
      id: "same-validate",
      type: "command.validate",
      description: "O comando lê o pedido para validar a aprovação.",
      source: "command",
      target: "database",
      outcome: "pending",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      command: { status: "processing", detail: "valida" },
      database: { status: "processing", detail: "v1" },
    }),
    activeEdgeIds: ["write"],
    tables: pending,
  }),
  step({
    id: "command-committed",
    title: "Commit dos dois",
    narrative:
      "O pedido e o resumo passam a Aprovado v2 na mesma transação. A consulta ainda não foi feita, e o resumo já está no v2.",
    event: {
      id: "same-commit",
      type: "command.commit",
      description: "O comando confirma pedido e resumo em Aprovado v2.",
      source: "command",
      target: "database",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      command: { status: "success", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["write"],
    tables: approved,
    notes: [
      "A segunda tabela torna os dois modelos visíveis. Uma consulta à tabela do pedido, feita por outro objeto, também seria CQRS neste banco.",
    ],
  }),
  step({
    id: "query-requested",
    title: "Consulta pedida",
    narrative:
      "Ana consulta o pedido. A chamada entra na consulta, não no comando. O pedido continua na versão 2.",
    event: {
      id: "same-query",
      type: "query.request",
      description: "Ana consulta o pedido pelo modelo de leitura.",
      source: "client",
      target: "query",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "success", detail: "consultar" },
      command: { status: "success", detail: "v2" },
      query: { status: "processing", detail: "1042" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["ask"],
    tables: approved,
  }),
  step({
    id: "summary-read",
    title: "Resumo lido",
    narrative:
      "A consulta lê o resumo e não chama a regra de aprovação. A versão é 2 porque o commit já gravou os dois modelos.",
    event: {
      id: "same-read",
      type: "query.read",
      description: "A consulta lê o resumo Aprovado v2 no mesmo banco.",
      source: "query",
      target: "database",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "waiting" },
      command: { status: "success", detail: "v2" },
      query: { status: "success", detail: "v2" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["read"],
    tables: answered,
  }),
  step({
    id: "query-response",
    title: "Resposta entregue",
    narrative:
      "Ana recebe Aprovado v2. O resultado de negócio é o mesmo do modelo compartilhado. A diferença é quem altera e quem lê.",
    event: {
      id: "same-response",
      type: "query.response",
      description: "A consulta entrega Aprovado v2 para Ana.",
      source: "query",
      target: "client",
      outcome: "success",
    },
    components: stage(nodes, {
      client: { status: "success", detail: "Aprovado v2" },
      command: { status: "success", detail: "v2" },
      query: { status: "success", detail: "respondido" },
      database: { status: "success", detail: "Aprovado" },
    }),
    activeEdgeIds: ["ask"],
    tables: answered,
  }),
];
