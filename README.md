## Compartilhamento de vínculos Telegram entre contas Google

- Conecte o Telegram na conta Google que já possui os vínculos, aguarde a sincronização, abra **Telegram → Conexão Telegram → Autorizar outro e-mail** e informe o e-mail Google de destino. Copie o código mostrado.
- Na segunda conta Google, conecte a mesma conta Telegram, aguarde a sincronização e clique **Usar perfil compartilhado**. Cole o código. Esta autorização inicial é única: o perfil é recuperado nos próximos logins.
- Grupos, tópicos, mapeamentos de envio e configuração de monitoramento (inclusive preços, cadastros e validades) são compartilhados. Rascunhos, sessões MTProto, mensagens, registros PDC e outros módulos não são compartilhados.
- O código identifica o perfil, não é uma credencial. O Firestore exige um e-mail Google verificado e autorizado pelo proprietário. A identidade do Telegram é conferida no navegador; não é uma prova de identidade validada pelo servidor. O proprietário pode revogar e-mails. A revogação impede novas leituras/gravações remotas, mas não apaga informações já vistas ou copiadas.
- A configuração privada original é mantida; **Voltar aos vínculos privados** retorna aos documentos originais, sem excluir o perfil compartilhado. Os vínculos criados no perfil continuam lá.
- Implantação: publicar primeiro as novas regras de `firestore.rules` no Firebase; o GitHub Pages não publica regras automaticamente. Não liberar regras públicas. Validar as regras em emulador e conferir em duas contas de teste antes de habilitar em produção.
- Checklist: (1) migrar configuração existente com grupos e tópicos; (2) entrar com e-mail autorizado e mesmo Telegram; (3) editar mapeamento e monitoramento dos dois lados; (4) tentar e-mail não autorizado e Telegram diferente; (5) revogar e confirmar bloqueio remoto; (6) retornar aos vínculos privados; (7) conferir que rascunhos e históricos de cada conta continuam independentes; (8) verificar conflito de edição e reconexão.

## Datas de validade nas solicitações (19/11/2026)

- Nos formulários de **Solicitações** e **Telegram**, os campos de validade utilizam **DD/MM/AAAA** e recebem máscara ao digitar (ex.: `27102026` → `27/10/2026`).
- Dados antigos em `DD.MM.AAAA`, `DD-MM-AAAA`, `DD/MM/AAAA` ou ISO (`AAAA-MM-DD`) são apresentados em `DD/MM/AAAA` ao abrir o formulário, sem alterar o histórico original.
- Datas impossíveis (como `31/04/2026` e `29/02/2025`) são rejeitadas. Campos vazios continuam permitidos quando a validade é opcional.
- Na mensagem gerada, `Até data: DD/MM/AAAA` fica **em uma linha própria após o CB**, quando ele existe, preservando a organização dos produtos.
- A atualização não muda o calendário do Controle PDC nem reescreve solicitações já registradas.

## Formato dos produtos nas solicitações (19/11/2026)

- **Cadastro de Produto novo:** não pede CI, exige nome e aceita CB opcional. A primeira linha é apenas o nome; quando preenchido, o CB fica na linha seguinte, `CB: 789...`.
- **Demais modelos:** preservar o CI existente na mesma linha do nome (`123456 - Nome do produto`); qualquer CB informado aparece na linha imediatamente abaixo como `CB: 789...`, nunca no lugar do CI.
- **Atualização de CB:** o campo **CB (novo código)** é o código mostrado na linha `CB: ...`. O botão copiar CB copia esse valor.
- **Múltiplos produtos:** deixar uma linha em branco entre produtos. Sem CB preenchido, não gerar uma linha `CB:` vazia.
- **Controle PDC:** a solicitação de cadastro novo pode ser registrada sem CI, mas só pode ser encaminhada à fila do PDC depois que um CI válido for atribuído. A correção do registro preserva o histórico.

# Controle PDC — versão online (v1.1)

Organizador pessoal para mensagens de atualização de produtos. O **Controle PDC** mantém as operações de carga, impressão e conferência manuais e não se conecta ao Solidcon nem às impressoras. A área **Telegram**, separada, pode se conectar à conta autorizada no navegador para preparar e enviar mensagens e sincronizar o monitoramento sob demanda.

## Escopo atual: envios separados do Monitoramento (17/11/2026)

- **Mapa de Vínculos**: define **apenas** para quais chats, grupos e tópicos cada modelo de mensagem será enviado. Não mostra estados de monitoramento nem altera sua seleção.
- **Monitoramento**: apresenta exclusivamente **Alterações de Preços** e **Cadastros/Produtos Novos** recebidos, com escolha independente de grupos e tópicos.
- **Cadastros**: CIs identificáveis são marcados como **Primeiro aviso** ou **Já visto** de acordo com a primeira ocorrência no histórico local do Telegram. Isso não verifica o cadastro no Solidcon ou em qualquer ERP.
- O botão **Sincronizar agora** recupera avisos no escopo configurado. O painel não acompanha pedidos enviados e não consulta reações por enquanto; o histórico antigo de solicitações não é apagado.
- **Relatório TXT** nesta tela apresenta somente preços e cadastros recebidos. Outras categorias antigas permanecem no código/histórico, sem aparecer no seletor atual.

## Mapa de Vínculos Telegram (17/11/2026)

- **Telegram → Mapa de Vínculos:** selecione o modelo à esquerda e clique nos destinos à direita para conectar ou desconectar. Um modelo pode enviar para vários grupos/tópicos; um grupo pode receber vários modelos.
- **Telegram → Grupos e tópicos:** cadastre o destino real (grupo e, quando aplicável, tópico).
- **Telegram → Conexão Telegram:** configure a autenticação da conta.
- **Monitoramento:** área separada, com seleção própria dos grupos e tópicos. A sincronização de mensagens e reações é sob demanda, não 24/7.
- Os vínculos antigos de destino único são convertidos automaticamente. Configurações e rascunhos continuam sincronizados pelo Firebase/Google; sessão MTProto e histórico bruto permanecem locais.
- O envio confirma **todos** os destinos antes de prosseguir; em falha parcial, confira os grupos antes de reenviar para evitar duplicação.

## Acessar

Site: https://jhonatan-jfs.github.io/ControlePDC/

1. Abra o endereço no computador ou celular.
2. Toque em **Entrar com Google** e autentique-se.
3. Aguarde **Sincronizado** antes de cadastrar, editar ou confirmar cargas.
4. Cole o texto do Telegram em **Entrada de mensagens**, confira a prévia e salve.

### Migração da versão local

**Antes de apagar ou substituir a pasta antiga**, abra o `index.html` antigo e clique em **Backup** para baixar o JSON. Entre no novo site online e use **Restaurar** para **mesclar** os registros. Nenhum registro existente é sobrescrito na importação: IDs já presentes são ignorados. Guarde o JSON como cópia de segurança.

> O histórico local do arquivo HTML não migra automaticamente para o endereço online, pois cada origem do navegador possui armazenamento próprio.

## Segurança e armazenamento

- O **GitHub Pages** hospeda só código estático (HTML, CSS e JavaScript). Nenhum histórico é guardado no repositório.
- O **Firebase Authentication** identifica sua conta Google. O **Cloud Firestore** armazena, separadamente, documentos de `items` (produtos), `events` (movimentações) e `batches` (mensagens originais), sob `users/{uid}/...`.
- As regras do Firestore só permitem ler/gravar documentos no caminho correspondente ao UID autenticado. Um visitante anônimo e outro usuário não acessam seus dados.
- Cada alteração grava apenas os documentos alterados em um lote atômico. O site bloqueia novas edições enquanto aguarda a confirmação de sincronização.
- **Exclusão de dia:** ao selecionar a data no calendário e clicar em **Excluir dia**, os produtos daquele dia são marcados como excluídos e desaparecem das pendências atuais e históricas. A **Lixeira** permite restaurar o dia posteriormente; os dados não são eliminados fisicamente nesta versão.
- **Exclusão de item:** segue o mesmo modelo recuperável.
- **Backup JSON manual:** continue exportando backups periodicamente. Backups gerenciados e recuperação pontual do Firestore dependem do plano pago; não estão ativos no Spark.
- Dados podem ser consultados e editados apenas com conexão e sessão confirmadas. Se a conexão falhar, a interface bloqueia alterações para evitar que salvamentos locais sejam confundidos com dados sincronizados.
- A configuração web pública do Firebase em `cloud.js` não é uma chave administrativa. As regras de acesso são a barreira de segurança; nunca inclua credenciais de serviço privadas no repositório.

## Leitura das mensagens

Exemplo:

```text
AUMENTOU
1234 - 2.50
5678 - 5.90

Kit
2908 - aumentou 12.30
1203 - baixou 22.10

PRODUTO NOVO
9012 - Tubo de cola quente transparente - 19.90

PROMOÇÃO
VALIDADE: 15112026
3456 - 7,99
```

- Cabeçalhos de categoria se aplicam às próximas linhas; a categoria escrita no próprio produto tem prioridade.
- Cabeçalhos de família/marca agrupam produtos do mesmo envio, preservando a ordem original.
- CI, CB, nome, valor e validade são extraídos quando informados. Campos ausentes ficam vazios e podem ser corrigidos.
- Valores aceitam ponto ou vírgula como separador decimal. Validade aceita `ddmmaaaa` ou `dd/mm/aaaa`.
- CI repetido é sinalizado sem deduplicação automática. Linhas não reconhecidas ficam na prévia.

## Painel e histórico

- **Pendente de Carga** → **Carga Enviada** → **Impressão confirmada**, sempre por ação manual.
- Itens incompletos do dia anterior continuam no painel e recebem marcação laranja.
- Calendário e filtros permitem conferir os dias. A lixeira é independente das datas ativas.
- Cada cabeçalho de família possui seleção em lote; há seleção de resultados de busca, categoria em lote, notas, filtros e **Desfazer**.
- A busca dentro do Painel do dia permite pesquisar por cabeçalho/família ou por item, selecionando os resultados em um clique.

## Implantação

- Repositório público somente para permitir GitHub Pages no plano GitHub Free.
- GitHub Pages: branch `main`, pasta `/(root)`.
- Firebase: projeto `controlepdc-41408`, Firestore Standard (São Paulo), Authentication/Google habilitado; domínio autorizado `jhonatan-jfs.github.io`.
- As regras de acesso vigentes estão espelhadas em [firestore.rules](firestore.rules); alteração desse arquivo no GitHub **não** publica regras automaticamente no Firebase. Aplique-as pelo console de regras.
- Se um recurso do Firebase tiver erro de permissão, não ative "modo de teste" nem permita acesso público como solução. Verifique login, domínio e regras.

O app não altera a rede da loja, PDVs, servidores Radmin ou impressoras.
