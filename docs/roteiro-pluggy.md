# Roteiro: primeiro contato real com a Pluggy

O Yield só lê seus dados (contas e transações). Não move dinheiro nem inicia pagamentos.

Tenha à mão o app de cada banco, para autorizar o compartilhamento.

## Passo a passo

Caminho do Pluggy Passport (o antigo Meu Pluggy), conferido em 28/12/2026 no guia oficial: https://passport.pluggy.ai/pt/api-guide. Não precisa de conta no dashboard da Pluggy, nem do conector MeuPluggy, nem da Demo.

1. **Conecte cada banco na Carteira:** https://passport.pluggy.ai/connections. Cada banco pede uma autorização própria. O uso grátis vai até 5 bancos por pessoa.
2. **Crie o acesso:** em https://passport.pluggy.ai/acesso-api, confirme o CPF e crie um time pessoal, se ele pedir; marque os bancos que o yield vai ler e clique em **Criar acesso**. O Client Secret só aparece uma vez.
3. No yield, abra **Configurações › Contas conectadas**, clique em **Conectar bancos** (o passo a passo do app repete estes passos), cole o Client ID e o Client Secret e clique em **Salvar no cofre**.
4. **Copie o itemId de cada banco:** na mesma página do Passport, em **Conexões na API**, embaixo de cada banco **Disponível na API** (um UUID, parecido com `3f1a2b3c-4d5e-6f70-8192-a3b4c5d69c02`). No yield, escreva um nome, cole o itemId e clique em **Adicionar**. Banco novo não é compartilhado sozinho: marque-o no Acesso via API antes.
5. Clique em **Testar conexão**: o yield confirma que a Pluggy aceitou as chaves. Se aparecer erro, veja a seção "Se algo estiver estranho".
6. Clique em **↻ Sincronizar agora**. O Yield também sincroniza sozinho todo dia às 6 h (horário de Brasília). Os bancos atualizam na Pluggy uma vez por dia, então o dado não é em tempo real.

### Validade das chaves

O Client Secret vale 180 dias. Os criados antes de 24/11/2026 vencem em 24/11/2027. Quando vencer, a sincronização avisa: gere outro no Acesso via API e troque em **Contas conectadas › Avançado › Trocar**. Fonte: https://docs.pluggy.ai/docs/authentication

### Quem conectou pelo caminho antigo (dashboard + conector MeuPluggy)

- Continua funcionando; não precisa refazer. Trocar para o Passport muda o itemId dos bancos, e os lançamentos podem entrar em dobro.
- Os itemIds do Passport só funcionam com as chaves do Passport: não misture com as do dashboard.
- A autorização do MeuPluggy vale um ano. Para renovar: https://dashboard.pluggy.ai › **Aplicações** › sua aplicação › **Demo** › conectar conta › **MeuPluggy**. Confira depois se o itemId continuou o mesmo. Fonte: https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use.md

## O que conferir depois da primeira sincronização

Abra **Últimos gastos › Lançamentos** e **Configurações › Contas conectadas**.

- **Contas certas:** cada banco aparece com as contas e cartões que você tem, sem conta sobrando nem em dobro.
- **Sinais:** compra no cartão é negativa; salário é positivo.
- **Fatura do cartão:** o pagamento da fatura na conta corrente não deve ser contado de novo como gasto (os gastos já estão nas compras do cartão). Confira que ele aparece como **Pagamento de fatura**. Se não aparecer, crie uma regra "sempre categorizar … como Pagamento de fatura" no próprio lançamento e mande para o Claude a descrição exata que o banco usou.
- **Aplicações:** dinheiro guardado em caixinha, CDB ou RDB deve aparecer como **Investimento**, não como gasto.
- **Conta em dobro:** se você também importou extrato (OFX/CSV) do mesmo banco, o aviso de "contada em dobro" deve aparecer no topo de Resumo e Lançamentos.
- **Pendentes:** lançamentos ainda não confirmados pelo banco aparecem marcados como pendentes.
- **Parcelas:** compras parceladas mostram n/total.
- **Sem duplicados:** sincronize uma segunda vez; a lista não deve crescer nem repetir lançamentos.

## Se algo estiver estranho

- Anote o que esperava e o que apareceu, e mande um print da tela onde viu o problema: **Configurações › Contas conectadas** (mensagem de erro, situação de cada banco), **Configurações › Contas conectadas** (conta repetida ou faltando) ou **Lançamentos** (sinal, duplicado, pendente).
- Conta em dobro (uma da Pluggy e outra de extrato): apague a repetida em **Configurações › Contas conectadas**. Os lançamentos dela também são apagados.
- "Client ID ou Client Secret inválidos": confira os dois onde você criou (Pluggy Passport ou dashboard) e use **Trocar**.
- Item não encontrado: o itemId está errado ou a conexão foi removida; tire o banco e adicione de novo.

## Limites conhecidos (da pesquisa)

Fonte: `docs/pesquisa-open-finance.md`, seções 1.3 a 1.5.

- O acesso pessoal grátis é cortesia da Pluggy: pode mudar sem aviso, sem SLA. Preços e FAQ: https://www.pluggy.ai/precos
- Só vale para os seus próprios dados: ler dados de outras pessoas ou usar comercialmente exige plano pago.
- Não confirmado: se os investimentos vêm pelo acesso do Passport como vinham pelo conector MeuPluggy.
- Os dados ficam armazenados na Pluggy, não só neste computador.
- A qualidade varia por banco: descrição de cartão truncada, parcelas e categorias.
- A chave guardada no app lê todos os seus dados financeiros; nunca a compartilhe nem a coloque em arquivo. Autenticação: https://docs.pluggy.ai/docs/authentication
