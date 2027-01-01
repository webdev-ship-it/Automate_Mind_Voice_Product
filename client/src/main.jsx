/**
 * ============================================================================
 * AutomateMind Voice Platform - React Frontend Entry Point
 * ============================================================================
 * 
 * Purpose:
 *   Attaches the React DOM tree to the `#root` element in `index.html`.
 *   Imports the global Tailwind CSS stylesheet.
 * 
 * Architecture Role: Frontend Application Root (View Entry)
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import './config/api';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
