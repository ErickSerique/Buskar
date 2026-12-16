# Buskar --- visão, requisitos e histórico técnico

**Data de consolidação:** 15/12/2026\
**Finalidade:** preservar o contexto do projeto para continuidade posterior.

> Este documento separa fatos relatados, tentativas realizadas e
> hipóteses ainda não comprovadas. O HAR mencionado no histórico não
> está disponível para inspeção nesta sessão; portanto, nenhuma
> conclusão sobre seu conteúdo é afirmada.

## 1. Resumo executivo

**Buskar** é um aplicativo local criado para substituir, se tecnicamente
viável, o uso de uma plataforma externa chamada **Busqui** (também
grafada "Busque" em mensagens), que a irmã do desenvolvedor utiliza
mediante mensalidade. O objetivo é colar um link comum de produto da
Shopee e obter os dados do produto e um link de afiliado rastreável,
preferencialmente encurtado.

A irmã possui um código/identificação de afiliado e já havia fornecido
credenciais para iniciar a configuração. Porém, ao longo das conversas,
não ficou comprovado que a conta tenha acesso habilitado à Open API de
Afiliados nem que as operações GraphQL tentadas existam com os nomes e
schemas usados.

O objetivo imediato é uma ferramenta funcional para esse fluxo de
trabalho, não necessariamente um produto público ou uma cópia do Busqui.

## 2. Proposta e fluxo desejado

1.  A pessoa cola a URL de um produto da Shopee.
2.  O backend valida a URL.
3.  O sistema obtém os dados reais do produto por uma fonte
    oficial/permitida.
4.  O sistema gera um link de afiliado usando a conta autorizada.
5.  Se houver operação disponível, converte o link de afiliado em um
    link curto.
6.  A interface apresenta os dados e permite copiar o link.
7.  O resultado é salvo no histórico local por sete dias.

### Resultado desejado

-   Nome/título do produto.
-   Preço atual.
-   Preço anterior/de referência, quando disponível.
-   Imagem principal.
-   Link original do produto.
-   Link de afiliado.
-   Link curto, se a operação de encurtamento estiver disponível.
-   Data/hora da consulta.

**Importante:** o preço pode variar conforme cor, tamanho, modelo ou
outra variação. A página pode mostrar uma faixa de preços e o produto
selecionado pode ter outro valor. É necessário identificar a semântica
dos campos retornados pela fonte; não presumir que `price` seja sempre o
menor preço ou que `price_before_discount` represente o preço máximo.

## 3. Contexto e exemplos de teste

A irmã do desenvolvedor usava o Busqui, serviço externo pago que
aparentemente recebe uma URL comum da Shopee e retorna um link curto de
afiliado. O Buskar pretende substituir esse fluxo, sem depender da
mensalidade.

Link original informado para teste:

`https://shopee.com.br/Kit-5un.-Areia-Sanit%C3%A1ria-Higi%C3%AAnica-Para-Gatos-Anti-Odor-Gat%C3%ADssimo-20kg-Total-i.1446950892.23593980416?extraParams=%7B%22display_model_id%22%3A209607312559%2C%22model_selection_logic%22%3A3%7D`

Link curto retornado pelo Busqui para esse produto:

`https://s.shopee.com.br/8KkiqP77TA`

Esse exemplo é um caso de teste/regressão. Ele não revela, sozinho, qual
endpoint ou payload o Busqui utilizou.

Outro link testado:

`https://shopee.com.br/2-LEG-SUPLEX-LISA-zero-transpar%C3%AAncia-i.430046270.20498755894`

Em um teste de preço, foi relatado que uma calça aparecia por
aproximadamente **R\$ 38,99 em promoção** e **R\$ 69,90 como preço
anterior/de referência**, enquanto o aplicativo apresentava valores de
demonstração (R\$ 20 e R\$ 30). Esses valores de demonstração não devem
permanecer na entrega.

## 4. Campos recomendados

  -----------------------------------------------------------------------
  Campo                               Finalidade
  ----------------------------------- -----------------------------------
  `name`                              Nome real do produto

  `price` ou `current_price`          Preço atual

  `price_before_discount` ou          Preço anterior, se fornecido
  `original_price`                    

  `image` ou `image_url`              URL da imagem principal

  `product_url`                       URL original submetida

  `affiliate_link`                    Link de afiliado real

  `short_link`                        Link curto, se gerado com sucesso

  `created_at`                        Data/hora da consulta

  `sub_id`                            Rastreamento opcional, apenas se
                                      documentado e suportado
  -----------------------------------------------------------------------

Não criar um link de afiliado concatenando manualmente `APP_ID`,
`aff_id`, `RONRON001` ou qualquer outro texto. A atribuição deve ser
feita pela operação oficial/permitida. O identificador da aplicação e o
identificador de afiliado não devem ser considerados equivalentes sem
confirmação da documentação.

## 5. Integração Shopee: tentativas e limites conhecidos

### 5.1 Endpoint GraphQL tentado

Foi usado:

`https://open-api.affiliate.shopee.com.br/graphql`

As variáveis de ambiente usadas no código foram:

``` dotenv
APP_ID=...
SENHA=...
SHOPEE_API_URL=https://open-api.affiliate.shopee.com.br/graphql
```

O desenvolvedor pediu para manter os nomes `APP_ID` e `SENHA`, pois eram
os nomes usados no outro aplicativo. Os valores reais não devem ser
repetidos neste documento.

### 5.2 Assinatura tentada

O código tentou gerar a assinatura assim:

``` python
raw = f"{APP_ID}{timestamp}{SENHA}"
signature = hashlib.sha256(raw.encode()).hexdigest()
```

E enviá-la no cabeçalho:

``` text
Authorization: SHA256 Credential=<APP_ID>, Signature=<HASH>, Timestamp=<TIMESTAMP>
```

Essa implementação **não foi validada com sucesso**. Em 05/03/2026, a
Shopee retornou:

`error [10020]: Invalid Signature`

Não assumir que a fórmula, ordem dos componentes, encoding, timestamp,
segredo ou cabeçalho estejam corretos. É necessário seguir a
documentação específica da Open API de Afiliados e confirmar que as
credenciais pertencem a essa API.

### 5.3 Operações GraphQL sugeridas anteriormente

Foram propostas consultas/mutations chamadas:

-   `getProductDetail`;
-   `generateDeepLink`;
-   `generateShortLink`.

Também foram propostos campos como `name`, `price`,
`price_before_discount`, `image_url`, `deepLink` e `shortLink`.

**Esses nomes e schemas não foram comprovados com documentação oficial
disponível.** Uma resposta anterior sugeriu esses nomes, mas não se deve
tratá-los como fatos. Verificar na documentação atual: - nome exato da
operação; - argumentos e tipos; - campos retornados; - permissões
necessárias; - formato da assinatura; - se a consulta aceita URL de
produto; - se há operação para gerar deep link e encurtar.

### 5.4 Documentação de pedidos

Foi consultada a página:

https://open.shopee.com/documents/v2/v2.order.get_order_detail?module=94&type=1

Ela descreve `order.get_order_detail`, operação relacionada a detalhes
de pedidos. O campo `sign` dessa página pertence ao mecanismo de
autenticação daquele módulo. **Não comprova** que seja a assinatura
correta para a API GraphQL de afiliados, nem que a API de pedidos gere
links de afiliado ou consulte qualquer produto da Shopee.

Não confundir API de pedidos, API de vendedor e Open API de Afiliados.

### 5.5 Elegibilidade da conta

É necessário confirmar no painel oficial se a conta da irmã: - está
ativa/aprovada no programa de afiliados; - tem acesso à Open API de
Afiliados; - pode criar/usar App ID e chave secreta para essa API; -
possui permissão para as operações necessárias; - está sujeita a
restrições regionais ou de uso.

Uma conta de loja/vendedor comum não prova, por si só, que exista acesso
à API de afiliados.

## 6. Investigação do Busqui e HAR

Foi sugerido usar o DevTools do navegador para observar o que acontece
quando o Busqui gera um link:

1.  autenticar-se normalmente no Busqui;
2.  abrir DevTools;
3.  acessar Network;
4.  filtrar Fetch/XHR;
5.  gerar um link pela interface do Busqui;
6.  observar as requisições que aparecem no momento da ação;
7.  exportar o HAR.

O desenvolvedor relatou que não identificou inicialmente uma requisição
evidente e exportou um HAR logo após gerar o link. Houve suspeita de que
a captura não tivesse incluído a chamada relevante, e ficou planejado
repetir o procedimento.

**O conteúdo do HAR não está disponível para inspeção nesta sessão.**
Não é possível afirmar que ele contém o endpoint de geração nem concluir
qual requisição é usada.

Se o HAR for compartilhado para análise: - remover cookies, tokens,
cabeçalhos `Authorization`, dados pessoais e identificadores de
sessão; - nunca compartilhar ou reutilizar sessão autenticada do
Busqui; - não copiar chamadas privadas ou contornar controles do
serviço; - usar a captura para entender o fluxo e verificar se existe
uma interface pública/documentada; - lembrar que endpoints internos
podem mudar e podem não ter autorização para uso externo.

O objetivo é descobrir uma integração legítima e estável, não clonar a
sessão ou o backend privado do Busqui.

## 7. Stack e estrutura do aplicativo

Stack inicial: - Python; - Flask; - HTML/CSS; - JavaScript; -
`requests`; - `python-dotenv`; - `hashlib` e `time`; - `localStorage` no
navegador.

Desenvolvimento local no Windows, com ambiente virtual `venv`.

Estrutura aproximada:

``` text
buskar/
├── app.py
├── .env
├── .gitignore
├── requirements.txt
├── templates/
│   └── index.html
├── static/
│   ├── script.js
│   └── style.css
└── venv/
```

A estrutura pode ter mudado; recuperar os arquivos locais mais recentes
antes de editar.

### Rotas

A versão mais recente de `app.py` apresentada tinha: - `GET /`:
renderiza `index.html`; - `POST /generate`: recebe JSON no formato
`{ "url": "..." }`, tenta consultar produto, gerar deep link e encurtar.

O JavaScript correspondente apontava para:

``` javascript
const BACKEND_URL = "http://127.0.0.1:5000/generate";
```

Versões antigas apontavam para `/api/link`, causando incompatibilidade
quando a rota do frontend não correspondia à rota Flask.

### Contrato JSON esperado pela interface

Exemplo de contrato interno (não é uma resposta real da Shopee):

``` json
{
  "name": "Nome real do produto",
  "price": 38.99,
  "price_before_discount": 69.90,
  "image": "https://exemplo/imagem.jpg",
  "product_url": "https://shopee.com.br/...",
  "affiliate_link": "https://...",
  "short_link": "https://s.shopee.com.br/..."
}
```

Backend e frontend devem usar os mesmos nomes de campos. Se algum campo
não estiver disponível, retornar `null`/estado indisponível, sem
inventar valores.

## 8. Histórico local

O JavaScript inicial implementou: - chave `shopee_history` em
`localStorage`; - expiração de 7 dias; - `saveToHistory`; -
`removeExpiredItems`; - `renderHistory`; - `showResult`; - `fetch` POST
para o Flask; - cópia do link de afiliado.

O registro deve incluir nome, preço atual, preço anterior, imagem, URL
original, link de afiliado e data/hora. O histórico em `localStorage`
fica no navegador e perfil local; não é sincronizado entre dispositivos.

Guardar a URL da imagem é diferente de armazenar o arquivo de imagem. Se
for necessário preservar a imagem independentemente da URL remota, será
preciso armazenamento próprio e avaliação das permissões aplicáveis.

Remover qualquer fallback fictício, especialmente o que exibia "Carta
Pokémon - Exemplo", preços R\$ 30/R\$ 20 e link `?aff_id=RONRON001`. Em
caso de erro real, informar o erro; não simular sucesso.

Na renderização do histórico, preferir criar elementos DOM e preencher
texto via `textContent`, em vez de interpolar dados externos diretamente
em `innerHTML`.

## 9. Problemas encontrados

  ------------------------------------------------------------------------------------
  Período                 Erro/sintoma                         Interpretação
  ----------------------- ------------------------------------ -----------------------
  Dez/2025                `Invalid URL 'None'`                 A variável
                                                               `SHOPEE_API_URL` não
                                                               estava carregada ou
                                                               estava ausente.
                                                               Verificar nome, caminho
                                                               e conteúdo do `.env`.

  Dez/2025                Flask: `generate` não retornou       O corpo da função
                          resposta                             estava comentado, então
                                                               a rota terminava sem
                                                               `return`.

  Dez/2025                Popup com `data`                     Provável acesso a chave
                                                               ausente (`KeyError`) ou
                                                               tratamento incompleto
                                                               da resposta. Era
                                                               necessário inspecionar
                                                               o JSON real retornado.

  Dez/2025                Nome/preços/imagem errados           Havia placeholders e/ou
                                                               campos GraphQL não
                                                               confirmados.

  Dez/2025                Link não encurtado ou com            O frontend continha
                          `RONRON001`                          fallback
                                                               manual/fictício, que
                                                               não comprova
                                                               rastreamento de
                                                               afiliado.

  Mar/2026                `error [10020]: Invalid Signature`   A autenticação usada
                                                               não foi aceita pela
                                                               API. A causa exata não
                                                               foi comprovada.

  Mar/2026                HTTP 405 em teste de URL             Método não permitido
                                                               naquele endereço; não
                                                               prova que o endpoint
                                                               seja API de geração.

  Mar/2026                HTTP 200 com HTML de SPA             A página retornou o
                                                               shell de uma aplicação
                                                               web, não
                                                               necessariamente dados
                                                               de API.

  Mar/2026                Página de erro e uma entrada         A captura ainda não
                          Fetch/XHR                            identificou
                                                               conclusivamente a
                                                               chamada responsável
                                                               pela geração.
  ------------------------------------------------------------------------------------

### Depuração adequada

Para cada requisição, registrar sem segredos: - endpoint e método; -
status HTTP; - resposta JSON; - campo `errors` do GraphQL; -
presença/ausência de `data`; - operação solicitada.

Nunca registrar a chave secreta, cabeçalho `Authorization` completo,
cookies ou tokens. Implementar timeout, tratar resposta não JSON,
validar `errors`, `data` e objetos nulos. O navegador deve receber uma
mensagem clara, não stack trace ou credenciais.

## 10. Arquitetura recomendada

### Backend Flask

-   validar a URL e o payload;
-   manter credenciais no servidor;
-   autenticar conforme documentação confirmada;
-   consultar dados do produto por fonte permitida;
-   gerar link de afiliado;
-   encurtar o link, se houver operação suportada;
-   normalizar a resposta;
-   tratar erros e registrar logs seguros.

### Frontend

-   receber e validar a URL;
-   exibir carregamento;
-   apresentar nome, preços, imagem e links;
-   permitir copiar o link final;
-   manter histórico de sete dias;
-   mostrar falhas reais sem mocks.

### Persistência

Para a primeira versão, `localStorage` é suficiente se o histórico só
precisar existir no mesmo navegador. Banco de dados só é necessário se
houver requisito de sincronização, múltiplos usuários ou múltiplos
dispositivos.

## 11. Segurança

-   Não versionar `.env`.
-   Incluir `.env` no `.gitignore`.
-   Manter `.env.example` sem valores reais.
-   Não colocar segredos no JavaScript/frontend.
-   Validar domínio e formato da URL para evitar requisições arbitrárias
    do backend.
-   Não expor stack traces ou cabeçalhos sensíveis ao usuário.
-   Não reutilizar cookies ou tokens do Busqui.
-   Uma chave secreta foi compartilhada em conversa anterior; por
    precaução, considerá-la exposta e rotacioná-la no painel oficial,
    caso ainda esteja ativa.

Exemplo de `.env.example`:

``` dotenv
APP_ID=
SENHA=
SHOPEE_API_URL=https://open-api.affiliate.shopee.com.br/graphql
```

Preservar esses nomes se forem os nomes corretos para a integração
autorizada. Confirmar a nomenclatura com a documentação oficial.

## 12. Plano de continuidade

### Etapa 1 --- Confirmar acesso e documentação

-   Confirmar acesso à Open API de Afiliados para a conta da irmã.
-   Confirmar App ID e chave secreta correspondentes.
-   Identificar a documentação específica da API de afiliados.
-   Confirmar o mecanismo de assinatura completo.
-   Confirmar as operações e schemas reais para produto, deep link e
    short link.

### Etapa 2 --- Fazer um teste mínimo de autenticação

Executar uma única chamada documentada e obter uma resposta válida. Não
implementar todo o fluxo antes de validar a autenticação.

### Etapa 3 --- Testar operações isoladamente

1.  autenticação;
2.  geração de link de afiliado;
3.  encurtamento do link gerado;
4.  consulta de produto, se disponível.

Guardar exemplos de requisição/resposta sem credenciais.

### Etapa 4 --- Decidir a fonte dos dados do produto

Se a API de afiliados não oferecer consulta por URL, investigar uma
fonte oficial/documentada alternativa. A API de pedidos não deve ser
presumida como substituta de uma API de catálogo. Se não houver fonte
permitida para preço/nome/imagem, reduzir explicitamente o escopo
inicial ou deixar esses campos indisponíveis.

Evitar scraping frágil como primeira escolha: páginas podem depender de
JavaScript, variar por região/variação e mudar sem aviso.

### Etapa 5 --- Integrar backend e frontend

-   separar cliente Shopee das rotas Flask;
-   implementar operações apenas depois de confirmar seus schemas;
-   padronizar o JSON;
-   remover mocks;
-   corrigir a rota consumida pelo frontend;
-   tratar erros por etapa.

### Etapa 6 --- Testes de aceitação

Testar: - o produto de areia sanitária do exemplo; - produto simples sem
variações; - produto com várias variações; - produto em promoção; - URL
inválida ou domínio não permitido.

Conferir nome, preço, semântica do preço anterior, imagem, destino do
link, atribuição de afiliado, encurtamento e histórico.

### Etapa 7 --- Entrega

-   documentar instalação/configuração;
-   fornecer `.env.example`, nunca o `.env` real;
-   fixar dependências em `requirements.txt`;
-   remover mocks e logs sensíveis;
-   testar em ambiente limpo;
-   documentar limitações e requisitos de acesso da conta.

## 13. Pendências objetivas

1.  A conta da irmã tem acesso habilitado à Open API de Afiliados?
2.  A credencial secreta foi rotacionada após ter sido compartilhada?
3.  Qual é a fórmula exata de assinatura para o endpoint GraphQL de
    afiliados?
4.  Qual é o nome e schema oficial da mutation de geração de link?
5.  Existe operação oficial de encurtamento e qual entrada ela aceita?
6.  Existe operação oficial de consulta de produto por URL? Quais campos
    retorna?
7.  O HAR do Busqui pode ser recuperado e compartilhado sanitizado, caso
    ainda seja necessário?
8.  Quais são os arquivos locais mais recentes do projeto?
9.  Para a primeira entrega, gerar link é indispensável e os dados do
    produto podem ser uma etapa posterior se a API não os fornecer?

## 14. Instrução para a próxima IA

Comece pelas pendências da seção 13. Não reescreva todo o projeto antes
de confirmar autenticação e geração de um link real.

O principal bloqueio histórico não foi Flask ou `localStorage`: foi a
ausência de confirmação de que credenciais, assinatura e operações
GraphQL correspondiam à API de afiliados habilitada para a conta.

**Primeira meta técnica verificável:** com documentação e credenciais
confirmadas, gerar um único link de afiliado real para um produto de
teste. Depois, validar encurtamento e consulta de dados do produto
separadamente.
