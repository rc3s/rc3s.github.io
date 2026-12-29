/* Restaurants layout for the shared list engine (js/list.js): a map above a
   list grouped by country, region and city, with country, city, star and
   Top 10 controls. The list works on its own; the map is extra, and if it
   can't load the page says so and carries on.

   Each entry in data/restaurants.json has a name, country, region, city,
   type, score (out of 10, may be blank), star, location ("lat, lon"), pin
   ("exact" or "city"), more_locations (other branches, "lat, lon; lat, lon")
   and visits: [{ date, score, ordered_wrong, dishes:
   [{ name, mark }] }], where mark is standout, solid, miss or blank. The Top
   dishes view lists every standout across all places. Which dishes earn the
   mark is decided when the data is prepared (see README), not here.

   The map is MapLibre (kept in js/vendor/) with OpenFreeMap tiles. */

(function () {
  'use strict';

  var LIB = new URL('../vendor/maplibre-gl/', document.currentScript.src).href;
  var STYLE = 'https://tiles.openfreemap.org/styles/positron';
  var MARKS = ['standout', 'solid', 'miss', ''];
  var el, norm; // the engine's helpers, set in setup

  /* ---------- Reading an entry ---------- */

  function isScore(v) {
    var n = Number(v);
    return v !== '' && v != null && isFinite(n) && n >= 0 && n <= 10;
  }

  // "lat, lon" to [lon, lat] (the order the map wants), or null.
  function coords(text) {
    var m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text || '');
    if (!m) return null;
    var lat = Number(m[1]), lon = Number(m[2]);
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : null;
  }

  // Returns a message when the visits can't be read, or null.
  function visitsProblem(visits) {
    if (visits === '') return null;
    if (!Array.isArray(visits)) return 'visits should be a list';
    for (var i = 0; i < visits.length; i++) {
      var v = visits[i];
      if (!v || typeof v !== 'object') return 'visit ' + (i + 1) + ' is not an object';
      if (v.dishes != null && !Array.isArray(v.dishes)) return 'the dishes in visit ' + (i + 1) + ' should be a list';
      var dishes = v.dishes || [];
      for (var j = 0; j < dishes.length; j++) {
        var d = dishes[j];
        if (!d || !d.name) return 'a dish in visit ' + (i + 1) + ' has no name';
        if (MARKS.indexOf(d.mark || '') === -1) return 'the mark for "' + d.name + '" must be standout, solid, miss or blank';
      }
    }
    return null;
  }

  function mapsUrl(r) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([r.name, r.city, r.country].join(', '));
  }

  // Highest score first, places without a score last, then by name.
  function byScore(a, b) {
    var x = a._score === null ? -1 : a._score, y = b._score === null ? -1 : b._score;
    return y - x || a.name.localeCompare(b.name);
  }

  /* ---------- One place ---------- */

  function dishList(dishes) {
    var box = el('div', 'dishes');
    var standouts = dishes.filter(function (d) { return d.mark === 'standout'; });
    var rest = dishes.filter(function (d) { return d.mark !== 'standout'; });
    if (standouts.length) {
      var ul = el('ul', 'standouts');
      ul.setAttribute('aria-label', 'Standout dishes');
      standouts.forEach(function (d) { ul.appendChild(el('li', '', d.name)); });
      box.appendChild(ul);
    }
    if (rest.length) {
      var other = el('ul', 'other-dishes');
      other.setAttribute('aria-label', 'Other dishes');
      rest.sort(function (a, b) { return MARKS.indexOf(a.mark || '') - MARKS.indexOf(b.mark || ''); });
      rest.forEach(function (d) {
        var li = el('li', '', d.name);
        if (d.mark) li.appendChild(el('span', 'mark', d.mark));
        other.appendChild(li);
      });
      box.appendChild(other);
    }
    return box;
  }

  function visitBlock(v, heading) {
    var box = el('div', 'visit');
    var bits = [];
    if (heading) bits.push(heading);
    if (v.date) bits.push(new Date(v.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }));
    if (heading && isScore(v.score)) bits.push(v.score + '/10');
    if (bits.length) box.appendChild(el('p', 'visit-head', bits.join(' · ')));
    if (v.ordered_wrong === true) {
      box.classList.add('ordered-wrong');
      box.appendChild(el('p', 'visit-head', 'Ordered wrong: try something else next time.'));
    }
    box.appendChild(dishList((v.dishes || []).slice()));
    return box;
  }

  // The Google Maps link and "Show on map" under a place or a dish.
  function placeActions(r, ctx) {
    var actions = el('p', 'place-actions');
    var link = el('a', '', 'Google Maps');
    link.href = mapsUrl(r);
    link.target = '_blank';
    link.rel = 'noopener';
    link.appendChild(el('span', 'sr-only', ' for ' + r.name + ' (opens in a new tab)'));
    actions.appendChild(link);
    if (r._coords) {
      var show = el('button', 'btn show-on-map', 'Show on map');
      show.type = 'button';
      show.appendChild(el('span', 'sr-only', ': ' + r.name));
      show.addEventListener('click', function () { map.show(r); });
      actions.appendChild(show);
    }
    return actions;
  }

  // A one-line row that opens. "cells" are the summary's columns.
  function row(cells) {
    var li = el('li', 'place');
    var box = el('details', 'row');
    var summary = el('summary');
    cells.forEach(function (c) { summary.appendChild(c); });
    box.appendChild(summary);
    var body = el('div', 'row-body');
    box.appendChild(body);
    li.appendChild(box);
    return { li: li, body: body };
  }

  // The row shows name, standout dishes and score; the rest is inside it.
  function placeItem(r, ctx, showWhere, rank) {
    var name = el('span', 'place-name', (rank ? rank + '. ' : '') + r.name);
    if (r.star === 'true') {
      var star = el('span', 'star', ' ★');
      star.setAttribute('role', 'img');
      star.setAttribute('aria-label', 'starred');
      name.appendChild(star);
    }
    if (showWhere) name.appendChild(el('span', 'where', ' · ' + r.city));

    var standouts = [];
    var visits = r.visits || [];
    Array.prototype.forEach.call(visits, function (v) {
      (v.dishes || []).forEach(function (d) {
        if (d.mark === 'standout' && standouts.indexOf(d.name) === -1) standouts.push(d.name);
      });
    });

    // Own score first; the average of the visit scores stands in, faintly,
    // when there is none.
    var score = el('span', 'score');
    if (isScore(r.score)) score.textContent = r.score;
    else if (r._suggested !== null) {
      score.textContent = r._suggested;
      score.className = 'score suggested';
      score.title = 'Suggested from visit scores';
    }

    var made = row([name, el('span', 'preview', standouts.join(', ')), score]);
    made.li.id = ctx.id(r.id);

    var meta = [r.type];
    if (showWhere && r.country !== r.city) meta.push(r.country);
    if (isScore(r.score) && r._suggested !== null && r._suggested !== Number(r.score)) meta.push('suggested ' + r._suggested);
    meta = meta.filter(Boolean);
    if (meta.length) made.body.appendChild(el('p', 'place-meta', meta.join(' · ')));
    Array.prototype.forEach.call(visits, function (v, i) {
      made.body.appendChild(visitBlock(v, visits.length > 1 ? 'Visit ' + (i + 1) : ''));
    });
    made.body.appendChild(placeActions(r, ctx));
    return made.li;
  }

  /* ---------- Top dishes ---------- */

  // Every standout at these places, once per place, ordered by the place's
  // score and then its name. A search that names a place keeps all its
  // standouts; otherwise only the dishes it names.
  function topDishes(places, query) {
    var out = [];
    var q = norm(query.trim());
    places.slice().sort(byScore).forEach(function (r) {
      var seen = {};
      var wholePlace = [r.name, r.city, r.region, r.country, r.type].some(function (t) { return norm(t).indexOf(q) !== -1; });
      Array.prototype.forEach.call(r.visits || [], function (v) {
        (v.dishes || []).forEach(function (d) {
          var key = norm(d.name);
          if (d.mark !== 'standout' || seen[key]) return;
          seen[key] = true;
          if (wholePlace || key.indexOf(q) !== -1) out.push({ name: d.name, place: r });
        });
      });
    });
    return out;
  }

  // "first" marks a place's first dish, which the map popup jumps to.
  function dishItem(d, ctx, first) {
    var r = d.place;
    var made = row([el('span', 'place-name', d.name), el('span', 'preview', r.name + ' · ' + r.city)]);
    if (first) made.li.id = ctx.id(r.id);
    made.body.appendChild(el('p', 'place-meta', [r.name, r.city, r.country !== r.city ? r.country : ''].filter(Boolean).join(' · ')));
    made.body.appendChild(placeActions(r, ctx));
    return made.li;
  }

  /* ---------- Map ---------- */

  var map = {
    gl: null, ready: false, failed: false, places: [], points: [], popup: null, box: null, note: null, ctx: null,

    start: function (ctx) {
      var self = this;
      self.ctx = ctx;
      self.box = el('div', 'map');
      self.box.id = ctx.id('map');
      self.box.setAttribute('role', 'region');
      self.box.setAttribute('aria-label', 'Map of places. Every place on it is also in the list below.');
      self.note = el('p', 'map-note', 'Loading the map…');
      self.note.id = ctx.id('map-note');
      self.note.setAttribute('role', 'status');
      self.key = el('p', 'map-key', 'Solid pins are the exact spot. Ringed pins are approximate.');

      var css = el('link');
      css.rel = 'stylesheet';
      css.href = LIB + 'maplibre-gl.css';
      document.head.appendChild(css);
      // Fetched after the list is drawn, so a slow map never holds it up.
      var script = el('script');
      script.src = LIB + 'maplibre-gl.js';
      script.onload = function () { self.create(); };
      script.onerror = function () { self.fail(); };
      document.head.appendChild(script);
    },

    fail: function () {
      this.failed = true;
      this.box.hidden = true;
      this.key.hidden = true;
      this.note.hidden = false;
      this.note.textContent = "The map couldn't load. Every place is in the list below.";
      Array.prototype.forEach.call(this.ctx.results.querySelectorAll('.show-on-map'), function (b) { b.hidden = true; });
      if (this.gl) { this.gl.remove(); this.gl = null; }
    },

    create: function () {
      var self = this;
      var styled = false;
      try {
        self.gl = new window.maplibregl.Map({
          container: self.box, style: STYLE, center: [0, 25], zoom: 0.6,
          cooperativeGestures: true, dragRotate: false, pitchWithRotate: false,
          attributionControl: { compact: false }
        });
      } catch (e) { return self.fail(); } // no WebGL, for example
      var gl = self.gl;
      gl.touchZoomRotate.disableRotation();
      gl.addControl(new window.maplibregl.NavigationControl({ showCompass: false }), 'top-right');

      var timer = setTimeout(function () { if (!styled) self.fail(); }, 15000);
      // Before the style arrives an error means there is no map at all. After
      // it, a missed tile is not worth taking the map away for.
      gl.on('error', function () {
        if (!styled && !self.failed) { clearTimeout(timer); self.fail(); }
      });
      gl.once('style.load', function () {
        styled = true;
        clearTimeout(timer);
        self.addLayers();
        self.ready = true;
        self.note.hidden = true;
        self.draw();
      });
    },

    addLayers: function () {
      var self = this, gl = this.gl;
      var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1f4fd8';
      gl.addSource('places', {
        type: 'geojson', data: { type: 'FeatureCollection', features: [] },
        cluster: true, clusterRadius: 40, clusterMaxZoom: 14,
        clusterProperties: { total: ['+', ['get', 'n']] }
      });
      gl.addLayer({
        id: 'clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'],
        paint: { 'circle-color': accent, 'circle-radius': ['step', ['get', 'total'], 15, 10, 19, 50, 24], 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' }
      });
      gl.addLayer({
        id: 'pins', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': ['case', ['>', ['get', 'n'], 1], 12, 8],
          'circle-color': ['case', ['get', 'city'], '#ffffff', accent],
          'circle-stroke-width': ['case', ['get', 'city'], 4, 2],
          'circle-stroke-color': ['case', ['get', 'city'], accent, '#ffffff']
        }
      });
      gl.addLayer({
        id: 'counts', type: 'symbol', source: 'places',
        filter: ['any', ['has', 'point_count'], ['>', ['get', 'n'], 1]],
        layout: {
          'text-field': ['to-string', ['coalesce', ['get', 'total'], ['get', 'n']]],
          'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true
        },
        paint: { 'text-color': ['case', ['all', ['!', ['has', 'point_count']], ['==', ['get', 'city'], true]], accent, '#ffffff'] }
      });
      gl.on('click', 'clusters', function (e) {
        var f = e.features[0];
        gl.getSource('places').getClusterExpansionZoom(f.properties.cluster_id).then(function (zoom) {
          gl.easeTo({ center: f.geometry.coordinates, zoom: zoom });
        });
      });
      gl.on('click', 'pins', function (e) {
        var point = self.points[e.features[0].properties.i];
        if (point) self.open(point);
      });
      ['clusters', 'pins'].forEach(function (layer) {
        gl.on('mouseenter', layer, function () { gl.getCanvas().style.cursor = 'pointer'; });
        gl.on('mouseleave', layer, function () { gl.getCanvas().style.cursor = ''; });
      });
    },

    // Places sharing one spot (several city pins, say) become one pin.
    set: function (places) {
      var changed = places.map(function (r) { return r.id; }).join() !== this.places.map(function (r) { return r.id; }).join();
      this.places = places;
      if (changed && this.ready) this.draw();
    },

    draw: function () {
      var bySpot = {}, points = [];
      this.places.forEach(function (r) {
        r._spots.forEach(function (spot) {
          var key = spot.join();
          if (!bySpot[key]) { bySpot[key] = { coords: spot, places: [] }; points.push(bySpot[key]); }
          bySpot[key].places.push(r);
        });
      });
      this.points = points;
      if (this.popup) this.popup.remove();
      this.gl.getSource('places').setData({
        type: 'FeatureCollection',
        features: points.map(function (p, i) {
          return {
            type: 'Feature', geometry: { type: 'Point', coordinates: p.coords },
            properties: { i: i, n: p.places.length, city: p.places.every(function (r) { return r.pin !== 'exact'; }) }
          };
        })
      });
      if (!points.length) return;
      var bounds = new window.maplibregl.LngLatBounds();
      points.forEach(function (p) { bounds.extend(p.coords); });
      this.gl.fitBounds(bounds, { padding: 40, maxZoom: 13, duration: 0 });
    },

    open: function (point) {
      var ctx = this.ctx;
      var body = el('div', 'popup');
      point.places.forEach(function (r) {
        var item = el('div', 'popup-place');
        var go = el('button', 'popup-name', r.name);
        go.type = 'button';
        go.title = 'Show in the list';
        go.addEventListener('click', function () {
          var item = document.getElementById(ctx.id(r.id));
          if (!item) return;
          // Open the row and the city that holds it, then go there.
          for (var n = item.querySelector('details'); n && n !== ctx.results; n = n.parentNode) {
            if (n.tagName === 'DETAILS') n.open = true;
          }
          item.scrollIntoView({ block: 'start' });
          item.querySelector('summary').focus({ preventScroll: true });
        });
        item.appendChild(go);
        var bits = [isScore(r.score) ? r.score + '/10' : '', r.star === 'true' ? '★' : ''].filter(Boolean);
        if (bits.length) item.appendChild(el('p', '', bits.join(' ')));
        if (r.pin !== 'exact') item.appendChild(el('p', 'popup-city', 'Approximate, not the exact spot'));
        var link = el('a', '', 'Google Maps');
        link.href = mapsUrl(r);
        link.target = '_blank';
        link.rel = 'noopener';
        item.appendChild(link);
        body.appendChild(item);
      });
      if (this.popup) this.popup.remove();
      this.popup = new window.maplibregl.Popup({ offset: 12, maxWidth: '16rem' })
        .setLngLat(point.coords).setDOMContent(body).addTo(this.gl);
    },

    show: function (r) {
      this.box.scrollIntoView({ block: 'nearest' });
      if (!this.ready) return;
      this.gl.jumpTo({ center: r._coords, zoom: r.pin === 'exact' ? 15 : 11 });
      this.open(this.points.filter(function (p) { return p.places.indexOf(r) !== -1; })[0]);
    }
  };

  /* ---------- The list ---------- */

  function select(ctx, name, label, onChange) {
    var wrap = el('label', 'pick');
    wrap.appendChild(el('span', 'sr-only', label));
    var s = el('select');
    s.id = ctx.id(name);
    s.addEventListener('change', function () { onChange(s.value); ctx.rerender(); });
    wrap.appendChild(s);
    ctx.controls.appendChild(wrap);
    return s;
  }

  function fill(s, all, values, current) {
    s.textContent = '';
    [''].concat(values).forEach(function (v) {
      var o = el('option', '', v || all);
      o.value = v;
      s.appendChild(o);
    });
    s.value = current;
  }

  function unique(rows, field) {
    var seen = {};
    rows.forEach(function (r) { seen[r[field]] = true; });
    return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b); });
  }

  function toggle(ctx, name, label, onClick) {
    var b = el('button', 'btn', label);
    b.type = 'button';
    b.id = ctx.id(name);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      onClick(on);
      ctx.rerender();
    });
    ctx.controls.appendChild(b);
    return b;
  }

  // A country gets region headings once it has REGION_MIN_CITIES cities and at
  // least REGION_MIN_GROUPS regions with two or more of them.
  var REGION_MIN_CITIES = 10;
  var REGION_MIN_GROUPS = 2;

  // { country: { region: number of cities } }, for the countries that qualify.
  function headedCountries(rows) {
    var out = {};
    unique(rows, 'country').forEach(function (country) {
      var inCountry = rows.filter(function (r) { return r.country === country; });
      var sizes = {}, cities = 0, groups = 0;
      unique(inCountry, 'region').forEach(function (region) {
        var n = unique(inCountry.filter(function (r) { return r.region === region; }), 'city').length;
        sizes[region] = n;
        cities += n;
        if (n > 1) groups += 1;
      });
      if (cities >= REGION_MIN_CITIES && groups >= REGION_MIN_GROUPS) out[country] = sizes;
    });
    return out;
  }

  // One closed section for a city, with its count.
  function cityBox(heading, here, ctx, open) {
    var box = el('details', 'city');
    box.open = open;
    var summary = el('summary');
    summary.appendChild(heading);
    summary.appendChild(el('span', 'count', String(here.length)));
    box.appendChild(summary);
    var ul = el('ul', 'places');
    here.forEach(function (r) { ul.appendChild(placeItem(r, ctx, false)); });
    box.appendChild(ul);
    return box;
  }

  // Country, then region, then city. In a country with region headings, a
  // region with one city is a single "Region: City" row. Elsewhere the region
  // sits beside the city, unless it only repeats the country or the city.
  // Headings depend on the whole list, so searching doesn't move them.
  function grouped(places, ctx, open) {
    var frag = document.createDocumentFragment();
    var headed = headedCountries(ctx.rows);
    unique(places, 'country').forEach(function (country) {
      var inCountry = places.filter(function (r) { return r.country === country; });
      var sizes = headed[country];
      frag.appendChild(el('h2', '', country));
      unique(inCountry, 'region').forEach(function (region) {
        var inRegion = inCountry.filter(function (r) { return r.region === region; });
        var group = sizes && region && sizes[region] > 1 ? el('div', 'region-group') : null;
        if (group) group.appendChild(el('h3', 'region-head', region));
        unique(inRegion, 'city').forEach(function (city) {
          var here = inRegion.filter(function (r) { return r.city === city; }).sort(byScore);
          var h;
          if (group) h = el('h4', '', city);
          else if (sizes && region && region !== city) h = el('h3', '', region + ': ' + city);
          else {
            h = el('h3', '', city);
            if (region && region !== country && region !== city) h.appendChild(el('span', 'region', ' ' + region));
          }
          (group || frag).appendChild(cityBox(h, here, ctx, open));
        });
        if (group) frag.appendChild(group);
      });
    });
    return frag;
  }

  var parts = {};

  // "Open all" turns into "Close all" once every city is open.
  function labelAll() {
    var boxes = parts.list.querySelectorAll('details.city');
    parts.all.hidden = !boxes.length;
    parts.all.textContent = parts.list.querySelectorAll('details.city:not([open])').length ? 'Open all cities' : 'Close all cities';
  }

  window.RCList.register('restaurants', {
    prepare: function (rows, ctx) {
      rows.forEach(function (r) {
        var problem = visitsProblem(r.visits);
        if (problem) return ctx.problem(r, problem);
        if (r.score !== '' && !isScore(r.score)) return ctx.problem(r, 'score must be a number from 0 to 10, or blank');
        if (r.location && !coords(r.location)) return ctx.problem(r, 'location must be "latitude, longitude"');
        var visits = r.visits || [];
        var scores = [];
        Array.prototype.forEach.call(visits, function (v) { if (isScore(v.score)) scores.push(Number(v.score)); });
        r._suggested = scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length * 10) / 10 : null;
        r._score = isScore(r.score) ? Number(r.score) : r._suggested;
        r._coords = coords(r.location);
        var more = r.more_locations ? r.more_locations.split(';').map(coords) : [];
        if (more.indexOf(null) !== -1) return ctx.problem(r, 'more_locations must be "latitude, longitude", separated by semicolons');
        r._spots = r._coords ? [r._coords].concat(more) : [];
      });
    },

    searchText: function (r) {
      var words = [r.name, r.city, r.region, r.country, r.type];
      Array.prototype.forEach.call(r.visits || [], function (v) {
        (v.dishes || []).forEach(function (d) { words.push(d.name); });
      });
      return words.join(' | ');
    },

    setup: function (ctx) {
      el = ctx.helpers.el;
      norm = ctx.helpers.norm;
      var view = ctx.state.view = { country: '', city: '', star: false, top: false, dishes: false };
      parts.country = select(ctx, 'country', 'Country', function (v) { view.country = v; view.city = ''; });
      parts.city = select(ctx, 'city', 'City', function (v) { view.city = v; });
      fill(parts.country, 'All countries', unique(ctx.rows, 'country'), '');
      toggle(ctx, 'star', '★ Starred', function (on) { view.star = on; });
      // Top 10 places and Top dishes are two different lists, so one at a time.
      var top = toggle(ctx, 'top', 'Top 10', function (on) {
        view.top = on;
        if (on) { view.dishes = false; dishes.setAttribute('aria-pressed', 'false'); }
      });
      var dishes = toggle(ctx, 'dishes', 'Top dishes', function (on) {
        view.dishes = on;
        if (on) { view.top = false; top.setAttribute('aria-pressed', 'false'); }
      });

      map.start(ctx);
      parts.count = el('p', 'result-count');
      parts.count.id = ctx.id('count');
      parts.count.setAttribute('aria-live', 'polite');
      parts.list = el('div');
      parts.all = el('button', 'btn');
      parts.all.type = 'button';
      parts.all.id = ctx.id('open-all');
      parts.all.addEventListener('click', function () {
        var boxes = parts.list.querySelectorAll('details.city');
        var open = parts.list.querySelectorAll('details.city:not([open])').length > 0;
        Array.prototype.forEach.call(boxes, function (d) { d.open = open; });
        labelAll();
      });
      parts.list.addEventListener('toggle', labelAll, true);
      [map.note, map.box, map.key, parts.count, parts.all, parts.list].forEach(function (n) { ctx.results.appendChild(n); });
    },

    render: function (ctx) {
      var view = ctx.state.view;
      var cityRows = ctx.rows.filter(function (r) { return !view.country || r.country === view.country; });
      fill(parts.city, 'All cities', unique(cityRows, 'city'), view.city);

      var places = ctx.shown.filter(function (r) {
        return (!view.country || r.country === view.country) &&
          (!view.city || r.city === view.city) &&
          (!view.star || r.star === 'true');
      });
      if (view.top) places = places.filter(function (r) { return r._score !== null; }).sort(byScore).slice(0, 10);

      var found = view.dishes ? topDishes(places, ctx.state.q) : [];
      if (view.dishes) places = places.filter(function (r) { return found.some(function (d) { return d.place === r; }); });

      parts.list.textContent = '';
      if (view.dishes && found.length) {
        parts.list.appendChild(el('h2', '', 'Top dishes'));
        var dl = el('ol', 'places');
        var listed = {};
        found.forEach(function (d) {
          dl.appendChild(dishItem(d, ctx, !listed[d.place.id]));
          listed[d.place.id] = true;
        });
        parts.list.appendChild(dl);
      } else if (view.top && places.length) {
        parts.list.appendChild(el('h2', '', 'Top ' + places.length));
        var ol = el('ul', 'places');
        places.forEach(function (r, i) { ol.appendChild(placeItem(r, ctx, true, i + 1)); });
        parts.list.appendChild(ol);
      } else {
        // Show what was asked for: a search, one city, or only one to show.
        var open = !!(view.city || ctx.state.q.trim()) || unique(places, 'city').length === 1;
        parts.list.appendChild(grouped(places, ctx, open));
      }
      labelAll();
      // The engine says so itself when search alone leaves nothing.
      var n = view.dishes ? found.length : places.length;
      var noun = view.dishes ? ['dish', 'dishes'] : ['place', 'places'];
      parts.count.textContent = n ? n + ' ' + noun[n === 1 ? 0 : 1]
        : (ctx.shown.length ? (view.dishes ? 'No top dishes match.' : 'No restaurants match.') : '');
      if (map.failed) Array.prototype.forEach.call(parts.list.querySelectorAll('.show-on-map'), function (b) { b.hidden = true; });
      map.set(places);
    }
  });
})();
