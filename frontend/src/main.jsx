import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => {
      console.error('Falha ao registrar o modo aplicativo do SL Monitor:', error);
    });
  });
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
