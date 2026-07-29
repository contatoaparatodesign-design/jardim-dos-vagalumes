# Jardim dos Vagalumes — Guia do Projeto

> Documento de continuidade. Leia inteiro antes de mexer em qualquer arquivo.
> Última atualização: 29/07/2026 (regras endurecidas).

---

## 1. O que é

Mapa-múndi noturno que mostra onde as luminárias da **Aparato Design** foram
morar. Cada luminária vendida acende um brilho âmbar no mapa; brilhos próximos
se fundem num maior com a contagem dentro quando se dá zoom out.

- Site público: `index.html` — qualquer pessoa vê o mapa, sem login.
- Painel: `admin.html` — mesmo mapa + cadastro, protegido por login.
- Sem build, sem framework. HTML/CSS/JS puro.

**Loja da cliente:** https://www.aparatodesign.store/ (o mapa linka pra lá, não vende nada)

---

## 2. Estado atual

| Item | Situação |
|---|---|
| Layout, tema visual, rodapé | Pronto |
| Mapa, clustering, popups | Pronto |
| Nomenclatura "Ponto de Luz" | Pronto |
| Código Firestore + login real | Escrito e testado com dublê |
| Upload de imagem com compressão | Escrito e testado com dublê |
| Projeto Firebase criado | Feito — `jardim-dos-vagalumes` |
| `firebase-config.js` preenchido | Feito (chaves reais) |
| Auth, Firestore e Regras | Em andamento pela cliente (passos 4–7, §10) |
| Conta GitHub e Pages | Feito — `contatoaparatodesign-design` |
| Site no ar | Feito |
| Domínio autorizado no Auth | Feito |
| Catálogo e primeiros lares | Cadastrados e funcionando |
| Regras travadas por UID | Publicar a versão nova do `firestore-rules.txt` |

As chaves já estão no `firebase-config.js`. O site passa a funcionar assim que o
Firestore for criado e as regras publicadas.

---

## 3. Arquivos

```
jardim-dos-vagalumes/
├── index.html            → mapa público
├── admin.html            → mapa + cadastro (login)
├── style.css             → todo o tema visual
├── app.js                → toda a lógica
├── firebase-config.js    → ÚNICO arquivo que a cliente edita
├── firestore-rules.txt   → regras pra colar no console do Firebase
├── GUIA-DO-PROJETO.md    → este arquivo
├── README.md             → guia curto pra cliente
├── vendor/               → Leaflet, markercluster, Firebase embutidos
│   ├── leaflet.js / leaflet.css / images/
│   ├── leaflet.markercluster.js / MarkerCluster*.css
│   └── firebase-bundle.js   (621 KB, gerado — ver §9)
└── img/
    ├── logo.jpg
    └── products/         → fotos das luminárias
```

`vendor/` e `img/` **precisam** ir pro deploy. Sem `vendor/`, nada carrega.

---

## 4. Modelo de dados (Firestore)

Duas coleções. Nomes em português no banco, inglês no código (ver §6).

**`pontos`** — catálogo de luminárias
| campo | tipo | nota |
|---|---|---|
| `nome` | string | |
| `imagem` | string | URL pública **ou** data URL (imagem embutida) |
| `descricao` | string | opcional |
| `criadoEm` | timestamp | |

**`lares`** — cada marca acesa no mapa
| campo | tipo | nota |
|---|---|---|
| `pontoId` | string | id do documento em `pontos` |
| `lat` / `lng` | number | |
| `endereco` | string | rótulo livre |
| `data` | string | `"AAAA-MM-DD"` |
| `criadoEm` | timestamp | |

Marca cujo `pontoId` não existe mais é **silenciosamente ignorada** no mapa
(`renderSales`). Se um ponto "desaparecer", checar isso primeiro.

---

## 5. Como o app funciona

**Leitura** — dois `onSnapshot` (escuta ao vivo) preenchem os caches
`cacheProdutos` / `cacheLares`. `getProducts()` e `getSales()` leem do cache e
são **síncronos** de propósito: todo o código de renderização continuou simples.
Quando o banco muda, o listener redesenha sozinho — quem está com a página
aberta vê a luz acender sem recarregar.

**Escrita** — funções `async`: `criarLar`, `apagarLar`, `salvarPonto`,
`apagarPonto`. Só funcionam autenticado; as regras recusam no servidor.

**Login** — Firebase Auth, e-mail/senha. `isAdmin()` = `!!auth.currentUser`.
`onAuthStateChanged` chama `refreshAdminUI()`.
No cliente isso só controla a interface. A permissão real está nas regras do
Firestore, travadas por UID (§7 item 7).

**Imagem** — `comprimirImagem()` reduz o lado maior pra 600px, JPEG 0.75, e
devolve data URL (~70 KB) que é salvo dentro do documento. Upload e link são
mutuamente exclusivos: o último preenchido zera o outro.

---

## 6. Convenções — NÃO QUEBRAR

**Vocabulário na tela.** A cliente decidiu:

| Conceito | Nome na tela |
|---|---|
| Luminária do catálogo | **Ponto de Luz** |
| Marca no mapa | **Ponto de Luz** (mesmo nome, por escolha dela) |
| Contagem no catálogo | **"aceso em 3 lares"** / "aceso em 1 lar" / "ainda não aceso em nenhum lar" |

- As palavras **"venda"** e **"produto"** foram eliminadas da interface. Não reintroduzir.
- Usar **"lar"/"lares"**, nunca "lugares".
- Onde os dois sentidos de "Ponto de Luz" colidiriam, o texto foi desambiguado
  ("Qual Ponto de Luz", "Data em que acendeu"). Manter.

**Identificadores internos ficam em inglês.** `sale`, `sales`, `getProducts`,
`#form-sale`, `.sale-glow`, `product-row`. Foi decisão consciente: não aparecem
na tela e renomear significa mexer em ~40 pontos ligando HTML+CSS+JS ao mesmo
tempo. **Não renomear** sem pedido explícito.

**Restrições da cliente.** Custo zero absoluto; mínimo de provedores; sem
terminal (já travou nisso — orientar sempre por interface gráfica). Prefere
respostas em listas objetivas. Fala português do Brasil.

---

## 7. Regras que protegem o projeto

1. **Nunca fazer upgrade pro plano Blaze do Firebase.** O Spark não pede cartão
   e bloqueia ao bater a cota em vez de cobrar. É o que garante custo zero.
2. **Nunca reintroduzir `initDemoDataIfNeeded()`.** Existia na versão localStorage
   e criava 5 luminárias + 7 marcas fictícias automaticamente. Com banco
   compartilhado, isso poluiria o banco real, visível pra todos. Foi removido.
   O botão "Carregar exemplos" também saiu.
3. **Não usar Firebase Cloud Storage.** Saiu do plano gratuito em 03/02/2026 e
   exige cartão. É por isso que as imagens vão embutidas no documento.
4. **Não adicionar provedor novo** sem discutir. Hoje são dois: GitHub (site) e
   Firebase (dados). Dependências sem conta: CARTO (tiles), Nominatim (busca de
   endereço), Google Fonts.
5. **Não sugerir Supabase.** Pausa projetos gratuitos após ~7 dias sem
   atividade; o mapa fica semanas quieto entre vendas e sairia do ar.
6. **Não sugerir Vercel/Netlify no gratuito pra este caso.** O Hobby da Vercel
   proíbe uso comercial, e o site divulga produtos de uma loja.
7. **Nunca voltar a regra pra `allow write: if request.auth != null`.** Com o
   provedor de e-mail/senha ativo e a apiKey pública, qualquer pessoa poderia
   criar conta no projeto e seria tratada como admin. A escrita é travada por
   UID específico. Pra adicionar admin, acrescentar o UID na lista da função
   `ehAdmin()`, nunca afrouxar a condição.
8. **Nunca gravar endereço completo de cliente.** A leitura é pública: o campo
   `endereco` fica visível pra qualquer visitante, com coordenada exata no pino.
   Registrar só cidade ou bairro. É dado pessoal e há implicação de LGPD.

---

## 8. Bugs já corrigidos — não reintroduzir

| Bug | Correção |
|---|---|
| Botão "+" invisível: `#map` era `position:absolute` sem `z-index`, então as camadas do Leaflet (400–1000) passavam por cima do FAB (15) e do empty-state (10) | `#map { z-index: 0 }` — cria contexto de empilhamento e prende o Leaflet dentro |
| `.topbar` tinha `z-index: 20` em elemento estático (ignorado) | `position: relative` |
| Submit do formulário falhava em silêncio (`if (!selectedLatLng) return;`) | Validação com mensagem em `#sale-error` / `#product-error` |
| Botão "Carregar exemplos" sem nenhum listener | Removido |
| `isAdmin()` exigia "admin" no pathname — quebrava em URL limpa | Agora usa estado do Firebase Auth |
| Enter no campo de endereço enviava o formulário em vez de buscar | `keydown` intercepta e chama o botão Buscar |
| Link do Google Drive pra imagem (`driveToDirect`) — o Drive bloqueia hotlink | Removido; substituído por upload |

---

## 9. Como testar sem contas

Existe um harness em `teste/harness.js` que carrega o `admin.html` num DOM
simulado com Leaflet e Firebase **dublês**, e percorre: login errado, login
certo, cadastro no catálogo, acender um lar, contador, sair. São 26 asserções.

```bash
cd teste
npm install jsdom@26.1.0
node harness.js
```

Todas passavam na última execução. **Rodar depois de qualquer mudança no
`app.js`.** Ele não testa o Firestore real — só o nosso código.

**Regerar o `vendor/firebase-bundle.js`** (só se precisar atualizar o SDK):

```bash
npm install firebase esbuild
# fb-entry.js importa e expõe em window.FB o que o app usa:
# initializeApp, getAuth, signInWithEmailAndPassword, signOut,
# onAuthStateChanged, getFirestore, collection, onSnapshot, addDoc,
# setDoc, deleteDoc, doc, query, orderBy, serverTimestamp
npx esbuild fb-entry.js --bundle --minify --format=iife --target=es2019 \
  --outfile=vendor/firebase-bundle.js
```

---

## 10. PENDENTE — Firebase

1. ~~Criar projeto em firebase.google.com~~ — feito
2. ~~Adicionar app da Web (ícone `</>`)~~ — feito, chaves já no `firebase-config.js`
3. Authentication → ativar **E-mail/senha** → criar usuário (e-mail + senha)
4. Firestore Database → criar → modo **produção** → região `southamerica-east1`
5. Firestore → aba **Regras** → colar `firestore-rules.txt` → Publicar
6. Confirmar que está no plano **Spark**

Cotas do Spark: 1 GiB, 50 mil leituras/dia, 20 mil escritas/dia. Cada visita
lê os pontos uma vez — com 50 pontos dá ~1000 visitas/dia antes do limite. Ao
estourar, para de atualizar naquele dia e volta sozinho. Não cobra.

## 11. PENDENTE — GitHub

> **Obrigatório depois de publicar:** Firebase → Authentication → Settings →
> Domínios autorizados → adicionar `SEU-USUARIO.github.io`. Sem isso o login
> falha no site no ar, mesmo com e-mail e senha certos. Por padrão o Firebase
> só autoriza `localhost`.

1. Criar conta em github.com
2. New repository → **público** → nome sugerido `jardim-dos-vagalumes`
   (o nome entra no link)
3. Upload dos arquivos pela interface (botão "Add file" → "Upload files").
   Arrastar a pasta inteira, **incluindo `vendor/` e `img/`**
4. Settings → Pages → Source: branch `main`, pasta `/` (root) → Save
5. Aguardar ~1 min. Link: `https://USUARIO.github.io/REPOSITORIO/`
   Admin: `.../admin.html`

Público é obrigatório no Pages gratuito. Isso expõe o código — sem problema,
porque a senha não está mais nele e as chaves do Firebase são públicas por
design.

## 12. PENDENTE — depois de publicar

- [x] Preencher `firebase-config.js` com o bloco real
- [ ] Adicionar o domínio do Pages em Authentication → Settings
- [ ] Cadastrar as luminárias no catálogo
- [ ] Cadastrar as vendas passadas (lista da cliente)
- [ ] Testar em celular
- [ ] Opcional: domínio `mapa.aparatodesign.store` (CNAME no DNS da loja + campo
      Custom domain no Pages; HTTPS é gratuito)

---

## 13. Riscos conhecidos

**Privacidade dos endereços.** Ver §7 item 8. Se a cliente cadastrar endereço
completo, o site publica onde o comprador mora, junto com o que comprou e
quando. Reforçar cidade/bairro sempre que o assunto voltar.

**Nunca foi testado contra Firestore real.** O código está validado com dublê.
Erros prováveis no primeiro acesso: regras não publicadas, banco não criado,
`firebaseConfig` colado errado. O app já mostra mensagem específica pra cada
caso e loga o erro técnico no console (F12).

**Nome de arquivo das fotos não importa mais.** Na versão antiga os caminhos
estavam escritos no código e acento/espaço quebrava no servidor Linux. Agora as
fotos entram pelo formulário e ficam guardadas dentro do cadastro. Só o
`img/logo.jpg` é lido por nome, e esse nome é seguro.

**Limite de 1 MB por documento no Firestore.** A compressão pra ~70 KB dá folga
grande, mas o código também barra acima de 900 KB com aviso.

**Google Fonts é a última dependência de CDN.** Não foi possível embutir (a rede
do ambiente de build não alcança o servidor de fontes). Se quiser derrubar: a
cliente baixa o pacote em fonts.google.com, coloca em `vendor/fonts/`, e trocar
o `<link>` por `@font-face` nos dois HTML.

**Marcadores usam foto retangular em círculo de 30px.** Cortar as imagens em
quadrado antes de subir, senão o enquadramento fica torto.

---

## 14. Decisão em aberto

A cliente não conseguiu criar as contas ainda. Foi oferecida uma **versão de
teste sem Firebase**, guardando em `localStorage`, pra ela já cadastrar tudo e
ver funcionando. Ela não respondeu. Se aceitar, considerar incluir um botão de
**importar/exportar JSON**, senão o cadastro feito na versão de teste é perdido
na migração.

---

## 15. Contexto histórico

O projeto nasceu como "Atlas de Vendas" com dados em `localStorage` e senha
escrita no `app.js`. Evoluiu em três etapas: correção de bugs de interface →
renomeação completa do vocabulário → migração pra banco compartilhado com
autenticação real. As chaves antigas do `localStorage` (`atlasVendas.*`) não são
mais usadas; se algum dado antigo importar, ele está sob `jardimDeLuz.*` no
navegador da cliente.
