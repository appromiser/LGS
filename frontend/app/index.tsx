import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Image } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUserStore } from '../store/userStore';

export default function Index() {
  const { initUser, user, loading } = useUserStore();
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    const init = async () => {
      await initUser();
      setInitialized(true);
    };
    init();
  }, []);

  useEffect(() => {
    if (initialized && !loading) {
      if (user) {
        router.replace('/(tabs)');
      } else {
        router.replace('/onboarding');
      }
    }
  }, [initialized, loading, user]);

  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Text style={styles.logo}>LGS</Text>
        <Text style={styles.subtitle}>Hazırlık</Text>
      </View>
      <ActivityIndicator size="large" color="#2196F3" style={styles.loader} />
      <Text style={styles.loadingText}>Yükleniyor...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    fontSize: 64,
    fontWeight: '900',
    color: '#2196F3',
  },
  subtitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#666',
    marginTop: -10,
  },
  loader: {
    marginBottom: 16,
  },
  loadingText: {
    fontSize: 16,
    color: '#999',
  },
});
