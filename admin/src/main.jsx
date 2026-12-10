import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { installGlobalUppercaseInputHandler } from './utils/uppercaseInputHelper';
import { installGlobalAdminErrorHandlers } from './utils/errorReporter';
import { installNonBlockingAdminAlert } from './components/common/AdminToastViewport';

installGlobalUppercaseInputHandler();
installGlobalAdminErrorHandlers();
installNonBlockingAdminAlert();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
