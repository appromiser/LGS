import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../../store/userStore';
import api from '../../utils/api';

export default function Home() {
  const { user } = useUserStore();
  const [stats, setStats] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  const fetchData = async () => {
    if (!user) return;
    try {
      const [statsRes, notifRes] = await Promise.all([
        api.get(`/stats/${user.id}`),
        api.get(`/notifications/check/${user.id}`),
      ]);
      setStats(statsRes.data);
      if (notifRes.data.should_notify) {
        setNotification(notifRes.data.message);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Günaydın';
    if (hour < 18) return 'İyi Günler';
    return 'İyi Akşamlar';
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{getGreeting()},</Text>
            <Text style={styles.userName}>{user?.name || 'Öğrenci'}</Text>
          </View>
          <View style={styles.logoSmall}>
            <Text style={styles.logoText}>LGS</Text>
          </View>
        </View>

        {/* Notification Banner */}
        {notification && (
          <View style={styles.notificationBanner}>
            <Ionicons name="notifications" size={20} color="#F57C00" />
            <Text style={styles.notificationText}>{notification}</Text>
          </View>
        )}

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hızlı Başlat</Text>
          <View style={styles.quickActions}>
            <TouchableOpacity
              style={[styles.quickAction, styles.quickActionPrimary]}
              onPress={() => router.push('/(tabs)/exams')}
            >
              <Ionicons name="document-text" size={28} color="#fff" />
              <Text style={styles.quickActionTextPrimary}>Tam Deneme</Text>
              <Text style={styles.quickActionSubtext}>90 Soru • 155 dk</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => router.push('/(tabs)/exams')}
            >
              <Ionicons name="flash" size={28} color="#2196F3" />
              <Text style={styles.quickActionText}>Hızlı Quiz</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => router.push('/(tabs)/exams')}
            >
              <Ionicons name="sparkles" size={28} color="#9C27B0" />
              <Text style={styles.quickActionText}>AI Sorular</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats Overview */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Özet</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
              <Text style={styles.statValue}>{stats?.total_exams || 0}</Text>
              <Text style={styles.statLabel}>Deneme</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="help-circle" size={24} color="#2196F3" />
              <Text style={styles.statValue}>{stats?.total_questions || 0}</Text>
              <Text style={styles.statLabel}>Soru</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="trending-up" size={24} color="#FF9800" />
              <Text style={styles.statValue}>{stats?.average_net?.toFixed(1) || '0'}</Text>
              <Text style={styles.statLabel}>Ort. Net</Text>
            </View>
          </View>
        </View>

        {/* Subject Performance */}
        {stats?.subject_stats && Object.keys(stats.subject_stats).length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ders Performansı</Text>
            <View style={styles.subjectList}>
              {Object.entries(stats.subject_stats).map(([subject, data]: [string, any]) => (
                <View key={subject} style={styles.subjectItem}>
                  <Text style={styles.subjectName}>
                    {subject.charAt(0).toUpperCase() + subject.slice(1)}
                  </Text>
                  <View style={styles.subjectStats}>
                    <Text style={styles.subjectNet}>
                      {data.average_net?.toFixed(1) || '0'} net
                    </Text>
                    <View style={styles.progressBar}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.min((data.average_net / 20) * 100, 100)}%` },
                        ]}
                      />
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Recent Activity */}
        {stats?.recent_results && stats.recent_results.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Son Denemeler</Text>
            {stats.recent_results.slice(0, 3).map((result: any) => (
              <TouchableOpacity
                key={result.id}
                style={styles.recentItem}
                onPress={() => router.push(`/exam/result/${result.exam_id}`)}
              >
                <View style={styles.recentInfo}>
                  <Text style={styles.recentNet}>{result.total_net} Net</Text>
                  <Text style={styles.recentDetails}>
                    {result.total_correct}D / {result.total_wrong}Y / {result.total_empty}B
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#999" />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  greeting: {
    fontSize: 16,
    color: '#666',
  },
  userName: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
  },
  logoSmall: {
    width: 48,
    height: 48,
    backgroundColor: '#2196F3',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 16,
  },
  notificationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3E0',
    padding: 14,
    borderRadius: 12,
    marginBottom: 20,
    gap: 10,
  },
  notificationText: {
    flex: 1,
    color: '#E65100',
    fontSize: 14,
    fontWeight: '500',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 12,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 12,
  },
  quickAction: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  quickActionPrimary: {
    backgroundColor: '#2196F3',
    flex: 1.5,
  },
  quickActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
  },
  quickActionTextPrimary: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  quickActionSubtext: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
  },
  subjectList: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    gap: 16,
  },
  subjectItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subjectName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  subjectStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1.5,
  },
  subjectNet: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2196F3',
    width: 60,
  },
  progressBar: {
    flex: 1,
    height: 6,
    backgroundColor: '#e0e0e0',
    borderRadius: 3,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2196F3',
    borderRadius: 3,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  recentInfo: {
    flex: 1,
  },
  recentNet: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  recentDetails: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
});
