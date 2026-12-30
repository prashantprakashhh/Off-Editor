// Single drawing function for preview, thumbnails, and export
import type {
  ActorFrameState,
  AssetImageMap,
  BubbleStyle,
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
  return `rgb(${Math.round(r1 + (r2 - r1) * u)}, ${Math.round(g1 + (g2 - g1) * u)}, ${Math.round(b1 + (b2 - b1) * u)})`;
}

// Character appearance traits (varied skin tones, hair styles, ages, wheelchair for Leo)
const CHAR_TRAITS: Record<string, { skin: string; hair: string; hairStyle: string; wheelchair?: boolean; glasses?: boolean; child?: boolean }> = {
  mia: { skin: '#F4C7A8', hair: '#17203A', hairStyle: 'bob' },
  sam: { skin: '#C68B59', hair: '#17203A', hairStyle: 'curly' },
  leo: { skin: '#E5B28A', hair: '#2B3A67', hairStyle: 'short', wheelchair: true },
  nadia: { skin: '#8D5524', hair: '#17203A', hairStyle: 'bun', glasses: true },
  arthur: { skin: '#F0C8B0', hair: '#D9E2EC', hairStyle: 'elder', glasses: true },
  toby: { skin: '#F6CFAF', hair: '#B8502A', hairStyle: 'tuft', child: true },
  mei: { skin: '#F2C9A5', hair: '#17203A', hairStyle: 'twin' },
  kofi: { skin: '#6F4327', hair: '#17203A', hairStyle: 'tall' },
};

function drawSetting(ctx: Canvas2DLike, frame: FrameState): void {
  const { worldWidth: W, worldHeight: H, setting, timeOfDay } = frame;
  const daylight = Math.sin(clamp(timeOfDay, 0, 1) * Math.PI);

  // Sky / Wall backdrop reacting to sun dial
  const topSky = mixColor('#17203A', setting.wallColor, 0.14 + daylight * 0.86);
  const lowSky = mixColor('#23325A', '#E9EEF2', 0.18 + daylight * 0.78);
  const grad = ctx.createLinearGradient(0, 0, 0, setting.horizonY);
  grad.addColorStop(0, topSky);
  grad.addColorStop(1, lowSky);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, setting.horizonY);

  // Night stars when sun dial is low or in space station
  if (daylight < 0.35 || setting.id === 'space_station') {
    ctx.save();
    ctx.fillStyle = '#FFD23F';
    const stars = [
      [140, 120], [320, 88], [520, 160], [790, 95], [1050, 140],
      [1290, 80], [1510, 150], [1740, 105], [910, 210], [1620, 240],
    ];
    for (const [sx, sy] of stars) {
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Sun or Moon
  const celestialAngle = clamp(timeOfDay, 0, 1) * Math.PI;
  const sunX = W * 0.12 + W * 0.76 * clamp(timeOfDay, 0, 1);
  const sunY = setting.horizonY - 80 - Math.sin(celestialAngle) * (setting.horizonY - 190);
  ctx.save();
  ctx.fillStyle = daylight > 0.3 ? '#FFD23F' : '#E9EEF2';
  ctx.beginPath();
  ctx.arc(sunX, sunY, daylight > 0.3 ? 52 : 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Setting-specific cut-paper backdrop elements
  ctx.save();
  if (setting.id === 'park' || setting.id === 'forest' || setting.id === 'playground') {
    ctx.fillStyle = mixColor('#1F3B4D', '#9BE3C3', 0.25 + daylight * 0.65);
    ctx.beginPath();
    ctx.moveTo(0, setting.horizonY);
    ctx.quadraticCurveTo(W * 0.25, setting.horizonY - 195, W * 0.55, setting.horizonY);
    ctx.quadraticCurveTo(W * 0.8, setting.horizonY - 145, W, setting.horizonY);
    ctx.closePath();
    ctx.fill();
  } else if (setting.id === 'beach') {
    ctx.fillStyle = mixColor('#1B3A63', '#2B45E8', 0.3 + daylight * 0.6);
    ctx.fillRect(0, setting.horizonY - 95, W, 95);
  } else if (setting.id === 'city_street' || setting.id === 'rooftop_garden') {
    ctx.fillStyle = mixColor('#131B30', '#8FA7C4', 0.2 + daylight * 0.55);
    const buildings = [
      [80, 310, 170], [280, 420, 210], [540, 260, 160],
      [760, 390, 230], [1050, 330, 190], [1310, 450, 240], [1610, 310, 210],
    ];
    for (const [bx, bh, bw] of buildings) {
      ctx.fillRect(bx, setting.horizonY - bh, bw, bh);
    }
  } else if (setting.id === 'classroom') {
    ctx.fillStyle = '#244A47';
    ctx.fillRect(580, 170, 760, 290);
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 8;
    ctx.strokeRect(580, 170, 760, 290);
  } else if (setting.id === 'stage_theatre') {
    ctx.fillStyle = '#FF5A4F';
    ctx.fillRect(0, 0, 180, setting.horizonY);
    ctx.fillRect(W - 180, 0, 180, setting.horizonY);
    ctx.fillRect(0, 0, W, 95);
  } else {
    // Cozy cut-paper window
    ctx.fillStyle = mixColor('#1E2A4A', '#E9EEF2', 0.2 + daylight * 0.78);
    ctx.fillRect(210, 150, 420, 310);
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 6;
    ctx.strokeRect(210, 150, 420, 310);
    ctx.beginPath();
    ctx.moveTo(420, 150);
    ctx.lineTo(420, 460);
    ctx.moveTo(210, 305);
    ctx.lineTo(630, 305);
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
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.quadraticCurveTo(0, 5, 10, 0);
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

function drawPaperCharacter(ctx: Canvas2DLike, a: ActorFrameState, unfold = 1): void {
  const s = a.scale;
  const flip = a.facing === 'left' ? -1 : 1;
  const traits = CHAR_TRAITS[a.assetId] ?? { skin: '#F4C7A8', hair: '#17203A', hairStyle: 'bob' };

  ctx.save();
  ctx.translate(a.foot.x, a.foot.y);

  // Soft cut-paper contact shadow
  ctx.fillStyle = 'rgba(23, 32, 58, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 46 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(flip * s, s * unfold);

  if (a.kind === 'animal') {
    const isCat = a.assetId === 'mochi_cat';
    const wag = Math.sin(a.bodyPhase * 10) * 0.35;
    const hop = a.bodyPose === 'walk' || a.bodyPose === 'jump' ? Math.abs(Math.sin(a.bodyPhase * 6)) * 14 : 0;
    ctx.translate(0, -hop);
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 4;

    ctx.fillStyle = a.primaryColor;
    ctx.beginPath();
    ctx.ellipse(0, -52, 46, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(-42, -62);
    ctx.rotate(-0.6 + wag);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-24, -18);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#17203A';
    ctx.fillRect(-26, -30, 12, 30);
    ctx.fillRect(14, -30, 12, 30);

    ctx.fillStyle = a.primaryColor;
    ctx.beginPath();
    ctx.arc(38, -76, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ears (pointed for cat, floppy for dog)
    ctx.fillStyle = a.accentColor;
    if (isCat) {
      ctx.beginPath();
      ctx.moveTo(22, -92);
      ctx.lineTo(30, -116);
      ctx.lineTo(40, -96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(24, -80, 9, 17, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#17203A';
    ctx.beginPath();
    ctx.arc(46, -80, 4, 0, Math.PI * 2);
    ctx.fill();
    drawMouth(ctx, a.mouthViseme, 52, -66, 0.65);
    ctx.restore();
    return;
  }

  // Humanoid cut-paper puppet
  const isWalking = a.bodyPose === 'walk';
  const isSitting = a.bodyPose === 'sit' || a.bodyPose === 'ride' || Boolean(traits.wheelchair);
  const isWorking = a.bodyPose === 'work' || a.bodyPose === 'read';
  const isWaving = a.bodyPose === 'wave';
  const isDancing = a.bodyPose === 'dance';
  const isJumping = a.bodyPose === 'jump';

  const walkSwing = isWalking && !traits.wheelchair ? Math.sin(a.bodyPhase * Math.PI * 2) * 0.55 : 0;
  const danceBounce = isDancing ? Math.abs(Math.sin(a.bodyPhase * 8)) * 18 : 0;
  const jumpLift = isJumping ? Math.sin(clamp(a.bodyPhase, 0, 1) * Math.PI) * 75 : 0;
  const sitDrop = isSitting && !traits.wheelchair ? 44 : 0;
  const bodyY = -jumpLift - danceBounce + sitDrop;

  ctx.translate(0, bodyY);
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Wheelchair back frame for Leo
  if (traits.wheelchair) {
    ctx.fillStyle = '#17203A';
    ctx.fillRect(-46, -150, 12, 90);
    ctx.fillRect(-42, -74, 88, 12);
  } else {
    // Legs
    ctx.save();
    ctx.translate(-12, -92);
    ctx.rotate(isSitting ? -1.35 : -walkSwing);
    ctx.fillStyle = '#17203A';
    ctx.fillRect(-9, 0, 18, 92);
    ctx.restore();

    ctx.save();
    ctx.translate(12, -92);
    ctx.rotate(isSitting ? -1.35 : walkSwing);
    ctx.fillStyle = '#243154';
    ctx.fillRect(-9, 0, 18, 92);
    ctx.restore();
  }

  // Torso tunic
  const torsoTop = traits.child ? -160 : -186;
  ctx.fillStyle = a.primaryColor;
  ctx.beginPath();
  ctx.moveTo(-36, torsoTop);
  ctx.lineTo(36, torsoTop);
  ctx.lineTo(44, -84);
  ctx.lineTo(-44, -84);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Accent scarf / collar
  ctx.fillStyle = a.accentColor;
  ctx.beginPath();
  ctx.ellipse(0, torsoTop + 2, 25, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wheelchair front wheel for Leo
  if (traits.wheelchair) {
    ctx.save();
    ctx.translate(-10, -44);
    ctx.rotate(isWalking ? a.bodyPhase * 4 : 0);
    ctx.fillStyle = '#E9EEF2';
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.lineTo(36, 0);
    ctx.moveTo(0, -36);
    ctx.lineTo(0, 36);
    ctx.stroke();
    ctx.restore();
  }

  // Front arm
  ctx.save();
  ctx.translate(22, torsoTop + 16);
  let armAngle = isWalking ? -walkSwing * 0.8 : 0.15;
  if (isWaving) armAngle = -2.2 + Math.sin(a.bodyPhase * 12) * 0.4;
  else if (isWorking) armAngle = -0.85 + Math.sin(a.bodyPhase * 14) * 0.12;
  else if (isDancing) armAngle = -1.6 + Math.sin(a.bodyPhase * 10) * 0.7;
  else if (a.bodyPose === 'knock') armAngle = -1.2 + Math.sin(a.bodyPhase * 18) * 0.25;
  else if (a.bodyPose === 'drink') armAngle = -1.8;
  ctx.rotate(armAngle);
  ctx.fillStyle = a.primaryColor;
  ctx.fillRect(-8, 0, 16, 68);
  ctx.strokeRect(-8, 0, 16, 68);
  ctx.restore();

  // Head
  const headY = torsoTop - 42;
  const headTilt = isDancing ? Math.sin(a.bodyPhase * 8) * 0.12 : 0;
  ctx.save();
  ctx.translate(0, headY);
  ctx.rotate(headTilt);
  ctx.fillStyle = traits.skin;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rosy cheek
  ctx.fillStyle = 'rgba(255, 90, 79, 0.28)';
  ctx.beginPath();
  ctx.ellipse(22, 6, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair by style
  ctx.fillStyle = traits.hair;
  if (traits.hairStyle === 'bun') {
    ctx.beginPath();
    ctx.arc(-28, -28, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (traits.hairStyle === 'twin') {
    ctx.beginPath();
    ctx.arc(-34, -18, 13, 0, Math.PI * 2);
    ctx.arc(26, -24, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, -8, 39, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes & glasses
  ctx.fillStyle = '#17203A';
  ctx.beginPath();
  ctx.arc(10, -4, 4.5, 0, Math.PI * 2);
  ctx.arc(24, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  if (traits.glasses) {
    ctx.strokeStyle = '#17203A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(10, -4, 9, 0, Math.PI * 2);
    ctx.arc(24, -4, 9, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Independent mouth channel
  drawMouth(ctx, a.mouthViseme, 16, 15, 0.9);
  ctx.restore();
  ctx.restore();
}

function drawPaperProp(ctx: Canvas2DLike, a: ActorFrameState, unfold = 1): void {
  const s = a.scale;
  ctx.save();
  ctx.translate(a.foot.x, a.foot.y);
  ctx.scale(s, s * unfold);
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = 4;

  if (a.kind !== 'flying') {
    ctx.fillStyle = 'rgba(23, 32, 58, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 0, (a.width / s) * 0.44, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (a.assetId) {
    case 'desk':
    case 'table': {
      ctx.fillStyle = '#17203A';
      ctx.fillRect(-115, -110, 14, 110);
      ctx.fillRect(101, -110, 14, 110);
      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(-130, -125, 260, 22);
      ctx.strokeRect(-130, -125, 260, 22);
      if (a.assetId === 'desk') {
        ctx.fillStyle = '#E9EEF2';
        ctx.fillRect(-10, -172, 74, 46);
        ctx.strokeRect(-10, -172, 74, 46);
        ctx.fillStyle = '#9BE3C3';
        ctx.fillRect(-2, -164, 58, 30);
      }
      break;
    }
    case 'chair':
    case 'sofa':
    case 'bench': {
      const w = a.assetId === 'chair' ? 120 : 270;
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
      ctx.fillStyle = '#17203A';
      ctx.fillRect(-85, -330, 170, 330);
      const leafW = 148 * (1 - a.propState.doorOpen * 0.72);
      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(-74, -318, leafW, 314);
      ctx.strokeRect(-74, -318, leafW, 314);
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
    case 'bike': {
      ctx.fillStyle = '#E9EEF2';
      ctx.beginPath();
      ctx.arc(-62, -38, 36, 0, Math.PI * 2);
      ctx.arc(62, -38, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = a.primaryColor;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-62, -38);
      ctx.lineTo(-6, -92);
      ctx.lineTo(54, -92);
      ctx.lineTo(62, -38);
      ctx.moveTo(-6, -92);
      ctx.lineTo(8, -38);
      ctx.stroke();
      break;
    }
    case 'tree': {
      ctx.fillStyle = a.accentColor;
      ctx.fillRect(-22, -135, 44, 135);
      ctx.strokeRect(-22, -135, 44, 135);
      ctx.fillStyle = a.primaryColor;
      ctx.beginPath();
      ctx.arc(0, -210, 96, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'paper_bird':
    case 'paper_plane': {
      const flap = Math.sin(a.bodyPhase * 9) * 18;
      ctx.fillStyle = a.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-44, -30);
      ctx.lineTo(46, -36);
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
    case 'paper_cloud': {
      ctx.fillStyle = a.primaryColor;
      ctx.beginPath();
      ctx.arc(-42, -36, 30, 0, Math.PI * 2);
      ctx.arc(0, -52, 42, 0, Math.PI * 2);
      ctx.arc(46, -36, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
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
  const style: BubbleStyle = a.bubbleStyle ?? 'paper';
  ctx.save();
  ctx.font = style === 'poster' ? 'bold 34px sans-serif' : 'bold 28px sans-serif';
  const text = a.speechText;
  const padX = 26;
  const measured = ctx.measureText(text).width;
  const boxW = Math.min(580, Math.max(130, measured + padX * 2));
  const boxH = style === 'poster' ? 76 : 64;
  const bx = clamp(a.foot.x - boxW / 2, 24, 1920 - boxW - 24);
  const by = Math.max(24, a.bounds.y - boxH - 28);

  // Paper shadow
  ctx.fillStyle = 'rgba(23, 32, 58, 0.22)';
  ctx.fillRect(bx + 6, by + 6, boxW, boxH);

  // Style-specific fill & border
  const bgMap: Record<BubbleStyle, string> = {
    paper: '#E9EEF2',
    shout: '#FFD23F',
    thought: '#E9EEF2',
    whisper: '#E9EEF2',
    comic: '#9BE3C3',
    ribbon: '#2B45E8',
    stamp: '#FF5A4F',
    poster: '#17203A',
  };
  const fgMap: Record<BubbleStyle, string> = {
    paper: '#17203A',
    shout: '#17203A',
    thought: '#17203A',
    whisper: '#17203A',
    comic: '#17203A',
    ribbon: '#FFFFFF',
    stamp: '#17203A',
    poster: '#FFD23F',
  };

  ctx.fillStyle = bgMap[style];
  ctx.strokeStyle = '#17203A';
  ctx.lineWidth = style === 'shout' ? 6 : 4;
  if (style === 'whisper') ctx.setLineDash([8, 6]);
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);
  ctx.setLineDash([]);

  const tailX = clamp(a.foot.x, bx + 24, bx + boxW - 24);
  if (style === 'thought') {
    ctx.beginPath();
    ctx.arc(tailX, by + boxH + 10, 7, 0, Math.PI * 2);
    ctx.arc(tailX - 6, by + boxH + 22, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (style !== 'poster' && style !== 'ribbon') {
    ctx.beginPath();
    ctx.moveTo(tailX - 12, by + boxH);
    ctx.lineTo(tailX, by + boxH + 18);
    ctx.lineTo(tailX + 12, by + boxH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = fgMap[style];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + boxW / 2, by + boxH / 2 + 1, boxW - 20);
  ctx.restore();
}

function drawTransitionOverlay(ctx: Canvas2DLike, frame: FrameState, outW: number, outH: number): void {
  const tr = frame.transitionOverlay;
  if (!tr || tr.kind === 'cut' || tr.progress >= 1) return;
  const p = clamp(tr.progress, 0, 1);

  ctx.save();
  if (tr.kind === 'pageTurn') {
    const foldX = outW * (1 - p);
    ctx.fillStyle = '#E9EEF2';
    ctx.fillRect(0, 0, foldX, outH);
    ctx.fillStyle = 'rgba(23, 32, 58, 0.22)';
    ctx.fillRect(foldX, 0, 26, outH);
  } else if (tr.kind === 'curtain') {
    const half = (outW / 2) * (1 - p);
    ctx.fillStyle = '#FF5A4F';
    ctx.fillRect(0, 0, half, outH);
    ctx.fillRect(outW - half, 0, half, outH);
  } else if (tr.kind === 'slide') {
    ctx.fillStyle = '#17203A';
    ctx.fillRect(0, 0, outW, outH * (1 - p));
  } else if (tr.kind === 'iris') {
    ctx.fillStyle = '#17203A';
    ctx.globalAlpha = 1 - p;
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.restore();
}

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

  const scaleX = outW / frame.camera.width;
  const scaleY = outH / frame.camera.height;
  ctx.scale(scaleX, scaleY);
  ctx.translate(-frame.camera.x, -frame.camera.y);

  drawSetting(ctx, frame);

  for (const a of frame.actors) {
    if (!a.visible) continue;
    const unfold = frame.unfoldProgress?.[a.id] ?? 1;

    const img = a.spriteFile ? assets[a.spriteFile] : undefined;
    if (img && img.width > 0 && img.height > 0 && img.complete !== false) {
      const fc = Math.max(1, a.frameCount);
      const fw = Math.floor(img.width / fc);
      const fh = img.height;
      const idx = Math.floor(a.bodyPhase * 8) % fc;
      const hop = a.bodyPose === 'walk' && fc === 1 ? Math.abs(Math.sin(a.bodyPhase * Math.PI * 2)) * 16 : 0;

      ctx.save();
      ctx.translate(a.foot.x, a.foot.y - hop);
      ctx.scale(a.facing === 'left' ? -1 : 1, unfold);
      ctx.drawImage(img, idx * fw, 0, fw, fh, -a.width / 2, -a.height, a.width, a.height);
      ctx.restore();
    } else if (a.kind === 'character' || a.kind === 'animal') {
      drawPaperCharacter(ctx, a, unfold);
    } else {
      drawPaperProp(ctx, a, unfold);
    }

    if (frame.selectedActorId && frame.selectedActorId === a.id) {
      ctx.save();
      ctx.strokeStyle = '#FF5A4F';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(a.bounds.x - 6, a.bounds.y - 6, a.bounds.width + 12, a.bounds.height + 12);
      ctx.restore();
    }
  }

  // Translucent magnetic drop ghost preview (only during interactive drag)
  if (frame.ghostActor) {
    ctx.save();
    ctx.globalAlpha = 0.48;
    drawPaperCharacter(ctx, frame.ghostActor, 1);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#2B45E8';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    ctx.strokeRect(
      frame.ghostActor.bounds.x - 8,
      frame.ghostActor.bounds.y - 8,
      frame.ghostActor.bounds.width + 16,
      frame.ghostActor.bounds.height + 16
    );
    ctx.restore();
  }

  // Speech bubbles on top
  for (const a of frame.actors) {
    if (a.visible && a.speechText) {
      drawSpeechBubble(ctx, a);
    }
  }

  ctx.restore();

  // Scene transition overlay in output space
  drawTransitionOverlay(ctx, frame, outW, outH);
}
