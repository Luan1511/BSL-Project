import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import { BinData, MockData } from '@/data/mockData';

export type UserRole = 'admin' | 'viewer';

export interface UserAccount {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole | string;
  is_active: boolean;
  created_at: string | null;
}

export interface UserCreatePayload {
  email: string;
  full_name?: string | null;
  password: string;
  role: UserRole;
  is_active: boolean;
}

export interface UserUpdatePayload {
  full_name?: string | null;
  role?: UserRole;
  is_active?: boolean;
  password?: string;
}

// Turns a FastAPI error response (string detail or 422 validation list) into one message
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => `${(d.loc || []).slice(-1)[0] ?? ''}: ${d.msg ?? ''}`)
      .join('; ');
  }
  return fallback;
};

export const useApi = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Parse API device to BinData for UI
  const parseDeviceToBinData = (device: any): BinData => {
    // If telemetry is attached, find it (could be flat or nested)
    const weight = device.weight ?? device.latest_telemetry?.weight ?? 0;
    const nh3 = device.nh3 ?? device.latest_telemetry?.nh3 ?? 0;
    
    // Calculate fill based on max 50kg
    const fill = Math.min(Math.round((weight / 50) * 100), 100);

    // Determine status and last update
    let status: BinData['status'] = 'normal';
    let lastUpdateStr = 'Vừa xong';

    if (device.waste_status) {
       status = device.waste_status.is_full ? 'critical' : 'normal';
       if (device.waste_status.last_checked_at) {
          lastUpdateStr = new Date(device.waste_status.last_checked_at).toLocaleString('vi-VN', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
          });
       }
    } else {
       if (!device.is_active) status = 'inactive';
       else if (fill >= 95) status = 'full';
       else if (fill >= 80) status = 'near_full';
       else if (nh3 >= 1.0) status = 'critical'; 
       else if (nh3 >= 0.5) status = 'warning';
       
       if (device.latest_telemetry?.timestamp) {
          lastUpdateStr = new Date(device.latest_telemetry.timestamp).toLocaleString('vi-VN', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
          });
       }
    }

    return {
      id: device.id, // Using UUID for routing/selection
      name: device.name || device.device_id,
      location: device.location || '',
      zone: 'Khu A', // API doesn't have zone natively yet
      lat: typeof device.lat === 'number' ? device.lat : null,
      lng: typeof device.long === 'number' ? device.long : null,
      status: status,
      fill: fill,
      weight: weight,
      ammonia: nh3,
      lastUpdate: lastUpdateStr,
    };
  };

  const getDevices = useCallback(async (): Promise<BinData[]> => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get('/devices');
      
      // Kéo thêm telemetry và waste-status cho từng thiết bị
      const devicesWithTelemetry = await Promise.all(
        data.map(async (device: any) => {
          try {
            const telRes = await api.get(`/devices/${device.id}/telemetry`);
            const telemetryList = telRes.data;
            if (telemetryList && telemetryList.length > 0) {
              // Lấy bản ghi mới nhất
              const sorted = telemetryList.sort((a: any, b: any) => 
                new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
              );
              device.latest_telemetry = sorted[0];
            }
          } catch (e) {
            console.error(`Không thể lấy telemetry cho thiết bị ${device.id}`, e);
          }
          
          try {
            const statusRes = await api.get(`/devices/${device.id}/waste-status`);
            device.waste_status = statusRes.data;
          } catch (e) {
            console.error(`Không thể lấy waste status cho thiết bị ${device.id}`, e);
          }

          return device;
        })
      );

      return devicesWithTelemetry.map(parseDeviceToBinData);
    } catch (err: any) {
      console.warn("API Error (Server offline?), falling back to MockData", err);
      // Fallback to MockData since server is offline
      return MockData.bins;
    } finally {
      setLoading(false);
    }
  }, []);

  const sendCommand = useCallback(async (deviceId: string, command: string, payload: any = {}) => {
    try {
      const { data } = await api.post(`/devices/${deviceId}/commands`, {
        command,
        payload
      });
      return data;
    } catch (err: any) {
      console.warn(`Mock sending command ${command} to ${deviceId}`);
      // Mock success if offline
      return { status: 'sent' };
    }
  }, []);

  const updateDevice = useCallback(async (deviceId: string, payload: any) => {
    setLoading(true);
    try {
      const { data } = await api.patch(`/devices/${deviceId}`, payload);
      return data;
    } catch (err: any) {
      console.error(`Error updating device ${deviceId}`, err);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const getDeviceImages = useCallback(async (deviceId: string) => {
    try {
      const { data } = await api.get(`/devices/${deviceId}/images`);
      return data;
    } catch (err: any) {
      console.error(`Error fetching images for device ${deviceId}`, err);
      return [];
    }
  }, []);

  const getDeviceImageUrl = useCallback(async (deviceId: string, imageId: string) => {
    try {
      const { data } = await api.get(`/devices/${deviceId}/images/${imageId}/url`);
      return data.url;
    } catch (err: any) {
      console.error(`Error fetching image url for ${imageId}`, err);
      return null;
    }
  }, []);

  const getDeviceAlerts = useCallback(async (deviceId: string) => {
    try {
      const { data } = await api.get(`/devices/${deviceId}/alerts`);
      return data;
    } catch (err: any) {
      console.error(`Error fetching alerts for device ${deviceId}`, err);
      return [];
    }
  }, []);

  const getAllAlerts = useCallback(async () => {
    try {
      const { data } = await api.get(`/alerts`);
      return data;
    } catch (err: any) {
      console.error(`Error fetching all alerts`, err);
      return [];
    }
  }, []);

  // Account management — these throw so the UI can show the backend's error message
  const getMe = useCallback(async (): Promise<UserAccount> => {
    const { data } = await api.get('/users/me');
    return data;
  }, []);

  const listUsers = useCallback(async (): Promise<UserAccount[]> => {
    const { data } = await api.get('/users');
    return data;
  }, []);

  const createUser = useCallback(async (payload: UserCreatePayload): Promise<UserAccount> => {
    const { data } = await api.post('/users', payload);
    return data;
  }, []);

  const updateUser = useCallback(async (userId: string, payload: UserUpdatePayload): Promise<UserAccount> => {
    const { data } = await api.patch(`/users/${userId}`, payload);
    return data;
  }, []);

  const deleteUser = useCallback(async (userId: string): Promise<void> => {
    await api.delete(`/users/${userId}`);
  }, []);

  const changeMyPassword = useCallback(async (currentPassword: string, newPassword: string): Promise<void> => {
    await api.post('/users/me/password', { current_password: currentPassword, new_password: newPassword });
  }, []);

  return {
    loading,
    error,
    getDevices,
    sendCommand,
    updateDevice,
    getDeviceImages,
    getDeviceImageUrl,
    getDeviceAlerts,
    getAllAlerts,
    getMe,
    listUsers,
    createUser,
    updateUser,
    deleteUser,
    changeMyPassword,
  };
};
