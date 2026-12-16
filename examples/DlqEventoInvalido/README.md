# DLQ para evento inválido

Console .NET que simula uma fila de entrada, um consumidor e uma DLQ em SQLite. Cada execução cria um banco temporário, processa três eventos fictícios de emissão de nota e imprime os destinos.

## Pré-requisitos

- [.NET SDK 10](https://dotnet.microsoft.com/download) ou superior

## Execução

```bash
dotnet restore
dotnet run -- normal
dotnet run -- contrato-incompativel
```

## Resultados esperados

**`normal`** — três linhas em `Concluidos` (`evt-001`, `evt-002`, `evt-003`), zero registros na `Dlq`, zero entradas pendentes.

**`contrato-incompativel`** — duas linhas em `Concluidos` (`evt-001`, `evt-003`), uma linha na `Dlq` (`evt-002`) com payload original e motivo `SchemaVersion não suportada`, zero entradas pendentes.

Executar o consumidor novamente com a fila vazia não altera os contadores.

## Limite didático

A transação no exemplo cobre o transporte local (SQLite). Com broker externo, defina quando confirmar a mensagem original e quando considerar o encaminhamento à DLQ concluído.