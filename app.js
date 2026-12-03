(function () {
  'use strict';

  // Paleta institucional (tonos azules y acentos complementarios sobrios para series múltiples)
  const COLORS = {
    licencia: '#1B4F8A',
    fifo: '#2E86DE',
    balance: '#CBD8E8',
    lineHighlight: '#0B2545',
    seriesPalette: [
      '#0B2545',
      '#2E86DE',
      '#0284C7',
      '#4F46E5',
      '#0D9488',
      '#6366F1',
      '#0369A1',
      '#3B82F6',
      '#1D4ED8',
      '#64748B',
      '#0EA5E9',
      '#1E3A8A'
    ]
  };

  const state = {
    data: null,
    filterTipo: 'ALL',
    filterEstado: 'ALL',
    search: '',
    rankingSort: 'uso_desc',
    evoTab: 'comparativa',
    compSource: 'FIFO',
    compMetric: 'uso_pct',
    selectedProducts: {
      FIFO: new Set(),
      Licencia: new Set()
    },
    detailId: null,
    tableSort: { key: 'uso_actual_pct', dir: 'desc' }
  };

  let chartRanking = null;
  let chartComparativa = null;
  let chartDetalle = null;

  const fmtNum = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
  const fmtPct = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function formatNumber(n, unit) {
    if (n === null || n === undefined || Number.isNaN(n)) return '—';
    return unit ? `${fmtNum.format(n)} ${unit}` : fmtNum.format(n);
  }

  function formatPct(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '—';
    return `${fmtPct.format(n)}%`;
  }

  function formatIsoDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
    const [y, m, d] = iso.split('-');
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1]} ${y}`;
  }

  function formatShortPeriod(periodo) {
    // "01/10/2026-30/10/2026" -> "Oct 2026"
    const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(periodo || '');
    if (!match) return periodo || '—';
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${months[parseInt(match[2], 10) - 1]} ${match[3]}`;
  }

  async function loadData() {
    try {
      const resp = await fetch('data/cuotas.json', { cache: 'no-store' });
      if (resp.ok) return await resp.json();
    } catch (_) {
      // Fallback cuando se abre localmente vía file://
    }
    if (window.CUOTAS_DATA) return window.CUOTAS_DATA;
    throw new Error('No se pudieron cargar los datos de cuotas.');
  }

  function getFilteredCuotas() {
    const q = state.search.trim().toLowerCase();
    return state.data.cuotas.filter((c) => {
      if (state.filterTipo !== 'ALL' && c.tipo !== state.filterTipo) return false;
      if (state.filterEstado === 'ACTIVE' && c.uso_actual_pct <= 0) return false;
      if (state.filterEstado === 'FULL' && c.uso_actual_pct < 99.9) return false;
      if (state.filterEstado === 'ZERO' && c.uso_actual_pct > 0) return false;
      if (q) {
        const hay = [c.producto, c.descripcion_en, c.codigo_orden, c.trq_acuerdo, c.fuente]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderHeaderAndFooter() {
    const meta = state.data.metadata;
    document.getElementById('meta-fifo-date').textContent = formatIsoDate(meta.ultimo_corte_fifo);
    document.getElementById('meta-lic-date').textContent = formatShortPeriod(meta.ultimo_corte_licencia);
    document.getElementById('meta-generated').textContent = meta.generado_en || '—';

    const list = document.getElementById('fuentes-list');
    list.innerHTML = '';
    (state.data.fuentes || []).forEach((f) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = f.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = f.seccion ? `${f.nombre} — ${f.seccion}` : f.nombre;
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function renderKPIs(cuotas) {
    const total = cuotas.length;
    const fifoCount = cuotas.filter((c) => c.tipo === 'FIFO').length;
    const licCount = cuotas.filter((c) => c.tipo === 'Licencia').length;
    const activas = cuotas.filter((c) => c.uso_actual_pct > 0);
    const agotadas = cuotas.filter((c) => c.uso_actual_pct >= 99.9);
    const avgAll = total ? cuotas.reduce((s, c) => s + c.uso_actual_pct, 0) / total : 0;
    const avgActive = activas.length
      ? activas.reduce((s, c) => s + c.uso_actual_pct, 0) / activas.length
      : 0;

    document.getElementById('kpi-total').textContent = total;
    document.getElementById('kpi-total-sub').textContent = `${fifoCount} FIFO · ${licCount} Licencia`;

    document.getElementById('kpi-activas').textContent = `${activas.length} de ${total}`;
    document.getElementById('kpi-activas-sub').textContent =
      total ? `${fmtPct.format((activas.length / total) * 100)}% del conjunto filtrado` : '—';

    document.getElementById('kpi-agotadas').textContent = agotadas.length;
    document.getElementById('kpi-agotadas-sub').textContent =
      agotadas.length
        ? agotadas.slice(0, 2).map((c) => c.producto).join(', ') + (agotadas.length > 2 ? ` y ${agotadas.length - 2} más` : '')
        : 'Ninguna en la selección actual';

    document.getElementById('kpi-promedio').textContent = formatPct(avgAll);
    document.getElementById('kpi-promedio-sub').textContent =
      activas.length ? `Promedio en activas: ${formatPct(avgActive)}` : 'Sin cuotas activas';
  }

  function renderRankingChart(cuotas) {
    const el = document.getElementById('chart-ranking');
    if (!chartRanking) {
      chartRanking = echarts.init(el);
      chartRanking.on('click', (params) => {
        if (params && params.data && params.data.cuotaId) {
          openProductDetail(params.data.cuotaId);
        }
      });
    }

    const sorted = [...cuotas].sort((a, b) => {
      switch (state.rankingSort) {
        case 'uso_asc':
          return a.uso_actual_pct - b.uso_actual_pct || a.producto.localeCompare(b.producto);
        case 'vol_desc':
          return b.importaciones_actual - a.importaciones_actual || b.uso_actual_pct - a.uso_actual_pct;
        case 'alpha':
          return a.producto.localeCompare(b.producto);
        case 'uso_desc':
        default:
          return b.uso_actual_pct - a.uso_actual_pct || b.importaciones_actual - a.importaciones_actual;
      }
    });

    // Altura dinámica según cantidad de barras visibles
    const dynamicHeight = Math.max(260, sorted.length * 26 + 70);
    el.style.height = `${dynamicHeight}px`;
    chartRanking.resize();

    // ECharts horizontal pone el primer ítem abajo, así que invertimos para que el #1 quede arriba
    const reversed = [...sorted].reverse();

    const option = {
      animationDuration: 350,
      toolbox: {
        right: 12,
        top: 0,
        feature: {
          saveAsImage: {
            title: 'Descargar PNG',
            name: 'uso_cuotas_mercosur_ue',
            backgroundColor: '#ffffff',
            pixelRatio: 2
          }
        }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0b2545',
        borderColor: '#1b4f8a',
        textStyle: { color: '#ffffff', fontSize: 12 },
        formatter: (params) => {
          const d = params[0].data;
          const c = d.cuota;
          const corte = c.tipo === 'FIFO' ? formatIsoDate(c.ultimo_corte) : formatShortPeriod(c.ultimo_corte);
          return [
            `<div style="font-weight:700;margin-bottom:4px;">${c.producto}</div>`,
            `<div style="color:#bae6fd;margin-bottom:6px;">${c.tipo} · ${c.fuente}${c.codigo_orden ? ' · ' + c.codigo_orden : ''}</div>`,
            `<div>Utilización: <strong>${formatPct(c.uso_actual_pct)}</strong></div>`,
            `<div>Utilizado: <strong>${formatNumber(c.importaciones_actual, c.unidad)}</strong></div>`,
            `<div>Cuota habilitada: <strong>${formatNumber(c.volumen_actual, c.unidad)}</strong></div>`,
            `<div>Saldo disponible: <strong>${formatNumber(c.balance_actual, c.unidad)}</strong></div>`,
            `<div style="margin-top:4px;font-size:11px;color:#9ec0e6;">Corte: ${corte} (clic para ver detalle)</div>`
          ].join('');
        }
      },
      grid: {
        left: 235,
        right: 70,
        top: 30,
        bottom: 28
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: {
          formatter: '{value}%',
          color: '#6b7f96',
          fontSize: 11
        },
        splitLine: {
          lineStyle: { color: '#e6edf5', type: 'dashed' }
        }
      },
      yAxis: {
        type: 'category',
        data: reversed.map((c) => c.producto),
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#0f243d',
          fontSize: 12,
          fontWeight: 500,
          width: 220,
          overflow: 'truncate'
        }
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 16,
          showBackground: true,
          backgroundStyle: {
            color: '#eef3f9',
            borderRadius: [0, 4, 4, 0]
          },
          data: reversed.map((c) => ({
            value: c.uso_actual_pct,
            cuotaId: c.id,
            cuota: c,
            itemStyle: {
              color: c.tipo === 'Licencia' ? COLORS.licencia : COLORS.fifo,
              borderRadius: [0, 4, 4, 0]
            }
          })),
          label: {
            show: true,
            position: 'right',
            distance: 8,
            color: '#0f243d',
            fontSize: 11.5,
            fontWeight: 600,
            formatter: (p) => formatPct(p.value)
          }
        }
      ]
    };

    chartRanking.setOption(option, true);
  }

  function initDefaultSelections() {
    ['FIFO', 'Licencia'].forEach((tipo) => {
      const items = state.data.cuotas.filter((c) => c.tipo === tipo);
      const active = items.filter((c) => c.uso_actual_pct > 0);
      state.selectedProducts[tipo] = new Set((active.length ? active : items.slice(0, 5)).map((c) => c.id));
    });

    // Por defecto abrir detalle en Miel (caso más dinámico) o primera activa
    const miel = state.data.cuotas.find((c) => c.producto.toLowerCase() === 'miel');
    state.detailId = miel ? miel.id : state.data.cuotas[0].id;
  }

  function renderChips() {
    const container = document.getElementById('product-chips');
    const items = state.data.cuotas
      .filter((c) => c.tipo === state.compSource)
      .sort((a, b) => b.uso_actual_pct - a.uso_actual_pct || a.producto.localeCompare(b.producto));

    const selectedSet = state.selectedProducts[state.compSource];
    container.innerHTML = '';

    items.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = selectedSet.has(c.id);
      btn.className = `chip${isSelected ? ' selected' : ''}`;
      const color = COLORS.seriesPalette[idx % COLORS.seriesPalette.length];

      const swatch = document.createElement('span');
      swatch.className = 'chip-swatch';
      swatch.style.background = isSelected ? color : '#cbd5e1';

      btn.appendChild(swatch);
      btn.appendChild(document.createTextNode(`${c.producto} (${formatPct(c.uso_actual_pct)})`));

      btn.addEventListener('click', () => {
        if (selectedSet.has(c.id)) {
          selectedSet.delete(c.id);
        } else {
          selectedSet.add(c.id);
        }
        renderChips();
        renderComparativaChart();
      });

      container.appendChild(btn);
    });
  }

  function renderComparativaChart() {
    const el = document.getElementById('chart-comparativa');
    if (!chartComparativa) {
      chartComparativa = echarts.init(el);
    }

    const isFifo = state.compSource === 'FIFO';
    const xKeys = isFifo ? state.data.metadata.fechas_fifo : state.data.metadata.periodos_licencia;
    const xLabels = isFifo ? xKeys.map(formatIsoDate) : xKeys.map(formatShortPeriod);

    const items = state.data.cuotas
      .filter((c) => c.tipo === state.compSource)
      .sort((a, b) => b.uso_actual_pct - a.uso_actual_pct || a.producto.localeCompare(b.producto));

    const selectedSet = state.selectedProducts[state.compSource];
    const metric = state.compMetric;

    const series = [];
    items.forEach((c, idx) => {
      if (!selectedSet.has(c.id)) return;
      const color = COLORS.seriesPalette[idx % COLORS.seriesPalette.length];
      const byKey = new Map();
      c.serie.forEach((pt) => {
        byKey.set(isFifo ? pt.fecha : pt.periodo, pt);
      });

      series.push({
        name: c.producto,
        type: 'line',
        smooth: 0.15,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 2.4, color },
        itemStyle: { color },
        data: xKeys.map((k) => {
          const pt = byKey.get(k);
          return pt ? pt[metric] : null;
        })
      });
    });

    const yAxisConfig =
      metric === 'uso_pct'
        ? {
            type: 'value',
            min: 0,
            max: 100,
            axisLabel: { formatter: '{value}%', color: '#6b7f96', fontSize: 11 },
            splitLine: { lineStyle: { color: '#e6edf5', type: 'dashed' } }
          }
        : {
            type: 'value',
            axisLabel: {
              formatter: (v) => fmtNum.format(v),
              color: '#6b7f96',
              fontSize: 11
            },
            splitLine: { lineStyle: { color: '#e6edf5', type: 'dashed' } }
          };

    const option = {
      animationDuration: 300,
      toolbox: {
        right: 12,
        top: 0,
        feature: {
          saveAsImage: {
            title: 'Descargar PNG',
            name: `evolucion_${state.compSource.toLowerCase()}`,
            backgroundColor: '#ffffff',
            pixelRatio: 2
          }
        }
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0b2545',
        borderColor: '#1b4f8a',
        textStyle: { color: '#ffffff', fontSize: 12 },
        formatter: (params) => {
          if (!params || !params.length) return '';
          const header = `<div style="font-weight:700;margin-bottom:6px;color:#bae6fd;">${params[0].axisValue}</div>`;
          const rows = params
            .filter((p) => p.value !== null && p.value !== undefined)
            .sort((a, b) => b.value - a.value)
            .map((p) => {
              const val = metric === 'uso_pct' ? formatPct(p.value) : `${fmtNum.format(p.value)} TM`;
              return `<div style="display:flex;justify-content:space-between;gap:16px;">
                <span>${p.marker}${p.seriesName}</span>
                <strong>${val}</strong>
              </div>`;
            });
          return header + rows.join('');
        }
      },
      legend: {
        bottom: 0,
        type: 'scroll',
        textStyle: { color: '#475c74', fontSize: 12 }
      },
      grid: {
        left: 64,
        right: 24,
        top: 38,
        bottom: 48
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#475c74', fontSize: 11 }
      },
      yAxis: yAxisConfig,
      series
    };

    chartComparativa.setOption(option, true);
  }

  function populateDetailSelect() {
    const sel = document.getElementById('detail-select');
    sel.innerHTML = '';

    const groups = [
      { label: 'FIFO — DG TAXUD (semanal)', tipo: 'FIFO' },
      { label: 'Licencias — DG AGRI (mensual)', tipo: 'Licencia' }
    ];

    groups.forEach((g) => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = g.label;
      state.data.cuotas
        .filter((c) => c.tipo === g.tipo)
        .sort((a, b) => a.producto.localeCompare(b.producto))
        .forEach((c) => {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = `${c.producto} (${formatPct(c.uso_actual_pct)})`;
          optgroup.appendChild(opt);
        });
      sel.appendChild(optgroup);
    });

    sel.value = state.detailId;
  }

  function renderDetailView() {
    const cuota = state.data.cuotas.find((c) => c.id === state.detailId);
    if (!cuota) return;

    const sel = document.getElementById('detail-select');
    if (sel.value !== cuota.id) sel.value = cuota.id;

    // Sidebar card
    const serie = cuota.serie;
    const prev = serie.length >= 2 ? serie[serie.length - 2] : null;
    const deltaPct = prev ? cuota.uso_actual_pct - prev.uso_pct : null;
    const deltaStr =
      deltaPct === null
        ? '—'
        : `${deltaPct > 0 ? '+' : ''}${fmtPct.format(deltaPct)} p.p.`;

    const corte =
      cuota.tipo === 'FIFO' ? formatIsoDate(cuota.ultimo_corte) : formatShortPeriod(cuota.ultimo_corte);

    const sidebar = document.getElementById('detail-card');
    sidebar.innerHTML = `
      <h3 class="detail-title">${cuota.producto}</h3>
      <div class="detail-badges">
        <span class="badge ${cuota.tipo === 'Licencia' ? 'badge-licencia' : 'badge-fifo'}">${cuota.tipo}</span>
        <span class="badge badge-code">${cuota.fuente}</span>
        ${cuota.codigo_orden ? `<span class="badge badge-code">${cuota.codigo_orden}</span>` : ''}
      </div>
      <div class="detail-stats">
        <div class="detail-stat">
          <div class="detail-stat-label">Utilización</div>
          <div class="detail-stat-val">${formatPct(cuota.uso_actual_pct)}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">Var. último corte</div>
          <div class="detail-stat-val">${deltaStr}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">Utilizado</div>
          <div class="detail-stat-val">${formatNumber(cuota.importaciones_actual, cuota.unidad)}</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat-label">Saldo disponible</div>
          <div class="detail-stat-val">${formatNumber(cuota.balance_actual, cuota.unidad)}</div>
        </div>
      </div>
      <ul class="detail-meta-list">
        <li><span>Cuota habilitada</span><strong>${formatNumber(cuota.volumen_actual, cuota.unidad)}</strong></li>
        <li><span>Último corte</span><strong>${corte}</strong></li>
        <li><span>Registros históricos</span><strong>${serie.length}</strong></li>
        ${cuota.trq_acuerdo ? `<li><span>Código TRQ acuerdo</span><strong>${cuota.trq_acuerdo}</strong></li>` : ''}
        ${cuota.descripcion_en ? `<li><span>Referencia UE</span><strong>${cuota.descripcion_en}</strong></li>` : ''}
      </ul>
    `;

    // Combined chart: Stacked Bars (Importaciones + Balance) + Line (% de uso)
    const el = document.getElementById('chart-detalle');
    if (!chartDetalle) {
      chartDetalle = echarts.init(el);
    }

    const xLabels = serie.map((pt) =>
      cuota.tipo === 'FIFO' ? formatIsoDate(pt.fecha) : formatShortPeriod(pt.periodo)
    );

    const option = {
      animationDuration: 300,
      toolbox: {
        right: 12,
        top: 0,
        feature: {
          saveAsImage: {
            title: 'Descargar PNG',
            name: `detalle_${cuota.id}`,
            backgroundColor: '#ffffff',
            pixelRatio: 2
          }
        }
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: '#0b2545',
        borderColor: '#1b4f8a',
        textStyle: { color: '#ffffff', fontSize: 12 },
        formatter: (params) => {
          const idx = params[0].dataIndex;
          const pt = serie[idx];
          return [
            `<div style="font-weight:700;margin-bottom:6px;color:#bae6fd;">${xLabels[idx]}</div>`,
            `<div>Cuota habilitada: <strong>${formatNumber(pt.volumen, cuota.unidad)}</strong></div>`,
            `<div>Utilizado: <strong>${formatNumber(pt.importaciones, cuota.unidad)}</strong></div>`,
            `<div>Saldo disponible: <strong>${formatNumber(pt.balance, cuota.unidad)}</strong></div>`,
            `<div style="margin-top:4px;">Tasa de utilización: <strong>${formatPct(pt.uso_pct)}</strong></div>`
          ].join('');
        }
      },
      legend: {
        bottom: 0,
        textStyle: { color: '#475c74', fontSize: 12 }
      },
      grid: {
        left: 66,
        right: 54,
        top: 40,
        bottom: 48
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#475c74', fontSize: 11 }
      },
      yAxis: [
        {
          type: 'value',
          name: cuota.unidad,
          nameTextStyle: { color: '#6b7f96', fontSize: 11 },
          axisLabel: { formatter: (v) => fmtNum.format(v), color: '#6b7f96', fontSize: 11 },
          splitLine: { lineStyle: { color: '#e6edf5', type: 'dashed' } }
        },
        {
          type: 'value',
          min: 0,
          max: 100,
          name: '% uso',
          nameTextStyle: { color: '#6b7f96', fontSize: 11 },
          axisLabel: { formatter: '{value}%', color: '#6b7f96', fontSize: 11 },
          splitLine: { show: false }
        }
      ],
      series: [
        {
          name: `Utilizado (${cuota.unidad})`,
          type: 'bar',
          stack: 'vol',
          barMaxWidth: 34,
          itemStyle: {
            color: cuota.tipo === 'Licencia' ? COLORS.licencia : COLORS.fifo
          },
          data: serie.map((pt) => pt.importaciones)
        },
        {
          name: `Saldo disponible (${cuota.unidad})`,
          type: 'bar',
          stack: 'vol',
          barMaxWidth: 34,
          itemStyle: {
            color: COLORS.balance,
            borderRadius: [3, 3, 0, 0]
          },
          data: serie.map((pt) => pt.balance)
        },
        {
          name: '% de utilización',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.15,
          symbol: 'circle',
          symbolSize: 7,
          lineStyle: { width: 2.6, color: COLORS.lineHighlight },
          itemStyle: { color: COLORS.lineHighlight },
          data: serie.map((pt) => pt.uso_pct)
        }
      ]
    };

    chartDetalle.setOption(option, true);
  }

  function renderTable(cuotas) {
    const tbody = document.getElementById('table-body');
    const { key, dir } = state.tableSort;
    const mult = dir === 'asc' ? 1 : -1;

    const sorted = [...cuotas].sort((a, b) => {
      const va = a[key] ?? '';
      const vb = b[key] ?? '';
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * mult;
      }
      return String(va).localeCompare(String(vb), 'es') * mult;
    });

    document.getElementById('table-count').textContent =
      `Mostrando ${sorted.length} de ${state.data.cuotas.length} cuotas`;

    document.querySelectorAll('#summary-table thead th').forEach((th) => {
      const ind = th.querySelector('.sort-ind');
      if (!ind) return;
      if (th.dataset.sort === key) {
        ind.textContent = dir === 'asc' ? '▲' : '▼';
      } else {
        ind.textContent = '';
      }
    });

    tbody.innerHTML = '';
    sorted.forEach((c) => {
      const tr = document.createElement('tr');
      const barColor =
        c.uso_actual_pct >= 99.9
          ? '#0B2545'
          : c.tipo === 'Licencia'
          ? COLORS.licencia
          : COLORS.fifo;

      const corte = c.tipo === 'FIFO' ? formatIsoDate(c.ultimo_corte) : formatShortPeriod(c.ultimo_corte);
      const codigoHtml = c.codigo_orden
        ? `<span class="badge badge-code">${c.codigo_orden}</span>`
        : `<span style="color:#6b7f96;">${c.fuente}</span>`;

      tr.innerHTML = `
        <td class="product-cell">${c.producto}</td>
        <td><span class="badge ${c.tipo === 'Licencia' ? 'badge-licencia' : 'badge-fifo'}">${c.tipo}</span></td>
        <td>${codigoHtml}</td>
        <td class="num">${formatNumber(c.volumen_actual, c.unidad)}</td>
        <td class="num">${formatNumber(c.importaciones_actual, c.unidad)}</td>
        <td class="num">${formatNumber(c.balance_actual, c.unidad)}</td>
        <td class="num">
          <div class="usage-cell">
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.min(100, c.uso_actual_pct)}%;background:${barColor};"></div>
            </div>
            <strong>${formatPct(c.uso_actual_pct)}</strong>
          </div>
        </td>
        <td>${corte}</td>
      `;

      tr.addEventListener('click', () => openProductDetail(c.id));
      tbody.appendChild(tr);
    });
  }

  function openProductDetail(cuotaId) {
    state.detailId = cuotaId;
    switchEvoTab('detalle');
    renderDetailView();
    document.getElementById('seccion-evolucion').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function switchEvoTab(tabName) {
    state.evoTab = tabName;
    document.querySelectorAll('#evo-tabs .seg-btn').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.getElementById('tab-comparativa').classList.toggle('active', tabName === 'comparativa');
    document.getElementById('tab-detalle').classList.toggle('active', tabName === 'detalle');

    if (tabName === 'comparativa') {
      renderComparativaChart();
      if (chartComparativa) chartComparativa.resize();
    } else {
      renderDetailView();
      if (chartDetalle) chartDetalle.resize();
    }
  }

  function downloadCsv(filename, rows) {
    const csv = rows
      .map((r) =>
        r
          .map((cell) => {
            const s = cell === null || cell === undefined ? '' : String(cell);
            return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      )
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportFilteredSummary() {
    const cuotas = getFilteredCuotas();
    const header = [
      'Producto',
      'Mecanismo',
      'Fuente',
      'Codigo_Orden',
      'TRQ_Acuerdo',
      'Unidad',
      'Cuota_Habilitada',
      'Utilizado',
      'Saldo_Disponible',
      'Uso_Pct',
      'Ultimo_Corte'
    ];
    const rows = cuotas.map((c) => [
      c.producto,
      c.tipo,
      c.fuente,
      c.codigo_orden || '',
      c.trq_acuerdo || '',
      c.unidad,
      c.volumen_actual,
      c.importaciones_actual,
      c.balance_actual,
      c.uso_actual_pct,
      c.ultimo_corte
    ]);
    downloadCsv('resumen_cuotas_mercosur_ue.csv', [header, ...rows]);
  }

  function exportFullSeries() {
    const header = [
      'Producto',
      'Mecanismo',
      'Fuente',
      'Codigo_Orden',
      'Unidad',
      'Fecha_o_Periodo',
      'Cuota_Habilitada',
      'Utilizado',
      'Saldo_Disponible',
      'Uso_Pct'
    ];
    const rows = [];
    state.data.cuotas.forEach((c) => {
      c.serie.forEach((pt) => {
        rows.push([
          c.producto,
          c.tipo,
          c.fuente,
          c.codigo_orden || '',
          c.unidad,
          c.tipo === 'FIFO' ? pt.fecha : pt.periodo,
          pt.volumen,
          pt.importaciones,
          pt.balance,
          pt.uso_pct
        ]);
      });
    });
    downloadCsv('serie_historica_cuotas_mercosur_ue.csv', [header, ...rows]);
  }

  function updateFilteredViews() {
    const cuotas = getFilteredCuotas();
    renderKPIs(cuotas);
    renderRankingChart(cuotas);
    renderTable(cuotas);
  }

  function bindEvents() {
    document.querySelectorAll('#filter-tipo .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#filter-tipo .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.filterTipo = btn.dataset.value;
        updateFilteredViews();
      });
    });

    document.querySelectorAll('#filter-estado .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#filter-estado .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.filterEstado = btn.dataset.value;
        updateFilteredViews();
      });
    });

    document.getElementById('search-input').addEventListener('input', (e) => {
      state.search = e.target.value;
      updateFilteredViews();
    });

    document.getElementById('ranking-sort').addEventListener('change', (e) => {
      state.rankingSort = e.target.value;
      renderRankingChart(getFilteredCuotas());
    });

    document.querySelectorAll('#evo-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchEvoTab(btn.dataset.tab));
    });

    document.querySelectorAll('#comp-source .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#comp-source .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.compSource = btn.dataset.value;
        renderChips();
        renderComparativaChart();
      });
    });

    document.querySelectorAll('#comp-metric .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#comp-metric .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.compMetric = btn.dataset.value;
        renderComparativaChart();
      });
    });

    document.getElementById('chips-active-only').addEventListener('click', () => {
      const items = state.data.cuotas.filter((c) => c.tipo === state.compSource && c.uso_actual_pct > 0);
      state.selectedProducts[state.compSource] = new Set(items.map((c) => c.id));
      renderChips();
      renderComparativaChart();
    });

    document.getElementById('chips-all').addEventListener('click', () => {
      const items = state.data.cuotas.filter((c) => c.tipo === state.compSource);
      state.selectedProducts[state.compSource] = new Set(items.map((c) => c.id));
      renderChips();
      renderComparativaChart();
    });

    document.getElementById('chips-none').addEventListener('click', () => {
      state.selectedProducts[state.compSource] = new Set();
      renderChips();
      renderComparativaChart();
    });

    document.getElementById('detail-select').addEventListener('change', (e) => {
      state.detailId = e.target.value;
      renderDetailView();
    });

    document.querySelectorAll('#summary-table thead th[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.tableSort.key === key) {
          state.tableSort.dir = state.tableSort.dir === 'asc' ? 'desc' : 'asc';
        } else {
          state.tableSort.key = key;
          state.tableSort.dir = key === 'producto' || key === 'tipo' ? 'asc' : 'desc';
        }
        renderTable(getFilteredCuotas());
      });
    });

    document.getElementById('btn-export-filtered').addEventListener('click', exportFilteredSummary);
    document.getElementById('btn-export-all').addEventListener('click', exportFullSeries);

    window.addEventListener('resize', () => {
      if (chartRanking) chartRanking.resize();
      if (chartComparativa) chartComparativa.resize();
      if (chartDetalle) chartDetalle.resize();
    });
  }

  async function init() {
    try {
      state.data = await loadData();
      initDefaultSelections();
      renderHeaderAndFooter();
      populateDetailSelect();
      bindEvents();
      updateFilteredViews();
      renderChips();
      renderComparativaChart();
    } catch (err) {
      document.querySelector('.main-content').innerHTML = `
        <div class="card panel">
          <h2>Error al cargar los datos</h2>
          <p>${err.message}</p>
        </div>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
