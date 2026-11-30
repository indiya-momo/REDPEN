import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import AppErrorBoundary from './components/AppErrorBoundary.jsx';
import { waitForAnalyticsReady } from './lib/analytics.js';
import './styles/fonts.css';
import './index.css';
import './styles/main-screen.css'; // work-guide tooltip UI (save/mypage)
import './styles/work-guide-tooltip-shift.css';
import './styles/momo-room-mobile.css';

if (import.meta.env.PROD) {
  document.documentElement.dataset.build = 'prod';
}

void waitForAnalyticsReady();

if (import.meta.env.DEV) {
  void import('./components/DevBuildBadge.jsx').then(({ default: DevBuildBadge }) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    createRoot(host).render(<DevBuildBadge />);
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
