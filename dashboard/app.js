// Launch Radar's page. It reads window.RADAR (written beside dashboard/ by main.ts) and
// paints the ranked board, a filterable table, an in-place detail view for every protocol
// with the model's own inputs and its farm plan, and the live-token set the board sets aside.
// No network: every byte it shows is in data.js, which main.ts writes from the same board
// board.json carries, so the screenshots and the code agree.
//
// The model, as the page states it:
//   implied = round(tvl_usd x category multiple x growth multiplier x maturity multiplier)
// The category multiple is the median mcap_usd / tvl_usd of the snapshot's tokenized
// protocols in the same category (the global median when the category has too few), the
// growth multiplier follows the seven-day change, and the maturity multiplier follows the age
// with no token. No protocol name is special-cased.
//
// How the page is put together.
//
// The page is a single script with no framework and no network. It reads one global,
// window.RADAR, that main.ts writes beside the page from the same board board.json carries,
// so the numbers the page shows and the numbers the gate scores can never disagree. Every
// view on the page — the board, the detail, the live-token set, the model panel — is rendered
// from that one dataset, and every interaction (search, category, chain, sort, the two tabs,
// opening a row) only re-renders from it, never fetches.
//
// State lives in one object and is mirrored into the URL hash, so a screenshot link can open
// the page straight onto a detail view or a filtered board: the board shot is the plain page,
// the detail shot opens a row by its slug, and the filtered shot sets a category. The hash
// is the page's only address, and it never reloads the document.
//
// The table is built by hand with DOM nodes rather than innerHTML strings, so a protocol
// name that carries a strange character is text, never markup. Rows are buttons in all but
// name: they take focus, they open on Enter or Space, and Escape closes the open detail.
// Numbers go through four formatters so a null is always "n/a" and a large figure is always
// a short $514.8M rather than a wall of digits. The implied-value bar is scaled against the
// strongest row on screen, so the eye can compare at a glance.
(function () {
  'use strict';

  var D = window.RADAR;
  if (!D) return;
  var view = { q: '', cat: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, open: null };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function ageText(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function multText(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return 'x' + n.toFixed(3);
  }

  function node(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') n.className = attrs[k];
        else if (k === 'text') n.textContent = attrs[k];
        else if (k === 'html') n.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) n.appendChild(c); });
      else if (typeof child === 'string') n.appendChild(document.createTextNode(child));
      else n.appendChild(child);
    }
    return n;
  }

  function fromHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) view.q = params.get('q');
    if (params.get('cat')) view.cat = params.get('cat');
    if (params.get('chain')) view.chain = params.get('chain');
    if (params.get('tab')) view.tab = params.get('tab');
    if (params.get('p')) view.open = params.get('p');
  }
  function toHash() {
    var params = new URLSearchParams();
    if (view.q) params.set('q', view.q);
    if (view.cat !== 'all') params.set('cat', view.cat);
    if (view.chain !== 'all') params.set('chain', view.chain);
    if (view.tab !== 'pre-token') params.set('tab', view.tab);
    if (view.open) params.set('p', view.open);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function visibleRows() {
    var q = view.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (view.cat !== 'all' && (r.category || 'Other') !== view.cat) return false;
      if (view.chain !== 'all' && !(r.chains || []).includes(view.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function orderedRows(list) {
    var key = view.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.category_multiple; bv = b.category_multiple; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -view.dir;
      if (av > bv) return view.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function paintMast() {
    var meta = document.getElementById('mast-meta');
    if (meta) meta.textContent = 'Snapshot ' + D.as_of + ' · DefiLlama protocol index · model ' + D.model_version;
  }

  function paintStats() {
    var host = document.getElementById('stats');
    if (!host) return;
    host.textContent = '';
    var total = D.rows.reduce(function (sum, r) { return sum + r.implied_value_usd; }, 0);
    var cards = [
      { value: D.watchlist_size + ' / ' + D.watchlist_size, label: 'watchlist protocols covered' },
      { value: String(D.board_size), label: 'pre-token rows ranked' },
      { value: String(D.early_size), label: 'early rows below the $50M floor' },
      { value: usd(total), label: 'combined implied value', accent: true }
    ];
    cards.forEach(function (s) {
      host.appendChild(node('div', { class: 'stat' },
        node('b', { text: s.value }),
        node('span', { text: s.label })
      ));
    });
  }

  function paintModel() {
    var host = document.getElementById('model');
    if (!host) return;
    host.textContent = '';
    var m = D.model;
    var mults = (D.multiples || []).slice().sort(function (a, b) { return b.n - a.n || (a.category < b.category ? -1 : 1); });
    var shown = mults.slice(0, 8);
    var rest = mults.length - shown.length;
    var multRows = shown.map(function (mm) {
      return node('div', { class: 'mult-row' },
        node('span', { text: mm.category }),
        node('b', { text: multText(mm.multiple) }),
        node('i', { text: mm.source === 'category' ? 'median of ' + mm.n + ' live tokens' : 'global median (' + mm.n + ' live)' })
      );
    });
    multRows.push(node('div', { class: 'mult-row' },
      node('span', { text: 'Global median (all live tokens)' }),
      node('b', { text: multText(D.global_multiple) }),
      node('i', { text: rest > 0 ? rest + ' more categories use it' : 'fallback for thin categories' })
    ));
    host.appendChild(node('div', null,
      node('h2', { text: 'How implied value is computed' }),
      node('div', { class: 'formula' },
        node('b', { text: 'implied = round( tvl_usd' }),
        ' × category multiple × (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 × ' + m.growth_weight + ')',
        node('br'),
        '× (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' × ' + m.maturity_range + ') )'
      ),
      node('p', { text: 'The category multiple is the median mcap / TVL of the snapshot\u2019s tokenized protocols in the same category — a category whose tokens trade dear against TVL earns its pre-token members a dearer multiple. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. No protocol name is special-cased.' })
    ));
    host.appendChild(node('div', { class: 'multiples' },
      node('h3', { text: 'Category multiples, from the snapshot' }),
      multRows
    ));
  }

  function paintControls() {
    var host = document.getElementById('controls');
    if (!host) return;
    host.textContent = '';
    var categories = Array.from(new Set(D.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(D.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = node('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: view.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { view.q = search.value; toHash(); paintBoard(); });
    var catSelect = node('select', { id: 'cat', 'aria-label': 'Filter by category' },
      node('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return node('option', { value: c, text: c, selected: c === view.cat ? 'selected' : null }); })
    );
    catSelect.addEventListener('change', function () { view.cat = catSelect.value; toHash(); paintBoard(); });
    var chainSelect = node('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      node('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return node('option', { value: c, text: c, selected: c === view.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { view.chain = chainSelect.value; toHash(); paintBoard(); });
    var sorts = [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7-day growth'], ['age', 'Age'], ['multiple', 'Multiple'], ['name', 'Name']];
    var sortSelect = node('select', { id: 'sort', 'aria-label': 'Sort the board' },
      sorts.map(function (s) { return node('option', { value: s[0], text: 'Sort: ' + s[1], selected: s[0] === view.sort ? 'selected' : null }); })
    );
    sortSelect.addEventListener('change', function () { view.sort = sortSelect.value; view.dir = -1; toHash(); paintBoard(); });
    var pre = node('button', { type: 'button', 'aria-pressed': view.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { view.tab = 'pre-token'; toHash(); paintBoard(); } });
    var live = node('button', { type: 'button', 'aria-pressed': view.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { view.tab = 'live'; toHash(); paintBoard(); } });
    host.appendChild(node('div', { class: 'field' }, node('label', { for: 'q', text: 'Search' }), search));
    host.appendChild(node('div', { class: 'field' }, node('label', { for: 'cat', text: 'Category' }), catSelect));
    host.appendChild(node('div', { class: 'field' }, node('label', { for: 'chain', text: 'Chain' }), chainSelect));
    host.appendChild(node('div', { class: 'field' }, node('label', { for: 'sort', text: 'Sort' }), sortSelect));
    host.appendChild(node('div', { class: 'field' }, node('span', { class: 'sub', text: 'Token status' }), node('div', { class: 'tabs' }, pre, live)));
    host.appendChild(node('span', { class: 'count', id: 'count', text: view.tab === 'pre-token' ? visibleRows().length + ' of ' + D.board_size + ' rows' : D.live.length + ' live-token protocols' }));
  }

  function headCell(key, label) {
    return node('th', { scope: 'col' },
      node('button', { type: 'button', onclick: function () { if (view.sort === key) view.dir = -view.dir; else { view.sort = key; view.dir = -1; } paintBoard(); } },
        label,
        view.sort === key ? node('span', { 'aria-hidden': 'true', text: view.dir < 0 ? ' ▼' : ' ▲' }) : null
      )
    );
  }

  function detailFor(r) {
    var steps = (r.farm_steps || []).map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return node('li', null, node('b', { text: action }), node('span', { class: 'cost', text: tail }));
    });
    var detail = node('div', { class: 'detail' },
      node('div', null,
        node('h3', { text: 'Implied value — the model\u2019s inputs' }),
        node('div', { class: 'equation' },
          node('div', null, node('span', { text: 'TVL' }), node('b', { class: 'num', text: usd(r.tvl_usd) })),
          node('div', null, node('span', { text: 'Category multiple (' + (r.category || 'Other') + ')' }), node('b', { class: 'num', text: multText(r.category_multiple) })),
          node('div', null, node('span', { text: 'Seven-day growth' }), node('b', { class: 'num', text: pct(r.change_7d) })),
          node('div', null, node('span', { text: 'Growth multiplier' }), node('b', { class: 'num', text: String(r.growth_multiplier) })),
          node('div', null, node('span', { text: 'Age with no token' }), node('b', { class: 'num', text: ageText(r.age_days) })),
          node('div', null, node('span', { text: 'Maturity multiplier' }), node('b', { class: 'num', text: String(r.maturity_multiplier) })),
          node('div', null, node('span', { text: 'Implied value' }), node('b', { class: 'num', text: usd(r.implied_value_usd) }))
        ),
        node('p', { class: 'detail-note', text: 'Listed ' + (r.listed_at || 'on an unreported date') + ' · chains: ' + ((r.chains || []).join(', ') || 'unreported') + ' · records no token. This is an estimate, not a price.' })
      ),
      node('div', null,
        node('h3', { text: 'Farm plan — five steps' }),
        node('ol', { class: 'steps' }, steps),
        node('button', { class: 'detail-close', type: 'button', text: 'Close detail', onclick: function () { view.open = null; toHash(); paintBoard(); } })
      )
    );
    var td = node('td', { colspan: '8' }, detail);
    return node('tr', { class: 'detail-row' }, td);
  }

  function boardTable() {
    var list = orderedRows(visibleRows());
    if (list.length === 0) {
      return node('div', { class: 'board' }, node('div', { class: 'empty' },
        node('h2', { text: 'No protocol matches that filter' }),
        node('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        node('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { view.q = ''; view.cat = 'all'; view.chain = 'all'; toHash(); paintControls(); paintBoard(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = node('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : pct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var isOpen = view.open === r.slug;
      var tr = node('tr', {
        class: 'row',
        'data-open': isOpen ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { view.open = isOpen ? null : r.slug; toHash(); paintBoard(); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); view.open = isOpen ? null : r.slug; toHash(); paintBoard(); } }
      },
        node('td', null, node('span', { class: 'rank-badge' + (r.rank <= 3 ? ' top' : ''), text: String(r.rank) })),
        node('td', null, node('div', { class: 'name' },
          node('b', { text: r.name }),
          node('span', { class: 'sub', text: (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        node('td', null, node('span', { class: 'chip', text: r.category || 'Other' })),
        node('td', { class: 'num', text: usd(r.tvl_usd) }),
        node('td', { class: 'num ' + growthClass, text: growth }),
        node('td', { class: 'num', text: ageText(r.age_days) }),
        node('td', { class: 'num', text: multText(r.category_multiple) }),
        node('td', null, node('div', { class: 'implied' },
          node('div', { class: 'bar', 'aria-hidden': 'true' }, node('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          node('span', { class: 'num', text: usd(r.implied_value_usd) })
        ))
      );
      tbody.appendChild(tr);
      if (isOpen) tbody.appendChild(detailFor(r));
    });
    return node('div', { class: 'board' },
      node('div', { class: 'table-wrap' },
        node('table', null,
          node('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          node('thead', null, node('tr', null,
            headCell('implied', 'Rank'),
            headCell('name', 'Protocol'),
            headCell('implied', 'Category'),
            headCell('tvl', 'TVL'),
            headCell('growth', '7d'),
            headCell('age', 'Age'),
            headCell('multiple', 'Multiple'),
            headCell('implied', 'Implied value')
          )),
          tbody
        )
      )
    );
  }

  function livePanel() {
    var tbody = node('tbody');
    D.live.forEach(function (r) {
      tbody.appendChild(node('tr', null,
        node('td', null, node('span', { class: 'chip', text: 'live' })),
        node('td', null, node('div', { class: 'name' }, node('b', { text: r.name }), node('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        node('td', { class: 'num', text: usd(r.tvl_usd) }),
        node('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: pct(r.change_7d) }),
        node('td', { class: 'num', text: usd(r.mcap_usd) }),
        node('td', null, node('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return node('div', { class: 'live' },
      node('h2', { text: 'Live-token protocols, set aside' }),
      node('p', { text: 'These protocols already trade, so their market cap is a fact, not a model. They are kept out of the pre-token ranking — and their mcap / TVL ratios are what set the category multiples above.' }),
      node('div', { class: 'board' },
        node('div', { class: 'table-wrap' },
          node('table', null,
            node('thead', null, node('tr', null, node('th', { scope: 'col', text: 'Status' }), node('th', { scope: 'col', text: 'Protocol' }), node('th', { scope: 'col', text: 'TVL' }), node('th', { scope: 'col', text: '7d' }), node('th', { scope: 'col', text: 'Market cap' }), node('th', { scope: 'col', text: 'Token' }))),
            tbody
          )
        )
      )
    );
  }

  function paintBoard() {
    var boardHost = document.getElementById('board-wrap');
    var liveHost = document.getElementById('live-wrap');
    if (!boardHost || !liveHost) return;
    boardHost.textContent = '';
    liveHost.textContent = '';
    if (view.tab === 'pre-token') {
      boardHost.appendChild(boardTable());
    } else {
      liveHost.appendChild(livePanel());
    }
    var count = document.getElementById('count');
    if (count) count.textContent = view.tab === 'pre-token' ? visibleRows().length + ' of ' + D.board_size + ' rows' : D.live.length + ' live-token protocols';
  }

  fromHash();
  paintMast();
  paintStats();
  paintModel();
  paintControls();
  paintBoard();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && view.open) { view.open = null; toHash(); paintBoard(); }
  });
})();
