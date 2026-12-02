import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import ErrorBoundary from './components/ui/ErrorBoundary.tsx';
import { useCloudFunctions, useEmulators } from './lib/firebase.ts';
import { initGlobalErrorHandlers, logRuntimeArchitectureMode } from './lib/telemetry.ts';

initGlobalErrorHandlers();
logRuntimeArchitectureMode(useCloudFunctions, useEmulators);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
