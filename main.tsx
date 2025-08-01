import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import App from './App'
import { NotificationProvider } from './components/NotificationSystem'

console.log('1. Main.tsx file is executing');
console.log('2. Root element found:', document.getElementById('root'));
console.log('3. ReactDOM version:', ReactDOM.version);

const rootElement = document.getElementById('root');
console.log('4. Root element:', rootElement);

if (rootElement) {
  console.log('5. Creating React root...');
  const root = ReactDOM.createRoot(rootElement);
  console.log('6. React root created, rendering...');
  root.render(
    <React.StrictMode>
      <NotificationProvider>
        <App />
      </NotificationProvider>
    </React.StrictMode>
  );
  console.log('7. React app rendered successfully');
} else {
  console.error('Root element not found!');
}