import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../../../utils/api';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const SUBJECTS_INFO: Record<string, { name: string; color: string }> = {
  turkce: { name: 'Türkçe', color: '#E91E63' },
  inkılap: { name: 'İnkılap Tarihi', color: '#F44336' },
  din: { name: 'Din Kültürü', color: '#673AB7' },
  ingilizce: { name: 'İngilizce', color: '#3F51B5' },
  matematik: { name: 'Matematik', color: '#009688' },
  fen: { name: 'Fen Bilimleri', color: '#4CAF50' },
};

interface AnswerDetail {
  question_id: string;
  selected_answer: string | null;
  correct_answer: string;
  is_correct: boolean | null;
  time_spent: number;
  subject: string;
  question_text: string;
  options: Record<string, string>;
  explanation: string;
}

interface ExamResultData {
  id: string;
  exam_id: string;
  user_id: string;
  answers: AnswerDetail[];
  subject_results: Record<string, { correct: number; wrong: number; empty: number; net: number }>;
  total_correct: number;
  total_wrong: number;
  total_empty: number;
  total_net: number;
  total_time_spent: number;
  created_at: string;
}

// Helper function to format text with **bold** markers
const formatText = (text: string) => {
  if (!text) return text;
  // Replace **text** with styled text
  return text.replace(/\*\*([^*]+)\*\*/g, '[$1]');
};

export default function ExamResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [result, setResult] = useState<ExamResultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'empty'>('all');

  useEffect(() => {
    fetchResult();
  }, [id]);

  const fetchResult = async () => {
    try {
      const resultRes = await api.get(`/exams/${id}/result`);
      setResult(resultRes.data);
    } catch (error) {
      console.error('Error fetching result:', error);
      Alert.alert('Hata', 'Sonuç yüklenemedi');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async (includeAnswers: boolean, includeExplanations: boolean) => {
    try {
      setPdfLoading(true);
      const response = await api.post('/pdf/generate', {
        exam_id: id,
        include_answers: includeAnswers,
        include_explanations: includeExplanations,
      }, {
        responseType: 'blob',
      });

      const fileUri = FileSystem.documentDirectory + `lgs_sinav_${id?.slice(0, 8)}.pdf`;
      
      const reader = new FileReader();
      reader.readAsDataURL(response.data);
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        const base64 = base64data.split(',')[1];
        
        await FileSystem.writeAsStringAsync(fileUri, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri);
        } else {
          Alert.alert('Başarılı', 'PDF kaydedildi');
        }
        setPdfLoading(false);
      };
    } catch (error) {
      console.error('PDF error:', error);
      Alert.alert('Hata', 'PDF oluşturulamadı');
      setPdfLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins} dk ${secs} sn`;
  };

  const getFilteredAnswers = () => {
    if (!result) return [];
    if (reviewFilter === 'all') return result.answers;
    if (reviewFilter === 'wrong') return result.answers.filter(a => a.is_correct === false);
    if (reviewFilter === 'empty') return result.answers.filter(a => a.selected_answer === null);
    return result.answers;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2196F3" />
        <Text style={styles.loadingText}>Sonuçlar yükleniyor...</Text>
      </SafeAreaView>
    );
  }

  if (!result) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <Ionicons name="alert-circle" size={48} color="#F44336" />
        <Text style={styles.errorText}>Sonuç bulunamadı</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.backButtonText}>Ana Sayfaya Dön</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.replace('/(tabs)')} style={styles.closeButton}>
          <Ionicons name="close" size={24} color="#666" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sınav Sonucu</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Main Score */}
        <View style={styles.scoreCard}>
          <Text style={styles.scoreLabel}>Toplam Net</Text>
          <Text style={styles.scoreValue}>{result.total_net.toFixed(2)}</Text>
          <View style={styles.scoreDetails}>
            <View style={styles.scoreDetailItem}>
              <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
              <Text style={styles.scoreDetailText}>{result.total_correct} Doğru</Text>
            </View>
            <View style={styles.scoreDetailItem}>
              <Ionicons name="close-circle" size={20} color="#F44336" />
              <Text style={styles.scoreDetailText}>{result.total_wrong} Yanlış</Text>
            </View>
            <View style={styles.scoreDetailItem}>
              <Ionicons name="remove-circle" size={20} color="#9E9E9E" />
              <Text style={styles.scoreDetailText}>{result.total_empty} Boş</Text>
            </View>
          </View>
          <Text style={styles.timeText}>Süre: {formatTime(result.total_time_spent)}</Text>
        </View>

        {/* Subject Results */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ders Bazlı Sonuçlar</Text>
          {Object.entries(result.subject_results).map(([subject, data]) => (
            <View key={subject} style={styles.subjectCard}>
              <View style={styles.subjectHeader}>
                <View style={[styles.subjectDot, { backgroundColor: SUBJECTS_INFO[subject]?.color || '#666' }]} />
                <Text style={styles.subjectName}>
                  {SUBJECTS_INFO[subject]?.name || subject}
                </Text>
                <Text style={styles.subjectNet}>{data.net.toFixed(2)} net</Text>
              </View>
              <View style={styles.subjectStats}>
                <Text style={styles.subjectStat}>
                  <Text style={{ color: '#4CAF50' }}>{data.correct}</Text> D
                </Text>
                <Text style={styles.subjectStat}>
                  <Text style={{ color: '#F44336' }}>{data.wrong}</Text> Y
                </Text>
                <Text style={styles.subjectStat}>
                  <Text style={{ color: '#9E9E9E' }}>{data.empty}</Text> B
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Review Questions Button */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Soru İnceleme</Text>
          <TouchableOpacity
            style={styles.reviewButton}
            onPress={() => setShowReview(true)}
          >
            <Ionicons name="document-text" size={24} color="#2196F3" />
            <View style={styles.reviewButtonInfo}>
              <Text style={styles.reviewButtonTitle}>Cevapları İncele</Text>
              <Text style={styles.reviewButtonSubtitle}>
                Doğru cevapları ve açıklamaları gör
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color="#999" />
          </TouchableOpacity>
        </View>

        {/* PDF Download */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>PDF İndir</Text>
          <View style={styles.pdfButtons}>
            <TouchableOpacity
              style={styles.pdfButton}
              onPress={() => handleDownloadPDF(false, false)}
              disabled={pdfLoading}
            >
              <Ionicons name="document" size={24} color="#2196F3" />
              <Text style={styles.pdfButtonText}>Sadece Sorular</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pdfButton}
              onPress={() => handleDownloadPDF(true, false)}
              disabled={pdfLoading}
            >
              <Ionicons name="document-text" size={24} color="#4CAF50" />
              <Text style={styles.pdfButtonText}>Cevap Anahtarlı</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pdfButton}
              onPress={() => handleDownloadPDF(true, true)}
              disabled={pdfLoading}
            >
              <Ionicons name="documents" size={24} color="#FF9800" />
              <Text style={styles.pdfButtonText}>Açıklamalı</Text>
            </TouchableOpacity>
          </View>
          {pdfLoading && (
            <View style={styles.pdfLoading}>
              <ActivityIndicator color="#2196F3" />
              <Text style={styles.pdfLoadingText}>PDF hazırlanıyor...</Text>
            </View>
          )}
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.replace('/(tabs)/exams')}
          >
            <Ionicons name="refresh" size={20} color="#fff" />
            <Text style={styles.primaryButtonText}>Yeni Sınav Başlat</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.replace('/(tabs)/stats')}
          >
            <Text style={styles.secondaryButtonText}>İstatistikleri Gör</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Review Modal */}
      <Modal visible={showReview} animationType="slide">
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowReview(false)}>
              <Ionicons name="close" size={28} color="#333" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Cevapları İncele</Text>
            <View style={{ width: 28 }} />
          </View>

          {/* Filter Tabs */}
          <View style={styles.filterTabs}>
            <TouchableOpacity
              style={[styles.filterTab, reviewFilter === 'all' && styles.filterTabActive]}
              onPress={() => setReviewFilter('all')}
            >
              <Text style={[styles.filterTabText, reviewFilter === 'all' && styles.filterTabTextActive]}>
                Tümü ({result.answers.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterTab, reviewFilter === 'wrong' && styles.filterTabActive]}
              onPress={() => setReviewFilter('wrong')}
            >
              <Text style={[styles.filterTabText, reviewFilter === 'wrong' && styles.filterTabTextActive]}>
                Yanlış ({result.total_wrong})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.filterTab, reviewFilter === 'empty' && styles.filterTabActive]}
              onPress={() => setReviewFilter('empty')}
            >
              <Text style={[styles.filterTabText, reviewFilter === 'empty' && styles.filterTabTextActive]}>
                Boş ({result.total_empty})
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.reviewList}>
            {getFilteredAnswers().map((answer, index) => (
              <View key={answer.question_id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <View style={styles.reviewBadge}>
                    <Text style={styles.reviewBadgeText}>
                      Soru {result.answers.indexOf(answer) + 1}
                    </Text>
                  </View>
                  <View style={[
                    styles.reviewStatus,
                    answer.is_correct === true && styles.reviewStatusCorrect,
                    answer.is_correct === false && styles.reviewStatusWrong,
                    answer.selected_answer === null && styles.reviewStatusEmpty,
                  ]}>
                    <Text style={styles.reviewStatusText}>
                      {answer.is_correct === true ? 'Doğru' : answer.is_correct === false ? 'Yanlış' : 'Boş'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.reviewQuestion}>
                  {answer.question_text.replace(/\*\*/g, '')}
                </Text>

                <View style={styles.reviewOptions}>
                  {['A', 'B', 'C', 'D'].map((key) => {
                    const isCorrect = key === answer.correct_answer;
                    const isSelected = key === answer.selected_answer;
                    const isWrongSelection = isSelected && !isCorrect;
                    
                    return (
                      <View 
                        key={key} 
                        style={[
                          styles.reviewOption,
                          isCorrect && styles.reviewOptionCorrect,
                          isWrongSelection && styles.reviewOptionWrong,
                        ]}
                      >
                        <View style={[
                          styles.reviewOptionBadge,
                          isCorrect && styles.reviewOptionBadgeCorrect,
                          isWrongSelection && styles.reviewOptionBadgeWrong,
                        ]}>
                          <Text style={[
                            styles.reviewOptionBadgeText,
                            (isCorrect || isWrongSelection) && styles.reviewOptionBadgeTextHighlight,
                          ]}>
                            {key}
                          </Text>
                        </View>
                        <Text style={[
                          styles.reviewOptionText,
                          isCorrect && styles.reviewOptionTextCorrect,
                          isWrongSelection && styles.reviewOptionTextWrong,
                        ]}>
                          {answer.options[key]?.replace(/\*\*/g, '') || ''}
                        </Text>
                        {isCorrect && (
                          <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                        )}
                        {isWrongSelection && (
                          <Ionicons name="close-circle" size={18} color="#F44336" />
                        )}
                      </View>
                    );
                  })}
                </View>

                {answer.explanation && (
                  <View style={styles.reviewExplanation}>
                    <Text style={styles.reviewExplanationTitle}>Açıklama:</Text>
                    <Text style={styles.reviewExplanationText}>{answer.explanation}</Text>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  errorText: {
    fontSize: 16,
    color: '#F44336',
  },
  backButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#2196F3',
    borderRadius: 8,
  },
  backButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  closeButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  scoreCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
  },
  scoreLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  scoreValue: {
    fontSize: 56,
    fontWeight: '700',
    color: '#2196F3',
    marginBottom: 16,
  },
  scoreDetails: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 12,
  },
  scoreDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  scoreDetailText: {
    fontSize: 14,
    color: '#666',
  },
  timeText: {
    fontSize: 13,
    color: '#999',
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  subjectCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
  },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  subjectDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 10,
  },
  subjectName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  subjectNet: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2196F3',
  },
  subjectStats: {
    flexDirection: 'row',
    gap: 16,
    marginLeft: 20,
  },
  subjectStat: {
    fontSize: 13,
    color: '#666',
  },
  reviewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  reviewButtonInfo: {
    flex: 1,
  },
  reviewButtonTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  reviewButtonSubtitle: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  pdfButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  pdfButton: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  pdfButtonText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  pdfLoading: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  pdfLoadingText: {
    fontSize: 14,
    color: '#666',
  },
  actions: {
    gap: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    backgroundColor: '#2196F3',
    paddingVertical: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#2196F3',
    fontSize: 16,
    fontWeight: '600',
  },
  // Modal styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: '#2196F3',
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  filterTabTextActive: {
    color: '#fff',
  },
  reviewList: {
    flex: 1,
    padding: 16,
  },
  reviewCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  reviewBadge: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  reviewBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2196F3',
  },
  reviewStatus: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  reviewStatusCorrect: {
    backgroundColor: '#E8F5E9',
  },
  reviewStatusWrong: {
    backgroundColor: '#FFEBEE',
  },
  reviewStatusEmpty: {
    backgroundColor: '#F5F5F5',
  },
  reviewStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  reviewQuestion: {
    fontSize: 15,
    lineHeight: 22,
    color: '#333',
    marginBottom: 16,
  },
  reviewOptions: {
    gap: 8,
  },
  reviewOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  reviewOptionCorrect: {
    backgroundColor: '#E8F5E9',
    borderColor: '#4CAF50',
  },
  reviewOptionWrong: {
    backgroundColor: '#FFEBEE',
    borderColor: '#F44336',
  },
  reviewOptionBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e9ecef',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  reviewOptionBadgeCorrect: {
    backgroundColor: '#4CAF50',
  },
  reviewOptionBadgeWrong: {
    backgroundColor: '#F44336',
  },
  reviewOptionBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#666',
  },
  reviewOptionBadgeTextHighlight: {
    color: '#fff',
  },
  reviewOptionText: {
    flex: 1,
    fontSize: 14,
    color: '#333',
  },
  reviewOptionTextCorrect: {
    color: '#2E7D32',
    fontWeight: '500',
  },
  reviewOptionTextWrong: {
    color: '#C62828',
  },
  reviewExplanation: {
    marginTop: 16,
    padding: 14,
    backgroundColor: '#FFF8E1',
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#FFC107',
  },
  reviewExplanationTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F57C00',
    marginBottom: 6,
  },
  reviewExplanationText: {
    fontSize: 14,
    color: '#5D4037',
    lineHeight: 20,
  },
});
