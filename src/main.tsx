import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import 'mtrl/styles/base';
import 'mtrl/themes/forest';
import { defineButton, defineDialog, defineIconButton } from 'mtrl/elements';
import 'mtrl/elements/css/button';
import 'mtrl/elements/css/dialog';
import 'mtrl/elements/css/icon-button';
import './styles.css';
import { App } from './App';
import { BRAND } from './brand';

// Register only the components the app uses. Each one also needs its stylesheet import above.
[defineButton, defineDialog, defineIconButton].forEach((d) => d());

// The theme is chosen on the root element: data-theme picks the colours, data-theme-mode follows the system light or dark setting.
// To offer another theme, import its stylesheet above (mtrl/themes/<name>) and set data-theme to its name.
const root = document.documentElement;
const dark = matchMedia('(prefers-color-scheme: dark)');
const applyMode = () => { root.dataset.themeMode = dark.matches ? 'dark' : 'light'; };
root.dataset.theme = BRAND.theme;
applyMode();
dark.addEventListener('change', applyMode);

createRoot(document.getElementById('root')!).render(<App />);

// Installed copies update themselves: check for a new version whenever the app comes back to the front, and reload once it is ready.
registerSW({
  immediate: true,
  onRegisteredSW: (_url, reg) => { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void reg?.update(); }); },
});
