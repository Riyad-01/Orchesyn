/**
 * Printable band certificate — rendered entirely on-device with Canvas,
 * same architecture as share/card.ts. A4 landscape at 150dpi (1754×1240),
 * print-friendly light palette so it looks right on paper.
 */

import type { ExamCertificate } from './simulator';

const W = 1754;
const H = 1240;

const INK = '#17152A';
const VIOLET = '#7046E8';
const LILAC = '#B7A4FF';
const PAPER = '#FDFCFF';
const MUTED = '#6B6880';

export function renderCertificate(cert: ExamCertificate): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));

      /* paper */
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, W, H);

      /* double frame */
      ctx.strokeStyle = VIOLET;
      ctx.lineWidth = 6;
      ctx.strokeRect(40, 40, W - 80, H - 80);
      ctx.strokeStyle = LILAC;
      ctx.lineWidth = 2;
      ctx.strokeRect(58, 58, W - 116, H - 116);

      /* corner flourishes */
      ctx.fillStyle = LILAC;
      for (const [cx, cy] of [[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]] as const) {
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      const center = (text: string, y: number, font: string, color: string, spacing = 0) => {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        if (spacing > 0) {
          // manual letter-spacing for the small-caps headers
          const chars = text.split('');
          const widths = chars.map((c) => ctx.measureText(c).width);
          const total = widths.reduce((a, w) => a + w, 0) + spacing * (chars.length - 1);
          let x = (W - total) / 2;
          ctx.textAlign = 'left';
          for (let i = 0; i < chars.length; i++) {
            ctx.fillText(chars[i], x, y);
            x += widths[i] + spacing;
          }
          ctx.textAlign = 'center';
        } else {
          ctx.fillText(text, W / 2, y);
        }
      };

      /* wordmark + title */
      center('OSYNLEARN', 170, '700 34px system-ui, -apple-system, sans-serif', VIOLET, 14);
      center('CERTIFICATE OF PRACTICE ACHIEVEMENT', 250, '800 56px system-ui, -apple-system, sans-serif', INK, 6);
      center('IELTS SPEAKING · EXAM-DAY SIMULATION', 300, '600 26px system-ui, -apple-system, sans-serif', MUTED, 8);

      /* rule */
      ctx.strokeStyle = LILAC;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 220, 340);
      ctx.lineTo(W / 2 + 220, 340);
      ctx.stroke();

      center('This certifies that', 410, 'italic 400 30px Georgia, serif', MUTED);
      center(cert.name, 495, '800 72px Georgia, serif', INK);
      center('completed a full IELTS Speaking simulation under strict exam timing', 555, '400 28px Georgia, serif', MUTED);
      center(`on ${new Date(cert.dateISO).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, 597, '400 28px Georgia, serif', MUTED);

      /* band medallion */
      const my = 790;
      ctx.beginPath();
      ctx.arc(W / 2, my, 130, 0, Math.PI * 2);
      ctx.fillStyle = '#F2EDFF';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = VIOLET;
      ctx.stroke();
      center('ESTIMATED BAND', my - 62, '700 15px system-ui, sans-serif', VIOLET, 2);
      center(cert.band.toFixed(1), my + 32, '800 100px system-ui, sans-serif', INK);
      center(cert.verdict.toUpperCase(), my + 76, '700 16px system-ui, sans-serif', VIOLET, 1.5);

      /* part bands in a row beneath the medallion */
      const shown = cert.parts.slice(0, 3);
      shown.forEach((p, i) => {
        const x = W / 2 + (i - (shown.length - 1) / 2) * 450;
        ctx.textAlign = 'center';
        ctx.font = '700 20px system-ui, sans-serif';
        ctx.fillStyle = MUTED;
        ctx.fillText(`PART ${p.part} · BAND`, x, 1000);
        ctx.font = '800 42px system-ui, sans-serif';
        ctx.fillStyle = INK;
        ctx.fillText(p.band.toFixed(1), x, 1044);
      });

      /* footer: cert id + disclaimer */
      center(`Certificate ${cert.certId}`, 1098, '700 24px system-ui, sans-serif', INK, 1);
      ctx.font = '400 19px system-ui, sans-serif';
      ctx.fillStyle = MUTED;
      ctx.textAlign = 'center';
      ctx.fillText(cert.disclaimer, W / 2, 1131, W - 260);
      center('Learn more. Become more.', 1164, 'italic 400 22px Georgia, serif', LILAC);

      resolve(canvas.toDataURL('image/png'));
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

/** Open the browser print dialog with just the certificate on the page. */
export function printCertificate(dataUrl: string): boolean {
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return false;
  }
  doc.open();
  doc.write(
    `<!doctype html><html><head><title>OsynLearn certificate</title><style>@page{size:A4 landscape;margin:0}html,body{margin:0}img{width:100%;display:block}</style></head><body><img src="${dataUrl}" alt="certificate"></body></html>`,
  );
  doc.close();
  const img = doc.querySelector('img');
  const fire = () => {
    try {
      win.focus();
      win.print();
    } finally {
      setTimeout(() => frame.remove(), 60_000);
    }
  };
  if (img && !img.complete) img.addEventListener('load', fire);
  else setTimeout(fire, 50);
  return true;
}

/** Plain download fallback (also offered next to print). */
export function downloadCertificate(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
