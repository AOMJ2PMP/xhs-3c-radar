// ECharts 可视化模块（V2）：全 3C 五大品牌（华为/Apple/小米/OPPO/vivo）营销味诊断、散点与大盘趋势

const instances = new Map();

export const BRAND_COLORS = {
  huawei: '#e11d48',
  apple: '#2563eb',
  xiaomi: '#f97316',
  oppo: '#16a34a',
  vivo: '#6366f1',
};

export const BRAND_LABELS = {
  huawei: '华为',
  apple: 'Apple',
  xiaomi: '小米',
  oppo: 'OPPO',
  vivo: 'vivo',
};

function getChart(id) {
  const el = document.getElementById(id);
  if (!el || !window.echarts) return null;
  let inst = instances.get(id);
  if (!inst || inst.isDisposed()) {
    inst = window.echarts.init(el);
    instances.set(id, inst);
  }
  return inst;
}

export function resizeAllCharts() {
  for (const inst of instances.values()) {
    if (!inst.isDisposed()) inst.resize();
  }
}

function themeColors() {
  const dark = document.body.dataset.theme === 'dark';
  return {
    text: dark ? '#e5e7eb' : '#18181b',
    sub: dark ? '#9ca3af' : '#64646d',
    grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)',
  };
}

export function renderWaterChart(allNotes) {
  const chart = getChart('chartWater');
  if (!chart) return;
  const c = themeColors();
  const keys = ['huawei', 'apple', 'xiaomi', 'oppo', 'vivo'];
  const counts = (verdict) => keys.map((k) => {
    const list = allNotes.filter((n) => n.brands.includes(k));
    if (!list.length) return 0;
    const hit = list.filter((n) => n.purity.verdict === verdict).length;
    return Number(((hit / list.length) * 100).toFixed(1));
  });

  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v) => `${v}%` },
    legend: { bottom: 2, itemGap: 10, textStyle: { color: c.sub, fontSize: 11 } },
    grid: { top: 18, left: 46, right: 16, bottom: 72 },
    xAxis: { type: 'category', data: keys.map((k) => BRAND_LABELS[k]), axisLabel: { color: c.text, margin: 10 } },
    yAxis: { type: 'value', max: 100, axisLabel: { color: c.sub, formatter: '{value}%' }, splitLine: { lineStyle: { color: c.grid } } },
    series: [
      { name: '自然 UGC', type: 'bar', stack: 'x', barWidth: 30, itemStyle: { color: '#16a34a' }, data: counts('authentic_ugc') },
      { name: '达人评测', type: 'bar', stack: 'x', itemStyle: { color: '#f59e0b' }, data: counts('mixed_creator') },
      { name: '疑似软广', type: 'bar', stack: 'x', itemStyle: { color: '#fb7185' }, data: counts('soft_ad') },
      { name: '报备广告', type: 'bar', stack: 'x', itemStyle: { color: '#dc2626', borderRadius: [6, 6, 0, 0] }, data: counts('official_ad') },
    ],
  }, true);
}

export function renderScatterChart(notes) {
  const chart = getChart('chartScatter');
  if (!chart) return;
  const c = themeColors();
  const keys = ['huawei', 'apple', 'xiaomi', 'oppo', 'vivo'];

  const series = keys.map((k) => ({
    name: BRAND_LABELS[k],
    type: 'scatter',
    symbolSize: (d) => Math.max(8, Math.min(26, Math.sqrt(d[2] || 1) * 0.4 + 8)),
    itemStyle: { color: BRAND_COLORS[k], opacity: 0.84 },
    data: notes
      .filter((n) => n.primaryBrand === k)
      .map((n) => [n.purity.score, n.metrics.cmtLikeRatio, n.metrics.cmtNum, n.title]),
  }));

  chart.setOption({
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const [score, ratio, cmt, title] = p.data;
        const safe = String(title || '').replace(/</g, '&lt;');
        return `<b>${safe.slice(0, 28)}</b><br/>真实度：${score} 分<br/>评赞比：${ratio}% · 评论：${cmt}`;
      },
    },
    legend: { bottom: 2, itemGap: 10, textStyle: { color: c.sub, fontSize: 11 } },
    grid: { top: 34, left: 52, right: 20, bottom: 58 },
    xAxis: {
      type: 'value', name: '真实度评分', min: 0, max: 100,
      nameLocation: 'middle', nameGap: 22,
      nameTextStyle: { color: c.sub, fontSize: 11 },
      axisLabel: { color: c.sub }, splitLine: { lineStyle: { color: c.grid } },
    },
    yAxis: {
      type: 'value', name: '评赞比 %', max: 200,
      nameTextStyle: { color: c.sub, fontSize: 11 },
      axisLabel: { color: c.sub, formatter: '{value}%' }, splitLine: { lineStyle: { color: c.grid } },
    },
    series,
  }, true);
}

export function renderAspectsChart(filteredNotes) {
  const chart = getChart('chartAspects');
  if (!chart) return;
  const c = themeColors();
  const map = new Map();
  for (const n of filteredNotes) {
    for (const a of n.insight.aspects || []) {
      const key = a.topic;
      if (!map.has(key)) map.set(key, { pos: 0, neg: 0, mix: 0 });
      const row = map.get(key);
      if (a.polarity === 'positive') row.pos++;
      else if (a.polarity === 'negative') row.neg++;
      else row.mix++;
    }
  }
  const rows = Array.from(map.entries())
    .sort((a, b) => (b[1].pos + b[1].neg + b[1].mix) - (a[1].pos + a[1].neg + a[1].mix))
    .slice(0, 10);

  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0, textStyle: { color: c.sub, fontSize: 11 } },
    grid: { top: 18, left: 90, right: 24, bottom: 38 },
    xAxis: { type: 'value', axisLabel: { color: c.sub }, splitLine: { lineStyle: { color: c.grid } } },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => r[0]), axisLabel: { color: c.text } },
    series: [
      { name: '正面', type: 'bar', stack: 's', barWidth: 18, itemStyle: { color: '#16a34a' }, data: rows.map((r) => r[1].pos) },
      { name: '中性/混合', type: 'bar', stack: 's', itemStyle: { color: '#f59e0b' }, data: rows.map((r) => r[1].mix) },
      { name: '负面', type: 'bar', stack: 's', itemStyle: { color: '#e11d48', borderRadius: [0, 6, 6, 0] }, data: rows.map((r) => r[1].neg) },
    ],
  }, true);
}

export function renderTrendChart(keywordIntel) {
  const chart = getChart('chartTrend');
  if (!chart) return;
  const c = themeColors();
  const palette = {
    '华为手机': '#e11d48',
    'iPhone': '#2563eb',
    '小米手机': '#f97316',
    '华为Pura': '#ec4899',
    '华为FreeClip': '#10b981',
  };

  const entries = Object.values(keywordIntel).filter((k) => Array.isArray(k.daily) && k.daily.length > 0);
  const dateSet = new Set();
  for (const e of entries) {
    for (const d of e.daily) {
      const dt = d.dateKey || d.date || d.dt || d.day;
      if (dt) dateSet.add(String(dt));
    }
  }
  const dates = Array.from(dateSet).sort();

  const series = entries.map((e) => {
    const byDate = new Map();
    for (const d of e.daily) {
      const dt = String(d.dateKey || d.date || d.dt || d.day || '');
      const val = Number(d.searchScore ?? d.score ?? d.value ?? d.index ?? 0);
      byDate.set(dt, val);
    }
    return {
      name: e.keyword,
      type: 'line',
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2.5, color: palette[e.keyword] || undefined },
      itemStyle: { color: palette[e.keyword] || undefined },
      data: dates.map((dt) => byDate.get(dt) ?? null),
    };
  });

  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0, textStyle: { color: c.sub, fontSize: 11 } },
    grid: { top: 20, left: 64, right: 20, bottom: 42 },
    xAxis: { type: 'category', data: dates.map((d) => d.slice(5)), axisLabel: { color: c.sub } },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: c.sub,
        formatter: (v) => (v >= 10000 ? `${Number((v / 10000).toFixed(1))}w` : v),
      },
      splitLine: { lineStyle: { color: c.grid } },
    },
    series,
  }, true);
}

export function renderProfileChart(kwObj) {
  const chart = getChart('chartProfile');
  if (!chart || !kwObj) return;
  const c = themeColors();
  const tags = (kwObj.personalTags && kwObj.personalTags.length ? kwObj.personalTags : kwObj.contentTags) || [];
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v) => `${v}%` },
    grid: { top: 14, left: 86, right: 28, bottom: 20 },
    xAxis: { type: 'value', axisLabel: { color: c.sub, formatter: '{value}%' }, splitLine: { lineStyle: { color: c.grid } } },
    yAxis: { type: 'category', inverse: true, data: tags.map((t) => t.name), axisLabel: { color: c.text } },
    series: [{
      type: 'bar',
      barWidth: 16,
      itemStyle: { color: '#e11d48', borderRadius: [0, 6, 6, 0] },
      data: tags.map((t) => Number(t.percent || 0)),
    }],
  }, true);
}

export function renderAppleArchChart(archetypes = []) {
  const chart = getChart('chartAppleArch');
  if (!chart || !archetypes.length) return;
  const c = themeColors();
  const shortLabel = (t) => {
    const map = {
      '双持联动与跨生态对比': '双持与对比',
      '实用技巧、系统设置与必装应用': '实用技巧',
      '配件穿搭与外观美化': '配件与外观',
      '痛点吐槽与使用避坑': '痛点吐槽',
      '新品形态与销量热议': '新品热议',
      '门店趣闻与创意整活': '创意整活',
    };
    return map[t] || t.slice(0, 6);
  };

  chart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const idx = params[0]?.dataIndex ?? 0;
        const a = archetypes[idx];
        if (!a) return '';
        return `<b>${a.title}</b>（${a.noteCount} 篇 · 自然 ${a.naturalRate}%）<br/>` +
          `收藏/点赞比：<b>${a.favLikeRatio}%</b><br/>` +
          `平均收藏：${a.avgFav.toLocaleString('zh-CN')} · 平均评论：${a.avgCmt.toLocaleString('zh-CN')}<br/>` +
          `平均阅读：${a.avgRead >= 10000 ? `${(a.avgRead / 10000).toFixed(1)}w` : a.avgRead}`;
      },
    },
    legend: { bottom: 0, itemGap: 14, textStyle: { color: c.sub, fontSize: 11 } },
    grid: { top: 24, left: 48, right: 54, bottom: 52 },
    xAxis: {
      type: 'category',
      data: archetypes.map((a) => shortLabel(a.title)),
      axisLabel: { color: c.text, interval: 0, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '藏赞比 %',
        nameTextStyle: { color: c.sub, fontSize: 11 },
        axisLabel: { color: c.sub, formatter: '{value}%' },
        splitLine: { lineStyle: { color: c.grid } },
      },
      {
        type: 'value',
        name: '均评论',
        nameTextStyle: { color: c.sub, fontSize: 11 },
        axisLabel: { color: c.sub },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '收藏/点赞比 (%)',
        type: 'bar',
        barWidth: 22,
        yAxisIndex: 0,
        itemStyle: { color: '#2563eb', borderRadius: [6, 6, 0, 0] },
        data: archetypes.map((a) => a.favLikeRatio),
      },
      {
        name: '平均评论数',
        type: 'line',
        smooth: true,
        yAxisIndex: 1,
        symbolSize: 7,
        lineStyle: { width: 2.5, color: '#e11d48' },
        itemStyle: { color: '#e11d48' },
        data: archetypes.map((a) => a.avgCmt),
      },
    ],
  }, true);
}

export function renderAppleTagsChart(tags = [], metric = 'reachScore') {
  const chart = getChart('chartAppleTags');
  if (!chart) return;
  const c = themeColors();
  const top = [...tags]
    .sort((a, b) => (b[metric] - a[metric]) || (b.count - a.count))
    .slice(0, 10);

  const meta = {
    reachScore: { name: '综合指数', color: '#2563eb', fmt: (v) => `${v} 分` },
    avgFav: { name: '均收藏', color: '#16a34a', fmt: (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}w` : v) },
    avgRead: { name: '均阅读', color: '#e11d48', fmt: (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}w` : v) },
    favLikeRatio: { name: '藏赞比', color: '#f59e0b', fmt: (v) => `${v}%` },
  }[metric] || { name: '综合指数', color: '#2563eb', fmt: (v) => v };

  chart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const idx = params[0]?.dataIndex ?? 0;
        const t = top[idx];
        if (!t) return '';
        return `<b>#${t.tag}</b>（${t.categoryLabel}）<br/>` +
          `样本：${t.count} 篇（自然 ${t.naturalCount} 篇）<br/>` +
          `综合指数：${t.reachScore} 分 · 藏赞比：${t.favLikeRatio}%<br/>` +
          `均阅读：${t.avgRead >= 10000 ? `${(t.avgRead / 10000).toFixed(1)}w` : t.avgRead} · 均收藏：${t.avgFav}`;
      },
    },
    grid: { top: 12, left: 108, right: 32, bottom: 24 },
    xAxis: {
      type: 'value',
      axisLabel: { color: c.sub, formatter: (v) => meta.fmt(v) },
      splitLine: { lineStyle: { color: c.grid } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: top.map((t) => `#${t.tag.length > 9 ? `${t.tag.slice(0, 9)}…` : t.tag}`),
      axisLabel: { color: c.text, fontSize: 11.5 },
    },
    series: [{
      name: meta.name,
      type: 'bar',
      barWidth: 15,
      itemStyle: { color: meta.color, borderRadius: [0, 6, 6, 0] },
      data: top.map((t) => t[metric]),
    }],
  }, true);
}
