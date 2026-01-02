import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Modal,
  BackHandler,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useExamStore } from '../../store/examStore';
import Timer from '../../components/Timer';
import QuestionCard from '../../components/QuestionCard';
import QuestionNavigator from '../../components/QuestionNavigator';

export default function ExamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    currentExam,
    questions,
    answers,
    currentQuestionIndex,
    timeRemaining,
    loading,
    loadExam,
    startExam,
    setAnswer,
    toggleMarkForReview,
    goToQuestion,
    submitExam,
    setTimeRemaining,
    resetExam,
  } = useExamStore();

  const [showNavigator, setShowNavigator] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const startTimeRef = useRef<number>(Date.now());
  const questionStartTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    if (id) {
      loadExam(id).then(() => {
        startExam();
        startTimeRef.current = Date.now();
        questionStartTimeRef.current = Date.now();
      });
    }

    return () => {
      // Clean up on unmount
    };
  }, [id]);

  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowConfirm(true);
      return true;
    });

    return () => backHandler.remove();
  }, []);

  const currentQuestion = questions[currentQuestionIndex];
  const currentAnswer = currentQuestion ? answers.get(currentQuestion.id) : null;

  const handleTimeUpdate = useCallback((time: number) => {
    setTimeRemaining(time);
  }, []);

  const handleTimeUp = useCallback(() => {
    Alert.alert('Süre Doldu!', 'Sınavınız otomatik olarak gönderilecek.', [
      { text: 'Tamam', onPress: () => handleSubmit() },
    ]);
  }, []);

  const handleSelectAnswer = (answer: string) => {
    if (!currentQuestion) return;
    const timeSpent = Math.floor((Date.now() - questionStartTimeRef.current) / 1000);
    setAnswer(currentQuestion.id, answer, timeSpent);
  };

  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      questionStartTimeRef.current = Date.now();
      goToQuestion(currentQuestionIndex + 1);
    }
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      questionStartTimeRef.current = Date.now();
      goToQuestion(currentQuestionIndex - 1);
    }
  };

  const handleMarkForReview = () => {
    if (currentQuestion) {
      toggleMarkForReview(currentQuestion.id);
    }
  };

  const handleSubmit = async () => {
    try {
      const totalTime = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const result = await submitExam(totalTime);
      router.replace(`/exam/result/${currentExam?.id}`);
    } catch (error) {
      Alert.alert('Hata', 'Sınav gönderilemedi');
    }
  };

  const handleExit = () => {
    resetExam();
    router.replace('/(tabs)');
  };

  if (loading || !currentExam || !currentQuestion) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Sınav yükleniyor...</Text>
      </SafeAreaView>
    );
  }

  const answeredCount = Array.from(answers.values()).filter((a) => a.selected_answer).length;
  const isMarked = currentAnswer?.marked_for_review || false;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => setShowConfirm(true)} style={styles.exitButton}>
          <Ionicons name="close" size={24} color="#666" />
        </TouchableOpacity>
        <Timer
          timeRemaining={timeRemaining}
          onTimeUpdate={handleTimeUpdate}
          onTimeUp={handleTimeUp}
        />
        <TouchableOpacity onPress={() => setShowNavigator(true)} style={styles.navButton}>
          <Text style={styles.navButtonText}>{answeredCount}/{questions.length}</Text>
          <Ionicons name="grid" size={20} color="#2196F3" />
        </TouchableOpacity>
      </View>

      {/* Question */}
      <View style={styles.questionContainer}>
        <QuestionCard
          question={currentQuestion}
          selectedAnswer={currentAnswer?.selected_answer || null}
          onSelectAnswer={handleSelectAnswer}
          questionNumber={currentQuestionIndex + 1}
        />
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.footerTop}>
          <TouchableOpacity
            style={[styles.markButton, isMarked && styles.markButtonActive]}
            onPress={handleMarkForReview}
          >
            <Ionicons
              name={isMarked ? 'flag' : 'flag-outline'}
              size={20}
              color={isMarked ? '#F57C00' : '#666'}
            />
            <Text style={[styles.markButtonText, isMarked && styles.markButtonTextActive]}>
              {isMarked ? 'İşaretlendi' : 'İşaretle'}
            </Text>
          </TouchableOpacity>

          {currentQuestionIndex === questions.length - 1 && (
            <TouchableOpacity style={styles.submitButton} onPress={() => setShowConfirm(true)}>
              <Text style={styles.submitButtonText}>Sınavı Bitir</Text>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.navigation}>
          <TouchableOpacity
            style={[styles.navArrow, currentQuestionIndex === 0 && styles.navArrowDisabled]}
            onPress={handlePrevious}
            disabled={currentQuestionIndex === 0}
          >
            <Ionicons
              name="chevron-back"
              size={28}
              color={currentQuestionIndex === 0 ? '#ccc' : '#2196F3'}
            />
            <Text style={[styles.navArrowText, currentQuestionIndex === 0 && styles.navArrowTextDisabled]}>
              Önceki
            </Text>
          </TouchableOpacity>

          <View style={styles.progressIndicator}>
            <Text style={styles.progressText}>
              {currentQuestionIndex + 1} / {questions.length}
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.navArrow,
              currentQuestionIndex === questions.length - 1 && styles.navArrowDisabled,
            ]}
            onPress={handleNext}
            disabled={currentQuestionIndex === questions.length - 1}
          >
            <Text style={[
              styles.navArrowText,
              currentQuestionIndex === questions.length - 1 && styles.navArrowTextDisabled,
            ]}>
              Sonraki
            </Text>
            <Ionicons
              name="chevron-forward"
              size={28}
              color={currentQuestionIndex === questions.length - 1 ? '#ccc' : '#2196F3'}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Navigator Modal */}
      <Modal visible={showNavigator} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <QuestionNavigator
            totalQuestions={questions.length}
            currentIndex={currentQuestionIndex}
            answers={answers}
            questionIds={questions.map((q) => q.id)}
            onSelectQuestion={(index) => {
              questionStartTimeRef.current = Date.now();
              goToQuestion(index);
            }}
            onClose={() => setShowNavigator(false)}
          />
        </View>
      </Modal>

      {/* Confirm Modal */}
      <Modal visible={showConfirm} animationType="fade" transparent>
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmContent}>
            <Ionicons name="warning" size={48} color="#FF9800" />
            <Text style={styles.confirmTitle}>Sınavı Bitir?</Text>
            <Text style={styles.confirmText}>
              {answeredCount} / {questions.length} soru cevaplanmış.
              {questions.length - answeredCount > 0 &&
                ` ${questions.length - answeredCount} soru boş bırakılacak.`}
            </Text>
            <View style={styles.confirmButtons}>
              <TouchableOpacity
                style={styles.confirmCancel}
                onPress={() => setShowConfirm(false)}
              >
                <Text style={styles.confirmCancelText}>Devam Et</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmSubmit} onPress={handleSubmit}>
                <Text style={styles.confirmSubmitText}>Bitir</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.exitLink} onPress={handleExit}>
              <Text style={styles.exitLinkText}>Sınavı İptal Et</Text>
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
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  exitButton: {
    padding: 8,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  navButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2196F3',
  },
  questionContainer: {
    flex: 1,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fafafa',
  },
  footerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  markButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 20,
  },
  markButtonActive: {
    backgroundColor: '#FFF3E0',
  },
  markButtonText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  markButtonTextActive: {
    color: '#F57C00',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#4CAF50',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  navArrowDisabled: {
    opacity: 0.5,
  },
  navArrowText: {
    fontSize: 14,
    color: '#2196F3',
    fontWeight: '500',
  },
  navArrowTextDisabled: {
    color: '#ccc',
  },
  progressIndicator: {
    backgroundColor: '#e0e0e0',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
  },
  progressText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    width: '100%',
  },
  confirmTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  confirmText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
  },
  confirmCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  confirmSubmit: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#4CAF50',
    alignItems: 'center',
  },
  confirmSubmitText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  exitLink: {
    marginTop: 16,
    padding: 8,
  },
  exitLinkText: {
    fontSize: 14,
    color: '#F44336',
  },
});
