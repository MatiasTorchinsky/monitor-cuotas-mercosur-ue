(function () {
  'use strict';

  // Paleta institucional (tonos azules)
  const COLORS = {
    licencia: '#1B4F8A',
    sinLicencia: '#2E86DE',
    balance: '#CBD8E8',
    lineHighlight: '#0B2545'
  };

  const state = {
    data: null,
    filterTipo: 'ALL',
    filterEstado: 'ALL',
    search: '',
    rankingSort: 'uso_desc',
    detailId: null,
    tableSort: { key: 'uso_actual_pct', dir: 'desc' }
  };

  let chartRanking = null;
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
    const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(periodo || '');
    if (!match) return periodo || '—';
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${months[parseInt(match[2], 10) - 1]} ${match[3]}`;
  }

  function isSinLicencia(cuota) {
    return cuota.tipo === 'Sin licencia' || cuota.tipo === 'FIFO';
  }

  function getTipoLabel(cuota) {
    return isSinLicencia(cuota) ? 'Sin licencia' : 'Con licencia';
  }

  function getTipoBadgeLabel(cuota) {
    return isSinLicencia(cuota) ? 'Sin licencia' : 'Con licencia';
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
      if (state.filterTipo === 'Sin licencia' && !isSinLicencia(c)) return false;
      if (state.filterTipo === 'Licencia' && isSinLicencia(c)) return false;
      if (state.filterEstado === 'ACTIVE' && c.uso_actual_pct <= 0) return false;
      if (state.filterEstado === 'FULL' && c.uso_actual_pct < 99.9) return false;
      if (state.filterEstado === 'ZERO' && c.uso_actual_pct > 0) return false;
      if (q) {
        const hay = [c.producto, c.codigo_orden, c.trq_acuerdo, c.fuente, getTipoLabel(c)]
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
      let label = f.nombre;
      if (/licencia/i.test(label)) {
        label = 'Con licencia de importación (DG AGRI)';
      } else if (/primero llegado/i.test(label)) {
        label = 'Sin licencia de importación (DG TAXUD)';
      }
      a.textContent = f.seccion ? `${label} — ${f.seccion}` : label;
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  function renderKPIs(cuotas) {
    const total = cuotas.length;
    const sinLicCount = cuotas.filter((c) => isSinLicencia(c)).length;
    const licCount = cuotas.filter((c) => !isSinLicencia(c)).length;
    const activas = cuotas.filter((c) => c.uso_actual_pct > 0);
    const agotadas = cuotas.filter((c) => c.uso_actual_pct >= 99.9);
    const avgAll = total ? cuotas.reduce((s, c) => s + c.uso_actual_pct, 0) / total : 0;
    const avgActive = activas.length
      ? activas.reduce((s, c) => s + c.uso_actual_pct, 0) / activas.length
      : 0;

    document.getElementById('kpi-total').textContent = total;
    document.getElementById('kpi-total-sub').textContent =
      `${sinLicCount} Sin licencia (DG TAXUD) · ${licCount} Con licencia (DG AGRI)`;

    document.getElementById('kpi-activas').textContent = `${activas.length} de ${total}`;

    document.getElementById('kpi-agotadas').textContent = agotadas.length;
    document.getElementById('kpi-agotadas-sub').textContent =
      agotadas.length
        ? agotadas.slice(0, 2).map((c) => c.producto).join(', ') +
          (agotadas.length > 2 ? ` y ${agotadas.length - 2} más` : '')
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

    const isMobile = window.innerWidth <= 720;
    const dynamicHeight = Math.max(260, sorted.length * (isMobile ? 28 : 26) + 70);
    el.style.height = `${dynamicHeight}px`;
    chartRanking.resize();

    const reversed = [...sorted].reverse();

    const option = {
      animationDuration: 350,
      toolbox: {
        right: isMobile ? 4 : 12,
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
        confine: true,
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0b2545',
        borderColor: '#1b4f8a',
        textStyle: { color: '#ffffff', fontSize: 12 },
        formatter: (params) => {
          const d = params[0].data;
          const c = d.cuota;
          const corte = isSinLicencia(c) ? formatIsoDate(c.ultimo_corte) : formatShortPeriod(c.ultimo_corte);
          return [
            `<div style="font-weight:700;margin-bottom:4px;">${c.producto}</div>`,
            `<div style="color:#bae6fd;margin-bottom:6px;">${getTipoLabel(c)} · ${c.fuente}${c.codigo_orden ? ' · ' + c.codigo_orden : ''}</div>`,
            `<div>Utilización: <strong>${formatPct(c.uso_actual_pct)}</strong></div>`,
            `<div>Utilizado: <strong>${formatNumber(c.importaciones_actual, c.unidad)}</strong></div>`,
            `<div>Cuota habilitada: <strong>${formatNumber(c.volumen_actual, c.unidad)}</strong></div>`,
            `<div>Saldo disponible: <strong>${formatNumber(c.balance_actual, c.unidad)}</strong></div>`,
            `<div style="margin-top:4px;font-size:11px;color:#9ec0e6;">Corte: ${corte} (clic para ver foco)</div>`
          ].join('');
        }
      },
      grid: {
        left: isMobile ? 124 : 235,
        right: isMobile ? 52 : 70,
        top: 32,
        bottom: 26
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        splitNumber: isMobile ? 2 : 5,
        axisLabel: {
          formatter: '{value}%',
          color: '#6b7f96',
          fontSize: isMobile ? 10 : 11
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
          fontSize: isMobile ? 11 : 12,
          fontWeight: 500,
          width: isMobile ? 114 : 220,
          overflow: 'truncate'
        }
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: isMobile ? 14 : 16,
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
              color: isSinLicencia(c) ? COLORS.sinLicencia : COLORS.licencia,
              borderRadius: [0, 4, 4, 0]
            }
          })),
          label: {
            show: true,
            position: 'right',
            distance: isMobile ? 5 : 8,
            color: '#0f243d',
            fontSize: isMobile ? 10.5 : 11.5,
            fontWeight: 600,
            formatter: (p) => formatPct(p.value)
          }
        }
      ]
    };

    chartRanking.setOption(option, true);
  }

  function initDefaultSelection() {
    const miel = state.data.cuotas.find((c) => c.producto.toLowerCase() === 'miel');
    state.detailId = miel ? miel.id : state.data.cuotas[0].id;
  }

  function populateDetailSelect() {
    const sel = document.getElementById('detail-select');
    sel.innerHTML = '';

    const groups = [
      { label: 'Sin licencia — DG TAXUD (semanal)', match: (c) => isSinLicencia(c) },
      { label: 'Con licencia — DG AGRI (mensual)', match: (c) => !isSinLicencia(c) }
    ];

    groups.forEach((g) => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = g.label;
      state.data.cuotas
        .filter(g.match)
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

    const serie = cuota.serie;
    const prev = serie.length >= 2 ? serie[serie.length - 2] : null;
    const deltaPct = prev ? cuota.uso_actual_pct - prev.uso_pct : null;
    const deltaStr =
      deltaPct === null
        ? '—'
        : `${deltaPct > 0 ? '+' : ''}${fmtPct.format(deltaPct)} p.p.`;

    const corte = isSinLicencia(cuota)
      ? formatIsoDate(cuota.ultimo_corte)
      : formatShortPeriod(cuota.ultimo_corte);

    const sidebar = document.getElementById('detail-card');
    sidebar.innerHTML = `
      <h3 class="detail-title">${cuota.producto}</h3>
      <div class="detail-badges">
        <span class="badge ${isSinLicencia(cuota) ? 'badge-fifo' : 'badge-licencia'}">${getTipoBadgeLabel(cuota)}</span>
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
        ${cuota.trq_acuerdo ? `<li><span>Código TRQ acuerdo</span><strong>${cuota.trq_acuerdo}</strong></li>` : ''}
      </ul>
    `;

    const el = document.getElementById('chart-detalle');
    if (!chartDetalle) {
      chartDetalle = echarts.init(el);
    }

    const xLabels = serie.map((pt) =>
      isSinLicencia(cuota) ? formatIsoDate(pt.fecha) : formatShortPeriod(pt.periodo)
    );

    const isMobile = window.innerWidth <= 720;
    const option = {
      animationDuration: 300,
      toolbox: {
        right: isMobile ? 4 : 12,
        top: 0,
        feature: {
          saveAsImage: {
            title: 'Descargar PNG',
            name: `foco_${cuota.id}`,
            backgroundColor: '#ffffff',
            pixelRatio: 2
          }
        }
      },
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'none' },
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
        bottom: 2,
        type: 'scroll',
        textStyle: { color: '#475c74', fontSize: isMobile ? 11 : 12 }
      },
      grid: {
        left: isMobile ? 48 : 66,
        right: isMobile ? 40 : 54,
        top: 38,
        bottom: isMobile ? 92 : 48
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: {
          color: '#475c74',
          fontSize: isMobile ? 10 : 11,
          margin: isMobile ? 10 : 8,
          rotate: isMobile ? 35 : 0,
          hideOverlap: true
        }
      },
      yAxis: [
        {
          type: 'value',
          name: cuota.unidad,
          nameTextStyle: { color: '#6b7f96', fontSize: isMobile ? 10 : 11 },
          axisLabel: {
            formatter: (v) => (isMobile && v >= 1000 ? `${fmtNum.format(v / 1000)}k` : fmtNum.format(v)),
            color: '#6b7f96',
            fontSize: isMobile ? 10 : 11
          },
          splitLine: { lineStyle: { color: '#e6edf5', type: 'dashed' } }
        },
        {
          type: 'value',
          min: 0,
          max: 100,
          name: '% uso',
          nameTextStyle: { color: '#6b7f96', fontSize: isMobile ? 10 : 11 },
          axisLabel: { formatter: '{value}%', color: '#6b7f96', fontSize: isMobile ? 10 : 11 },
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
            color: isSinLicencia(cuota) ? COLORS.sinLicencia : COLORS.licencia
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
          : isSinLicencia(c)
          ? COLORS.sinLicencia
          : COLORS.licencia;

      const corte = isSinLicencia(c) ? formatIsoDate(c.ultimo_corte) : formatShortPeriod(c.ultimo_corte);
      const fuenteHtml = c.codigo_orden
        ? `<span class="badge badge-code">${c.fuente}</span> <span class="badge badge-code">${c.codigo_orden}</span>`
        : `<span class="badge badge-code">${c.fuente}</span>`;

      tr.innerHTML = `
        <td class="product-cell" data-label="Producto">${c.producto}</td>
        <td data-label="Mecanismo"><span class="badge ${isSinLicencia(c) ? 'badge-fifo' : 'badge-licencia'}">${getTipoBadgeLabel(c)}</span></td>
        <td data-label="Fuente / Código">${fuenteHtml}</td>
        <td class="num" data-label="Cuota habilitada">${formatNumber(c.volumen_actual, c.unidad)}</td>
        <td class="num" data-label="Utilizado">${formatNumber(c.importaciones_actual, c.unidad)}</td>
        <td class="num" data-label="Saldo disponible">${formatNumber(c.balance_actual, c.unidad)}</td>
        <td class="num" data-label="% Utilización">
          <div class="usage-cell">
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.min(100, c.uso_actual_pct)}%;background:${barColor};"></div>
            </div>
            <strong>${formatPct(c.uso_actual_pct)}</strong>
          </div>
        </td>
        <td data-label="Corte">${corte}</td>
      `;

      tr.addEventListener('click', () => openProductDetail(c.id));
      tbody.appendChild(tr);
    });
  }

  function openProductDetail(cuotaId) {
    state.detailId = cuotaId;
    renderDetailView();
    document.getElementById('seccion-foco').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
          state.tableSort.dir = key === 'producto' || key === 'tipo' || key === 'fuente' ? 'asc' : 'desc';
        }
        renderTable(getFilteredCuotas());
      });
    });

    let lastIsMobile = window.innerWidth <= 720;
    window.addEventListener('resize', () => {
      const nowMobile = window.innerWidth <= 720;
      if (nowMobile !== lastIsMobile) {
        lastIsMobile = nowMobile;
        renderRankingChart(getFilteredCuotas());
        renderDetailView();
      } else {
        if (chartRanking) chartRanking.resize();
        if (chartDetalle) chartDetalle.resize();
      }
    });
  }

  async function init() {
    try {
      state.data = await loadData();
      initDefaultSelection();
      renderHeaderAndFooter();
      populateDetailSelect();
      bindEvents();
      updateFilteredViews();
      renderDetailView();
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
