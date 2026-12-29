/**
 * The ONLY drawing function in SpriteGraph Studio v2: draw(ctx, frameState, assets).
 * Works identically on main-thread HTMLCanvasElement AND OffscreenCanvas in the export Worker.
 * Pure TypeScript — zero React or DOM dependencies.
 */
import type {
  ActorFrameState,
  AssetImageMap,
  Canvas2DLike,
  FrameState,
  MouthViseme,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixColor(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const u = clamp(t, 0, 1);
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const b = Math.round(b1 + (b2 - b1) * u);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawSetting(ctx: Canvas2DLike, frame: FrameState): void {
  const { worldWidth: W, worldHeight: H, setting, timeOfDay } = frame;
  // Brightness curve: 0=midnight, 0.5=noon, 1=midnight
  const daylight = Math.sin(clamp(timeOfDay, 0, 1) * Math.PI);

  // Sky / Wall backdrop
  const topSky = mixColor('#17203A', setting.wallColor, 0.15 + daylight * 0.85);
  const lowSky = mixColor('#23325A', '#E9EEF2', 0.2 + daylight * 0.75);
  const grad = ctx.createLinearGradient(0, 0, 0, setting.horizonY);
  grad.addColorStop(0, topSky);
  grad.addColorStop(1, lowSky);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, setting.horizonY);

  // Sun / Moon arc
  const celestialAngle = timeOfDay * Math.PI;
  const sunX = W * 0.12 + W * 0.76 * timeOfDay;
  const sunY = setting.horizonY - 80 - Math.sin(celestialAngle) * (setting.horizonY - 190);
  ctx.save();
  ctx.fillStyle = daylight > 0.3 ? '#FFD23F' : '#E9EEF2';
  ctx.beginPath();
  ctx.arc(sunX, sunY, daylight > 0.3 ? 52 : 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle cut-paper architectural shapes by setting
  ctx.save();
  if (setting.id === 'park') {
    // Distant paper hills
    ctx.fillStyle = mixColor('#1F3B4D', '#9BE3C3', 0.25 + daylight * 0.65);
    ctx.beginPath();
    ctx.moveTo(0, setting.horizonY);
    ctx.quadraticCurveTo(W * 0.25, setting.horizonY - 190, W * 0.55, setting.horizonY);
    ctx.quadraticCurveTo(W * 0.8, setting.horizonY - 140, W, setting.horizonY);
    ctx.closePath();
    ctx.fill();
  } else if (setting.id === 'city_street') {
    ctx.fillStyle = mixColor('#131B30', '#96AEC8', 0.2 + daylight * 0.55);
    const buildings = [
      [80, 310, 170], [280, 420, 210], [540, 260, 160],
      [760, 390, 230], [1050, 330, 190], [1310, 450, 240], [1610, 310, 210],
    ];
    for (const [bx, bh, bw] of buildings) {
      ctx.fillRect(bx, setting.horizonY - bh, bw, bh);
    }
  } else {
    // Sunny Studio window frame
    ctx.fillStyle = mixColor('#1E2A4A', '#E9EEF2', 0.2 + daylight * 0.75);
    ctx.fillRect(220, 150, 420, 310);
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 6;
    ctx.strokeRect(220, 150, 420, 310);
    ctx.beginPath();
    ctx.moveTo(430, 150);
    ctx.lineTo(430, 460);
    ctx.moveTo(220, 305);
    ctx.lineTo(640, 305);
    ctx.stroke();
  }
  ctx.restore();

  // Floor plane with cut-paper horizon seam
  const floorTint = mixColor('#1E2942', setting.floorColor, 0.22 + daylight * 0.78);
  ctx.fillStyle = floorTint;
  ctx.fillRect(0, setting.horizonY, W, H - setting.horizonY);

  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, setting.horizonY);
  ctx.lineTo(W, setting.horizonY);
  ctx.stroke();
}

function drawMouth(ctx: Canvas2DLike, viseme: MouthViseme, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#17203A';
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';

  switch (viseme) {
    case 'X':
      // Closed smile line
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.quadraticCurveTo(0, 4, 10, 0);
      ctx.stroke();
      break;
    case 'A':
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(11, 0);
      ctx.stroke();
      break;
    case 'B':
      ctx.beginPath();
      ctx.ellipse(0, 1, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'C':
    case 'E':
      ctx.beginPath();
      ctx.ellipse(0, 2, 11, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'D':
      ctx.beginPath();
      ctx.ellipse(0, 3, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF5A4F';
      ctx.beginPath();
      ctx.ellipse(0, 8, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'F':
    case 'G':
    case 'H':
      ctx.beginPath();
      ctx.ellipse(0, 2, 7, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

function drawPaperCharacter(ctx: Canvas2DLike, a: ActorFrameState): void {
  const s = a.scale;
  const flip = a.facing === 'left' ? -1 : 1;

  ctx.save();
  ctx.translate(a.foot.x, a.foot.y);

  // Soft cut-paper contact shadow under feet
  ctx.fillStyle = 'rgba(23, 32, 58, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(flip * s, s);

  if (a.kind === 'animal') {
    // Cut-paper dog/pet silhouette
    const wag = Math.sin(a.bodyPhase * 10) * 0.35;
    const hop = a.bodyPose === 'walk' || a.bodyPose === 'jump' ? Math.abs(Math.sin(a.bodyPhase * 6)) * 14 : 0;
    ctx.translate(0, -hop);
    // Body
    ctx.fillStyle = a.primaryColor;
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -52, 46, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tail
    ctx.save();
    ctx.translate(-42, -62);
    ctx.rotate(-0.6 + wag);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-22, -16);
    ctx.stroke();
    ctx.restore();
    // Legs
    ctx.fillStyle = '#17203A';
    ctx.fillRect(-26, -30, 12, 30);
    ctx.fillRect(14, -30, 12, 30);
    // Head
    ctx.fillStyle = a.primaryColor;
    ctx.beginPath();
    ctx.arc(38, -76, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Ear
    ctx.fillStyle = a.accentColor;
    ctx.beginPath();
    ctx.ellipse(26, -82, 9, 16, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Eye
    ctx.fillStyle = '#17203A';
    ctx.beginPath();
    ctx.arc(46, -80, 4, 0, Math.PI * 2);
    ctx.fill();
    drawMouth(ctx, a.mouthViseme, 52, -66, 0.65);
    ctx.restore();
    return;
  }

  // Humanoid layered paper puppet
  const isWalking = a.bodyPose === 'walk';
  const isSitting = a.bodyPose === 'sit' || a.bodyPose === 'ride';
  const isWorking = a.bodyPose === 'work' || a.bodyPose === 'read';
  const isWaving = a.bodyPose === 'wave';
  const isDancing = a.bodyPose === 'dance';
  const isJumping = a.bodyPose === 'jump';

  const walkSwing = isWalking ? Math.sin(a.bodyPhase * Math.PI * 2) * 0.55 : 0;
  const danceBounce = isDancing ? Math.abs(Math.sin(a.bodyPhase * 8)) * 18 : 0;
  const jumpLift = isJumping ? Math.sin(clamp(a.bodyPhase, 0, 1) * Math.PI) * 75 : 0;
  const sitDrop = isSitting ? 46 : 0;
  const bodyY = -jumpLift - danceBounce + sitDrop;

  ctx.translate(0, bodyY);
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Back leg
  ctx.save();
  ctx.translate(-12, -92);
  ctx.rotate(isSitting ? -1.35 : -walkSwing);
  ctx.fillStyle = '#17203A';
  ctx.fillRect(-9, 0, 18, 92);
  ctx.restore();

  // Front leg
  ctx.save();
  ctx.translate(12, -92);
  ctx.rotate(isSitting ? -1.35 : walkSwing);
  ctx.fillStyle = '#243154';
  ctx.fillRect(-9, 0, 18, 92);
  ctx.restore();

  // Torso (bold cut-paper tunic)
  ctx.fillStyle = a.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-36, -186);
  ctx.lineTo(36, -186);
  ctx.lineTo(44, -88);
  ctx.lineTo(-44, -88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accent collar / scarf
  ctx.fillStyle = a.accentColor;
  ctx.beginPath();
  ctx.ellipse(0, -184, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front Arm
  ctx.save();
  ctx.translate(22, -170);
  let armAngle = isWalking ? -walkSwing * 0.8 : 0.15;
  if (isWaving) armAngle = -2.2 + Math.sin(a.bodyPhase * 12) * 0.4;
  else if (isWorking) armAngle = -0.85 + Math.sin(a.bodyPhase * 14) * 0.12;
  else if (isDancing) armAngle = -1.6 + Math.sin(a.bodyPhase * 10) * 0.7;
  else if (a.bodyPose === 'knock') armAngle = -1.2 + Math.sin(a.bodyPhase * 18) * 0.25;
  else if (a.bodyPose === 'drink') armAngle = -1.8;
  ctx.rotate(armAngle);
  ctx.fillStyle = a.primaryColor;
  ctx.fillRect(-8, 0, 16, 72);
  ctx.strokeRect(-8, 0, 16, 72);
  ctx.restore();

  // Head
  const headTilt = isDancing ? Math.sin(a.bodyPhase * 8) * 0.12 : 0;
  ctx.save();
  ctx.translate(0, -228);
  ctx.rotate(headTilt);
  ctx.fillStyle = '#F6D7C3';
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = '#17203A';
  ctx.beginPath();
  ctx.arc(0, -8, 39, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#17203A';
  ctx.beginPath();
  ctx.arc(10, -4, 4.5, 0, Math.PI * 2);
  ctx.arc(24, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Independent mouth channel (always animates even while walking!)
  drawMouth(ctx, a.mouthViseme, 16, 15, 0.9);
  ctx.restore();

  ctx.restore();
}

function drawPaperProp(ctx: Canvas2DLike, a: ActorFrameState): void {
  const s = a.scale;
  ctx.save();
  ctx.translate(a.foot.x, a.foot.y);
  ctx.scale(s, s);
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 4;

  // Ground shadow
  if (a.kind !== 'flying') {
    ctx.fillStyle = 'rgba(23, 32, 58, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 0, (a.width / s) * 0.44, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (a.assetId) {
    case 'desk': {
      // Legs
      ctx.fillStyle = '#17203A';
      ctx.fillRect(-115, -110, 14, 110);
      ctx.fillRect(101, -110, 14, 110);
      // Tabletop
      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(-130, -125, 260, 22);
      ctx.strokeRect(-130, -125, 260, 22);
      // Paper laptop
      ctx.fillStyle = '#E9EEF2';
      ctx.fillRect(-10, -172, 74, 46);
      ctx.strokeRect(-10, -172, 74, 46);
      ctx.fillStyle = '#9BE3C3';
      ctx.fillRect(-2, -164, 58, 30);
      break;
    }
    case 'chair':
    case 'sofa': {
      const w = a.assetId === 'sofa' ? 280 : 120;
      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(-w / 2, -145, w, 85);
      ctx.strokeRect(-w / 2, -145, w, 85);
      ctx.fillRect(-w / 2 - 8, -75, w + 16, 30);
      ctx.strokeRect(-w / 2 - 8, -75, w + 16, 30);
      ctx.fillStyle = '#17203A';
      ctx.fillRect(-w / 2 + 8, -45, 14, 45);
      ctx.fillRect(w / 2 - 22, -45, 14, 45);
      break;
    }
    case 'door': {
      // Frame
      ctx.fillStyle = '#17203A';
      ctx.fillRect(-85, -330, 170, 330);
      // Door leaf swings open based on propState.doorOpen
      const leafW = 148 * (1 - a.propState.doorOpen * 0.72);
      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(-74, -318, leafW, 314);
      ctx.strokeRect(-74, -318, leafW, 314);
      // Knob
      ctx.fillStyle = a.accentColor;
      ctx.beginPath();
      ctx.arc(-74 + leafW - 18, -155, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'lamp': {
      if (a.propState.lampOn) {
        ctx.fillStyle = 'rgba(255, 210, 63, 0.28)';
        ctx.beginPath();
        ctx.moveTo(-30, -210);
        ctx.lineTo(30, -210);
        ctx.lineTo(100, 0);
        ctx.lineTo(-100, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#17203A';
      ctx.fillRect(-6, -210, 12, 210);
      ctx.fillRect(-34, -12, 68, 12);
      ctx.fillStyle = a.propState.lampOn ? a.primaryColor : '#8A96A8';
      ctx.beginPath();
      ctx.moveTo(-44, -205);
      ctx.lineTo(44, -205);
      ctx.lineTo(28, -262);
      ctx.lineTo(-28, -262);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ball': {
      ctx.fillStyle = a.primaryColor;
      ctx.beginPath();
      ctx.arc(0, -32, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = a.accentColor;
      ctx.beginPath();
      ctx.arc(-8, -38, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'paper_bird': {
      const flap = Math.sin(a.bodyPhase * 9) * 18;
      ctx.fillStyle = a.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-40, -30);
      ctx.lineTo(42, -36);
      ctx.lineTo(-6, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = a.accentColor;
      ctx.beginPath();
      ctx.moveTo(-10, -32);
      ctx.lineTo(14, -52 - flap);
      ctx.lineTo(22, -32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      // Generic cut-paper prop box (cup, book, bike, custom)
      const bw = a.width / s;
      const bh = a.height / s;
      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(-bw / 2, -bh, bw, bh);
      ctx.strokeRect(-bw / 2, -bh, bw, bh);
      ctx.fillStyle = a.accentColor;
      ctx.fillRect(-bw / 2 + 10, -bh + 10, Math.max(8, bw - 20), Math.max(8, bh * 0.35));
      break;
    }
  }

  ctx.restore();
}

function drawSpeechBubble(ctx: Canvas2DLike, a: ActorFrameState): void {
  if (!a.speechText) return;
  ctx.save();
  ctx.font = 'bold 28px sans-serif';
  const text = a.speechText;
  const padX = 24;
  const measured = ctx.measureText(text).width;
  const boxW = Math.min(540, Math.max(120, measured + padX * 2));
  const boxH = 64;
  const bx = clamp(a.foot.x - boxW / 2, 24, 1920 - boxW - 24);
  const by = Math.max(24, a.bounds.y - boxH - 28);

  // Paper shadow
  ctx.fillStyle = 'rgba(23, 32, 58, 0.2)';
  ctx.fillRect(bx + 6, by + 6, boxW, boxH);

  // Bubble body
  ctx.fillStyle = '#E9EEF2';
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 4;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);

  // Tail
  const tailX = clamp(a.foot.x, bx + 24, bx + boxW - 24);
  ctx.beginPath();
  ctx.moveTo(tailX - 12, by + boxH);
  ctx.lineTo(tailX, by + boxH + 18);
  ctx.lineTo(tailX + 12, by + boxH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#17203A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + boxW / 2, by + boxH / 2 + 1, boxW - 20);
  ctx.restore();
}

/**
 * Render a FrameState onto a target 2D canvas context.
 * Target canvas can be any resolution (e.g. 1920x1080, 1080x1920, 1080x1080, or a thumbnail).
 */
export function draw(
  ctx: Canvas2DLike,
  frame: FrameState,
  assets: AssetImageMap,
  targetWidth?: number,
  targetHeight?: number
): void {
  const outW = targetWidth ?? frame.camera.width;
  const outH = targetHeight ?? frame.camera.height;

  ctx.save();
  ctx.clearRect(0, 0, outW, outH);

  // Map virtual camera crop inside 1920x1080 world to output canvas
  const scaleX = outW / frame.camera.width;
  const scaleY = outH / frame.camera.height;
  ctx.scale(scaleX, scaleY);
  ctx.translate(-frame.camera.x, -frame.camera.y);

  drawSetting(ctx, frame);

  // Draw all visible actors depth-sorted back-to-front
  for (const a of frame.actors) {
    if (!a.visible) continue;

    const img = a.spriteFile ? assets[a.spriteFile] : undefined;
    if (img && img.width > 0 && img.height > 0 && img.complete !== false) {
      const fc = Math.max(1, a.frameCount);
      const fw = Math.floor(img.width / fc);
      const fh = img.height;
      const idx = Math.floor(a.bodyPhase * 8) % fc;
      const hop = a.bodyPose === 'walk' && fc === 1 ? Math.abs(Math.sin(a.bodyPhase * Math.PI * 2)) * 16 : 0;

      ctx.save();
      ctx.translate(a.foot.x, a.foot.y - hop);
      if (a.facing === 'left') ctx.scale(-1, 1);
      ctx.drawImage(img, idx * fw, 0, fw, fh, -a.width / 2, -a.height, a.width, a.height);
      ctx.restore();
    } else if (a.kind === 'character' || a.kind === 'animal') {
      drawPaperCharacter(ctx, a);
    } else {
      drawPaperProp(ctx, a);
    }

    // Selection outline (only shown when caller sets selectedActorId; never in export)
    if (frame.selectedActorId && frame.selectedActorId === a.id) {
      ctx.save();
      ctx.strokeStyle = '#FF5A4F';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(a.bounds.x - 6, a.bounds.y - 6, a.bounds.width + 12, a.bounds.height + 12);
      ctx.restore();
    }
  }

  // Speech bubbles on top of all actors
  for (const a of frame.actors) {
    if (a.visible && a.speechText) {
      drawSpeechBubble(ctx, a);
    }
  }

  ctx.restore();
}
