import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../store/userStore';

export default function Onboarding() {
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [targetSchool, setTargetSchool] = useState('');
  const [loading, setLoading] = useState(false);
  const { createUser } = useUserStore();

  const handleStart = async () => {
    if (!name.trim()) {
      Alert.alert('Uyarı', 'Lütfen adınızı girin');
      return;
    }

    try {
      setLoading(true);
      await createUser(name.trim());
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Hata', 'Bir sorun oluştu, tekrar deneyin');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.header}>
            <View style={styles.logoBox}>
              <Text style={styles.logo}>LGS</Text>
            </View>
            <Text style={styles.title}>Hoş Geldin!</Text>
            <Text style={styles.subtitle}>
              LGS hazırlık yolculuğuna başlamaya hazır mısın?
            </Text>
          </View>

          <View style={styles.form}>
            <View style={styles.inputContainer}>
              <Ionicons name="person-outline" size={22} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Adın"
                value={name}
                onChangeText={setName}
                placeholderTextColor="#999"
              />
            </View>

            <View style={styles.inputContainer}>
              <Ionicons name="school-outline" size={22} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Okulun (opsiyonel)"
                value={school}
                onChangeText={setSchool}
                placeholderTextColor="#999"
              />
            </View>

            <View style={styles.inputContainer}>
              <Ionicons name="trophy-outline" size={22} color="#666" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Hedef Lise (opsiyonel)"
                value={targetSchool}
                onChangeText={setTargetSchool}
                placeholderTextColor="#999"
              />
            </View>
          </View>

          <View style={styles.features}>
            <View style={styles.featureItem}>
              <Ionicons name="document-text" size={24} color="#2196F3" />
              <Text style={styles.featureText}>Gerçek LGS formatında denemeler</Text>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="sparkles" size={24} color="#2196F3" />
              <Text style={styles.featureText}>AI destekli soru üretimi</Text>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="stats-chart" size={24} color="#2196F3" />
              <Text style={styles.featureText}>Detaylı performans analizi</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.startButton, loading && styles.startButtonDisabled]}
            onPress={handleStart}
            disabled={loading}
          >
            <Text style={styles.startButtonText}>
              {loading ? 'Başlatılıyor...' : 'Başla'}
            </Text>
            <Ionicons name="arrow-forward" size={22} color="#fff" />
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 32,
  },
  logoBox: {
    width: 80,
    height: 80,
    backgroundColor: '#2196F3',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  logo: {
    fontSize: 32,
    fontWeight: '900',
    color: '#fff',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#333',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  form: {
    gap: 16,
    marginBottom: 32,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    height: 54,
    fontSize: 16,
    color: '#333',
  },
  features: {
    gap: 16,
    marginBottom: 32,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  featureText: {
    fontSize: 15,
    color: '#555',
  },
  startButton: {
    flexDirection: 'row',
    backgroundColor: '#2196F3',
    paddingVertical: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 'auto',
  },
  startButtonDisabled: {
    backgroundColor: '#90CAF9',
  },
  startButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});
