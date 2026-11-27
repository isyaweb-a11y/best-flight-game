// Everything the courier sees: a voxel valley rendered column by column, the rings and the
// runway ahead, the plane itself in chase view, and the instruments. The world layer tilts
// with the bank; the HUD never does.
//
// The terrain renderer walks a ray out from the camera for every screen column and paints the
// ground it meets from the horizon down, nearest first, so nearer ground always covers farther
// ground. Colours come from the height it samples — grass, rock and snow on the walls, sand by
// the water, dark tarmac on the runway — and distance fog fades the far end into the sky.

import { COURSE, FIELD, FONT, FONT_DISPLAY, PALETTE, TERRAIN } from './config.js';
import { centreline } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_LANDED = 4;

const FOCAL = 560;
const FOV = 1.18;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Parse a colour the code itself produced: '#rrggbb' or 'rgb(r,g,b)'. */
function parseColor(c) {
  if (c[0] === '#') return hexToRgb(c);
  const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(c);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

function mixHex(a, b, t) {
  const ca = parseColor(a);
  const cb = parseColor(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))},${Math.round(lerp(ca[1], cb[1], t))},${Math.round(lerp(ca[2], cb[2], t))})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth || FIELD.width;
    height = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }
  window.addEventListener('resize', fit);
  fit();

  function drawSky(state, horizonY) {
    const g = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, horizonY + 40);
    // The sun sits up and to the right, drifting a little with the heading.
    const sunX = FIELD.width * 0.78 - state.heading * 160;
    const sunY = 92 - state.pitch * 120;
    const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    sg.addColorStop(0, PALETTE.sunCore);
    sg.addColorStop(0.25, PALETTE.sun);
    sg.addColorStop(1, 'rgba(255, 243, 196, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 90, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRidge(state, horizonY) {
    // A far mountain silhouette, hazed out, scrolling with the heading.
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 2);
    for (let x = 0; x <= FIELD.width; x += 16) {
      const n = Math.sin((x + state.heading * 900) * 0.006) * 26 + Math.sin((x + state.heading * 900) * 0.017 + 2) * 14;
      ctx.lineTo(x, horizonY + 2 - 34 - n);
    }
    ctx.lineTo(FIELD.width, horizonY + 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(120, 145, 168, 0.55)';
    ctx.fill();
  }

  function terrainColor(h, wx, wz, z, state) {
    let base;
    if (h <= 0.5) base = PALETTE.water;
    else if (h < 2.2) base = PALETTE.sand;
    else if (h > 82) base = PALETTE.snow;
    else if (h > 46) base = mixHex(PALETTE.rock, PALETTE.rockFar, 0.5);
    else if (h > 26) base = mixHex(PALETTE.grassNear, PALETTE.rock, (h - 26) / 20);
    else base = mixHex(PALETTE.grassNear, PALETTE.meadow, Math.min(1, h / 14));
    // The runway: dark tarmac with pale edges where the strip runs.
    if (wz >= COURSE.runwayZ0 && wz <= COURSE.runwayZ1) {
      const off = Math.abs(wx - centreline(wz));
      if (off < COURSE.runwayHalfWidth) base = PALETTE.runway;
      else if (off < COURSE.runwayHalfWidth + 3) base = PALETTE.runwayEdge;
    }
    // Runway centre dashes.
    if (wz >= COURSE.runwayZ0 && wz <= COURSE.runwayZ1 && Math.abs(wx - centreline(wz)) < 1.2) {
      if (Math.floor(wz / 26) % 2 === 0) base = PALETTE.runwayEdge;
    }
    const fog = Math.min(0.62, z / TERRAIN.maxDepth);
    return mixHex(base, PALETTE.fog, fog);
  }

  function drawTerrain(world, state, horizonY, camX, camZ, camAlt) {
    const colW = FIELD.width / TERRAIN.columns;
    for (let col = 0; col < TERRAIN.columns; col += 1) {
      const angle = state.heading + ((col + 0.5) / TERRAIN.columns - 0.5) * FOV;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      let z = 10;
      // The column fills from the bottom of the screen upward: near ground sits low, farther
      // ground higher, and a sample only paints the strip above what is already drawn.
      let topY = FIELD.height;
      const x0 = col * colW;
      while (z < TERRAIN.maxDepth) {
        const wx = camX + sin * z;
        const wz = camZ + cos * z;
        const h = world.groundHeight(wx, wz);
        const sy = horizonY + ((camAlt - h) * FOCAL) / z;
        if (sy < topY - 0.5) {
          ctx.fillStyle = terrainColor(h, wx, wz, z, state);
          ctx.fillRect(x0, sy, colW + 0.6, topY - sy);
          topY = sy;
        }
        if (topY <= horizonY) break;
        z *= 1.055;
      }
    }
  }

  function project(state, camX, camZ, camAlt, horizonY, x, y, z) {
    const dx = x - camX;
    const dz = z - camZ;
    const forward = dx * Math.sin(state.heading) + dz * Math.cos(state.heading);
    if (forward < 6) return null;
    const lateral = dx * Math.cos(state.heading) - dz * Math.sin(state.heading);
    return {
      x: FIELD.width / 2 + (lateral * FOCAL) / forward,
      y: horizonY - ((y - camAlt) * FOCAL) / forward,
      scale: FOCAL / forward,
      forward,
    };
  }

  function drawClouds(world, state, camX, camZ, camAlt, horizonY) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of world.clouds) {
      const p = project(state, camX, camZ, camAlt, horizonY, c.x, c.y, c.z);
      if (!p || p.forward > 1400) continue;
      const alpha = Math.max(0.12, 0.9 - p.forward / 1400);
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
      const rx = c.rx * p.scale;
      const ry = c.ry * p.scale;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x - rx * 0.55, p.y + ry * 0.25, rx * 0.6, ry * 0.7, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + rx * 0.55, p.y + ry * 0.25, rx * 0.6, ry * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRings(world, state, camX, camZ, camAlt, horizonY) {
    const s = world.state;
    for (let i = 0; i < s.rings.length; i += 1) {
      if (i < s.ringIndex) continue;
      const ring = s.rings[i];
      const p = project(state, camX, camZ, camAlt, horizonY, ring.x, ring.y, ring.z);
      if (!p || p.forward > 900) continue;
      const r = ring.r * p.scale;
      if (r < 2) continue;
      const next = i === s.ringIndex;
      const pulse = next ? 1 + Math.sin(performance.now() / 240) * 0.06 : 1;
      ctx.save();
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.strokeStyle = next ? PALETTE.ringNext : PALETTE.ring;
      ctx.shadowColor = next ? PALETTE.ringNext : PALETTE.ring;
      ctx.shadowBlur = next ? 18 : 8;
      ctx.globalAlpha = next ? 1 : 0.75;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * pulse, r * 0.86 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (next) {
        ctx.fillStyle = PALETTE.hudText;
        ctx.font = `600 ${Math.max(11, Math.min(18, r * 0.28))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(`RING ${i + 1}`, p.x, p.y - r - 8);
      }
    }
  }

  function drawPlane(state) {
    const px = FIELD.width / 2;
    const py = FIELD.height * 0.74 + Math.sin(performance.now() / 300) * 1.5;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-state.bank * 0.9);
    // Wings: wide, swept back, white with red tips.
    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath();
    ctx.moveTo(-14, 6);
    ctx.lineTo(-128, 34);
    ctx.lineTo(-128, 52);
    ctx.lineTo(-10, 26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 6);
    ctx.lineTo(128, 34);
    ctx.lineTo(128, 52);
    ctx.lineTo(10, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeBody;
    ctx.fillRect(-128, 34, 22, 18);
    ctx.fillRect(106, 34, 22, 18);
    // Fuselage: tapering toward the tail, red with a blue cheatline.
    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath();
    ctx.moveTo(-20, 58);
    ctx.quadraticCurveTo(-24, -30, -8, -78);
    ctx.quadraticCurveTo(0, -88, 8, -78);
    ctx.quadraticCurveTo(24, -30, 20, 58);
    ctx.quadraticCurveTo(0, 66, -20, 58);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.fillRect(-19, 18, 38, 7);
    // Tail fin and stabilisers.
    ctx.fillStyle = PALETTE.planeTrim;
    ctx.beginPath();
    ctx.moveTo(-7, -74);
    ctx.lineTo(0, -112);
    ctx.lineTo(7, -74);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath();
    ctx.moveTo(-6, -52);
    ctx.lineTo(-52, -34);
    ctx.lineTo(-50, -24);
    ctx.lineTo(-4, -40);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, -52);
    ctx.lineTo(52, -34);
    ctx.lineTo(50, -24);
    ctx.lineTo(4, -40);
    ctx.closePath();
    ctx.fill();
    // Cockpit glass and the courier's mark.
    ctx.fillStyle = PALETTE.glass;
    ctx.beginPath();
    ctx.ellipse(0, -58, 9, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SK-01', 0, 44);
    // Navigation lights: red port, green starboard, blinking with the clock.
    const blink = Math.sin(performance.now() / 260) > 0;
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(-128, 43, blink ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3ddc74';
    ctx.beginPath();
    ctx.arc(128, 43, blink ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function drawHud(world, state, view) {
    const s = world.state;
    const altFt = Math.round(s.alt * 3.281);
    const kts = Math.round(s.speed * 1.944);
    const hdg = Math.round(((s.heading * 180) / Math.PI % 360 + 360) % 360);
    const agl = Math.max(0, Math.round((s.alt - world.groundHeight(s.x, s.z)) * 3.281));

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    panel(18, 16, 300, 92);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('ALT', 34, 40);
    ctx.fillText('SPD', 134, 40);
    ctx.fillText('HDG', 224, 40);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 26px ${FONT_DISPLAY}`;
    ctx.fillText(`${altFt}`, 34, 72);
    ctx.fillText(`${kts}`, 134, 72);
    ctx.fillText(`${String(hdg).padStart(3, '0')}°`, 224, 72);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('ft', 34, 94);
    ctx.fillText('kts', 134, 94);
    ctx.fillText(`AGL ${agl} ft`, 224, 94);

    panel(FIELD.width - 318, 16, 300, 92);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('SCORE', FIELD.width - 302, 40);
    ctx.fillText(`RINGS ${s.ringIndex}/${COURSE.ringCount}`, FIELD.width - 202, 40);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `700 26px ${FONT_DISPLAY}`;
    ctx.fillText(`${s.score}`, FIELD.width - 302, 72);
    ctx.fillText(`${s.ringIndex}/${COURSE.ringCount}`, FIELD.width - 202, 72);
    // Fuel bar.
    const fuelW = 268;
    const fuelFrac = Math.max(0, s.fuel / 150);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(FIELD.width - 302, 80, fuelW, 8);
    ctx.fillStyle = fuelFrac < 0.25 ? PALETTE.hudRed : fuelFrac < 0.5 ? PALETTE.hudAmber : PALETTE.ringDone;
    ctx.fillRect(FIELD.width - 302, 80, fuelW * fuelFrac, 8);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('FUEL', FIELD.width - 302, 104);
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.ceil(s.fuel)}s`, FIELD.width - 34, 104);
    ctx.textAlign = 'left';

    // Artificial horizon: sky and ground split by the bank, the pitch ladder sliding.
    const hx = 74;
    const hy = FIELD.height - 78;
    const hr = 44;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-s.bank);
    ctx.translate(0, Math.max(-hr, Math.min(hr, s.pitch * 160)));
    ctx.fillStyle = '#7fb2dd';
    ctx.fillRect(-hr, -hr, hr * 2, hr);
    ctx.fillStyle = '#6d5a3e';
    ctx.fillRect(-hr, 0, hr * 2, hr);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-hr, -1, hr * 2, 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.beginPath();
    ctx.moveTo(hx - 8, hy);
    ctx.lineTo(hx, hy - 5);
    ctx.lineTo(hx + 8, hy);
    ctx.closePath();
    ctx.fill();
    // Throttle bar beside it.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(138, FIELD.height - 122, 10, 88);
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillRect(138, FIELD.height - 34 - 88 * s.throttle, 10, 88 * s.throttle);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('THR', 138, FIELD.height - 128 + 0);
    ctx.fillText(`${Math.round(s.throttle * 100)}%`, 154, FIELD.height - 34);

    // Centre message: ring flashes, warnings, the low-fuel call.
    const ground = world.groundHeight(s.x, s.z);
    const aglM = s.alt - ground;
    if (view.msg && view.time < view.msgUntil) {
      ctx.textAlign = 'center';
      ctx.font = `700 30px ${FONT_DISPLAY}`;
      ctx.fillStyle = 'rgba(10,22,34,0.55)';
      const w = ctx.measureText(view.msg).width + 44;
      ctx.fillRect(FIELD.width / 2 - w / 2, 128, w, 48);
      ctx.fillStyle = view.msgTone === 'warn' ? PALETTE.hudAmber : PALETTE.hudText;
      ctx.fillText(view.msg, FIELD.width / 2, 162);
    } else if (aglM < 14 && view.screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.font = `700 30px ${FONT_DISPLAY}`;
      ctx.fillStyle = PALETTE.hudAmber;
      ctx.fillText('PULL UP', FIELD.width / 2, 162);
    }

    // Next-ring distance readout under the score.
    if (s.ringIndex < COURSE.ringCount) {
      const ring = s.rings[s.ringIndex];
      const dist = Math.max(0, Math.round(ring.z - s.z));
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(`NEXT RING ${dist} m`, FIELD.width / 2, 34);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.ringDone;
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText('ALL RINGS — LAND ON THE RUNWAY', FIELD.width / 2, 34);
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 18, 30, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || PALETTE.title;
    ctx.font = `800 64px ${FONT_DISPLAY}`;
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.titleSub;
    ctx.font = `400 21px ${FONT}`;
    let y = 300;
    for (const line of lines) {
      ctx.fillText(line, FIELD.width / 2, y);
      y += 32;
    }
  }

  function draw(world, view) {
    const s = world.state;
    fit();
    // Base coat: no gap the tilted world layer leaves may ever show the page behind it.
    ctx.fillStyle = PALETTE.skyLow;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const horizonY = Math.round(FIELD.height * 0.4 - s.pitch * 430);
    const camX = s.x - Math.sin(s.heading) * 20;
    const camZ = s.z - Math.cos(s.heading) * 20;
    const camAlt = s.alt + 5.5;

    drawSky(s, horizonY);
    drawRidge(s, horizonY);
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height * 0.62);
    ctx.rotate(-s.bank * 0.18);
    // Overscan: the tilted layer is drawn larger than the frame so its corners still cover it.
    ctx.scale(1.16, 1.16);
    ctx.translate(-FIELD.width / 2, -FIELD.height * 0.62);
    drawTerrain(world, s, horizonY, camX, camZ, camAlt);
    drawClouds(world, s, camX, camZ, camAlt, horizonY);
    drawRings(world, s, camX, camZ, camAlt, horizonY);
    ctx.restore();
    if (view.screen !== SCREEN_TITLE) drawPlane(s);
    drawHud(world, s, view);

    if (view.screen === SCREEN_TITLE) {
      overlay('SKYLINE COURIER', [
        'Eight rings down the valley, then land her on the strip.',
        'Arrows or WASD to fly · Shift / Ctrl throttle · Space to start · P to pause',
        'Fly a ring for +500 and fuel · land on the runway for the delivery bonus.',
        view.best > 0 ? `Best score: ${view.best}` : 'First flight: mind the valley walls.',
      ]);
      ctx.fillStyle = PALETTE.hudAmber;
      ctx.font = `700 24px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.fillText('PRESS SPACE OR CLICK TO FLY', FIELD.width / 2, 470);
    } else if (view.screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Space to keep flying.']);
    } else if (view.screen === SCREEN_OVER) {
      overlay('OUT OF LIVES', [
        `Score ${s.score} · rings ${s.ringIndex}/${COURSE.ringCount} · best ${view.best}`,
        'Press Space to fly the valley again.',
      ], PALETTE.hudRed);
    } else if (view.screen === SCREEN_LANDED) {
      overlay('DELIVERY COMPLETE', [
        `Score ${s.score} · all ${COURSE.ringCount} rings · best ${view.best}`,
        'The courier is on the ground and the cargo is safe.',
        'Press Space to fly again.',
      ], PALETTE.ringDone);
    }
  }

  return { draw };
}
