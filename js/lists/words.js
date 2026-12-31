/* Words layout for the shared list engine (js/list.js).

   The list sits in a window drawn as dictionary pages (the "book"). The engine
   hands over the rows that pass the search and the All / New / Kept tabs; this
   script deals them out to pages that fit the screen (a big letter can run over
   two) and draws one page at a time. Ways to turn a page: drag or swipe, the
   corner arrows, the letters down the side, the left and right arrow keys, or a
   sideways swipe on a trackpad. Normal scrolling is left alone.

   Also here: a word's meaning on a slip over the page, the Random word box,
   "Expand to full list" with its two orange tabs, and the drag hint shown on
   a first visit (remembered in the browser as "words-hint").

   A row uses word, status and meaning. The look is in css/words.css.

   In order: the fixed parts, which words go on which page, drawing a page,
   letters and arrows, turning, dragging, meanings, random word, full list,
   first-visit hint, start. */

(function () {
  'use strict';

  var PHONE_WIDTH = 860; // narrower than this uses the phone layout, as in words.css
  var TURN_TIME = 470; // milliseconds; a little over the .46s in words.css

  // The parts that never change. Words always go in as text, never as markup.
  var FIXED_PARTS =
    '<div class="under under-2"></div>' +
    '<div class="under under-1"></div>' +
    '<button type="button" class="expand-tab" id="words-expand" aria-expanded="false"><i>+</i><span>Expand to full list</span></button>' +
    '<button type="button" class="random-tab" id="words-random-tab" aria-expanded="false" aria-controls="words-random-box"><span>Random <br>word</span></button>' +
    '<div class="random-box" id="words-random-box" aria-live="polite" hidden>' +
      '<div class="random-card">' +
        '<h2 id="words-random-word"></h2>' +
        '<div class="random-buttons">' +
          '<button type="button" id="words-random-again">Another word</button>' +
          '<button type="button" id="words-random-close" aria-label="Close">×</button>' +
        '</div>' +
        '<p id="words-random-meaning"></p>' +
      '</div>' +
    '</div>' +
    '<div class="full-tabs">' +
      '<button type="button" class="top-tab" id="words-top" tabindex="-1" aria-hidden="true"><span>Back to top</span></button>' +
      '<button type="button" class="back-tab" id="words-back"><span>Back to <br>pages</span></button>' +
    '</div>' +
    '<div class="pages" id="words-pages"></div>' +
    '<nav class="letter-tabs" aria-label="Letters"><div id="words-letters"></div></nav>' +
    '<div class="corner left" id="words-corner-left"></div>' +
    '<div class="corner right" id="words-corner-right"></div>' +
    '<div class="counter" id="words-counter"></div>' +
    '<div class="hint" id="words-hint" aria-hidden="true"><svg><use href="#words-arrow"/></svg><span></span></div>' +
    '<div class="sr-only" aria-live="polite" id="words-say"></div>' +
    '<svg width="0" height="0" class="defs" aria-hidden="true">' +
      '<symbol id="words-arrow" viewBox="0 0 34 20">' +
        '<path d="M1 9.7C5.241 9.458 11.38 9.839 18.18 9.819C22.604 9.806 27.271 9.264 32 9.5L32 10.5C20 11.1 8 10.7 1 10.3Z"/>' +
        '<path d="M33.2 10.5C28.4 9.5 25.2 6.8 23.2 2.6C22.9 2 23.6 1.7 24 2.2C26.5 5.7 29.2 7.9 33.2 9.5Z"/>' +
        '<path d="M33.2 9.5C28.4 10.5 25.2 13.2 23.2 17.4C22.9 18 23.6 18.3 24 17.8C26.5 14.3 29.2 12.1 33.2 10.5Z"/>' +
      '</symbol>' +
    '</svg>';

  function part(name) {
    return document.getElementById('words-' + name);
  }

  function toArray(list) {
    return Array.prototype.slice.call(list);
  }

  function setup(ctx) {
    var el = ctx.helpers.el;
    var norm = ctx.helpers.norm;
    var calm = matchMedia('(prefers-reduced-motion:reduce)');

    var book = el('section', 'book');
    book.setAttribute('aria-label', 'Word list');
    book.innerHTML = FIXED_PARTS;
    ctx.results.appendChild(book);
    var pagesBox = part('pages');

    // Every word, A to Z, as { text, isNew, meaning, letter }.
    function toWord(row) {
      if (!row._word) {
        row._word = {
          text: row.word,
          isNew: row.status === 'new',
          meaning: row.meaning,
          letter: ctx.helpers.letterOf(row.word)
        };
      }
      return row._word;
    }
    var allWords = ctx.rows.slice().sort(function (a, b) {
      return norm(a.word).localeCompare(norm(b.word));
    }).map(toWord);

    var letters = [];
    allWords.forEach(function (word) {
      if (letters.indexOf(word.letter) < 0) letters.push(word.letter);
    });

    // What is on screen now.
    var shownWords = allWords; // the words that pass the search and tabs
    var pages = []; // each page is a list of groups: { letter, words }
    var current = 0; // the page showing, counted from 0
    var isFull = false; // the full list is open
    var isPhone, bookHeight, columns; // set in measure()
    var finishMove = null; // while a page moves: call it to jump to the end
    var slip = null; // the open meaning
    var lastTurn = 0; // when a page last turned

    // The New and Kept tabs get a leaf and a count.
    function dressTab(status, isNew) {
      var tab = ctx.controls.querySelector('[data-status=' + status + ']');
      if (!tab) return;
      if (isNew) tab.appendChild(el('span', 'leaf'));
      var count = allWords.filter(function (word) { return word.isNew === isNew; }).length;
      tab.appendChild(el('small', '', String(count)));
    }
    dressTab('new', true);
    dressTab('kept', false);

    /* ---------- Which words go on which page ---------- */

    function groupByLetter(words) {
      var groups = [];
      words.forEach(function (word) {
        var last = groups[groups.length - 1];
        if (!last || last.letter !== word.letter) {
          last = { letter: word.letter, words: [] };
          groups.push(last);
        }
        last.words.push(word);
      });
      return groups;
    }

    // Sizes the window and its columns to the screen.
    function measure() {
      isPhone = innerWidth < PHONE_WIDTH;
      var width = book.clientWidth;
      if (isPhone) {
        bookHeight = Math.max(440, Math.min(600, innerHeight - 150));
        columns = Math.max(2, Math.floor((width - 80 + 24) / 184));
      } else {
        bookHeight = Math.max(500, Math.min(746, innerHeight - 120));
        columns = Math.max(2, Math.floor((width - 196 + 24) / 194));
      }
      var room = (isFull ? innerHeight : bookHeight) - (isPhone ? 74 : 70);
      var letterHeight = Math.min(isPhone ? 20 : 25, room / letters.length - (isPhone ? 1 : 2));
      book.style.setProperty('--book-height', bookHeight + 'px');
      book.style.setProperty('--columns', columns);
      book.style.setProperty('--letter-height', letterHeight + 'px');
    }

    // Deals the shown words out to pages. The numbers match words.css: a row of
    // words is 34px, and on phones the big letter sits above its words.
    function paginate() {
      var rowHeight = 34;
      var gap = isPhone ? 14 : 24;
      var letterRow = isPhone ? 38 : 0;
      var pageRoom = bookHeight - (isPhone ? 54 : 64) - (isPhone ? 56 : 78);
      var left = 0; // height still free on the last page
      pages = [];

      groupByLetter(shownWords).forEach(function (group) {
        var words = group.words;

        // Puts the first rows of words on the last page and keeps the rest.
        function place(rows) {
          pages[pages.length - 1].push({ letter: group.letter, words: words.slice(0, rows * columns) });
          words = words.slice(rows * columns);
          left = 0;
        }

        while (words.length) {
          var needed = letterRow + Math.ceil(words.length / columns) * rowHeight;
          var hasPage = pages.length > 0;
          if (hasPage && needed <= left) {
            pages[pages.length - 1].push({ letter: group.letter, words: words });
            left -= needed + gap;
            return;
          }
          // A letter too big for any one page starts here if 4 rows fit.
          var rowsLeft = Math.floor((left - letterRow) / rowHeight);
          if (hasPage && needed > pageRoom && rowsLeft >= 4) {
            place(rowsLeft);
            continue;
          }
          pages.push([]);
          left = pageRoom;
          if (needed > pageRoom) place(Math.floor((pageRoom - letterRow) / rowHeight));
        }
      });

      if (!pages.length) pages = [[]];
    }

    function pageWith(word) {
      var found = pages.findIndex(function (page) {
        return page.some(function (group) { return group.words.indexOf(word) >= 0; });
      });
      return Math.max(0, found);
    }

    /* ---------- Drawing a page ---------- */

    function wordButton(word) {
      var button = el('button', word.isNew ? 'word is-new' : 'word', word.text);
      button.type = 'button';
      button._word = word;
      if (word.isNew) {
        button.appendChild(el('span', 'sr-only', ', new'));
        button.appendChild(el('span', 'leaf'));
      }
      return button;
    }

    function makePage(groups) {
      var page = el('div', 'page');
      if (!groups.length) {
        page.appendChild(el('p', 'none', 'No words match.'));
        return page;
      }
      // The first and last word, across the top, like a dictionary.
      var heads = el('div', 'page-heads');
      var lastWords = groups[groups.length - 1].words;
      heads.appendChild(el('span', '', groups[0].words[0].text));
      heads.appendChild(el('span', '', lastWords[lastWords.length - 1].text));
      page.appendChild(heads);

      groups.forEach(function (group) {
        var box = el('div', 'letter-group');
        box.dataset.letter = group.letter;
        box.appendChild(el('h2', '', group.letter));
        var ul = el('ul');
        group.words.forEach(function (word) {
          var li = el('li');
          li.appendChild(wordButton(word));
          ul.appendChild(li);
        });
        box.appendChild(ul);
        page.appendChild(box);
      });
      return page;
    }

    // A word too long for its column gets slightly smaller type.
    function shrinkLongWords(page) {
      var buttons = toArray(page.querySelectorAll('.word'));
      var sizes = buttons.map(function (button) {
        return { needs: button.scrollWidth, has: button.parentNode.clientWidth };
      });
      buttons.forEach(function (button, i) {
        var size = sizes[i];
        if (size.needs <= size.has) return;
        var fitted = Math.floor(((17 * size.has) / size.needs) * 10) / 10 - 0.3;
        button.style.fontSize = Math.max(10.5, fitted) + 'px';
      });
    }

    function draw() {
      if (finishMove) finishMove();
      closeMeaning();
      pagesBox.textContent = '';
      if (isFull) {
        pagesBox.appendChild(makePage(groupByLetter(shownWords)));
        shrinkLongWords(pagesBox);
        markLetterInView();
      } else {
        current = Math.min(current, pages.length - 1);
        pagesBox.appendChild(makePage(pages[current]));
        shrinkLongWords(pagesBox);
        drawArrowsAndCounter();
      }
    }

    // Works everything out again. Stays on the page holding "word", if given.
    function layOut(word) {
      measure();
      paginate();
      if (word) current = pageWith(word);
      draw();
    }

    /* ---------- Letters, corner arrows, counter ---------- */

    letters.forEach(function (letter, i) {
      var button = el('button', '', letter);
      button.style.setProperty('--i', i);
      button.dataset.letter = letter;
      part('letters').appendChild(button);
    });

    function lettersOn(page) {
      return page.map(function (group) { return group.letter; });
    }

    function markLetters(marked) {
      var first = letters.indexOf(marked[0]);
      toArray(part('letters').children).forEach(function (button, i) {
        var letter = button.dataset.letter;
        if (marked.indexOf(letter) >= 0) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
        button.classList.toggle('past', i < first);
        button.disabled = !shownWords.some(function (word) { return word.letter === letter; });
      });
    }

    // step is -1 (back) or 1 (forward). An extra arrow only shows on hover.
    function arrowButton(step, isExtra) {
      var button = el('button', (step < 0 ? 'previous' : 'next') + (isExtra ? ' extra' : ''));
      button.type = 'button';
      button.setAttribute('aria-label', step < 0 ? 'Previous page' : 'Next page');
      button.dataset.step = step;
      if (isExtra) button.tabIndex = -1;
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', '#words-arrow');
      svg.appendChild(use);
      svg.setAttribute('aria-hidden', 'true');
      button.appendChild(svg);
      return button;
    }

    // arrows: "back", "next", "back extra" or "next extra", left to right.
    function fillCorner(corner, arrows) {
      var key = arrows.join();
      if (corner.dataset.arrows === key) return;
      var focused = corner.contains(document.activeElement) && document.activeElement.dataset.step;
      corner.dataset.arrows = key;
      corner.textContent = '';
      arrows.forEach(function (arrow) {
        corner.appendChild(arrowButton(/back/.test(arrow) ? -1 : 1, /extra/.test(arrow)));
      });
      if (focused) {
        var again = corner.querySelector('[data-step="' + focused + '"]') || corner.firstChild;
        if (again) again.focus({ preventScroll: true });
      }
    }

    function drawArrowsAndCounter() {
      var canGoBack = current > 0;
      var canGoOn = current < pages.length - 1;

      var left = [];
      var right = [];
      if (canGoBack && canGoOn) {
        left = ['back', 'next extra'];
        right = ['back extra', 'next'];
      } else if (canGoBack) {
        left = ['back'];
        right = ['back'];
      } else if (canGoOn) {
        right = ['next'];
      }
      fillCorner(part('corner-left'), left);
      fillCorner(part('corner-right'), right);

      // Dots for up to 12 pages, "3 of 20" for more, nothing for one.
      var counter = part('counter');
      if (pages.length < 2) counter.textContent = '';
      else if (pages.length > 12) counter.textContent = current + 1 + ' of ' + pages.length;
      else {
        if (counter.querySelectorAll('i').length !== pages.length) {
          counter.textContent = '';
          pages.forEach(function () { counter.appendChild(el('i')); });
        }
        toArray(counter.children).forEach(function (dot, i) {
          dot.className = i === current ? 'on' : '';
        });
      }
      markLetters(lettersOn(pages[current]));
    }

    /* ---------- Turning a page ----------
       Forward: this page slides off to the left. Back: the last one slides
       back in. A turn is { page: the one that moves, forward, to }. */

    function slide(page, x) {
      var tilt = 4 * Math.max(-1, x / book.clientWidth);
      page.style.transform = x ? 'translateX(' + x + 'px) rotate(' + tilt + 'deg)' : '';
    }

    // Far enough left to be out of sight.
    function offScreen() {
      return -(book.getBoundingClientRect().right + 80);
    }

    // Leaves only one page in the window, sitting still.
    function keepOnly(page) {
      toArray(pagesBox.children).forEach(function (other) {
        if (other !== page) other.remove();
      });
      page.classList.remove('move');
      slide(page, 0);
    }

    // Puts the other page in place, under or over this one.
    function startTurn(to) {
      var forward = to > current;
      var here = pagesBox.lastElementChild;
      var other = makePage(pages[to]);
      closeMeaning();
      if (forward) {
        pagesBox.insertBefore(other, here);
        shrinkLongWords(other);
        return { page: here, forward: true, to: to };
      }
      pagesBox.appendChild(other);
      shrinkLongWords(other);
      slide(other, offScreen());
      return { page: other, forward: false, to: to };
    }

    // Slides the page the rest of the way, or back if the turn is called off.
    function finishTurn(turn, goAhead) {
      var page = turn.page;
      var leaves = turn.forward === goAhead;
      if (goAhead) {
        current = turn.to;
        lastTurn = Date.now();
        drawArrowsAndCounter();
        part('say').textContent =
          'Page ' + (current + 1) + ' of ' + pages.length + ', ' + lettersOn(pages[current]).join(', ');
      }
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        finishMove = null;
        keepOnly(leaves ? pagesBox.firstElementChild : page);
      }
      page.offsetWidth; // makes the browser draw the start, so the slide shows
      page.classList.add('move');
      slide(page, leaves ? offScreen() : 0);
      var timer = setTimeout(finish, calm.matches ? 20 : TURN_TIME);
      finishMove = finish;
    }

    function turnTo(to) {
      if (isFull || to < 0 || to >= pages.length || to === current) return;
      stopHint();
      closeRandom();
      if (finishMove) finishMove();
      finishTurn(startTurn(to), true);
    }

    book.addEventListener('click', function (e) {
      var arrow = e.target.closest('.corner button');
      if (!arrow) return;
      // On the last page the right arrow flips: ignore a stray extra click.
      var isLast = current >= pages.length - 1;
      if (isLast && arrow.closest('.right') && Date.now() - lastTurn < 800) return;
      turnTo(current + Number(arrow.dataset.step));
    });

    part('letters').addEventListener('click', function (e) {
      var button = e.target.closest('button');
      if (!button) return;
      var letter = button.dataset.letter;
      if (isFull) {
        holdLetter(letter);
        showTopTab(false);
        var group = groupBox(letter);
        if (group) scrollTo({ top: topOf(group), behavior: calm.matches ? 'auto' : 'smooth' });
        return;
      }
      turnTo(pages.findIndex(function (page) { return lettersOn(page).indexOf(letter) >= 0; }));
    });

    addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (slip) closeMeaning(true);
        else closeRandom();
      }
      if (e.target.matches('input') || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'ArrowRight') turnTo(current + 1);
      if (e.key === 'ArrowLeft') turnTo(current - 1);
    });

    /* ---------- Dragging a page ---------- */

    var drag = null; // the drag under way
    var dragEnded = 0; // when the last one ended

    pagesBox.addEventListener('pointerdown', function (e) {
      stopHint();
      if (isFull || e.button || e.target.closest('.slip')) return;
      drag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastTime: e.timeStamp,
        speed: 0, // pixels per millisecond, smoothed; minus is to the left
        moving: false,
        turn: null, // the turn it started, or
        stuckPage: null // the page, when there is none to turn to that way
      };
    });

    addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.startX;
      var dy = e.clientY - drag.startY;

      if (!drag.moving) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
        if (finishMove) finishMove();
        drag.moving = true;
        closeRandom();
        try {
          pagesBox.setPointerCapture(drag.id);
        } catch (_) {}
        book.classList.add('dragging');
        var to = current + (dx < 0 ? 1 : -1);
        if (to >= 0 && to < pages.length) drag.turn = startTurn(to);
        else {
          closeMeaning();
          drag.stuckPage = pagesBox.lastElementChild;
        }
      }

      if (e.timeStamp > drag.lastTime) {
        var speed = (e.clientX - drag.lastX) / (e.timeStamp - drag.lastTime);
        drag.speed = 0.6 * drag.speed + 0.4 * speed;
        drag.lastX = e.clientX;
        drag.lastTime = e.timeStamp;
      }

      if (drag.stuckPage) slide(drag.stuckPage, dx * 0.12);
      else if (drag.turn.forward) slide(drag.turn.page, Math.min(0, dx));
      else {
        var pull = -offScreen() / (book.clientWidth * 0.6);
        slide(drag.turn.page, Math.min(0, offScreen() + Math.max(0, dx) * pull));
      }
    });

    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var ended = drag;
      drag = null;
      book.classList.remove('dragging');
      if (!ended.moving) return;
      dragEnded = Date.now();

      if (ended.stuckPage) {
        ended.stuckPage.classList.add('move');
        slide(ended.stuckPage, 0);
        setTimeout(function () { ended.stuckPage.classList.remove('move'); }, TURN_TIME);
        return;
      }

      // Turn if it went far or fast enough and wasn't on its way back.
      var dx = e.clientX - ended.startX;
      var far = book.clientWidth * 0.18;
      var speed = ended.speed;
      var goAhead = ended.turn.forward
        ? (dx < -far || speed < -0.45) && speed < 0.3
        : (dx > far || speed > 0.45) && speed > -0.3;
      finishTurn(ended.turn, e.type === 'pointerup' && goAhead);
    }
    addEventListener('pointerup', endDrag);
    addEventListener('pointercancel', endDrag);

    // Letting go of a drag also counts as a click; don't open a word with it.
    pagesBox.addEventListener('click', function (e) {
      if (Date.now() - dragEnded >= 80) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);

    // A sideways swipe on a trackpad turns one page. Up and down is left alone.
    var swipeTimer = 0;
    var swiped = false;
    book.addEventListener('wheel', function (e) {
      if (isFull || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      clearTimeout(swipeTimer);
      swipeTimer = setTimeout(function () { swiped = false; }, 160);
      if (swiped || Math.abs(e.deltaX) <= 12) return;
      swiped = true;
      turnTo(current + (e.deltaX > 0 ? 1 : -1));
    }, { passive: false });

    /* ---------- A word's meaning ---------- */

    function closeMeaning(returnFocus) {
      if (!slip) return;
      var button = slip._button;
      button.classList.remove('open');
      button.setAttribute('aria-expanded', 'false');
      slip.remove();
      slip = null;
      if (returnFocus === true) button.focus();
    }

    function openMeaning(button) {
      var word = button._word;
      button.classList.add('open');
      button.setAttribute('aria-expanded', 'true');

      slip = el('div', 'slip');
      slip._button = button;
      slip.appendChild(el('h3', '', word.text));
      slip.appendChild(el('div', '', word.meaning || 'No meaning yet.'));
      var close = el('button', '', '×');
      close.setAttribute('aria-label', 'Close');
      slip.appendChild(close);
      button.parentNode.after(slip);

      // Under the word, or above it when there's no room below.
      var page = button.closest('.page').getBoundingClientRect();
      var spot = button.getBoundingClientRect();
      var top = spot.bottom - page.top + 8;
      if (!isFull && top + slip.offsetHeight > page.height - 56) {
        top = spot.top - page.top - slip.offsetHeight - 8;
      }
      var furthestRight = page.width - slip.offsetWidth - (isPhone ? 62 : 70);
      slip.style.left = Math.max(12, Math.min(spot.left - page.left, furthestRight)) + 'px';
      slip.style.top = top + 'px';
    }

    pagesBox.addEventListener('click', function (e) {
      if (e.target.closest('.slip')) {
        if (e.target.closest('.slip button')) closeMeaning(true);
        return;
      }
      var button = e.target.closest('.word');
      var wasOpen = slip && slip._button === button;
      closeMeaning();
      if (!button || wasOpen) return;
      closeRandom();
      openMeaning(button);
    });

    // A click anywhere else closes what's open.
    document.addEventListener('click', function (e) {
      if (slip && !pagesBox.contains(e.target)) closeMeaning();
      if (!e.target.closest('#words-random-box, #words-random-tab')) closeRandom();
    });

    /* ---------- Random word ----------
       The tab grows over the page (.random-open), then the card slides in
       (.random-shown). */

    var randomTab = part('random-tab');
    var randomBox = part('random-box');
    var randomTimer;

    function pickRandom() {
      var heading = part('random-word');
      var before = heading.textContent;
      var word;
      do {
        word = allWords[Math.floor(Math.random() * allWords.length)];
      } while (word.text === before && allWords.length > 1);

      heading.textContent = word.text;
      part('random-meaning').textContent = word.meaning || 'No meaning yet.';

      // Shrink a long word to one line.
      heading.style.fontSize = '';
      heading.style.whiteSpace = 'nowrap';
      var style = getComputedStyle(heading);
      var room = heading.clientWidth - parseFloat(style.paddingRight);
      var range = document.createRange();
      range.selectNodeContents(heading);
      var needed = range.getBoundingClientRect().width;
      if (needed > room) {
        heading.style.fontSize = Math.floor((parseFloat(style.fontSize) * room) / needed) - 1 + 'px';
      }
      book.style.setProperty('--random-height', randomBox.offsetHeight + 'px');
    }

    function openRandom() {
      closeMeaning();
      stopHint();
      clearTimeout(randomTimer);
      randomBox.hidden = false;
      pickRandom();
      book.classList.add('random-open');
      randomTab.setAttribute('aria-expanded', 'true');
      randomTimer = setTimeout(function () {
        book.classList.add('random-shown');
      }, calm.matches ? 0 : 230);
    }

    function closeRandom() {
      if (!book.classList.contains('random-open')) return;
      clearTimeout(randomTimer);
      book.classList.remove('random-shown');
      randomTab.setAttribute('aria-expanded', 'false');
      randomTimer = setTimeout(function () {
        book.classList.remove('random-open');
        randomBox.hidden = true;
      }, calm.matches ? 0 : 300);
    }

    randomTab.addEventListener('click', function () {
      if (book.classList.contains('random-open')) closeRandom();
      else openRandom();
    });
    part('random-again').addEventListener('click', pickRandom);
    part('random-close').addEventListener('click', function () {
      closeRandom();
      randomTab.focus();
    });

    /* ---------- The full list ---------- */

    var letterInView; // the letter at the top of the screen
    var heldLetter = ''; // a letter just clicked, kept marked while it scrolls
    var holdTimer;
    var lastScroll = scrollY;
    var scrolledUp = 0; // pixels scrolled up in a row
    var jumpedToTop = 0; // when "Back to top" was clicked

    function groupBox(letter) {
      return pagesBox.querySelector('[data-letter="' + letter + '"]');
    }

    function topOf(box) {
      return box.getBoundingClientRect().top + scrollY - 24;
    }

    function holdLetter(letter) {
      heldLetter = letter;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { heldLetter = ''; }, 1500);
    }

    // Opens the full list at the page you were on, or goes back to the page
    // holding the letter you were at.
    function toggleFull() {
      stopHint();
      closeRandom();
      var word;
      if (isFull) {
        word = shownWords.filter(function (w) { return w.letter === letterInView; })[0];
      } else {
        word = pages[current][0] && pages[current][0].words[0];
      }
      isFull = !isFull;
      book.classList.toggle('full', isFull);
      part('expand').setAttribute('aria-expanded', isFull);
      showTopTab(false);
      layOut(word);
      if (isFull) {
        part('back').focus({ preventScroll: true });
        if (current > 0) scrollTo(0, topOf(groupBox(word.letter)));
      } else {
        ctx.root.scrollIntoView();
        part('expand').focus({ preventScroll: true });
      }
      lastScroll = scrollY;
    }
    part('expand').addEventListener('click', toggleFull);
    part('back').addEventListener('click', toggleFull);

    // "Back to top" drops down after a steady scroll up, and tucks away on the
    // way down.
    function showTopTab(show) {
      scrolledUp = 0;
      var tab = part('top');
      tab.classList.toggle('on', show);
      tab.tabIndex = show ? 0 : -1;
      tab.setAttribute('aria-hidden', !show);
    }

    function watchScroll() {
      var moved = scrollY - lastScroll;
      lastScroll = scrollY;
      if (!isFull || Date.now() - jumpedToTop < 1200) return;
      var nearTop = book.getBoundingClientRect().top > -400;
      if (heldLetter || moved >= 3 || nearTop) {
        showTopTab(false);
        return;
      }
      scrolledUp -= moved;
      if (scrolledUp > 350) {
        var soFar = scrolledUp;
        showTopTab(true);
        scrolledUp = soFar;
      }
    }

    part('top').addEventListener('click', function () {
      showTopTab(false);
      heldLetter = '';
      ctx.root.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
      jumpedToTop = Date.now();
    });

    function markLetterInView() {
      if (!isFull) return;
      var boxes = toArray(pagesBox.querySelectorAll('.letter-group'));
      if (!boxes.length) return;
      var passed = boxes.filter(function (box) { return box.getBoundingClientRect().top < 130; });
      var box = passed.pop() || boxes[0];
      letterInView = heldLetter || box.dataset.letter;
      markLetters([letterInView]);
    }

    addEventListener('scroll', watchScroll, { passive: true });
    addEventListener('scroll', markLetterInView, { passive: true });

    // Phones change height as the address bar hides; only a new width counts.
    var lastWidth = innerWidth;
    var lastHeight = innerHeight;
    addEventListener('resize', function () {
      if (innerWidth === lastWidth && (isPhone || innerHeight === lastHeight)) return;
      lastWidth = innerWidth;
      lastHeight = innerHeight;
      layOut(isFull ? null : pages[current][0] && pages[current][0].words[0]);
    });

    /* ---------- First visit: the page slides a little to show it can ---------- */

    var hint = part('hint');
    var hintTimers = [];
    var hintShowing = false;

    // Reads or sets "words-hint". Some browsers block this; then it's null.
    function hintSeen(value) {
      try {
        if (value) localStorage.setItem('words-hint', value);
        return localStorage.getItem('words-hint');
      } catch (_) {
        return null;
      }
    }

    function stopHint() {
      hintTimers.forEach(clearTimeout);
      hintTimers = [];
      hintSeen('1');
      if (!hintShowing) return;
      hintShowing = false;
      hint.classList.remove('on');
      book.classList.remove('hinting');
      if (finishMove) finishMove();
    }

    function showHint() {
      if (isFull || hintShowing || current >= pages.length - 1) return;
      if (finishMove) finishMove();
      hintShowing = true;
      var byTouch = isPhone || matchMedia('(pointer:coarse)').matches;
      hint.lastChild.textContent = byTouch ? 'Swipe to turn the page' : 'Drag to turn the page';
      hint.classList.add('on');
      book.classList.add('hinting');
      if (calm.matches) {
        hintTimers.push(setTimeout(stopHint, 3000));
        return;
      }

      var page = startTurn(current + 1).page;
      finishMove = function () {
        finishMove = null;
        page.style.transitionDuration = '';
        keepOnly(page);
      };
      page.offsetWidth; // makes the browser draw the start, so the slide shows
      page.classList.add('move');
      page.style.transitionDuration = '1.1s';
      hintTimers.push(
        setTimeout(function () { slide(page, isPhone ? -44 : -118); }, 250),
        setTimeout(function () { slide(page, 0); }, 2300),
        setTimeout(stopHint, 3500)
      );
    }

    if (!hintSeen()) {
      new IntersectionObserver(function (entries, observer) {
        if (entries[0].intersectionRatio < 0.5) return;
        observer.disconnect();
        hintTimers.push(setTimeout(showHint, 700));
      }, { threshold: [0.5] }).observe(book);
    }

    /* ---------- Start, and every change of search or tab ---------- */

    if (document.fonts) document.fonts.ready.then(function () { shrinkLongWords(pagesBox); });

    var isFirst = true;
    ctx.show = function () {
      shownWords = ctx.shown.map(toWord);
      current = 0;
      if (isFirst) {
        // The engine unhides the list right after this, so measure then.
        isFirst = false;
        Promise.resolve().then(function () { layOut(); });
        return;
      }
      if (hintShowing) stopHint();
      closeRandom();
      layOut();
      part('say').textContent = shownWords.length + (shownWords.length === 1 ? ' word' : ' words');
    };
  }

  window.RCList.register('words', {
    setup: setup,
    render: function (ctx) { ctx.show(); }
  });
})();
