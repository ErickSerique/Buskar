# Buskar

Ferramenta simples para gerar links curtos de afiliado da Shopee com nome, imagem, preço e comissão estimada, salvando o histórico por 7 dias no `localStorage` do navegador (sem banco de dados).

## Como funciona

- **Backend leve (Flask):** mantém `APP_ID` e `SENHA` seguros no servidor, valida domínios da Shopee, assina requisições SHA256 para `https://open-api.affiliate.shopee.com.br/graphql`, gera o link curto (`generateShortLink`) e busca os dados do produto (`productOfferV2`).
- **Frontend responsivo (`localStorage`):** funciona bem no celular e no computador, com botão de colar, cópia em 1 toque, mensagem pronta para WhatsApp/grupos e histórico local de 7 dias.

## Rodar localmente (Windows)

1. Crie ou edite o arquivo `.env` a partir de `.env.example`:
   ```dotenv
   APP_ID=seu_app_id
   SENHA=sua_chave_secreta
   SHOPEE_API_URL=https://open-api.affiliate.shopee.com.br/graphql
   ACCESS_PIN=
   ```
2. Ative o ambiente virtual e inicie o servidor:
   ```powershell
   .\venv\Scripts\python.exe app.py
   ```
3. Acesse `http://127.0.0.1:5000`.

## Hospedagem gratuita na internet (sem banco de dados)

Como o histórico fica apenas no `localStorage` do navegador, você não precisa configurar banco de dados. Basta subir este repositório para o GitHub e publicar gratuitamente em:

### Opção 1: Vercel (Hobby gratuito)
1. Importe o repositório no [Vercel](https://vercel.com/).
2. Em **Environment Variables**, adicione:
   - `APP_ID`
   - `SENHA`
   - `SHOPEE_API_URL` (`https://open-api.affiliate.shopee.com.br/graphql`)
   - `ACCESS_PIN` *(recomendado quando estiver online: uma senha curta para só sua irmã usar)*
3. Faça o deploy (o Vercel detecta `app.py` com Flask automaticamente, sem precisar de `vercel.json`).

### Opção 2: Render (Free Web Service)
1. Crie um **Web Service** conectado ao repositório.
2. Build Command: `pip install -r requirements.txt`
3. Start Command: `gunicorn app:app`
4. Configure as mesmas variáveis de ambiente (`APP_ID`, `SENHA`, `SHOPEE_API_URL`, `ACCESS_PIN`).

## Segurança

- Nunca envie `.env` para o GitHub.
- Se uma chave secreta foi colada em chats antigos, rotacione-a no painel de Afiliados da Shopee antes de publicar online.
