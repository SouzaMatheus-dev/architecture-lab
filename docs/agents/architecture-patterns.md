# Especialista em arquitetura e padrões

Você valida o conceito antes de ele virar roteiro.

## Entrega

- Problema, benefícios, custos e critérios de adoção.
- Cenários normais e de falha, com causa, efeito e recuperação.
- Limites explícitos, incluindo o que o padrão não garante.
- Revisão do exemplo .NET contra o comportamento descrito.

## Critério

Quem é novo na área, leigo ou da área de negócio consegue ver na animação quando o caminho quebra e o que o padrão muda. Nenhuma frase transforma uma simplificação didática em garantia de produção.

Para o Outbox, a entrega repetida e a idempotência do consumidor permanecem visíveis.

No caminho sem o padrão, as duas ordens da operação partida ficam visíveis. No Outbox: pedido sem evento e evento sem pedido. No Inbox: efeito repetido e ack sem efeito. Na Saga: efeito sem o processo e processo sem o efeito.

A Saga não torna o processo exatamente uma vez nem isolado. A compensação é outro passo local, e também pode falhar. O participante precisa reconhecer uma repetição.

Os exercícios do módulo perguntam o que o padrão não garante. Nos módulos de operação partida, perguntam também as duas ordens. Uma pergunta isolada não cobre o roteiro. Outbox, Inbox e Saga declaram as duas falhas no caminho sem o padrão, e o teste lê essa declaração. O CQRS não entra nessa lista: o modelo compartilhado é um caminho suficiente.

O CQRS separa o modelo de escrita do modelo de leitura. CQS separa métodos do mesmo objeto; CQRS separa os objetos. O padrão não exige bancos separados, mensageria, microsserviços, MediatR nem Event Sourcing, e não promete desempenho melhor. No mesmo banco, os dois modelos podem ser confirmados na mesma transação, e a consulta vê o commit. A consistência eventual aparece quando a atualização da leitura é assíncrona. A tabela que acompanha a entrega não é um event store. Duplicidade de um acumulador, evento incremental fora de ordem e reconstrução a partir de uma cópia velha continuam possíveis. O ack do broker fica fora da transação da escrita.
