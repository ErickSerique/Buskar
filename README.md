# Buskar

Ferramenta web simples para gerar links curtos de afiliado da Shopee com dados do produto, tags (`Sub ID`) e histórico local de 7 dias no `localStorage` (sem banco de dados).

## Como funciona a privacidade das contas

- **Modo multiusuário no Vercel (recomendado):** você não precisa colocar `APP_ID` nem `SENHA` nas variáveis de ambiente do servidor. Cada pessoa que acessar o site clica no botão da engrenagem (**Vincular conta**) no topo, informa seu próprio `App ID` e `Chave Secreta`, valida na hora e salva apenas no `localStorage` do próprio navegador. O servidor Flask apenas assina e repassa a requisição por HTTPS sem armazenar credenciais.
- **Modo local:** rodando no seu computador (`127.0.0.1` / `localhost`), o app também lê o `.env` local automaticamente se você não quiser digitar as chaves no navegador.

## Rodar localmente (Windows)

```powershell
.\venv\Scripts\python.exe app.py
```

Acesse `http://127.0.0.1:5000`.

## Hospedar no Vercel gratuitamente

1. Suba o repositório para o GitHub (`.env` está no `.gitignore` e nunca vai para o repositório).
2. Importe o projeto no [Vercel](https://vercel.com/) — ele detecta `app.py` (Flask) e `requirements.txt` automaticamente.
3. Não é necessário configurar `APP_ID` ou `SENHA` no Vercel: basta abrir o link publicado e vincular a conta de cada pessoa pelo ícone da engrenagem.
