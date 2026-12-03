// Vista del informe + piedra-certificado. Voz Skald en todo el contenido del informe.
import { $, el, icon, api, toast, boot, extLink, copyable, fmtNum, fmtPct, fmtDate, fmtDateTime, shortHash, VERDICT, classChip, soundEnabled } from './common.js';
import { bindrune } from '/brand/bindrune/bindrune.js';
import { mountVerdictScene, playVerdict } from '/brand/motion/bonk.js';

const hash = location.pathname.split('/').pop();
const root = $('#report-root');
const PAGE = 25;

(async () => {
  await boot();
  const [rep, meta, cfg] = await Promise.all([api(`/api/reports/${hash}`), api(`/api/reports/${hash}/meta`), api('/api/config')]);
  root.replaceChildren();
  if (!rep.ok) return root.append(notFound());
  const r = rep.data;
  const m = meta.ok ? meta.data : { cert: { status: 'pending_config' } };
  document.title = `${VERDICT[r.verdict.code].label} · ${r.subject.account} · Audithor`;
  render(r, m, cfg.data || {});
  const hcs = sessionStorage.getItem('aud-toast-hcs');
  if (hcs) {
    const [t, s] = hcs.split('|');
    toast('success', 'Piedra grabada en HCS', `Tema ${t} · secuencia #${s}.`);
    sessionStorage.removeItem('aud-toast-hcs');
  }
  if (!r.window.complete) toast('warning', 'Historial incompleto', `Mirror Node devolvió ${r.window.effectiveDays} de ${r.window.days} días. El dictamen indica la ventana real.`);
})();

function render(r, meta, cfg) {
  const v = VERDICT[r.verdict.code];
  const m = r.metrics;
  const sym = m.primaryAsset.symbol;
  const hasEvidence = r.findings.some((f) => (f.kind === 'circular' || f.kind === 'linked') && f.evidence.length);

  // ---------- cabecera
  root.append(
    el(
      'header',
      { class: 'report-head' },
      el('p', { class: 'aud-eyebrow' }, 'Juicio del Thing · Informe de auditoría'),
      el('h1', {}, 'Dictamen de ', el('span', { class: 'aud-mono' }, r.subject.account)),
      el(
        'p',
        { class: 'meta' },
        el('span', {}, `Ventana: ${fmtDate(r.window.from)} → ${fmtDate(r.window.to)} (${r.window.effectiveDays} días)`),
        el('span', {}, `Emitido: ${fmtDateTime(r.generatedAt)}`),
        el('span', {}, `Motor ${r.engineVersion} · ${r.network}`),
        el('span', {}, `${fmtNum(m.totalTxExamined, 0)} transacciones examinadas`),
        r.limits.partial ? el('span', { class: 'aud-chip aud-chip--partial' }, 'Resultado parcial') : null,
      ),
    ),
  );

  const main = el('div', { class: 'report-main' });
  const aside = el('aside', { class: 'report-aside', 'aria-label': 'Piedra rúnica' });
  root.append(el('div', { class: 'report-grid' }, main, aside));

  // ---------- dictamen + escena
  const sceneHost = el('div');
  const card = el(
    'article',
    { class: 'aud-verdict', ...(r.verdict.code !== 'none' ? { 'data-verdict': r.verdict.code } : {}), 'aria-labelledby': 'verdict-title' },
    el('div', { class: 'aud-verdict__icon', 'aria-hidden': 'true' }, icon(v.icon)),
    el('div', { class: 'aud-verdict__head' }, el('h2', { class: 'aud-verdict__title', id: 'verdict-title' }, v.label), v.scene ? el('span', { class: 'aud-verdict__scene' }, v.scene) : null),
    el('p', { class: 'aud-verdict__body' }, r.verdict.summary),
    el(
      'div',
      { class: 'aud-verdict__foot' },
      r.verdict.code !== 'none' ? el('span', { class: `aud-chip aud-chip--${v.chip}` }, `${fmtPct(m.pct.third)} terceros`) : null,
      r.verdict.score !== null ? el('span', { class: 'aud-chip' }, `Puntaje ${r.verdict.score}/100`) : null,
      r.verdict.code !== 'none' ? el('a', { class: 'aud-link', href: '#evidencias' }, 'Ver evidencias') : null,
    ),
  );
  const showScene = r.verdict.code !== 'none' && (r.verdict.code !== 'suspect' || hasEvidence);
  main.append(el('section', { 'aria-label': 'Dictamen' }, el('div', { class: showScene ? 'verdict-row' : '' }, showScene ? sceneHost : null, card)));
  if (showScene) {
    const sc = mountVerdictScene(sceneHost, r.verdict.code);
    const fresh = sessionStorage.getItem('aud-play') === r.integrity.hash;
    sessionStorage.removeItem('aud-play');
    if (fresh) setTimeout(() => playVerdict(sc, r.verdict.code, { sound: soundEnabled() }), 250);
    else {
      sc.classList.add('is-static', 'is-played');
    }
    main.append(
      el(
        'div',
        { class: 'verdict-actions' },
        el('button', { class: 'aud-btn aud-btn--sm aud-btn--ghost', type: 'button', onclick: () => (sc.classList.remove('is-static'), playVerdict(sc, r.verdict.code, { sound: soundEnabled() })) }, icon('martillo'), 'Repetir dictamen'),
        el('a', { class: 'aud-btn aud-btn--sm aud-btn--ghost', href: `/api/reports/${r.integrity.hash}`, download: `audithor-${r.subject.account}-${r.integrity.hash.slice(0, 8)}.json` }, icon('runa-ansuz'), 'Descargar informe (JSON)'),
      ),
    );
  }

  // ---------- por qué
  main.append(
    block('balanza', 'Por qué este dictamen', el('p', { class: 'lead' }, 'Reglas aplicadas con los umbrales declarados al final del informe.'), el('ul', { class: 'prose', style: 'padding-left:1.1rem' }, r.verdict.reasons.map((t) => el('li', {}, t)))),
  );

  // ---------- métricas
  const met = (label, value, sub, neg) => el('div', { class: `metric ${neg ? 'metric--neg' : ''}` }, el('dt', {}, label), el('dd', {}, value, sub ? el('small', {}, sub) : null));
  main.append(
    block(
      'runa-fehu',
      'Ingresos y clientes',
      el('p', { class: 'lead' }, `Cifras en ${sym} (activo principal). Costos excluyen transferencias a cuentas vinculadas.`),
      el(
        'dl',
        { class: 'metrics' },
        met('Ingresos', `${fmtNum(m.income, 4)} ${sym}`, `${m.incomeTxCount} transacciones`),
        met('De terceros', `${fmtNum(m.incomeThirdParty, 4)} ${sym}`, fmtPct(m.pct.third)),
        met('Costos', `${fmtNum(m.costs, 4)} ${sym}`, `+ ${fmtNum(m.networkFees, 4)} en comisiones`),
        met('Margen', `${fmtNum(m.margin, 4)} ${sym}`, `Con terceros: ${fmtNum(m.thirdPartyMargin, 4)}`, m.margin < 0),
        met('Clientes únicos', fmtNum(m.uniqueClients, 0), `${m.thirdPartyClients} terceros`),
        met('Recurrentes', fmtNum(m.recurringClients, 0), `≥ ${r.thresholds.signals.recurringMinPayments} pagos`),
        met('Mayor cliente', m.topClient ? fmtPct(m.topClient.pct) : '—', m.topClient ? m.topClient.account : 'sin clientes'),
        met('Vinculados', fmtPct(m.pct.linked), `Circulares ${fmtPct(m.pct.circular)} · insuficiente ${fmtPct(m.pct.insufficient)}`),
        m.ownerContributions ? met('Aportes del dueño', `${fmtNum(m.ownerContributions, 4)} ${sym}`, 'No cuentan como ingresos') : null,
      ),
      splitBar(m),
      m.otherAssets.length ? el('p', { class: 'lead', style: 'margin-top:.75rem' }, 'Otros activos: ', m.otherAssets.map((a) => `${a.symbol}: ingresos ${fmtNum(a.income, 6)}, costos ${fmtNum(a.costs, 6)}`).join(' · ')) : null,
    ),
  );

  // ---------- hallazgos
  const findingsBlock = block('runa-isa', 'Hallazgos', el('p', { class: 'lead' }, 'Evidencia enlazada a HashScan. Describe flujos observables, no intenciones.'));
  const flagged = r.findings.filter((f) => f.kind !== 'info');
  if (!flagged.length && r.verdict.code !== 'none') {
    findingsBlock.append(
      el('div', { class: 'aud-empty' }, el('div', { class: 'aud-empty__art', 'aria-hidden': 'true' }, icon('cuervo')), el('h3', { class: 'aud-empty__title' }, 'Nada que martillar'), el('p', { class: 'aud-empty__text' }, 'Ninguna transacción vuelve al origen. Los cuervos están aburridos.')),
    );
  }
  if (r.verdict.code === 'none') {
    findingsBlock.append(
      el('div', { class: 'aud-empty' }, el('div', { class: 'aud-empty__art', 'aria-hidden': 'true' }, icon('piedra')), el('h3', { class: 'aud-empty__title' }, 'Aún no hay juicio'), el('p', { class: 'aud-empty__text' }, `La cuenta ${r.subject.account} no tiene ingresos en los últimos ${r.window.days} días. No hay nada que juzgar todavía.`)),
    );
  }
  if (r.findings.length) {
    findingsBlock.append(
      el(
        'ul',
        { class: 'findings' },
        r.findings.map((f) =>
          el(
            'li',
            { class: 'finding', 'data-kind': f.kind },
            el('h3', {}, f.title, f.kind === 'circular' ? classChip('circular') : f.kind === 'linked' ? classChip('linked') : null),
            el('p', {}, f.text),
            f.accounts.length
              ? el(
                  'ul',
                  {},
                  f.accounts.slice(0, 12).map((a) => el('li', {}, extLink(a.url, a.account), a.signal ? ` · ${a.signal}` : '', a.path ? el('div', { class: 'path' }, `Ruta: ${a.path.join(' → ')}`) : null)),
                )
              : null,
            f.evidence.length ? el('div', { class: 'ev-links' }, el('span', { class: 'aud-muted' }, 'Evidencias:'), f.evidence.map((e) => extLink(e.url, e.consensusTimestamp))) : null,
          ),
        ),
      ),
    );
  }
  main.append(findingsBlock);

  // ---------- tabla de evidencias
  if (r.incomeTransactions.length) main.append(evidenceTable(r));

  // ---------- contrapartes
  if (r.clients.length) {
    main.append(
      block(
        'hilo',
        'Contrapartes',
        el('p', { class: 'lead' }, `${r.clients.length} cuentas pagaron al agente en la ventana.`),
        el(
          'div',
          { class: 'aud-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Tabla de contrapartes' },
          el(
            'table',
            { class: 'aud-table' },
            el('caption', {}, `Contrapartes de ${r.subject.account}`),
            el('thead', {}, el('tr', {}, ['Cuenta', 'Clase', `Ingresos (${sym})`, 'Pagos', 'Señal'].map((h, i) => el('th', { scope: 'col', class: i === 2 || i === 3 ? 'num' : null }, h)))),
            el(
              'tbody',
              {},
              r.clients.slice(0, 60).map((c) =>
                el('tr', { 'data-flag': flag(c.class) }, el('td', { class: 'tx' }, extLink(c.url, c.account)), el('td', {}, classChip(c.class)), el('td', { class: 'num' }, fmtNum(c.income, 4)), el('td', { class: 'num' }, c.payments), el('td', { class: 'sig' }, c.signals.join(' · '))),
              ),
            ),
          ),
        ),
      ),
    );
  }

  // ---------- dueño
  main.append(
    block(
      'runa-thurisaz',
      'Cuentas atribuidas al dueño',
      r.owners.detected.length
        ? el('ul', { class: 'prose', style: 'padding-left:1.1rem' }, r.owners.detected.map((o) => el('li', {}, extLink(o.url, o.account), ` · ${o.text}`, o.evidence[0] ? [' · ', extLink(o.evidence[0].url, 'transacción')] : '')))
        : el('p', { class: 'lead' }, 'No se detectó una cuenta creadora propia (el agente fue creado desde una cuenta concentradora, p. ej. un faucet) ni cuentas con la misma llave. Puedes declarar cuentas del dueño al auditar.'),
    ),
  );

  // ---------- método
  const t = r.thresholds;
  main.append(
    block(
      'balanza',
      'Método, umbrales y límites',
      el(
        'details',
        { class: 'method' },
        el('summary', {}, 'Umbrales usados en este informe'),
        el(
          'dl',
          { class: 'kv' },
          kv('Ventana', `${t.windowDays} días`),
          kv('Saltos de rastreo', t.maxHops),
          kv('Verificado si terceros ≥', `${t.verdict.verifiedMinThirdPct} %`),
          kv('…y clientes terceros ≥', t.verdict.verifiedMinThirdPartyClients),
          kv('…y mayor cliente ≤', `${t.verdict.verifiedMaxTopClientPct} %`),
          kv('…y transacciones de ingreso ≥', t.verdict.minIncomeTx),
          kv('Sospechoso si vinculados ≥', `${t.verdict.suspectMinLinkedPct} %`),
          kv('…o circulares ≥', `${t.verdict.suspectMinCircularPct} %`),
          kv('Sin historial si contrapartes ≤', `${t.signals.noHistoryMaxCounterparties} y creada ≤ ${t.signals.noHistoryMaxAgeDaysBeforeFirstPayment} días antes`),
          kv('Cuenta concentradora si fondea a ≥', `${t.signals.hubMinDistinctRecipients} cuentas`),
          kv('Peticiones a Mirror Node', r.limits.mirrorRequests ?? '—'),
        ),
      ),
      el('details', { class: 'method' }, el('summary', {}, 'Límites del método'), el('ul', {}, r.limits.notes.map((n) => el('li', {}, n)))),
      el('p', { class: 'disclaimer' }, r.disclaimer, ' ', el('a', { class: 'aud-link', href: '/metodologia' }, 'Metodología completa'), '.'),
    ),
  );

  // ---------- piedra
  aside.append(stone(r, meta, cfg));
}

function stone(r, meta, cfg) {
  const v = VERDICT[r.verdict.code];
  const m = r.metrics;
  const cert = meta.cert || { status: 'pending_config' };
  const published = cert.status === 'published';
  const topicId = cert.topicId || meta.topicId;
  const hashscan = `https://hashscan.io/${r.network}`;
  const rune = el('div', { class: 'aud-stone__rune' });
  rune.innerHTML = bindrune(r.subject.account, { size: 88, theme: 'dark', caption: false });
  const text =
    r.verdict.code === 'none'
      ? `Se examinaron ${fmtNum(m.totalTxExamined, 0)} transacciones de la cuenta ${r.subject.account} entre el ${fmtDate(r.window.from)} y el ${fmtDate(r.window.to)}. La cuenta no registró ingresos en la ventana.`
      : `Se examinaron ${fmtNum(m.totalTxExamined, 0)} transacciones de la cuenta ${r.subject.account} entre el ${fmtDate(r.window.from)} y el ${fmtDate(r.window.to)}. El ${fmtPct(m.pct.third)} de los ingresos procede de terceros sin vínculo detectable con el dueño; el ${fmtPct(m.pct.linked)} procede de cuentas vinculadas o de flujos circulares.`;
  const verifyHref = published ? `/verificar?topic=${topicId}&seq=${cert.sequence}` : `/verificar?hash=${r.integrity.hash}`;
  const art = el(
    'article',
    { class: 'aud-stone', ...(r.verdict.code !== 'none' ? { 'data-verdict': r.verdict.code } : {}), 'aria-labelledby': 'stone-name' },
    el('p', { class: 'aud-stone__eyebrow' }, published ? `Piedra rúnica · N.º ${String(cert.sequence).padStart(4, '0')}` : 'Piedra rúnica · sin grabar'),
    rune,
    meta.ens?.name ? el('h2', { class: 'aud-stone__name', id: 'stone-name' }, meta.ens.name) : el('h2', { class: 'aud-stone__name is-id', id: 'stone-name' }, r.subject.account),
    el('p', { class: 'aud-stone__verdict' }, icon(v.icon), v.label),
    el('p', { class: 'aud-stone__text' }, text),
    r.verdict.code !== 'none' ? splitBar(m) : null,
    el(
      'dl',
      { class: 'aud-stone__facts' },
      fact('Cuenta', extLink(r.subject.url, r.subject.account)),
      fact('Grabada en HCS', published ? extLink(`${hashscan}/topic/${topicId}`, `tema ${topicId} · #${cert.sequence}`) : el('span', {}, cert.status === 'failed' ? 'Falló la grabación' : 'Pendiente de configurar')),
      fact('Hash', copyable(r.integrity.hash, shortHash(r.integrity.hash))),
      fact('Ventana', `${r.window.effectiveDays} días · ${fmtDate(r.window.from)} → ${fmtDate(r.window.to)}`),
      fact('Fecha', fmtDateTime(r.generatedAt)),
      meta.ens?.name ? fact('ENS', extLink(`https://sepolia.app.ens.domains/${meta.ens.name}`, meta.ens.name)) : null,
      meta.payment?.status === 'settled' && meta.payment.hashscanUrl ? fact('Pago x402', extLink(meta.payment.hashscanUrl, 'ver transacción')) : null,
    ),
    el(
      'div',
      { class: 'aud-stone__foot' },
      published ? el('a', { class: 'aud-btn aud-btn--sm', href: `${hashscan}/topic/${topicId}`, target: '_blank', rel: 'noopener noreferrer' }, icon('pozo'), 'Verificar en HashScan') : null,
      el('a', { class: 'aud-btn aud-btn--sm', href: verifyHref }, icon('runa-dagaz'), 'Verificar sin Audithor'),
    ),
  );
  const status = el('p', { class: 'stone-status' });
  if (published) status.append(`Grabada en Hedera Consensus Service · tema ${topicId} · secuencia #${cert.sequence}. Este dictamen describe flujos de fondos observables en la cadena durante la ventana indicada; no es una afirmación sobre la intención de ninguna persona.`);
  else if (!meta.hcsConfigured) status.append('La piedra está firmada con el hash SHA-256 del informe, pero el servidor aún no tiene llaves de Hedera para grabarla en HCS. Este dictamen describe flujos observables, no intenciones.');
  else {
    const btn = el('button', { class: 'aud-btn aud-btn--sm aud-btn--primary', type: 'button' }, icon('sello'), 'Grabar en HCS');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      const res = await api(`/api/reports/${r.integrity.hash}/publish`, { method: 'POST' });
      if (res.data?.certificate?.status === 'published') {
        sessionStorage.setItem('aud-toast-hcs', `${res.data.certificate.topicId}|${res.data.certificate.sequence}`);
        location.reload();
      } else {
        toast('error', 'No se pudo grabar en HCS', res.data?.certificate?.error || res.data?.error?.message || 'Reintenta en unos segundos.');
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    });
    status.append(cert.status === 'failed' ? 'La grabación anterior falló. ' : 'La piedra aún no está grabada. ', btn);
  }
  return el('div', { class: 'stone-wrap' }, art, status);
}

function evidenceTable(r) {
  const sym = r.metrics.primaryAsset.symbol;
  let filter = 'all';
  let shown = PAGE;
  const tbody = el('tbody');
  const caption = el('caption');
  const more = el('button', { class: 'aud-btn aud-btn--sm aud-btn--ghost', type: 'button' }, 'Mostrar más');
  const rows = () => r.incomeTransactions.filter((x) => filter === 'all' || x.class === filter);
  const draw = () => {
    const all = rows();
    tbody.replaceChildren(
      ...all.slice(0, shown).map((x) =>
        el(
          'tr',
          { 'data-flag': flag(x.class) },
          el('td', { class: 'when' }, fmtDateTime(new Date(Number(x.consensusTimestamp) * 1000).toISOString())),
          el('td', { class: 'tx' }, extLink(x.url, x.consensusTimestamp)),
          el('td', { class: 'aud-mono' }, x.counterparty),
          el('td', { class: 'num' }, `+${fmtNum(x.amount, 6)} ${x.asset === 'HBAR' ? 'ℏ' : x.asset}`),
          el('td', {}, classChip(x.class)),
          el('td', { class: 'sig' }, x.signal),
        ),
      ),
    );
    caption.textContent = `Ingresos de ${r.subject.account} · ${Math.min(shown, all.length)} de ${all.length}${r.incomeTransactionsTotal > r.incomeTransactions.length ? ` (el informe lista ${r.incomeTransactions.length} de ${r.incomeTransactionsTotal})` : ''}`;
    more.hidden = shown >= all.length;
  };
  more.addEventListener('click', () => ((shown += PAGE * 2), draw()));
  const counts = r.incomeTransactions.reduce((a, x) => ((a[x.class] = (a[x.class] || 0) + 1), a), {});
  const opts = [['all', 'Todas'], ['third', 'Tercero'], ['linked', 'Vinculado'], ['circular', 'Circular'], ['unverified', 'Sin historial'], ['unanalyzed', 'No analizada']].filter(([k]) => k === 'all' || counts[k]);
  const filterBox = el('div', { class: 'filter', role: 'group', 'aria-label': 'Filtrar por clase' });
  for (const [k, label] of opts) {
    const b = el('button', { type: 'button', 'aria-pressed': String(k === 'all') }, k === 'all' ? `${label} (${r.incomeTransactions.length})` : `${label} (${counts[k]})`);
    b.addEventListener('click', () => {
      filter = k;
      shown = PAGE;
      for (const x of filterBox.children) x.setAttribute('aria-pressed', String(x === b));
      draw();
    });
    filterBox.append(b);
  }
  draw();
  const sec = block(
    'pozo',
    'Evidencias',
    el('div', { class: 'table-tools' }, filterBox),
    el(
      'div',
      { class: 'aud-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Tabla de evidencias' },
      el('table', { class: 'aud-table' }, caption, el('thead', {}, el('tr', {}, ['Fecha (UTC)', 'Transacción', 'Contraparte', `Monto`, 'Clase', 'Señal'].map((h, i) => el('th', { scope: 'col', class: i === 3 ? 'num' : null }, h)))), tbody),
    ),
    el('p', { style: 'margin-top:.75rem' }, more),
  );
  sec.id = 'evidencias';
  return sec;
}

function splitBar(m) {
  const third = m.pct.third;
  const linked = m.pct.linked;
  const ins = Math.max(0, Math.round((100 - third - linked) * 10) / 10);
  return el(
    'div',
    { class: 'aud-split' },
    el(
      'div',
      { class: 'aud-split__bar', role: 'img', 'aria-label': `${fmtPct(third)} de ingresos de terceros, ${fmtPct(linked)} vinculados al dueño${ins ? `, ${fmtPct(ins)} con evidencia insuficiente` : ''}` },
      el('span', { class: 'aud-split__third', style: `width:${third}%` }),
      el('span', { class: 'aud-split__linked', style: `width:${linked}%` }),
    ),
    el(
      'div',
      { class: 'aud-split__legend' },
      el('span', {}, el('span', { class: 'aud-split__key aud-split__third', 'aria-hidden': 'true' }), 'Terceros ', el('strong', {}, fmtPct(third))),
      el('span', {}, el('span', { class: 'aud-split__key aud-split__linked', 'aria-hidden': 'true' }), 'Vinculados ', el('strong', {}, fmtPct(linked))),
      ins ? el('span', {}, 'Insuficiente ', el('strong', {}, fmtPct(ins))) : null,
    ),
  );
}

function block(ic, title, ...kids) {
  return el('section', { class: 'block' }, el('h2', {}, icon(ic), title), ...kids);
}
const kv = (k, v) => [el('dt', {}, k), el('dd', {}, String(v))];
const fact = (k, v) => el('div', {}, el('dt', {}, k), el('dd', {}, v));
const flag = (cls) => (cls === 'circular' ? 'circular' : cls === 'linked' ? 'linked' : null);

function notFound() {
  return el(
    'div',
    { class: 'center-state' },
    el(
      'div',
      { class: 'aud-404' },
      el('p', { class: 'aud-404__code' }, '4', el('span', {}, '0'), '4'),
      el('h1', { class: 'aud-empty__title' }, 'Bonk. Esta piedra no existe.'),
      el('p', { class: 'aud-empty__text' }, 'Ni Huginn ni Muninn encontraron este informe. Puede que nunca se grabara.'),
      el('a', { class: 'aud-btn', href: '/' }, 'Volver al Thing'),
    ),
  );
}
