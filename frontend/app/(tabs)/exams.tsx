import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../../store/userStore';
import { useExamStore } from '../../store/examStore';
import api from '../../utils/api';
import { Subjects } from '../../types';

const EXAM_TYPES = [
  {
    id: 'full',
    title: 'Tam Deneme Sınavı',
    description: '2 oturum, 90 soru, 155 dakika',
    icon: 'document-text',
    color: '#2196F3',
    subjects: ['turkce', 'inkılap', 'din', 'ingilizce', 'matematik', 'fen'],
  },
  {
    id: 'sozel',
    title: 'Sözel Oturum',
    description: '50 soru, 75 dakika',
    icon: 'book',
    color: '#9C27B0',
    subjects: ['turkce', 'inkılap', 'din', 'ingilizce'],
  },
  {
    id: 'sayisal',
    title: 'Sayısal Oturum',
    description: '40 soru, 80 dakika',
    icon: 'calculator',
    color: '#FF9800',
    subjects: ['matematik', 'fen'],
  },
];

const SUBJECTS_INFO: Record<string, { name: string; icon: string; color: string }> = {
  turkce: { name: 'Türkçe', icon: 'text', color: '#E91E63' },
  inkılap: { name: 'İnkılap Tarihi', icon: 'flag', color: '#F44336' },
  din: { name: 'Din Kültürü', icon: 'moon', color: '#673AB7' },
  ingilizce: { name: 'İngilizce', icon: 'globe', color: '#3F51B5' },
  matematik: { name: 'Matematik', icon: 'calculator', color: '#009688' },
  fen: { name: 'Fen Bilimleri', icon: 'flask', color: '#4CAF50' },
};

export default function Exams() {
  const { user } = useUserStore();
  const { createExam, loadExam } = useExamStore();
  const [loading, setLoading] = useState(false);
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [showRandomModal, setShowRandomModal] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState(10);
  const [aiGenerating, setAIGenerating] = useState(false);

  const handleStartExam = async (examType: string, subjects?: string[]) => {
    if (!user) return;

    try {
      setLoading(true);
      const exam = await createExam(user.id, examType, subjects);
      await loadExam(exam.id);
      router.push(`/exam/${exam.id}`);
    } catch (error) {
      Alert.alert('Hata', 'Sınav oluşturulamadı');
    } finally {
      setLoading(false);
    }
  };

  const handleStartRandomExam = async () => {
    if (!user || selectedSubjects.length === 0) {
      Alert.alert('Uyarı', 'En az bir ders seçin');
      return;
    }

    try {
      setLoading(true);
      const response = await api.post('/exams', {
        user_id: user.id,
        exam_type: 'random',
        subjects: selectedSubjects,
        question_count: questionCount,
      });
      await loadExam(response.data.id);
      setShowRandomModal(false);
      router.push(`/exam/${response.data.id}`);
    } catch (error) {
      Alert.alert('Hata', 'Sınav oluşturulamadı');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateAI = async () => {
    if (selectedSubjects.length === 0) {
      Alert.alert('Uyarı', 'En az bir ders seçin');
      return;
    }

    try {
      setAIGenerating(true);
      for (const subject of selectedSubjects) {
        await api.post('/questions/generate', {
          subject,
          count: 5,
          difficulty: 'orta',
        });
      }
      Alert.alert('Başarılı', 'AI soruları oluşturuldu! Şimdi quiz başlatabilirsiniz.');
      setShowAIModal(false);
    } catch (error) {
      Alert.alert('Hata', 'AI soruları oluşturulamadı');
    } finally {
      setAIGenerating(false);
    }
  };

  const toggleSubject = (subject: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(subject)
        ? prev.filter((s) => s !== subject)
        : [...prev, subject]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>Sınav Seç</Text>

        {/* Main Exam Types */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Deneme Sınavları</Text>
          {EXAM_TYPES.map((exam) => (
            <TouchableOpacity
              key={exam.id}
              style={styles.examCard}
              onPress={() => handleStartExam(exam.id)}
              disabled={loading}
            >
              <View style={[styles.examIcon, { backgroundColor: exam.color }]}>
                <Ionicons name={exam.icon as any} size={24} color="#fff" />
              </View>
              <View style={styles.examInfo}>
                <Text style={styles.examTitle}>{exam.title}</Text>
                <Text style={styles.examDescription}>{exam.description}</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color="#ccc" />
            </TouchableOpacity>
          ))}
        </View>

        {/* Quick Options */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hızlı Seçenekler</Text>
          <View style={styles.quickGrid}>
            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => setShowQuizModal(true)}
            >
              <Ionicons name="flash" size={28} color="#FF9800" />
              <Text style={styles.quickTitle}>Ders Quiz</Text>
              <Text style={styles.quickDesc}>Tek ders seç</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => {
                setSelectedSubjects([]);
                setShowRandomModal(true);
              }}
            >
              <Ionicons name="shuffle" size={28} color="#9C27B0" />
              <Text style={styles.quickTitle}>Rastgele</Text>
              <Text style={styles.quickDesc}>Karma sorular</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickCard}
              onPress={() => {
                setSelectedSubjects([]);
                setShowAIModal(true);
              }}
            >
              <Ionicons name="sparkles" size={28} color="#2196F3" />
              <Text style={styles.quickTitle}>AI Üret</Text>
              <Text style={styles.quickDesc}>Yeni sorular</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Subject Quick Start */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Ders Bazlı Quiz</Text>
          <View style={styles.subjectsGrid}>
            {Object.entries(SUBJECTS_INFO).map(([key, info]) => (
              <TouchableOpacity
                key={key}
                style={styles.subjectCard}
                onPress={() => handleStartExam('quiz', [key])}
              >
                <Ionicons name={info.icon as any} size={24} color={info.color} />
                <Text style={styles.subjectName}>{info.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Loading Overlay */}
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>Sınav hazırlanıyor...</Text>
        </View>
      )}

      {/* Quiz Modal */}
      <Modal visible={showQuizModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Ders Seç</Text>
            <View style={styles.modalSubjects}>
              {Object.entries(SUBJECTS_INFO).map(([key, info]) => (
                <TouchableOpacity
                  key={key}
                  style={styles.modalSubjectCard}
                  onPress={() => {
                    setShowQuizModal(false);
                    handleStartExam('quiz', [key]);
                  }}
                >
                  <Ionicons name={info.icon as any} size={28} color={info.color} />
                  <Text style={styles.modalSubjectName}>{info.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setShowQuizModal(false)}
            >
              <Text style={styles.modalCloseText}>İptal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Random Modal */}
      <Modal visible={showRandomModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Rastgele Sınav</Text>
            <Text style={styles.modalSubtitle}>Dersleri seçin:</Text>
            <View style={styles.checkboxGrid}>
              {Object.entries(SUBJECTS_INFO).map(([key, info]) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.checkboxItem,
                    selectedSubjects.includes(key) && styles.checkboxSelected,
                  ]}
                  onPress={() => toggleSubject(key)}
                >
                  <Ionicons
                    name={selectedSubjects.includes(key) ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={selectedSubjects.includes(key) ? '#2196F3' : '#999'}
                  />
                  <Text style={styles.checkboxText}>{info.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.modalSubtitle}>Soru Sayısı: {questionCount}</Text>
            <View style={styles.countButtons}>
              {[5, 10, 15, 20, 30].map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[
                    styles.countButton,
                    questionCount === n && styles.countButtonActive,
                  ]}
                  onPress={() => setQuestionCount(n)}
                >
                  <Text
                    style={[
                      styles.countButtonText,
                      questionCount === n && styles.countButtonTextActive,
                    ]}
                  >
                    {n}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={handleStartRandomExam}
            >
              <Text style={styles.modalButtonText}>Başlat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setShowRandomModal(false)}
            >
              <Text style={styles.modalCloseText}>İptal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* AI Modal */}
      <Modal visible={showAIModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>AI Soru Üret</Text>
            <Text style={styles.modalSubtitle}>Hangi dersler için soru üretilsin?</Text>
            <View style={styles.checkboxGrid}>
              {Object.entries(SUBJECTS_INFO).map(([key, info]) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.checkboxItem,
                    selectedSubjects.includes(key) && styles.checkboxSelected,
                  ]}
                  onPress={() => toggleSubject(key)}
                >
                  <Ionicons
                    name={selectedSubjects.includes(key) ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={selectedSubjects.includes(key) ? '#2196F3' : '#999'}
                  />
                  <Text style={styles.checkboxText}>{info.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={[styles.modalButton, aiGenerating && styles.modalButtonDisabled]}
              onPress={handleGenerateAI}
              disabled={aiGenerating}
            >
              {aiGenerating ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.modalButtonText}>Soruları Üret</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setShowAIModal(false)}
            >
              <Text style={styles.modalCloseText}>İptal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 12,
  },
  examCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
  },
  examIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  examInfo: {
    flex: 1,
  },
  examTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  examDescription: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  quickCard: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  quickTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  quickDesc: {
    fontSize: 11,
    color: '#999',
  },
  subjectsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  subjectCard: {
    width: '31%',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    gap: 6,
  },
  subjectName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#333',
    marginBottom: 16,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  modalSubjects: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  modalSubjectCard: {
    width: '30%',
    backgroundColor: '#f5f5f5',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  modalSubjectName: {
    fontSize: 12,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  checkboxGrid: {
    gap: 8,
    marginBottom: 20,
  },
  checkboxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
  checkboxSelected: {
    backgroundColor: '#E3F2FD',
  },
  checkboxText: {
    fontSize: 15,
    color: '#333',
  },
  countButtons: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  countButton: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    alignItems: 'center',
  },
  countButtonActive: {
    backgroundColor: '#2196F3',
  },
  countButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#666',
  },
  countButtonTextActive: {
    color: '#fff',
  },
  modalButton: {
    backgroundColor: '#2196F3',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  modalButtonDisabled: {
    backgroundColor: '#90CAF9',
  },
  modalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalClose: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalCloseText: {
    color: '#666',
    fontSize: 16,
  },
});
