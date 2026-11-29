/* Words layout for the shared list engine (js/list.js).

   Everything that belongs to the Words page and no other list lives here:
   the Kept and New shelves, Recently added, the Random word button, the
   open card ("Found March 2026 · Kept June 2026") and the quiet meaning
   preview. The engine hands over rows already checked and sorted; row
   fields keep their column names (word, status, meaning, long_meaning, why,
   where_found, date_added, date_kept, note). date_added and date_kept are
   YYYY-MM-DD, "legacy", or (date_kept only) blank. */

(function () {
  'use strict';

  var uid = 0;

  function monthYear(iso) {
    return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  function realDate(s) {
    return s && s !== 'legacy';
  }

  // Newest real dates first; words without a real date follow, and within
  // the same date a later row in the file counts as newer.
  function recentTen(words) {
    return words.slice().sort(function (a, b) {
      var da = realDate(a.date_added) ? a.date_added : '';
      var db = realDate(b.date_added) ? b.date_added : '';
      if (da !== db) return da < db ? 1 : -1;
      return b._index - a._index;
    }).slice(0, 10);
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

    function wordItem(w) {
      var li = el('li', 'word-item');
      if (w.word.length > 13) li.classList.add('long');

      if (!hasDetail(w)) {
        li.appendChild(el('span', 'word', w.word));
        return li;
      }

      var id = ctx.id('card-' + (++uid));
      var btn = el('button', 'word', w.word);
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

    function fillList(ul, words) {
      ul.textContent = '';
      words.forEach(function (w) { ul.appendChild(wordItem(w)); });
    }

    return { wordItem: wordItem, fillList: fillList };
  }

  var parts = {}; // built in setup, used by render

  window.RCList.register('words', {
    setup: function (ctx) {
      var el = ctx.helpers.el;
      var made = makeItems(ctx);
      parts.fillList = made.fillList;
      parts.wordItem = made.wordItem;

      var random = el('button', 'btn', 'Random word');
      random.type = 'button';
      random.id = ctx.id('random');
      ctx.controls.appendChild(random);

      parts.randomBox = el('div', 'random');
      parts.randomBox.id = ctx.id('random-result');
      parts.randomBox.setAttribute('aria-live', 'polite');

      function section(name, heading, withCount) {
        var sec = el('section');
        sec.id = ctx.id(name + '-section');
        sec.setAttribute('aria-labelledby', ctx.id(name + '-h'));
        var h = el('h2', '', heading);
        h.id = ctx.id(name + '-h');
        if (withCount) {
          h.appendChild(document.createTextNode(' '));
          var count = el('span', 'count');
          count.id = ctx.id(name + '-count');
          h.appendChild(count);
          sec[name + 'Count'] = count;
        }
        sec.appendChild(h);
        return sec;
      }

      parts.recentSec = section('recent', 'Recently added', false);
      parts.recentList = el('ul', 'word-list');
      parts.recentList.id = ctx.id('recent');
      parts.recentSec.appendChild(parts.recentList);

      parts.newSec = section('new', 'New', true);
      parts.newList = el('ul', 'word-list');
      parts.newList.id = ctx.id('new-list');
      parts.newSec.appendChild(parts.newList);

      parts.keptSec = section('kept', 'Kept', true);
      parts.keptGroups = el('div');
      parts.keptGroups.id = ctx.id('kept-groups');
      parts.keptSec.appendChild(parts.keptGroups);

      [parts.randomBox, parts.recentSec, parts.newSec, parts.keptSec].forEach(function (n) {
        ctx.results.appendChild(n);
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
      var letterOf = ctx.helpers.letterOf;
      var shown = ctx.shown;

      // Recently added shows only on the unfiltered view.
      var unfiltered = ctx.isUnfiltered();
      parts.recentSec.hidden = !unfiltered;
      if (unfiltered) parts.fillList(parts.recentList, recentTen(ctx.rows));
      else parts.recentList.textContent = '';

      var newWords = shown.filter(function (w) { return w.status === 'new'; });
      var keptWords = shown.filter(function (w) { return w.status === 'kept'; });

      parts.newSec.hidden = !newWords.length;
      parts.newSec.newCount.textContent = newWords.length;
      parts.fillList(parts.newList, newWords);

      parts.keptSec.hidden = !keptWords.length;
      parts.keptSec.keptCount.textContent = keptWords.length;
      parts.keptGroups.textContent = '';
      var lastLetter = null;
      var ul = null;
      keptWords.forEach(function (w) {
        var l = letterOf(w.word);
        if (l !== lastLetter) {
          var sec = el('div', 'letter-group');
          sec.appendChild(el('h3', '', l));
          ul = el('ul', 'word-list');
          sec.appendChild(ul);
          parts.keptGroups.appendChild(sec);
          lastLetter = l;
        }
        ul.appendChild(parts.wordItem(w));
      });
    }
  });
})();
