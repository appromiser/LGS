import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ExamAnswer } from '../types';

interface QuestionNavigatorProps {
  totalQuestions: number;
  currentIndex: number;
  answers: Map<string, ExamAnswer>;
  questionIds: string[];
  onSelectQuestion: (index: number) => void;
  onClose: () => void;
}

export default function QuestionNavigator({
  totalQuestions,
  currentIndex,
  answers,
  questionIds,
  onSelectQuestion,
  onClose,
}: QuestionNavigatorProps) {
  const getQuestionStatus = (questionId: string) => {
    const answer = answers.get(questionId);
    if (!answer) return 'empty';
    if (answer.marked_for_review) return 'marked';
    if (answer.selected_answer) return 'answered';
    return 'empty';
  };

  const getStatusStyle = (status: string, isActive: boolean) => {
    const baseStyle = [styles.questionButton];
    
    if (isActive) {
      baseStyle.push(styles.activeButton);
    } else if (status === 'answered') {
      baseStyle.push(styles.answeredButton);
    } else if (status === 'marked') {
      baseStyle.push(styles.markedButton);
    }
    
    return baseStyle;
  };

  const answeredCount = Array.from(answers.values()).filter(a => a.selected_answer).length;
  const markedCount = Array.from(answers.values()).filter(a => a.marked_for_review).length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Soru Navigasyonu</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Ionicons name="close" size={24} color="#666" />
        </TouchableOpacity>
      </View>

      <View style={styles.stats}>
        <View style={styles.statItem}>
          <View style={[styles.statDot, { backgroundColor: '#4CAF50' }]} />
          <Text style={styles.statText}>Cevaplanan: {answeredCount}</Text>
        </View>
        <View style={styles.statItem}>
          <View style={[styles.statDot, { backgroundColor: '#FFC107' }]} />
          <Text style={styles.statText}>İşaretli: {markedCount}</Text>
        </View>
        <View style={styles.statItem}>
          <View style={[styles.statDot, { backgroundColor: '#e0e0e0' }]} />
          <Text style={styles.statText}>Boş: {totalQuestions - answeredCount}</Text>
        </View>
      </View>

      <ScrollView style={styles.grid} contentContainerStyle={styles.gridContent}>
        <View style={styles.questionsGrid}>
          {questionIds.map((qId, index) => {
            const status = getQuestionStatus(qId);
            const isActive = index === currentIndex;
            
            return (
              <TouchableOpacity
                key={qId}
                style={getStatusStyle(status, isActive)}
                onPress={() => {
                  onSelectQuestion(index);
                  onClose();
                }}
              >
                <Text style={[
                  styles.questionNumber,
                  (isActive || status === 'answered') && styles.activeText,
                ]}>
                  {index + 1}
                </Text>
                {status === 'marked' && (
                  <Ionicons name="flag" size={10} color="#F57C00" style={styles.flagIcon} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  closeButton: {
    padding: 4,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statText: {
    fontSize: 13,
    color: '#666',
  },
  grid: {
    flex: 1,
  },
  gridContent: {
    padding: 16,
  },
  questionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  questionButton: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#e0e0e0',
  },
  activeButton: {
    backgroundColor: '#2196F3',
    borderColor: '#1976D2',
  },
  answeredButton: {
    backgroundColor: '#4CAF50',
    borderColor: '#388E3C',
  },
  markedButton: {
    backgroundColor: '#FFF3E0',
    borderColor: '#FFC107',
  },
  questionNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  activeText: {
    color: '#fff',
  },
  flagIcon: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
});
