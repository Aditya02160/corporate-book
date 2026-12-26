/**
 * Corporate Book reader extras: "Continue from page N", bookmarks (both kept in this browser),
 * Save for later, Email me when back in stock, and anonymous reading counts, for books on a page and in
 * the pop-up. Also the one request function the plugin's scripts share, and the check for outdated pages.
 */
(function () {
  'use strict';
  var cfg = window.corporateBookReader;
  if (!cfg) {
    return;
  }
  var store = {
    get: function (k, d) {
      try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ }
    }
  };

  // This page's security codes and who is signed in, asked from the server again.
  function fresh(books) {
    var form = new FormData();
    form.append('action', 'corporate_book_fresh');
    form.append('books', books || '');
    return fetch(cfg.url, { method: 'POST', body: form, credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (r) {
      Object.keys(r.data.nonces).forEach(function (name) {
        if (window[name]) { window[name].nonce = r.data.nonces[name]; }
      });
      return r.data;
    });
  }

  // Loads the page again past any cache, for example after signing in. Its address then has ?cb_fresh=..., which is
  // taken out again below, so readers never copy or bookmark it.
  function reload() {
    var url = new URL(window.location.href);
    url.searchParams.set('cb_fresh', Math.floor(Date.now() / 1000));
    window.location.replace(url.toString());
  }
  window.corporateBookReload = reload;
  var renewed = /[?&]cb_fresh=/.test(window.location.search);
  if (renewed) {
    var plain = new URL(window.location.href);
    plain.searchParams.delete('cb_fresh');
    window.history.replaceState(window.history.state, '', plain.toString());
  }

  // Sends a request with a script's settings. A page kept by a cache, or a tab left open for a day, has an expired
  // security code: get a new one and send it once more.
  function send(settings, data, again) {
    var form = new FormData();
    data._ajax_nonce = settings.nonce;
    Object.keys(data).forEach(function (k) { form.append(k, data[k]); });
    return fetch(settings.url, { method: 'POST', body: form, credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (text) {
      if ((text === '-1' || text === '0') && !again) {
        return fresh().then(function (now) {
          // Signed in or out since this page was made: the page itself is out of date.
          if (now.user !== Number(cfg.user) && !renewed) {
            reload();
            return new Promise(function () {});
          }
          return send(settings, data, true);
        });
      }
      return JSON.parse(text);
    });
  }
  window.corporateBookSend = send;

  function post(data) {
    return send(cfg, data);
  }

  // Pages with books are not to be cached, but some hosts do it anyway, and the Back button brings old pages back.
  // When this page is older than five minutes, check that it still shows this reader's state.
  function check(always) {
    var books = Object.keys(window).filter(function (k) { return /^option_df_\d+$/.test(k); });
    if ((!always && Math.abs(Date.now() / 1000 - cfg.time) < 300) || (!books.length && !document.querySelector('.cb-account, .cb-cart, .cb-edition, .cb-dash'))) {
      return;
    }
    fresh(books.map(function (k) { return k.slice(10); }).join(',')).then(function (now) {
      var old = now.user !== Number(cfg.user) || books.some(function (k) {
        var state = now.books[k.slice(10)];
        var lock = window[k].cbLock;
        var win = lock && lock.window;
        return state && (state.locked !== !!lock || (win && (state.start ? win.start !== state.start : win.fixed && !/[?&]cb_from=/.test(window.location.search))));
      });
      if (old && !renewed) { reload(); }
    }).catch(function () { /* offline: keep the page */ });
  }
  check(false);
  window.addEventListener('pageshow', function (event) { if (event.persisted) { check(true); } });

  // Counts each event once per visit (per browser tab session).
  function track(book, event, page) {
    var key = 'cbT:' + (cfg.user || 0) + ':' + book + ':' + event + ':' + (page || 0);
    try {
      if (sessionStorage.getItem(key)) { return; }
      sessionStorage.setItem(key, '1');
    } catch (e) { /* counted anyway */ }
    post({ action: 'corporate_book_track', book: book, event: event, page: page || 0 });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    e.className = cls || '';
    if (text !== undefined) { e.textContent = text; }
    return e;
  }

  // The viewer's element id is "df_" plus the book's post ID ("df_12", "df_12_cover"); 0 for a book without a post.
  function bookId(id) {
    var m = String(id).match(/^df_(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function setupBook(node, app, id, popup) {
    var book = bookId(id);
    if (!book) {
      return;
    }
    var lastKey = 'cbLast:' + book;
    var marksKey = 'cbMarks:' + book;
    var bar = el('div', 'cb-reader-bar' + (popup ? ' cb-pop-bar' : ''));
    if (popup) {
      node.appendChild(bar);
      // Presses on the bar must not flip or drag the book under it.
      ['mousedown', 'touchstart', 'pointerdown', 'wheel', 'keydown'].forEach(function (name) {
        bar.addEventListener(name, function (event) { event.stopPropagation(); }, { passive: true });
      });
    } else {
      node.parentNode.insertBefore(bar, node.nextSibling);
    }

    // Resume reading.
    var last = store.get(lastKey, 0);
    var opt = app.options || {};
    var win = opt.cbLock && opt.cbLock.window;
    // Readers on a free preview are only offered pages inside it.
    var free = !opt.cbLock || (win && last >= win.start && last < win.start + win.count);
    if (free && last > 2 && app.currentPageNumber <= 3 && !/#/.test(window.location.hash) && !/[?&]cb_from=/.test(window.location.search)) {
      var ask = el('div', 'cb-resume');
      ask.appendChild(el('span', '', cfg.resume.replace('%d', last)));
      var yes = el('button', 'cb-resume-yes', cfg.yes);
      var no = el('button', 'cb-resume-no', cfg.no);
      yes.type = no.type = 'button';
      yes.onclick = function () { app.gotoPage(last); ask.remove(); };
      no.onclick = function () { ask.remove(); };
      ask.appendChild(yes);
      ask.appendChild(no);
      bar.appendChild(ask);
    }

    // Bookmarks.
    var marks = el('div', 'cb-marks');
    var add = el('button', 'cb-mark-add', '☆ ' + cfg.mark);
    add.type = 'button';
    add.title = cfg.mark; // on the reading desk both buttons are round and show only a sign
    function draw() {
      marks.textContent = '';
      marks.appendChild(add);
      store.get(marksKey, []).forEach(function (p) {
        var chip = el('span', 'cb-mark');
        var go = el('button', 'cb-mark-go', '★ ' + cfg.page.replace('%d', p));
        var x = el('button', 'cb-mark-x', '×');
        go.type = x.type = 'button';
        x.setAttribute('aria-label', '×');
        go.onclick = function () { app.gotoPage(p); };
        x.onclick = function () { store.set(marksKey, store.get(marksKey, []).filter(function (q) { return q !== p; })); draw(); };
        chip.appendChild(go);
        chip.appendChild(x);
        marks.appendChild(chip);
      });
    }
    add.onclick = function () {
      var list = store.get(marksKey, []);
      var p = app.currentPageNumber;
      if (list.indexOf(p) < 0) {
        list.push(p);
        list.sort(function (a, b) { return a - b; });
        store.set(marksKey, list.slice(-20));
      }
      draw();
    };
    draw();
    bar.appendChild(marks);

    // Editors: a preview link from the current page (readers who open it get the free preview from there).
    if (opt.cbShare) {
      var share = el('button', 'cb-share', cfg.share);
      share.type = 'button';
      share.title = cfg.share;
      var out = el('input', 'cb-share-out');
      out.readOnly = true;
      out.hidden = true;
      out.onfocus = function () { out.select(); };
      share.onclick = function () {
        post({ action: 'corporate_book_share', book: book, page: app.currentPageNumber, url: window.location.href }).then(function (a) {
          if (!a || !a.success) { return; }
          out.value = a.data.url;
          out.hidden = false;
          out.focus();
          if (navigator.clipboard) { navigator.clipboard.writeText(a.data.url).catch(function () {}); }
          share.textContent = cfg.copied;
          share.classList.add('cb-copied');
        });
      };
      bar.appendChild(share);
      bar.appendChild(out);
    }

    // Remember the page and count how far readers get.
    track(book, 'open', 0);
    var furthest = 0;
    var watch = setInterval(function () {
      if (popup && (app.closeRequested || !document.contains(node))) {
        clearInterval(watch);
        return;
      }
      var lock = node.querySelector('.cb-lock');
      if (lock && lock.offsetParent) {
        // Pages behind the "preview ended" panel are not read: not saved, counted or added to history.
        track(book, 'locked', 0);
        return;
      }
      var p = app.currentPageNumber;
      if (p > 1) {
        store.set(lastKey, p);
      }
      if (p > furthest) {
        for (var i = furthest + 1; i <= p; i++) { track(book, 'page', i); }
        furthest = p;
      }
    }, 1500);
  }

  // Books start at different times, so look for new ones for a while.
  var tries = 0;
  var timer = setInterval(function () {
    if (window.jQuery) {
      window.jQuery('._df_book').each(function () {
        var app = window.jQuery(this).data('df-app');
        if (app && app.viewer && app.pageCount && !this.cbReader) {
          this.cbReader = true;
          setupBook(this, app, this.id, false);
        }
      });
    }
    if (++tries > 120) { clearInterval(timer); }
  }, 500);

  // Books opened from a cover card, button or link read in a pop-up: it gets the same extras once it has loaded.
  function watchPopup() {
    var looked = 0;
    var wait = setInterval(function () {
      var box = window.CORPORATE_BOOK && window.CORPORATE_BOOK.activeLightBox;
      var app = box && box.app;
      if (app && app.viewer && app.pageCount && app.container && !app.cbReader) {
        app.cbReader = true;
        setupBook(app.container[0], app, app.options.id, true);
        clearInterval(wait);
      } else if (++looked > 240) {
        clearInterval(wait);
      }
    }, 250);
  }
  document.addEventListener('click', function (event) {
    var card = event.target.closest('._df_button[id], ._df_thumb[id], .df-element[data-df-lightbox][id]');
    var book = card ? bookId(card.id) : 0;
    if (book) {
      track(book, 'open', 0);
      watchPopup();
    }
  }, true);

  // A page link (?cb_from=12) to a magazine's own page opens the magazine at that page right away.
  if (/[?&]cb_from=\d/.test(window.location.search)) {
    var ready = 0;
    var opener = setInterval(function () {
      var cover = document.querySelector('.cb-ed-cover .df-element[data-df-lightbox]');
      if (cover) {
        clearInterval(opener);
        cover.click();
      } else if (++ready > 80) {
        clearInterval(opener);
      }
    }, 250);
  }

  // Save for later and back-in-stock buttons.
  document.addEventListener('click', function (event) {
    var b = event.target.closest('.cb-wish, .cb-notify');
    if (!b) {
      return;
    }
    event.preventDefault();
    var wish = b.classList.contains('cb-wish');
    b.disabled = true;
    post({ action: wish ? 'corporate_book_wishlist' : 'corporate_book_notify', book: b.getAttribute('data-book') }).then(function (r) {
      if (!r || r.success !== true) {
        b.disabled = false;
        window.alert((r && r.data) || cfg.signin);
        return;
      }
      if (wish) {
        b.disabled = false;
        b.classList.toggle('cb-wished', r.data.saved);
        b.setAttribute('aria-pressed', r.data.saved ? 'true' : 'false');
        b.textContent = r.data.saved ? '♥ ' + cfg.saved : '♡ ' + cfg.save;
      } else {
        b.textContent = cfg.notified;
      }
    });
  });
})();
