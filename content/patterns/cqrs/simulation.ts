import { parseSimulationDefinition } from "@architecture-lab/simulation-engine";
import {
  asyncHappy,
  asyncInitial,
  duplicateIgnored,
  duplicateTotal,
  projectionRebuilt,
  projectorDown,
  versionGap,
  versionRegressed,
} from "./async-projection";
import {
  asyncEdges,
  asyncNodes,
  asyncTables,
  sameEdges,
  sameNodes,
  sameTables,
  sharedEdges,
  sharedNodes,
  sharedTables,
} from "./diagram";
import { sameFrames, sameInitial } from "./same-database";
import { sharedFrames, sharedInitial } from "./shared-model";

export const sharedModelSimulation = parseSimulationDefinition({
  id: "shared-model",
  title: "Modelo compartilhado",
  summary:
    "A API aprova e consulta o mesmo pedido. A consulta lê a linha que o comando acabou de confirmar.",
  lesson:
    "Quando a tela e a regra usam a mesma forma, um modelo só confirma a aprovação e responde a consulta. Separar os modelos não muda esse resultado.",
  nodes: [...sharedNodes],
  edges: [...sharedEdges],
  tables: [...sharedTables],
  initial: sharedInitial,
  frames: sharedFrames,
  failures: [],
});

export const sameDatabaseSimulation = parseSimulationDefinition({
  id: "cqrs-same-database",
  title: "CQRS no mesmo banco",
  summary:
    "O comando grava o pedido e o resumo na mesma transação. A consulta lê o resumo e não chama a regra.",
  lesson:
    "CQRS separa os modelos. No mesmo banco, o resumo pode acompanhar o commit. Outro banco e uma fila não são necessários.",
  nodes: [...sameNodes],
  edges: [...sameEdges],
  tables: [...sameTables],
  initial: sameInitial,
  frames: sameFrames,
  failures: [],
});

export const asyncProjectionSimulation = parseSimulationDefinition({
  id: "cqrs-async-projection",
  title: "CQRS com projeção",
  summary:
    "A escrita confirma o pedido, o evento segue pelo broker e o projetor atualiza a leitura. A consulta pode ver o estado anterior.",
  lesson:
    "A projeção assíncrona separa o commit da consulta. A primeira leitura pode devolver Pendente v1 depois que a escrita já está Aprovado v2. A resposta seguinte vê o v2, quando o projetor alcança a escrita.",
  nodes: [...asyncNodes],
  edges: [...asyncEdges],
  tables: [...asyncTables],
  initial: asyncInitial,
  frames: asyncHappy,
  failures: [
    {
      id: "projector-down",
      name: "Projetor parado",
      description:
        "A escrita segue até o v3 enquanto a consulta responde o v1. Depois o projetor alcança a escrita.",
      lesson:
        "Com o projetor parado, a escrita continua e a consulta continua. O dado fica atrasado. Quando o projetor volta, a leitura converge. Estar disponível não é estar atualizado.",
      frames: projectorDown,
    },
    {
      id: "duplicate-total",
      name: "Total duplicado",
      description: "A mesma aprovação é projetada duas vezes e o total aprovado dobra.",
      lesson:
        "Gravar Aprovado de novo não muda o pedido. Somar o valor de novo muda o total. Duplicidade não é um problema em todo campo, e o CQRS não torna o projetor idempotente.",
      frames: duplicateTotal,
    },
    {
      id: "duplicate-ignored",
      name: "Duplicata ignorada",
      description: "A segunda entrega da mesma aprovação é ignorada e o total permanece.",
      lesson:
        "O projetor que reconhece a entrega repetida não soma de novo. Esse registro é a Inbox. O CQRS não o inclui sozinho.",
      frames: duplicateIgnored,
    },
    {
      id: "version-regressed",
      name: "Versão regrediu",
      description:
        "O v3 incremental entra antes do v2, e o v2 atrasado volta a leitura para Aprovado.",
      lesson:
        "Sem controle de versão, o evento atrasado regride a projeção. A consulta devolve Aprovado v2 e a escrita permanece Enviado v3.",
      frames: versionRegressed,
    },
    {
      id: "version-gap",
      name: "Lacuna retida",
      description: "O projetor segura o v3 até o v2 chegar e só então avança a leitura.",
      lesson:
        "Um evento incremental não preenche o buraco sozinho. O projetor espera o v2, aplica a aprovação e depois o envio. Um snapshot completo do estado corrente seria outro contrato.",
      frames: versionGap,
    },
    {
      id: "projection-rebuilt",
      name: "Projeção refeita",
      description:
        "A leitura perde a linha, recusa uma cópia velha e copia o estado atual da escrita.",
      lesson:
        "A escrita permanece quando a projeção some. A reconstrução deste cenário lê o estado atual e recusa a cópia do v2 depois do v3. A tabela de eventos não é um event store.",
      frames: projectionRebuilt,
    },
  ],
});
