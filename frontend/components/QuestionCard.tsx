import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Question } from '../types';

interface QuestionCardProps {
  question: Question;
  selectedAnswer: string | null;
  onSelectAnswer: (answer: string) => void;
  showResult?: boolean;
  questionNumber: number;
}

// Helper component to render text with **underlined** markers
const FormattedText = ({ text, style }: { text: string; style: any }) => {
  if (!text) return <Text style={style}>{text}</Text>;
  
  // Split by ** markers
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  
  if (parts.length === 1) {
    return <Text style={style}>{text}</Text>;
  }
  
  return (
    <Text style={style}>
      {parts.map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          // Remove ** and render as underlined/bold
          const innerText = part.slice(2, -2);
          return (
            <Text 
              key={index} 
              style={[
                { fontWeight: '700', textDecorationLine: 'underline' }
              ]}
            >
              {innerText}
            </Text>
          );
        }
        return <Text key={index}>{part}</Text>;
      })}
    </Text>
  );
};

export default function QuestionCard({
  question,
  selectedAnswer,
  onSelectAnswer,
  showResult = false,
  questionNumber,
}: QuestionCardProps) {
  const getOptionStyle = (optionKey: string) => {
    if (!showResult) {
      return selectedAnswer === optionKey ? styles.selectedOption : styles.option;
    }

    if (optionKey === question.correct_answer) {
      return styles.correctOption;
    }
    if (selectedAnswer === optionKey && optionKey !== question.correct_answer) {
      return styles.wrongOption;
    }
    return styles.option;
  };

  const getOptionTextStyle = (optionKey: string) => {
    if (!showResult) {
      return selectedAnswer === optionKey ? styles.selectedOptionText : styles.optionText;
    }

    if (optionKey === question.correct_answer) {
      return styles.correctOptionText;
    }
    if (selectedAnswer === optionKey && optionKey !== question.correct_answer) {
      return styles.wrongOptionText;
    }
    return styles.optionText;
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.questionBadge}>
          <Text style={styles.questionNumber}>Soru {questionNumber}</Text>
        </View>
        <View style={[
          styles.difficultyBadge,
          question.difficulty === 'kolay' && styles.easyBadge,
          question.difficulty === 'orta' && styles.mediumBadge,
          question.difficulty === 'zor' && styles.hardBadge,
        ]}>
          <Text style={styles.difficultyText}>
            {question.difficulty.charAt(0).toUpperCase() + question.difficulty.slice(1)}
          </Text>
        </View>
      </View>

      <FormattedText text={question.question_text} style={styles.questionText} />

      <View style={styles.optionsContainer}>
        {(['A', 'B', 'C', 'D'] as const).map((key) => (
          <TouchableOpacity
            key={key}
            style={getOptionStyle(key)}
            onPress={() => !showResult && onSelectAnswer(key)}
            disabled={showResult}
          >
            <View style={[
              styles.optionLabel,
              selectedAnswer === key && !showResult && styles.selectedOptionLabel,
              showResult && key === question.correct_answer && styles.correctOptionLabel,
              showResult && selectedAnswer === key && key !== question.correct_answer && styles.wrongOptionLabel,
            ]}>
              <Text style={[
                styles.optionLabelText,
                selectedAnswer === key && !showResult && styles.selectedOptionLabelText,
                showResult && key === question.correct_answer && styles.correctOptionLabelText,
                showResult && selectedAnswer === key && key !== question.correct_answer && styles.wrongOptionLabelText,
              ]}>
                {key}
              </Text>
            </View>
            <FormattedText text={question.options[key]} style={getOptionTextStyle(key)} />
          </TouchableOpacity>
        ))}
      </View>

      {showResult && question.explanation && (
        <View style={styles.explanationContainer}>
          <Text style={styles.explanationTitle}>Açıklama:</Text>
          <Text style={styles.explanationText}>{question.explanation}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  questionBadge: {
    backgroundColor: '#2196F3',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  questionNumber: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  easyBadge: {
    backgroundColor: '#E8F5E9',
  },
  mediumBadge: {
    backgroundColor: '#FFF3E0',
  },
  hardBadge: {
    backgroundColor: '#FFEBEE',
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: '500',
  },
  questionText: {
    fontSize: 16,
    lineHeight: 24,
    color: '#333',
    marginBottom: 20,
  },
  optionsContainer: {
    gap: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e9ecef',
  },
  selectedOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2196F3',
  },
  correctOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  wrongOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#F44336',
  },
  optionLabel: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e9ecef',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  selectedOptionLabel: {
    backgroundColor: '#2196F3',
  },
  correctOptionLabel: {
    backgroundColor: '#4CAF50',
  },
  wrongOptionLabel: {
    backgroundColor: '#F44336',
  },
  optionLabelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#666',
  },
  selectedOptionLabelText: {
    color: '#fff',
  },
  correctOptionLabelText: {
    color: '#fff',
  },
  wrongOptionLabelText: {
    color: '#fff',
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    color: '#333',
    lineHeight: 22,
  },
  selectedOptionText: {
    flex: 1,
    fontSize: 15,
    color: '#1565C0',
    lineHeight: 22,
    fontWeight: '500',
  },
  correctOptionText: {
    flex: 1,
    fontSize: 15,
    color: '#2E7D32',
    lineHeight: 22,
    fontWeight: '500',
  },
  wrongOptionText: {
    flex: 1,
    fontSize: 15,
    color: '#C62828',
    lineHeight: 22,
    fontWeight: '500',
  },
  explanationContainer: {
    marginTop: 20,
    padding: 16,
    backgroundColor: '#FFF8E1',
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#FFC107',
  },
  explanationTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F57C00',
    marginBottom: 8,
  },
  explanationText: {
    fontSize: 14,
    color: '#5D4037',
    lineHeight: 20,
  },
});
