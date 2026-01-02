import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../../store/userStore';
import api from '../../utils/api';

const SUBJECTS_INFO: Record<string, { name: string; color: string }> = {
  turkce: { name: 'Türkçe', color: '#E91E63' },
  inkılap: { name: 'İnkılap Tarihi', color: '#F44336' },
  din: { name: 'Din Kültürü', color: '#673AB7' },
  ingilizce: { name: 'İngilizce', color: '#3F51B5' },
  matematik: { name: 'Matematik', color: '#009688' },
  fen: { name: 'Fen Bilimleri', color: '#4CAF50' },
};

export default function Stats() {
  const { user } = useUserStore();
  const [stats, setStats] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    if (!user) return;
    try {
      const response = await api.get(`/stats/${user.id}`);
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [user]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchStats();
    setRefreshing(false);
  };

  const getMaxNet = () => {
    if (!stats?.subject_stats) return 20;
    const nets = Object.values(stats.subject_stats).map((s: any) => s.average_net || 0);
    return Math.max(20, ...nets);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text style={styles.title}>İstatistikler</Text>

        {/* Overview Cards */}
        <View style={styles.overviewGrid}>
          <View style={[styles.overviewCard, { backgroundColor: '#E3F2FD' }]}>
            <Ionicons name="document-text" size={28} color="#2196F3" />
            <Text style={styles.overviewValue}>{stats?.total_exams || 0}</Text>
            <Text style={styles.overviewLabel}>Toplam Deneme</Text>
          </View>
          <View style={[styles.overviewCard, { backgroundColor: '#E8F5E9' }]}>
            <Ionicons name="help-circle" size={28} color="#4CAF50" />
            <Text style={styles.overviewValue}>{stats?.total_questions || 0}</Text>
            <Text style={styles.overviewLabel}>Çözülen Soru</Text>
          </View>
          <View style={[styles.overviewCard, { backgroundColor: '#FFF3E0' }]}>
            <Ionicons name="trending-up" size={28} color="#FF9800" />
            <Text style={styles.overviewValue}>{stats?.average_net?.toFixed(1) || '0'}</Text>
            <Text style={styles.overviewLabel}>Ortalama Net</Text>
          </View>
        </View>

        {/* Subject Performance */}
        {stats?.subject_stats && Object.keys(stats.subject_stats).length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ders Performansı</Text>
            <View style={styles.chartContainer}>
              {Object.entries(stats.subject_stats).map(([subject, data]: [string, any]) => {
                const maxNet = getMaxNet();
                const percentage = ((data.average_net || 0) / maxNet) * 100;
                return (
                  <View key={subject} style={styles.barItem}>
                    <Text style={styles.barLabel}>
                      {SUBJECTS_INFO[subject]?.name || subject}
                    </Text>
                    <View style={styles.barContainer}>
                      <View
                        style={[
                          styles.bar,
                          {
                            width: `${Math.max(percentage, 2)}%`,
                            backgroundColor: SUBJECTS_INFO[subject]?.color || '#666',
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.barValue}>{data.average_net?.toFixed(1) || '0'}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Subject Details */}
        {stats?.subject_stats && Object.keys(stats.subject_stats).length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Detaylı İstatistikler</Text>
            {Object.entries(stats.subject_stats).map(([subject, data]: [string, any]) => (
              <View key={subject} style={styles.detailCard}>
                <View style={styles.detailHeader}>
                  <View
                    style={[
                      styles.detailDot,
                      { backgroundColor: SUBJECTS_INFO[subject]?.color || '#666' },
                    ]}
                  />
                  <Text style={styles.detailTitle}>
                    {SUBJECTS_INFO[subject]?.name || subject}
                  </Text>
                </View>
                <View style={styles.detailStats}>
                  <View style={styles.detailStat}>
                    <Text style={styles.detailStatValue}>{data.correct}</Text>
                    <Text style={styles.detailStatLabel}>Doğru</Text>
                  </View>
                  <View style={styles.detailStat}>
                    <Text style={styles.detailStatValue}>{data.wrong}</Text>
                    <Text style={styles.detailStatLabel}>Yanlış</Text>
                  </View>
                  <View style={styles.detailStat}>
                    <Text style={styles.detailStatValue}>{data.empty}</Text>
                    <Text style={styles.detailStatLabel}>Boş</Text>
                  </View>
                  <View style={styles.detailStat}>
                    <Text style={[styles.detailStatValue, { color: '#2196F3' }]}>
                      {data.average_net?.toFixed(1) || '0'}
                    </Text>
                    <Text style={styles.detailStatLabel}>Ort. Net</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Progress Over Time */}
        {stats?.progress && stats.progress.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>İlerleme</Text>
            <View style={styles.progressList}>
              {stats.progress.slice(-10).reverse().map((item: any, index: number) => (
                <View key={index} style={styles.progressItem}>
                  <Text style={styles.progressDate}>
                    {new Date(item.date).toLocaleDateString('tr-TR')}
                  </Text>
                  <View style={styles.progressBar}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.min((item.net / 90) * 100, 100)}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.progressValue}>{item.net.toFixed(1)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Empty State */}
        {(!stats || stats.total_exams === 0) && (
          <View style={styles.emptyState}>
            <Ionicons name="bar-chart-outline" size={64} color="#ccc" />
            <Text style={styles.emptyTitle}>Henüz veri yok</Text>
            <Text style={styles.emptyText}>
              İlk deneme sınavını çözdükten sonra istatistiklerini burada görebilirsin.
            </Text>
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
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#333',
    marginBottom: 20,
  },
  overviewGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  overviewCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  overviewValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
  },
  overviewLabel: {
    fontSize: 11,
    color: '#666',
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  chartContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    gap: 16,
  },
  barItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  barLabel: {
    width: 90,
    fontSize: 12,
    color: '#666',
  },
  barContainer: {
    flex: 1,
    height: 12,
    backgroundColor: '#f0f0f0',
    borderRadius: 6,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 6,
  },
  barValue: {
    width: 40,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
  },
  detailCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  detailTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  detailStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  detailStat: {
    alignItems: 'center',
  },
  detailStatValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
  },
  detailStatLabel: {
    fontSize: 11,
    color: '#999',
    marginTop: 2,
  },
  progressList: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  progressItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressDate: {
    width: 70,
    fontSize: 11,
    color: '#999',
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: '#f0f0f0',
    borderRadius: 4,
    marginHorizontal: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2196F3',
    borderRadius: 4,
  },
  progressValue: {
    width: 40,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '600',
    color: '#2196F3',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
});
