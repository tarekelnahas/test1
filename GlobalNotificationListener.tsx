import React, { useEffect } from 'react';
import { useNotifications } from './Notifications';

const GlobalNotificationListener: React.FC = () => {
  const { addNotification } = useNotifications();

  useEffect(() => {
    if (window && (window as any).electronAPI && (window as any).electronAPI.onNotification) {
      (window as any).electronAPI.onNotification((event: any, data: { type: string, message: string }) => {
        addNotification({ type: data.type as 'success' | 'error' | 'warning' | 'info', message: data.message });
      });
    }
  }, [addNotification]);

  return null;
};

export default GlobalNotificationListener;