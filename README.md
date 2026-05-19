# Site — Pesquisa AI Agro Sorriso/MT

Site estático (vanilla HTML + CSS + JS, sem build) para navegar pelos 8 documentos da pesquisa e as 10 oportunidades de forma interativa.

## Como abrir

### Opção 1 — Script (recomendado)
```bash
./run.sh
```
Inicia servidor local em `http://localhost:8765` e tenta abrir o navegador automaticamente.

### Opção 2 — Manual
```bash
cd site
python3 -m http.server 8765
# Abra no navegador: http://localhost:8765
```

### Opção 3 — Abrir direto o `index.html` (file://)
Funciona porque todos os docs estão embutidos em `docs.js` via base64-like JSON. Apenas dê duplo-clique em `index.html`. **Recomendado se você só quer ler** — sem ferramentas, sem terminal.

## Estrutura

```
site/
├── index.html             # Shell HTML
├── styles.css             # Design system (tokens em :root, fácil reskinnar)
├── app.js                 # SPA: roteamento, render, drawer de oportunidades, parser MD
├── opportunities.js       # As 10 oportunidades estruturadas (problema, solução, score breakdown, etc.)
├── docs.js                # Bundle gerado: todos os MDs como strings JS
├── build_docs.py          # Regera docs.js a partir de docs/ (rode após editar MDs)
├── docs/                  # Cópia dos arquivos .md (fonte de verdade)
└── run.sh                 # Script de inicialização (servidor + abre browser)
```

## Funcionalidades

- **Visão Geral (home)** — KPIs principais, top 4 oportunidades, perfil do prefeito + presidente do Sindicato, índice de documentos.
- **Briefing Executivo** — markdown renderizado, com botão de imprimir.
- **Oportunidades (Top 10)** — grid de cards com rank, score (colorido por faixa), categoria, tags, mercado endereçável e time-to-value. **Clique em qualquer card** → abre drawer lateral (~900px) com **visão aprofundada**:
  - Problema (dor concreta)
  - Solução com AI
  - Por que nós podemos fazer
  - Concorrência nominal (linha-a-linha)
  - Como nos diferenciamos
  - Detalhamento de mercado (cálculo)
  - Score breakdown com barras (5 dimensões: dor, viabilidade, mercado, concorrência, revenue)
  - Modelo de revenue, complexidade, prazos
- **Tabs por relatório** — todos os 6 relatórios + síntese + README, com markdown renderizado (tabelas, listas, blockquotes, links).
- **Roteamento via hash** — URL muda quando você navega; pode compartilhar links diretos:
  - `#opp-1` abre direto a oportunidade #1
  - `#briefing` abre direto o briefing
  - `#sintese` abre a síntese, etc.
- **Mobile-responsive** — sidebar vira menu hamburger, grid colapsa.

## Design system

Tokens centralizados em `styles.css` no `:root`. Para reskinnar:
- Cores: `--accent`, `--gold`, `--bg-0/1/2/3`, `--text-primary/secondary/tertiary`
- Tipografia: `--font-display`, `--font-body`, `--font-mono`
- Raios, sombras, espaçamentos

**Nota**: o design system atual é um placeholder profissional ("agro premium" dark mode com verde folha + dourado soja). Quando você me passar o arquivo de design system real, é trivial reskinnar trocando os tokens.

## Editar conteúdo

1. Para mudar **texto de um relatório**: edite o `.md` em `docs/` e rode `python3 build_docs.py` para regerar `docs.js`. Recarregue a página.
2. Para mudar **uma oportunidade**: edite `opportunities.js` diretamente.
3. Para mudar **a home, tabs ou layout**: edite `app.js`.

## Tech

- 100% vanilla — sem React, sem build, sem dependências npm
- Parser de markdown próprio (~140 linhas) com suporte a tabelas GFM, blockquotes, listas, code, links
- Funciona em qualquer navegador moderno (Chrome, Safari, Firefox, Edge)
- ~430 KB total (375 KB são os MDs em si)
