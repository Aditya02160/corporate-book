/**
 * Corporate Book subscription lock: when a reader tries to turn past the last free
 * preview page, shows the "Your free preview has ended" panel over the viewer.
 * The preview file itself holds only the free pages, so this panel is the reader's
 * way forward, not the protection.
 */
(function ($) {
  'use strict';

  function apps() {
    var list = [];
    $('._df_book').each(function () {
      var app = $(this).data('df-app');
      if (app) {
        list.push(app);
      }
    });
    var lightBox = window.CORPORATE_BOOK && window.CORPORATE_BOOK.activeLightBox;
    if (lightBox && lightBox.app) {
      list.push(lightBox.app);
    }
    return list;
  }

  function showLock(app, lock) {
    var panel = app.container.find('.cb-lock');
    if (!panel.length) {
      panel = $('<div class="cb-lock"><div class="cb-lock-title"></div><div class="cb-lock-box"><p class="cb-lock-text"></p><div class="cb-lock-account"></div></div></div>');
      panel.find('.cb-lock-title').text(lock.title);
      panel.find('.cb-lock-text').text(lock.text);
      // Sign-in and sign-up forms, plans or the subscribe link: HTML rendered and escaped by the server.
      panel.find('.cb-lock-account').html(lock.account);
      if (lock.print) {
        // "Buy print copy": the server-rendered button; the shop script adds it to the cart.
        panel.find('.cb-lock-text').after($('<div class="cb-lock-print"></div>').html(lock.print));
      }
      $('<button type="button" class="cb-lock-back"></button>').text(lock.back).on('click', function () {
        panel.hide();
        if (lock.window) {
          app.gotoPage(lock.window.start || 1);
        }
      }).appendTo(panel.find('.cb-lock-box'));
      // Typing and pressing in the panel must not flip, drag or zoom the book underneath.
      panel.on('mousedown touchstart pointerdown keydown keyup wheel', function (event) {
        event.stopPropagation();
      });
      app.container.append(panel);
    }
    panel.toggleClass('cb-lock-full', app.container.width() < 700).show();
  }

  // The panel opens when "next" leaves the reader on the same page, i.e. the preview has no more pages.
  function watch(app, lock) {
    if (app.cbLockWatched) {
      return;
    }
    app.cbLockWatched = true;
    if (lock.window) {
      // The book has every page; only the cover and the window are real. Outside them, show the panel.
      var start = lock.window.start || 1;
      var end = Math.min(lock.window.total, start + lock.window.count - 1);
      // Which pages are free, for a few seconds: a reader who came through a page link starts in the middle of the book.
      var note = $('<div class="cb-free-pages" role="status"></div>').text((lock.pages || '').replace('%1$d', start).replace('%2$d', end).replace('%3$d', lock.window.total)).appendTo(app.container);
      setTimeout(function () { note.addClass('cb-gone'); }, 9000);
      var look = setInterval(function () {
        if (app.closeRequested || !document.contains(app.container[0])) {
          clearInterval(look); // the pop-up was closed
          return;
        }
        var page = app.currentPageNumber;
        var panel = app.container.find('.cb-lock');
        // In two-page view the page on the right of the window's first page still counts.
        if (page !== 1 && (page > end || page < start - 1)) {
          note.addClass('cb-gone');
          showLock(app, lock);
        } else if (panel.is(':visible')) {
          panel.hide();
        }
      }, 400);
      return;
    }
    var next = app.next;
    app.next = function () {
      var before = app.currentPageNumber;
      next.apply(app, arguments);
      setTimeout(function () {
        if (app.currentPageNumber === before) {
          showLock(app, lock);
        }
      }, 50);
    };
  }

  // shortcut: polls for new viewers because this build fires no "created" callback; use one if the viewer gains it.
  setInterval(function () {
    $.each(apps(), function (i, app) {
      var lock = app.options && app.options.cbLock;
      if (lock && app.pageCount && app.container) {
        watch(app, lock);
      }
    });
  }, 500);
})(jQuery);
