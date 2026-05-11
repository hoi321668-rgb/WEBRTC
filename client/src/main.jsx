import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './App.css';

// Global error handler
window.addEventListener('error', (event) => {
  console.error('[Global Error]', event.error);
  window.alert(`[Global Error] ${event.error?.message || String(event.error)}`);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Unhandled Promise Rejection]', event.reason);
  window.alert(`[Unhandled Promise Rejection] ${event.reason?.message || String(event.reason)}`);
});

console.log('[main.jsx] Starting app...');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
