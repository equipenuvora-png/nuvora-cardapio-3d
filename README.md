# Cardápio 3D · base Nuvora

Cardápio digital com pratos em 3D e realidade aumentada (RA). O cliente abre pelo QR code ou NFC da mesa, gira o prato e o vê em cima da mesa pela câmera do celular. Pedido vai pelo WhatsApp e/ou para um painel do restaurante.

Site estático: publica direto na Vercel, sem servidor próprio.

## Estrutura

```
index.html              cardápio do cliente
admin.html              painel do restaurante (produtos, upload 3D, pedidos)
assets/js/config.js     ← ÚNICO arquivo que muda por cliente (nome, cores, WhatsApp, Supabase)
assets/js/app.js        lógica do cardápio
assets/js/admin.js      lógica do painel
assets/css/style.css    visual (cores vêm do config.js)
assets/models/          modelos 3D (.glb / .usdz)
data/produtos.json      catálogo usado quando NÃO há Supabase
supabase/schema.sql     tabelas e regras de segurança
tools/gerar-modelos.mjs  gera os modelos ilustrativos da demo no build da Vercel (node, sem dependências)
vercel.json             cabeçalhos corretos para .glb/.usdz e cache
```

## Testar no computador

```bash
npx serve .          # ou: python3 -m http.server 8080
```
Abra `http://localhost:3000` (ou 8080). A RA só funciona no celular e em **HTTPS**, então teste a RA depois de publicar na Vercel.

## Novo cliente, passo a passo

1. **Duplique a pasta** e edite `assets/js/config.js`: nome, cores da marca, WhatsApp (só números, com 55 + DDD) e `demo: false`.
2. **Modelos 3D:** escaneie os pratos (Polycam ou KIRI Engine → exporte **GLB**; se possível também **USDZ** para iPhone). Deixe cada GLB com até ~5 MB.
3. **Sem banco (mais simples):** coloque os GLB em `assets/models/` e edite `data/produtos.json`.
4. **Com painel (recomendado):** crie um projeto no Supabase, rode `supabase/schema.sql`, crie o usuário do restaurante, rode o `insert into public.admins …` no fim do arquivo, e preencha `supabase.url` e `supabase.anonKey` no `config.js`. O restaurante passa a cadastrar pratos e ver pedidos em `/admin`.
   - Desative cadastro público: Authentication → Providers → Email → desligar "Allow new users to sign up".
   - Pedidos ao vivo no painel: Database → Replication → ative a tabela `pedidos` (sem isso, atualiza a cada 30 s).
5. **Publicar:** suba a pasta num repositório GitHub e importe na Vercel. Aponte o domínio do restaurante.
6. **Mesas:** gere um QR code/NFC por mesa com `https://dominio/?mesa=07`. O número aparece no topo e já preenche o pedido.

## Link direto para um prato

`https://dominio/?mesa=07#item-smash-duplo` abre o cardápio já no prato. É o que o QR "Abra no celular" usa quando alguém clica em RA num computador.

## Segurança (o que esta base faz diferente da referência)

- Nenhuma senha fixa no código; login é do Supabase Auth.
- Só quem está na tabela `admins` cria, edita e apaga produtos e arquivos.
- Clientes **só criam** pedidos; não conseguem ler pedidos de outras pessoas (nome e endereço ficam protegidos).
- Use apenas a chave **anon/publicável** no `config.js`. A `service_role` nunca vai para o site.

## RA: como funciona

`<model-viewer>` (Google) com `ar-modes="webxr scene-viewer quick-look"` e `ar-scale="fixed"`, então o prato aparece em tamanho real (o GLB precisa estar em metros). Android usa Scene Viewer/WebXR; iPhone usa Quick Look (melhor com `.usdz`; sem ele, o model-viewer tenta converter).
