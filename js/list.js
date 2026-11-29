/* Shared list engine. Draws any list described in data/lists.json.

   For the list named in the page's <div class="list" data-list="..."> it:
   fetches the registry, fetches the list's data file (CSV or JSON), checks
   every row against the registry's "fields", and draws search, filter chips,
   a first-letter strip and the results. A row it can't read is skipped and
   named in a message (CSV: by line; JSON: by entry number); the rest of the
   list still shows. A missing or empty file gets a plain message, never a
   blank page. All text goes in with textContent, never innerHTML, so nothing
   in a data file can inject markup.

   Nothing here knows about any one list. A list that needs its own layout
   registers a renderer (see js/lists/words.js):

     RCList.register('name', {
       prepare(rows, ctx)   optional, once, after validation and before search,
                            filtering and sorting; may add computed fields to
                            rows and report a bad row with ctx.problem(row, msg);
                            ctx.rerender() is not ready yet at this point
       searchText(row)      optional, text to search instead of the registry's
                            "search" fields
       setup(ctx)           optional, once: build the parts that stay
                            (ctx.controls takes extra buttons, ctx.results holds
                            the results)
       render(ctx)          after every change; draws into ctx.results
     })

   ctx.shown is the rows that pass search and filters, sorted by the
   registry's "sort"; ctx.rows is every valid row. Both are current on every
   call, so read them when you need them, not once at setup.
   Anything a renderer needs to redraw itself (a view toggle, say) goes in
   ctx.state.view, followed by ctx.rerender().

   Filters can also be set from the address: ?q=text&status=open&letter=B.
   Unknown names and values are ignored. The page address is never rewritten. */

(function () {
  'use strict';

  var renderers = {};
  window.RCList = {
    register: function (name, renderer) { renderers[name] = renderer; }
  };

  /* ---------- CSV ---------- */

  // Returns [{ fields: [...], line: n, error?: '...' }]. Handles quoted
  // fields, doubled quotes, commas and line breaks inside quotes, CRLF, a
  // leading byte-order mark, and blank lines (skipped).
  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var records = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var line = 1;
    var recLine = 1;
    var quoteLine = 0;

    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else {
          if (c === '\n') line++;
          field += c;
        }
        continue;
      }
      if (c === '"' && field === '') {
        inQuotes = true;
        quoteLine = line;
      } else if (c === ',') {
        row.push(field);
        field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        field = '';
        if (!(row.length === 1 && row[0] === '')) records.push({ fields: row, line: recLine });
        row = [];
        line++;
        recLine = line;
      } else {
        field += c;
      }
    }

    if (inQuotes) {
      records.push({
        fields: [],
        line: recLine,
        error: 'a quote opened on line ' + quoteLine + ' is never closed, so everything after it was skipped'
      });
    } else if (field !== '' || row.length) {
      row.push(field);
      records.push({ fields: row, line: recLine });
    }
    return records;
  }

  /* ---------- Helpers ---------- */

  // Lowercase, accents removed, ae for the ligature, so "Blasé" matches "blase".
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/æ/gi, 'ae').toLowerCase();
  }

  function letterOf(value) {
    var ch = norm(value).charAt(0).toUpperCase();
    return /[A-Z]/.test(ch) ? ch : '#';
  }

  function isDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }

  function joinOr(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1];
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  var helpers = { el: el, norm: norm, letterOf: letterOf };

  /* ---------- Rows ---------- */

  // Checks one field of one row. Returns { value } or { error }.
  function checkField(f, raw) {
    var value = typeof raw === 'string' ? raw.trim() : (raw == null ? '' : raw);
    if (typeof value === 'object') return { value: value }; // lists and nested data are the renderer's to check
    value = String(value);

    if (f.type === 'text') {
      if (!value && f.required) return { error: 'the ' + f.name + ' is empty' };
      return { value: value };
    }

    if (f.type === 'enum') {
      var lower = value.toLowerCase();
      if (!lower && f.required === false) return { value: '' };
      if (f.values.indexOf(lower) === -1) {
        return { error: f.name + ' must be ' + joinOr(f.values) + ', not "' + value + '"' };
      }
      return { value: lower };
    }

    if (f.type === 'date') {
      var d = value.toLowerCase();
      var allow = f.allow || [];
      if (d === '' && f['default'] !== undefined) d = f['default'];
      if (d === '' && !f.required) return { value: '' };
      if (allow.indexOf(d) !== -1 || isDate(d)) return { value: d };
      var parts = ['YYYY-MM-DD'].concat(allow);
      if (!f.required && f['default'] === undefined) parts.push('blank');
      return { error: f.name + ' must be ' + joinOr(parts) + ', not "' + value + '"' };
    }

    if (f.type === 'id') {
      if (!value && f.required) return { error: 'the id is empty' };
      return { value: value }; // the pattern and uniqueness are checked in toRows
    }

    return { value: value };
  }

  // Turns a list of { where, get(name) } records into rows. Returns
  // { rows, problems }. "where" names the record in messages.
  function toRows(records, spec) {
    var rows = [];
    var problems = [];
    var seenIds = {};
    var idPattern = spec.id_prefix ? new RegExp('^' + spec.id_prefix + '-\\d+$') : null;

    records.forEach(function (rec, n) {
      function bad(msg) { problems.push({ where: rec.where, msg: msg }); }
      if (rec.error) return bad(rec.error);
      var row = { _index: n, _where: rec.where };
      for (var i = 0; i < spec.fields.length; i++) {
        var f = spec.fields[i];
        var res = checkField(f, rec.get(f.name));
        if (res.error) return bad(res.error);
        row[f.name] = res.value;
        if (f.type === 'id') {
          if (idPattern && !idPattern.test(res.value)) {
            return bad('id must look like ' + spec.id_prefix + '-0001, not "' + res.value + '"');
          }
          if (res.value && seenIds[res.value]) {
            return bad('id "' + res.value + '" is already used by ' + seenIds[res.value]);
          }
          if (res.value) seenIds[res.value] = rec.where.charAt(0).toLowerCase() + rec.where.slice(1);
        }
      }
      rows.push(row);
    });
    return { rows: rows, problems: problems };
  }

  function csvRecords(text, spec) {
    var parsed = parseCSV(text);
    if (!parsed.length) return { error: 'The file is empty.' };
    var header = parsed[0].fields.map(function (h) { return h.trim().toLowerCase(); });
    var missing = spec.fields.map(function (f) { return f.name; }).filter(function (c) { return header.indexOf(c) === -1; });
    if (missing.length) {
      return { error: 'The header row is missing ' + (missing.length > 1 ? 'columns' : 'the column') + ': ' + missing.join(', ') + '.' };
    }
    var records = parsed.slice(1).map(function (rec) {
      var out = { where: 'Line ' + rec.line };
      if (rec.error) out.error = rec.error;
      else if (rec.fields.length !== header.length) {
        out.error = 'expected ' + header.length + ' columns but found ' + rec.fields.length;
      } else {
        out.get = function (name) { return rec.fields[header.indexOf(name)]; };
      }
      return out;
    });
    return { records: records, data: null };
  }

  function jsonRecords(text, spec) {
    var data;
    try { data = JSON.parse(text); }
    catch (e) { return { error: 'The file is not valid JSON (' + e.message + ').' }; }
    var items = spec.items ? (data && data[spec.items]) : data;
    if (!Array.isArray(items)) {
      return { error: spec.items ? 'It has no list called "' + spec.items + '".' : 'It should hold a list of entries.' };
    }
    var records = items.map(function (item, n) {
      var out = { where: 'Entry ' + (n + 1) };
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        out.error = 'this entry is not an object';
      } else {
        if (item.id) out.where += ' (' + item.id + ')';
        out.get = function (name) { return item[name]; };
      }
      return out;
    });
    return { records: records, data: data };
  }

  /* ---------- One list on one page ---------- */

  function start(root) {
    var slug = root.getAttribute('data-list');
    var registryUrl = new URL(root.getAttribute('data-registry') || '../../data/lists.json', document.baseURI).href;

    var statusEl = el('p', 'list-status', 'Loading…');
    statusEl.id = slug + '-status';
    statusEl.setAttribute('role', 'status');
    var problemsEl = el('div');
    problemsEl.id = slug + '-problems';
    var app = el('div', 'list-app');
    app.id = slug + '-app';
    app.hidden = true;
    root.appendChild(statusEl);
    root.appendChild(problemsEl);
    root.appendChild(app);

    function showError(msg) {
      statusEl.textContent = msg;
      statusEl.setAttribute('role', 'alert');
      app.hidden = true;
    }

    function fetchText(url) {
      return fetch(url, { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error('the server answered ' + r.status);
        return r.text();
      });
    }

    fetchText(registryUrl)
      .catch(function (err) {
        throw { message: "Can't show the list: lists.json could not be loaded (" + err.message + ').' };
      })
      .then(function (text) {
        var registry;
        try { registry = JSON.parse(text); }
        catch (e) { throw { message: "Can't show the list: lists.json is not valid JSON (" + e.message + ').' }; }
        var spec = (Array.isArray(registry) ? registry : []).filter(function (s) { return s && s.slug === slug; })[0];
        if (!spec) throw { message: "Can't show the list: lists.json has no list called \"" + slug + '".' };
        statusEl.textContent = 'Loading ' + spec.noun + '…';
        var renderer = null;
        if (spec.renderer) {
          renderer = renderers[spec.renderer];
          if (!renderer) throw { message: "Can't show the list: the layout script for \"" + spec.renderer + '" did not load.' };
        }
        var fileUrl = new URL(spec.file, registryUrl).href;
        var fileName = spec.file.split('/').pop();
        return fetchText(fileUrl).then(
          function (body) { return { spec: spec, renderer: renderer, fileName: fileName, body: body }; },
          function (err) { throw { message: "Can't show the list: " + fileName + ' could not be loaded (' + err.message + ').' }; }
        );
      })
      .then(function (job) { init(job); })
      .catch(function (err) { showError(err.message || String(err)); });

    function init(job) {
      var spec = job.spec;
      var fileName = job.fileName;
      var renderer = job.renderer || defaultRenderer(spec);

      var source = spec.format === 'json' ? jsonRecords(job.body, spec) : csvRecords(job.body, spec);
      if (source.error) return showError("Can't show the list: " + fileName + ' is not usable. ' + source.error);
      var result = toRows(source.records, spec);
      var rows = result.rows;
      var problems = result.problems;

      var state = { q: '', filters: {}, letter: '', view: null };
      var ctx = {
        root: root, spec: spec, data: source.data, rows: rows, shown: [], base: [], state: state,
        helpers: helpers, controls: null, results: null,
        id: function (name) { return slug + '-' + name; },
        problem: function (row, msg) { row._bad = true; problems.push({ where: row._where, msg: msg }); },
        isUnfiltered: function () {
          if (state.letter || norm(state.q.trim())) return false;
          return chipFilters.every(function (f) { return state.filters[f.field] === 'all'; });
        },
        rerender: render
      };

      // Set up before prepare() runs, so a renderer's prepare can call
      // ctx.isUnfiltered(). (ctx.rerender() needs the page built, so it is
      // for setup() and later.)
      var chipFilters = (spec.filters || []).filter(function (f) { return f.type === 'chips'; });
      var letterFilter = (spec.filters || []).filter(function (f) { return f.type === 'letter'; })[0] || null;
      chipFilters.forEach(function (f) { state.filters[f.field] = 'all'; });

      if (renderer.prepare) {
        renderer.prepare(rows, ctx);
        rows = ctx.rows = rows.filter(function (r) { return !r._bad; });
      }
      showProblems(problems, spec, fileName);
      if (!rows.length) return showError('No ' + spec.noun + ' to show yet: ' + fileName + ' has no readable rows.');

      /* Controls: built once, so focus stays where it is while the results redraw. */
      var controls = el('div', 'controls');
      var label = el('label', 'search');
      var searchLabel = spec.search_label || 'Search ' + spec.noun;
      label.appendChild(el('span', 'sr-only', searchLabel));
      var input = el('input');
      input.type = 'search';
      input.id = slug + '-q';
      input.placeholder = searchLabel;
      input.autocomplete = 'off';
      label.appendChild(input);
      controls.appendChild(label);

      chipFilters.forEach(function (f) {
        var group = el('div', 'chips');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', f.label);
        ['all'].concat(f.values).forEach(function (v) {
          var b = el('button', 'btn', capitalize(v));
          b.type = 'button';
          b.setAttribute('data-' + f.field, v);
          b.setAttribute('aria-pressed', String(v === 'all'));
          group.appendChild(b);
        });
        controls.appendChild(group);
      });
      app.appendChild(controls);

      var lettersBox = null;
      if (letterFilter) {
        lettersBox = el('div', 'letters');
        lettersBox.id = slug + '-letters';
        lettersBox.setAttribute('role', 'group');
        lettersBox.setAttribute('aria-label', letterFilter.label);
        var present = {};
        rows.forEach(function (r) { present[letterOf(r[letterFilter.field])] = true; });
        var all = el('button', 'btn letter', 'All');
        all.type = 'button';
        all.setAttribute('data-letter', '');
        lettersBox.appendChild(all);
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('').filter(function (l) { return present[l]; }).forEach(function (l) {
          var b = el('button', 'btn letter', l);
          b.type = 'button';
          b.setAttribute('data-letter', l);
          lettersBox.appendChild(b);
        });
        app.appendChild(lettersBox);
      }

      var results = el('div', 'list-results');
      app.appendChild(results);
      var empty = el('p', '', 'No ' + spec.noun + ' match.');
      empty.id = slug + '-empty';
      empty.hidden = true;
      app.appendChild(empty);
      ctx.controls = controls;
      ctx.results = results;

      /* Filtering and sorting */

      var searchFields = spec.search || [];
      function matches(row, q) {
        if (renderer.searchText) return norm(renderer.searchText(row)).indexOf(q) !== -1;
        return searchFields.some(function (name) { return norm(row[name]).indexOf(q) !== -1; });
      }

      var sort = spec.sort || null;
      function compare(a, b) {
        if (sort) {
          var c = norm(a[sort.field]).localeCompare(norm(b[sort.field]));
          if (c) return sort.dir === 'desc' ? -c : c;
        }
        return a._index - b._index;
      }

      function render() {
        var q = norm(state.q.trim());
        var base = rows.filter(function (r) {
          for (var i = 0; i < chipFilters.length; i++) {
            var f = chipFilters[i];
            if (state.filters[f.field] !== 'all' && r[f.field] !== state.filters[f.field]) return false;
          }
          return !q || matches(r, q);
        });

        var avail = {};
        if (letterFilter) {
          base.forEach(function (r) { avail[letterOf(r[letterFilter.field])] = true; });
          if (state.letter && !avail[state.letter]) state.letter = '';
        }
        var shown = base.filter(function (r) {
          return !letterFilter || !state.letter || letterOf(r[letterFilter.field]) === state.letter;
        }).sort(compare);
        ctx.base = base;
        ctx.shown = shown;

        chipFilters.forEach(function (f) {
          Array.prototype.forEach.call(controls.querySelectorAll('[data-' + f.field + ']'), function (b) {
            b.setAttribute('aria-pressed', String(b.getAttribute('data-' + f.field) === state.filters[f.field]));
          });
        });
        if (lettersBox) {
          Array.prototype.forEach.call(lettersBox.querySelectorAll('[data-letter]'), function (b) {
            var l = b.getAttribute('data-letter');
            b.setAttribute('aria-pressed', String(l === state.letter));
            b.disabled = l !== '' && !avail[l];
          });
        }

        renderer.render(ctx);
        empty.hidden = shown.length > 0;
      }

      /* Events */

      input.addEventListener('input', function (e) {
        state.q = e.target.value;
        render();
      });
      chipFilters.forEach(function (f) {
        Array.prototype.forEach.call(controls.querySelectorAll('[data-' + f.field + ']'), function (b) {
          b.addEventListener('click', function () {
            state.filters[f.field] = b.getAttribute('data-' + f.field);
            render();
          });
        });
      });
      if (lettersBox) {
        lettersBox.addEventListener('click', function (e) {
          var b = e.target.closest('[data-letter]');
          if (!b || b.disabled) return;
          state.letter = b.getAttribute('data-letter');
          render();
        });
      }

      /* Starting state from the address (?q=, ?letter=, ?<filter>=). */
      var params = new URLSearchParams(window.location.search);
      if (params.get('q')) { state.q = params.get('q'); input.value = state.q; }
      chipFilters.forEach(function (f) {
        var v = (params.get(f.field) || '').toLowerCase();
        if (f.values.indexOf(v) !== -1) state.filters[f.field] = v;
      });
      if (letterFilter) state.letter = (params.get('letter') || '').toUpperCase();

      if (renderer.setup) renderer.setup(ctx);
      statusEl.textContent = '';
      render();
      app.hidden = false;
    }

    function showProblems(problems, spec, fileName) {
      problemsEl.textContent = '';
      if (!problems.length) return;
      var unit = spec.format === 'json' ? ['entry', 'entries'] : ['row', 'rows'];
      var one = problems.length === 1;
      var d = el('details', 'problems');
      d.open = true;
      d.appendChild(el('summary', '', problems.length + ' ' + (one ? unit[0] : unit[1]) + ' in ' + fileName + ' could not be read and ' + (one ? 'was' : 'were') + ' skipped'));
      var ul = el('ul');
      problems.slice(0, 10).forEach(function (p) {
        ul.appendChild(el('li', '', p.where + ': ' + p.msg + '.'));
      });
      if (problems.length > 10) ul.appendChild(el('li', '', 'And ' + (problems.length - 10) + ' more.'));
      d.appendChild(ul);
      problemsEl.appendChild(d);
    }
  }

  /* A list with no renderer of its own gets a plain stack of cards: the
     first non-id field as the heading, the other filled-in fields as lines. */
  function defaultRenderer(spec) {
    var skip = { id: true, status: true, date_added: true, tags: true }; // the common fields
    var names = spec.fields.map(function (f) { return f.name; }).filter(function (n) { return !skip[n]; });
    return {
      setup: function (ctx) {
        ctx.list = el('ul', 'entry-list');
        ctx.results.appendChild(ctx.list);
      },
      render: function (ctx) {
        ctx.list.textContent = '';
        ctx.shown.forEach(function (row) {
          var li = el('li', 'card');
          li.appendChild(el('p', 'card-title', row[names[0]]));
          names.slice(1).forEach(function (n) {
            if (row[n]) li.appendChild(el('p', 'card-meta', row[n]));
          });
          ctx.list.appendChild(li);
        });
      }
    };
  }

  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-list]'), start);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
