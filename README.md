# Araguaína em Dados · NEVS (versão 2)

Webmapa estático (Leaflet) de Araguaína (TO): Censo 2022 por setor censitário, com 9 indicadores, e camadas de apoio (fundiário, hidrografia, rodovias, vegetação). Não precisa de servidor nem de banco de dados.

## Estrutura
```
index.html          página
css/style.css       estilo (paleta NEVS: #79b499, #171717, #f7f4e9)
css/camadas.css     estilo do painel de camadas
js/app.js           lógica do mapa, classes, legendas, popups, busca
data/config.js      limites das classes de cada indicador (quantis)
data/setores.js     setores + indicadores (carregado ao abrir)
data/municipio.js   contorno do município (carregado ao abrir)
data/<camada>.js    camadas de apoio, carregadas só quando a pessoa liga a camada
lib/                Leaflet 1.9.4 (cópia local, licença BSD-2)
```

## Ver no seu computador
Dê dois cliques em `index.html`. Os dados são arquivos `.js`, então não precisa de servidor. O mapa de fundo precisa de internet (e o OpenStreetMap pode recusar o carregamento quando a página é aberta direto do disco; no site publicado funciona).

## Indicadores dos setores
Cor ou raça: pretos e pardos, pardos, pretos, brancos. Alfabetização: alfabetizados de 15 anos ou mais. População e domicílios: densidade (hab/km²), % de domicílios ocupados, vagos e de uso ocasional. Classes por quantis (5 classes com quantidades parecidas de setores), calculadas só com os setores que têm dado, os mesmos limites do projeto QGIS `araguainaemdados_v2_estilizado.qgz`.
Os valores "X" do IBGE (sigilo estatístico) viram **vazio**, e não zero. Aparecem em cinza.

## Camadas de apoio e procedência
Os limites foram simplificados para o mapa abrir rápido. **Não substituem a base original** em análise técnica ou jurídica. A procedência abaixo vem dos nomes de arquivo; o órgão produtor e a data de atualização de várias bases ainda precisam ser confirmados antes de citar como fonte oficial.

| Camada no mapa | Arquivo de origem (em `dados_mapas`) | Órgão produtor e data |
|---|---|---|
| Sigef | `SIGEF_CAR/Sigef Brasil_TO` | provavelmente INCRA; data a confirmar |
| Imóveis certificados (SNCI) | `SIGEF_CAR/Imóvel certificado SNCI Brasil_TO` | provavelmente INCRA; data a confirmar |
| Assentamentos | `SIGEF_CAR/Assentamento Brasil_TO` | provavelmente INCRA (campo `cd_sipra`); data a confirmar |
| Terras públicas | `SIGEF_CAR/GEOFT_TERRA_PUBLICA` | a confirmar |
| Glebas federais | `SIGEF_CAR/glebas_federais` | a confirmar |
| Cursos e massas d'água | `HIDROGRAFIA/curso-dagua`, `HIDROGRAFIA/massa-dagua` (BHO) | a confirmar |
| Bacias, sub-bacias (2012) e aquíferos | `HIDROGRAFIA/...` (SAD69, reprojetados) | a confirmar |
| Rodovias | `RODOVIAS/rodovias_2019` | a confirmar |
| Municípios vizinhos | `DELIMITACOES/Centro_Norte_To` | a confirmar |
| Vegetação (fitoecológica) | `VEGETACAO/fitoecologico_1` (SAD69, reprojetado) | a confirmar |
| Postos de combustível | `Postos de Combustivel-zip` | a confirmar |
| Escolas | `KML_KMZ/ESCOLAS.kmz` (nomes lidos do campo `name` do KMZ; 84 de 84 com nome) | a confirmar |

Conferência visual do datum SAD69 (bacias, sub-bacias, aquíferos e vegetação) ainda pendente no QGIS.

## O que **não** está neste mapa, de propósito
- **Cadastro fiscal (bairros e loteamentos):** só entra com autorização do DGT/Sefaz.
- **Ruas do TopoVision:** base de terceiros, publicação não confirmada. O mapa de fundo (OSM) já mostra as ruas.
- **Mancha urbana:** vem de `DADOS_CLIENTES` e a tabela de atributos traz valores de débito. Não publicar sem confirmar a origem; se entrar, só a geometria, sem atributos.
- **CAR (Cadastro Ambiental Rural):** fora por decisão do projeto (211 MB, não é a mesma base do Sigef).
- **Ortoimagem:** fora por ora.
- **Campos removidos dos pontos:** nos postos de combustível o arquivo traz CNPJ/CPF, razão social, e-mail e telefone; só nome, endereço, bairro e bandeira foram exportados.
- Os nomes de áreas e imóveis do Sigef, SNCI e assentamentos vêm do próprio arquivo baixado e foram mantidos.

## Publicar no GitHub Pages (mesmo repositório da v1, mesmo endereço)
Repositório: `NEVS-maps/araguaina-em-dados`, endereço `https://nevs-maps.github.io/araguaina-em-dados/` (conferir na tela do Pages).
1. Guarde a v1: a pasta `05_saidas/webmap` continua intacta no computador. No GitHub, o histórico do repositório também guarda a versão anterior.
2. No repositório, envie o conteúdo desta pasta (`index.html`, `css`, `js`, `data`, `lib`, `README.md`, `LICENSE`, `.nojekyll`), sobrescrevendo os arquivos de mesmo nome.
3. **Apague do repositório os arquivos da v1 que a v2 não usa:** `data/dados.js`, `data/municipio.geojson` e `data/setores_censo2022.geojson`. Eles ficam publicados e acessíveis pelo link se não forem apagados.
4. Aguarde o build do Pages e abra o endereço. Teste o fundo do OpenStreetMap, as camadas e os popups no celular.
O tamanho total é de cerca de 4,5 MB; as camadas de apoio só são baixadas quando ligadas. Links antigos com `#ind=pct_preta_parda` não existem mais; o novo nome é `pct_pretos_pardos`.

## Incorporar no site Wix
Adicionar elementos → Incorporar código → Incorporações populares → Incorporar um site → colar a URL HTTPS. O elemento é um iframe e não é responsivo: confira no celular.

## Atualizar os dados
Os dados vêm dos GeoPackages em `02_dados_tratados/`. O script `04_metadados/scripts_v2/export_web.py` regenera `data/*.js` (WGS84, simplificado, campos selecionados, acentos corrigidos).

## Licença
Conteúdo, mapa e código próprios da NEVS: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.pt-br). Pode usar e adaptar, inclusive comercialmente, citando **NEVS | Geoprocessamento e Produção de Mapas** e indicando se houve alterações.
Dados de origem: IBGE, Censo Demográfico 2022 (dados públicos); demais camadas conforme a tabela acima. A biblioteca Leaflet em `lib/` segue a licença própria dela (BSD-2, ver `lib/LEAFLET-LICENSE.txt`). Mapa de fundo: © colaboradores do OpenStreetMap.
