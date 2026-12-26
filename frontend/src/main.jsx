import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { APP_BASE_PATH } from './basePath.js';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter basename={APP_BASE_PATH || undefined}>
    <App />
  </BrowserRouter>,
);
