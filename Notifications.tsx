import React, { createContext, useContext, useState, useCallback } from 'react';

type Notification = {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
};

type NotificationContextType = {
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id'>) => void;
  removeNotification: (id: number) => void;
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const addNotification = useCallback((notification: Omit<Notification, 'id'>) => {
    const id = new Date().getTime();
    setNotifications(prev => [...prev, { id, ...notification }]);
  }, []);

  const removeNotification = useCallback((id: number) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  return (
    <NotificationContext.Provider value={{ notifications, addNotification, removeNotification }}>
      {children}
      <div className="notifications-container" style={{ position: 'fixed', top: 20, right: 20, zIndex: 1000 }}>
        {notifications.map(n => (
          <div key={n.id} className={`notification ${n.type}`} style={{ marginBottom: 10, padding: '10px 20px', borderRadius: 4, backgroundColor: getBackgroundColor(n.type), color: '#fff' }}>
            {n.message}
            <button onClick={() => removeNotification(n.id)} style={{ marginLeft: 10, background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}>x</button>
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
};

const getBackgroundColor = (type: string): string => {
  switch (type) {
    case 'success':
      return 'green';
    case 'error':
      return 'red';
    case 'warning':
      return 'orange';
    case 'info':
      return 'blue';
    default:
      return 'gray';
  }
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return context;
};