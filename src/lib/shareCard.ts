import type { AnalysisResult, Language } from './types';
import { CATEGORY_COLORS, VERDICT_META } from './copy';
import { defangIndicator, defangText } from './defang';
import { getUi, localized, secondaryLocalized } from './i18n';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;
export const SHARE_CARD_PAD = 72;
export const SHARE_CARD_INNER_WIDTH = SHARE_CARD_WIDTH - SHARE_CARD_PAD * 2;
export const SHARE_CARD_VERDICT_SIZE = 96;
export const SHARE_CARD_REASON_SIZE = 44;
export const SHARE_CARD_REASON_MAX_LINES = 3;
export const SHARE_CARD_REASON_LINE_HEIGHT = 54;
export const SHARE_CARD_REASON_RTL_LINE_HEIGHT = 60;
export const SHARE_CARD_FOOTER = 'Checked with MHZALY';
export const SHARE_CARD_SITE = 'mhzaly-phish.pages.dev';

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
  lines.push(`${SHARE_CARD_FOOTER} · ${SHARE_CARD_SITE}`);
  return lines.join('\n');
}

/**
 * Pre-written "Forward to family" text: Roman Urdu advice line + verdict,
 * defanged indicators and the MHZALY site URL.
 */
export function buildForwardText(result: AnalysisResult): string {
  const verdict = `${result.verdict} (${result.score}/100)`;
  const romanLine = defangText(oneLine(`MHZALY check: ${verdict}. ${result.advice.roman}`));
  const lines = [romanLine];
  if (result.indicators.length > 0) {
    const shown = result.indicators.slice(0, 4).map((indicator) => defangIndicator(indicator));
    const extra = result.indicators.length > 4 ? ` (+${result.indicators.length - 4} more)` : '';
    lines.push(`Indicators (defanged): ${shown.join(', ')}${extra}`);
  }
  lines.push(`Khud check karein: https://${SHARE_CARD_SITE}`);
  return lines.join('\n');
}

/**
 * Wrap text to maxWidth using the current ctx font; returns at most maxLines
 * with ellipsis. Very long unbroken tokens (URLs, IDs) are hard-broken so a
 * single word can never overflow the card.
 */
export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = oneLine(text);
  if (!clean || maxLines <= 0 || maxWidth <= 0) return [];
  const all: string[] = [];
  let current = '';
  const pushLine = (line: string) => {
    if (line) all.push(line);
  };

  for (const rawWord of clean.split(' ')) {
    if (!rawWord) continue;
    if (ctx.measureText(rawWord).width <= maxWidth) {
      const candidate = current ? `${current} ${rawWord}` : rawWord;
      if (!current || ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        pushLine(current);
        current = rawWord;
      }
      continue;
    }

    // The word itself is wider than the box: hard-break it by characters.
    let remainder = rawWord;
    const chunks: string[] = [];
    while (remainder.length > 1 && ctx.measureText(remainder).width > maxWidth) {
      let cut = remainder.length - 1;
      while (cut > 1 && ctx.measureText(remainder.slice(0, cut)).width > maxWidth) cut -= 1;
      chunks.push(remainder.slice(0, cut));
      remainder = remainder.slice(cut);
    }
    if (remainder) chunks.push(remainder);
    if (chunks.length === 0) continue;
    if (current) {
      pushLine(current);
      current = '';
    }
    for (let index = 0; index < chunks.length - 1; index += 1) {
      const chunk = chunks[index];
      if (chunk) pushLine(chunk);
    }
    current = chunks[chunks.length - 1] ?? '';
  }
  if (current) pushLine(current);
  if (all.length === 0) return [];

  if (all.length <= maxLines) return all;
  const kept = all.slice(0, maxLines);
  let last = `${kept[maxLines - 1] ?? ''}…`;
  while (last.length > 1 && ctx.measureText(last).width > maxWidth) {
    last = `${last.slice(0, -2).trimEnd()}…`;
  }
  kept[maxLines - 1] = last;
  return kept;
}

export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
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

export interface ShareCardReasonLayout {
  index: number;
  ruleId: string;
  points: number;
  categoryColor: string;
  lines: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  lineHeight: number;
  firstBaseline: number;
  lastBaseline: number;
}

export interface ShareCardLayout {
  width: number;
  height: number;
  pad: number;
  innerWidth: number;
  bandHeight: number;
  reasons: ShareCardReasonLayout[];
  adviceLines: string[];
  adviceFirstBaseline: number;
  adviceLineHeight: number;
  footerDividerY: number;
  footerBaseline: number;
  reasonsEndY: number;
}

/**
 * Pure-ish layout for the share card: uses ctx.measureText with the correct
 * fonts, returns exact boxes and wrapped lines. Tests use it to assert that
 * long reasons never leave their boxes and never overlap the footer.
 */
export function layoutShareCard(
  ctx: CanvasRenderingContext2D,
  result: AnalysisResult,
  lang: Language,
): ShareCardLayout {
  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  const pad = SHARE_CARD_PAD;
  const innerW = SHARE_CARD_INNER_WIDTH;
  const isRtl = lang === 'urdu';
  const boxX = pad;
  const reasonsStartY = 472;
  const reasonGap = 16;
  const reasonInnerPad = 26;
  const lineHeight = isRtl ? SHARE_CARD_REASON_RTL_LINE_HEIGHT : SHARE_CARD_REASON_LINE_HEIGHT;
  const firstBaselineOffset = 96;
  const bottomPad = 26;

  const reasons: ShareCardReasonLayout[] = [];
  let y = reasonsStartY;
  result.reasons.slice(0, 2).forEach((reason, index) => {
    const finding = result.findings.find((item) => item.id === reason.findingId);
    const categoryColor = CATEGORY_COLORS[finding?.category ?? 'observation'] ?? '#00F0FF';
    const reasonText = defangText(oneLine(localized(reason.text, lang)));

    ctx.save();
    ctx.font = isRtl ? `500 ${SHARE_CARD_REASON_SIZE}px ${URDU}` : `600 ${SHARE_CARD_REASON_SIZE}px ${SANS}`;
    const lines = wrapLines(ctx, reasonText, innerW - reasonInnerPad * 2, SHARE_CARD_REASON_MAX_LINES);
    ctx.restore();
    const lineCount = Math.max(1, lines.length);
    const height = firstBaselineOffset + (lineCount - 1) * lineHeight + bottomPad;
    const firstBaseline = y + firstBaselineOffset;
    reasons.push({
      index,
      ruleId: reason.ruleId,
      points: reason.points,
      categoryColor,
      lines,
      x: boxX,
      y,
      width: innerW,
      height,
      lineHeight,
      firstBaseline,
      lastBaseline: firstBaseline + (lineCount - 1) * lineHeight,
    });
    y += height + reasonGap;
  });

  const reasonsEndY = reasons.length ? y - reasonGap : reasonsStartY;

  ctx.save();
  ctx.font = isRtl ? `500 25px ${URDU}` : `500 27px ${SANS}`;
  const adviceLines = wrapLines(
    ctx,
    defangText(oneLine(localized(result.advice, lang))),
    innerW,
    2,
  );
  ctx.restore();

  return {
    width: W,
    height: H,
    pad,
    innerWidth: innerW,
    bandHeight: 18,
    reasons,
    adviceLines,
    adviceFirstBaseline: 1082,
    adviceLineHeight: 36,
    footerDividerY: 1236,
    footerBaseline: 1288,
    reasonsEndY,
  };
}

/** Draw the 1080×1350 share card. Pure canvas calls, no DOM access beyond ctx. */
export function drawShareCard(
  ctx: CanvasRenderingContext2D,
  result: AnalysisResult,
  lang: Language,
): void {
  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  const pad = SHARE_CARD_PAD;
  const innerW = SHARE_CARD_INNER_WIDTH;
  const ui = getUi(lang);
  const meta = VERDICT_META[result.verdict];
  const isRtl = lang === 'urdu';
  const leftX = pad;
  const rightX = W - pad;
  const textX = isRtl ? rightX : leftX;
  const layout = layoutShareCard(ctx, result, lang);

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
  ctx.strokeStyle = 'rgba(0,240,255,0.04)';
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

  // Verdict color band across the top
  ctx.fillStyle = meta.color;
  ctx.fillRect(0, 0, W, layout.bandHeight);

  // Header
  drawEmblem(ctx, leftX, 62, 62);
  const brandX = leftX + 80;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.font = `700 46px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('MHZALY', brandX, 104);
  ctx.fillStyle = '#8194AD';
  ctx.font = isRtl ? `500 18px ${URDU}` : `500 17px ${MONO}`;
  ctx.fillText(ui.cardTagline, brandX + (isRtl ? 2 : 0), 138);

  ctx.textAlign = 'right';
  ctx.font = `600 17px ${MONO}`;
  ctx.fillStyle = '#00F0FF';
  ctx.fillText(ui.builtFor, rightX, 104);
  ctx.fillStyle = '#8194AD';
  ctx.font = `500 15px ${MONO}`;
  ctx.fillText(ui.brandTagline, rightX, 132);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 160);
  ctx.lineTo(W - pad, 160);
  ctx.stroke();

  // Verdict label
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.font = isRtl ? `600 22px ${URDU}` : `600 18px ${MONO}`;
  ctx.fillStyle = '#8194AD';
  ctx.fillText(`${ui.cardVerdict} · ${result.inputKind}`, textX, 204);

  // Big verdict word at 96px
  ctx.fillStyle = meta.color;
  ctx.font = isRtl ? `700 ${SHARE_CARD_VERDICT_SIZE}px ${URDU}` : `800 ${SHARE_CARD_VERDICT_SIZE}px ${SANS}`;
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  const scoreText = String(result.score);
  ctx.font = `800 82px ${SANS}`;
  const scoreWidth = ctx.measureText(scoreText).width;
  ctx.font = `500 24px ${MONO}`;
  const scoreUnitWidth = ctx.measureText('/100').width;
  const verdictMaxWidth = innerW - scoreWidth - scoreUnitWidth - 52;
  ctx.fillStyle = meta.color;
  ctx.font = isRtl ? `700 ${SHARE_CARD_VERDICT_SIZE}px ${URDU}` : `800 ${SHARE_CARD_VERDICT_SIZE}px ${SANS}`;
  const verdictWord = isRtl ? meta.urduLabel : meta.label;
  ctx.fillText(fitText(ctx, verdictWord, Math.max(240, verdictMaxWidth)), textX, 300);

  // Score block (always LTR)
  ctx.direction = 'ltr';
  ctx.textAlign = 'right';
  ctx.font = `500 16px ${MONO}`;
  ctx.fillStyle = '#8194AD';
  ctx.fillText(ui.scoreLabel, rightX, 204);
  ctx.font = `800 82px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(scoreText, rightX, 300);
  ctx.font = `500 24px ${MONO}`;
  ctx.fillStyle = '#8194AD';
  ctx.fillText('/100', rightX - scoreWidth - 8, 300);

  // Headline (one line, defanged-friendly)
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.font = isRtl ? `600 34px ${URDU}` : `700 34px ${SANS}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    fitText(ctx, defangText(localized(result.headline, lang)), innerW),
    textX,
    352,
  );

  // Risk bar with 25/50 markers
  const barY = 384;
  const barH = 12;
  roundRectPath(ctx, leftX, barY, innerW, barH, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  const fillW = Math.max((result.score / 100) * innerW, 14);
  roundRectPath(ctx, leftX, barY, fillW, barH, 6);
  ctx.fillStyle = meta.color;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(leftX + innerW * 0.25, barY - 3, 1.5, barH + 6);
  ctx.fillRect(leftX + innerW * 0.5, barY - 3, 1.5, barH + 6);

  // Reasons label
  ctx.fillStyle = '#00F0FF';
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.font = isRtl ? `600 22px ${URDU}` : `600 18px ${MONO}`;
  ctx.fillText(ui.cardWhy(layout.reasons.length), textX, 452);

  // Reason boxes (up to 2, 44px auto-wrapped, defanged)
  for (const reason of layout.reasons) {
    roundRectPath(ctx, reason.x, reason.y, reason.width, reason.height, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Category strip
    roundRectPath(ctx, reason.x, reason.y + 22, 6, reason.height - 44, 3);
    ctx.fillStyle = reason.categoryColor;
    ctx.fill();

    // Top row (LTR metadata)
    ctx.direction = 'ltr';
    ctx.font = `700 19px ${MONO}`;
    ctx.fillStyle = '#00F0FF';
    ctx.textAlign = 'left';
    ctx.fillText(String(reason.index + 1).padStart(2, '0'), reason.x + 26, reason.y + 34);
    ctx.fillStyle = '#EAF1FB';
    ctx.fillText(reason.ruleId, reason.x + 66, reason.y + 34);
    ctx.textAlign = 'right';
    ctx.font = `600 16px ${MONO}`;
    ctx.fillStyle = reason.points > 0 ? '#9FB1C8' : '#8194AD';
    ctx.fillText(`+${reason.points} PTS`, reason.x + reason.width - 26, reason.y + 34);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(reason.x + 26, reason.y + 48);
    ctx.lineTo(reason.x + reason.width - 26, reason.y + 48);
    ctx.stroke();

    // Reason lines
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.font = isRtl
      ? `500 ${SHARE_CARD_REASON_SIZE}px ${URDU}`
      : `600 ${SHARE_CARD_REASON_SIZE}px ${SANS}`;
    ctx.fillStyle = '#F2F7FD';
    reason.lines.forEach((line, lineIndex) => {
      const lineX = isRtl ? reason.x + reason.width - 26 : reason.x + 26;
      ctx.fillText(line, lineX, reason.firstBaseline + lineIndex * reason.lineHeight);
    });
  }

  // Advice
  ctx.fillStyle = '#00F0FF';
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.font = isRtl ? `600 21px ${URDU}` : `600 18px ${MONO}`;
  ctx.fillText(ui.cardAdvice, textX, 1042);
  ctx.font = isRtl ? `500 25px ${URDU}` : `500 27px ${SANS}`;
  ctx.fillStyle = '#C9D6E6';
  layout.adviceLines.forEach((line, lineIndex) => {
    ctx.fillText(line, textX, layout.adviceFirstBaseline + lineIndex * layout.adviceLineHeight);
  });

  // Indicators (defanged)
  if (result.indicators.length > 0) {
    ctx.direction = 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.font = `500 18px ${MONO}`;
    ctx.fillStyle = '#8194AD';
    const shown = result.indicators.slice(0, 4).map(defangIndicator).join('  ·  ');
    const extra = result.indicators.length > 4 ? `  +${result.indicators.length - 4}` : '';
    ctx.fillText(fitText(ctx, `${shown}${extra}`, innerW), textX, 1170);
  }

  // Footer: "Checked with MHZALY" + site URL (always LTR)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, layout.footerDividerY);
  ctx.lineTo(W - pad, layout.footerDividerY);
  ctx.stroke();
  ctx.direction = 'ltr';
  ctx.font = `600 23px ${SANS}`;
  ctx.fillStyle = '#EAF1FB';
  ctx.textAlign = 'left';
  ctx.fillText(SHARE_CARD_FOOTER, leftX, layout.footerBaseline);
  ctx.font = `600 21px ${MONO}`;
  ctx.fillStyle = '#00F0FF';
  ctx.textAlign = 'right';
  ctx.fillText(SHARE_CARD_SITE, rightX, layout.footerBaseline);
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
        document.fonts.load(`800 96px "Space Grotesk"`).catch(() => undefined),
        document.fonts.load(`600 44px "Space Grotesk"`).catch(() => undefined),
        document.fonts.load(`500 20px "JetBrains Mono"`).catch(() => undefined),
        document.fonts.load(`700 44px "Noto Nastaliq Urdu"`).catch(() => undefined),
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
