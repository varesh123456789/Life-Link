const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  console.log('Navigating to http://localhost:3000/ ...');
  await page.goto('http://localhost:3000/');
  await page.waitForTimeout(2000);

  // Check manifest link
  const manifestLink = await page.$('link[rel="manifest"]');
  const manifestHref = manifestLink ? await manifestLink.getAttribute('href') : null;
  console.log('Manifest link href in DOM:', manifestHref);

  // Check apple-touch-icon
  const appleIcon = await page.$('link[rel="apple-touch-icon"]');
  const appleHref = appleIcon ? await appleIcon.getAttribute('href') : null;
  console.log('Apple touch icon href:', appleHref);

  // Check icons existence
  const res192 = await page.request.get('http://localhost:3000/icons/icon-192.png');
  const res512 = await page.request.get('http://localhost:3000/icons/icon-512.png');
  console.log('icon-192 HTTP status:', res192.status());
  console.log('icon-512 HTTP status:', res512.status());

  // Check Service Worker
  const swState = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'Unsupported';
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? { scope: reg.scope, active: !!reg.active, state: reg.active?.state } : 'None';
  });
  console.log('Service Worker state:', swState);

  console.log('Any page/console errors:', errors.length === 0 ? 'None (Clean!)' : errors);

  await browser.close();
  console.log('PWA test completed successfully.');
})();

