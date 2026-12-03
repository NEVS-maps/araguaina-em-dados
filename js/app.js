/* Araguaína em Dados · NEVS · versão 2
   Webmapa estático em Leaflet.
   Setores: IBGE, Censo 2022, agregados por setor censitário (indicadores calculados pela NEVS).
   Camadas de apoio: carregadas sob demanda a partir de data/*.js (também abre com dois cliques, sem servidor). */
(function () {
  'use strict';

  var SETORES = window.NEVS_SETORES;
  var MUN = window.NEVS_MUNICIPIO;
  var CFG = window.NEVS_CFG;
  window.NEVS_L = window.NEVS_L || {};

  var nf = new Intl.NumberFormat('pt-BR');
  var f1 = function (v) { return v.toFixed(1).replace('.', ','); };
  var fint = function (v) { return nf.format(Math.round(v)); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var vazio = function (v) { return v === null || v === undefined || v === ''; };

  // ---------- paletas (5 classes) ----------
  var LARANJA = ['#ffffd4', '#fed98e', '#fe9929', '#d95f0e', '#993404'];
  var VERDE = ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'];
  var ROXO = ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#756bb1', '#54278f'];
  var AZUL = ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'];

  // limites das classes, mínimos e máximos vêm de data/config.js (quantis calculados com os setores que têm dado)
  var IND = {
    pct_pretos_pardos: { rotulo: 'Pretos e pardos (%)', curto: 'pretos e pardos', cores: LARANJA, pct: true,
      desc: 'Percentual da população residente que se declarou preta ou parda.' },
    pct_parda: { rotulo: 'Pardos (%)', curto: 'pardos', cores: LARANJA, pct: true,
      desc: 'Percentual da população residente que se declarou parda.' },
    pct_preta: { rotulo: 'Pretos (%)', curto: 'pretos', cores: LARANJA, pct: true,
      desc: 'Percentual da população residente que se declarou preta.' },
    pct_branca: { rotulo: 'Brancos (%)', curto: 'brancos', cores: LARANJA, pct: true,
      desc: 'Percentual da população residente que se declarou branca.' },
    pct_alfabetizados_15mais: { rotulo: 'Alfabetizados, 15 anos ou mais (%)', curto: 'alfabetizados', cores: VERDE, pct: true,
      desc: 'Pessoas de 15 anos ou mais que sabem ler e escrever, sobre o total de pessoas dessa faixa de idade.' },
    dens_hab_km2: { rotulo: 'Densidade demográfica (hab/km²)', curto: 'hab/km²', cores: ROXO, pct: false,
      desc: 'Pessoas residentes divididas pela área do setor. Setores rurais são muito grandes e têm densidade baixa.' },
    pct_dom_ocupados: { rotulo: 'Domicílios ocupados (%)', curto: 'ocupados', cores: AZUL, pct: true,
      desc: 'Domicílios particulares ocupados sobre o total de domicílios particulares do setor.' },
    pct_dom_vagos: { rotulo: 'Domicílios vagos (%)', curto: 'vagos', cores: AZUL, pct: true,
      desc: 'Domicílios particulares permanentes vagos sobre o total de domicílios particulares do setor.' },
    pct_dom_uso_ocasional: { rotulo: 'Domicílios de uso ocasional (%)', curto: 'uso ocasional', cores: AZUL, pct: true,
      desc: 'Domicílios particulares de uso ocasional (segunda residência, por exemplo) sobre o total de domicílios particulares.' }
  };
  Object.keys(IND).forEach(function (k) {
    IND[k].breaks = CFG[k].breaks; IND[k].min = CFG[k].min; IND[k].max = CFG[k].max;
  });
  var fnum = function (v, ind) { return ind.pct ? f1(v) : fint(v); };
  var fval = function (v, ind) { return ind.pct ? f1(v) + '%' : fint(v) + ' hab/km²'; };

  var atual = 'pct_pretos_pardos';
  var op = 0.85;
  var sel = null;

  // estado inicial pela URL: #ind=pct_parda&c=sigef,rodovias
  var mi = /ind=([a-z0-9_]+)/.exec(location.hash);
  if (mi && IND[mi[1]]) { atual = mi[1]; }
  var radio = document.querySelector('input[name=ind][value=' + atual + ']');
  if (radio) { radio.checked = true; }
  var mc = /c=([a-z,]+)/.exec(location.hash);
  var camadasUrl = mc ? mc[1].split(',') : null;

  function classe(v, ind) {
    var i = 0;
    while (i < 4 && v > ind.breaks[i]) { i++; }   // limite superior inclusivo, como no QGIS
    return i;
  }
  function estilo(feat) {
    var v = feat.properties[atual];
    var sem = vazio(v);
    return {
      fillColor: sem ? '#cfcfcf' : IND[atual].cores[classe(v, IND[atual])],
      fillOpacity: op, color: '#ffffff', weight: 0.6, opacity: 0.9
    };
  }

  // ---------- mapa e camadas de fundo ----------
  var map = L.map('mapa', { preferCanvas: false, minZoom: 8, maxZoom: 18 });
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');

  // ordem de desenho (de baixo para cima)
  [['pFundo', 380], ['pSetores', 400], ['pFund', 410], ['pHidro', 420], ['pLim', 430], ['pVia', 440], ['pPts', 450]]
    .forEach(function (p) { map.createPane(p[0]).style.zIndex = p[1]; });

  var fundos = {
    osm: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, className: 'fundo-suave',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    }),
    nenhum: null
  };
  var fundoAtual = null;   // abre sem mapa de fundo e sem setores: a pessoa escolhe

  var contorno = L.geoJSON(MUN, {
    interactive: false, pane: 'pLim',
    style: { color: '#171717', weight: 2, fill: false, opacity: 0.9 }
  });

  // ponto dentro de polígono (anel externo menos buracos), coordenadas GeoJSON [lng, lat]
  function noAnel(x, y, r) {
    var d = false;
    for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
      if (((r[i][1] > y) !== (r[j][1] > y)) && (x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0])) { d = !d; }
    }
    return d;
  }
  function noPoligono(x, y, rings) {
    if (!noAnel(x, y, rings[0])) { return false; }
    for (var k = 1; k < rings.length; k++) { if (noAnel(x, y, rings[k])) { return false; } }
    return true;
  }
  function dentro(g, ll) {
    if (!g) { return false; }
    if (g.type === 'Polygon') { return noPoligono(ll.lng, ll.lat, g.coordinates); }
    if (g.type === 'MultiPolygon') { return g.coordinates.some(function (p) { return noPoligono(ll.lng, ll.lat, p); }); }
    return false;
  }
  // camadas de fundo ligadas ficam sob os setores e não recebem clique: listam-se no popup do setor
  function sobPonto(ll, semTitulo) {
    var h = '';
    CAMADAS.forEach(function (g) {
      g.itens.forEach(function (d) {
        if (!d.fundo || !ligadas[d.id] || !camadaPorId[d.id]) { return; }
        camadaPorId[d.id].eachLayer(function (l) {
          if (dentro(l.feature.geometry, ll)) { h += d.pop(l.feature.properties); }
        });
      });
    });
    if (!h) { return ''; }
    return semTitulo ? h : '<div class="sob"><div class="sob__t">Nesta posição, camadas ligadas</div>' + h + '</div>';
  }

  var porCodigo = {};
  var setores = L.geoJSON(SETORES, {
    pane: 'pSetores',
    style: estilo,
    onEachFeature: function (feat, layer) {
      porCodigo[feat.properties.CD_SETOR] = layer;
      layer.bindPopup(function (l) {
        var ll = l.getPopup().getLatLng();
        return popup(l.feature.properties) + (ll ? sobPonto(ll) : '');
      }, { maxWidth: 300 });
      if (!L.Browser.mobile) {
        layer.bindTooltip(function (l) { return dica(l.feature.properties); }, { sticky: true, direction: 'top', opacity: 0.95 });
      }
      layer.on('mouseover', function (e) {
        if (e.target !== sel) { e.target.setStyle({ weight: 2.2, color: '#171717', opacity: 1 }); }
      });
      layer.on('mouseout', function (e) { if (e.target !== sel) { setores.resetStyle(e.target); } });
    }
  }).addTo(map);
  contorno.addTo(map);

  var limMun = contorno.getBounds();
  map.setMaxBounds(limMun.pad(0.6));
  map.fitBounds(limMun);
  var URBANA = L.latLngBounds([-7.2549, -48.2687], [-7.1238, -48.1468]);

  function marcar() {
    if (sel) { sel.setStyle({ color: '#171717', weight: 2.8, opacity: 1 }); }
  }
  map.on('popupopen', function (e) {
    var src = e.popup._source;
    if (!src || !src.feature || !src.feature.properties.CD_SETOR) { return; }
    if (sel && sel !== src) { setores.resetStyle(sel); }
    sel = src; marcar();
  });
  map.on('popupclose', function () {
    if (sel) { var s = sel; sel = null; setores.resetStyle(s); }
  });

  function dica(p) {
    var v = p[atual];
    return 'Setor ' + p.CD_SETOR.slice(-6) + ' · ' + (vazio(v) ? 'sem dado' : fval(v, IND[atual]));
  }

  var COR = [['Branca', 'branca'], ['Preta', 'preta'], ['Parda', 'parda'], ['Amarela', 'amarela'], ['Indígena', 'indigena']];

  function popup(p) {
    var ind = IND[atual], v = p[atual];
    var h = '<div class="pp"><h3>Setor censitário' + (p.SITUACAO ? '<span class="tag">' + esc(p.SITUACAO) + '</span>' : '') + '</h3>';
    h += '<div class="cod">' + esc(p.CD_SETOR) + '</div>';
    if (vazio(v)) {
      h += '<div class="omit">Sem dado para este indicador: setor sem moradores, sem tabelas detalhadas ou dado omitido pelo IBGE por sigilo estatístico.</div>';
    } else {
      h += '<div class="grande">' + fnum(v, ind) + (ind.pct ? '%' : '') + '<small>' + esc(ind.curto) + '</small></div>';
    }
    if (p.pessoas > 0) {
      var tot = 0;
      COR.forEach(function (c) { if (!vazio(p[c[1]])) { tot += p[c[1]]; } });
      if (tot > 0) {
        h += '<table aria-label="Pessoas por cor ou raça">';
        COR.forEach(function (c) {
          var n = p[c[1]];
          h += '<tr><td>' + c[0] + '</td><td>';
          if (vazio(n)) { h += '<span class="nota">omitido</span></td><td>–</td></tr>'; return; }
          h += '<div class="barra"><b style="width:' + Math.min(100, n / tot * 100).toFixed(1) + '%"></b></div></td><td>' + fint(n) + '</td></tr>';
        });
        h += '</table>';
      }
      h += '<div class="rod">' + fint(p.pessoas) + ' pessoas · ' + fint(p.domicilios) + ' domicílios · ' +
        (p.AREA_KM2 || 0).toLocaleString('pt-BR') + ' km²</div>';
    } else {
      h += '<div class="rod">Setor sem moradores no Censo 2022.</div>';
    }
    return h + '</div>';
  }

  // ---------- legenda dos setores ----------
  function legenda() {
    var ind = IND[atual], cont = [0, 0, 0, 0, 0], sem = 0;
    SETORES.features.forEach(function (f) {
      var v = f.properties[atual];
      if (vazio(v)) { sem++; } else { cont[classe(v, ind)]++; }
    });
    document.getElementById('leg-titulo').textContent = ind.rotulo;
    document.getElementById('leg-desc').textContent = ind.desc;
    var suf = ind.pct ? '%' : '';
    var h = '';
    for (var i = 0; i < 5; i++) {
      var lo = i === 0 ? ind.min : ind.breaks[i - 1];
      var hi = i === 4 ? ind.max : ind.breaks[i];
      h += '<li><i style="background:' + ind.cores[i] + '"></i><span>' + fnum(lo, ind) + ' – ' + fnum(hi, ind) + suf +
        '</span><span class="n">' + cont[i] + ' setores</span></li>';
    }
    h += '<li class="sem"><i></i><span>Sem dado ou sigilo</span><span class="n">' + sem + ' setores</span></li>';
    document.getElementById('legenda').innerHTML = h;
  }

  function guardarHash() {
    var ativos = Object.keys(ligadas).filter(function (k) { return ligadas[k]; });
    try { history.replaceState(null, '', '#ind=' + atual + (ativos.length ? '&c=' + ativos.join(',') : '')); }
    catch (e) { /* iframe ou arquivo local */ }
  }

  function trocar(k) {
    atual = k;
    setores.setStyle(estilo);
    marcar();
    legenda();
    if (sel && sel.isPopupOpen()) { sel.getPopup().setContent(popup(sel.feature.properties)); }
    guardarHash();
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name=ind]'), function (r) {
    r.addEventListener('change', function () { if (r.checked) { trocar(r.value); } });
  });

  // ---------- camadas de apoio (carregadas sob demanda) ----------
  function linha(rot, pares) {
    var h = '<div class="pp"><h3>' + esc(rot) + '</h3><table class="attr">';
    pares.forEach(function (x) { if (!vazio(x[1])) { h += '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>'; } });
    return h + '</table></div>';
  }
  var cinza = '#7f7f7f';
  // vegetação: classes por região fitoecológica (cores escolhidas para se distinguirem entre si)
  var VEG = [
    ['aberta',   '#1b7837', 'Floresta Ombrófila Aberta (submontana)'],
    ['aberta_a', '#80cdc1', 'Floresta Ombrófila Aberta (aluvial)'],
    ['densa',    '#00441b', 'Floresta Ombrófila Densa'],
    ['contato',  '#8c510a', 'Contato Ombrófila / Estacional Decidual'],
    ['fes',      '#a6d96a', 'Floresta Estacional Semidecidual'],
    ['fed',      '#dfc27d', 'Floresta Estacional Decidual'],
    ['cerrado',  '#fdae61', 'Savana (Cerrado) arborizada'],
    ['parque',   '#ffe066', 'Savana parque'],
    ['encrave',  '#d73027', 'Savana / Floresta Estacional (encraves)'],
    ['agua',     '#74add1', "Corpos d'água continentais"],
    ['outros',   '#bdbdbd', 'Praias e dunas']
  ];
  function vegCls(p) {
    var r = String(p.regioes || '').toLowerCase(), f = String(p.formacoes || '').toLowerCase();
    if (r.indexOf('corpos') === 0) { return 'agua'; }
    if (r.indexOf('praias') === 0) { return 'outros'; }
    if (r.indexOf('savana /') === 0) { return 'encrave'; }
    if (r.indexOf('savana') === 0) { return f.indexOf('parque') >= 0 ? 'parque' : 'cerrado'; }
    if (r.indexOf('densa') >= 0) { return 'densa'; }
    if (r.indexOf('ombr') >= 0 && r.indexOf('/') >= 0) { return 'contato'; }
    if (r.indexOf('ombr') >= 0 && r.indexOf('aberta') >= 0) { return f.indexOf('aluvial') >= 0 ? 'aberta_a' : 'aberta'; }
    if (r.indexOf('semidecidual') >= 0) { return 'fes'; }
    if (r.indexOf('decidual') >= 0) { return 'fed'; }
    return 'outros';
  }
  // aquíferos: uma cor por unidade (SGB/CPRM); tons de roxo = fraturados, demais cores = porosos
  var AQ = [
    ['Fraturado Norte',       '#7b3294', 'Fraturado Norte (fraturado)'],
    ['Fraturado Centro-Sul',  '#c2a5cf', 'Fraturado Centro-Sul (fraturado)'],
    ['Rio das Barreiras',     '#2166ac', 'Rio das Barreiras (poroso)'],
    ['Sambaíba',              '#67a9cf', 'Sambaíba (poroso)'],
    ['Motuca',                '#1b9e77', 'Motuca (poroso)'],
    ['Pedra de Fogo',         '#a6d854', 'Pedra de Fogo (poroso)'],
    ['Poti-Piauí',            '#e6ab02', 'Poti-Piauí (poroso)'],
    ['Pimenteiras',           '#fc8d62', 'Pimenteiras (poroso)'],
    ['Cabeças',               '#e78ac3', 'Cabeças (poroso)'],
    ['Longá',                 '#8c6d31', 'Longá (poroso)']
  ];
  var AQCOR = {}; AQ.forEach(function (v) { AQCOR[v[0]] = v[1]; });
  var VEGCOR = {}; VEG.forEach(function (v) { VEGCOR[v[0]] = v[1]; });
  var CAMADAS = [
    { grupo: 'Limites e infraestrutura', itens: [
      { id: 'rodovias', rot: 'Rodovias (BR-153 em destaque)', sw: ['#b2182b', 'linha'], pane: 'pVia', on: true,
        style: function (f) {
          var p = f.properties;
          if (p.nmnomevia === 'BR-153') { return { color: '#b2182b', weight: 3.4, opacity: 1 }; }
          if (p.juris === 'Estadual') { return { color: '#ef6548', weight: 1.8, opacity: 0.95 }; }
          return { color: '#969696', weight: 1.2, opacity: 0.9 };
        },
        pop: function (p) { return linha(p.nmnomevia || 'Via sem nome', [['Jurisdição', p.juris], ['Situação', p.legenda], ['Extensão do trecho', vazio(p.extkm) ? null : f1(p.extkm) + ' km']]); } },
      { id: 'vizinhos', rot: 'Municípios vizinhos', sw: [cinza, 'contorno'], pane: 'pLim', on: true,
        style: { color: cinza, weight: 1.3, fill: false, dashArray: '6 4' }, rotulo: function (p) { return p.nm_mun; } }
    ] },
    { grupo: 'Fundiário', itens: [
      { id: 'sigef', rot: 'Sigef (parcelas certificadas)', sw: ['#e6550d', 'area'], pane: 'pFund',
        style: { color: '#e6550d', weight: 1, fillColor: '#fdae6b', fillOpacity: 0.3 },
        pop: function (p) { return linha(p.nome_area || 'Parcela Sigef', [['Código do imóvel', p.codigo_imo], ['Status', p.status], ['Situação', p.situacao_i], ['Aprovação', p.data_aprov]]); } },
      { id: 'snci', rot: 'Imóveis certificados (SNCI)', sw: ['#756bb1', 'area'], pane: 'pFund',
        style: { color: '#756bb1', weight: 1, fillColor: '#cbc9e2', fillOpacity: 0.35 },
        pop: function (p) { return linha(p.nome_imove || 'Imóvel SNCI', [['Certificado', p.num_certif], ['Data', p.data_certi], ['Área (ha)', vazio(p.qtd_area_p) ? null : String(p.qtd_area_p).replace('.', ',')]]); } },
      { id: 'terrapublica', rot: 'Terras públicas', sw: ['#e31a1c', 'area'], pane: 'pFund',
        style: { color: '#e31a1c', weight: 1.4, fillColor: '#fb9a99', fillOpacity: 0.35 },
        pop: function (p) { return linha(p.tpu_nm || 'Terra pública', []); } },
      { id: 'assentamentos', rot: 'Assentamentos', sw: ['#cc4c02', 'area'], pane: 'pFund',
        style: { color: '#cc4c02', weight: 1.2, fillColor: '#fee391', fillOpacity: 0.4 },
        pop: function (p) { return linha(p.nome_proje || 'Assentamento', [['Município', p.municipio], ['Área (ha)', vazio(p.area_hecta) ? null : String(p.area_hecta).replace('.', ',')], ['Famílias', p.num_famili], ['Forma de obtenção', p.forma_obte], ['Criação', p.data_de_cr]]); } },
      { id: 'glebas', rot: 'Glebas federais', sw: ['#8c6d31', 'contorno'], pane: 'pFund',
        style: { color: '#8c6d31', weight: 1.6, fill: false, dashArray: '7 4' },
        pop: function (p) { return linha(p.nome_gleba || 'Gleba federal', [['Certificação', p.certificac], ['Observação', p.observacao]]); } }
    ] },
    { grupo: 'Hidrografia', itens: [
      { id: 'cursos', rot: "Cursos d'água", sw: ['#2171b5', 'linha'], pane: 'pHidro',
        style: { color: '#2171b5', weight: 1.4 },
        pop: function (p) { return linha("Curso d'água", [['Comprimento', vazio(p.nucompcda) ? null : f1(p.nucompcda) + ' km'], ['Ordem', p.nuordemcda]]); } },
      { id: 'massas', rot: "Massas d'água", sw: ['#6baed6', 'area'], pane: 'pHidro',
        style: { color: '#4292c6', weight: 0.8, fillColor: '#9ecae1', fillOpacity: 0.75 },
        pop: function (p) { return linha("Massa d'água", [['Tipo', p.detipomass], ['Domínio', p.dedominial], ['Área (ha)', vazio(p.nuareaha) ? null : f1(p.nuareaha)]]); } }
    ] },
    { grupo: 'Bacias, aquíferos e vegetação (ficam sob os setores)', itens: [
      { id: 'bacias', rot: 'Bacias hidrográficas', sw: ['#2171b5', 'contorno'], pane: 'pFundo', fundo: true,
        style: { color: '#2171b5', weight: 2, fillOpacity: 0 },
        pop: function (p) { return linha('Bacia hidrográfica', [['Bacia', p.bacia], ['Área', vazio(p.area_km) ? null : f1(p.area_km) + ' km²']]); } },
      { id: 'subbacias', rot: 'Sub-bacias', sw: ['#6baed6', 'contorno'], pane: 'pFundo', fundo: true,
        style: { color: '#6baed6', weight: 1.2, fillOpacity: 0, dashArray: '5 4' },
        pop: function (p) { return linha('Sub-bacia', [['Sub-bacia', p.sub_bacia], ['Bacia', p.bacia]]); } },
      { id: 'aquiferos', rot: 'Aquíferos', sw: ['#67a9cf', 'area'], pane: 'pFundo', fundo: true,
        style: function (f) { return { color: '#ffffff', weight: 0.8, opacity: 0.9, fillColor: AQCOR[f.properties.saa_nm_aqu] || '#bdbdbd', fillOpacity: 0.7 }; },
        legenda: AQ.map(function (v) { return [v[1], v[2]]; }),
        pop: function (p) { return linha('Aquífero', [['Aquífero', p.saa_nm_aqu], ['Sistema', p.saa_nm_sis]]); } },
      { id: 'vegetacao', rot: 'Vegetação (fitoecológica)', sw: ['#a6d96a', 'area'], pane: 'pFundo', fundo: true,
        style: function (f) { return { color: '#ffffff', weight: 0.5, opacity: 0.8, fillColor: VEGCOR[vegCls(f.properties)], fillOpacity: 0.78 }; },
        legenda: VEG.map(function (v) { return [v[1], v[2]]; }),
        pop: function (p) { return linha('Vegetação', [['Região', p.regioes], ['Formação', p.formacoes]]); } }
    ] },
    { grupo: 'Pontos', itens: [
      { id: 'escolas', rot: 'Escolas', sw: ['#ff7f00', 'ponto'], pane: 'pPts', ponto: '#ff7f00',
        pop: function (p) { return linha(p.rotulo || 'Escola', []); }, tip: function (p) { return esc(p.rotulo || 'Escola'); } },
      { id: 'postos', rot: 'Postos de combustível', sw: ['#e31a1c', 'ponto'], pane: 'pPts', ponto: '#e31a1c',
        pop: function (p) { return linha(p.nome || 'Posto de combustível', [['Endereço', p.endereco], ['Bairro', p.bairro], ['Bandeira', p.prc_distri]]); } }
    ] }
  ];

  var ligadas = {};
  var camadaPorId = {};
  var elCam = document.getElementById('camadas');
  var elMsg = document.getElementById('camadas-msg');

  function swatch(sw) {
    var c = sw[0], t = sw[1];
    if (t === 'linha') { return '<i class="sw sw--linha" style="background:' + c + '"></i>'; }
    if (t === 'contorno') { return '<i class="sw sw--contorno" style="border-color:' + c + '"></i>'; }
    if (t === 'ponto') { return '<i class="sw sw--ponto" style="background:' + c + '"></i>'; }
    return '<i class="sw sw--area" style="background:' + c + '33;border-color:' + c + '"></i>';
  }

  function construir(def, dados) {
    var opc = { pane: def.pane };
    if (def.style) { opc.style = def.style; }
    if (def.ponto) {
      opc.pointToLayer = function (f, ll) {
        return L.circleMarker(ll, { pane: def.pane, radius: 5, color: '#ffffff', weight: 1.2, fillColor: def.ponto, fillOpacity: 0.95 });
      };
    }
    opc.onEachFeature = function (f, l) {
      if (def.fundo) { l.bindPopup(function (x) { return sobPonto(x.getPopup().getLatLng(), true) || def.pop(f.properties); }, { maxWidth: 300 }); }
      else if (def.pop) { l.bindPopup(function () { return def.pop(f.properties); }, { maxWidth: 300 }); }
      if (def.tip && !L.Browser.mobile) { l.bindTooltip(def.tip(f.properties), { sticky: true, opacity: 0.95 }); }
      if (def.rotulo && f.properties && !vazio(def.rotulo(f.properties))) {
        l.bindTooltip(esc(def.rotulo(f.properties)), { permanent: true, direction: 'center', className: 'rotulo-mun', opacity: 1 });
      }
    };
    return L.geoJSON(dados, opc);
  }

  function carregar(def, depois) {
    if (window.NEVS_L[def.id]) { depois(); return; }
    elMsg.textContent = 'Carregando ' + def.rot.toLowerCase() + '…';
    var s = document.createElement('script');
    s.src = 'data/' + def.id + '.js';
    s.onload = function () { elMsg.textContent = ''; depois(); };
    s.onerror = function () { elMsg.textContent = 'Não foi possível carregar a camada ' + def.rot + '.'; ligadas[def.id] = false; var cb = document.getElementById('c-' + def.id); if (cb) { cb.checked = false; } };
    document.head.appendChild(s);
  }

  function ligar(def, sim) {
    var lg = document.getElementById('leg-' + def.id); if (lg) { lg.hidden = !sim; }
    if (!sim) {
      if (camadaPorId[def.id]) { map.removeLayer(camadaPorId[def.id]); }
      ligadas[def.id] = false; guardarHash(); return;
    }
    ligadas[def.id] = true;
    carregar(def, function () {
      if (!ligadas[def.id]) { return; }
      if (!camadaPorId[def.id]) { camadaPorId[def.id] = construir(def, window.NEVS_L[def.id]); }
      camadaPorId[def.id].addTo(map);
      guardarHash();
    });
  }

  var htmlCam = '';
  CAMADAS.forEach(function (g) {
    htmlCam += '<fieldset class="grupo"><legend>' + esc(g.grupo) + '</legend>';
    g.itens.forEach(function (d) {
      var ligado = camadasUrl ? camadasUrl.indexOf(d.id) >= 0 : !!d.on;
      d.inicial = ligado;
      htmlCam += '<label class="cam"><input type="checkbox" id="c-' + d.id + '" data-id="' + d.id + '"' + (ligado ? ' checked' : '') + '>' +
        swatch(d.sw) + '<span>' + esc(d.rot) + '</span></label>';
      if (d.legenda) {
        htmlCam += '<ul class="leg-cam" id="leg-' + d.id + '"' + (ligado ? '' : ' hidden') + '>';
        d.legenda.forEach(function (x) { htmlCam += '<li><i style="background:' + x[0] + '"></i>' + esc(x[1]) + '</li>'; });
        htmlCam += '</ul>';
      }
    });
    htmlCam += '</fieldset>';
  });
  elCam.innerHTML = htmlCam;
  CAMADAS.forEach(function (g) {
    g.itens.forEach(function (d) {
      document.getElementById('c-' + d.id).addEventListener('change', function (e) { ligar(d, e.target.checked); });
      if (d.inicial) { ligar(d, true); }
    });
  });

  // ---------- navegação e aparência ----------
  function irMunicipio() { map.fitBounds(limMun); }
  function irCidade() { map.fitBounds(URBANA); }
  document.getElementById('b-mun').addEventListener('click', irMunicipio);
  document.getElementById('b-urb').addEventListener('click', irCidade);

  var atalhos = L.control({ position: 'topleft' });
  atalhos.onAdd = function () {
    var d = L.DomUtil.create('div', 'leaflet-bar atalhos');
    d.innerHTML = '<button type="button" id="a-mun">Município</button><button type="button" id="a-urb">Cidade</button>';
    L.DomEvent.disableClickPropagation(d);
    d.querySelector('#a-mun').addEventListener('click', irMunicipio);
    d.querySelector('#a-urb').addEventListener('click', irCidade);
    return d;
  };
  atalhos.addTo(map);

  document.getElementById('fundo').addEventListener('change', function (e) {
    if (fundoAtual) { map.removeLayer(fundoAtual); }
    fundoAtual = fundos[e.target.value];
    if (fundoAtual) { fundoAtual.addTo(map); fundoAtual.bringToBack(); }
  });
  document.getElementById('opac').addEventListener('input', function (e) {
    op = e.target.value / 100; setores.setStyle(estilo); marcar();
  });
  document.getElementById('c-set').addEventListener('change', function (e) {
    var on = e.target.checked;
    if (on) { setores.addTo(map); } else { map.closePopup(); map.removeLayer(setores); }
    Array.prototype.forEach.call(document.querySelectorAll('input[name=ind]'), function (r) { r.disabled = !on; });
    document.getElementById('bloco-ind').classList.toggle('off', !on);
    document.getElementById('bloco-leg').hidden = !on;
    document.getElementById('opac').disabled = !on;
  });
  document.getElementById('c-mun').addEventListener('change', function (e) {
    if (e.target.checked) { contorno.addTo(map); } else { map.removeLayer(contorno); }
  });

  document.getElementById('busca').addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = document.getElementById('busca-msg');
    var q = document.getElementById('q').value.replace(/\D/g, '');
    if (q.length < 3) { msg.textContent = 'Digite pelo menos 3 dígitos do código.'; return; }
    var achados = Object.keys(porCodigo).filter(function (c) { return c === q || c.slice(-q.length) === q; });
    if (achados.length === 0) { msg.textContent = 'Nenhum setor encontrado com esse código.'; return; }
    if (achados.length > 1) { msg.textContent = achados.length + ' setores encontrados. Digite mais dígitos.'; return; }
    msg.textContent = '';
    var l = porCodigo[achados[0]];
    var cs = document.getElementById('c-set');
    if (!cs.checked) { cs.checked = true; cs.dispatchEvent(new Event('change')); }
    map.fitBounds(l.getBounds(), { maxZoom: 17 });
    l.openPopup();
  });

  legenda();
  document.getElementById('c-set').dispatchEvent(new Event('change'));   // setores começam desligados
})();
