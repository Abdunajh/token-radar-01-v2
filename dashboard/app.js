// Launch Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a filterable table, an in-place detail view for every protocol with
// the model's own inputs and the protocol's farm plan, and the live-token set the board sets
// aside. No network: every byte it shows is in data.js, which main.ts writes from the same board
// board.json carries, so the screenshots and the code agree.
//
// The model, as the page states it:
//   implied = round(tvl_usd x category multiple x growth multiplier x maturity multiplier)
// where the category multiple is the median mcap_usd / tvl_usd of the snapshot's tokenized
// protocols in the same category (the global median when the category has too few), the growth
// multiplier follows the seven-day change, and the maturity multiplier follows the age with no
// token. No protocol name is special-cased.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var state = { q: '', cat: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, open: null };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return 'x' + n.toFixed(3);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('cat')) state.cat = params.get('cat');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.open = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.cat !== 'all') params.set('cat', state.cat);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.open) params.set('p', state.open);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.cat !== 'all' && (r.category || 'Other') !== state.cat) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.category_multiple; bv = b.category_multiple; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function renderMast() {
    var meta = document.getElementById('mast-meta');
    if (meta) meta.textContent = 'Snapshot ' + DATA.as_of + ' · DefiLlama protocol index · model ' + DATA.model_version;
  }

  function renderStats() {
    var host = document.getElementById('stats');
    if (!host) return;
    host.textContent = '';
    var total = DATA.rows.reduce(function (sum, r) { return sum + r.implied_value_usd; }, 0);
    var stats = [
      { value: DATA.watchlist_size + ' / ' + DATA.watchlist_size, label: 'watchlist protocols covered' },
      { value: String(DATA.board_size), label: 'pre-token rows ranked' },
      { value: String(DATA.early_size), label: 'early rows below the $50M floor' },
      { value: fmtUsd(total), label: 'combined implied value', accent: true }
    ];
    stats.forEach(function (s) {
      host.appendChild(el('div', { class: 'stat' },
        el('b', { text: s.value }),
        el('span', { text: s.label })
      ));
    });
  }

  function renderModel() {
    var host = document.getElementById('model');
    if (!host) return;
    host.textContent = '';
    var m = DATA.model;
    var mults = (DATA.multiples || []).slice().sort(function (a, b) { return b.n - a.n || (a.category < b.category ? -1 : 1); });
    var shown = mults.slice(0, 8);
    var rest = mults.length - shown.length;
    var multRows = shown.map(function (mm) {
      return el('div', { class: 'mult-row' },
        el('span', { text: mm.category }),
        el('b', { text: fmtMult(mm.multiple) }),
        el('i', { text: mm.source === 'category' ? 'median of ' + mm.n + ' live tokens' : 'global median (' + mm.n + ' live)' })
      );
    });
    multRows.push(el('div', { class: 'mult-row' },
      el('span', { text: 'Global median (all live tokens)' }),
      el('b', { text: fmtMult(DATA.global_multiple) }),
      el('i', { text: rest > 0 ? rest + ' more categories use it' : 'fallback for thin categories' })
    ));
    host.appendChild(el('div', null,
      el('h2', { text: 'How implied value is computed' }),
      el('div', { class: 'formula' },
        el('b', { text: 'implied = round( tvl_usd' }),
        ' × category multiple × (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 × ' + m.growth_weight + ')',
        el('br'),
        '× (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' × ' + m.maturity_range + ') )'
      ),
      el('p', { text: 'The category multiple is the median mcap / TVL of the snapshot\u2019s tokenized protocols in the same category — a category whose tokens trade dear against TVL earns its pre-token members a dearer multiple. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. No protocol name is special-cased.' })
    ));
    host.appendChild(el('div', { class: 'multiples' },
      el('h3', { text: 'Category multiples, from the snapshot' }),
      multRows
    ));
  }

  function renderControls() {
    var host = document.getElementById('controls');
    if (!host) return;
    host.textContent = '';
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderBoard(); });
    var catSelect = el('select', { id: 'cat', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.cat ? 'selected' : null }); })
    );
    catSelect.addEventListener('change', function () { state.cat = catSelect.value; writeHash(); renderBoard(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); renderBoard(); });
    var sorts = [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7-day growth'], ['age', 'Age'], ['multiple', 'Multiple'], ['name', 'Name']];
    var sortSelect = el('select', { id: 'sort', 'aria-label': 'Sort the board' },
      sorts.map(function (s) { return el('option', { value: s[0], text: 'Sort: ' + s[1], selected: s[0] === state.sort ? 'selected' : null }); })
    );
    sortSelect.addEventListener('change', function () { state.sort = sortSelect.value; state.dir = -1; writeHash(); renderBoard(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); renderBoard(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; writeHash(); renderBoard(); } });
    host.appendChild(el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search));
    host.appendChild(el('div', { class: 'field' }, el('label', { for: 'cat', text: 'Category' }), catSelect));
    host.appendChild(el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect));
    host.appendChild(el('div', { class: 'field' }, el('label', { for: 'sort', text: 'Sort' }), sortSelect));
    host.appendChild(el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)));
    host.appendChild(el('span', { class: 'count', id: 'count', text: state.tab === 'pre-token' ? filteredRows().length + ' of ' + DATA.board_size + ' rows' : DATA.live.length + ' live-token protocols' }));
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } renderBoard(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null
      )
    );
  }

  function detailRow(r) {
    var steps = (r.farm_steps || []).map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
    });
    var detail = el('div', { class: 'detail' },
      el('div', null,
        el('h3', { text: 'Implied value — the model\u2019s inputs' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(r.tvl_usd) })),
          el('div', null, el('span', { text: 'Category multiple (' + (r.category || 'Other') + ')' }), el('b', { class: 'num', text: fmtMult(r.category_multiple) })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(r.change_7d) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(r.growth_multiplier) })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(r.age_days) })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(r.maturity_multiplier) })),
          el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(r.implied_value_usd) }))
        ),
        el('p', { class: 'detail-note', text: 'Listed ' + (r.listed_at || 'on an unreported date') + ' · chains: ' + ((r.chains || []).join(', ') || 'unreported') + ' · records no token. This is an estimate, not a price.' })
      ),
      el('div', null,
        el('h3', { text: 'Farm plan — five steps' }),
        el('ol', { class: 'steps' }, steps),
        el('button', { class: 'detail-close', type: 'button', text: 'Close detail', onclick: function () { state.open = null; writeHash(); renderBoard(); } })
      )
    );
    var td = el('td', { colspan: '8' }, detail);
    return el('tr', { class: 'detail-row' }, td);
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'board' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.cat = 'all'; state.chain = 'all'; writeHash(); renderControls(); renderBoard(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var isOpen = state.open === r.slug;
      var tr = el('tr', {
        class: 'row',
        'data-open': isOpen ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { state.open = isOpen ? null : r.slug; writeHash(); renderBoard(); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.open = isOpen ? null : r.slug; writeHash(); renderBoard(); } }
      },
        el('td', null, el('span', { class: 'rank-badge' + (r.rank <= 3 ? ' top' : ''), text: String(r.rank) })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', null, el('span', { class: 'chip', text: r.category || 'Other' })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtMult(r.category_multiple) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        ))
      );
      tbody.appendChild(tr);
      if (isOpen) tbody.appendChild(detailRow(r));
    });
    return el('div', { class: 'board' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('implied', 'Category'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('multiple', 'Multiple'),
            sortHeader('implied', 'Implied value')
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'chip', text: 'live' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'live' },
      el('h2', { text: 'Live-token protocols, set aside' }),
      el('p', { text: 'These protocols already trade, so their market cap is a fact, not a model. They are kept out of the pre-token ranking — and their mcap / TVL ratios are what set the category multiples above.' }),
      el('div', { class: 'board' },
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
            tbody
          )
        )
      )
    );
  }

  function renderBoard() {
    var boardHost = document.getElementById('board-wrap');
    var liveHost = document.getElementById('live-wrap');
    if (!boardHost || !liveHost) return;
    boardHost.textContent = '';
    liveHost.textContent = '';
    if (state.tab === 'pre-token') {
      boardHost.appendChild(boardTable());
    } else {
      liveHost.appendChild(liveTable());
    }
    var count = document.getElementById('count');
    if (count) count.textContent = state.tab === 'pre-token' ? filteredRows().length + ' of ' + DATA.board_size + ' rows' : DATA.live.length + ' live-token protocols';
  }

  readHash();
  renderMast();
  renderStats();
  renderModel();
  renderControls();
  renderBoard();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open) { state.open = null; writeHash(); renderBoard(); }
  });
})();
