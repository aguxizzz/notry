import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { LANG, t } from './i18n.js';
import './styles.css';

// index.html says "es"; this keeps screen readers, hyphenation and the browser's translate offer in step.
document.documentElement.lang = LANG;
document.title = `${t.budget.title} · Notry`;

createRoot(document.getElementById('root')).render(
  <StrictMode><App /></StrictMode>,
);
