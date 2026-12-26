/**
 * Corporate Book 3D extras: spiral binding, calendar mode and the hard cover's colour for the 3D viewer.
 * The viewer bundle ships empty hooks for them (initSpiral, refreshSpiral, isVertical, setcolor3DCover);
 * this file fills them in.
 */
(function () {
  'use strict';
  var CB = window.CORPORATE_BOOK;
  if (!CB || !CB.FlipBook3D) {
    return;
  }
  var proto = CB.FlipBook3D.prototype;
  var isOn = function (value) {
    return value === true || value === 'true';
  };

  // Calendar mode: the book is bound at the top and pages flip upward.
  proto.isVertical = function () {
    return !!(this.app && this.app.options && isOn(this.app.options.calendarMode));
  };

  // Hard cover: its own colour. As white as the paper, it could not be told from the pages after a few turns.
  proto.setcolor3DCover = function (color) {
    this.leftCover.setMatColor(color);
    this.rightCover.setMatColor(color);
  };

  // A jump to another page while the cover still turns gives its sheet to that page. The viewer then never learns that
  // the cover has arrived and leaves the board standing in mid-air: put it back in its place.
  var refresh = proto.refresh;
  proto.refresh = function () {
    refresh.call(this);
    var turning = this.sheets.some(function (sheet) {
      return sheet.isCover && sheet.isFlipping;
    });
    if (!turning && (this.leftCover.isFlipping || this.rightCover.isFlipping)) {
      this.leftCover.isFlipping = this.rightCover.isFlipping = false;
      refresh.call(this);
    }
  };

  // Spiral binding: metal rings along the spine.
  proto.initSpiral = function () {
    this.hasSpiral = isOn(this.app.options.hasSpiral);
    if (!this.hasSpiral || !window.THREE || !this.bookWrapper) {
      return;
    }
    // A picture of polished steel: bright sky above, dark ground below. The wire takes its shine from it.
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var x = c.getContext('2d');
    var steel = x.createLinearGradient(12, 0, 40, 64);
    [[0, '#ffffff'], [0.3, '#dfe3e8'], [0.44, '#8d949d'], [0.52, '#30343a'], [0.7, '#5b616a'], [0.86, '#a9afb8'], [1, '#4a4f57']].forEach(function (stop) {
      steel.addColorStop(stop[0], stop[1]);
    });
    x.fillStyle = steel;
    x.fillRect(0, 0, 64, 64);
    this.spiralCount = 30;
    this.spiral = new THREE.Group();
    // Two wires through every hole, all in one drawing step.
    this.spiral.add(new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.12, 8, 28), new THREE.MeshMatcapMaterial({ matcap: new THREE.CanvasTexture(c) }), this.spiralCount * 2));
    this.bookWrapper.add(this.spiral);
  };

  proto.refreshSpiral = function () {
    if (!this.spiral || !this._defaultPageSize) {
      return;
    }
    var vertical = this.isVertical();
    var width = Math.max(this.leftSheetWidth || 0, this.rightSheetWidth || 0);
    var height = Math.max(this.leftSheetHeight || 0, this.rightSheetHeight || 0);
    var length = vertical ? width : height;
    if (!length) {
      return;
    }
    var tall = Math.max(width, height);
    var radius = Math.max(this.pageOffset * 2.5, tall * 0.018);
    this.cbWire = radius * 0.94 - this.pageOffset; // from the edge of the page to its holes
    this.cbRings = Math.min(this.spiralCount, Math.round(this.spiralCount * length / tall)); // the same distance on any side
    var rings = this.spiral.children[0];
    rings.count = this.cbRings * 2;
    var one = new THREE.Object3D();
    // A torus lies flat by default; turn it so it wraps around the binding.
    one.rotation.set(vertical ? 0 : Math.PI / 2, vertical ? Math.PI / 2 : 0, 0);
    one.scale.setScalar(radius);
    for (var i = 0; i < rings.count; i++) {
      var along = length * 0.9 * ((i >> 1) / (this.cbRings - 1) - 0.5) + tall * (i % 2 ? 0.0034 : -0.0034);
      one.position.set(vertical ? along : 0, vertical ? 0 : along, (this.midPosition || 0) - radius * 0.35); // around the top page
      one.updateMatrix();
      rings.setMatrixAt(i, one.matrix);
    }
    rings.instanceMatrix.needsUpdate = true;
  };
})();

/**
 * Realistic book and reading desk.
 * - Opening: a book that starts on its cover opens by itself once it is on screen.
 * - Corner peel (3D): the top page lifts a little when the mouse nears its outer bottom corner.
 * - Reading desk: books lie on a desk with a lamp the reader can switch on and off, on the page and in the pop-up.
 */
(function ($) {
  'use strict';
  // Read when used: the settings are printed after this file on some pages.
  var G = function () {
    return window.corporateBookWPGlobal || {};
  };
  var CB = window.CORPORATE_BOOK;
  if (!$ || !CB) {
    return;
  }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Reading desk: rendered objects on a walnut top. They slide aside when the book needs the room. ----
  var DESK_ITEMS = ['plant', 'pen', 'glasses', 'cup', 'lamp'];

  function storedLight() {
    try {
      return localStorage.getItem('cbDeskLight') !== 'off';
    } catch (e) {
      return true;
    }
  }

  function setLight(on) {
    var text = G().deskText || {};
    var label = on ? text.lightOff : text.lightOn;
    $('.cb-desk, .cb-on-desk').toggleClass('cb-light-off', !on);
    $('.cb-desk-switch').attr({ 'aria-pressed': on ? 'true' : 'false', title: label, 'aria-label': label });
  }

  function deskLayers() {
    return '<div class="cb-desk-glow"></div>' + DESK_ITEMS.map(function (item) {
      return '<i class="cb-desk-item cb-desk-' + item + '">' + ('cup' === item ? '<b></b><b></b>' : '') + '</i>';
    }).join('') + '<div class="cb-desk-dim"></div>';
  }

  function deskSwitch() {
    return $('<button type="button" class="cb-desk-switch"></button>').on('click', function () {
      var on = !!$('.cb-light-off').length;
      setLight(on);
      try {
        localStorage.setItem('cbDeskLight', on ? 'on' : 'off');
      } catch (e) { /* private window */ }
    });
  }

  // A book on the page: the desk goes around it.
  function addDesk(el) {
    if (!G().deskScene || el.closest('.cb-desk') || el.closest('.df-lightbox-wrapper, .df-lightbox')) {
      return;
    }
    var desk = $('<div class="cb-desk"></div>').html(deskLayers());
    $(el).before(desk);
    desk.append(el, deskSwitch());
    setLight(storedLight());
  }

  // The pop-up: the desk fills the screen behind the book.
  function addPopupDesk() {
    var box = CB.activeLightBox;
    if (!G().deskScene || !box || !box.backGround) {
      return;
    }
    box.lightboxWrapper.addClass('cb-on-desk');
    if (!box.backGround.children('.cb-desk').length) {
      box.backGround.append($('<div class="cb-desk cb-desk-full"></div>').html(deskLayers()));
      box.controls.append(deskSwitch());
    }
    setLight(storedLight());
  }

  // Size of one page as it is on screen. The room available for it is often much wider or higher.
  function pageSize(viewer) {
    return {
      w: Math.max(viewer.leftSheetWidth || 0, viewer.rightSheetWidth || 0) || viewer.availablePageWidth(),
      h: Math.max(viewer.leftSheetHeight || 0, viewer.rightSheetHeight || 0) || viewer.availablePageHeight()
    };
  }

  // Moves every object that would lie under the book just far enough aside.
  function clearDesk(app) {
    var viewer = app.viewer;
    var root = app.options.isLightBox ? CB.activeLightBox && CB.activeLightBox.backGround : app.element;
    var desk = root && (app.options.isLightBox ? root.children('.cb-desk')[0] : root[0].closest('.cb-desk'));
    if (!desk || !viewer || !viewer.availablePageWidth || !app.dimensions || !app.dimensions.padding) {
      return;
    }
    var area = desk.getBoundingClientRect();
    var rect = app.container[0].getBoundingClientRect();
    var pad = app.dimensions.padding;
    var one = viewer.isClosedPage && viewer.isClosedPage() || viewer.isSingle;
    var page = pageSize(viewer);
    var w = page.w * (one ? 0.54 : 1.04);
    var h = page.h * 0.53;
    var cx = rect.left - area.left + pad.left + (rect.width - pad.left - pad.right) / 2;
    var cy = rect.top - area.top + pad.top + (rect.height - pad.top - pad.bottom) / 2;
    $(desk).children('.cb-desk-item').each(function () {
      var left = this.offsetLeft;
      var top = this.offsetTop;
      var right = left + this.offsetWidth;
      var bottom = top + this.offsetHeight;
      var x = 0;
      var y = 0;
      if (right > cx - w && left < cx + w && bottom > cy - h && top < cy + h) {
        x = left + right < 2 * cx ? cx - w - right : cx + w - left;
        y = top + bottom < 2 * cy ? cy - h - bottom : cy + h - top;
        // The shorter way; the empty border of the picture may reach under the book.
        if (Math.abs(x) <= Math.abs(y)) {
          x *= 0.94;
          y = 0;
        } else {
          y *= 0.94;
          x = 0;
        }
      }
      this.style.transform = x || y ? 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)' : '';
    });
  }

  // Every book starts here, on the page and in the pop-up, as 3D, 2D or slider. The viewer calls executeCallback (empty)
  // at each step.
  if (CB.Application) {
    var make = CB.Application;
    CB.Application = function (options) {
      var app = new make(options);
      if (app && app.executeCallback && !app.cbDesk) {
        var callback = app.executeCallback;
        app.cbDesk = true;
        app.executeCallback = function (name) {
          if ('onPagesReady' === name || 'afterResize' === name || 'onPageChanged' === name) {
            clearDesk(this);
          }
          if ('onPagesReady' === name && !this.cbReady) {
            this.cbReady = true;
            pullOnArrows(this);
            if (G().realistic && CB.FlipBook3D && this.viewer instanceof CB.FlipBook3D && window.matchMedia('(hover: hover)').matches) {
              addPeel(this);
            }
          }
          return callback.apply(this, arguments);
        };
        if (options && options.isLightBox) {
          addPopupDesk();
        }
      }
      return app;
    };
  }

  // The arrows lie over the edge of the page, where a thumb or the mouse often takes it. A pull that starts there moves
  // the page; a tap or a click stays a tap on the arrow.
  function pullOnArrows(app) {
    app.container.find('.df-ui-nav').each(function () {
      var nav = this;
      var pulled = false;
      var pass = function (type, method, forMouse) {
        nav.addEventListener(type, function (e) {
          var viewer = app.viewer;
          if (viewer && viewer[method] && viewer.acceptAppMouseEvents !== true && (!forMouse || viewer.cbReal)) {
            viewer[method](e);
          }
        }, false);
      };
      pass('touchstart', 'mouseDown');
      pass('touchmove', 'mouseMove');
      pass('touchend', 'mouseUp');
      pass('mousedown', 'mouseDown', true);
      pass('mousemove', 'mouseMove', true);
      nav.addEventListener('mouseup', function (e) {
        var viewer = app.viewer;
        pulled = !!(viewer && viewer.cbReal && viewer.isDragging);
        if (pulled) {
          viewer.mouseUp(e);
        } else if (viewer && viewer.cbReal) {
          viewer.startPoint = viewer.dragSheet = viewer.drag = viewer.cbHand = null; // a click: the arrow turns the page
          viewer.canSwipe = false;
        }
      }, false);
      nav.addEventListener('click', function (e) {
        if (pulled) {
          pulled = false;
          e.stopImmediatePropagation();
        }
      }, true);
    });
  }

  // The top sheet on one side: right = lowest page number still on the right, left = highest on the left.
  function topSheet(viewer, right) {
    var best = null;
    (viewer.sheets || []).forEach(function (s) {
      var onRight = s.sheetAngle >= 90;
      if (onRight !== right || !s.frontPage) {
        return;
      }
      if (!best || (right ? s.frontPage.pageNumber < best.frontPage.pageNumber : s.frontPage.pageNumber > best.frontPage.pageNumber)) {
        best = s;
      }
    });
    return best;
  }

  function settled(viewer) {
    return (viewer.sheets || []).every(function (s) {
      return s.cbPeel || s.sheetAngle === 0 || s.sheetAngle === 180;
    });
  }

  function addPeel(app) {
    var viewer = app.viewer;
    var lifted = null;
    var frame = null;
    // The realistic book lifts just the corner (cbCorner, 0 to 1); the plain one tilts the whole page (sheetAngle).
    var what = viewer.cbReal ? 'cbCorner' : 'sheetAngle';
    var animate = function (sheet, to, done) {
      cancelAnimationFrame(frame);
      var from = sheet[what] || 0;
      var start = null;
      var step = function (t) {
        start = start || t;
        var k = Math.min(1, (t - start) / (viewer.cbReal ? 320 : 220));
        sheet[what] = from + (to - from) * (1 - Math.pow(1 - k, 3));
        sheet.updateAngle();
        // Ask the viewer's render loop for a new frame.
        viewer.renderRequestStatus = 'pending';
        app.renderRequestStatus = 'pending';
        if (k < 1) {
          frame = requestAnimationFrame(step);
        } else if (done) {
          done();
        }
      };
      frame = requestAnimationFrame(step);
    };
    var drop = function () {
      if (!lifted) {
        return;
      }
      var sheet = lifted;
      lifted = null;
      animate(sheet, viewer.cbReal ? 0 : sheet.cbRest, function () {
        sheet.cbPeel = false;
      });
    };
    $(app.element).on('mousemove.cbpeel', function (e) {
      if (viewer.isBooklet || viewer.isVertical() || app.zoomValue > 1 || !settled(viewer)) {
        return;
      }
      var rect = app.element[0].getBoundingClientRect();
      var pad = (app.dimensions && app.dimensions.padding) || { top: 0, left: 0, right: 0, bottom: 0 };
      var cx = rect.left + pad.left + (rect.width - pad.left - pad.right) / 2;
      var cy = rect.top + pad.top + (rect.height - pad.top - pad.bottom) / 2;
      var page = pageSize(viewer), pw = page.w, ph = page.h;
      var low = e.clientY > cy + ph * 0.15 && e.clientY < cy + ph / 2 + 30;
      var side = low && e.clientX > cx + pw * 0.72 && e.clientX < cx + pw + 30 ? 'right' : (low && e.clientX < cx - pw * 0.72 && e.clientX > cx - pw - 30 ? 'left' : '');
      var sheet = side ? topSheet(viewer, side === 'right') : null;
      if (sheet === lifted) {
        return;
      }
      drop();
      if (sheet) {
        lifted = sheet;
        sheet.cbPeel = true;
        sheet.cbRest = sheet.sheetAngle;
        animate(sheet, viewer.cbReal ? 1 : side === 'right' ? 158 : 22);
      }
    }).on('mouseleave.cbpeel mousedown.cbpeel touchstart.cbpeel', function () {
      if (lifted && viewer.cbReal) {
        drop(); // the corner sinks back while the page already turns
      } else if (lifted) {
        // Back to rest at once so a click flips from the normal position.
        cancelAnimationFrame(frame);
        lifted.sheetAngle = lifted.cbRest;
        lifted.updateAngle();
        viewer.renderRequestStatus = 'pending';
        lifted.cbPeel = false;
        lifted = null;
      }
    });
  }

  function addOpening(app) {
    if (reduceMotion || app.currentPageNumber !== 1 || /corporate-book-|#.*\d/.test(window.location.hash)) {
      return;
    }
    var opened = false;
    var open = function () {
      if (!opened && app.currentPageNumber === 1) {
        opened = true;
        setTimeout(function () {
          app.next();
        }, 1600);
      }
    };
    if (!('IntersectionObserver' in window)) {
      open();
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) {
        io.disconnect();
        open();
      }
    }, { threshold: 0.6 });
    io.observe(app.element[0]);
  }

  // Covers shown as 3D books turn toward the mouse, and the light on them follows it.
  if (!reduceMotion && window.matchMedia && window.matchMedia('(hover: hover)').matches) {
    var turned = null;
    document.addEventListener('pointermove', function (e) {
      var card = e.target.closest && e.target.closest('.cb-thumb-card, .cb-ed-cover');
      var book = card && card.querySelector('.cb-3d');
      if (turned && turned !== book) {
        ['--tx', '--ty', '--shine'].forEach(function (v) { turned.style.removeProperty(v); });
      }
      turned = book;
      if (!book) {
        return;
      }
      var r = book.getBoundingClientRect();
      var x = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1));
      var y = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
      book.style.setProperty('--tx', (x * 7).toFixed(1) + 'deg');
      book.style.setProperty('--ty', (-y * 5).toFixed(1) + 'deg');
      book.style.setProperty('--shine', Math.round(46 + x * 34) + '%');
    }, { passive: true });
  }

  function setup() {
    $('._df_book').each(function () {
      var el = this;
      addDesk(el);
      var app = $(el).data('df-app');
      if (!app || !app.viewer || !app.pageCount || $(el).data('cb-real')) {
        return;
      }
      $(el).data('cb-real', true);
      if (G().realistic) {
        addOpening(app);
      }
    });
  }
  // Books start at different times (lazy loading), so check for new ones for a while.
  var tries = 0;
  var timer = setInterval(function () {
    setup();
    if (++tries > 120) {
      clearInterval(timer);
    }
  }, 500);
  $(setup);
})(window.jQuery);
