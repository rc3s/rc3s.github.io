/* Words layout for the shared list engine (js/list.js).

   Everything that belongs to the Words page and no other list lives here:
   one A to Z list with new words marked, the key, the letter bar down the
   side, the Random word button, the open card ("Found March 2026 · Kept
   June 2026") and the quiet meaning preview. The engine hands over rows
   already checked and sorted; row fields keep their column names (word,
   status, meaning, long_meaning, why, where_found, date_added, date_kept,
   note). date_added and date_kept are YYYY-MM-DD, "legacy", or (date_kept
   only) blank. */

(function () {
  'use strict';

  var uid = 0;

  function monthYear(iso) {
    return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  function realDate(s) {
    return s && s !== 'legacy';
  }

  function hasDetail(w) {
    return !!(w.meaning || w.long_meaning || w.why || w.where_found || w.note || realDate(w.date_added) || realDate(w.date_kept));
  }

  function makeItems(ctx) {
    var el = ctx.helpers.el;
    var root = ctx.root;

    function buildCard(w) {
      var card = el('div', 'card');
      if (w.meaning) card.appendChild(el('p', 'card-meaning', w.meaning));
      if (w.long_meaning) card.appendChild(el('p', 'card-long', w.long_meaning));
      if (w.why) card.appendChild(el('p', 'card-meta', 'Why: ' + w.why));
      if (w.where_found) card.appendChild(el('p', 'card-meta', 'Found in: ' + w.where_found));
      if (w.note) card.appendChild(el('p', 'card-meta', 'Note: ' + w.note));
      var dates = [];
      if (realDate(w.date_added)) dates.push('Found ' + monthYear(w.date_added));
      if (realDate(w.date_kept)) dates.push('Kept ' + monthYear(w.date_kept));
      if (!dates.length) dates.push('Added before dates were tracked');
      card.appendChild(el('p', 'card-meta card-dates', dates.join(' · ')));
      return card;
    }

    // The word, plus a leaf when it is new (and the word "new" for screen readers).
    function label(node, w) {
      node.appendChild(document.createTextNode(w.word));
      if (w.status === 'new') {
        node.appendChild(el('span', 'sr-only', ', new'));
        node.appendChild(el('span', 'leaf'));
      }
      return node;
    }

    function wordItem(w) {
      var li = el('li', 'word-item' + (w.status === 'new' ? ' is-new' : ''));

      if (!hasDetail(w)) {
        li.appendChild(label(el('span', 'word'), w));
        return li;
      }

      var id = ctx.id('card-' + (++uid));
      var btn = label(el('button', 'word'), w);
      btn.type = 'button';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', id);
      li.appendChild(btn);

      // Quiet preview of the short meaning: on hover or keyboard focus with a
      // mouse, and on the first tap with a finger. The same text is in the card,
      // so it is hidden from screen readers to avoid reading it twice.
      var peek = null;
      if (w.meaning) {
        peek = el('span', 'peek', w.meaning);
        peek.setAttribute('aria-hidden', 'true');
        li.appendChild(peek);
      }

      var card = buildCard(w);
      card.id = id;
      card.hidden = true;
      li.appendChild(card);

      function setPeeking(on) {
        if (on) {
          Array.prototype.forEach.call(root.querySelectorAll('.word-item.peeking'), function (o) {
            if (o !== li) o.classList.remove('peeking');
          });
        }
        li.classList.toggle('peeking', on);
      }
      function setOpen(open) {
        card.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
        li.classList.toggle('open', open);
        if (open) setPeeking(false);
      }
      // Touch: first tap shows the short meaning, second tap opens the card,
      // third tap closes it. Mouse and keyboard open the card straight away
      // (the mouse has already seen the hover preview).
      btn.addEventListener('click', function (e) {
        if (!card.hidden) return setOpen(false);
        if (peek && e.pointerType === 'touch' && !li.classList.contains('peeking')) return setPeeking(true);
        setOpen(true);
      });
      li.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (!card.hidden) { setOpen(false); btn.focus(); }
        else if (li.classList.contains('peeking')) { setPeeking(false); btn.focus(); }
      });
      return li;
    }

    return wordItem;
  }

  /* The letter bar. It stays beside the list while the page scrolls and calls
     out the letter you are on. Click or tap a letter to go to it, or drag along
     the bar. Keyboard: arrow keys move along it, Enter goes to the letter. */
  function makeBar(ctx) {
    var el = ctx.helpers.el;
    var bar = el('nav', 'letter-bar');
    bar.setAttribute('aria-label', 'Jump to a letter');
    var track = el('div', 'letter-track');
    bar.appendChild(track);
    var buttons = [];
    var current = null;
    var held = null;     // the letter just picked, kept until the reader scrolls
    var dragging = false;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    function mark(b) {
      if (b === current) return;
      if (current) { current.removeAttribute('aria-current'); current.tabIndex = -1; }
      current = b;
      if (b) { b.setAttribute('aria-current', 'true'); b.tabIndex = 0; }
    }

    // The last letter whose heading has passed the reading line. Near the end of
    // the page that line slides down, so the last few letters get their turn.
    function follow() {
      if (held || !buttons.length) return;
      var h = window.innerHeight;
      var left = document.documentElement.scrollHeight - h - window.scrollY;
      var line = h * 0.2 + h * 0.8 * Math.max(0, 1 - left / h);
      var pick = buttons[0];
      buttons.forEach(function (b) { if (b._group.getBoundingClientRect().top <= line) pick = b; });
      mark(pick);
    }

    function go(b, smooth) {
      held = b;
      mark(b);
      b._group.scrollIntoView({ behavior: smooth && !calm.matches ? 'smooth' : 'auto', block: 'start' });
    }

    function at(y) {
      var best = null;
      buttons.forEach(function (b) { if (b.getBoundingClientRect().top <= y) best = b; });
      return best || buttons[0];
    }

    track.addEventListener('pointerdown', function (e) {
      if (e.button || !buttons.length) return;
      dragging = false;
      track.setPointerCapture(e.pointerId);
      track._down = e.clientY;
    });
    track.addEventListener('pointermove', function (e) {
      if (!track.hasPointerCapture(e.pointerId)) return;
      if (!dragging && Math.abs(e.clientY - track._down) < 6) return;
      dragging = true;
      track.classList.add('dragging');
      var b = at(e.clientY);
      if (b !== current) go(b, false);
    });
    track.addEventListener('pointerup', function (e) {
      if (!dragging && buttons.length && track.hasPointerCapture(e.pointerId)) go(at(e.clientY), true);
    });
    track.addEventListener('lostpointercapture', function () {
      dragging = false;
      track.classList.remove('dragging');
    });
    // Pointers are handled above; this is Enter, Space and screen readers.
    track.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || e.detail) return;
      go(b, false);
      b._group.firstChild.focus({ preventScroll: true });
    });
    track.addEventListener('keydown', function (e) {
      var i = buttons.indexOf(document.activeElement);
      if (i < 0) return;
      var to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      if (buttons[to]) buttons[to].focus();
    });

    // Scrolling by hand lets go of the picked letter. A finger or key on the
    // bar itself is still picking.
    ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function (type) {
      window.addEventListener(type, function (e) {
        if (type === 'wheel' || !track.contains(e.target)) held = null;
      }, { passive: true });
    });
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);

    return {
      node: bar,
      fill: function (groups) {
        track.textContent = '';
        current = held = null;
        buttons = groups.map(function (g) {
          var b = el('button', '', g.letter);
          b.type = 'button';
          b.setAttribute('data-letter', g.letter);
          b.tabIndex = -1;
          b._group = g.node;
          track.appendChild(b);
          return b;
        });
        bar.hidden = groups.length < 2;
        requestAnimationFrame(follow); // the first draw happens before the list is shown
      }
    };
  }

  var parts = {}; // built in setup, used by render

  window.RCList.register('words', {
    setup: function (ctx) {
      var el = ctx.helpers.el;
      parts.wordItem = makeItems(ctx);

      var random = el('button', 'btn', 'Random word');
      random.type = 'button';
      random.id = ctx.id('random');
      ctx.controls.appendChild(random);

      parts.randomBox = el('div', 'random');
      parts.randomBox.id = ctx.id('random-result');
      parts.randomBox.setAttribute('aria-live', 'polite');

      var layout = el('div', 'words-layout');
      parts.groups = el('div', 'letter-groups');
      parts.groups.id = ctx.id('groups');
      parts.bar = makeBar(ctx);
      layout.appendChild(parts.groups);
      layout.appendChild(parts.bar.node);
      ctx.results.appendChild(parts.randomBox);
      ctx.results.appendChild(layout);

      // Counts for the key, which sits in the page itself.
      ['new', 'kept'].forEach(function (status) {
        var spot = document.getElementById('key-' + status);
        if (spot) spot.textContent = ctx.rows.filter(function (w) { return w.status === status; }).length;
      });

      // Random picks from what is on screen right now, so read ctx.shown
      // at click time.
      random.addEventListener('click', function () {
        parts.randomBox.textContent = '';
        if (!ctx.shown.length) return;
        var w = ctx.shown[Math.floor(Math.random() * ctx.shown.length)];
        var card = el('div', 'card random-card');
        card.appendChild(el('p', 'random-word', w.word));
        if (w.meaning) card.appendChild(el('p', 'card-meaning', w.meaning));
        parts.randomBox.appendChild(card);
      });
    },

    render: function (ctx) {
      var el = ctx.helpers.el;
      var groups = [];
      var ul = null;
      parts.groups.textContent = '';
      ctx.shown.forEach(function (w) {
        var l = ctx.helpers.letterOf(w.word);
        if (!groups.length || groups[groups.length - 1].letter !== l) {
          var sec = el('section', 'letter-group');
          var h = el('h2', '', l);
          h.id = ctx.id('letter-' + (l === '#' ? 'other' : l));
          h.tabIndex = -1;
          sec.setAttribute('aria-labelledby', h.id);
          sec.appendChild(h);
          ul = el('ul', 'word-list');
          sec.appendChild(ul);
          parts.groups.appendChild(sec);
          groups.push({ letter: l, node: sec });
        }
        ul.appendChild(parts.wordItem(w));
      });
      parts.bar.fill(groups);
    }
  });
})();
