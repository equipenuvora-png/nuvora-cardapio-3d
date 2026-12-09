/* Cardápio 3D — app do cliente (base Nuvora)
   Lê o catálogo do Supabase (se configurado) ou de data/produtos.json. */
(() => {
'use strict';
const CFG = window.CARDAPIO_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: CFG.moeda || 'BRL' });
const params = new URLSearchParams(location.search);
const MESA = (params.get('mesa') || '').replace(/[^\w -]/g, '').slice(0, 10);

let produtos = [], cat = 'Todos', termo = '', atual = null, qtd = 1, sel = [];
let carrinho = carregarCarrinho();
const sb = (CFG.supabase && CFG.supabase.url && CFG.supabase.anonKey && window.supabase)
  ? window.supabase.createClient(CFG.supabase.url, CFG.supabase.anonKey) : null;

/* ---------- identidade ---------- */
function aplicarMarca() {
  const c = CFG.cores || {}, r = document.documentElement.style;
  if (c.fundo) r.setProperty('--bg', c.fundo);
  if (c.superficie) r.setProperty('--surf', c.superficie);
  if (c.destaque) r.setProperty('--acc', c.destaque);
  if (c.textoDestaque) r.setProperty('--accInk', c.textoDestaque);
  if (c.texto) r.setProperty('--ink', c.texto);
  document.title = `${CFG.nome || 'Cardápio'} · Cardápio 3D`;
  $('rName').textContent = CFG.nome || 'Cardápio';
  $('rSub').textContent = CFG.subtitulo || '';
  $('footName').textContent = CFG.nome || '';
  if (CFG.logo) { $('logo').src = CFG.logo; $('logo').hidden = false; }
  if (CFG.demo) { $('demoBar').textContent = CFG.textoDemo || 'Demonstração'; $('demoBar').hidden = false; }
  if (MESA) { $('mesaTag').textContent = `Mesa ${MESA}`; $('mesaTag').hidden = false; $('oWhere').value = `Mesa ${MESA}`; }
}

/* ---------- dados ---------- */
async function carregarProdutos() {
  $('grid').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  try {
    if (sb) {
      const { data, error } = await sb.from('produtos').select('*').eq('ativo', true).order('ordem', { ascending: true });
      if (error) throw error;
      produtos = data || [];
    } else {
      const r = await fetch('data/produtos.json', { cache: 'no-store' });
      produtos = (await r.json()).filter((p) => p.ativo !== false).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    }
  } catch (e) {
    console.error(e);
    $('grid').innerHTML = '';
    $('empty').textContent = 'Não foi possível carregar o cardápio. Tente de novo em instantes.';
    $('empty').hidden = false;
    return;
  }
  renderCats(); renderGrid(); abrirPeloLink();
}

/* ---------- lista ---------- */
function renderCats() {
  const cats = ['Todos', ...new Set(produtos.map((p) => p.categoria).filter(Boolean))];
  $('cats').innerHTML = cats.map((c) => `<button role="tab" aria-selected="${c === cat}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
}
function filtrados() {
  const t = termo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return produtos.filter((p) => (cat === 'Todos' || p.categoria === cat) &&
    (!t || `${p.nome} ${p.descricao}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(t)));
}
function renderGrid() {
  const lista = filtrados();
  $('empty').hidden = lista.length > 0;
  $('grid').innerHTML = lista.map((p) => `
    <button class="card" data-id="${esc(p.id)}">
      <div class="thumb">
        ${p.imagem
          ? `<img src="${esc(p.imagem)}" alt="" loading="lazy">`
          : `<model-viewer src="${esc(p.modelo_glb)}" loading="lazy" reveal="auto" disable-zoom interaction-prompt="none"
               camera-orbit="25deg 68deg auto" shadow-intensity="1" exposure="1.05" environment-image="neutral" alt=""></model-viewer>`}
        ${p.modelo_glb ? '<span class="badge3d">3D</span>' : ''}
        ${p.selo ? `<span class="selo">${esc(p.selo)}</span>` : ''}
      </div>
      <div class="cbody"><b>${esc(p.nome)}</b><p>${esc(p.descricao)}</p><span class="cprice">${brl(p.preco)}</span></div>
    </button>`).join('');
}

/* ---------- detalhe ---------- */
const mv = $('mv');
function abrir(p) {
  atual = p; qtd = 1;
  $('pName').textContent = p.nome;
  $('pPrice').textContent = brl(p.preco);
  $('pDesc').textContent = p.descricao || '';
  $('pSize').textContent = p.tamanho_real ? `Tamanho real: ${p.tamanho_real}` : '';
  $('pQty').textContent = '1';
  $('pObs').value = '';
  renderOpcoes();
  mv.src = p.modelo_glb || '';
  if (p.modelo_usdz) mv.setAttribute('ios-src', p.modelo_usdz); else mv.removeAttribute('ios-src');
  $('arBtn').hidden = !p.modelo_glb;
  abrirFolha('pSheet');
  history.replaceState(null, '', `${location.pathname}${location.search}#item-${encodeURIComponent(p.id)}`);
}
function abrirPeloLink() {
  const m = location.hash.match(/^#item-(.+)$/);
  if (!m) return;
  const p = produtos.find((x) => x.id === decodeURIComponent(m[1]));
  if (p) abrir(p);
}
mv.addEventListener('progress', (e) => { $('mvBar').style.width = `${Math.round(e.detail.totalProgress * 100)}%`; if (e.detail.totalProgress === 1) setTimeout(() => { $('mvBar').style.width = '0'; }, 400); });

$('arBtn').addEventListener('click', async () => {
  if (mv.canActivateAR) { try { await mv.activateAR(); return; } catch (e) { console.warn(e); } }
  mostrarQR();
});
function mostrarQR() {
  const url = location.href;
  $('qr').innerHTML = '';
  if (window.QRCode) new QRCode($('qr'), { text: url, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M });
  $('qrUrl').textContent = url;
  abrirFolha('qrSheet');
}

document.querySelector('.qty').addEventListener('click', (e) => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  qtd = Math.max(1, Math.min(20, qtd + Number(b.dataset.q)));
  $('pQty').textContent = qtd;
  atualizarPreco();
});
$('addBtn').addEventListener('click', () => {
  if (!validarOpcoes()) return;
  const obs = $('pObs').value.trim();
  const opcoes = sel.flatMap((arr, gi) => arr.map((ii) => ({ grupo: grupos()[gi].grupo, nome: grupos()[gi].itens[ii].nome, preco: Number(grupos()[gi].itens[ii].preco || 0) })));
  const chave = JSON.stringify(opcoes);
  const ex = carrinho.find((i) => i.id === atual.id && i.obs === obs && JSON.stringify(i.opcoes || []) === chave);
  if (ex) ex.qtd += qtd; else carrinho.push({ id: atual.id, nome: atual.nome, preco: Number(atual.preco) + extras(), qtd, obs, opcoes });
  salvarCarrinho(); fecharFolha('pSheet'); toast(`${atual.nome} adicionado ao pedido`);
});

/* ---------- opcionais ---------- */
const grupos = () => (atual && Array.isArray(atual.opcionais)) ? atual.opcionais : [];
function renderOpcoes() {
  sel = grupos().map(() => []);
  $('pOpts').innerHTML = grupos().map((g, gi) => {
    const min = Number(g.min) || 0, unico = Number(g.max) === 1 && min >= 1;
    const regra = Number(g.max) === 1 ? (min ? 'Escolha 1' : 'Opcional · até 1') : `${min ? `Mínimo ${min} · ` : 'Opcional · '}até ${g.max || g.itens.length}`;
    return `<fieldset class="og" data-g="${gi}"><legend>${esc(g.grupo)} <small class="${min ? 'req' : ''}">${min ? 'Obrigatório' : ''}</small> <small>${regra}</small></legend>
      ${(g.itens || []).map((it, ii) => `<label class="op"><input type="${unico ? 'radio' : 'checkbox'}" name="g${gi}" data-g="${gi}" data-i="${ii}">
        <span>${esc(it.nome)}</span><em>${Number(it.preco) ? `+ ${brl(it.preco)}` : ''}</em></label>`).join('')}</fieldset>`;
  }).join('');
  atualizarPreco();
}
function extras() { return sel.reduce((s, arr, gi) => s + arr.reduce((t, ii) => t + Number(grupos()[gi].itens[ii].preco || 0), 0), 0); }
function atualizarPreco() {
  const un = Number(atual.preco) + extras();
  $('pPrice').textContent = brl(un);
  $('addBtn').textContent = `Adicionar · ${brl(un * qtd)}`;
}
$('pOpts').addEventListener('change', (e) => {
  const inp = e.target; if (!inp.dataset.g) return;
  const gi = Number(inp.dataset.g), ii = Number(inp.dataset.i), g = grupos()[gi], max = Number(g.max) || g.itens.length;
  if (inp.type === 'radio') sel[gi] = [ii];
  else if (inp.checked) {
    if (sel[gi].length >= max) { inp.checked = false; toast(`Escolha até ${max} em ${g.grupo}`); return; }
    sel[gi].push(ii);
  } else sel[gi] = sel[gi].filter((x) => x !== ii);
  inp.closest('.og').classList.remove('erro');
  atualizarPreco();
});
function validarOpcoes() {
  const falta = grupos().findIndex((g, gi) => sel[gi].length < (Number(g.min) || 0));
  if (falta < 0) return true;
  const fs = document.querySelector(`.og[data-g="${falta}"]`);
  fs.classList.add('erro'); fs.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast(`Escolha ${grupos()[falta].grupo.toLowerCase()}`);
  return false;
}

/* ---------- carrinho ---------- */
function carregarCarrinho() { try { return JSON.parse(localStorage.getItem('cardapio3d_carrinho') || '[]'); } catch { return []; } }
function salvarCarrinho() {
  try { localStorage.setItem('cardapio3d_carrinho', JSON.stringify(carrinho)); } catch { /* sem armazenamento */ }
  const n = carrinho.reduce((s, i) => s + i.qtd, 0);
  $('cartCount').textContent = n; $('cartCount').hidden = n === 0;
  renderCarrinho();
}
function totais() {
  const sub = carrinho.reduce((s, i) => s + i.preco * i.qtd, 0);
  const taxa = MESA ? 0 : Number(CFG.taxaEntrega || 0);
  return { sub, taxa, total: sub + (carrinho.length ? taxa : 0) };
}
function renderCarrinho() {
  if (!carrinho.length) {
    $('cartList').innerHTML = '<p class="meta">Seu pedido está vazio.</p>';
    $('totals').innerHTML = ''; $('sendBtn').disabled = true; return;
  }
  $('cartList').innerHTML = carrinho.map((i, k) => `
    <div class="citem"><b>${esc(i.nome)}</b>${(i.opcoes || []).length ? `<span class="ops">${i.opcoes.map((o) => esc(o.nome)).join(' · ')}</span>` : ''}<small>${brl(i.preco * i.qtd)}${i.obs ? ` · ${esc(i.obs)}` : ''}</small>
      <div class="qty"><button data-k="${k}" data-d="-1" aria-label="Diminuir">−</button><span>${i.qtd}</span><button data-k="${k}" data-d="1" aria-label="Aumentar">+</button></div>
    </div>`).join('');
  const t = totais();
  $('totals').innerHTML = `<div><span>Subtotal</span><span>${brl(t.sub)}</span></div>${t.taxa ? `<div><span>Entrega</span><span>${brl(t.taxa)}</span></div>` : ''}<div class="t"><span>Total</span><span>${brl(t.total)}</span></div>`;
  const podeEnviar = !!(CFG.whatsapp || sb);
  $('sendBtn').disabled = !podeEnviar;
  $('sendBtn').textContent = CFG.whatsapp ? 'Enviar pedido pelo WhatsApp' : 'Enviar pedido';
  if (!podeEnviar) $('oMsg').textContent = 'Pedidos desativados nesta demonstração.';
}
$('cartList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  const i = carrinho[Number(b.dataset.k)];
  i.qtd += Number(b.dataset.d);
  if (i.qtd <= 0) carrinho.splice(Number(b.dataset.k), 1);
  salvarCarrinho();
});
$('orderForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!carrinho.length) return;
  const nome = $('oName').value.trim(), onde = $('oWhere').value.trim(), t = totais();
  $('sendBtn').disabled = true;
  if (sb) {
    const { error } = await sb.from('pedidos').insert({
      cliente: nome, mesa_endereco: onde, itens: carrinho, subtotal: t.sub, taxa_entrega: t.taxa, total: t.total
    });
    if (error) { console.error(error); $('oMsg').textContent = 'Não foi possível registrar o pedido. Tente de novo.'; $('sendBtn').disabled = false; return; }
  }
  if (CFG.whatsapp) {
    const linhas = carrinho.map((i) => `• ${i.qtd}x ${i.nome} — ${brl(i.preco * i.qtd)}${(i.opcoes || []).map((o) => `\n   + ${o.nome}${o.preco ? ` (${brl(o.preco)})` : ''}`).join('')}${i.obs ? `\n   Obs.: ${i.obs}` : ''}`);
    const msg = [`*Pedido — ${CFG.nome || ''}*`, '', ...linhas, '', `Total: *${brl(t.total)}*`, `Nome: ${nome}`, `Local: ${onde}`].join('\n');
    location.href = `https://wa.me/${String(CFG.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  } else {
    $('oMsg').textContent = 'Pedido enviado para a cozinha.';
  }
  carrinho = []; salvarCarrinho(); $('sendBtn').disabled = false;
});

/* ---------- folhas ---------- */
let ultimoFoco = null;
function abrirFolha(id) { ultimoFoco = document.activeElement; $(id).hidden = false; document.body.style.overflow = 'hidden'; $(id).querySelector('.close').focus(); }
function fecharFolha(id) {
  $(id).hidden = true;
  if (![...document.querySelectorAll('.sheet')].some((s) => !s.hidden)) document.body.style.overflow = '';
  if (id === 'pSheet') history.replaceState(null, '', location.pathname + location.search);
  if (ultimoFoco) ultimoFoco.focus();
}
document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => {
  if (e.target === s || e.target.closest('[data-close]')) fecharFolha(s.id);
}));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const aberta = [...document.querySelectorAll('.sheet')].reverse().find((s) => !s.hidden);
  if (aberta) fecharFolha(aberta.id);
});

let tt;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 2200); }

/* ---------- eventos ---------- */
$('cats').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; renderCats(); renderGrid(); });
$('q').addEventListener('input', (e) => { termo = e.target.value; renderGrid(); });
$('grid').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (!b) return; const p = produtos.find((x) => x.id === b.dataset.id); if (p) abrir(p); });
$('cartBtn').addEventListener('click', () => { renderCarrinho(); abrirFolha('cartSheet'); });

aplicarMarca(); salvarCarrinho(); carregarProdutos();
})();
