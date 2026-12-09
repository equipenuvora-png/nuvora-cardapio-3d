/* Painel do restaurante — produtos, upload de modelos 3D e pedidos.
   Segurança: tudo é protegido pelas regras (RLS) do schema.sql; este arquivo só usa a chave pública. */
(() => {
'use strict';
const CFG = window.CARDAPIO_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const slug = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const STATUS = { recebido: 'Recebido', em_preparo: 'Em preparo', pronto: 'Pronto', entregue: 'Entregue', cancelado: 'Cancelado' };
const LIMITE_MB = 15;

$('aName').textContent = CFG.nome ? `Painel · ${CFG.nome}` : 'Painel';
const ok = CFG.supabase && CFG.supabase.url && CFG.supabase.anonKey && window.supabase;
if (!ok) { $('semBanco').hidden = false; return; }
const sb = window.supabase.createClient(CFG.supabase.url, CFG.supabase.anonKey);
let produtos = [];

/* ---------- sessão ---------- */
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { $('login').hidden = false; $('app').hidden = true; $('sair').hidden = true; return; }
  const { data: adm } = await sb.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
  if (!adm) { await sb.auth.signOut(); $('lErr').textContent = 'Este usuário não tem acesso ao painel.'; $('login').hidden = false; return; }
  $('login').hidden = true; $('app').hidden = false; $('sair').hidden = false;
  carregarProdutos(); carregarPedidos();
}
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); $('lErr').textContent = '';
  const { error } = await sb.auth.signInWithPassword({ email: $('lEmail').value.trim(), password: $('lPass').value });
  if (error) { $('lErr').textContent = 'E-mail ou senha incorretos.'; return; }
  iniciar();
});
$('sair').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });

/* ---------- abas ---------- */
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', x === b));
  ['tProd', 'tNovo', 'tPed'].forEach((id) => { $(id).hidden = id !== b.dataset.t; });
  if (b.dataset.t === 'tNovo' && !$('fId').value) limparForm();
});
const irPara = (t) => document.querySelector(`[data-t="${t}"]`).click();

/* ---------- produtos ---------- */
async function carregarProdutos() {
  const { data, error } = await sb.from('produtos').select('*').order('ordem');
  if (error) { $('pBody').innerHTML = `<tr><td colspan="5" class="err">${esc(error.message)}</td></tr>`; return; }
  produtos = data || [];
  $('catList').innerHTML = [...new Set(produtos.map((p) => p.categoria))].map((c) => `<option value="${esc(c)}">`).join('');
  $('pBody').innerHTML = produtos.length ? produtos.map((p) => `
    <tr data-id="${esc(p.id)}">
      <td><b>${esc(p.nome)}</b>${p.modelo_glb ? ' <span class="meta">· 3D</span>' : ''}</td>
      <td class="hide-sm">${esc(p.categoria)}</td>
      <td class="n">${brl(p.preco)}</td>
      <td><input type="checkbox" data-a="ativo" ${p.ativo ? 'checked' : ''} aria-label="Ativo" style="width:22px;height:22px"></td>
      <td class="n"><button class="mini" data-a="edit">Editar</button> <button class="mini del" data-a="del">Excluir</button></td>
    </tr>`).join('') : '<tr><td colspan="5" class="meta">Nenhum produto ainda. Use "Novo produto".</td></tr>';
}
$('pBody').addEventListener('click', async (e) => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  const id = el.closest('tr').dataset.id, p = produtos.find((x) => x.id === id);
  if (el.dataset.a === 'ativo') {
    const { error } = await sb.from('produtos').update({ ativo: el.checked }).eq('id', id);
    if (error) { el.checked = !el.checked; alerta(error.message); }
  } else if (el.dataset.a === 'edit') {
    preencherForm(p); irPara('tNovo');
  } else if (el.dataset.a === 'del') {
    if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmar?'; setTimeout(() => { el.dataset.confirm = ''; el.textContent = 'Excluir'; }, 3000); return; }
    const { error } = await sb.from('produtos').delete().eq('id', id);
    if (error) alerta(error.message); else carregarProdutos();
  }
});
function alerta(m) { $('fErr').textContent = m; }

/* Opcionais em texto simples <-> JSON */
function lerOpcionais(txt) {
  return txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^([^(:]+?)\s*(?:\(([^)]*)\))?\s*:\s*(.+)$/);
    if (!m) throw new Error(`Linha de opcionais inválida: "${l}"`);
    const regra = (m[2] || '').toLowerCase();
    const itens = m[3].split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
      const p = x.match(/^(.*?)\s*\+\s*R?\$?\s*([\d.,]+)$/);
      return p ? { nome: p[1].trim(), preco: Number(p[2].replace(/\./g, '').replace(',', '.')) } : { nome: x, preco: 0 };
    });
    const n = regra.match(/(?:escolha|até|ate)\s*(\d+)/);
    const max = n ? Number(n[1]) : itens.length;
    return { grupo: m[1].trim(), min: /obrigat/.test(regra) ? Math.max(1, /escolha/.test(regra) ? max : 1) : 0, max, itens };
  });
}
function escreverOpcionais(gs) {
  return (gs || []).map((g) => {
    const r = [g.min ? 'obrigatório' : '', `${g.min ? 'escolha' : 'até'} ${g.max}`].filter(Boolean).join(', ');
    return `${g.grupo} (${r}): ${g.itens.map((i) => i.nome + (Number(i.preco) ? ` +${String(i.preco).replace('.', ',')}` : '')).join('; ')}`;
  }).join('\n');
}

function limparForm() {
  $('pForm').reset(); $('fId').value = ''; $('fTitle').textContent = 'Novo produto'; $('fPrev').src = ''; $('fErr').textContent = '';
}
function preencherForm(p) {
  limparForm();
  $('fId').value = p.id; $('fTitle').textContent = `Editar · ${p.nome}`;
  $('fNome').value = p.nome; $('fCat').value = p.categoria; $('fPreco').value = p.preco;
  $('fDesc').value = p.descricao || ''; $('fSelo').value = p.selo || ''; $('fTam').value = p.tamanho_real || ''; $('fOrdem').value = p.ordem || 0;
  $('fOpc').value = escreverOpcionais(p.opcionais);
  $('fPrev').src = p.modelo_glb || '';
}
$('fGlb').addEventListener('change', () => { const f = $('fGlb').files[0]; if (f) $('fPrev').src = URL.createObjectURL(f); });

async function enviarArquivo(file, pasta, id) {
  if (!file) return null;
  if (file.size > LIMITE_MB * 1024 * 1024) throw new Error(`"${file.name}" passa de ${LIMITE_MB} MB. Otimize o arquivo antes de enviar.`);
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const caminho = `${pasta}/${id}-${Date.now()}.${ext}`;
  const tipo = ext === 'glb' ? 'model/gltf-binary' : ext === 'usdz' ? 'model/vnd.usdz+zip' : file.type;
  const { error } = await sb.storage.from('cardapio').upload(caminho, file, { contentType: tipo, cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return sb.storage.from('cardapio').getPublicUrl(caminho).data.publicUrl;
}

$('pForm').addEventListener('submit', async (e) => {
  e.preventDefault(); $('fErr').textContent = '';
  const editando = $('fId').value;
  const id = editando || `${slug($('fNome').value)}-${Date.now().toString(36)}`;
  const btn = $('fSalvar'); btn.disabled = true; btn.textContent = 'Salvando…';
  try {
    const [glb, usdz, img] = await Promise.all([
      enviarArquivo($('fGlb').files[0], 'modelos', id),
      enviarArquivo($('fUsdz').files[0], 'modelos', id),
      enviarArquivo($('fImg').files[0], 'fotos', id)
    ]);
    const dados = {
      id, nome: $('fNome').value.trim(), categoria: $('fCat').value.trim(), preco: Number($('fPreco').value),
      descricao: $('fDesc').value.trim(), selo: $('fSelo').value.trim(), tamanho_real: $('fTam').value.trim(),
      ordem: Number($('fOrdem').value || 0),
      opcionais: lerOpcionais($('fOpc').value)
    };
    if (glb) dados.modelo_glb = glb;
    if (usdz) dados.modelo_usdz = usdz;
    if (img) dados.imagem = img;
    const { error } = await sb.from('produtos').upsert(dados);
    if (error) throw error;
    limparForm(); await carregarProdutos(); irPara('tProd');
  } catch (err) {
    console.error(err); $('fErr').textContent = err.message || 'Erro ao salvar.';
  } finally { btn.disabled = false; btn.textContent = 'Salvar produto'; }
});

/* ---------- pedidos ---------- */
async function carregarPedidos() {
  const { data, error } = await sb.from('pedidos').select('*').order('criado_em', { ascending: false }).limit(100);
  if (error) { $('oList').innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  $('oList').innerHTML = (data || []).length ? data.map((o) => `
    <article class="order" data-id="${esc(o.id)}">
      <header><b>${esc(o.cliente)} · ${esc(o.mesa_endereco)}</b><span class="meta">${new Date(o.criado_em).toLocaleString('pt-BR')}</span></header>
      <ul>${(o.itens || []).map((i) => `<li>${Number(i.qtd) || 1}x ${esc(i.nome)}${(i.opcoes || []).map((o) => ` + ${esc(o.nome)}`).join('')}${i.obs ? ` — ${esc(i.obs)}` : ''}</li>`).join('')}</ul>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <b>${brl(o.total)}</b>
        <select class="mini" data-s aria-label="Status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>
    </article>`).join('') : '<p class="meta">Nenhum pedido ainda.</p>';
}
$('oList').addEventListener('change', async (e) => {
  if (!e.target.matches('[data-s]')) return;
  const id = e.target.closest('.order').dataset.id;
  const { error } = await sb.from('pedidos').update({ status: e.target.value }).eq('id', id);
  if (error) $('oList').insertAdjacentHTML('afterbegin', `<p class="err">${esc(error.message)}</p>`);
});
// atualização ao vivo dos pedidos
sb.channel('pedidos').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pedidos' }, carregarPedidos).subscribe();
setInterval(() => { if (!$('app').hidden) carregarPedidos(); }, 30000);

iniciar();
})();
