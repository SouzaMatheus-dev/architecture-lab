# ADR-010 — CQRS como quarto módulo

CQRS é o quarto laboratório completo. Ele reutiliza o motor, os controles e o diagrama. O desenho abaixo é o que a simulação percorre.

## O que o aluno vê

Aprovar o pedido 1042, de Ana, no valor de R$ 350,00, e consultar esse pedido são operações diferentes. O laboratório mostra três desenhos, em ordem:

1. Modelo compartilhado. A API usa o mesmo pedido para gravar e para consultar. O commit deixa o pedido Aprovado na versão 2, e a consulta lê essa linha.
2. CQRS no mesmo banco. O comando grava o pedido e o resumo na mesma transação. A consulta lê o resumo e não chama a regra. O resultado de negócio é o mesmo do desenho anterior, com os modelos separados.
3. CQRS com projeção assíncrona. A escrita confirma o pedido, o evento segue pelo broker e o projetor atualiza a leitura. Entre o commit e a projeção, a consulta devolve Pendente versão 1.

O modelo compartilhado não recebe uma falha inventada. Ele é suficiente quando a tela e a regra usam a mesma forma. CQRS não é tratado como evolução obrigatória do CRUD.

## O que o conceito exige, e o que não exige

CQRS separa o modelo de comando do modelo de consulta. CQS, de Bertrand Meyer, separa métodos: um comando muda estado e uma consulta não. CQRS, como Greg Young descreveu a partir daí, separa os objetos.

Martin Fowler registra que os modelos podem compartilhar o banco, e que bancos separados é que pedem um mecanismo de comunicação e levantam a questão da consistência. O Azure Architecture Center descreve os dois desenhos: modelos distintos no mesmo armazenamento, e armazenamentos separados sincronizados por eventos. A consistência eventual não é propriedade do CQRS. Ela aparece quando a leitura é atualizada de forma assíncrona.

O laboratório não exige microsserviço, fila, MediatR nem Event Sourcing. A fila só entra no terceiro desenho, porque esse desenho escolhe projeção assíncrona. O exemplo .NET não usa biblioteca de mediação.

## Caminhos

O modelo compartilhado usa cliente, API, modelo e banco. As coordenadas são:

| Nó | x | y |
| --- | --- | --- |
| client | 0 | 80 |
| api | 260 | 80 |
| model | 520 | 80 |
| database | 780 | 80 |

As arestas são `ask` (client → api), `use` (api → model) e `store` (model → database).

O mesmo banco usa cliente, comando, consulta e banco:

| Nó | x | y |
| --- | --- | --- |
| client | 0 | 120 |
| command | 280 | 0 |
| query | 280 | 240 |
| database | 580 | 120 |

As arestas são `approve` (client → command), `write` (command → database), `ask` (client → query) e `read` (query → database).

A projeção assíncrona usa cliente, comando, escrita, broker, consulta, leitura e projetor:

| Nó | x | y |
| --- | --- | --- |
| client | 0 | 130 |
| command | 250 | 0 |
| writeDb | 520 | 0 |
| broker | 790 | 0 |
| query | 250 | 250 |
| readDb | 520 | 250 |
| projector | 790 | 250 |

As arestas são `approve`, `write`, `publish` (writeDb → broker), `deliver` (broker → projector), `project` (projector → readDb), `ask`, `read` e `reread` (writeDb → projector). A aresta `reread` só acende na reconstrução. O caminho normal da projeção passa pelo broker.

O resumo em outra tabela, na mesma transação, é escolha didática para os dois modelos aparecerem nos registros. Uma consulta sobre a tabela do pedido, feita por outro objeto, também seria CQRS com consistência imediata.

## Falhas

Só o caminho com projeção troca o roteiro. O fluxo normal desse caminho é a janela de leitura: a escrita chega a Aprovado v2, a consulta ainda devolve Pendente v1, o projetor aplica o evento e uma nova consulta devolve Aprovado v2. A resposta já dada não muda sozinha.

As falhas substituem o roteiro inteiro:

- `projector-down`: o projetor fica indisponível. A escrita segue até Enviado v3. A consulta continua respondendo Pendente v1. Quando o projetor volta, aplica v2 e depois v3. Estar no ar não é o mesmo que estar atualizado.
- `duplicate-total`: `OrderApproved` é aplicado duas vezes. O pedido continua Aprovado v2, porque gravar o mesmo estado não muda o pedido. O total aprovado vai a R$ 700,00, porque o acumulador não é idempotente.
- `duplicate-ignored`: a segunda entrega do mesmo evento é ignorada. O total permanece R$ 350,00. O registro da entrega repetida é o assunto da Inbox. O CQRS não faz isso sozinho.
- `version-regressed`: o evento incremental v3 chega antes do v2 e é aplicado. O v2 atrasado grava Aprovado por cima. A consulta volta para a versão 2 e a escrita permanece Enviado v3.
- `version-gap`: o projetor segura o v3 enquanto a leitura está no v1, aplica o v2 e só então o v3. Um snapshot completo do v3 poderia atualizar o estado corrente e ignorar um v2 posterior. Um evento incremental não pode ser descartado nem aplicado no buraco.
- `projection-rebuilt`: a linha da leitura some. A escrita permanece. Uma cópia tirada no v2 é recusada depois que um envio concorrente confirma o v3. A reconstrução lê de novo o estado atual da escrita. A tabela de eventos acompanha a entrega. Ela não é um event store, e a Outbox também não é.

## Exemplo e exercícios

O exemplo .NET mostra o modelo compartilhado, o comando com o resumo na mesma transação e um projetor simplificado. O projetor declara que não protege repetição, não segura lacuna e não relê a escrita antes de reconstruir. O laboratório não executa esse código.

Os exercícios perguntam por que o modelo compartilhado pode bastar, por que a consulta no mesmo banco não altera o pedido, o que a janela assíncrona significa, o que a duplicidade faz com o total, o que a regressão de versão deixa gravado e por que a tabela de eventos não reconstrói o histórico.

## Fora deste módulo

Não há Event Sourcing, nem garantia de entrega, ordem, idempotência ou conclusão exatamente uma vez. O ack do broker fica fora da transação da escrita. Outbox, Inbox e Saga continuam nos próprios laboratórios. A página de Event Sourcing permanece planejada.
