/**
 * High-resolution Natural Earth world map renderer for SnapAudit.
 * Uses d3-geo (geoNaturalEarth1) + topojson-client + world-atlas 50m data.
 */
(function () {
  let countriesGeo = null;
  let bordersMesh = null;
  let graticuleGeo = null;
  let hatchPattern = null;

  function getHatchPattern(ctx) {
    if (hatchPattern) return hatchPattern;
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 8;
    pCanvas.height = 8;
    const pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#15161b';
    pCtx.fillRect(0, 0, 8, 8);
    pCtx.strokeStyle = 'rgba(229, 222, 201, 0.08)';
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(0, 8);
    pCtx.lineTo(8, 0);
    pCtx.stroke();
    hatchPattern = ctx.createPattern(pCanvas, 'repeat');
    return hatchPattern;
  }

  // Interactive viewport transform (zoom & pan)
  const view = {
    scale: 1,
    tx: 0,
    ty: 0,
  };

  function setAtlas(topology) {
    if (!topology || !window.topojson || !window.d3) return;
    countriesGeo = window.topojson.feature(topology, topology.objects.countries);
    bordersMesh = window.topojson.mesh(
      topology,
      topology.objects.countries,
      (a, b) => a !== b
    );
    graticuleGeo = window.d3.geoGraticule10();
  }

  function getCategoryColor(category) {
    if (category === 'telemetry') return '#d6a456';
    if (category === 'cloud') return '#89a7c2';
    return '#e7e0cc';
  }

  function resetView() {
    view.scale = 1;
    view.tx = 0;
    view.ty = 0;
  }

  function zoomBy(factor, cx, cy) {
    const nextScale = Math.max(1, Math.min(8, view.scale * factor));
    if (nextScale === view.scale) return;
    if (nextScale === 1) {
      resetView();
      return;
    }
    const ratio = nextScale / view.scale;
    view.tx = cx - (cx - view.tx) * ratio;
    view.ty = cy - (cy - view.ty) * ratio;
    view.scale = nextScale;
  }

  function panBy(dx, dy) {
    if (view.scale <= 1) return;
    view.tx += dx;
    view.ty += dy;
  }

  function clampPan(w, h) {
    if (view.scale <= 1) {
      view.tx = 0;
      view.ty = 0;
      return;
    }
    const minX = w * (1 - view.scale) - 40;
    const minY = h * (1 - view.scale) - 40;
    view.tx = Math.min(40, Math.max(minX, view.tx));
    view.ty = Math.min(40, Math.max(minY, view.ty));
  }

  function buildGreatCircleFeature(fromLonLat, toLonLat) {
    const interp = window.d3.geoInterpolate(fromLonLat, toLonLat);
    const coords = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      coords.push(interp(i / steps));
    }
    return { type: 'LineString', coordinates: coords };
  }

  function renderWorldMap(canvas, { origin, nodes, selectedIp, hoveredIp }) {
    if (!canvas || !window.d3) return [];
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return [];

    const w = rect.width;
    const h = 420;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    clampPan(w, h);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Apply zoom & pan transform
    ctx.translate(view.tx, view.ty);
    ctx.scale(view.scale, view.scale);

    const baseProjection = window.d3
      .geoNaturalEarth1()
      .fitExtent(
        [
          [12, 12],
          [w - 12, h - 12],
        ],
        { type: 'Sphere' }
      );

    const path = window.d3.geoPath(baseProjection, ctx);
    const invScale = 1 / view.scale;

    // 1. Ocean sphere (antique midnight ink)
    ctx.beginPath();
    path({ type: 'Sphere' });
    ctx.fillStyle = '#090a0d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 222, 201, 0.16)';
    ctx.lineWidth = 1 * invScale;
    ctx.stroke();

    // 2. Graticule
    if (graticuleGeo) {
      ctx.beginPath();
      path(graticuleGeo);
      ctx.strokeStyle = 'rgba(229, 222, 201, 0.05)';
      ctx.lineWidth = 0.7 * invScale;
      ctx.stroke();
    }

    // 3. Countries fill (engraved 45-deg copperplate hatching) & coastlines
    if (countriesGeo) {
      ctx.beginPath();
      path(countriesGeo);
      ctx.fillStyle = getHatchPattern(ctx) || '#15161b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(229, 222, 201, 0.25)';
      ctx.lineWidth = 0.75 * invScale;
      ctx.stroke();
    }

    // 4. Interior country borders
    if (bordersMesh) {
      ctx.beginPath();
      path(bordersMesh);
      ctx.strokeStyle = 'rgba(229, 222, 201, 0.12)';
      ctx.lineWidth = 0.6 * invScale;
      ctx.stroke();
    }

    const originLonLat = [origin?.lon ?? -3.7038, origin?.lat ?? 40.4168];
    const originXY = baseProjection(originLonLat);
    const hitRegions = [];

    // 5. Geodesic arcs
    for (const node of nodes) {
      const destLonLat = [node.lon, node.lat];
      const destXY = baseProjection(destLonLat);
      if (!destXY) continue;

      const color = getCategoryColor(node.category);
      const isSelected = selectedIp === node.ip;
      const isHovered = hoveredIp === node.ip;
      const active = isSelected || isHovered;

      const arcFeature = buildGreatCircleFeature(originLonLat, destLonLat);
      ctx.beginPath();
      path(arcFeature);
      ctx.strokeStyle = active ? color : `${color}66`;
      ctx.lineWidth = (active ? 2.1 : 1.15) * invScale;
      ctx.stroke();

      hitRegions.push({
        node,
        // Screen-space coordinates for mouse click/hover hit testing
        screenX: destXY[0] * view.scale + view.tx,
        screenY: destXY[1] * view.scale + view.ty,
        mapX: destXY[0],
        mapY: destXY[1],
      });
    }

    // 6. Origin pulse & dot (oxidized sage)
    if (originXY) {
      const [ox, oy] = originXY;
      ctx.beginPath();
      ctx.arc(ox, oy, 8.5 * invScale, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(134, 179, 148, 0.18)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ox, oy, 4.2 * invScale, 0, Math.PI * 2);
      ctx.fillStyle = '#86b394';
      ctx.fill();
      ctx.strokeStyle = '#090a0d';
      ctx.lineWidth = 1.2 * invScale;
      ctx.stroke();
    }

    // 7. Destination nodes (etched parchment pins)
    const labeledBoxes = [];
    const ctxFontSize = 10.5 * invScale;
    ctx.font = `600 ${ctxFontSize}px Georgia, Palatino Linotype, serif`;

    for (const r of hitRegions) {
      const { node, mapX, mapY } = r;
      const color = getCategoryColor(node.category);
      const isSelected = selectedIp === node.ip;
      const isHovered = hoveredIp === node.ip;
      const radius = (isSelected || isHovered ? 5.5 : Math.min(4.8, 2.8 + Math.log2(node.count + 1))) * invScale;

      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(mapX, mapY, radius + 4 * invScale, 0, Math.PI * 2);
        ctx.fillStyle = `${color}28`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(mapX, mapY, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#0e1014';
      ctx.lineWidth = 1 * invScale;
      ctx.stroke();

      // Draw non-overlapping short label for selected/hovered or top nodes
      if (isSelected || isHovered || labeledBoxes.length < 5) {
        const shortLabel = `${(node.org || '').split(/[,\s]/)[0] || node.country}${
          node.city ? ` · ${node.city}` : ''
        }`;
        const labelX = mapX + radius + 5 * invScale;
        const labelY = mapY + 3.5 * invScale;
        const textW = ctx.measureText(shortLabel).width;
        const textH = 13 * invScale;

        const overlaps = labeledBoxes.some(
          (b) =>
            labelX < b.x + b.w + 4 * invScale &&
            labelX + textW + 4 * invScale > b.x &&
            labelY - textH < b.y &&
            labelY > b.y - b.h
        );

        if (!overlaps || isSelected || isHovered) {
          ctx.fillStyle = isSelected || isHovered ? '#e7e0cc' : 'rgba(231, 224, 204, 0.72)';
          ctx.fillText(shortLabel, labelX, labelY);
          labeledBoxes.push({ x: labelX, y: labelY, w: textW, h: textH });
        }
      }
    }

    ctx.restore();
    return hitRegions;
  }

  window.SnapAuditMap = {
    setAtlas,
    renderWorldMap,
    zoomBy,
    panBy,
    resetView,
  };
})();
