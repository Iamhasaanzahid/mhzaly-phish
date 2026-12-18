import type { AnalysisResult, Language } from './types';
import { CATEGORY_COLORS, VERDICT_META } from './copy';
import { defangIndicator, defangText } from './defang';
import { getUi, localized, secondaryLocalized } from './i18n';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

const SANS = '"Space Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const URDU = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif';

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Plain-text summary for sharing/copying. Every URL, domain and IP is defanged
 * so the shared text cannot be clicked by accident.
 */
export function buildShareText(result: AnalysisResult, lang: Language): string {
  const ui = getUi(lang);
  const lines: string[] = [];
  lines.push(`MHZALY · ${result.verdict} (${result.score}/100)`);
  lines.push(defangText(localized(result.headline, lang)));
  const secondaryHeadline = secondaryLocalized(result.headline, lang);
  if (secondaryHeadline.text) lines.push(defangText(secondaryHeadline.text));
  lines.push('');
  lines.push(ui.why);
  result.reasons.forEach((reason, index) => {
    lines.push(
      `${index + 1}. ${defangText(oneLine(localized(reason.text, lang)))} [${reason.ruleId} +${reason.points}]`,
    );
  });
  lines.push('');
  lines.push(`${ui.whatToDo}: ${defangText(oneLine(localized(result.advice, lang)))}`);
  if (result.indicators.length > 0) {
    const shown = result.indicators.slice(0, 6).map(defangIndicator);
    const extra = result.indicators.length > 6 ? ` (+${result.indicators.length - 6} more)` : '';
    lines.push('');
    lines.push(`Indicators: ${shown.join(', ')}${extra}`);
  }
  lines.push('');
  if (result.simulated) lines.push('SIMULATED demo — not a real analysis.');
  lines.push('Check yours: mhzaly.pages.dev');
  lines.push('Built for Banao Express');
  return lines.join('\n');
}

/** Wrap text to maxWidth using the current ctx font; returns at most maxLines with ellipsis. */
export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = oneLine(text);
  if (!clean || maxLines <= 0) return [];
  const words = clean.split(' ');
  const all: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      all.push(current);
      current = word;
    }
  }
  if (current) all.push(current);
  if (all.length <= maxLines) return all;
  const kept = all.slice(0, maxLines);
  let last = `${kept[maxLines - 1]}…`;
  while (last.length > 1 && ctx.measureText(last).width > maxWidth) {
    last = `${last.slice(0, -2).trimEnd()}…`;
  }
  kept[maxLines - 1] = last;
  return kept;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = oneLine(text);
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let fitted = `${clean}…`;
  while (fitted.length > 1 && ctx.measureText(fitted).width > maxWidth) {
    fitted = `${fitted.slice(0, -2).trimEnd()}…`;
  }
  return fitted;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawEmblem(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  const hex = () => {
    ctx.beginPath();
    ctx.moveTo(24, 3.5);
    ctx.lineTo(41.5, 13.2);
    ctx.lineTo(41.5, 34.8);
    ctx.lineTo(24, 44.5);
    ctx.lineTo(6.5, 34.8);
    ctx.lineTo(6.5, 13.2);
    ctx.closePath();
  };
  hex();
  ctx.fillStyle = 'rgba(0,240,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = '#00F0FF';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(24, 9.5);
  ctx.lineTo(36, 16);
  ctx.lineTo(36, 30.2);
  ctx.lineTo(24, 37.8);
  ctx.lineTo(12, 30.2);
  ctx.lineTo(12, 16);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(0,240,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(15.5, 30);
  ctx.lineTo(15.5, 19);
  ctx.lineTo(24, 24.7);
  ctx.lineTo(32.5, 19);
  ctx.lineTo(32.5, 30);
  ctx.strokeStyle = '#EAFBFF';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(24, 24.2, 2, 0, Math.PI * 2);
  ctx.fillStyle = '#00F0FF';
  ctx.fill();
  ctx.restore();
}

/** Draw the 1080×1350 share card. Pure canvas calls, no DOM access beyond ctx. */
export function drawShareCard(
  ctx: CanvasRenderingContext2D,
  result: AnalysisResult,
  lang: Language,
): void {
  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  const ui = getUi(lang);
  const meta = VERDICT_META[result.verdict];
  const isRtl = lang === 'urdu';
  const pad = 72;
  const leftX = pad;
  const rightX = W - pad;
  const innerW = W - pad * 2;
  const textX = isRtl ? rightX : leftX;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // Background
  ctx.fillStyle = '#05080F';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.86, 20, 20, W * 0.86, 20, 720);
  glow.addColorStop(0, 'rgba(0,240,255,0.14)');
  glow.addColorStop(0.55, 'rgba(0,240,255,0.03)');
  glow.addColorStop(1, 'rgba(0,240,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle war-room grid
  ctx.strokeStyle = 'rgba(0,240,255,0.045)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }

  // Verdict color bar
  ctx.fillStyle = meta.color;
  ctx.fillRect(0, 0, W, 14);

  // Header
  drawEmblem(ctx, leftX, 46, 60);
  const brandX = leftX + 80;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.font = `700 40px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('MHZALY', brandX, 90);
  ctx.fillStyle = '#8194AD';
  ctx.font = isRtl ? `500 21px ${URDU}` : `500 17px ${MONO}`;
  ctx.fillText(ui.cardTagline, brandX + (isRtl ? 2 : 0), isRtl ? 126 : 122);

  ctx.textAlign = 'right';
  ctx.font = `600 17px ${MONO}`;
  ctx.fillStyle = '#00F0FF';
  ctx.fillText('No login · Browser-first', rightX, 86);
  ctx.fillStyle = '#8194AD';
  ctx.font = `500 16px ${MONO}`;
  ctx.fillText('Built for Banao Express', rightX, 116);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 162);
  ctx.lineTo(W - pad, 162);
  ctx.stroke();

  // Verdict label
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.font = isRtl ? `600 24px ${URDU}` : `600 18px ${MONO}`;
  ctx.fillStyle = '#8194AD';
  ctx.fillText(
    `${ui.cardVerdict} · ${result.inputKind}`,
    textX,
    isRtl ? 198 : 208,
  );

  // Big verdict word
  ctx.fillStyle = meta.color;
  if (isRtl) {
    ctx.font = `700 72px ${URDU}`;
    ctx.fillText(meta.urduLabel, textX, 334);
  } else {
    ctx.font = `800 92px ${SANS}`;
    ctx.fillText(meta.label, textX, 302);
  }

  // Score, opposite side
  const scoreX = isRtl ? leftX : rightX;
  const scoreText = String(result.score);
  ctx.direction = 'ltr';
  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.font = `800 100px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(scoreText, scoreX, 298);
  const scoreW = ctx.measureText(scoreText).width;
  ctx.font = `500 22px ${MONO}`;
  ctx.fillStyle = '#8194AD';
  if (isRtl) {
    ctx.textAlign = 'left';
    ctx.fillText('/100', scoreX + scoreW + 10, 296);
  } else {
    ctx.textAlign = 'right';
    ctx.fillText('/100', scoreX - scoreW - 10, 296);
  }

  // Headline (primary, max 2 lines)
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.font = isRtl ? `600 34px ${URDU}` : `700 40px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  const headlineLines = wrapLines(ctx, localized(result.headline, lang), innerW, 2);
  const headlineLineHeight = isRtl ? 48 : 44;
  let headlineY = isRtl ? 412 : 376;
  for (const line of headlineLines) {
    ctx.fillText(line, textX, headlineY);
    headlineY += headlineLineHeight;
  }

  // Secondary headline in English (non-Urdu cards only; Urdu cards stay compact)
  const secondary = secondaryLocalized(result.headline, lang);
  if (!isRtl && secondary.text) {
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = `500 25px ${SANS}`;
    ctx.fillStyle = '#9FB1C8';
    const secondaryY = headlineLines.length >= 2 ? 484 : 470;
    ctx.fillText(fitText(ctx, secondary.text, innerW), leftX, secondaryY);
  }

  // Risk bar
  const barY = 502;
  const barH = 14;
  roundRectPath(ctx, leftX, barY, innerW, barH, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  const fillW = Math.max((result.score / 100) * innerW, 14);
  roundRectPath(ctx, leftX, barY, fillW, barH, 7);
  ctx.fillStyle = meta.color;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(leftX + innerW * 0.25, barY - 3, 1.5, barH + 6);
  ctx.fillRect(leftX + innerW * 0.5, barY - 3, 1.5, barH + 6);

  // Reasons label
  ctx.fillStyle = '#00F0FF';
  if (isRtl) {
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.font = `600 24px ${URDU}`;
    ctx.fillText(ui.cardWhy(result.reasons.length), rightX, 558);
  } else {
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = `600 18px ${MONO}`;
    ctx.fillText(ui.cardWhy(result.reasons.length), leftX, 552);
  }

  // Reason boxes
  const reasons = result.reasons.slice(0, 3);
  const boxX = pad;
  const boxW = innerW;
  const boxH = isRtl ? 146 : 152;
  const gap = isRtl ? 6 : 10;
  let boxY = isRtl ? 574 : 572;
  reasons.forEach((reason, index) => {
    const finding = result.findings.find((item) => item.id === reason.findingId);
    const categoryColor = CATEGORY_COLORS[finding?.category ?? 'observation'] ?? '#00F0FF';
    roundRectPath(ctx, boxX, boxY, boxW, boxH, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Category strip
    roundRectPath(ctx, boxX, boxY + 22, 6, boxH - 44, 3);
    ctx.fillStyle = categoryColor;
    ctx.fill();

    // Top row: number + rule id + points
    const innerPad = 26;
    const topBaseline = boxY + (isRtl ? 36 : 40);
    ctx.direction = 'ltr';
    ctx.font = `700 18px ${MONO}`;
    ctx.fillStyle = '#00F0FF';
    ctx.textAlign = 'left';
    ctx.fillText(`${String(index + 1).padStart(2, '0')}`, boxX + innerPad, topBaseline);
    ctx.fillStyle = '#EAF1FB';
    ctx.fillText(reason.ruleId, boxX + innerPad + 40, topBaseline);
    ctx.textAlign = 'right';
    ctx.font = `600 16px ${MONO}`;
    ctx.fillStyle = reason.points > 0 ? '#9FB1C8' : '#8194AD';
    ctx.fillText(`+${reason.points} PTS`, boxX + boxW - innerPad, topBaseline);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(boxX + innerPad + 126, boxY + (isRtl ? 42 : 44));
    ctx.lineTo(boxX + boxW - innerPad, boxY + (isRtl ? 42 : 44));
    ctx.stroke();

    // Reason text
    const reasonText = defangText(oneLine(localized(reason.text, lang)));
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.font = isRtl ? `500 22px ${URDU}` : `500 26px ${SANS}`;
    ctx.fillStyle = '#F2F7FD';
    const textMaxW = boxW - innerPad * 2;
    const lines = wrapLines(ctx, reasonText, textMaxW, isRtl ? 2 : 3);
    let lineY = boxY + (isRtl ? 80 : 78);
    for (const line of lines) {
      ctx.fillText(line, isRtl ? boxX + boxW - innerPad : boxX + innerPad, lineY);
      lineY += isRtl ? 36 : 30;
    }
    boxY += boxH + gap;
  });

  // Advice
  ctx.fillStyle = '#00F0FF';
  if (isRtl) {
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.font = `600 22px ${URDU}`;
    ctx.fillText(ui.cardAdvice, rightX, 1072);
  } else {
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = `600 18px ${MONO}`;
    ctx.fillText(ui.cardAdvice, leftX, 1088);
  }
  ctx.font = isRtl ? `500 20px ${URDU}` : `500 24px ${SANS}`;
  ctx.fillStyle = '#C9D6E6';
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  const adviceLines = wrapLines(
    ctx,
    defangText(oneLine(localized(result.advice, lang))),
    innerW,
    3,
  );
  let adviceY = isRtl ? 1118 : 1122;
  for (const line of adviceLines) {
    ctx.fillText(line, textX, adviceY);
    adviceY += isRtl ? 36 : 31;
  }

  // Indicators (defanged)
  if (result.indicators.length > 0) {
    ctx.direction = 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.font = `500 19px ${MONO}`;
    ctx.fillStyle = '#8194AD';
    const shown = result.indicators.slice(0, 4).map(defangIndicator).join('  ·  ');
    const extra = result.indicators.length > 4 ? `  +${result.indicators.length - 4}` : '';
    ctx.fillText(fitText(ctx, `${shown}${extra}`, innerW), textX, 1238);
  }

  // Footer
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(pad, 1258);
  ctx.lineTo(W - pad, 1258);
  ctx.stroke();
  ctx.direction = 'ltr';
  ctx.font = `500 18px ${MONO}`;
  ctx.fillStyle = '#8194AD';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillText('Built for Banao Express', isRtl ? rightX : leftX, 1296);
  ctx.fillStyle = '#00F0FF';
  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.fillText(ui.cardFooter, isRtl ? leftX : rightX, 1296);
  ctx.restore();
}

/** Create a PNG blob of the share card, waiting for webfonts first. */
export async function createShareCardBlob(
  result: AnalysisResult,
  lang: Language,
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    if (document.fonts?.load) {
      await Promise.all([
        document.fonts.load(`700 40px "Space Grotesk"`).catch(() => undefined),
        document.fonts.load(`500 24px "JetBrains Mono"`).catch(() => undefined),
        document.fonts.load(`600 32px "Noto Nastaliq Urdu"`).catch(() => undefined),
      ]);
    }
    if (document.fonts?.ready) await document.fonts.ready;
  } catch {
    // Font loading is best-effort; canvas falls back to system fonts.
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SHARE_CARD_WIDTH;
    canvas.height = SHARE_CARD_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.toBlob !== 'function') return null;
    drawShareCard(ctx, result, lang);
    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  } catch {
    return null;
  }
}
