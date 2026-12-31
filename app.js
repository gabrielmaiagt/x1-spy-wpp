const $ = s => document.querySelector(s);
let DATA = null, DATES = [];
const state = { period: 'today', from: null, to: null, withUpsell: true };
const brl = v => v == null || isNaN(v) ? '—' : 'R$ ' + Number(v).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const usd = v => v == null || isNaN(v) ? '—' : 'US$ ' + Number(v).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const num = v => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR');
const pct = (v, d = 1) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d}) + '%';
const xx = v => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + 'x';
const dateBR = s => { const [y,m,d] = s.split('-'); return `${d}/${m}`; };
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0,10); };
const optLabel = o => o === 'CONVERSATIONS' ? 'Conversas' : o === 'OFFSITE_CONVERSIONS' ? 'Conversões' : o === 'LINK_CLICKS' ? 'Cliques no link' : (o || '—');
const optClass = o => o === 'CONVERSATIONS' ? 'opt-conv' : o === 'OFFSITE_CONVERSIONS' ? 'opt-buy' : 'opt-click';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function daySummary(d) {
  if (d.summary) return d.summary;
  const s = {spend_usd:0,spend_brl:0,impressions:0,link_clicks:0,conversations:0,leads_total:0,sales_total:0,sales_upsell_total:0,revenue_brl:0,base_revenue_brl:0,upsell_revenue_brl:0};
  Object.values(d.campaigns || {}).forEach(c => {
    s.spend_usd += c.spend_usd || 0; s.spend_brl += c.spend_brl || 0; s.impressions += c.impressions || 0;
    s.link_clicks += c.link_clicks || 0; s.conversations += c.conversations || 0; s.leads_total += c.leads || 0;
    s.sales_total += c.sales || 0; s.sales_upsell_total += c.sales_upsell || 0;
    s.revenue_brl += c.revenue_brl || 0; s.upsell_revenue_brl += c.upsell_revenue_brl || 0;
  });
  s.base_revenue_brl = s.revenue_brl - s.upsell_revenue_brl;
  return s;
}

function periodDates() {
  const ref = DATES[DATES.length - 1];
  let arr = [];
  if (state.period === 'today') arr = [ref];
  else if (state.period === 'yesterday') arr = [addDays(ref, -1)];
  else if (state.period === '7d') { for (let i = 6; i >= 0; i--) arr.push(addDays(ref, -i)); }
  else if (state.period === '30d') { for (let i = 29; i >= 0; i--) arr.push(addDays(ref, -i)); }
  else if (state.period === 'all') arr = DATES.slice();
  else if (state.period === 'custom') {
    const a = state.from || ref, b = state.to || ref;
    const lo = a <= b ? a : b, hi = a <= b ? b : a;
    for (let d = lo; d <= hi; d = addDays(d, 1)) arr.push(d);
  }
  return arr.filter(d => DATA.days[d]);
}

function aggregate(dates) {
  const T = {spend_usd:0,spend_brl:0,impressions:0,link_clicks:0,conversations:0,leads:0,sales:0,sales_upsell:0,rev_full:0,rev_up:0,base_rev:0};
  const camps = {}, ads = {};
  for (const ds of dates) {
    const d = DATA.days[ds]; if (!d) continue;
    const s = daySummary(d);
    T.spend_usd += s.spend_usd || 0; T.spend_brl += s.spend_brl || 0; T.impressions += s.impressions || 0;
    T.link_clicks += s.link_clicks || 0; T.conversations += s.conversations || 0; T.leads += s.leads_total || 0;
    T.sales += s.sales_total || 0; T.sales_upsell += s.sales_upsell_total || 0;
    T.rev_full += (s.revenue_brl || 0); T.rev_up += (s.upsell_revenue_brl || 0); T.base_rev += (s.base_revenue_brl || 0);
    for (const [cid, c] of Object.entries(d.campaigns || {})) {
      const m = camps[cid] ||= {id:cid, meta: DATA.campaigns[cid] || {id:cid,name:cid,optimization_goal:'',status:''}, spend_usd:0,spend_brl:0,impressions:0,link_clicks:0,conversations:0,leads:0,sales:0,sales_upsell:0,rev_full:0,rev_up:0};
      m.spend_usd += c.spend_usd || 0; m.spend_brl += c.spend_brl || 0; m.impressions += c.impressions || 0;
      m.link_clicks += c.link_clicks || 0; m.conversations += c.conversations || 0; m.leads += c.leads || 0;
      m.sales += c.sales || 0; m.sales_upsell += c.sales_upsell || 0; m.rev_full += c.revenue_brl || 0;
      m.rev_up += (c.revenue_brl || 0) - (c.revenue_brl || 0) * 0 + (c.upsell_revenue_brl || 0) * 0; // placeholder
      m.rev_up = (m.rev_up || 0);
      m.upsell_rev = (m.upsell_rev || 0) + (c.upsell_revenue_brl || 0) + ((c.revenue_brl || 0) * 0);
    }
    for (const [aid, a] of Object.entries(d.ads || {})) {
      const meta = DATA.ads[aid] || {id:aid,name:aid,campaign_id:''};
      const key = meta.name || aid;
      const m = ads[key] ||= {id:key, meta:{id:key,name:key,post_url:meta.post_url||'',campaign_id:''}, campaign_ids:[], spend_usd:0,spend_brl:0,impressions:0,link_clicks:0,conversations:0,leads:0,sales:0,sales_upsell:0,rev:0};
      if (meta.campaign_id && !m.campaign_ids.includes(meta.campaign_id)) m.campaign_ids.push(meta.campaign_id);
      m.spend_usd += a.spend_usd || 0; m.spend_brl += a.spend_brl || 0; m.impressions += a.impressions || 0;
      m.link_clicks += a.link_clicks || 0; m.conversations += a.conversations || 0; m.leads += a.leads || 0;
      m.sales += a.sales || 0; m.sales_upsell += a.sales_upsell || 0; m.rev += a.revenue_brl || 0;
    }
  }
  // upsell per campaign: sum from days directly (fix above)
  for (const [cid, m] of Object.entries(camps)) {
    let up = 0; for (const ds of dates) { const c = DATA.days[ds]?.campaigns?.[cid]; if (c) up += c.upsell_revenue_brl || 0; }
    m.upsell_rev = up; m.base_rev = m.rev_full - up;
  }
  T.rev = state.withUpsell ? T.rev_full : T.base_rev;
  T.ticket = T.sales ? T.rev / T.sales : null;
  T.roas = T.spend_brl ? T.rev / T.spend_brl : null;
  T.profit = T.rev - T.spend_brl;
  T.cpl = T.leads ? T.spend_brl / T.leads : null;
  T.cpconv = T.conversations ? T.spend_brl / T.conversations : null;
  T.cac = T.sales ? T.spend_brl / T.sales : null;
  T.conv = T.leads ? 100 * T.sales / T.leads : null;
  T.ctr = T.impressions ? 100 * T.link_clicks / T.impressions : null;
  return {T, camps, ads};
}

function render() {
  if (!DATA) return;
  const dates = periodDates();
  const {T, camps, ads} = aggregate(dates);
  const offer = DATA.offer;
  $('#syncStamp').textContent = 'atualizado ' + new Date(DATA.updated_at).toLocaleString('pt-BR', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  $('#lastUpdate').textContent = new Date(DATA.updated_at).toLocaleString('pt-BR', {day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  $('#todayHint').textContent = state.period === 'today' ? 'visão de hoje' : `${dates.length} dia${dates.length>1?'s':''} selecionado${dates.length>1?'s':''}`;
  $('#accountLine').textContent = `${offer.account} · ${offer.business} · ${offer.currency}`;
  $('#offerChips').innerHTML = [
    `<span class="chip">Base <b>MX$ ${offer.base_price_mxn}</b></span>`,
    `<span class="chip">US$ 1 = <b>R$ ${String(offer.brl_rate).replace('.',',')}</b></span>`,
    `<span class="chip">Instância <b>API Oficial</b></span>`,
    `<span class="chip">Oferta desde <b>${dateBR(offer.start)}/2026</b></span>`
  ].join('');

  // KPIs
  const kpis = [
    ['Investimento', brl(T.spend_brl), usd(T.spend_usd), ''],
    ['Faturamento', brl(T.rev), state.withUpsell ? `com upsell · base ${brl(T.base_rev)}` : `sem upsell (base MX$100)`, state.withUpsell && T.rev_up ? 'good' : ''],
    ['Lucro', brl(T.profit), T.spend_brl ? `margem ${pct(100*T.profit/T.spend_brl)}` : '', T.profit >= 0 ? 'good' : 'bad'],
    ['ROAS', xx(T.roas), T.spend_brl ? 'faturamento ÷ gasto' : '', T.roas >= 1 ? 'good' : (T.spend_brl ? 'bad' : '')],
    ['Vendas', num(T.sales), `${T.sales_upsell} com upsell`, T.sales ? 'good' : ''],
    ['Conversão lead→venda', pct(T.conv), `${T.sales} / ${num(T.leads)} leads`, T.conv >= 15 ? 'good' : ''],
    ['Ticket médio', brl(T.ticket), `MX$ ${T.sales ? (T.rev/MXN_RATE_APPROX/T.sales).toFixed(0) : '—'}`],
    ['Leads (ZapData)', num(T.leads), `${num(T.conversations)} conversas Meta`, ''],
    ['Custo por conversa', brl(T.cpconv), `${num(T.conversations)} conversas`, ''],
    ['Custo por lead', brl(T.cpl), `${num(T.leads)} leads`, ''],
    ['Custo por venda', brl(T.cac), `${num(T.sales)} vendas`, ''],
  ];
  $('#kpis').innerHTML = kpis.map(k => `<div class="kpi ${k[3]}"><div class="l">${k[0]}</div><div class="v">${k[1]}</div><div class="s">${k[2] || '&nbsp;'}</div></div>`).join('');

  // Funnel
  const ctr = T.impressions ? 100 * T.link_clicks / T.impressions : null;
  const convRate = T.conversations ? 100 * T.leads / T.conversations : null;
  const saleRate = T.leads ? 100 * T.sales / T.leads : null;
  $('#funnelHint').textContent = `${dates.length} dia${dates.length>1?'s':''}`;
  $('#funnel').innerHTML = [
    ['', num(T.impressions), 'Impressões', 'topo do anúncio'],
    ['blue', num(T.link_clicks), 'Cliques no link', `CTR ${pct(ctr,2)}`],
    ['blue', num(T.conversations), 'Conversas Meta', `custo ${brl(T.cpconv)}`],
    ['amber', num(T.leads), 'Leads ZapData', `Meta: ${num(T.conversations)} conversas`],
    ['green', num(T.sales), 'Vendas', `${pct(saleRate)} dos leads · ${brl(T.rev)}`],
  ].map(f => `<div class="fstep ${f[0]}"><div class="n">${f[1]}</div><div class="t">${f[2]}</div><div class="r">${f[3]}</div></div>`).join('');

  // Campaigns
  const list = Object.values(camps).filter(c => c.spend_brl > 0 || c.leads > 0 || c.sales > 0 || c.meta.status === 'ACTIVE');
  list.sort((a,b) => (b.spend_brl - a.spend_brl) || (b.sales - a.sales));
  if (!list.length) $('#campaigns').innerHTML = '<div class="empty">Sem campanhas com atividade nesse período.</div>';
  else $('#campaigns').innerHTML = list.map(c => {
    const meta = DATA.campaigns[c.meta.id] || c.meta;
    const rev = state.withUpsell ? c.rev_full : (c.base_rev || c.rev_full - (c.upsell_rev || 0));
    const roas = c.spend_brl ? rev / c.spend_brl : null;
    const cpa = c.sales ? c.spend_brl / c.sales : null;
    const cpc = c.conversations ? c.spend_brl / c.conversations : null;
    const ctr = c.impressions ? 100 * c.link_clicks / c.impressions : null;
    const live = meta.status === 'ACTIVE';
    const goal = meta.optimization_goal || '';
    const metrics = [
      ['Gasto', brl(c.spend_brl), usd(c.spend_usd), ''],
      ['Impressões', num(c.impressions), `CTR ${pct(ctr,2)}`, ''],
      ['Conversas', num(c.conversations), `R$ ${cpc ? cpc.toFixed(2).replace('.',',') : '—'} / conversa`, ''],
      ['Leads', num(c.leads), c.leads ? `R$ ${(c.spend_brl/c.leads).toFixed(2).replace('.',',')} / lead` : '—', ''],
      ['Vendas', num(c.sales), `${c.sales_upsell || 0} com upsell`, c.sales ? 'good' : ''],
      ['Faturamento', brl(rev), state.withUpsell && c.upsell_rev ? `upsell ${brl(c.upsell_rev)}` : (c.sales ? 'base MX$100' : '—'), rev ? 'good' : ''],
      ['ROAS', xx(roas), c.spend_brl ? 'fat ÷ gasto' : '—', roas >= 1 ? 'good' : (c.spend_brl ? 'bad' : '')],
      ['Custo/venda', brl(cpa), c.sales ? 'vendas ÷ gasto' : 'sem venda', c.sales && cpa ? '' : ''],
    ];
    return `<div class="camp-card ${live ? 'active' : ''}">
      <div class="camp-top">
        <div class="camp-name">${esc(meta.display_name || meta.name)}</div>
        <span class="badge ${live ? 'live' : 'paused'}">${live ? 'Ativa' : 'Pausada'}</span>
        <span class="badge ${optClass(goal)}">Otimização: ${optLabel(goal)}</span>
        <span class="badge budget">${meta.daily_budget_usd ? `US$ ${meta.daily_budget_usd}/dia` : 'orçamento —'}</span>
      </div>
      <div class="camp-metrics">${metrics.map(m => `<div class="cm ${m[3]}"><div class="l">${m[0]}</div><div class="v">${m[1]}</div><div class="l" style="margin-top:2px;text-transform:none;letter-spacing:0;font-weight:600;color:var(--muted)">${m[2] || '&nbsp;'}</div></div>`).join('')}</div>
    </div>`;
  }).join('');

  // Charts
  const chartDays = dates.map(ds => ({ds, s: daySummary(DATA.days[ds])}));
  drawMoney(chartDays); drawFlow(chartDays);

  // Days table
  const rows = [...chartDays].sort((a,b) => b.ds.localeCompare(a.ds));
  $('#daysTable').innerHTML = `<thead><tr><th>Dia</th><th>Gasto</th><th>Impressões</th><th>Conversas</th><th>Leads</th><th>Vendas</th><th>Faturamento</th><th>Custo/lead</th><th>Custo/venda</th><th>ROAS</th></tr></thead><tbody>${rows.map(({ds,s}) => {
    const rev = state.withUpsell ? (s.revenue_brl || 0) : (s.base_revenue_brl ?? (s.revenue_brl || 0));
    const roas = s.spend_brl ? rev / s.spend_brl : null;
    const cpl = s.leads_total ? s.spend_brl / s.leads_total : null;
    const cac = s.sales_total ? s.spend_brl / s.sales_total : null;
    return `<tr class="clickable" data-date="${ds}"><td><strong>${dateBR(ds)}</strong> <span class="muted">${['dom','seg','ter','qua','qui','sex','sáb'][new Date(ds+'T12:00:00Z').getUTCDay()]}</span></td><td>${brl(s.spend_brl)}</td><td>${num(s.impressions)}</td><td>${num(s.conversations)}</td><td>${num(s.leads_total)}</td><td class="strong ${s.sales_total?'good':''}">${num(s.sales_total)}</td><td>${brl(rev)}</td><td>${brl(cpl)}</td><td>${brl(cac)}</td><td class="${roas>=1?'good':(s.spend_brl?'bad':'')}">${xx(roas)}</td></tr>`;
  }).join('')}</tbody>`;
  document.querySelectorAll('#daysTable tr.clickable').forEach(tr => tr.addEventListener('click', () => {
    const ds = tr.dataset.date; state.period = 'custom'; state.from = ds; state.to = ds; $('#dateFrom').value = ds; $('#dateTo').value = ds;
    document.querySelectorAll('#periodBtns .seg').forEach(b => b.classList.toggle('active', b.dataset.period === 'custom'));
    render();
  }));

  // Creatives table
  const creatives = Object.values(ads).filter(a => a.leads > 0 || a.sales > 0 || a.spend_brl > 0);
  creatives.sort((a,b) => (b.sales - a.sales) || (b.rev - a.rev) || (b.leads - a.leads));
  if (!creatives.length) $('#creativesTable').innerHTML = '';
  else $('#creativesTable').innerHTML = `<thead><tr><th>Criativo</th><th>Leads</th><th>Vendas</th><th>Faturamento</th><th>Conv.</th><th>Gasto</th><th>ROAS</th></tr></thead><tbody>${creatives.slice(0,25).map(a => {
    const meta = a.meta || {name:a.id,campaign_id:''};
    const camp = (a.campaign_ids || []).map(cid => DATA.campaigns[cid]?.display_name || DATA.campaigns[cid]?.name || '').filter(Boolean).join(' · ');
    const rev = state.withUpsell ? a.rev : Math.max(0, a.rev - (a.rev - 0)); // ad upsell not stored separately; fallback full
    const roas = a.spend_brl ? a.rev / a.spend_brl : null;
    return `<tr><td><strong>${esc(meta.name || a.id)}</strong>${meta.post_url ? ` <a href="${esc(meta.post_url)}" target="_blank" rel="noopener" style="color:#60a5fa;text-decoration:none">↗</a>` : ''}<div class="muted" style="font-size:10.5px">${esc(camp)}</div></td><td>${num(a.leads)}</td><td class="${a.sales?'good':''}">${num(a.sales)}</td><td>${brl(a.rev)}</td><td>${a.leads ? pct(100*a.sales/a.leads) : '—'}</td><td>${a.spend_brl ? brl(a.spend_brl) : '—'}</td><td class="${roas>=1?'good':''}">${xx(roas)}</td></tr>`;
  }).join('')}</tbody>`;

  // Sales list
  const sales = [];
  for (const ds of dates) for (const s of (DATA.days[ds].sales || [])) sales.push({...s, ds});
  sales.sort((a,b) => b.at.localeCompare(a.at));
  $('#salesHint').textContent = `${sales.length} venda${sales.length===1?'':'s'} no período`;
  if (!sales.length) $('#salesList').innerHTML = '<div class="empty">Nenhuma venda no período.</div>';
  else $('#salesList').innerHTML = sales.slice(0,80).map(s => {
    const meta = DATA.ads[s.ad_id] || {};
    const camp = DATA.campaigns[s.campaign_id]?.display_name || DATA.campaigns[s.campaign_id]?.name || '';
    const who = (s.name || 'Sem nome') + (s.phone ? ` · ••••${String(s.phone).slice(-4)}` : '');
    return `<div class="sale"><div class="time">${s.time}</div><div><div class="who">${esc(who)} ${s.has_upsell ? '<span class="badge-up">upsell</span>' : ''}</div><div class="meta">${dateBR(s.ds)} · ${esc(meta.name || s.ad_id || 'sem atribuição')}${camp ? ' · ' + esc(camp.replace(/^1-1-.*?CBO\s*-\s*/,'')) : ''}</div></div><div class="amount">${brl(s.value_brl)}<small>MX$ ${num(s.amount_mxn)}</small></div></div>`;
  }).join('');

  $('#foot').innerHTML = `Fonte: ZapData (vendas, contatos, anúncios Meta sincronizados) + Meta Ads. Atualizado em ${new Date(DATA.updated_at).toLocaleString('pt-BR')}. Período da oferta: ${dateBR(offer.start)}/2026 → hoje. “Sem upsell” considera apenas o valor base de MX$ ${offer.base_price_mxn} por venda; “com upsell” inclui vendas acima de MX$ ${offer.base_price_mxn} (upsell). Câmbio de exibição: US$ 1 = R$ ${String(offer.brl_rate).replace('.',',')} · MX$ 1 = R$ ${String(offer.mxn_rate).replace('.',',')}.`;
}

const MXN_RATE_APPROX = 0.285425;

function drawMoney(days) {
  const el = $('#chartMoney'); if (!el) return;
  if (!days.length) { el.innerHTML = '<div class="empty">Sem dados.</div>'; return; }
  const n = Math.max(days.length, 1), W = Math.max(820, n * 54), H = 225, L = 48, R = 16, T = 18, B = 34;
  const max = Math.max(1, ...days.map(d => Math.max(d.s.spend_brl || 0, (state.withUpsell ? d.s.revenue_brl : d.s.base_revenue_brl) || 0)));
  const iw = (W - L - R) / n, bw = Math.min(15, iw * 0.28);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
  for (let i = 0; i <= 4; i++) { const y = T + (H - T - B) * i / 4; s += `<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="#1e2a36" stroke-width="1"/><text x="${L-6}" y="${y+3}" text-anchor="end" font-size="9" fill="#6b7f92">${Math.round(max*(1-i/4))}</text>`; }
  days.forEach((d, i) => {
    const x = L + i * iw + iw/2;
    const sv = d.s.spend_brl || 0, rv = state.withUpsell ? (d.s.revenue_brl || 0) : (d.s.base_revenue_brl || 0);
    const h1 = (H - T - B) * sv / max, h2 = (H - T - B) * rv / max;
    s += `<rect x="${x-bw-2}" y="${H-B-h1}" width="${bw}" height="${Math.max(1,h1)}" rx="3" fill="#f59e0b" opacity=".85"><title>${dateBR(d.ds)} gasto ${brl(sv)}</title></rect>`;
    s += `<rect x="${x+2}" y="${H-B-h2}" width="${bw}" height="${Math.max(1,h2)}" rx="3" fill="#60a5fa" opacity=".85"><title>${dateBR(d.ds)} faturamento ${brl(rv)}</title></rect>`;
    if (days.length <= 12 || i % 2 === 0) s += `<text x="${x}" y="${H-14}" text-anchor="middle" font-size="9.5" fill="#8fa3b5">${dateBR(d.ds)}</text>`;
  });
  s += `<g font-size="10" fill="#a9bac8"><rect x="${L}" y="4" width="9" height="9" rx="2" fill="#f59e0b"/><text x="${L+13}" y="12">Investimento</text><rect x="${L+95}" y="4" width="9" height="9" rx="2" fill="#60a5fa"/><text x="${L+108}" y="12">Faturamento</text></g></svg>`;
  el.innerHTML = s;
}

function drawFlow(days) {
  const el = $('#chartFlow'); if (!el) return;
  if (!days.length) { el.innerHTML = '<div class="empty">Sem dados.</div>'; return; }
  const n = Math.max(days.length, 1), W = Math.max(760, n * 54), H = 225, L = 38, R = 16, T = 18, B = 34;
  const max = Math.max(1, ...days.map(d => Math.max(d.s.leads_total || 0, d.s.conversations || 0, d.s.sales_total || 0)));
  const iw = (W - L - R) / n, bw = Math.min(14, iw * 0.26);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
  for (let i = 0; i <= 4; i++) { const y = T + (H - T - B) * i / 4; s += `<line x1="${L}" y1="${y}" x2="${W-R}" y2="${y}" stroke="#1e2a36" stroke-width="1"/><text x="${L-6}" y="${y+3}" text-anchor="end" font-size="9" fill="#6b7f92">${Math.round(max*(1-i/4))}</text>`; }
  days.forEach((d, i) => {
    const x = L + i * iw + iw/2;
    const vals = [[d.s.conversations || 0, '#c084fc', -1], [d.s.leads_total || 0, '#60a5fa', 0], [d.s.sales_total || 0, '#22c55e', 1]];
    vals.forEach(([v, col, k]) => {
      const h = (H - T - B) * v / max;
      s += `<rect x="${x + k*bw - bw/2}" y="${H-B-h}" width="${bw-1}" height="${Math.max(1,h)}" rx="3" fill="${col}" opacity=".88"><title>${dateBR(d.ds)}: ${v}</title></rect>`;
    });
    if (days.length <= 12 || i % 2 === 0) s += `<text x="${x}" y="${H-14}" text-anchor="middle" font-size="9.5" fill="#8fa3b5">${dateBR(d.ds)}</text>`;
  });
  s += `<g font-size="10" fill="#a9bac8"><rect x="${L}" y="4" width="9" height="9" rx="2" fill="#c084fc"/><text x="${L+13}" y="12">Conversas</text><rect x="${L+92}" y="4" width="9" height="9" rx="2" fill="#60a5fa"/><text x="${L+105}" y="12">Leads</text><rect x="${L+155}" y="4" width="9" height="9" rx="2" fill="#22c55e"/><text x="${L+168}" y="12">Vendas</text></g></svg>`;
  el.innerHTML = s;
}

function setPeriodButtons() {
  document.querySelectorAll('#periodBtns .seg').forEach(b => b.classList.toggle('active', b.dataset.period === state.period));
}
async function load() {
  try {
    const r = await fetch('data/history.json?t=' + Date.now(), {cache:'no-store'});
    if (!r.ok) throw new Error('HTTP ' + r.status);
    DATA = await r.json(); DATES = Object.keys(DATA.days).sort();
    $('#dateFrom').min = DATES[0]; $('#dateFrom').max = DATES[DATES.length-1];
    $('#dateTo').min = DATES[0]; $('#dateTo').max = DATES[DATES.length-1];
    if (!state.from) { state.from = DATES[DATES.length-1]; $('#dateFrom').value = state.from; }
    if (!state.to) { state.to = DATES[DATES.length-1]; $('#dateTo').value = state.to; }
    render();
  } catch (e) { $('#syncStamp').textContent = 'erro ao carregar dados'; console.error(e); }
}
document.querySelectorAll('#periodBtns .seg').forEach(b => b.addEventListener('click', () => {
  state.period = b.dataset.period; setPeriodButtons();
  if (state.period === 'custom') { if (!state.from) state.from = DATES[DATES.length-1]; if (!state.to) state.to = state.from; $('#dateFrom').value = state.from; $('#dateTo').value = state.to; }
  render();
}));
$('#dateFrom').addEventListener('change', e => { state.from = e.target.value; state.period = 'custom'; setPeriodButtons(); render(); });
$('#dateTo').addEventListener('change', e => { state.to = e.target.value; state.period = 'custom'; setPeriodButtons(); render(); });
document.querySelectorAll('#upsellToggle .seg').forEach(b => b.addEventListener('click', () => {
  state.withUpsell = b.dataset.up === '1';
  document.querySelectorAll('#upsellToggle .seg').forEach(x => x.classList.toggle('active', x === b));
  render();
}));
$('#refreshBtn').addEventListener('click', load);
load();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW falhou', err));
  });
}
