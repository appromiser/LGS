import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../utils/api';
import { User } from '../types';

interface UserState {
  user: User | null;
  loading: boolean;
  error: string | null;
  initUser: () => Promise<void>;
  createUser: (name: string) => Promise<void>;
  updateUser: (data: Partial<User>) => Promise<void>;
  setUser: (user: User) => void;
}

export const useUserStore = create<UserState>((set, get) => ({
  user: null,
  loading: true,
  error: null,

  initUser: async () => {
    try {
      set({ loading: true, error: null });
      const userId = await AsyncStorage.getItem('userId');
      
      if (userId) {
        const response = await api.get(`/users/${userId}`);
        set({ user: response.data, loading: false });
      } else {
        set({ loading: false });
      }
    } catch (error) {
      console.error('Error initializing user:', error);
      set({ loading: false, error: 'Kullanıcı yüklenemedi' });
    }
  },

  createUser: async (name: string) => {
    try {
      set({ loading: true, error: null });
      const response = await api.post('/users', { name });
      const user = response.data;
      await AsyncStorage.setItem('userId', user.id);
      set({ user, loading: false });
    } catch (error) {
      console.error('Error creating user:', error);
      set({ loading: false, error: 'Kullanıcı oluşturulamadı' });
      throw error;
    }
  },

  updateUser: async (data: Partial<User>) => {
    const { user } = get();
    if (!user) return;

    try {
      const response = await api.put(`/users/${user.id}`, data);
      set({ user: response.data });
    } catch (error) {
      console.error('Error updating user:', error);
      throw error;
    }
  },

  setUser: (user: User) => set({ user }),
}));
