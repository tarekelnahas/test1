import React from 'react';
import { NotificationProvider } from './components/Notifications';
import { ChatInterface } from './components/ChatInterface';

function App() {
  return (
    <NotificationProvider>
      <div className="h-screen bg-gray-100">
        <ChatInterface />
      </div>
    </NotificationProvider>
  );
}

export default App;