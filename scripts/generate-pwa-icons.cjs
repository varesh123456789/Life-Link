const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const iconDir = path.join(__dirname, '..', 'public', 'icons');
  if (!fs.existsSync(iconDir)) {
    fs.mkdirSync(iconDir, { recursive: true });
  }

  const getHtml = (size, isMaskable = false) => {
    const padding = isMaskable ? Math.round(size * 0.16) : Math.round(size * 0.08);
    const innerSize = size - padding * 2;
    const cornerRadius = isMaskable ? 0 : Math.round(size * 0.22);

    return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          width: ${size}px;
          height: ${size}px;
          background: ${isMaskable ? '#0d0d0d' : 'transparent'};
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .container {
          width: ${size}px;
          height: ${size}px;
          background: ${isMaskable ? 'linear-gradient(135deg, #1f0609 0%, #2a080d 50%, #0d0d0d 100%)' : 'transparent'};
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .icon-box {
          width: ${innerSize}px;
          height: ${innerSize}px;
          border-radius: ${cornerRadius}px;
          background: linear-gradient(135deg, #E11D48 0%, #B91C1C 45%, #7F1D1D 100%);
          box-shadow: 0 ${Math.round(size * 0.04)}px ${Math.round(size * 0.08)}px rgba(225, 29, 72, 0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
        }
        svg {
          width: 60%;
          height: 60%;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="icon-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="white" fill-opacity="0.25" />
            <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
            <path d="M12 9v6m-3-3h6" stroke="white" stroke-width="2.4" stroke-linecap="round" />
          </svg>
        </div>
      </div>
    </body>
    </html>
    `;
  };

  const tasks = [
    { name: 'icon-192.png', size: 192, maskable: false },
    { name: 'icon-512.png', size: 512, maskable: false },
    { name: 'icon-maskable-192.png', size: 192, maskable: true },
    { name: 'icon-maskable-512.png', size: 512, maskable: true },
    { name: 'apple-touch-icon.png', size: 180, maskable: false },
    { name: 'favicon-32x32.png', size: 32, maskable: false },
    { name: 'favicon-16x16.png', size: 16, maskable: false },
  ];

  for (const t of tasks) {
    await page.setViewportSize({ width: t.size, height: t.size });
    await page.setContent(getHtml(t.size, t.maskable));
    const outPath = path.join(iconDir, t.name);
    await page.screenshot({ path: outPath, omitBackground: !t.maskable });
    console.log(`Generated: ${t.name} (${t.size}x${t.size})`);
  }

  // Also generate an SVG icon
  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="lifelink-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E11D48" />
      <stop offset="45%" stop-color="#B91C1C" />
      <stop offset="100%" stop-color="#7F1D1D" />
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="16" stdDeviation="24" flood-color="#E11D48" flood-opacity="0.4" />
    </filter>
  </defs>
  <rect width="430" height="430" x="41" y="41" rx="100" fill="url(#lifelink-bg)" filter="url(#shadow)" />
  <g transform="translate(136, 136) scale(10)" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="white" fill-opacity="0.25" />
    <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
    <path d="M12 9v6m-3-3h6" stroke="white" stroke-width="2.4" stroke-linecap="round" />
  </g>
</svg>`;
  fs.writeFileSync(path.join(iconDir, 'icon.svg'), svgContent, 'utf8');
  console.log('Generated: icon.svg');

  await browser.close();
  console.log('All PWA assets generated successfully in public/icons/');
})();

