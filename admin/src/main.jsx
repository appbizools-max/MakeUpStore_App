import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { installGlobalUppercaseInputHandler } from './utils/uppercaseInputHelper';
import { installGlobalAdminErrorHandlers } from './utils/errorReporter';

installGlobalUppercaseInputHandler();
installGlobalAdminErrorHandlers();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
