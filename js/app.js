import {
  BRAND_COLORS,
  BRAND_LABELS,
  renderAppleArchChart,
  renderAppleTagsChart,
  renderAspectsChart,
  renderProfileChart,
  renderScatterChart,
  renderTrendChart,
  renderWaterChart,
  resizeAllCharts,
} from './charts.js';

const BRAND_OPTS = [
  { id: 'all', label: '全部' },
  { id: 'rivals', label: '竞品' },
  { id: 'huawei', label: '华为' },
  { id: 'apple', label: 'Apple' },
  { id: 'xiaomi', label: '小米' },
  { id: 'oppo', label: 'OPPO' },
  { id: 'vivo', label: 'vivo' },
  { id: 'cross', label: '多品牌提及' },
];

const CAT_OPTS = [
  { id: 'all', label: '全品类' },
  { id: 'phone', label: '手机' },
  { id: 'foldable', label: '折叠屏' },
  { id: 'wearable', label: '手表穿戴' },
  { id: 'audio', label: '耳机音频' },
  { id: 'ecosystem', label: '生态与换机' },
];

const FORM_OPTS = [
  { id: 'all', label: '全部形态' },
  { id: 'switch_review', label: '换机对比' },
  { id: 'pain_feedback', label: '痛点吐槽' },
  { id: 'qa_discussion', label: '求问讨论' },
  { id: 'tips_deal', label: '技巧攻略' },
  { id: 'unboxing_seeding', label: '开箱种草' },
];

const VERDICT_META = [
  { id: 'authentic_ugc', label: '自然 UGC', color: '#16a34a' },
  { id: 'mixed_creator', label: '达人评测', color: '#f59e0b' },
  { id: 'soft_ad', label: '疑似软广', color: '#fb7185' },
  { id: 'official_ad', label: '报备广告', color: '#dc2626' },
];

const SWITCH_OPTS = [
  { id: 'all', label: '全部' },
  { id: 'apple_to_huawei', label: 'Apple → 华为' },
  { id: 'huawei_to_apple', label: '华为 → Apple' },
  { id: 'dual_user', label: '多机双持' },
];

const SENTIMENT_OPTS = [
  { id: 'all', label: '全部情感' },
  { id: 'positive', label: '正面' },
  { id: 'negative', label: '负面' },
  { id: 'mixed', label: '中性/混合' },
];

const TIER_OPTS = [
  { id: 'all', label: '全部量级' },
  { id: '素人 (<5k)', label: '素人 <5k' },
  { id: 'KOC (5k-5w)', label: 'KOC 5k-5w' },
  { id: 'big', label: '腰尾部以上 5w+' },
];

const state = {
  notes: [],
  noteById: new Map(),
  keywordIntel: {},
  editionsBundle: { defaultEditionId: '2026-11', editions: [], clusters: [] },
  appleAudience: null,
  appleTagCat: 'all',
  appleTagSort: 'reachScore',
  appleChartMetric: 'reachScore',
  selectedAppleTag: '',
  selectedEditionId: '2026-11',
  summary: {},
  brand: 'all',
  category: 'all',
  noteForm: 'all',
  minPurity: 70,
  verdicts: new Set(['authentic_ugc', 'mixed_creator', 'soft_ad', 'official_ad']),
  switchDir: 'all',
  sentiment: 'all',
  tier: 'all',
  onlyAi: false,
  onlyComments: false,
  search: '',
  sort: 'discussion',
  tab: 'edition',
  selectedKw: '华为手机',
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fmtNum = (n) => {
  const v = Number(n || 0);
  if (v >= 100000000) return `${(v / 100000000).toFixed(2)}亿`;
  if (v >= 10000) return `${(v / 10000).toFixed(1)}w`;
  return v.toLocaleString('zh-CN');
};

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { t.hidden = true; }, 2600);
}

function getFilteredNotes({ ignorePurity = false } = {}) {
  const q = state.search.trim().toLowerCase();
  return state.notes.filter((n) => {
    if (state.brand === 'cross') {
      if ((n.brands || []).length < 2) return false;
    } else if (state.brand === 'rivals') {
      if (n.primaryBrand === 'huawei') return false;
    } else if (state.brand !== 'all') {
      if (!(n.brands || []).includes(state.brand)) return false;
    }
    if (state.category !== 'all' && n.category !== state.category) return false;
    if (state.noteForm !== 'all' && n.purity.noteForm !== state.noteForm) return false;
    if (!ignorePurity && n.purity.score < state.minPurity) return false;
    if (!state.verdicts.has(n.purity.verdict)) return false;
    if (state.switchDir !== 'all' && n.insight.switchDirection !== state.switchDir) return false;
    if (state.sentiment !== 'all' && n.insight.sentiment !== state.sentiment) return false;
    if (state.tier === 'big') {
      if (n.author.fansNum < 50000) return false;
    } else if (state.tier !== 'all' && n.author.tier !== state.tier) return false;
    if (state.onlyAi && n.purity.judgedBy !== 'gemini-neon') return false;
    if (state.onlyComments && !(n.comments && n.comments.length)) return false;
    if (q) {
      const cmtText = (n.comments || []).map((c) => c.content).join(' ');
      const hay = `${n.title} ${n.content} ${n.author.nickName} ${n.models.join(' ')} ${n.insight.goldenQuote} ${n.purity.reason} ${cmtText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function sortNotes(list) {
  const arr = [...list];
  if (state.sort === 'discussion') arr.sort((a, b) => (b.metrics.discussionHeat - a.metrics.discussionHeat) || (b.purity.score - a.purity.score));
  else if (state.sort === 'purity') arr.sort((a, b) => (b.purity.score - a.purity.score) || (b.metrics.cmtNum - a.metrics.cmtNum));
  else if (state.sort === 'cmt') arr.sort((a, b) => b.metrics.cmtNum - a.metrics.cmtNum);
  else if (state.sort === 'like') arr.sort((a, b) => b.metrics.likeNum - a.metrics.likeNum);
  else if (state.sort === 'time') arr.sort((a, b) => String(b.publishTime).localeCompare(String(a.publishTime)));
  return arr;
}

function scoreClass(score) {
  if (score >= 74) return 'high';
  if (score >= 46) return 'mid';
  return 'low';
}

function verdictLabel(v) {
  return VERDICT_META.find((m) => m.id === v)?.label || v;
}

function switchLabel(dir) {
  const map = {
    apple_to_huawei: 'Apple → 华为',
    huawei_to_apple: '华为 → Apple',
    dual_user: '多机双持',
    xiaomi_to_huawei: '小米 → 华为',
  };
  return map[dir] || '';
}

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('#mainTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('.tab-view').forEach((v) => { v.hidden = v.id !== `view-${tab}`; });
  document.getElementById('sortBar').hidden = tab !== 'feed';
  renderAll();
}

function renderControls() {
  document.getElementById('brandSeg').innerHTML = BRAND_OPTS.map(
    (b) => `<button data-brand="${b.id}" class="${state.brand === b.id ? 'on' : ''}">${b.label}</button>`
  ).join('');

  document.getElementById('catPills').innerHTML = CAT_OPTS.map(
    (c) => `<button data-cat="${c.id}" class="${state.category === c.id ? 'on' : ''}">${c.label}</button>`
  ).join('');

  document.getElementById('formChips').innerHTML = FORM_OPTS.map(
    (f) => `<button data-form="${f.id}" class="${state.noteForm === f.id ? 'on' : ''}">${f.label}</button>`
  ).join('');

  const baseNoPurity = getFilteredNotes({ ignorePurity: true });
  document.getElementById('verdictList').innerHTML = VERDICT_META.map((v) => {
    const cnt = baseNoPurity.filter((n) => n.purity.verdict === v.id).length;
    return `<label class="chk-item">
      <input type="checkbox" data-verdict="${v.id}" ${state.verdicts.has(v.id) ? 'checked' : ''} />
      <i class="dot" style="background:${v.color}"></i>
      <span>${v.label}</span>
      <em>${cnt}</em>
    </label>`;
  }).join('');

  document.getElementById('switchChips').innerHTML = SWITCH_OPTS.map(
    (s) => `<button data-sw="${s.id}" class="${state.switchDir === s.id ? 'on' : ''}">${s.label}</button>`
  ).join('');

  document.getElementById('sentimentChips').innerHTML = SENTIMENT_OPTS.map(
    (s) => `<button data-sent="${s.id}" class="${state.sentiment === s.id ? 'on' : ''}">${s.label}</button>`
  ).join('');

  document.getElementById('tierChips').innerHTML = TIER_OPTS.map(
    (t) => `<button data-tier="${t.id}" class="${state.tier === t.id ? 'on' : ''}">${t.label}</button>`
  ).join('');

  const badge = document.getElementById('purityBadge');
  badge.textContent = `≥ ${state.minPurity} 分`;
  badge.className = `score-pill ${scoreClass(state.minPurity)}`;

  document.querySelectorAll('#purityPresets button').forEach((btn) => {
    btn.classList.toggle('on', Number(btn.dataset.val) === state.minPurity);
  });
}

function renderKPIs(filtered, baseAll) {
  const auth = filtered.filter((n) => n.purity.verdict === 'authentic_ugc').length;
  const avgPurity = filtered.length ? Math.round(filtered.reduce((s, n) => s + n.purity.score, 0) / filtered.length) : 0;
  const filteredOut = Math.max(0, baseAll.length - filtered.length);
  const totalAds = baseAll.filter((n) => n.purity.verdict === 'official_ad' || n.purity.verdict === 'soft_ad').length;
  const clusters = state.editionsBundle.clusters || [];
  const withCmts = state.notes.filter((n) => n.comments && n.comments.length).length;

  document.getElementById('kpiTotal').textContent = filtered.length;
  document.getElementById('kpiTotalSub').textContent = `总样本池 ${state.notes.length} 篇`;

  const rate = filtered.length ? ((auth / filtered.length) * 100).toFixed(0) : 0;
  document.getElementById('kpiAuth').textContent = `${rate}%`;
  document.getElementById('kpiAuthSub').textContent = `平均真实度 ${avgPurity} · 商业度 ${100 - avgPurity}%`;

  document.getElementById('kpiAds').textContent = totalAds;
  document.getElementById('kpiAdsSub').textContent = `当前阈值已过滤 ${filteredOut} 篇`;

  document.getElementById('kpiClusters').textContent = `${clusters.length} 个`;
  document.getElementById('kpiClustersSub').textContent = `含 ${withCmts} 篇真实评论区样本`;

  document.getElementById('filterImpact').innerHTML =
    `当前阈值 ≥ <b>${state.minPurity} 分</b>：已过滤 <b>${filteredOut}</b> 篇商业/软广内容，保留 <b>${filtered.length}</b> 篇笔记。`;
}

function renderNoteCardHtml(n, { compact = false } = {}) {
  const sc = scoreClass(n.purity.score);
  const swText = switchLabel(n.insight.switchDirection);
  const brandTags = (n.brands || []).map((b) => `<span class="tag ${b}">${BRAND_LABELS[b] || b}</span>`).join('');
  const formTag = n.purity.noteFormLabel ? `<span class="tag model">${esc(n.purity.noteFormLabel)}</span>` : '';
  const modelTags = (n.models || []).slice(0, 1).map((m) => `<span class="tag model">${esc(m)}</span>`).join('');
  const aiBadge = n.purity.judgedBy === 'gemini-neon' ? `<span class="tag ai">AI 标注</span>` : '';
  const swBadge = swText ? `<span class="tag sw-tag">${esc(swText)}</span>` : '';
  const aspectHtml = (n.insight.aspects || []).map((a) => `<span class="asp ${a.polarity}">${esc(a.topic)}</span>`).join('');
  const isAdLike = n.purity.score < 50;

  const ax = n.purity.axes10 || {};
  const w = n.purity.weights || {};
  const caps = n.purity.capsApplied || [];

  const commentsHtml = (n.comments && n.comments.length)
    ? `<div class="cmt-box">
        <div class="cmt-head">精选评论（${n.comments.length} 条）</div>
        ${n.comments.slice(0, compact ? 3 : 5).map((c) => `
          <div class="cmt-row"><b>${esc(c.userNick)}：</b>${esc(c.content)}<em>赞 ${fmtNum(c.likeNum)}</em></div>
        `).join('')}
      </div>`
    : '';

  return `<article class="note-card glass">
    <div class="note-top">
      <div class="brand-tags">${brandTags}${formTag}${modelTags}${swBadge}${aiBadge}</div>
      <span class="score-pill ${sc}">真实度 ${n.purity.score} · ${verdictLabel(n.purity.verdict)}</span>
    </div>
    <h3 class="note-title">
      <a href="${esc(n.noteLink)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>
    </h3>
    <div class="note-meta">
      <span>${esc(n.author.nickName)}</span>
      <span>${esc(n.author.tier)} (${fmtNum(n.author.fansNum)} 粉)</span>
      <span>评赞比 <b>${n.metrics.cmtLikeRatio}%</b></span>
      ${n.isAdNote ? '<span style="color:var(--red);font-weight:600">蒲公英报备</span>' : ''}
    </div>
    ${n.insight.goldenQuote ? `<div class="quote-box"><small>原声摘录</small>“${esc(n.insight.goldenQuote)}”</div>` : ''}
    ${n.insight.antiAdLesson ? `<div class="lesson-box ${isAdLike ? 'warn' : ''}"><b>内容特征：</b>${esc(n.insight.antiAdLesson)}</div>` : ''}
    ${commentsHtml}
    ${!compact ? `
      <p class="excerpt" data-full="${esc(n.content)}" data-short="${esc(n.excerpt)}">${esc(n.excerpt || '（纯图/视频笔记）')}</p>
      <div class="ai-reason">
        <b>判定说明：</b>${esc(n.purity.reason)}
        <div class="sub-bars">
          <div class="sub-bar">真实度 ${ax.auth ?? '-'}×${w.auth ?? 2}<div class="track"><div class="fill" style="width:${(ax.auth ?? 0) * 10}%"></div></div></div>
          <div class="sub-bar">非广度 ${ax.antiAd ?? '-'}×${w.antiAd ?? 2}<div class="track"><div class="fill" style="width:${(ax.antiAd ?? 0) * 10}%"></div></div></div>
          <div class="sub-bar">细节度 ${ax.detail ?? '-'}×${w.detail ?? 2}<div class="track"><div class="fill" style="width:${(ax.detail ?? 0) * 10}%"></div></div></div>
          <div class="sub-bar">讨论度 ${ax.cmt ?? '-'}×${w.cmt ?? 2}<div class="track"><div class="fill" style="width:${(ax.cmt ?? 0) * 10}%"></div></div></div>
          <div class="sub-bar">参考值 ${ax.insight ?? '-'}×${w.insight ?? 2}<div class="track"><div class="fill" style="width:${(ax.insight ?? 0) * 10}%"></div></div></div>
        </div>
        <div class="cap-row">
          <span class="thresh-pill">${esc(n.author.tier)}入池门槛 ${n.purity.threshold ?? 70} 分 · ${n.purity.passedThreshold ? '已入自然池' : '未入自然池'}</span>
          ${caps.map((c) => `<span class="cap-pill">${esc(c)}</span>`).join('')}
        </div>
      </div>
    ` : ''}
    ${aspectHtml ? `<div class="aspect-row">${aspectHtml}</div>` : ''}
    <div class="hook-box"><b>参考建议：</b>${esc(n.insight.marketingHook)}</div>
    <div class="note-foot">
      <div class="metrics-inline">
        <span>阅读 ${fmtNum(n.metrics.readNum)}</span>
        <span>赞 ${fmtNum(n.metrics.likeNum)}</span>
        <span>藏 ${fmtNum(n.metrics.favNum)}</span>
        <span>评 ${fmtNum(n.metrics.cmtNum)}</span>
      </div>
      <div class="foot-actions">
        ${!compact && n.content.length > 180 ? '<button class="btn-expand">展开全文</button>' : ''}
        ${n.noteLink ? `<a href="${esc(n.noteLink)}" target="_blank" rel="noopener noreferrer">查看原帖 ↗</a>` : ''}
      </div>
    </div>
  </article>`;
}

function buildEditionMarkdown(ed) {
  const keys = ['huawei', 'apple', 'xiaomi', 'oppo', 'vivo'];
  const lines = [
    `# ${ed.label} · 小红书 3C 社媒口碑简报`,
    `统计周期：${ed.dateRange} | 样本 ${ed.stats.total} 篇 | 自然 UGC ${ed.stats.naturalTotal} 篇（${ed.stats.naturalRate}%）`,
    '',
    `## 本期总述`,
    ed.overview,
    '',
    `## 一、品牌生态与商业度`,
    `| 品牌 | 样本数 | 自然 UGC | 自然占比 | 商业度均值 | 评赞比中位数 |`,
    `| --- | ---: | ---: | ---: | ---: | ---: |`,
    ...keys.map((k) => {
      const b = ed.byBrand[k] || {};
      return `| ${BRAND_LABELS[k]} | ${b.total || 0} | ${b.natural || 0} | ${b.naturalRate || 0}% | ${b.commercialRate || 0}% | ${b.medianCmtRatio || 0}% |`;
    }),
    '',
    `## 二、本期重点消费议题`,
    ...ed.clusters.map((c, idx) => [
      `### ${idx + 1}. ${c.title}（热度 ${c.heatScore} · ${c.status}）`,
      `- 覆盖自然帖 ${c.naturalCount}/${c.totalCount} 篇 · 评赞比中位数 ${c.medianCmtRatio}% · 评论 ${c.totalComments}`,
      `- ${c.summary}`,
      ...c.representativeNotes.slice(0, 2).map((r) => `  - [${BRAND_LABELS[r.primaryBrand] || r.primaryBrand} · ${r.score}分] 《${r.title}》：${r.goldenQuote}`),
    ].join('\n')),
  ];
  return lines.join('\n');
}

function renderEditionView() {
  const editions = state.editionsBundle.editions || [];
  if (!editions.length) return;
  const ed = editions.find((e) => e.id === state.selectedEditionId) || editions[0];
  state.selectedEditionId = ed.id;

  document.getElementById('editionSeg').innerHTML = editions.map(
    (e) => `<button data-edition="${esc(e.id)}" class="${e.id === ed.id ? 'on' : ''}">${e.kind === 'monthly' ? '月报 · ' : '周报 · '}${esc(e.id)}</button>`
  ).join('');

  document.getElementById('editionDateRange').textContent = `周期：${ed.dateRange}`;
  document.getElementById('editionWordingBadge').textContent = ed.wordingCheckPassed ? '措辞校验通过' : '含待改措辞';
  document.getElementById('editionTitle').textContent = ed.label;
  document.getElementById('editionOverview').textContent = ed.overview;
  document.getElementById('btnCopyEdition').dataset.md = buildEditionMarkdown(ed);

  const leadMap = Object.fromEntries((ed.sections || []).map((s) => [s.id, s.lead]));
  document.getElementById('secLeadBrand').textContent = leadMap.brand_health || '';
  document.getElementById('secLeadClusters').textContent = leadMap.top_clusters || '';
  document.getElementById('secLeadRivals').textContent = leadMap.rival_signals || '';
  document.getElementById('secLeadHuawei').textContent = leadMap.huawei_review || '';

  const keys = ['huawei', 'apple', 'xiaomi', 'oppo', 'vivo'];
  document.getElementById('editionBrandTable').innerHTML = `
    <table class="data-table">
      <thead>
        <tr><th>品牌</th><th>总样本</th><th>自然 UGC</th><th>自然占比</th><th>商业度均值</th><th>广告/软广</th><th>评赞比中位数</th></tr>
      </thead>
      <tbody>
        ${keys.map((k) => {
          const b = ed.byBrand[k] || {};
          return `<tr>
            <td><span class="tag ${k}">${BRAND_LABELS[k]}</span></td>
            <td>${b.total ?? 0}</td>
            <td><b>${b.natural ?? 0}</b></td>
            <td>${b.naturalRate ?? 0}%</td>
            <td><b>${b.commercialRate ?? 0}%</b></td>
            <td>${b.adCount ?? 0}</td>
            <td>${b.medianCmtRatio ?? 0}%</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;

  const statusCls = (s) => (s === '升温' ? 'up' : s === '新出现' ? 'new' : 'steady');
  document.getElementById('clustersList').innerHTML = (ed.clusters || []).map((c, idx) => `
    <article class="cluster-card">
      <div class="cl-head">
        <div class="cl-title">
          <b>${idx + 1}. ${esc(c.title)}</b>
          <span class="cl-status ${statusCls(c.status)}">${esc(c.status)} · 热度 ${c.heatScore}</span>
          ${(c.brands || []).map((b) => `<span class="tag ${b}">${BRAND_LABELS[b] || b}</span>`).join('')}
        </div>
        <div class="cl-metrics">
          <span>自然帖 <b>${c.naturalCount}</b>/${c.totalCount}</span>
          <span>评赞比中位 <b>${c.medianCmtRatio}%</b></span>
          <span>评论总量 <b>${fmtNum(c.totalComments)}</b></span>
        </div>
      </div>
      <p class="cl-summary">${esc(c.summary)}</p>
      <div class="cl-reps">
        ${(c.representativeNotes || []).map((r) => `
          <div class="cl-rep">
            <div class="note-top">
              <a href="${esc(r.noteLink)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>
              <span class="score-pill ${scoreClass(r.score)}">${r.score} 分</span>
            </div>
            <div class="note-meta">
              <span class="tag ${r.primaryBrand}">${BRAND_LABELS[r.primaryBrand] || r.primaryBrand}</span>
              <span class="tag model">${esc(r.noteFormLabel || '')}</span>
              <span>评 ${fmtNum(r.cmtNum)} · 评赞比 ${r.cmtLikeRatio}%</span>
            </div>
            ${r.topComment ? `<div class="rep-cmt">热评：${esc(r.topComment)}</div>` : `<small>“${esc(r.goldenQuote)}”</small>`}
          </div>
        `).join('')}
      </div>
    </article>
  `).join('');

  const rivals = (ed.rivalNoteIds || []).map((id) => state.noteById.get(id)).filter(Boolean);
  document.getElementById('editionRivalsGrid').innerHTML = rivals.map((n) => renderNoteCardHtml(n, { compact: true })).join('');

  const hwGood = (ed.huaweiNaturalIds || []).map((id) => state.noteById.get(id)).filter(Boolean);
  const hwBad = (ed.huaweiCommercialIds || []).map((id) => state.noteById.get(id)).filter(Boolean);
  document.getElementById('editionMirrorGrid').innerHTML = renderMirrorColumns(hwBad, hwGood);
}

function renderMirrorColumns(hwBad, hwGood) {
  const renderCol = (title, cls, list, isBad) => `
    <div class="mirror-col ${cls}">
      <h5><span>${title}</span><small>${isBad ? '商业度高 · 讨论偏低' : '自然流量 · 讨论活跃'}</small></h5>
      ${list.map((n) => `
        <div class="mirror-item">
          <div class="mi-head">
            <a class="mi-title" href="${esc(n.noteLink)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>
            <span class="score-pill ${isBad ? 'low' : 'high'}">${isBad ? `商业度 ${100 - n.purity.score}%` : `真实度 ${n.purity.score} 分`}</span>
          </div>
          <div class="note-meta">
            <span>${esc(n.author.nickName)} (${fmtNum(n.author.fansNum)} 粉)</span>
            <span>赞 ${fmtNum(n.metrics.likeNum)} · 评 ${fmtNum(n.metrics.cmtNum)} · 评赞比 <b>${n.metrics.cmtLikeRatio}%</b></span>
          </div>
          <div class="mi-lesson"><b>特征说明：</b>${esc(n.insight.antiAdLesson || n.purity.reason)}</div>
        </div>
      `).join('')}
    </div>`;

  return renderCol('商业报备与疑似软广', 'bad', hwBad, true) + renderCol('高互动自然 UGC', 'good', hwGood, false);
}

function renderWashView() {
  const keys = ['huawei', 'apple', 'xiaomi', 'oppo', 'vivo'];
  const byBrand = state.summary.byBrand || {};

  document.getElementById('brandStrip').innerHTML = keys.map((k) => {
    const s = byBrand[k] || { total: 0, authenticRate: 0, avgMarketingFlavor: 0, avgCmtRatio: 0 };
    const flavor = s.avgMarketingFlavor || 0;
    const fClass = flavor >= 46 ? 'hot' : flavor >= 34 ? 'ok' : 'clean';
    return `<button class="b-card" data-jump-brand="${k}">
      <div class="bc-top">
        <span class="bc-name"><i class="dot" style="background:${BRAND_COLORS[k]}"></i>${BRAND_LABELS[k]}</span>
        <span class="bc-flavor ${fClass}">商业度 ${flavor}%</span>
      </div>
      <div class="bc-bar"><div class="bc-fill" style="width:${s.authenticRate}%;background:${BRAND_COLORS[k]}"></div></div>
      <div class="bc-stats">
        <span>自然 UGC <b>${s.authenticRate}%</b></span>
        <span>评赞比 <b>${s.avgCmtRatio}%</b></span>
      </div>
      <div class="bc-stats mt8">
        <span>样本 ${s.total} 篇</span>
        <span>广告/软广 ${(s.officialAd || 0) + (s.softAd || 0)} 篇</span>
      </div>
    </button>`;
  }).join('');

  const rivalPool = state.notes.filter((n) => n.primaryBrand !== 'huawei' && n.purity.verdict === 'authentic_ugc');
  const pickedRivals = [];
  for (const b of ['vivo', 'oppo', 'xiaomi', 'apple']) {
    const best = rivalPool
      .filter((n) => n.primaryBrand === b)
      .sort((a, b2) => (b2.comments.length * 40 + b2.metrics.discussionHeat + b2.purity.score) - (a.comments.length * 40 + a.metrics.discussionHeat + a.purity.score))
      .slice(0, 2);
    pickedRivals.push(...best);
  }
  document.getElementById('rivalsGrid').innerHTML = pickedRivals.slice(0, 6).map((n) => renderNoteCardHtml(n, { compact: true })).join('');

  const hwBad = state.notes
    .filter((n) => n.primaryBrand === 'huawei' && (n.purity.verdict === 'official_ad' || n.purity.verdict === 'soft_ad'))
    .sort((a, b) => a.purity.score - b.purity.score)
    .slice(0, 3);
  const hwGood = state.notes
    .filter((n) => n.primaryBrand === 'huawei' && n.purity.verdict === 'authentic_ugc')
    .sort((a, b) => (b.purity.score + b.comments.length * 10) - (a.purity.score + a.comments.length * 10))
    .slice(0, 3);

  document.getElementById('mirrorGrid').innerHTML = renderMirrorColumns(hwBad, hwGood);

  const hotComments = state.notes
    .filter((n) => n.purity.score >= 70 && n.comments && n.comments.length > 0)
    .sort((a, b) => b.metrics.discussionHeat - a.metrics.discussionHeat)
    .slice(0, 6);
  document.getElementById('hotCommentsGrid').innerHTML = hotComments.map((n) => renderNoteCardHtml(n, { compact: true })).join('');
}

function renderFeed(filtered) {
  const grid = document.getElementById('feedGrid');
  const empty = document.getElementById('feedEmpty');
  const sorted = sortNotes(filtered);
  if (!sorted.length) {
    grid.innerHTML = '';
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  grid.innerHTML = sorted.map((n) => renderNoteCardHtml(n, { compact: false })).join('');
}

function renderSwitchMatrix(filtered) {
  const container = document.getElementById('switchMatrix');
  const groups = [
    { key: 'apple_to_huawei', title: 'Apple → 华为' },
    { key: 'huawei_to_apple', title: '华为 → Apple' },
    { key: 'dual_user', title: '多机双持与横评' },
  ];
  container.innerHTML = groups.map((g) => {
    let items = filtered.filter((n) => n.insight.switchDirection === g.key);
    if (g.key === 'dual_user' && items.length < 3) {
      const cross = filtered.filter((n) => n.brands.length >= 2 && n.insight.switchDirection === 'none');
      items = [...items, ...cross].slice(0, 6);
    }
    const body = items.length
      ? items.slice(0, 5).map((n) => `<div class="sw-item">
          <b>${esc(n.title)}</b>
          “${esc(n.insight.goldenQuote)}”
          <small>真实度 ${n.purity.score} 分 · 评赞比 ${n.metrics.cmtLikeRatio}% · ${esc(n.insight.marketingHook)}</small>
        </div>`).join('')
      : `<div class="sw-item"><small>当前筛选条件下暂无样本，可调低真实度阈值查看。</small></div>`;
    return `<div class="sw-col"><h5><span>${g.title}</span><small>${items.length} 篇</small></h5>${body}</div>`;
  }).join('');
}

function renderMacro() {
  const keys = Object.keys(state.keywordIntel);
  if (!keys.length) return;
  if (!state.keywordIntel[state.selectedKw]) state.selectedKw = keys[0];

  renderTrendChart(state.keywordIntel);

  document.getElementById('macroCards').innerHTML = keys.map((k) => {
    const d = state.keywordIntel[k];
    const up = d.searchScore30bm >= 0;
    const missing = d.searchScore === 0 && d.noteNum === 0;
    return `<div class="macro-card glass">
      <div class="mc-top">
        <b class="kw">${esc(d.keyword)}</b>
        <span class="delta ${up ? 'up' : 'down'}">${missing ? '蒲公英暂无聚合数据' : `${up ? '↑' : '↓'} ${Math.abs(d.searchScore30bm)}% (30d)`}</span>
      </div>
      <div class="mc-grid">
        <div><small>搜索指数</small><b>${missing ? '—' : fmtNum(d.searchScore)}</b></div>
        <div><small>在架笔记数</small><b>${missing ? '—' : fmtNum(d.noteNum)}</b></div>
        <div><small>总阅读量</small><b>${missing ? '—' : fmtNum(d.readNum)}</b></div>
        <div><small>总互动量</small><b>${missing ? '—' : fmtNum(d.engageNum)}</b></div>
      </div>
    </div>`;
  }).join('');

  document.getElementById('kwSelector').innerHTML = keys.map(
    (k) => `<button data-kw="${esc(k)}" class="${state.selectedKw === k ? 'on' : ''}">${esc(k)}</button>`
  ).join('');

  const cur = state.keywordIntel[state.selectedKw];
  renderProfileChart(cur);

  const renderWordList = (list) => (list && list.length)
    ? list.map((w, i) => `<div class="word-row"><span>${i + 1}. ${esc(w.word)}</span><small>${w.score ? `指数 ${fmtNum(w.score)}` : `${fmtNum(w.noteNum)} 篇`}</small></div>`).join('')
    : '<div class="word-row"><small>暂无关联词数据</small></div>';

  document.getElementById('upWordsList').innerHTML = renderWordList(cur.upWords);
  document.getElementById('downWordsList').innerHTML = renderWordList(cur.downWords);
}

function buildBriefMarkdown(filtered) {
  const high = filtered.filter((n) => n.purity.verdict === 'authentic_ugc');
  const pool = high.length ? high : filtered;
  const rivals = state.notes.filter((n) => n.primaryBrand !== 'huawei' && n.purity.verdict === 'authentic_ugc').slice(0, 4);
  const hwAds = state.notes.filter((n) => n.primaryBrand === 'huawei' && (n.purity.verdict === 'official_ad' || n.purity.verdict === 'soft_ad')).slice(0, 4);

  const bannedPhrases = [
    '避免多账号重复同一句官方 Slogan（如“好看好听好会玩”“撞色小星球”“闭眼入”）',
    '避免直接复制粘贴 Step1/Step2/Step3 活动规则模板（互动率明显偏低）',
    '避免单篇堆砌 6 个以上官方或区域活动标签，降低自然推荐权重',
    '减少空泛形容词（如“极致还原”“高光时刻”），改为具体使用场景和细节',
    '允许保留 1 个真实小缺点，实测数据表明客观优缺点并存的笔记评论转化更高',
  ];

  const md = [
    `# 小红书 3C 社媒洞察简报`,
    `- 样本范围：五品牌共 ${state.notes.length} 篇（当前筛选命中 ${filtered.length} 篇，真实度 ≥ ${state.minPurity} 分）`,
    '',
    `## 1. 高商业度内容特征与规避项`,
    ...bannedPhrases.map((x) => `- ${x}`),
    '',
    `## 2. 竞品高互动自然内容参考`,
    ...rivals.map((r) => `- [${BRAND_LABELS[r.primaryBrand]} · 真实度 ${r.purity.score}] 《${r.title}》：${r.insight.antiAdLesson || r.insight.marketingHook}`),
    '',
    `## 3. 高讨论度用户原声摘录`,
    ...pool.slice(0, 5).map((n) => `- [${BRAND_LABELS[n.primaryBrand]} · 评赞比 ${n.metrics.cmtLikeRatio}%] “${n.insight.goldenQuote}” — ${n.insight.marketingHook}`),
    '',
    `## 4. 华为侧高商业度样本复盘`,
    ...hwAds.map((a) => `- 《${a.title}》（商业度 ${100 - a.purity.score}%）：${a.insight.antiAdLesson || a.purity.reason}`),
  ].join('\n');

  return { md, bannedPhrases, rivals, pool, hwAds };
}

function openBriefDrawer() {
  const filtered = sortNotes(getFilteredNotes());
  const b = buildBriefMarkdown(filtered);
  document.getElementById('briefMeta').textContent = `当前筛选命中 ${filtered.length} 篇 · 真实度 ≥ ${state.minPurity} 分`;
  document.getElementById('briefBody').innerHTML = `
    <div class="brief-block">
      <h4>1. 高商业度内容特征与规避项</h4>
      <ul>${b.bannedPhrases.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
    <div class="brief-block">
      <h4>2. 竞品高互动自然内容参考（Apple / 小米 / OPPO / vivo）</h4>
      <ul>${b.rivals.map((r) => `<li><b>[${BRAND_LABELS[r.primaryBrand]} · 真实度 ${r.purity.score}] 《${esc(r.title)}》</b><br/><small>${esc(r.insight.antiAdLesson || r.insight.marketingHook)}</small></li>`).join('')}</ul>
    </div>
    <div class="brief-block">
      <h4>3. 高讨论度用户原声摘录</h4>
      <ul>${b.pool.slice(0, 5).map((n) => `<li><b>[${BRAND_LABELS[n.primaryBrand]} · 评赞比 ${n.metrics.cmtLikeRatio}%]</b> “${esc(n.insight.goldenQuote)}”<br/><small>${esc(n.insight.marketingHook)}</small></li>`).join('')}</ul>
    </div>
    <div class="brief-block">
      <h4>4. 华为侧高商业度样本复盘</h4>
      <ul>${b.hwAds.map((a) => `<li><b>《${esc(a.title)}》</b>（商业度 ${100 - a.purity.score}%）：${esc(a.insight.antiAdLesson || a.purity.reason)}</li>`).join('')}</ul>
    </div>`;
  document.getElementById('briefOverlay').hidden = false;
  document.getElementById('briefDrawer').hidden = false;
  document.getElementById('btnCopyBrief').dataset.md = b.md;
}

function getFilteredAppleTags() {
  const data = state.appleAudience;
  if (!data) return [];
  let list = data.tagStats || [];
  if (state.appleTagCat === 'all') {
    list = list.filter((t) => t.category !== 'general_buzz');
  } else {
    list = list.filter((t) => t.category === state.appleTagCat);
  }
  const key = state.appleTagSort || 'reachScore';
  return [...list].sort((a, b) => (b[key] - a[key]) || (b.count - a.count) || (b.avgRead - a.avgRead));
}

function buildAppleGuideMarkdown(data) {
  if (!data) return '';
  const ov = data.overview || {};
  const topTags = (data.tagStats || []).filter((t) => t.category !== 'general_buzz').slice(0, 12);
  const lines = [
    `# 小红书苹果人群偏好与 Tag 触达策略`,
    `- 样本基础：${ov.totalNotes} 篇 Apple 相关热门笔记（自然占比 ${ov.naturalRate}%，跨品牌双持/对比 ${ov.crossBrandCount} 篇），提炼 ${ov.actionableTagCount} 个有效可复用 Tag。`,
    '',
    `## 一、苹果用户偏好内容类型`,
    ...(data.contentArchetypes || []).map((a) =>
      `- **${a.title}**（${a.noteCount} 篇 · 自然 ${a.naturalRate}% · 均阅读 ${fmtNum(a.avgRead)} · 均收藏 ${fmtNum(a.avgFav)} · 藏赞比 ${a.favLikeRatio}%）：${a.huaweiAngle}`
    ),
    '',
    `## 二、高绩效可复用 Tag（Top 12）`,
    `| Tag | 分类 | 样本数(自然) | 均阅读 | 均收藏 | 藏赞比 | 综合指数 |`,
    `| --- | --- | ---: | ---: | ---: | ---: | ---: |`,
    ...topTags.map((t) => `| #${t.tag} | ${t.categoryLabel} | ${t.count} (${t.naturalCount}) | ${fmtNum(t.avgRead)} | ${fmtNum(t.avgFav)} | ${t.favLikeRatio}% | ${t.reachScore} |`),
    '',
    `## 三、华为 UGC 推荐 Tag 组合`,
    ...(data.tagCombos || []).map((c) => `- **${c.title}**：\`${c.copyText}\`\n  - 适用：${c.goal}\n  - 要点：${c.contentRule}`),
    '',
    `## 四、流量推送机制要点`,
    `- ${data.trafficMechanism?.browseMythAnswer?.question}：**${data.trafficMechanism?.browseMythAnswer?.verdict}**。${data.trafficMechanism?.browseMythAnswer?.summary}`,
    ...(data.trafficMechanism?.tagRules || []).map((r) => `- ${r}`),
  ];
  return lines.join('\n');
}

function renderAppleView() {
  const data = state.appleAudience;
  if (!data) return;
  const ov = data.overview || {};

  document.getElementById('btnCopyAppleGuide').dataset.md = buildAppleGuideMarkdown(data);

  document.getElementById('appleKpiRow').innerHTML = `
    <div class="kpi glass"><small>Apple 相关样本</small><b>${ov.totalNotes} 篇</b><em>自然 UGC ${ov.naturalCount} 篇 (${ov.naturalRate}%)</em></div>
    <div class="kpi glass"><small>跨品牌双持 / 对比</small><b>${ov.crossBrandCount} 篇</b><em>同时提及苹果与其他品牌</em></div>
    <div class="kpi glass"><small>有效可复用 Tag</small><b>${ov.actionableTagCount} 个</b><em>已过滤 ${Math.max(0, (ov.totalUniqueTags || 0) - (ov.actionableTagCount || 0))} 个泛娱乐借势词</em></div>
    <div class="kpi glass"><small>样本均收藏 / 点赞比</small><b>${ov.favLikeRatio}%</b><em>实用技巧类高达 45.1%</em></div>
  `;

  const tags = getFilteredAppleTags();
  if (!tags.some((t) => t.tag === state.selectedAppleTag)) {
    state.selectedAppleTag = tags[0]?.tag || '';
  }

  renderAppleArchChart(data.contentArchetypes || []);
  renderAppleTagsChart(tags, state.appleChartMetric);

  document.querySelectorAll('#appleChartMetricPills button').forEach((b) => {
    b.classList.toggle('on', b.dataset.ametric === state.appleChartMetric);
  });

  document.getElementById('appleArchGrid').innerHTML = (data.contentArchetypes || []).map((a) => `
    <article class="apple-arch-card">
      <div class="aa-top">
        <b>${esc(a.title)}</b>
        <span class="score-pill ${a.favLikeRatio >= 35 ? 'high' : a.naturalRate >= 60 ? 'mid' : 'low'}">藏赞比 ${a.favLikeRatio}%</span>
      </div>
      <div class="aa-stats">
        <span>样本 <b>${a.noteCount}</b> 篇（自然 ${a.naturalRate}%）</span>
        <span>均阅读 <b>${fmtNum(a.avgRead)}</b></span>
        <span>均收藏 <b>${fmtNum(a.avgFav)}</b></span>
        <span>均评论 <b>${fmtNum(a.avgCmt)}</b></span>
      </div>
      <p class="aa-desc">${esc(a.desc)}</p>
      <div class="aa-angle"><b>华为切入角度：</b>${esc(a.huaweiAngle)}</div>
      ${a.topTags.length ? `<div class="aa-tags">${a.topTags.map((t) => `<span class="tag model">#${esc(t.tag)} <em>×${t.count}</em></span>`).join('')}</div>` : ''}
      <div class="aa-notes">
        ${(a.topNotes || []).slice(0, 2).map((n) => `
          <div class="aa-note-row">
            <a href="${esc(n.noteLink)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>
            <small>阅读 ${fmtNum(n.readNum)} · 藏 ${fmtNum(n.favNum)} · 评 ${fmtNum(n.cmtNum)}</small>
          </div>
        `).join('')}
      </div>
    </article>
  `).join('');

  document.getElementById('appleTagCatPills').innerHTML = (data.categories || []).map(
    (c) => `<button data-acat="${esc(c.id)}" class="${state.appleTagCat === c.id ? 'on' : ''}">${esc(c.label)}</button>`
  ).join('');

  const topTable = tags.slice(0, 20);
  document.getElementById('appleTagTable').innerHTML = topTable.length ? `
    <table class="data-table apple-tag-tbl">
      <thead>
        <tr><th>Tag</th><th>分类</th><th>样本(自然)</th><th>均阅读</th><th>均收藏</th><th>均评论</th><th>藏赞比</th><th>综合指数</th></tr>
      </thead>
      <tbody>
        ${topTable.map((t) => `
          <tr data-select-tag="${esc(t.tag)}" class="${t.tag === state.selectedAppleTag ? 'selected' : ''}">
            <td><b>#${esc(t.tag)}</b></td>
            <td><span class="tag model">${esc(t.categoryLabel)}</span></td>
            <td>${t.count} <small>(${t.naturalCount})</small></td>
            <td>${fmtNum(t.avgRead)}</td>
            <td><b>${fmtNum(t.avgFav)}</b></td>
            <td>${fmtNum(t.avgCmt)}</td>
            <td>${t.favLikeRatio}%</td>
            <td><span class="score-pill ${scoreClass(t.reachScore)}">${t.reachScore}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  ` : '<p class="hint">当前分类暂无匹配 Tag</p>';

  const curTag = tags.find((t) => t.tag === state.selectedAppleTag) || topTable[0];
  document.getElementById('appleTagSamples').innerHTML = curTag ? `
    <div class="asp-head">
      <div>
        <b>#${esc(curTag.tag)}</b>
        <small>${esc(curTag.categoryLabel)} · 共 ${curTag.count} 篇（自然 ${curTag.naturalCount} 篇）</small>
      </div>
      <button class="ghost-btn small-btn" data-copy-text="#${esc(curTag.tag)}">复制 Tag</button>
    </div>
    <div class="asp-metrics">
      <div><small>均阅读</small><b>${fmtNum(curTag.avgRead)}</b></div>
      <div><small>均收藏</small><b>${fmtNum(curTag.avgFav)}</b></div>
      <div><small>藏赞比</small><b>${curTag.favLikeRatio}%</b></div>
      <div><small>评赞比</small><b>${curTag.cmtLikeRatio}%</b></div>
    </div>
    <h5 class="mt8">使用该 Tag 的高表现原帖</h5>
    <div class="asp-list">
      ${(curTag.sampleNotes || []).map((n) => `
        <div class="asp-item">
          <div class="note-top">
            <a href="${esc(n.noteLink)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>
            <span class="score-pill ${scoreClass(n.score)}">${n.score} 分</span>
          </div>
          <div class="note-meta">
            <span class="tag ${n.primaryBrand}">${BRAND_LABELS[n.primaryBrand] || n.primaryBrand}</span>
            <span>阅读 ${fmtNum(n.readNum)}</span>
            <span>赞 ${fmtNum(n.likeNum)}</span>
            <span>藏 ${fmtNum(n.favNum)}</span>
            <span>评 ${fmtNum(n.cmtNum)}</span>
          </div>
        </div>
      `).join('')}
    </div>
  ` : '<p class="hint">点击左侧任意 Tag 查看关联原帖</p>';

  document.getElementById('appleComboGrid').innerHTML = (data.tagCombos || []).map((c) => `
    <article class="combo-card">
      <div class="cc-head">
        <div>
          <b>${esc(c.title)}</b>
          <small>${esc(c.goal)}</small>
        </div>
        <button class="primary-btn small" data-copy-text="${esc(c.copyText)}">复制 Tag</button>
      </div>
      <div class="cc-tags">${c.tags.map((t) => `<span class="tag apple">#${esc(t)}</span>`).join('')}</div>
      <div class="cc-body">
        <p><b>数据依据：</b>${esc(c.whyItWorks)}</p>
        <p><b>内容配合：</b>${esc(c.contentRule)}</p>
        <p class="cc-avoid"><b>规避项：</b>${esc(c.avoid)}</p>
      </div>
    </article>
  `).join('');

  const tm = data.trafficMechanism || {};
  const myth = tm.browseMythAnswer || {};
  document.getElementById('appleTrafficBox').innerHTML = `
    <div class="myth-box">
      <div class="myth-q">
        <b>常见疑问：${esc(myth.question)}</b>
        <span class="score-pill low">结论：${esc(myth.verdict)}</span>
      </div>
      <p>${esc(myth.summary)}</p>
      <ul>${(myth.whatActuallyWorks || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
    <div class="stage-grid mt14">
      ${(tm.stages || []).map((s) => `
        <div class="stage-card">
          <span class="stage-num">${esc(s.step)}</span>
          <h5>${esc(s.title)}</h5>
          <p>${esc(s.detail)}</p>
        </div>
      `).join('')}
    </div>
    <div class="tag-rules-box mt14">
      <h5>发帖配 Tag 实操规范</h5>
      <ul>${(tm.tagRules || []).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    </div>
  `;

  document.getElementById('appleSearchGrid').innerHTML = (data.searchSignals || []).map((s) => `
    <div class="search-sig-card">
      <div class="ss-head">
        <b>${esc(s.keyword)}</b>
        <small>在架 ${fmtNum(s.noteNum)} 篇 · 阅读 ${fmtNum(s.readNum)}</small>
      </div>
      <div class="ss-personas">
        ${(s.personalTags || []).map((p) => `<span class="tag model">${esc(p.name)} ${p.percent}%</span>`).join('')}
      </div>
      <div class="ss-words">
        <div>
          <h6>上游搜索词（搜前关联）</h6>
          <div class="ss-chip-wrap">${(s.upWords || []).map((w) => `<span class="ss-word">${esc(w.word)}</span>`).join('')}</div>
        </div>
        <div>
          <h6>下游搜索词（搜后延伸）</h6>
          <div class="ss-chip-wrap">${(s.downWords || []).map((w) => `<span class="ss-word down">${esc(w.word)}</span>`).join('')}</div>
        </div>
      </div>
    </div>
  `).join('');
}

function renderAll() {
  renderControls();
  const baseAll = getFilteredNotes({ ignorePurity: true });
  const filtered = getFilteredNotes();
  renderKPIs(filtered, baseAll);

  if (state.tab === 'edition') {
    renderEditionView();
  } else if (state.tab === 'apple') {
    renderAppleView();
    setTimeout(resizeAllCharts, 20);
  } else if (state.tab === 'wash') {
    renderWashView();
  } else if (state.tab === 'feed') {
    renderFeed(filtered);
  } else if (state.tab === 'compare') {
    renderWaterChart(state.notes);
    renderScatterChart(baseAll);
    renderAspectsChart(filtered);
    renderSwitchMatrix(filtered);
    setTimeout(resizeAllCharts, 20);
  } else if (state.tab === 'macro') {
    renderMacro();
    setTimeout(resizeAllCharts, 20);
  }
}

function bindEvents() {
  document.getElementById('editionSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-edition]');
    if (!btn) return;
    state.selectedEditionId = btn.dataset.edition;
    renderEditionView();
  });

  document.getElementById('btnCopyEdition').addEventListener('click', async (e) => {
    const md = e.target.dataset.md || '';
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制本期周/月报 Markdown');
    } catch {
      showToast('复制失败，请手动复制');
    }
  });

  document.getElementById('btnToggleScoringSpec').addEventListener('click', () => {
    const card = document.getElementById('scoringSpecCard');
    card.hidden = !card.hidden;
  });

  document.getElementById('btnCopyAppleGuide').addEventListener('click', async (e) => {
    const md = e.target.dataset.md || '';
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制苹果人群与 Tag 策略简报');
    } catch {
      showToast('复制失败，请手动复制');
    }
  });

  document.getElementById('btnViewAppleFeed').addEventListener('click', () => {
    state.brand = 'apple';
    state.minPurity = 0;
    document.getElementById('puritySlider').value = 0;
    switchTab('feed');
  });

  document.getElementById('appleChartMetricPills').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-ametric]');
    if (!btn) return;
    state.appleChartMetric = btn.dataset.ametric;
    renderAppleView();
  });

  document.getElementById('appleTagCatPills').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-acat]');
    if (!btn) return;
    state.appleTagCat = btn.dataset.acat;
    renderAppleView();
  });

  document.getElementById('appleTagSort').addEventListener('change', (e) => {
    state.appleTagSort = e.target.value;
    renderAppleView();
  });

  document.getElementById('view-apple').addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('[data-copy-text]');
    if (copyBtn) {
      const txt = copyBtn.dataset.copyText || '';
      try {
        await navigator.clipboard.writeText(txt);
        showToast(`已复制：${txt}`);
      } catch {
        showToast('复制失败，请手动复制');
      }
      return;
    }
    const row = e.target.closest('tr[data-select-tag]');
    if (row) {
      state.selectedAppleTag = row.dataset.selectTag;
      renderAppleView();
    }
  });

  document.getElementById('brandSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-brand]');
    if (!btn) return;
    state.brand = btn.dataset.brand;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.brand !== 'all') switchTab('feed');
    else renderAll();
  });

  document.getElementById('catPills').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-cat]');
    if (!btn) return;
    state.category = btn.dataset.cat;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.category !== 'all') switchTab('feed');
    else renderAll();
  });

  document.getElementById('formChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-form]');
    if (!btn) return;
    state.noteForm = btn.dataset.form;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.noteForm !== 'all') switchTab('feed');
    else renderAll();
  });

  document.getElementById('brandStrip').addEventListener('click', (e) => {
    const card = e.target.closest('[data-jump-brand]');
    if (!card) return;
    state.brand = card.dataset.jumpBrand;
    switchTab('feed');
  });

  document.getElementById('btnOnlyRivals').addEventListener('click', () => {
    state.brand = 'rivals';
    state.minPurity = 70;
    document.getElementById('puritySlider').value = 70;
    switchTab('feed');
  });

  document.getElementById('btnGoComments').addEventListener('click', () => {
    document.getElementById('hotCommentSection')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('puritySlider').addEventListener('input', (e) => {
    state.minPurity = Number(e.target.value);
    renderAll();
  });

  document.getElementById('purityPresets').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-val]');
    if (!btn) return;
    state.minPurity = Number(btn.dataset.val);
    document.getElementById('puritySlider').value = state.minPurity;
    renderAll();
  });

  document.getElementById('verdictList').addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-verdict]');
    if (!inp) return;
    if (inp.checked) state.verdicts.add(inp.dataset.verdict);
    else state.verdicts.delete(inp.dataset.verdict);
    renderAll();
  });

  document.getElementById('switchChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-sw]');
    if (!btn) return;
    state.switchDir = btn.dataset.sw;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.switchDir !== 'all') switchTab('feed');
    else renderAll();
  });

  document.getElementById('sentimentChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-sent]');
    if (!btn) return;
    state.sentiment = btn.dataset.sent;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.sentiment !== 'all') switchTab('feed');
    else renderAll();
  });

  document.getElementById('tierChips').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tier]');
    if (!btn) return;
    state.tier = btn.dataset.tier;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.tier !== 'all') switchTab('feed');
    else renderAll();
  });

  document.getElementById('onlyAi').addEventListener('change', (e) => {
    state.onlyAi = e.target.checked;
    renderAll();
  });

  document.getElementById('onlyComments').addEventListener('change', (e) => {
    state.onlyComments = e.target.checked;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.onlyComments) switchTab('feed');
    else renderAll();
  });

  document.getElementById('searchInput').addEventListener('input', (e) => {
    state.search = e.target.value;
    if ((state.tab === 'edition' || state.tab === 'wash') && state.search.trim()) switchTab('feed');
    else renderAll();
  });

  document.getElementById('sortSelect').addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderAll();
  });

  document.getElementById('mainTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  document.getElementById('kwSelector').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-kw]');
    if (!btn) return;
    state.selectedKw = btn.dataset.kw;
    renderMacro();
  });

  document.getElementById('feedGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-expand');
    if (!btn) return;
    const p = btn.closest('.note-card').querySelector('.excerpt');
    const expanded = p.classList.toggle('expanded');
    p.textContent = expanded ? p.dataset.full : p.dataset.short;
    btn.textContent = expanded ? '收起' : '展开全文';
  });

  document.getElementById('btnResetFilters').addEventListener('click', () => {
    state.brand = 'all';
    state.category = 'all';
    state.noteForm = 'all';
    state.minPurity = 70;
    state.verdicts = new Set(['authentic_ugc', 'mixed_creator', 'soft_ad', 'official_ad']);
    state.switchDir = 'all';
    state.sentiment = 'all';
    state.tier = 'all';
    state.onlyAi = false;
    state.onlyComments = false;
    state.search = '';
    document.getElementById('puritySlider').value = 70;
    document.getElementById('searchInput').value = '';
    document.getElementById('onlyAi').checked = false;
    document.getElementById('onlyComments').checked = false;
    renderAll();
  });

  document.getElementById('btnBrief').addEventListener('click', openBriefDrawer);
  const closeDrawer = () => {
    document.getElementById('briefOverlay').hidden = true;
    document.getElementById('briefDrawer').hidden = true;
  };
  document.getElementById('btnCloseBrief').addEventListener('click', closeDrawer);
  document.getElementById('briefOverlay').addEventListener('click', closeDrawer);

  document.getElementById('btnCopyBrief').addEventListener('click', async (e) => {
    const md = e.target.dataset.md || '';
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制 Markdown 简报到剪贴板');
    } catch {
      showToast('复制失败，请手动复制');
    }
  });

  document.getElementById('btnTheme').addEventListener('click', () => {
    const dark = document.body.dataset.theme === 'dark';
    document.body.dataset.theme = dark ? 'light' : 'dark';
    document.getElementById('btnTheme').textContent = dark ? '☾' : '☀';
    renderAll();
  });

  document.getElementById('fileImport').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await fetch('/api/score-batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text });
      if (res.status === 404 || res.status === 405) {
        throw new Error('静态托管模式暂不支持在线重算，请使用 Cloudflare 线上版或本地服务');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '导入失败');
      state.notes = [...data.notes, ...state.notes];
      for (const n of data.notes) state.noteById.set(n.noteId, n);
      showToast(`已导入并完成 ${data.count} 篇笔记五轴评分`);
      renderAll();
    } catch (err) {
      showToast(`导入失败：${err.message}`);
    } finally {
      e.target.value = '';
    }
  });

  window.addEventListener('resize', resizeAllCharts);
}

async function init() {
  bindEvents();
  try {
    const [notes, keywordIntel, editionsBundle, appleAudience, summary] = await Promise.all([
      fetch('./data/ugc-dataset.json').then((r) => r.json()),
      fetch('./data/keyword-intel.json').then((r) => r.json()),
      fetch('./data/editions.json').then((r) => r.json()),
      fetch('./data/apple-audience.json').then((r) => r.json()),
      fetch('./data/summary.json').then((r) => r.json()),
    ]);
    state.notes = notes;
    state.noteById = new Map(notes.map((n) => [n.noteId, n]));
    state.keywordIntel = keywordIntel;
    state.editionsBundle = editionsBundle;
    state.appleAudience = appleAudience;
    state.selectedEditionId = editionsBundle.defaultEditionId || editionsBundle.editions?.[0]?.id || '2026-11';
    state.summary = summary;
    const dt = summary.fetchedAt ? summary.fetchedAt.slice(0, 10) : '';
    document.getElementById('subtitle').textContent =
      `5 个品牌 · ${summary.keptTotal} 篇笔记 · ${summary.clusterCount} 个消费议题 · 五轴加权模型 (${dt})`;
    renderAll();
  } catch (err) {
    document.getElementById('subtitle').textContent = `加载数据失败：${err.message}`;
  }
}

init();
