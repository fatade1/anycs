/**
 * NCSYF Hero Nigeria Network Map — Line-Traced Converging Glow Animation
 *
 * Traces all 302 network lines and 124 nodes from images/nigeria_network_visual.png
 * in its exact 1024x1024 coordinate space so all lines glow constantly and
 * multiple glowing golden dots slowly travel along the network edges from all
 * outer regions of Nigeria inward toward Abuja (node 21).
 */
(function initHeroNigeriaMapAnimation() {
  'use strict';

  var SIZE = 1024;
  var ABUJA_INDEX = 21;

  // Exact node coordinates [x, y] extracted from images/nigeria_network_visual.png (1024x1024)
  var NODES = [
    [424.9, 240.6], [183.6, 548.5], [176.4, 289.6], [278.5, 224.8], [847.2, 458.5],
    [593.8, 281.3], [396.4, 454.7], [329.3, 629.8], [149.3, 725.9], [920.7, 312.1],
    [518.4, 400.3], [784.4, 688.4], [404.8, 799.0], [159.6, 461.5], [743.9, 569.5],
    [613.3, 381.9], [272.0, 718.4], [340.9, 278.8], [144.9, 361.2], [666.5, 563.3],
    [899.1, 224.9], [480.2, 525.5], [674.9, 232.6], [320.7, 471.5], [406.5, 527.9],
    [863.5, 310.7], [402.6, 374.9], [745.8, 413.5], [603.0, 490.5], [266.2, 540.3],
    [508.0, 703.5], [783.0, 282.8], [664.0, 316.1], [482.7, 624.0], [408.4, 644.4],
    [702.1, 713.5], [176.6, 646.8], [590.4, 650.0], [349.1, 728.1], [325.2, 777.5],
    [682.2, 420.1], [516.2, 438.5], [837.9, 570.8], [501.7, 843.7], [323.1, 385.3],
    [350.4, 525.7], [407.6, 728.7], [555.3, 785.0], [240.3, 310.2], [335.0, 874.0],
    [848.6, 367.4], [736.5, 480.8], [93.9, 660.1],  [111.6, 328.6], [932.1, 413.8],
    [254.1, 438.8], [843.5, 218.7], [44.2, 604.4],  [265.7, 400.0], [733.7, 609.5],
    [810.8, 627.2], [424.8, 882.0], [356.2, 186.5], [787.0, 226.9], [71.2, 523.8],
    [696.1, 500.6], [677.3, 634.2], [105.9, 291.1], [227.9, 611.4], [644.0, 703.9],
    [44.9, 732.0],  [266.5, 842.2], [441.8, 313.8], [621.2, 201.1], [976.5, 236.1],
    [517.2, 249.8], [1003.0, 312.5],[131.6, 385.8], [569.3, 559.7], [97.7, 708.5],
    [360.6, 129.8], [46.2, 668.2],  [740.9, 165.1], [677.2, 171.5], [482.6, 175.2],
    [84.9, 489.5],  [264.2, 132.9], [152.5, 207.3], [566.3, 721.5], [106.8, 738.0],
    [363.7, 897.2], [484.8, 298.5], [481.5, 884.8], [468.5, 768.2], [327.3, 138.2],
    [550.6, 209.4], [183.1, 744.7], [849.7, 157.5], [386.9, 168.3], [908.8, 469.0],
    [900.0, 127.3], [431.6, 189.7], [231.3, 789.2], [804.9, 185.8], [963.3, 167.9],
    [163.0, 758.0], [187.5, 150.3], [122.7, 434.6], [529.4, 851.0], [304.1, 890.4],
    [116.8, 259.8], [749.6, 737.7], [592.9, 749.5], [1010.5, 282.6],[973.4, 359.8],
    [880.5, 515.4], [725.1, 726.0], [50.9, 545.1],  [48.3, 584.1],  [958.1, 393.1],
    [166.7, 540.9], [154.8, 440.5], [988.7, 255.0], [408.0, 884.0]
  ];

  // Exact undirected edges [nodeA, nodeB] matching images/nigeria_network_visual.png
  var EDGES = [
    [0, 17], [0, 62], [0, 72], [0, 75], [0, 84], [0, 91], [0, 98], [0, 101],
    [1, 13], [1, 29], [1, 36], [1, 52], [1, 55], [1, 57], [1, 68], [2, 3],
    [2, 18], [2, 48], [2, 53], [2, 67], [2, 87], [2, 110], [3, 17], [3, 48],
    [3, 62], [3, 86], [3, 87], [3, 94], [3, 106], [4, 27], [4, 42], [4, 50],
    [4, 51], [4, 54], [4, 99], [4, 115], [5, 10], [5, 15], [5, 22], [5, 32],
    [5, 73], [5, 75], [5, 91], [5, 95], [6, 21], [6, 23], [6, 24], [6, 26],
    [6, 41], [6, 44], [6, 45], [7, 16], [7, 24], [7, 29], [7, 34], [7, 38],
    [7, 45], [7, 68], [8, 36], [8, 52], [8, 79], [8, 89], [8, 96], [8, 105],
    [9, 20], [9, 25], [9, 50], [9, 54], [9, 74], [9, 76], [9, 114], [10, 15],
    [10, 26], [10, 41], [10, 72], [10, 91], [11, 35], [11, 59], [11, 60], [11, 111],
    [11, 116], [12, 38], [12, 39], [12, 43], [12, 46], [12, 49], [12, 61], [12, 93],
    [13, 55], [13, 85], [13, 107], [13, 121], [14, 19], [14, 42], [14, 51], [14, 59],
    [14, 60], [14, 65], [15, 28], [15, 32], [15, 40], [15, 41], [16, 36], [16, 38],
    [16, 39], [16, 68], [16, 96], [16, 102], [17, 26], [17, 44], [17, 48], [17, 62],
    [17, 72], [18, 48], [18, 53], [18, 55], [18, 58], [18, 77], [18, 121], [19, 28],
    [19, 37], [19, 59], [19, 65], [19, 66], [19, 78], [20, 25], [20, 56], [20, 74],
    [20, 97], [20, 100], [20, 104], [21, 24], [21, 28], [21, 33], [21, 41], [21, 78],
    [22, 31], [22, 32], [22, 63], [22, 73], [22, 82], [22, 83], [23, 29], [23, 44],
    [23, 45], [23, 55], [23, 58], [24, 33], [24, 34], [24, 45], [25, 31], [25, 50],
    [25, 56], [26, 41], [26, 44], [26, 72], [27, 31], [27, 32], [27, 40], [27, 50],
    [27, 51], [28, 40], [28, 41], [28, 65], [28, 78], [29, 45], [29, 55], [29, 68],
    [30, 33], [30, 34], [30, 37], [30, 46], [30, 47], [30, 88], [30, 93], [31, 32],
    [31, 50], [31, 56], [31, 63], [32, 40], [33, 34], [33, 37], [33, 78], [34, 38],
    [34, 46], [35, 59], [35, 66], [35, 69], [35, 116], [36, 52], [36, 68], [36, 96],
    [37, 66], [37, 69], [37, 78], [37, 88], [38, 39], [38, 46], [39, 49], [39, 71],
    [39, 102], [40, 51], [40, 65], [42, 51], [42, 60], [42, 115], [43, 47], [43, 61],
    [43, 92], [43, 93], [43, 108], [44, 48], [44, 58], [46, 93], [47, 88], [47, 93],
    [47, 108], [47, 112], [48, 58], [49, 71], [49, 90], [49, 109], [49, 123], [50, 54],
    [51, 65], [52, 57], [52, 79], [52, 81], [53, 67], [53, 77], [54, 99], [54, 119],
    [55, 58], [56, 63], [56, 97], [56, 103], [57, 81], [57, 118], [59, 60], [59, 66],
    [61, 92], [62, 80], [62, 94], [62, 98], [63, 82], [63, 103], [64, 85], [64, 117],
    [64, 118], [64, 120], [66, 69], [67, 110], [69, 88], [69, 112], [70, 79], [70, 81],
    [70, 89], [71, 102], [71, 109], [72, 91], [73, 83], [73, 95], [74, 104], [74, 122],
    [75, 84], [75, 91], [75, 95], [76, 113], [76, 114], [76, 122], [77, 107], [77, 121],
    [79, 81], [79, 89], [80, 94], [80, 98], [82, 83], [82, 103], [84, 95], [84, 101],
    [85, 107], [85, 120], [86, 94], [86, 106], [87, 106], [87, 110], [88, 112], [89, 105],
    [90, 109], [90, 123], [92, 108], [96, 102], [96, 105], [97, 100], [97, 103], [98, 101],
    [99, 115], [100, 104], [111, 116], [113, 122], [114, 119], [117, 118]
  ];

  function buildGraph() {
    var count = NODES.length;
    var adj = new Array(count);
    var i;
    for (i = 0; i < count; i++) {
      adj[i] = [];
    }

    for (i = 0; i < EDGES.length; i++) {
      var u = EDGES[i][0];
      var v = EDGES[i][1];
      var dx = NODES[u][0] - NODES[v][0];
      var dy = NODES[u][1] - NODES[v][1];
      var len = Math.sqrt(dx * dx + dy * dy);
      adj[u].push({ to: v, len: len });
      adj[v].push({ to: u, len: len });
    }

    // Dijkstra shortest path distance from Abuja to every node
    var distToAbuja = new Array(count);
    var visited = new Array(count);
    for (i = 0; i < count; i++) {
      distToAbuja[i] = Infinity;
      visited[i] = false;
    }
    distToAbuja[ABUJA_INDEX] = 0;

    for (var step = 0; step < count; step++) {
      var best = -1;
      var bestDist = Infinity;
      for (i = 0; i < count; i++) {
        if (!visited[i] && distToAbuja[i] < bestDist) {
          bestDist = distToAbuja[i];
          best = i;
        }
      }
      if (best === -1 || bestDist === Infinity) break;
      visited[best] = true;

      var nbrs = adj[best];
      for (var j = 0; j < nbrs.length; j++) {
        var next = nbrs[j].to;
        var alt = bestDist + nbrs[j].len;
        if (alt < distToAbuja[next]) {
          distToAbuja[next] = alt;
        }
      }
    }

    // Strictly inward neighbors for each non-Abuja node + directed outer->inner edge list
    var inwardNeighbors = new Array(count);
    var maxDist = 0;
    for (i = 0; i < count; i++) {
      if (distToAbuja[i] < Infinity && distToAbuja[i] > maxDist) {
        maxDist = distToAbuja[i];
      }
      inwardNeighbors[i] = [];
      if (i === ABUJA_INDEX) continue;
      for (var k = 0; k < adj[i].length; k++) {
        var cand = adj[i][k].to;
        if (distToAbuja[cand] < distToAbuja[i] - 0.1) {
          inwardNeighbors[i].push(cand);
        }
      }
      inwardNeighbors[i].sort(function (a, b) {
        return distToAbuja[a] - distToAbuja[b];
      });
    }

    // Build oriented edges (outer -> inner) for slow ambient shimmer along every line
    var orientedEdges = [];
    for (i = 0; i < EDGES.length; i++) {
      var ea = EDGES[i][0];
      var eb = EDGES[i][1];
      var fromIdx = distToAbuja[ea] >= distToAbuja[eb] ? ea : eb;
      var toIdx = fromIdx === ea ? eb : ea;
      orientedEdges.push({
        ax: NODES[fromIdx][0],
        ay: NODES[fromIdx][1],
        bx: NODES[toIdx][0],
        by: NODES[toIdx][1],
        phase: (i * 0.61803398875) % 1
      });
    }

    // Partition outer boundary/perimeter nodes into 8 compass sectors around Abuja
    var ax = NODES[ABUJA_INDEX][0];
    var ay = NODES[ABUJA_INDEX][1];
    var sectors = [[], [], [], [], [], [], [], []];
    var outerNodes = [];

    for (i = 0; i < count; i++) {
      if (i === ABUJA_INDEX || inwardNeighbors[i].length === 0) continue;
      var isLocalPeak = true;
      for (var n = 0; n < adj[i].length; n++) {
        if (distToAbuja[adj[i][n].to] > distToAbuja[i] + 6) {
          isLocalPeak = false;
          break;
        }
      }
      if (distToAbuja[i] >= maxDist * 0.56 || isLocalPeak) {
        outerNodes.push(i);
        var angle = Math.atan2(NODES[i][1] - ay, NODES[i][0] - ax);
        var sec = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * 8) % 8;
        sectors[sec].push(i);
      }
    }

    return {
      adj: adj,
      distToAbuja: distToAbuja,
      inwardNeighbors: inwardNeighbors,
      orientedEdges: orientedEdges,
      sectors: sectors,
      outerNodes: outerNodes
    };
  }

  function createEngine(canvas) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return null;

    var graph = buildGraph();
    var nodeEnergy = new Float32Array(NODES.length);
    var arrivalRipples = [];
    var abujaPulse = 0;
    var elapsed = 0;

    function pickStartNode(sectorIdx) {
      var bucket = graph.sectors[sectorIdx];
      if (bucket && bucket.length > 0) {
        return bucket[Math.floor(Math.random() * bucket.length)];
      }
      return graph.outerNodes[Math.floor(Math.random() * graph.outerNodes.length)] || 0;
    }

    function generateRouteFrom(startNode) {
      var path = [startNode];
      var current = startNode;
      var guard = 0;

      while (current !== ABUJA_INDEX && guard < 40) {
        guard++;
        var choices = graph.inwardNeighbors[current];
        if (!choices || choices.length === 0) break;

        var picked = choices[0];
        if (choices.length > 1) {
          var r = Math.random();
          if (r < 0.62) {
            picked = choices[0];
          } else if (r < 0.9 || choices.length === 2) {
            picked = choices[1];
          } else {
            picked = choices[2];
          }
        }
        path.push(picked);
        current = picked;
      }

      var cumLen = [0];
      var totalLen = 0;
      for (var i = 1; i < path.length; i++) {
        var p0 = NODES[path[i - 1]];
        var p1 = NODES[path[i]];
        var dx = p1[0] - p0[0];
        var dy = p1[1] - p0[1];
        totalLen += Math.sqrt(dx * dx + dy * dy);
        cumLen.push(totalLen);
      }

      return {
        path: path,
        cumLen: cumLen,
        totalLen: totalLen
      };
    }

    function sampleRoutePoint(route, dist) {
      var path = route.path;
      var cumLen = route.cumLen;
      var totalLen = route.totalLen;

      if (dist <= 0) {
        return { x: NODES[path[0]][0], y: NODES[path[0]][1], segIdx: 0 };
      }
      if (dist >= totalLen) {
        var last = path[path.length - 1];
        return { x: NODES[last][0], y: NODES[last][1], segIdx: path.length - 1 };
      }

      var i = 0;
      while (i < cumLen.length - 2 && cumLen[i + 1] < dist) {
        i++;
      }
      var segStart = cumLen[i];
      var segEnd = cumLen[i + 1];
      var span = segEnd - segStart || 1;
      var t = (dist - segStart) / span;
      var a = NODES[path[i]];
      var b = NODES[path[i + 1]];

      return {
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        segIdx: i
      };
    }

    function spawnParticle(sectorIdx, prewarm) {
      var start = pickStartNode(sectorIdx);
      var route = generateRouteFrom(start);
      var speed = 48 + Math.random() * 20; // Slow, calm 48-68 px/sec
      var tailLen = 84 + Math.random() * 34;
      var distance = prewarm ? Math.random() * route.totalLen : 0;

      return {
        sector: sectorIdx,
        route: route,
        distance: distance,
        speed: speed,
        tailLen: tailLen,
        lastSegIdx: 0,
        radius: 2.3 + Math.random() * 0.9
      };
    }

    // 32 particles evenly balanced across all 8 compass sectors (4 per sector)
    var particles = [];
    for (var s = 0; s < 8; s++) {
      for (var c = 0; c < 4; c++) {
        particles.push(spawnParticle(s, true));
      }
    }

    function update(dt) {
      elapsed += dt;

      // Decay node shimmer energy
      for (var i = 0; i < nodeEnergy.length; i++) {
        if (nodeEnergy[i] > 0) {
          nodeEnergy[i] = Math.max(0, nodeEnergy[i] - dt * 1.15);
        }
      }

      // Decay Abuja convergence pulse
      if (abujaPulse > 0) {
        abujaPulse = Math.max(0, abujaPulse - dt * 0.95);
      }

      // Advance arrival ripples centered strictly on Abuja
      for (var r = arrivalRipples.length - 1; r >= 0; r--) {
        arrivalRipples[r].age += dt;
        if (arrivalRipples[r].age >= arrivalRipples[r].life) {
          arrivalRipples.splice(r, 1);
        }
      }

      // Advance each dot slowly along its polyline route toward Abuja
      for (var pIdx = 0; pIdx < particles.length; pIdx++) {
        var p = particles[pIdx];
        var prevDist = p.distance;
        p.distance += p.speed * dt;

        // Trigger soft shimmer at any node vertex crossed during this frame
        var cum = p.route.cumLen;
        while (p.lastSegIdx + 1 < cum.length && cum[p.lastSegIdx + 1] <= p.distance && cum[p.lastSegIdx + 1] > prevDist) {
          var crossedNode = p.route.path[p.lastSegIdx + 1];
          nodeEnergy[crossedNode] = Math.min(1, nodeEnergy[crossedNode] + 0.65);
          p.lastSegIdx++;
        }

        // Arrived at Abuja hub: emit gentle hub bloom and respawn from outer region
        if (p.distance >= p.route.totalLen) {
          abujaPulse = Math.min(1, abujaPulse + 0.38);
          nodeEnergy[ABUJA_INDEX] = 1;
          if (arrivalRipples.length < 4) {
            arrivalRipples.push({ age: 0, life: 1.35 });
          }
          var nextSector = (p.sector + (Math.random() < 0.25 ? 1 : 0)) % 8;
          particles[pIdx] = spawnParticle(nextSector, false);
        }
      }
    }

    function drawStaticBaseGlow(timeSec) {
      var breathe = 0.14 + 0.055 * (0.5 + 0.5 * Math.sin(timeSec * 1.05));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Constant soft ambient glow over all 302 network lines
      ctx.beginPath();
      for (var i = 0; i < EDGES.length; i++) {
        var a = NODES[EDGES[i][0]];
        var b = NODES[EDGES[i][1]];
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
      }
      ctx.strokeStyle = 'rgba(245, 214, 118, ' + breathe.toFixed(3) + ')';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Subtle slow directional shimmer gliding outer->inner along every edge
      if (timeSec > 0) {
        var edges = graph.orientedEdges;
        ctx.lineWidth = 2.0;
        for (var e = 0; e < edges.length; e++) {
          var edge = edges[e];
          var prog = (timeSec * 0.14 + edge.phase) % 1;
          var x0 = edge.ax + (edge.bx - edge.ax) * Math.max(0, prog - 0.22);
          var y0 = edge.ay + (edge.by - edge.ay) * Math.max(0, prog - 0.22);
          var x1 = edge.ax + (edge.bx - edge.ax) * Math.min(1, prog + 0.14);
          var y1 = edge.ay + (edge.by - edge.ay) * Math.min(1, prog + 0.14);
          var alpha = 0.16 * Math.sin(Math.PI * prog);
          if (alpha > 0.01) {
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = 'rgba(255, 232, 152, ' + alpha.toFixed(3) + ')';
            ctx.stroke();
          }
        }
      }
    }

    function drawParticle(p) {
      var route = p.route;
      if (route.totalLen <= 0) return;

      // Smoothly fade in near outer origin & smoothly merge into Abuja hub
      var fadeIn = Math.min(1, p.distance / 46);
      var fadeOut = Math.min(1, Math.max(0, (route.totalLen - p.distance) / 28));
      var masterAlpha = Math.max(fadeIn * fadeOut, p.distance < 46 ? fadeIn : 0);
      if (route.totalLen - p.distance < 28) {
        masterAlpha = Math.max(0.05, fadeOut);
      }
      if (masterAlpha <= 0.02) return;

      // Trace luminous tail strictly along the polyline segments
      var tailStart = Math.max(0, p.distance - p.tailLen);
      var span = p.distance - tailStart;
      var steps = 14;
      var prevPt = sampleRoutePoint(route, tailStart);

      ctx.lineCap = 'round';
      for (var s = 1; s <= steps; s++) {
        var frac = s / steps;
        var sampleDist = tailStart + span * frac;
        var curPt = sampleRoutePoint(route, sampleDist);
        var segAlpha = Math.pow(frac, 1.85) * masterAlpha;

        // Soft outer golden trail glow
        ctx.beginPath();
        ctx.moveTo(prevPt.x, prevPt.y);
        ctx.lineTo(curPt.x, curPt.y);
        ctx.strokeStyle = 'rgba(240, 200, 95, ' + (segAlpha * 0.42).toFixed(3) + ')';
        ctx.lineWidth = 4.5 + frac * 2.2;
        ctx.stroke();

        // Crisp inner golden-white traced filament
        ctx.beginPath();
        ctx.moveTo(prevPt.x, prevPt.y);
        ctx.lineTo(curPt.x, curPt.y);
        ctx.strokeStyle = 'rgba(255, 245, 200, ' + (segAlpha * 0.78).toFixed(3) + ')';
        ctx.lineWidth = 1.4 + frac * 1.1;
        ctx.stroke();

        prevPt = curPt;
      }

      // Draw glowing dot head at exact line position
      var hx = prevPt.x;
      var hy = prevPt.y;
      var outerR = p.radius * 5.2;
      var grad = ctx.createRadialGradient(hx, hy, 0, hx, hy, outerR);
      grad.addColorStop(0, 'rgba(255, 252, 232, ' + (0.95 * masterAlpha).toFixed(3) + ')');
      grad.addColorStop(0.26, 'rgba(255, 224, 125, ' + (0.72 * masterAlpha).toFixed(3) + ')');
      grad.addColorStop(0.6, 'rgba(220, 178, 72, ' + (0.24 * masterAlpha).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(200, 166, 75, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hx, hy, outerR, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawNodesAndAbujaHub(isStaticOnly) {
      var i;
      // Active node shimmers when dots pass through
      if (!isStaticOnly) {
        for (i = 0; i < NODES.length; i++) {
          if (i === ABUJA_INDEX) continue;
          var e = nodeEnergy[i];
          if (e > 0.03) {
            var nx = NODES[i][0];
            var ny = NODES[i][1];
            var nr = 12 + e * 6;
            var ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
            ng.addColorStop(0, 'rgba(255, 246, 205, ' + (0.55 * e).toFixed(3) + ')');
            ng.addColorStop(0.45, 'rgba(233, 206, 116, ' + (0.26 * e).toFixed(3) + ')');
            ng.addColorStop(1, 'rgba(200, 166, 75, 0)');
            ctx.fillStyle = ng;
            ctx.beginPath();
            ctx.arc(nx, ny, nr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Abuja central convergence hub glow (node 21)
      var ax = NODES[ABUJA_INDEX][0];
      var ay = NODES[ABUJA_INDEX][1];
      var hubScale = 1 + abujaPulse * 0.28;
      var hubR = 28 * hubScale;
      var hubGrad = ctx.createRadialGradient(ax, ay, 0, ax, ay, hubR);
      hubGrad.addColorStop(0, 'rgba(255, 250, 224, ' + (0.72 + abujaPulse * 0.25).toFixed(3) + ')');
      hubGrad.addColorStop(0.28, 'rgba(245, 214, 118, ' + (0.45 + abujaPulse * 0.2).toFixed(3) + ')');
      hubGrad.addColorStop(0.65, 'rgba(200, 166, 75, 0.16)');
      hubGrad.addColorStop(1, 'rgba(200, 166, 75, 0)');

      ctx.fillStyle = hubGrad;
      ctx.beginPath();
      ctx.arc(ax, ay, hubR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle localized arrival ring strictly on the Abuja hub
      for (i = 0; i < arrivalRipples.length; i++) {
        var rp = arrivalRipples[i];
        var t = rp.age / rp.life;
        var rad = 10 + t * 26;
        var a = (1 - t) * 0.38;
        ctx.beginPath();
        ctx.arc(ax, ay, rad, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 234, 158, ' + a.toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    function render(isStaticOnly) {
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      drawStaticBaseGlow(isStaticOnly ? 0 : elapsed);
      if (!isStaticOnly) {
        for (var i = 0; i < particles.length; i++) {
          drawParticle(particles[i]);
        }
      }
      drawNodesAndAbujaHub(isStaticOnly);

      ctx.restore();
    }

    return {
      graph: graph,
      particles: particles,
      update: update,
      render: render
    };
  }

  function bootstrap() {
    var canvas = document.getElementById('heroMapCanvas');
    if (!canvas) return;

    var engine = createEngine(canvas);
    if (!engine) return;

    var reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (reduceMotionQuery && reduceMotionQuery.matches) {
      engine.render(true);
      return;
    }

    var rafId = null;
    var lastTime = null;
    var isInView = true;
    var isDocVisible = !document.hidden;

    function tick(now) {
      if (!isInView || !isDocVisible) {
        rafId = null;
        lastTime = null;
        return;
      }

      if (lastTime === null) lastTime = now;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      engine.update(dt);
      engine.render(false);
      rafId = window.requestAnimationFrame(tick);
    }

    function start() {
      if (rafId === null && isInView && isDocVisible) {
        lastTime = null;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function stop() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = null;
    }

    document.addEventListener('visibilitychange', function () {
      isDocVisible = !document.hidden;
      if (isDocVisible) start();
      else stop();
    });

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          isInView = entries[i].isIntersecting;
        }
        if (isInView) start();
        else stop();
      }, { threshold: 0.05 });
      observer.observe(canvas.parentElement || canvas);
    }

    engine.render(false);
    start();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      NODES: NODES,
      EDGES: EDGES,
      ABUJA_INDEX: ABUJA_INDEX,
      buildGraph: buildGraph,
      createEngine: createEngine
    };
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
