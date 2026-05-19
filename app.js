/* ===========================================================
   Pesquisa AI Agro Sorriso — SPA
   - Renderiza tabs (cada MD), home dashboard e detalhe de oportunidades
   - Markdown parser inline (sem dependências externas)
   =========================================================== */

// ---------- Tiny Markdown parser ----------
// Suporta: headings, p, bold/italic, links, lists (ul/ol), tables (GFM),
// blockquote, hr, inline code, code block, e linhas em branco.
function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function inline(text) {
  // Inline code
  text = text.replace(/`([^`]+)`/g, (m, c) => `<code>${escapeHtml(c)}</code>`);
  // Bold
  text = text.replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  // Italic (avoid inside bold by being lazy)
  text = text.replace(/(?<!\*)\*([^\*\n]+)\*(?!\*)/g, '<em>$1</em>');
  text = text.replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>');
  // Links [text](url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  // Bare URLs (very simple, only http/https, only outside tags)
  text = text.replace(/(^|[\s])(https?:\/\/[^\s<)]+)/g,
    (m, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url}</a>`);
  return text;
}

function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let i = 0;
  let inCode = false;
  let codeLang = '';
  let codeBuf = [];

  function flushParagraph(buf) {
    if (buf.length) {
      html += '<p>' + inline(buf.join(' ')) + '</p>';
    }
  }

  let paragraphBuf = [];

  while (i < lines.length) {
    let line = lines[i];

    // Code fence
    if (/^```/.test(line)) {
      if (!inCode) {
        flushParagraph(paragraphBuf); paragraphBuf = [];
        inCode = true;
        codeLang = line.slice(3).trim();
        codeBuf = [];
      } else {
        html += `<pre><code class="lang-${codeLang}">${escapeHtml(codeBuf.join('\n'))}</code></pre>`;
        inCode = false; codeBuf = []; codeLang = '';
      }
      i++; continue;
    }
    if (inCode) { codeBuf.push(line); i++; continue; }

    // Blank line: close paragraph
    if (/^\s*$/.test(line)) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      i++; continue;
    }

    // HR
    if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line)) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      html += '<hr>';
      i++; continue;
    }

    // Heading
    const hMatch = line.match(/^(#{1,6})\s+(.+)/);
    if (hMatch) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      const lvl = hMatch[1].length;
      html += `<h${lvl}>${inline(hMatch[2].trim())}</h${lvl}>`;
      i++; continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      let buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      html += '<blockquote>' + renderMarkdown(buf.join('\n')) + '</blockquote>';
      continue;
    }

    // Table (GFM)
    if (i + 1 < lines.length && /^\|.+\|/.test(line) && /^\|?[\s\-:|]+\|/.test(lines[i+1])) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      const headerCells = line.split('|').filter((c, idx, arr) => !(idx === 0 && c === '') && !(idx === arr.length-1 && c === '')).map(s => s.trim());
      i += 2; // skip separator
      const rows = [];
      while (i < lines.length && /^\|.+\|/.test(lines[i])) {
        const cells = lines[i].split('|').filter((c, idx, arr) => !(idx === 0 && c === '') && !(idx === arr.length-1 && c === '')).map(s => s.trim());
        rows.push(cells);
        i++;
      }
      html += '<table><thead><tr>';
      headerCells.forEach(c => html += `<th>${inline(c)}</th>`);
      html += '</tr></thead><tbody>';
      rows.forEach(r => {
        html += '<tr>';
        r.forEach(c => html += `<td>${inline(c)}</td>`);
        html += '</tr>';
      });
      html += '</tbody></table>';
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      let buf = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i++;
      }
      html += '<ul>' + buf.map(item => '<li>' + inline(item) + '</li>').join('') + '</ul>';
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      flushParagraph(paragraphBuf); paragraphBuf = [];
      let buf = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      html += '<ol>' + buf.map(item => '<li>' + inline(item) + '</li>').join('') + '</ol>';
      continue;
    }

    // Paragraph accumulation
    paragraphBuf.push(line);
    i++;
  }
  flushParagraph(paragraphBuf);
  return html;
}

// ---------- Doc loading (GitHub raw or bundled docs.js) ----------
const REPO_RAW = 'https://raw.githubusercontent.com/bernardoxlima/pesquisa-ai-agro-sorriso/main';
const DOC_CACHE = {};

function getDocMeta(key) {
  const map = {
    readme:       { label: 'README',                   icon: '📖', filename: 'docs/README.md' },
    briefing:     { label: 'Briefing Executivo',       icon: '🎯', filename: 'docs/08-briefing-executivo.md' },
    sintese:      { label: 'Síntese & Oportunidades',  icon: '💎', filename: 'docs/07-sintese-oportunidades.md' },
    contexto:     { label: 'Sorriso & Dores',          icon: '📍', filename: 'docs/06-contexto-sorriso-dores.md' },
    concorrentes: { label: 'Concorrentes',             icon: '🗺️', filename: 'docs/05-mapeamento-concorrentes.md' },
    pecuaria:     { label: 'Pecuária / ILPF / Carbono',icon: '🐂', filename: 'docs/04-ai-pecuaria-ilp.md' },
    comercial:    { label: 'Comercialização & Gestão', icon: '💰', filename: 'docs/03-ai-comercializacao-gestao.md' },
    logistica:    { label: 'Pós-Colheita & Logística', icon: '🚛', filename: 'docs/02-ai-pos-colheita-logistica.md' },
    campo:        { label: 'AI no Campo',              icon: '🌱', filename: 'docs/01-ai-producao-campo.md' },
  };
  return map[key] || null;
}

async function loadDoc(key) {
  if (DOC_CACHE[key]) return DOC_CACHE[key];
  // Try bundled docs.js first (local dev)
  if (window.DOCS && window.DOCS[key]) {
    DOC_CACHE[key] = window.DOCS[key].content;
    return DOC_CACHE[key];
  }
  // Fetch from GitHub raw (production)
  const meta = getDocMeta(key);
  if (!meta) return '# Documento não encontrado';
  const url = `${REPO_RAW}/${meta.filename}`;
  try {
    const res = await fetch(url);
    const text = await res.text();
    DOC_CACHE[key] = text;
    return text;
  } catch (e) {
    return `# Erro ao carregar documento\n\nNão foi possível buscar \`${url}\`.\n\nTente recarregar a página.`;
  }
}

function docMetaFor(key) {
  if (window.DOCS && window.DOCS[key]) return window.DOCS[key];
  return getDocMeta(key) || { label: key, icon: '📄', filename: key };
}

// ---------- App State ----------
const state = {
  currentTab: 'home',
  currentOpp: null,
};

const TABS = [
  { key: 'home',        label: 'Visão Geral',             icon: '⊞', badge: null },
  { key: 'briefing',    label: 'Briefing Executivo',      icon: '🎯', badge: 'PRINT', docKey: 'briefing' },
  { key: 'opportunities', label: 'Oportunidades',         icon: '💎', badge: 'TOP 10' },
  { key: 'sintese',     label: 'Síntese Estratégica',     icon: '🧭', docKey: 'sintese' },
  { key: 'contexto',    label: 'Sorriso & Dores',         icon: '📍', docKey: 'contexto' },
  { key: 'concorrentes',label: 'Concorrentes',            icon: '🗺️', docKey: 'concorrentes' },
  { key: 'comercial',   label: 'Comercialização & Gestão',icon: '💰', docKey: 'comercial' },
  { key: 'logistica',   label: 'Pós-Colheita & Logística',icon: '🚛', docKey: 'logistica' },
  { key: 'campo',       label: 'AI no Campo',             icon: '🌱', docKey: 'campo' },
  { key: 'pecuaria',    label: 'Pecuária / ILPF / Carbono',icon:'🐂', docKey: 'pecuaria' },
  { key: 'readme',      label: 'README',                  icon: '📖', docKey: 'readme' },
];

// ---------- Renderers ----------
function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function renderSidebar() {
  const sidebar = $('#sidebar-nav');
  sidebar.innerHTML = `
    <div class="nav-section">
      <div class="nav-section-label">Reunião</div>
      ${TABS.slice(0, 3).map(t => navItemHtml(t)).join('')}
    </div>
    <div class="nav-section">
      <div class="nav-section-label">Pesquisa</div>
      ${TABS.slice(3, 10).map(t => navItemHtml(t)).join('')}
    </div>
    <div class="nav-section">
      <div class="nav-section-label">Documentação</div>
      ${TABS.slice(10).map(t => navItemHtml(t)).join('')}
    </div>
  `;
  $$('.nav-item').forEach(el => {
    el.addEventListener('click', () => switchTab(el.dataset.tab));
  });
}
function navItemHtml(t) {
  const active = state.currentTab === t.key ? 'active' : '';
  return `<div class="nav-item ${active}" data-tab="${t.key}">
    <span class="nav-icon">${t.icon}</span>
    <span>${t.label}</span>
    ${t.badge ? `<span class="nav-badge">${t.badge}</span>` : ''}
  </div>`;
}

function scoreColor(score) {
  if (score >= 85) return 'var(--color-amber-dark)';   // top tier — amber-dark
  if (score >= 75) return 'var(--color-amber)';        // strong — amber
  if (score >= 65) return 'var(--color-coral)';        // medium — coral
  if (score >= 55) return 'var(--color-text-muted)';   // weaker
  return 'var(--color-text-subtle)';
}

async function renderMain() {
  const main = $('#main-content');
  if (state.currentTab === 'home') {
    main.innerHTML = homeHtml();
  } else if (state.currentTab === 'opportunities') {
    main.innerHTML = opportunitiesHtml();
  } else {
    const tab = TABS.find(t => t.key === state.currentTab);
    if (tab && tab.docKey) {
      main.innerHTML = docLoadingHtml(tab);
      const content = await loadDoc(tab.docKey);
      main.innerHTML = docHtml(tab, content);
    } else {
      main.innerHTML = '<div class="empty-state">Aba não encontrada.</div>';
    }
  }

  // Wire opportunity cards
  $$('.opp-card').forEach(el => {
    el.addEventListener('click', () => openOpp(parseInt(el.dataset.oppId, 10)));
  });
}

function homeHtml() {
  return `
    <div class="hero">
      <div class="hero-eyebrow">Briefing de reunião · Sorriso/MT · Maio 2026</div>
      <h1 class="hero-title">AI no agro do <span class="accent">maior produtor</span> de soja do mundo — e o que fazer <span class="coral">na próxima semana</span>.</h1>
      <p class="hero-sub">
        Pesquisa massiva consolidada para a reunião com o Sindicato Rural de Sorriso (Diogo Damiani) e o
        prefeito Alei Fernandes. 50 mil palavras, 10 oportunidades rankeadas, um plano de entrada.
      </p>
      <div class="hero-cta-row">
        <button class="btn btn-primary" onclick="switchTab('opportunities')">
          Ver as 10 oportunidades
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>
        </button>
        <button class="btn btn-secondary" onclick="switchTab('briefing')">
          Briefing executivo
        </button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat accent">
        <div class="stat-label">PIB Agrícola Sorriso 2024</div>
        <div class="stat-value accent">R$ 8,3 bi</div>
        <div class="stat-sub">Maior do Brasil · IBGE/MAPA</div>
      </div>
      <div class="stat warn">
        <div class="stat-label">Queda margem da soja</div>
        <div class="stat-value warn">−47,6%</div>
        <div class="stat-sub">R$ 2.325 → R$ 1.219/ha · CNA/Cepea</div>
      </div>
      <div class="stat coral">
        <div class="stat-label">Aquisição Solinftec</div>
        <div class="stat-value coral">US$ 890M</div>
        <div class="stat-sub">John Deere · 10/mai/2026</div>
      </div>
      <div class="stat warn">
        <div class="stat-label">RJs no agro 2025</div>
        <div class="stat-value warn">~2 mil</div>
        <div class="stat-sub">Recorde histórico · MT liderou</div>
      </div>
      <div class="stat accent">
        <div class="stat-label">Custo logístico</div>
        <div class="stat-value accent">US$ 88,90/ton</div>
        <div class="stat-sub">Sorriso → Santos · ESALQ-LOG</div>
      </div>
      <div class="stat">
        <div class="stat-label">Soja MT 25/26</div>
        <div class="stat-value">51,6 mi ton</div>
        <div class="stat-sub">3º maior produtor mundial se fosse país</div>
      </div>
    </div>

    <div class="section">
      <div class="section-header">
        <div class="section-title-group">
          <div class="eyebrow">01 — As âncoras</div>
          <h2 class="section-title">As 4 oportunidades-âncora</h2>
          <p class="section-desc">As mais demonstráveis na reunião. Chassi do pitch sugerido — clique em qualquer card para a visão aprofundada.</p>
        </div>
        <a class="btn-link" onclick="switchTab('opportunities')">
          Ver todas as 10
          <span class="arrow">→</span>
        </a>
      </div>
      <div class="opp-grid">
        ${[1, 2, 3, 4].map(rank => oppCardHtml(window.OPPORTUNITIES.find(o => o.rank === rank))).join('')}
      </div>
    </div>

    <div class="section">
      <div class="section-header">
        <div class="section-title-group">
          <div class="eyebrow">02 — Conhecendo a sala</div>
          <h2 class="section-title">Quem está do outro lado da mesa</h2>
          <p class="section-desc">As pessoas e a entidade. Use os nomes na abertura — produtor de MT valoriza precisão.</p>
        </div>
      </div>
      <div class="opp-grid">
        <div class="profile-card amber">
          <div class="opp-card-top">
            <div style="flex:1;">
              <div class="opp-category">Sindicato Rural · Canal #1</div>
              <div class="opp-card-title">Diogo Damiani</div>
            </div>
            <div class="profile-card-icon">🌾</div>
          </div>
          <div class="opp-tagline">
            <strong>Presidente do Sindicato Rural de Sorriso</strong> (mandato 2025-2027). Vice: Ilson José Redivo.
            Lidera ~400 produtores associados. Vinculado ao Sistema Famato.
            Entidade organiza o Sorriso Show, Dias de Campo e cursos Senar.
          </div>
          <div class="opp-tags">
            <span class="tag">Canal local primário</span>
            <span class="tag">~400 associados</span>
            <span class="tag">Famato</span>
          </div>
        </div>
        <div class="profile-card">
          <div class="opp-card-top">
            <div style="flex:1;">
              <div class="opp-category">Prefeitura · Apoio institucional</div>
              <div class="opp-card-title">Alei Fernandes</div>
            </div>
            <div class="profile-card-icon">🏛️</div>
          </div>
          <div class="opp-tagline">
            <strong>Prefeito de Sorriso</strong> (UNIÃO Brasil), mandato 2025-2028.
            Técnico agrícola e empresário, natural de SC.
            Eleito em 1º turno com 51,33%. Vice: Acácio Ambrosini. <em>Fala a língua do produtor.</em>
          </div>
          <div class="opp-tags">
            <span class="tag">Técnico agrícola</span>
            <span class="tag">UNIÃO Brasil</span>
            <span class="tag">2025-2028</span>
          </div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-header">
        <div class="section-title-group">
          <div class="eyebrow">03 — Pesquisa primária</div>
          <h2 class="section-title">8 documentos · 50.096 palavras</h2>
          <p class="section-desc">Tudo que foi consolidado pra montar o briefing. Toda afirmação numérica está referenciada à fonte.</p>
        </div>
      </div>
      <div class="opp-grid">
        ${TABS.filter(t => t.docKey && t.key !== 'readme').map(t => `
          <div class="opp-card" onclick="switchTab('${t.key}')">
            <div class="opp-card-top">
              <div style="flex:1;">
                <div class="opp-category">${t.key === 'briefing' ? 'Leitura na véspera' : 'Relatório de pesquisa'}</div>
                <div class="opp-card-title">${t.label}</div>
              </div>
              <div class="opp-score" style="border-color: var(--color-amber); color: var(--color-amber-dark); font-size:1.5rem;">${t.icon}</div>
            </div>
            <div class="opp-tagline">${docTeaser(t.docKey)}</div>
            <div class="opp-card-meta">
              <div class="opp-meta-item">
                <span class="opp-meta-label">Tamanho</span>
                <span class="opp-meta-value">${docWordCount(t.docKey).toLocaleString('pt-BR')} palavras</span>
              </div>
              <div class="opp-meta-item">
                <span class="opp-meta-label">Arquivo</span>
                <span class="opp-meta-value" style="font-family: var(--font-mono); font-size: 0.7rem;">${(getDocMeta(t.docKey)||{}).filename || t.docKey}</span>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function docWordCount(key) {
  if (window.DOCS && window.DOCS[key]) return window.DOCS[key].content.trim().split(/\s+/).length;
  const sizes = { briefing: 2545, sintese: 9676, contexto: 5510, concorrentes: 7711, pecuaria: 5241, comercial: 7571, logistica: 5658, campo: 5184, readme: 1000 };
  return sizes[key] || 5000;
}
function docTeaser(key) {
  const teasers = {
    briefing: 'Roteiro de 45 min, 10 perguntas-resposta, próximos passos concretos. Tudo que você precisa ler na noite anterior.',
    sintese: 'O documento-mestre. Top 10 oportunidades rankeadas com 11 campos cada, mapa de maturidade AI, análise competitiva, roadmap 12 meses.',
    contexto: 'Perfil de Sorriso/MT, top 10 dores reais, custo de produção detalhado, perfil dos grandes grupos (Bom Futuro, Amaggi, SLC), eventos locais.',
    concorrentes: '57 empresas mapeadas com pricing, funding, presença em MT. 10 gaps identificados onde nós podemos ganhar.',
    pecuaria: 'Pecuária de precisão, ILPF, algodão em MT, carbono e ESG. Mercado regulado pela Lei 15.042/2024.',
    comercial: 'Fintechs (TerraMagna, Agrolend, Traive), ERPs (Aegro, TOTVS), trading desks, agrônomo digital. Onde o dinheiro é ganho ou perdido.',
    logistica: 'EUDR, silos, BR-163, Ferrogrão, Arco Norte, rastreabilidade. Da colheita ao porto.',
    campo: 'Agricultura de precisão, satélites, drones, smart spraying, detecção de pragas. O estado da arte da Solinftec, John Deere, Bayer e Syngenta.',
    readme: 'Índice consolidado: ordem de leitura recomendada e os 3 fatos que você precisa ter na cabeça.',
  };
  return teasers[key] || '';
}

function oppCardHtml(opp) {
  return `
    <div class="opp-card" data-opp-id="${opp.id}">
      <div class="opp-card-top">
        <div style="flex:1;">
          <div class="opp-rank">№ ${opp.rank.toString().padStart(2, '0')} · ${opp.category}</div>
          <div class="opp-card-title">${opp.name}</div>
        </div>
        <div class="opp-score" style="border-color: ${scoreColor(opp.score)}; color: ${scoreColor(opp.score)};">${opp.score}</div>
      </div>
      <div class="opp-tagline">${opp.tagline}</div>
      <div class="opp-tags">
        ${opp.tags.map(t => `<span class="tag">${t}</span>`).join('')}
      </div>
      <div class="opp-card-meta">
        <div class="opp-meta-item">
          <span class="opp-meta-label">Mercado endereçável</span>
          <span class="opp-meta-value">${opp.market}</span>
        </div>
        <div class="opp-meta-item">
          <span class="opp-meta-label">Time to value</span>
          <span class="opp-meta-value">${opp.time}</span>
        </div>
      </div>
    </div>
  `;
}

function opportunitiesHtml() {
  const opps = window.OPPORTUNITIES;
  return `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-eyebrow">Top 10 · Rankeadas</div>
        <h1 class="page-title">Oportunidades de AI <em style="color: var(--color-amber-dark); font-family: var(--font-display);">em Sorriso/MT</em></h1>
        <p class="page-subtitle">
          Rankeadas por dor × viabilidade técnica × tamanho do mercado × concorrência × modelo de revenue.
          Clique em qualquer card para abrir a visão aprofundada — problema, solução, concorrência nominal,
          mercado endereçável e breakdown do score.
        </p>
      </div>
      <div class="page-meta">
        <span>${opps.length} oportunidades</span>
        <span>·</span>
        <span>${opps.filter(o => o.score >= 80).length} com score ≥ 80</span>
      </div>
    </div>

    <div class="warning-banner">
      <div class="warning-banner-icon">✦</div>
      <div>
        <strong>Recomendação:</strong> as 3 primeiras (Timing de Comercialização, Dashboard Consolidado, EUDR) são o chassi do pitch.
        A #4 (Chatbot WhatsApp) é a melhor demo ao vivo. As demais entram no roadmap dos próximos 6-12 meses.
      </div>
    </div>

    <div class="opp-grid">
      ${opps.map(o => oppCardHtml(o)).join('')}
    </div>
  `;
}

function docLoadingHtml(tab) {
  return `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-eyebrow">${tab.key === 'briefing' ? 'Briefing executivo · leitura na véspera' : 'Relatório de pesquisa'}</div>
        <h1 class="page-title">${tab.label}</h1>
      </div>
    </div>
    <div style="padding: 48px 0; text-align: center; color: var(--color-text-muted); font-style: italic; font-family: var(--font-display); font-size: 1.2rem;">
      Carregando documento…
    </div>
  `;
}

function docHtml(tab, content) {
  const meta = getDocMeta(tab.docKey) || {};
  const wc = content ? content.trim().split(/\s+/).length : docWordCount(tab.docKey);
  return `
    <div class="page-header">
      <div class="page-title-group">
        <div class="page-eyebrow">${tab.key === 'briefing' ? 'Briefing executivo · leitura na véspera' : 'Relatório de pesquisa'}</div>
        <h1 class="page-title">${tab.label}</h1>
        <p class="page-subtitle">Arquivo · <code>${meta.filename || tab.docKey}</code></p>
      </div>
      <div class="page-meta">
        <span>${wc.toLocaleString('pt-BR')} palavras</span>
        <button class="btn btn-ghost" onclick="window.print()">Imprimir</button>
      </div>
    </div>
    <div class="md-content">${renderMarkdown(content || '# Documento não disponível')}</div>
  `;
}

// ---------- Opportunity Drawer ----------
function openOpp(id) {
  const opp = window.OPPORTUNITIES.find(o => o.id === id);
  if (!opp) return;
  state.currentOpp = opp;
  const overlay = $('#opp-detail-overlay');
  overlay.innerHTML = oppDetailHtml(opp);
  overlay.classList.add('open');
  document.body.style.overflow = 'hidden';
  $('#opp-detail-close-btn').addEventListener('click', closeOpp);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeOpp();
  });
  // Hash for sharability
  history.replaceState(null, '', '#opp-' + id);
}
function closeOpp() {
  $('#opp-detail-overlay').classList.remove('open');
  document.body.style.overflow = '';
  state.currentOpp = null;
  history.replaceState(null, '', '#' + state.currentTab);
}

function oppDetailHtml(opp) {
  const totalMax = Object.values(opp.score_max).reduce((a,b) => a+b, 0);
  return `
    <div class="opp-detail">
      <div class="opp-detail-header">
        <div class="opp-detail-rank-row">
          <span class="opp-detail-rank-pill">#${opp.rank} · SCORE ${opp.score}</span>
          <span class="opp-detail-category">${opp.category}</span>
        </div>
        <button id="opp-detail-close-btn" class="opp-detail-close" aria-label="Fechar">✕</button>
      </div>
      <div class="opp-detail-body">

        <div class="opp-detail-hero">
          <h1 class="opp-detail-title">${opp.name}</h1>
          <p class="opp-detail-tagline">${opp.tagline}</p>
          <div class="opp-tags" style="margin-top: 8px;">
            ${opp.tags.map(t => `<span class="tag">${t}</span>`).join('')}
          </div>
        </div>

        <div class="opp-score-block">
          <div>
            <div class="opp-score-big">${opp.score}<span class="max">/100</span></div>
            <div style="font-size: 0.75rem; color: var(--text-tertiary); text-transform: uppercase; letter-spacing: 0.1em; margin-top: 4px;">Score final</div>
          </div>
          <div class="score-bars">
            ${Object.keys(opp.score_breakdown).map(k => {
              const v = opp.score_breakdown[k];
              const m = opp.score_max[k];
              const pct = (v / m) * 100;
              return `<div class="score-bar-row">
                <span class="score-bar-label">${k}</span>
                <div class="score-bar-track"><div class="score-bar-fill" style="width: ${pct}%;"></div></div>
                <span class="score-bar-value">${v}/${m}</span>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="opp-meta-grid">
          <div class="opp-meta-card">
            <div class="label">Mercado Endereçável</div>
            <div class="value">${opp.market}</div>
          </div>
          <div class="opp-meta-card">
            <div class="label">Modelo de Revenue</div>
            <div class="value">${opp.revenue}</div>
          </div>
          <div class="opp-meta-card">
            <div class="label">Complexidade</div>
            <div class="value">${opp.complexity}</div>
          </div>
          <div class="opp-meta-card">
            <div class="label">Time-to-value</div>
            <div class="value">${opp.time}</div>
          </div>
        </div>

        <div class="opp-block">
          <div class="opp-block-title">Problema (dor concreta)</div>
          <div class="opp-block-content"><p>${opp.problem}</p></div>
        </div>

        <div class="opp-block">
          <div class="opp-block-title">Solução com AI</div>
          <div class="opp-block-content"><p>${opp.solution}</p></div>
        </div>

        <div class="opp-block">
          <div class="opp-block-title">Por que nós (consultoria + software, sem hardware)</div>
          <div class="opp-block-content"><p>${opp.why_us}</p></div>
        </div>

        <div class="opp-block">
          <div class="opp-block-title">Cenário Competitivo</div>
          <ul class="opp-list">
            ${opp.competition.map(c => `<li>${c}</li>`).join('')}
          </ul>
        </div>

        <div class="opp-block">
          <div class="opp-block-title">Como nos diferenciamos</div>
          <div class="opp-block-content"><p>${opp.differentiation}</p></div>
        </div>

        <div class="opp-block">
          <div class="opp-block-title">Detalhamento de Mercado</div>
          <div class="opp-block-content"><p>${opp.market_detail}</p></div>
        </div>

      </div>
    </div>
  `;
}

// ---------- Boot ----------
async function boot() {
  if (!window.OPPORTUNITIES) {
    document.body.innerHTML = '<div style="padding:40px; color:var(--color-text-primary); font-family:var(--font-display); font-style:italic; font-size:1.2rem; text-align:center; margin-top:20vh;">Carregando…</div>';
    return;
  }
  renderSidebar();
  // Honor hash
  const hash = window.location.hash.slice(1);
  if (hash.startsWith('opp-')) {
    const id = parseInt(hash.slice(4), 10);
    state.currentTab = 'opportunities';
    await renderMain();
    openOpp(id);
  } else if (hash && TABS.find(t => t.key === hash)) {
    await switchTab(hash);
  } else {
    await renderMain();
  }

  // Mobile menu
  $('#mobile-menu-btn').addEventListener('click', () => {
    $('#sidebar').classList.toggle('open');
  });

  // Esc closes drawer
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.currentOpp) closeOpp();
  });
}

async function switchTab(key) {
  state.currentTab = key;
  state.currentOpp = null;
  renderSidebar();
  await renderMain();
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('#sidebar').classList.remove('open');
  history.replaceState(null, '', '#' + key);
}

window.addEventListener('DOMContentLoaded', boot);
window.switchTab = switchTab; // expose for inline onclicks
