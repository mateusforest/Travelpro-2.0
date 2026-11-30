# Integração Atenda → TravelPro

O Atenda envia uma conversa pronta para cotar e o TravelPro abre um atendimento na agência, com o cliente e o pedido preenchidos.

## Chave da agência

1. No TravelPro, o responsável pela agência abre **Mais → Conexões → Parceiros → Atenda** e clica em **Gerar chave**.
2. A chave aparece **uma única vez**. Copie e cole nas configurações da agência no Atenda.
3. **Gerar nova chave** desativa a anterior na hora. **Revogar** interrompe a integração até uma nova chave ser gerada.

A chave tem o formato `tp_atenda_<agência>_<segredo>`. O TravelPro guarda só o hash; quem perder a chave gera outra.

## Endereço

Produção: `https://www.usetravelpro.com/api/atenda/v1/`

Todas as chamadas levam o cabeçalho:

```
Authorization: Bearer tp_atenda_...
```

Limite: 60 chamadas por minuto por agência.

### Testar a chave

`GET /api/atenda/v1/ping`

```json
{"ok": true, "agency": "Nome da agência"}
```

### Abrir um atendimento

`POST /api/atenda/v1/attendances` com `Content-Type: application/json`

```json
{
  "externalId": "conversa-8231",
  "client": {"name": "Marina Souza", "phone": "+55 11 98888-7777", "email": "marina@example.com"},
  "destination": "Lisboa",
  "origin": "São Paulo",
  "start": "2027-05-01",
  "end": "2027-05-10",
  "travelers": 2,
  "request": "Casal, 10 dias, hotel boutique no centro.",
  "conversationUrl": "https://app.atenda.../conversas/8231"
}
```

| Campo | Obrigatório | Regra |
|---|---|---|
| `externalId` | sim | Id da conversa no Atenda, até 120 caracteres (`A-Z a-z 0-9 _ . : -`). Reenviar o mesmo id não cria outro atendimento. |
| `client.name` | sim | Até 120 caracteres. |
| `client.phone` | não | Só os dígitos são guardados. Com ou sem DDI, o mesmo número reaproveita o cliente existente. |
| `client.email` | não | Também reaproveita o cliente existente. |
| `destination`, `origin` | não | Até 200 caracteres. Sem destino, o atendimento fica "A definir". |
| `start`, `end` | não | `AAAA-MM-DD`. Sem as duas datas, o período fica pendente. |
| `travelers` | não | Inteiro de 1 a 100. Sem ele, a quantidade fica pendente. |
| `request` | não | Texto do pedido, até 4.000 caracteres. |
| `conversationUrl` | não | Link `https://` da conversa; vai para as observações do atendimento. |

Respostas:

- `201` atendimento criado; `200` o `externalId` já tinha sido recebido (devolve o mesmo atendimento).

```json
{"id": "…", "created": true, "clientId": "…", "status": "Novo pedido", "url": "https://www.usetravelpro.com/portal.html#viagem/…"}
```

- `401` chave ausente, inválida ou revogada.
- `409` a agência ainda não abriu o portal nenhuma vez, ou houve conflito ao salvar (repita a chamada).
- `415` faltou `Content-Type: application/json`. `413` corpo acima de 64 KB. `422` campo inválido (a mensagem diz qual). `429` limite por minuto.

O atendimento entra como **Novo pedido**, com o cliente marcado como origem "Atenda". Nada é enviado ao cliente e nenhuma cotação é feita automaticamente.

No portal, o pedido aparece:

- em **Hoje → Prioridades**, como "Novo do Atenda", até a agência agendar o primeiro contato;
- em **Atendimentos**, com a etiqueta Atenda e o filtro "Do Atenda";
- na ficha do atendimento, com a data de recebimento e o botão **Abrir conversa** quando o `conversationUrl` foi enviado.
