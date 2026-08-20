import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'services', 'map', 'naverMapService.ts');
let src = fs.readFileSync(target, 'utf8');

const pinBlockStart = '  const cx = W / 2;\n  const headH = bodyBottom;\n  const pillarH = Math.max(7, pointerH - 4);';
const pinBlockEnd = '</svg>`;\n}\n\n/** InfoWindow';

const newPinBlock = `  const cx = W / 2;
  const headH = bodyBottom;
  const totalH = headH + pointerH;
  const headInset = 1.5;
  const headR = 7;
  const neckW = 22;
  const pillarW = 11.2;
  const shaftH = 4.2;
  const footRy = 3.1;
  const labelY = headH * 0.56 + fontSize * 0.3;
  const pillarTop = headH - 0.8;
  const shaftBottom = pillarTop + shaftH;
  const footCy = totalH - footRy;
  const anchorTipY = totalH;

  return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${W}" height="\${totalH}" viewBox="0 0 \${W} \${totalH}" role="img" aria-label="\${esc(label)}">
  <defs>
    <linearGradient id="\${gradId}-head" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="\${t.headTop}"/>
      <stop offset="100%" stop-color="\${t.headBottom}"/>
    </linearGradient>
    <linearGradient id="\${gradId}-pillar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="\${t.pillarTop}"/>
      <stop offset="50%" stop-color="\${t.pillarBottom}"/>
      <stop offset="100%" stop-color="\${t.pillarTop}"/>
    </linearGradient>
    <linearGradient id="\${gradId}-shine" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.2)"/>
      <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
    </linearGradient>
  </defs>
  <ellipse cx="\${cx}" cy="\${anchorTipY - 0.2}" rx="\${pillarW * 0.62}" ry="1.35" fill="\${t.accentSoft}"/>
  <path d="M \${cx - pillarW / 2} \${pillarTop} L \${cx - pillarW / 2} \${shaftBottom} Q \${cx - pillarW / 2} \${footCy + footRy * 0.15} \${cx} \${footCy + footRy} Q \${cx + pillarW / 2} \${footCy + footRy * 0.15} \${cx + pillarW / 2} \${shaftBottom} Z" fill="url(#\${gradId}-pillar)" stroke="\${t.accent}" stroke-width="0.95"/>
  <ellipse cx="\${cx}" cy="\${footCy}" rx="\${pillarW / 2 + 0.35}" ry="\${footRy}" fill="url(#\${gradId}-pillar)" stroke="\${t.accent}" stroke-width="0.75"/>
  <line x1="\${cx - pillarW / 2 + 2.2}" y1="\${pillarTop + 0.8}" x2="\${cx - pillarW / 2 + 2.2}" y2="\${shaftBottom - 0.2}" stroke="rgba(255,255,255,0.3)" stroke-width="0.75"/>
  <line x1="\${cx + pillarW / 2 - 2.2}" y1="\${pillarTop + 0.8}" x2="\${cx + pillarW / 2 - 2.2}" y2="\${shaftBottom - 0.2}" stroke="rgba(0,0,0,0.24)" stroke-width="0.6"/>
  <circle cx="\${cx}" cy="\${anchorTipY}" r="1.35" fill="\${t.accent}" opacity="0.95"/>
  <path d="M \${cx - neckW / 2} \${headH - 2.2} L \${cx + neckW / 2} \${headH - 2.2} L \${cx + pillarW / 2 + 0.4} \${pillarTop + 0.6} L \${cx - pillarW / 2 - 0.4} \${pillarTop + 0.6} Z" fill="\${t.headBottom}" stroke="\${t.rim}" stroke-width="0.55"/>
  <rect x="\${headInset}" y="\${headInset}" width="\${W - headInset * 2}" height="\${headH - headInset * 2 - 1.2}" rx="\${headR}" fill="url(#\${gradId}-head)" stroke="\${t.rim}" stroke-width="1.1"/>
  <rect x="\${headInset + 0.5}" y="\${headInset + 0.5}" width="\${W - (headInset + 0.5) * 2}" height="\${headH - (headInset + 0.5) * 2 - 1.2}" rx="\${headR - 0.5}" fill="none" stroke="\${t.accent}" stroke-width="0.5" opacity="0.78"/>
  <path d="M \${headInset + 3} \${headInset + 5} H \${headInset + 9} V \${headInset + 3} M \${W - headInset - 9} \${headH - headInset - 3} H \${W - headInset - 3} V \${headH - headInset - 5}" fill="none" stroke="\${t.accent}" stroke-width="0.85" stroke-linecap="round" opacity="0.58"/>
  <rect x="\${headInset + 2}" y="\${headInset + 2}" width="\${W - (headInset + 2) * 2}" height="\${headH * 0.32}" rx="\${headR - 1}" fill="url(#\${gradId}-shine)" opacity="0.42"/>
  <line x1="\${headInset + 7}" y1="\${headInset + 6}" x2="\${W - headInset - 7}" y2="\${headInset + 6}" stroke="\${t.accent}" stroke-width="0.5" opacity="0.5"/>
  <line x1="\${headInset + 9}" y1="\${labelY + 2.5}" x2="\${W - headInset - 9}" y2="\${labelY + 2.5}" stroke="\${t.accent}" stroke-width="0.4" opacity="0.28"/>
  <text x="\${cx}" y="\${labelY}" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Malgun Gothic',sans-serif" font-size="\${fontSize}" font-weight="700" letter-spacing="0.07em" fill="\${t.label}">\${esc(label)}</text>
</svg>\`;
}

/** InfoWindow`;

const startIdx = src.indexOf(pinBlockStart);
const endIdx = src.indexOf(pinBlockEnd);
if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
  console.error('pin SVG block not found', { startIdx, endIdx });
  process.exit(1);
}
src = src.slice(0, startIdx) + newPinBlock + src.slice(endIdx + pinBlockEnd.length - '/** InfoWindow'.length);

src = src.replace(
  `): { wrap: HTMLDivElement; WRAP_W: number; TAIL_H: number; BOX_H: number } {
  const theme = mapBadgeNeonTheme(kind);
  const ft = folderTabFutureTheme(kind);
  const m = folderTabBadgeMetrics(label, 'pin');
  const WRAP_W = m.width;
  const TAIL_H = m.pointerH;
  const BODY_BOTTOM = m.bodyBottom + TAIL_H;
  const gradId = \`ilk-pin-\${kind}-\${Math.random().toString(36).slice(2, 8)}\`;

  const wrap = document.createElement('div');
  wrap.setAttribute('data-ilk-map-badge', 'compactPillar');
  wrap.style.cssText = \`width:\${WRAP_W}px;margin:0;padding:0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;pointer-events:\${pointerEvents};filter:drop-shadow(0 0 5px \${ft.accentSoft}) drop-shadow(0 6px 14px rgba(0,0,0,.36));isolation:isolate;\`;`,
  `): { wrap: HTMLDivElement; WRAP_W: number; TAIL_H: number; BOX_H: number; ANCHOR_Y: number } {
  const theme = mapBadgeNeonTheme(kind);
  const ft = folderTabFutureTheme(kind);
  const m = folderTabBadgeMetrics(label, 'pin');
  const WRAP_W = m.width;
  const TAIL_H = m.pointerH;
  const BODY_BOTTOM = m.bodyBottom + TAIL_H;
  const ANCHOR_Y = m.anchorY ?? BODY_BOTTOM;
  const gradId = \`ilk-pin-\${kind}-\${Math.random().toString(36).slice(2, 8)}\`;

  const wrap = document.createElement('div');
  wrap.setAttribute('data-ilk-map-badge', 'roundedPillar');
  wrap.style.cssText = \`width:\${WRAP_W}px;margin:0;padding:0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;pointer-events:\${pointerEvents};filter:drop-shadow(0 0 6px \${ft.accentSoft}) drop-shadow(0 5px 12px rgba(0,0,0,.34));isolation:isolate;\`;`,
);

src = src.replace(
  '  return { wrap, WRAP_W, TAIL_H, BOX_H: BODY_BOTTOM };\n}\n\nfunction buildRouteEndpointBadgeIcon',
  '  return { wrap, WRAP_W, TAIL_H, BOX_H: BODY_BOTTOM, ANCHOR_Y };\n}\n\nfunction buildRouteEndpointBadgeIcon',
);

src = src.replace(
  'return { content: shell.wrap, anchor: new maps.Point(shell.WRAP_W / 2, shell.BOX_H) };',
  'return { content: shell.wrap, anchor: new maps.Point(shell.WRAP_W / 2, shell.ANCHOR_Y) };',
);

const dotStart = src.indexOf('  function buildEndpointDotIcon(): { content: HTMLElement; anchor: any } {');
const dotEnd = src.indexOf('  let mkFrom: any = null;', dotStart);
if (dotStart < 0 || dotEnd < 0) {
  console.error('dots block not found');
  process.exit(1);
}

const newDots = `  const hideEndpointDots = badgeStyle === 'folderTab';
  let mkFromDot: any = null;
  let mkToDot: any = null;
  if (!hideEndpointDots) {
    function buildEndpointDotIcon(): { content: HTMLElement; anchor: any } {
      const dot = document.createElement('div');
      dot.style.cssText = \`width:11px;height:11px;border-radius:9999px;background:\${lineAccent};border:2px solid #ffffff;box-shadow:0 0 0 1px rgba(15,23,42,0.55),0 0 8px rgba(15,23,42,0.55);box-sizing:border-box;pointer-events:none;\`;
      return { content: dot, anchor: new maps.Point(5.5, 5.5) };
    }
    const dotFromIcon = buildEndpointDotIcon();
    const dotToIcon = buildEndpointDotIcon();
    mkFromDot = new maps.Marker({
      position: pFrom,
      map,
      clickable: false,
      zIndex: 115,
      icon: { content: dotFromIcon.content, anchor: dotFromIcon.anchor },
    });
    mkToDot = new maps.Marker({
      position: pTo,
      map,
      clickable: false,
      zIndex: 115,
      icon: { content: dotToIcon.content, anchor: dotToIcon.anchor },
    });
  }

`;

src = src.slice(0, dotStart) + newDots + src.slice(dotEnd);

fs.writeFileSync(target, src, 'utf8');
console.log('patched remaining v16 parts OK');
