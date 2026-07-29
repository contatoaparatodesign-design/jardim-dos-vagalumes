# Lares Iluminados

Site que mostra os Pontos de Luz das luminárias num mapa-múndi noturno. Cada
Ponto de Luz é um brilho âmbar; quando vários ficam próximos e você dá zoom
out, eles se fundem num brilho maior com a contagem total dentro.

Não tem backend nem build — é HTML/CSS/JS puro. Os dados ficam salvos no
**localStorage do navegador** (ou seja: só existem naquele navegador/computador).

## Onde ficam os dados

No **Firebase Firestore** — um banco compartilhado. O que você cadastra aparece
pra todos os visitantes, em qualquer dispositivo, na hora. Quem estiver com a
página aberta vê o Ponto de Luz novo acender sem recarregar.

Leitura liberada pra todo mundo; escrita só pra você, autenticado. Isso é
garantido pelas regras do arquivo `firestore-rules.txt`, que rodam no servidor
do Google — não é proteção cosmética no navegador.

## Antes de usar

1. Cole a configuração do seu projeto Firebase em **`firebase-config.js`**.
   É o único arquivo que você edita.
2. Cole o conteúdo de **`firestore-rules.txt`** no console do Firebase, em
   Firestore Database → Regras → Publicar.
3. No console do Firebase, em Authentication, ative **E-mail/senha** e crie um
   usuário. Esse e-mail e senha são seu login de admin.

Mantenha o projeto no plano **Spark** (gratuito). Ele não pede cartão e, ao
bater a cota diária, bloqueia em vez de cobrar. Não faça upgrade pro Blaze.

## Como rodar localmente

Dois cliques no `admin.html` funcionam. Se preferir servidor:

```bash
python3 -m http.server 8000
# depois abra http://localhost:8000/admin.html
```

## Como usar

1. **Cadastrar os Pontos de Luz primeiro** — clique em "Entrar como admin",
   digite a senha, depois em "Pontos de Luz" → "+ Novo Ponto de Luz". Preencha
   nome, imagem e descrição (opcional).
   - Para usar uma imagem do Google Drive: compartilhe o arquivo como
     "Qualquer pessoa com o link pode visualizar" e cole o link normal de
     compartilhamento — o site converte automaticamente para um link direto
     de imagem.
2. **Registrar um Ponto de Luz** — clique no botão "+" (canto inferior direito).
   Escolha o Ponto de Luz, a data, e o lar:
   - **Buscar endereço**: digite uma cidade/endereço e clique em "Buscar"
     (usa o serviço gratuito Nominatim/OpenStreetMap).
   - **Clicar no mapa**: clique direto no mini-mapa para posicionar o pino
     manualmente. Você pode arrastar o marcador pra ajustar.
3. **Ver os Pontos de Luz** — qualquer visitante (sem login) já vê o mapa e pode
   clicar nos carimbos para ver os detalhes. Só quem está logado como admin
   vê o botão "+" e o botão de excluir dentro do popup.
4. **Exemplos** — se o mapa estiver vazio, aparece um botão "Carregar
   exemplos" pra você ver o clustering funcionando com dados fictícios.

## Deploy

Hospedagem no **GitHub Pages**: repositório público, Settings → Pages → branch
`main`, pasta raiz. O endereço fica
`https://SEU-USUARIO.github.io/NOME-DO-REPO/` e o admin em `.../admin.html`.
Domínio próprio com HTTPS é gratuito.

Suba a pasta inteira, incluindo `vendor/` e `img/`.

## Estrutura dos arquivos

```
jardim-dos-vagalumes/
├── index.html            → mapa público
├── admin.html            → mapa + cadastro (login)
├── style.css             → tema visual (luz quente sobre mapa noturno)
├── app.js                → toda a lógica (mapa, login, catálogo, lares)
├── firebase-config.js    → SUAS chaves do Firebase (único arquivo a editar)
├── firestore-rules.txt   → regras pra colar no console do Firebase
├── vendor/               → Leaflet, markercluster e Firebase embutidos
├── img/                  → logo e fotos
└── README.md             → este guia
```

## Sobre o tema visual

O mapa usa tiles escuros gratuitos da CARTO (`dark_all`, sem necessidade de
chave de API) pra criar o efeito de "mundo à noite", e cada Ponto de Luz
aparece em âmbar — quanto mais Pontos de Luz próximos, mais forte o brilho do
agrupamento. Se esse serviço de tiles ficar indisponível algum dia, a URL fica
isolada em `TILE_URL` no topo do `app.js`, então trocar por outro provedor é
uma linha só.

Os Pontos de Luz de exemplo (no botão "Carregar exemplos") apontam para as
fotos em `img/products/` — troque pelas fotos reais das suas luminárias.

## Nomenclatura

**Ponto de Luz** é o nome de tudo o que aparece na tela: cada luminária do
catálogo e cada marca acesa no mapa. Onde os dois sentidos se encontram — a
linha do catálogo que conta quantas vezes aquela luminária foi registrada — o
texto usa **lar/lares**: "aceso em 3 lares", "ainda não aceso em nenhum lar".
As chaves do localStorage mudaram de `atlasVendas.*` para `jardimDeLuz.*`, e o
`app.js` faz uma migração automática na primeira abertura, copiando os dados
antigos pras chaves novas — nada do que já estava registrado se perde. O login
de admin é a única coisa que cai: basta entrar de novo.

Dentro do código, os identificadores em inglês (`sale`, `sales`, `getSales`,
`#form-sale`, `.sale-glow`) foram mantidos de propósito — renomeá-los não muda
nada do que aparece na tela e só aumentaria o risco de quebrar as ligações entre
HTML, CSS e JS. Se você quiser essa faxina interna também, é só pedir.
