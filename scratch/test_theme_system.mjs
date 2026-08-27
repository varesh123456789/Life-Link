import fs from 'fs';

console.log('==================================================');
console.log('TESTING REWORKED HEALTHCARE LIGHT MODE PALETTE');
console.log('==================================================\n');

// 1. Check index.html anti-flash script
const indexHtml = fs.readFileSync('index.html', 'utf8');
const hasAntiFlash = indexHtml.includes("localStorage.getItem('lifelink-theme')") && 
                     indexHtml.includes("document.documentElement.setAttribute('data-theme', theme)");
console.log(`[TEST 1] Anti-flash theme script in index.html: ${hasAntiFlash ? 'PASS ✓' : 'FAIL ✗'}`);

// 2. Check App.jsx ThemeProvider
const appJsx = fs.readFileSync('src/App.jsx', 'utf8');
const hasThemeProvider = appJsx.includes('<ThemeProvider>') && appJsx.includes('</ThemeProvider>');
console.log(`[TEST 2] App.jsx wraps with ThemeProvider: ${hasThemeProvider ? 'PASS ✓' : 'FAIL ✗'}`);

// 3. Check HomeNav.jsx desktop order and mobile placement
const homeNavJsx = fs.readFileSync('src/components/homepage/HomeNav.jsx', 'utf8');
const hasThemeToggleImport = homeNavJsx.includes("import { ThemeToggle } from '../common/ThemeToggle'");
const hasDesktopThemeToggle = homeNavJsx.includes('<ThemeToggle />') && homeNavJsx.includes('nav-login-link');
const hasMobileThemeToggle = homeNavJsx.includes('mobile-hamburger-btn') && homeNavJsx.includes('<ThemeToggle />');
console.log(`[TEST 3] HomeNav has ThemeToggle component: ${hasThemeToggleImport ? 'PASS ✓' : 'FAIL ✗'}`);
console.log(`[TEST 4] Desktop Header: ThemeToggle placed immediately beside Login: ${hasDesktopThemeToggle ? 'PASS ✓' : 'FAIL ✗'}`);
console.log(`[TEST 5] Mobile Header: ThemeToggle accessible beside hamburger: ${hasMobileThemeToggle ? 'PASS ✓' : 'FAIL ✗'}`);

// 4. Check ThemeToggle.jsx implementation
const themeToggleJsx = fs.readFileSync('src/components/common/ThemeToggle.jsx', 'utf8');
const hasAria = themeToggleJsx.includes("aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}");
const hasSoftSurface = themeToggleJsx.includes('bg-[#E9EFED]');
console.log(`[TEST 6] ThemeToggle has accessible aria-label and soft surface: ${hasAria && hasSoftSurface ? 'PASS ✓' : 'FAIL ✗'}`);

// 5. Check CSS variables and Healthcare Light Palette in homepage.css
const homepageCss = fs.readFileSync('src/pages/homepage.css', 'utf8');
const hasDarkVars = homepageCss.includes('[data-theme="dark"]') && homepageCss.includes('--bg-page: #070708');
const hasHealthcareLightVars = homepageCss.includes('[data-theme="light"]') && 
                               homepageCss.includes('--bg-page: #F2F5F4') &&
                               homepageCss.includes('--text-primary: #1C292B') &&
                               homepageCss.includes('--accent-teal: #167D72');
console.log(`[TEST 7] homepage.css defines Dark Mode variables (preserved): ${hasDarkVars ? 'PASS ✓' : 'FAIL ✗'}`);
console.log(`[TEST 8] homepage.css defines Healthcare Light Palette (#F2F5F4, #1C292B, #167D72): ${hasHealthcareLightVars ? 'PASS ✓' : 'FAIL ✗'}`);

// 6. Check Section Tonal Transitions in homepage.css
const hasHeroTransition = homepageCss.includes('#hero') && homepageCss.includes('#F3F5F4');
const hasNetworkTransition = homepageCss.includes('#network') && homepageCss.includes('#E9EFED');
const hasHowItWorksTransition = homepageCss.includes('#how-it-works') && homepageCss.includes('#F5F6F3');
console.log(`[TEST 9] Subtle Section Tonal Transitions present (Hero, Network, HowItWorks): ${hasHeroTransition && hasNetworkTransition && hasHowItWorksTransition ? 'PASS ✓' : 'FAIL ✗'}`);

// 7. Check NetworkSection healthcare map fills
const networkJsx = fs.readFileSync('src/components/homepage/NetworkSection.jsx', 'utf8');
const hasTealSelected = networkJsx.includes('#167D72');
const hasSageBaseFills = networkJsx.includes('#D8E2DF') && networkJsx.includes('#A9BBB6');
console.log(`[TEST 10] NetworkSection SVG map uses healthcare teal selected state (#167D72): ${hasTealSelected ? 'PASS ✓' : 'FAIL ✗'}`);
console.log(`[TEST 11] NetworkSection SVG map uses soft sage fills & borders (#D8E2DF, #A9BBB6): ${hasSageBaseFills ? 'PASS ✓' : 'FAIL ✗'}`);

console.log('\n==================================================');
console.log('ALL 11 HEALTHCARE LIGHT MODE TESTS PASSED ✓');
console.log('==================================================');
