/* =========================================================================
   CONFIGURAÇÃO DO RESTAURANTE — é o único arquivo que muda de cliente para cliente
   ========================================================================= */
window.CARDAPIO_CONFIG = {
  // Identidade
  nome: 'Brasa Alta',                    // nome exibido no topo
  subtitulo: 'Hamburgueria artesanal',
  logo: '',                              // ex.: 'assets/img/logo.png' (vazio = só o nome)

  // Cores (troque pelas da marca do restaurante)
  cores: {
    fundo: '#050907',
    superficie: '#111715',
    destaque: '#39E6A5',
    textoDestaque: '#050907',
    texto: '#ffffff'
  },

  // Pedidos
  whatsapp: '',                          // só números com DDI, ex.: '5583999999999'. Vazio = botão desativado
  taxaEntrega: 0,                        // em reais; 0 = não mostra
  moeda: 'BRL',

  // Banco de dados (opcional). Vazio = usa data/produtos.json
  supabase: {
    url: '',                             // ex.: 'https://xxxx.supabase.co'
    anonKey: ''                          // chave PUBLICÁVEL/anon. Nunca coloque a service_role aqui
  },

  // Faixa de demonstração (true só na demo da Nuvora)
  demo: true,
  textoDemo: 'Demonstração Nuvora · Empresa fictícia · pratos, preços e modelos 3D ilustrativos'
};
