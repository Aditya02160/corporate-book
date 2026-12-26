/**
 * Realistic book: how the 3D book looks and how its pages turn. Used when "Realistic Book" is on.
 *
 * It gives the viewer's own sheets, covers and page blocks better shapes, light and shadows, and leaves loading,
 * links, zoom, locks and navigation to the viewer:
 * - pages bend like paper: they lift at the corner you take, lead with the outer edge and float down;
 * - a page can be pulled over by hand; let go, it falls with the speed you gave it, or goes back;
 * - pages arch into the spine, with a soft shade there and under a turning page (also on phones, without shadow maps);
 * - the page block shows its edges, thicker on the side with more pages; the boards have rounded corners;
 * - the closed book lies turned a little, so its thickness shows, and straightens while it opens;
 * - spiral books lie flat and have holes for the wire; calendars are the same book, bound at the top.
 */
(function () {
  'use strict';
  var CB = window.CORPORATE_BOOK;
  if (!CB || !CB.FlipBook3D) {
    return;
  }
  var proto = CB.FlipBook3D.prototype;
  var DEG = Math.PI / 180;
  var COLS = 26; // steps from the spine to the outer edge
  var ROWS = 8; // steps from top to bottom: a corner can lift on its own
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var clamp = function (v, a, b) {
    return v < a ? a : v > b ? b : v;
  };
  var smooth = function (a, b, v) {
    v = clamp((v - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  };
  var isReal = function (viewer) {
    return !!(window.corporateBookWPGlobal || {}).realistic;
  };
  // "w" is the size from the binding to the outer edge, "h" the size along the binding. A calendar is bound at the top.
  var sizeOf = function (viewer, w, h) {
    return viewer.cbTop ? { w: h, h: w } : { w: w, h: h };
  };
  /** A spiral keeps a gap between the two sides. */
  var setAside = function (mesh, viewer, angle) {
    var gap = -Math.cos(angle * DEG) * (viewer.pageOffset || 0);
    mesh.position.x = viewer.cbTop ? 0 : gap;
    mesh.position.y = viewer.cbTop ? -gap : 0;
  };

  // ---- Shapes ------------------------------------------------------------------------------------------------------

  /** A sheet of paper: the odd page (material 5) and the even page (material 4) on the two sides of one bent surface. */
  function paperGeometry() {
    var n = (COLS + 1) * (ROWS + 1);
    var g = new THREE.BufferGeometry();
    var uv = new Float32Array(n * 4);
    var index = [];
    for (var side = 0; side < 2; side++) {
      for (var r = 0; r <= ROWS; r++) {
        for (var c = 0; c <= COLS; c++) {
          var i = side * n + r * (COLS + 1) + c;
          uv[i * 2] = side ? 1 - c / COLS : c / COLS;
          uv[i * 2 + 1] = 1 - r / ROWS;
          if (r < ROWS && c < COLS) {
            var down = i + COLS + 1;
            if (side) {
              index.push(i, i + 1, down, i + 1, down + 1, down);
            } else {
              index.push(i, down, i + 1, i + 1, down, down + 1);
            }
          }
        }
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    g.addGroup(0, COLS * ROWS * 6, 5);
    g.addGroup(COLS * ROWS * 6, COLS * ROWS * 6, 4);
    return g;
  }

  /** Bends one sheet for its angle: 180 = lies on the right, 0 = lies on the left. Its length never changes, as with paper. */
  function bend(sheet) {
    var viewer = sheet.viewer;
    if (!viewer) {
      return;
    }
    var mesh = sheet.element;
    var size = sizeOf(viewer, sheet.width, sheet.height);
    if (sheet.isCover && sheet.isFlipping && viewer.has3DCover) { // glued to the board: keeps its size while that one grows
      size = sheet.sheetAngle > 90 ? sizeOf(viewer, viewer.rightSheetWidth, viewer.rightSheetHeight) : sizeOf(viewer, viewer.leftSheetWidth, viewer.leftSheetHeight);
    }
    var W = size.w;
    var H = size.h;
    var angle = clamp(sheet.sheetAngle, 0, 180);
    setAside(mesh, viewer, angle);
    var moving = sheet.isFlipping || viewer.dragSheet === sheet;
    var peel = sheet.cbCorner || 0;
    var closed = viewer.cbClosed || 0;
    var key = moving || peel ? '' : [W, H, angle, sheet.isHard, viewer.cbSoft, closed].join();
    if (key && key === sheet.cbShape) {
      return;
    }
    sheet.cbShape = key;
    var dir = moving && sheet.cbTo !== undefined ? (sheet.cbTo < 90 ? 1 : -1) : angle > 90 ? 1 : -1; // 1: from right to left
    var t = dir > 0 ? (180 - angle) / 180 : angle / 180; // how far this turn is
    var soft = sheet.isHard ? 0 : viewer.cbSoft;
    var pulled = sheet.cbPulled || 0;
    // Turning by itself: first the edge leads, then the air holds it back. In the hand the edge leads all the way.
    var lead = soft * ((1 - pulled) * Math.sin(2 * Math.PI * t) * (t < 0.5 ? 1 : 0.8) + pulled * 0.9 * Math.sin(Math.PI * t));
    var twist = sheet.isHard ? 0 : 15 * Math.sin(Math.PI * Math.pow(t, 0.62)) * (sheet.cbHold === undefined ? 0.8 : sheet.cbHold);
    // The bow into the spine: it opens as the page lifts. Closed books, spirals and single pages (booklet) lie flat.
    var arch = sheet.isHard || viewer.hasSpiral || viewer.isBooklet ? 0 : (1 - smooth(0, 0.22, Math.sin(Math.PI * t))) * (1 - closed);
    var pos = mesh.geometry.attributes.position;
    var p = pos.array;
    var n = (COLS + 1) * (ROWS + 1);
    var step = W / COLS;
    var rest = dir > 0 ? 180 : 0;
    for (var r = 0; r <= ROWS; r++) {
      var y = H * (0.5 - r / ROWS);
      var hold = (r / ROWS - 0.5) * 2; // -1 at the top, 1 at the bottom
      var lift = peel ? peel * smooth(0.45, 1, r / ROWS) : 0;
      var x = 0;
      var z = 0;
      for (var c = 0; c <= COLS; c++) {
        if (c) {
          var s = (c - 0.5) / COLS;
          var a = angle - dir * (lead * (s - 0.32) * 1.5 + twist * hold * s);
          a = clamp(a, 0, 180);
          if (lift) {
            var up = rest - dir * lift * (92 * smooth(0.5, 1, s) + 14 * smooth(0.1, 0.6, s));
            a = dir > 0 ? Math.min(a, up) : Math.max(a, up);
          }
          if (arch) {
            var bow = (40 * Math.exp(-s / 0.034) - 1.15 * (1 - Math.exp(-s / 0.1))) * arch;
            a += (angle > 90 ? -1 : 1) * bow;
          }
          x -= Math.cos(a * DEG) * step;
          z += Math.sin(a * DEG) * step;
        }
        var i = (r * (COLS + 1) + c) * 3;
        p[i] = p[i + n * 3] = x;
        p[i + 1] = p[i + n * 3 + 1] = y;
        p[i + 2] = p[i + n * 3 + 2] = z;
      }
    }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    mesh.scale.set(1, 1, 1);
    // Where the outer edge is now, at the foot and at the head: across (1 right, -1 left) and how high, in page widths.
    var foot = (ROWS * (COLS + 1) + COLS) * 3;
    var head = COLS * 3;
    sheet.cbAt = [p[foot] / (W || 1), p[foot + 2] / (W || 1), p[head] / (W || 1), p[head + 2] / (W || 1)];
  }

  /** A cover board, 1 x 1 x 1, with rounded outer corners and edges. Outside of the front cover: material 5, of the back cover: 4. */
  function boardGeometry(w, h, d) {
    var r = Math.min(w, h) * 0.014; // small enough to cover the corners of the paper
    var b = Math.min(d * 0.32, r * 0.6);
    var shape = new THREE.Shape();
    var X = w - b;
    var Y = h / 2 - b;
    shape.moveTo(0, -Y);
    shape.lineTo(X - r, -Y);
    shape.quadraticCurveTo(X, -Y, X, -Y + r);
    shape.lineTo(X, Y - r);
    shape.quadraticCurveTo(X, Y, X - r, Y);
    shape.lineTo(0, Y);
    shape.closePath();
    var g = new THREE.ExtrudeGeometry(shape, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6, steps: 1 });
    g.translate(0, 0, b - d / 2);
    var pos = g.attributes.position;
    var uv = g.attributes.uv;
    var caps = g.groups[0].count;
    for (var i = 0; i < pos.count; i++) {
      var u = clamp(pos.getX(i) / w, 0, 1);
      uv.setXY(i, i < caps && pos.getZ(i) < 0 ? 1 - u : u, pos.getY(i) / h + 0.5);
    }
    // The two flat sides come first in the caps group: the one at the back, then the one in front.
    var half = 0;
    while (half < caps && pos.getZ(half) < 0) {
      half += 3;
    }
    var rest = pos.count - caps;
    g.clearGroups();
    g.addGroup(0, half, 4);
    g.addGroup(half, caps - half, 5);
    g.addGroup(caps, rest, 0);
    return g;
  }

  function placeBoard(sheet) {
    if (!sheet.viewer) {
      return;
    }
    var size = sizeOf(sheet.viewer, sheet.width, sheet.height);
    var key = [Math.round(size.w), Math.round(size.h), Math.round(sheet.depth * 10)].join();
    var mesh = sheet.element;
    if (key !== sheet.cbShape && size.w > 1 && size.h > 1) {
      sheet.cbShape = key;
      mesh.geometry.dispose();
      mesh.geometry = boardGeometry(size.w, size.h, sheet.depth);
    }
    mesh.scale.set(1, 1, 1);
    setAside(mesh, sheet.viewer, sheet.sheetAngle);
    mesh.rotation.order = 'ZYX'; // a calendar's parts are turned a quarter first
    mesh.rotation.y = (sheet.sheetAngle - 180) * DEG;
  }

  /** How much smaller something lying this deep under the open page looks, per unit of its size. */
  function sunk(viewer, deep) {
    return (viewer.midPosition + deep) / Math.max(viewer.camera.position.z, 1);
  }

  /**
   * The pages before and after the open ones: the three cut edges, and the top, seen for a moment while pages turn.
   * Open, the outer edge slopes out from the top page to the board. Closed, the edges stand straight between the boards.
   */
  function blockGeometry() {
    var g = new THREE.BufferGeometry();
    var uv = [];
    var index = [];
    for (var i = 0; i < 4; i++) {
      uv.push(0, 1, 1, 1, 0, 0, 1, 0);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    g.addGroup(0, 18, 0);
    g.addGroup(18, 6, 4);
    return g;
  }

  function placeBlock(sheet) {
    var viewer = sheet.viewer;
    if (!viewer || !viewer.refSize) { // not measured yet
      return;
    }
    var mesh = sheet.element;
    var side = sheet === viewer.leftSheets ? -1 : 1;
    var share = clamp(sheet.depth / (viewer.sheetsDepth || 1), 0, 1);
    var size = sizeOf(viewer, sheet.width, sheet.height);
    var W = size.w;
    var H = size.h / 2;
    var deep = Math.min(sheet.depth, viewer.refSize * 0.05 - viewer.coverDepth / 2 - 1);
    var closed = viewer.cbClosed || 0;
    var rise = closed * (viewer.midPosition + viewer.coverDepth / 2); // closed: up to the cover
    var out = viewer.has3DCover ? viewer.refSize * (0.003 + 0.016 * share) + W * sunk(viewer, deep) : 0;
    var a = side * W;
    var b = side * (W + out * (1 - closed));
    mesh.geometry.attributes.position.array.set([
      a, H, rise, a, -H, rise, b, H, -deep, b, -H, -deep, // outer edge
      0, -H, rise, a, -H, rise, 0, -H, -deep, b, -H, -deep, // foot
      0, H, rise, a, H, rise, 0, H, -deep, b, H, -deep, // head
      0, H, 0, a, H, 0, 0, -H, 0, a, -H, 0 // top
    ]);
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    mesh.scale.set(1, 1, 1);
    setAside(mesh, viewer, side < 0 ? 0 : 180);
    mesh.position.z = 0;
    // As many sheets as can be told apart at this size.
    var lines = Math.max(2, Math.round((out * (1 - closed) + (rise + deep) * 0.3 * closed) / 1.7));
    if (mesh.material[0].map && mesh.cbLines !== lines) {
      mesh.cbLines = lines;
      mesh.material[0].map.repeat.set(1, lines / 8);
    }
  }

  // ---- Surfaces ----------------------------------------------------------------------------------------------------

  var picture = function (w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    return new THREE.CanvasTexture(c);
  };

  /** Eight sheets seen on edge. */
  var paperEdges = function () {
    var t = picture(4, 64, function (x) {
      var tones = ['#fdfbf6', '#f1ede4', '#faf7f0', '#ece7dc', '#fcfaf4', '#f3efe6', '#f8f5ed', '#efeadf'];
      tones.forEach(function (tone, i) {
        x.fillStyle = tone;
        x.fillRect(0, i * 8, 4, 8);
        x.fillStyle = i % 3 ? 'rgba(70,58,40,.34)' : 'rgba(70,58,40,.5)';
        x.fillRect(0, i * 8 + 6, 4, 2);
      });
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  /** A soft shadow under the whole book. */
  var softShadow = function () {
    return picture(256, 256, function (x) {
      x.shadowColor = 'rgba(0,0,0,1)';
      x.shadowBlur = 44;
      x.shadowOffsetX = 512;
      x.fillStyle = '#000';
      x.fillRect(-512 + 46, 46, 164, 164);
    });
  };

  /**
   * Shade of a page: into the spine, a touch at the outer edge, and the soft shadow of a page that is turning above it.
   * Worked out per pixel, so it is smooth, costs next to nothing and works on phones. The flat part of a page keeps the
   * true colours of the magazine.
   */
  function shadePage(material, spine) {
    var u = { cbSpine: { value: spine }, cbDeep: { value: 1 }, cbAt: { value: new THREE.Vector4(0, 0, 0, 0) }, cbDark: { value: 0 }, cbHoles: { value: new THREE.Vector4(0, 1, 0, 0) } };
    material.cbShade = u;
    material.specular = new THREE.Color(0x2c2c2c);
    material.shininess = 60;
    material.onBeforeCompile = function (shader) {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 cbUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncbUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 cbUv;\nuniform float cbSpine, cbDeep, cbDark;\nuniform vec4 cbAt, cbHoles;')
        .replace('#include <aomap_fragment>', [
          '#include <aomap_fragment>',
          // A page in the air is never brighter than its own colours: they stay true, and the far side falls into shade.
          'reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, max(diffuseColor.rgb * 1.01 - reflectedLight.indirectDiffuse, vec3(0.0)));',
          // A soft gloss, only where the paper is bent.
          'reflectedLight.directSpecular = vec3(0.075 * (1.0 - exp(-4.0 * reflectedLight.directSpecular.g)) * smoothstep(0.004, 0.06, 1.0 - abs(normal.z)));'
        ].join('\n'))
        .replace('#include <dithering_fragment>', [
          '#include <dithering_fragment>',
          'float cbD = abs(cbUv.x - cbSpine);',
          'float cbS = 1.0 - cbDeep * (0.42 * exp(-cbD * 46.0) + 0.11 * exp(-cbD * 10.0)) - 0.05 * exp(-(1.0 - cbD) * 70.0);',
          // The light comes from the top left: on the right page the shadow reaches further out the higher the edge is,
          // on the left page it stays under the turning one. The higher, the softer.
          'vec2 cbE = mix(cbAt.xy, cbAt.zw, cbUv.y);',
          'float cbR = 1.0 - cbSpine;',
          'float cbReach = mix(-cbE.x + 0.02, cbE.x + 0.62 * cbE.y, cbR);',
          'float cbSoft = 0.03 + mix(0.16, 0.46, cbR) * cbE.y;',
          'cbS *= 1.0 - cbDark * mix(0.5, 1.0, cbR) * (1.0 - smoothstep(cbReach - cbSoft, cbReach + cbSoft, cbD));',
          'gl_FragColor.rgb *= cbS;',
          // Holes for the wire: how many, page shape, how far from the edge, how big (in lengths of the binding).
          'if (cbHoles.x > 0.0) {',
          '  float cbI = (cbUv.y - 0.05) / 0.9 * (cbHoles.x - 1.0);',
          '  float cbN = clamp(floor(cbI + 0.5), 0.0, cbHoles.x - 1.0);',
          '  float cbH = length(vec2(cbD * cbHoles.y - cbHoles.z, (cbI - cbN) * 0.9 / (cbHoles.x - 1.0)));',
          '  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.06), 0.88 * (1.0 - smoothstep(cbHoles.w * 0.8, cbHoles.w, cbH)));',
          '}'
        ].join('\n'));
    };
    material.customProgramCacheKey = function () {
      return 'cb-page';
    };
    material.needsUpdate = true;
  }

  /** The outside of a cover: the groove along the hinge that every hard cover has. */
  function shadeCover(material, spine) {
    material.specular = new THREE.Color(0x3a3a3a);
    material.shininess = 22;
    material.onBeforeCompile = function (shader) {
      shader.uniforms.cbSpine = { value: spine };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 cbUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncbUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 cbUv;\nuniform float cbSpine;')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular * 0.35, vec3(0.055));')
        .replace('#include <dithering_fragment>', [
          '#include <dithering_fragment>',
          'float cbD = abs(cbUv.x - cbSpine);',
          'float cbG = (cbD - 0.040) / 0.0095;',
          'float cbL = (cbD - 0.0585) / 0.0085;',
          'gl_FragColor.rgb *= 1.0 - 0.34 * exp(-cbG * cbG) - 0.16 * exp(-cbD * 90.0);',
          'gl_FragColor.rgb += 0.13 * exp(-cbL * cbL);'
        ].join('\n'));
    };
    material.customProgramCacheKey = function () {
      return 'cb-cover';
    };
    material.needsUpdate = true;
  }

  // ---- Putting it on the viewer ------------------------------------------------------------------------------------

  var initStage = proto.initStage;
  proto.initStage = function () {
    initStage.call(this);
    this.cbReal = isReal(this);
    if (!this.cbReal) {
      return;
    }
    this.cbTop = this.isVertical();
    var stage = this.stage;
    // Warm key light from the top left, a weak cool one from the right and light all around: on a flat page they add up
    // to 1, so the magazine keeps its colours; a page in the air gets light and dark sides.
    stage.spotLight.color = new THREE.Color(1, 0.97, 0.92);
    stage.spotLight.intensity = 0.5;
    stage.ambientLight.color = new THREE.Color(0.57, 0.576, 0.589);
    stage.ambientLight.intensity = 1;
    var fill = new THREE.DirectionalLight(new THREE.Color(0.94, 0.97, 1), 0.16);
    fill.position.set(0.86, -0.12, 0.5);
    stage.add(fill);
    stage.ground.material.opacity = this.cbTop ? 0.18 : 0.3; // beside a calendar more of the table is in sight
    var light = stage.spotLight;
    if (light.castShadow) {
      light.shadow.mapSize.set(2048, 2048);
      light.shadow.radius = 5;
    }
    this.cbContact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softShadow(), transparent: true, opacity: 0.5, depthWrite: false }));
    this.cbContact.renderOrder = -1;
    this.cbPose = new THREE.Group();
    this.wrapper.add(this.cbPose);
    this.cbPose.add(this.bookWrapper, stage.ground, this.cbContact);
  };

  var initPages = proto.initPages;
  proto.initPages = function () {
    initPages.call(this);
    if (!this.cbReal) {
      return;
    }
    var viewer = this;
    var curl = Number((window.corporateBookWPGlobal || {}).flexibility) || 0;
    viewer.cbSoft = calm ? 0 : 30 + 4 * curl; // degrees of bend; more with a higher Curl Amount
    viewer.sheets.forEach(function (sheet) {
      sheet.element.geometry.dispose();
      sheet.element.geometry = paperGeometry();
      sheet.updateAngle = function () {
        bend(this);
      };
      shadePage(sheet.element.material[5], 0);
      shadePage(sheet.element.material[4], 1);
      var flip = sheet.flip;
      sheet.flip = function (from, to) {
        var sheet = this;
        var options = viewer.app.options;
        var usual = options.duration;
        var pulled = sheet.cbPulled || 0;
        cancelAnimationFrame(sheet.cbFrame); // a corner that is still moving
        var corner = sheet.cbCorner || 0;
        var rested = from < 8 || from > 172;
        sheet.cbTo = to;
        if (!(performance.now() - sheet.cbTaken < 1500)) { // not taken by hand: no two turns are quite the same
          sheet.cbHold = 0.62 + Math.random() * 0.4;
        }
        options.duration = usual * (sheet.cbPace || 0.94 + Math.random() * 0.14);
        flip.call(sheet, from, to);
        options.duration = usual;
        sheet.cbTaken = sheet.cbPace = 0;
        if (sheet.currentTween) {
          sheet.currentTween.easing(function (k) {
            sheet.cbPulled = pulled * (1 - k);
            if (corner) {
              sheet.cbCorner = corner * Math.max(0, 1 - 3 * k); // lifted by a resting mouse: it sinks as the page turns
            }
            // Taken up from rest: quick lift, then it falls and floats. Let go in the air: it just falls.
            return rested ? (k < 0.5 ? 0.5 * Math.pow(2 * k, 1.7) : 1 - 0.5 * Math.pow(2 * (1 - k), 2.1)) : 1 - Math.pow(1 - k, 2);
          });
        }
      };
    });
    [viewer.leftCover, viewer.rightCover].forEach(function (cover) {
      cover.updateAngle = function () {
        placeBoard(this);
      };
      cover.element.material[0].specular = new THREE.Color(0x777777);
      cover.element.material[0].shininess = 35;
    });
    shadeCover(viewer.leftCover.element.material[5], 0);
    shadeCover(viewer.rightCover.element.material[4], 1);
    [viewer.leftSheets, viewer.rightSheets].forEach(function (block) {
      block.element.geometry.dispose();
      block.element.geometry = blockGeometry();
      block.element.material[0].map = paperEdges();
      block.element.material[0].emissive = new THREE.Color(0x3d3a34); // paper glows a little: light also comes through it
      block.element.material[0].side = block.element.material[4].side = THREE.DoubleSide;
      block.element.material[0].needsUpdate = true;
      block.updateAngle = function () {
        placeBlock(this);
      };
    });
    viewer.cbDrop = function () { // the mouse let go outside the book, or the phone took the finger away
      if (viewer.cbHand && viewer.isDragging && viewer.app) {
        letGo(viewer);
      }
      viewer.cbHand = null;
    };
    viewer.parentElement[0].addEventListener('touchcancel', viewer.cbDrop);
    window.addEventListener('mouseup', viewer.cbDrop);
    // Room for the page edges, and a rim of the board that looks the same on all sides.
    var margin = function (size) {
      return {
        configurable: true,
        get: function () {
          return this.has3DCover && this.refSize ? size.call(this) : 0;
        },
        set: function () {}
      };
    };
    Object.defineProperties(viewer, {
      coverExtraWidth: margin(function () {
        return this.refSize * (this.cbTop ? 0.036 : 0.028) + this.availablePageWidth() * sunk(this, this.refSize * 0.05);
      }),
      coverExtraHeight: margin(function () {
        return this.refSize * (this.cbTop ? 0.028 : 0.036) + this.availablePageHeight() * sunk(this, this.refSize * 0.05);
      })
    });
  };

  var flipCover = proto.flipCover;
  proto.flipCover = function (sheet) {
    flipCover.call(this, sheet);
    if (!this.cbReal) {
      return;
    }
    var closed = sheet.pageNumber === 0 ? sheet.sheetAngle / 180 : 1 - sheet.sheetAngle / 180;
    if (this.isRTL) {
      closed = 1 - closed;
    }
    var open = 1 - smooth(0, 1, closed);
    var w = (sheet.sheetAngle > 90 ? this.rightSheetWidth : this.leftSheetWidth) + this.coverExtraWidth * open;
    var h = (sheet.sheetAngle > 90 ? this.rightSheetHeight : this.leftSheetHeight) + this.coverExtraHeight * open;
    var top = this.cbTop;
    [this.leftCover, this.rightCover].forEach(function (cover) {
      var at = cover.element.position.clone(); // the viewer has just placed the turning board on the outside of its sheet
      cover.width = w;
      cover.height = h;
      cover.updateAngle();
      if (top && at.x) {
        at.set(0, sheet.element.position.y - at.x, at.z);
      }
      cover.element.position.copy(at);
    });
  };

  var updateSheets = proto.updateSheets;
  proto.updateSheets = function (update) {
    if (!this.cbReal) {
      return updateSheets.call(this, update);
    }
    this.leftSheets.updateAngle();
    this.rightSheets.updateAngle();
  };

  /** Light, shade and position that change from picture to picture. */
  function compose(viewer) {
    var stage = viewer.stage;
    var left = viewer.leftCover;
    var right = viewer.rightCover;
    var size = sizeOf(viewer, Math.max(left.width, right.width, 1), Math.max(left.height, right.height, 1));
    var W = size.w;
    var H = size.h;
    var top = viewer.cbTop;
    // The shade under a page that is turning, or under the opening cover.
    var turning = null;
    viewer.sheets.forEach(function (sheet) {
      if ((sheet.isFlipping || viewer.dragSheet === sheet || sheet.cbCorner > 0.01) && sheet.element.visible && sheet.cbAt && (!turning || sheet.cbAt[1] + sheet.cbAt[3] > turning.cbAt[1] + turning.cbAt[3])) {
        turning = sheet;
      }
    });
    viewer.sheets.forEach(function (sheet) {
      var over = turning && sheet !== turning && !sheet.isFlipping;
      sheet.element.castShadow = !!turning && !over;
      sheet.element.receiveShadow = false;
      [5, 4].forEach(function (face) {
        var u = sheet.element.material[face].cbShade;
        u.cbDeep.value = viewer.hasSpiral || viewer.isBooklet ? 0.3 : sheet.isHard ? 0.55 : 1;
        if (viewer.hasSpiral && viewer.cbWire) {
          u.cbHoles.value.set(viewer.cbRings, W / H, viewer.cbWire / H, 0.21 / viewer.cbRings);
        }
        u.cbDark.value = over ? 0.44 * smooth(0, 0.16, (turning.cbAt[1] + turning.cbAt[3]) / 2) : 0;
        if (over) {
          u.cbAt.value.fromArray(turning.cbAt);
        }
      });
    });
    viewer.leftSheets.element.receiveShadow = viewer.rightSheets.element.receiveShadow = false;
    // The closed book lies turned a little and shows its thickness; it straightens as the cover opens.
    var front = 0; // 1: closed, lying on the right of the binding
    var back = 0; // 1: closed, lying on the left
    if (viewer.has3DCover) {
      front = left.sheetAngle / 180;
      back = 1 - right.sheetAngle / 180;
    } else if (!viewer.isBooklet) { // no boards: the first and the last sheet tell
      viewer.sheets.forEach(function (sheet) {
        if (sheet.pageNumber === (viewer.isRTL ? viewer.totalSheets - 1 : 0)) {
          front = sheet.sheetAngle / 180;
        }
        if (sheet.pageNumber === (viewer.isRTL ? 0 : viewer.totalSheets - 1)) {
          back = 1 - sheet.sheetAngle / 180;
        }
      });
    }
    var k = smooth(0, 1, Math.max(front, back));
    var way = front >= back ? 1 : -1;
    if (k !== viewer.cbClosed && (Math.abs(k - (viewer.cbClosed || 0)) > 0.02 || k === 0 || k === 1)) {
      viewer.cbClosed = k;
      viewer.sheets.concat(viewer.leftSheets, viewer.rightSheets).forEach(function (sheet) {
        if (sheet.element.visible) {
          sheet.updateAngle();
        }
      });
    }
    var look = viewer.cbLook || { x: 0, y: 0 };
    var free = viewer.app.zoomValue === 1 ? k * (viewer.has3DCover ? 1 : 0.6) : 0;
    var pose = viewer.cbPose;
    var middle = top ? new THREE.Vector3(0, -way * W / 2, 0) : new THREE.Vector3(way * W / 2, 0, 0);
    pose.rotation.set(-(0.23 + look.y * 0.07) * free, ((top ? -0.2 : -0.31 * way) + look.x * 0.1) * free, 0.03 * way * free);
    pose.scale.setScalar(1 - 0.09 * free);
    pose.position.copy(middle).sub(middle.clone().multiplyScalar(pose.scale.x).applyEuler(pose.rotation));
    // Closed, the boards stand a little over the pages.
    var inset = 1 - 0.007 * (viewer.has3DCover ? k : 0);
    viewer.sheets.concat(viewer.leftSheets, viewer.rightSheets).forEach(function (sheet) {
      sheet.element.scale.set(inset, inset, 1);
    });
    // Contact shadow: as far as the boards reach on both sides of the binding at this moment.
    if (viewer.cbContact) {
      var a0 = -Math.max(Math.cos(left.sheetAngle * DEG), 0) * W;
      var a1 = Math.max(-Math.cos(right.sheetAngle * DEG), 0) * W;
      if (!viewer.has3DCover) {
        a0 = viewer.isClosedPage() && viewer.isFirstPage() ? 0 : -W;
        a1 = viewer.isClosedPage() && viewer.isLastPage() ? 0 : W;
      }
      var x0 = top ? -H / 2 : a0;
      var x1 = top ? H / 2 : a1;
      var y0 = top ? -a1 : -H / 2;
      var y1 = top ? -a0 : H / 2;
      // The picture fades to nothing at its border. That border must stay inside the drawing area, or it shows as a line.
      var area = stage.renderer.domElement;
      var at = viewer.wrapper.position;
      var eye = viewer.camera.position;
      var wide = clamp(area.clientWidth / 2 + Math.min(at.x - eye.x + x0, eye.x - at.x - x1), 8, W * 0.34);
      var high = clamp(area.clientHeight / 2 + Math.min(at.y - eye.y + y0, eye.y - at.y - y1), 8, W * 0.34);
      viewer.cbContact.scale.set(Math.max(x1 - x0, 1) + 2 * wide, Math.max(y1 - y0, 1) + 2 * high, 1);
      viewer.cbContact.position.set((x0 + x1) / 2, (y0 + y1) / 2, stage.ground.position.z + 0.6);
    }
    // Shadow camera close around the book: four times sharper than one for the whole table.
    var light = stage.spotLight;
    if (light.castShadow) {
      var cam = light.shadow.camera;
      var reach = Math.sqrt(W * W + H * H / 4) * 1.12;
      if (Math.abs(cam.right - reach) > 1) {
        var far = light.position.length();
        cam.left = cam.bottom = -reach;
        cam.right = cam.top = reach;
        cam.near = Math.max(1, far - reach * 1.3);
        cam.far = far + reach * 1.3;
        light.shadow.bias = -3 / (cam.far - cam.near);
        cam.updateProjectionMatrix();
      }
    }
  }

  var render = proto.render;
  proto.render = function () {
    if (this.cbReal && this.sheets && this.sheets.length) {
      var viewer = this;
      var look = viewer.cbLook;
      var aim = viewer.cbAim;
      var more = pull(viewer);
      if (aim && viewer.isClosedPage()) {
        look.x += (aim.x - look.x) * 0.1;
        look.y += (aim.y - look.y) * 0.1;
        more = more || Math.abs(aim.x - look.x) + Math.abs(aim.y - look.y) > 0.01;
      }
      if (more) {
        setTimeout(function () {
          if (viewer.app) {
            viewer.app.renderRequestStatus = 'pending'; // draw again, until it has settled
          }
        }, 0);
      }
      compose(viewer);
    }
    render.call(this);
  };

  // ---- The hand ----------------------------------------------------------------------------------------------------

  /** Where the pointer is: from the binding, in the direction in which pages turn. */
  function reach(viewer, event) {
    var point = viewer.eventToPoint(event);
    return viewer.cbTop ? point.y - viewer.seamPositionY : point.x - viewer.seamPositionX;
  }

  /** Moves the page so that the spot you hold stays under the pointer, with a little weight. True while it still moves. */
  function pull(viewer) {
    var hand = viewer.cbHand;
    if (!hand || !viewer.isDragging || viewer.dragSheet !== hand.sheet) {
      return false;
    }
    var sheet = hand.sheet;
    var now = performance.now();
    var soon = 1 - Math.exp(-Math.min(now - hand.drawn, 100) / 40);
    hand.drawn = now;
    // The spot as it is seen: what is nearer looks larger.
    var p = sheet.element.geometry.attributes.position.array;
    var i = (hand.row * (COLS + 1) + hand.col) * 3;
    var eye = viewer.camera.position;
    var off = viewer.cbTop ? eye.y - viewer.wrapper.position.y : viewer.wrapper.position.x - eye.x;
    var near = eye.z / Math.max(eye.z - p[i + 2] - sheet.element.position.z + viewer.midPosition, 1);
    var seen = (off + p[i] - Math.cos(sheet.sheetAngle * DEG) * (viewer.pageOffset || 0)) * near - off;
    var turn = clamp((hand.x + hand.shift - seen) / (hand.col / COLS * hand.w * Math.max(Math.sin(sheet.sheetAngle * DEG), 0.35)) / DEG, -50, 50);
    sheet.sheetAngle = clamp(sheet.sheetAngle + turn * soon, 1, 179);
    sheet.curveAngle = sheet.sheetAngle;
    sheet.cbPulled = Math.min(1, (sheet.cbPulled || 0) + soon * 0.6);
    sheet.element.position.z = Math.max(sheet.sheetAngle < 90 ? sheet.leftPos : sheet.rightPos, viewer.midPosition) + viewer.sheetDepth;
    if (sheet.isCover) {
      viewer.flipCover(sheet);
    }
    sheet.updateAngle();
    return Math.abs(turn) > 0.15;
  }

  function letGo(viewer) {
    var hand = viewer.cbHand;
    var sheet = hand.sheet;
    var app = viewer.app;
    var fromRight = sheet.cbTo < 90;
    var angle = sheet.sheetAngle;
    var speed = performance.now() - hand.time > 90 ? 0 : hand.speed; // held still first: no swing
    var over = fromRight ? speed < -0.5 || (angle < 110 && speed < 0.5) : speed > 0.5 || (angle > 70 && speed > -0.5);
    var page = app.currentPageNumber;
    sheet.cbTaken = performance.now();
    sheet.cbPace = clamp(1.2 - Math.abs(speed) * 0.2, 0.5, 1.2);
    viewer.cbHand = viewer.dragSheet = viewer.drag = viewer.startPoint = null;
    viewer.isDragging = viewer.canSwipe = false;
    if (over) {
      app[fromRight ? 'openRight' : 'openLeft']();
    }
    if (app.currentPageNumber === page) { // back to where it lay
      sheet.cbHold = -sheet.cbHold;
      sheet.isFlipping = true;
      if (sheet.isCover) {
        viewer[(sheet.pageNumber === 0) !== !!viewer.isRTL ? 'leftCover' : 'rightCover'].isFlipping = true;
      }
      sheet.flip(angle, fromRight ? 180 : 0);
    }
    viewer.requestRefresh();
    viewer.updatePendingStatusClass();
    app.renderRequestStatus = 'pending';
  }

  // In right-to-left books the higher page number lies on the left: the viewer took the wrong sheet there.
  var eventToPoint = proto.eventToPoint;
  proto.eventToPoint = function (event) {
    var point = eventToPoint.call(this, event);
    if (this.isRTL) {
      var page = this.getPageByNumber(this.getBasePage() + (point.isLeftSheet ? 1 : 0));
      point.sheet = page && page.sheet;
    }
    return point;
  };

  /** The sheet under the pointer. Page 1 and the last page show on the boards: there it is the sheet glued to the board. */
  function under(viewer, event) {
    var sheet = viewer.eventToPoint(event).sheet;
    if (sheet && (sheet === viewer.leftCover || sheet === viewer.rightCover)) {
      sheet = viewer.sheets.filter(function (s) {
        return s.isCover && (s.pageNumber === 0) === viewer.isFirstPage();
      })[0];
    }
    return sheet;
  }

  var mouseDown = proto.mouseDown;
  proto.mouseDown = function (event) {
    if (this.cbHand && this.isDragging) {
      letGo(this); // the last touch ended without a word
    }
    this.cbHand = null;
    mouseDown.call(this, event);
    var touch = !!event.touches;
    if (!this.cbReal || this.isBooklet || this.app.zoomValue !== 1 || (touch ? event.touches.length !== 1 : event.button !== 0)) {
      return;
    }
    var sheet = under(this, event);
    if (!sheet || !sheet.width || sheet.isFlipping) {
      return;
    }
    var e = touch ? event.touches[0] : event;
    var box = this.parentElement[0].getBoundingClientRect();
    var pad = this.app.dimensions.padding;
    var size = sizeOf(this, sheet.width, sheet.height);
    var along = this.cbTop ? box.left + pad.left + (box.width - pad.left - pad.right) / 2 - e.clientX : e.clientY - box.top - pad.top - this.availablePageHeight() / 2;
    var hold = along * 2 / size.h;
    var x = reach(this, event);
    if (Math.abs(hold) > 1.1 || Math.abs(x) > size.w * 1.1) {
      return; // beside the book
    }
    hold = clamp(hold, -1, 1);
    var col = clamp(Math.round(Math.abs(x) / size.w * COLS), COLS / 2, COLS);
    sheet.cbTo = sheet.sheetAngle > 90 ? 0 : 180;
    sheet.cbHold = hold * 1.25; // the corner you take leads
    sheet.cbTaken = performance.now();
    this.cbHand = {
      sheet: sheet,
      from: x,
      x: x,
      aside: this.cbTop ? e.clientX : e.clientY,
      shift: (sheet.cbTo ? -1 : 1) * col / COLS * size.w - x, // held near the binding, the page moves as if held at its middle
      w: size.w,
      col: col,
      row: Math.round((hold + 1) / 2 * ROWS),
      speed: 0,
      time: performance.now(),
      drawn: performance.now()
    };
  };

  var mouseMove = proto.mouseMove;
  proto.mouseMove = function (event) {
    var hand = this.cbHand;
    var touch = !!event.touches;
    if (hand && touch && event.touches.length > 1) { // two fingers: zoom
      if (this.isDragging) {
        letGo(this);
      }
      hand = this.cbHand = null;
    }
    if (this.cbReal && !touch && event.buttons === 0) { // let go where the book could not see it
      if (hand && this.isDragging) {
        letGo(this);
      }
      hand = this.cbHand = null;
      this.canSwipe = false;
    }
    if (hand) {
      var x = reach(this, event);
      var e = touch ? event.touches[0] : event;
      var moved = x - hand.from;
      if (!this.isDragging && Math.abs(moved) > (touch ? 8 : 3)) {
        if (hand.sheet.sheetAngle !== 180 - hand.sheet.cbTo) {
          hand = this.cbHand = null; // it has started to turn by itself
        } else if (moved > 0 === hand.sheet.cbTo > 90 && Math.abs(moved) > Math.abs((this.cbTop ? e.clientX : e.clientY) - hand.aside)) {
          this.isDragging = true;
          this.dragSheet = hand.sheet;
          this.canSwipe = false;
          this.updatePendingStatusClass(true);
          if (this.app.autoPlay) {
            this.app.setAutoPlay(false); // the reader takes over; the play button starts it again
          }
        } else if (touch) {
          hand = this.cbHand = null; // scrolling the web page, or a swipe the other way
        }
      }
      if (hand && this.isDragging) {
        var now = performance.now();
        var rate = (x - hand.x) / hand.w / Math.max(now - hand.time, 4) * 1000; // page widths per second
        hand.speed = hand.speed * 0.6 + rate * 0.4;
        hand.time = now;
        hand.x = x;
        if (touch && event.cancelable) {
          event.preventDefault();
        }
      }
    }
    mouseMove.call(this, event);
    // The closed book turns a little toward the mouse, like something you hold.
    if (this.cbReal && !calm && !touch && this.isClosedPage()) {
      var box = this.parentElement[0].getBoundingClientRect();
      this.cbLook = this.cbLook || { x: 0, y: 0 };
      this.cbAim = { x: clamp((event.clientX - box.left) / box.width * 2 - 1, -1, 1), y: clamp((event.clientY - box.top) / box.height * 2 - 1, -1, 1) };
    }
  };

  var mouseUp = proto.mouseUp;
  proto.mouseUp = function (event) {
    if (this.cbHand && this.isDragging) {
      letGo(this);
      return;
    }
    if (this.cbHand && this.startPoint && !event.touches) {
      var point = this.eventToPoint(event);
      if (Math.abs(point.x - this.startPoint.x) + Math.abs(point.y - this.startPoint.y) < 6) {
        this.startPoint = point; // a hand is never quite still: this is a click
      }
    }
    this.cbHand = null;
    mouseUp.call(this, event);
  };

  var dispose = proto.dispose;
  proto.dispose = function () {
    window.removeEventListener('mouseup', this.cbDrop);
    this.cbHand = null;
    dispose.call(this);
  };

  // While a page is in the hand, nothing else may put it down.
  var refresh = proto.refresh;
  proto.refresh = function () {
    if (!(this.cbHand && this.isDragging)) {
      refresh.call(this);
    }
  };

  var playSound = proto.playSound;
  proto.playSound = function () {
    playSound.apply(this, arguments);
    if (this.soundFile && this.cbReal) {
      this.soundFile.playbackRate = 0.9 + Math.random() * 0.22; // no two turns sound quite the same
    }
  };
})();
