import { create } from 'zustand';
import api from '../utils/api';
import { Exam, Question, ExamAnswer, ExamResult } from '../types';

interface ExamState {
  currentExam: Exam | null;
  questions: Question[];
  answers: Map<string, ExamAnswer>;
  currentQuestionIndex: number;
  timeRemaining: number;
  examResult: ExamResult | null;
  loading: boolean;
  error: string | null;

  createExam: (userId: string, examType: string, subjects?: string[], questionCount?: number) => Promise<Exam>;
  loadExam: (examId: string) => Promise<void>;
  startExam: () => Promise<void>;
  setAnswer: (questionId: string, answer: string | null, timeSpent?: number) => void;
  toggleMarkForReview: (questionId: string) => void;
  goToQuestion: (index: number) => void;
  submitExam: (totalTime: number) => Promise<ExamResult>;
  setTimeRemaining: (time: number) => void;
  resetExam: () => void;
}

export const useExamStore = create<ExamState>((set, get) => ({
  currentExam: null,
  questions: [],
  answers: new Map(),
  currentQuestionIndex: 0,
  timeRemaining: 0,
  examResult: null,
  loading: false,
  error: null,

  createExam: async (userId, examType, subjects, questionCount) => {
    try {
      set({ loading: true, error: null });
      const response = await api.post('/exams', {
        user_id: userId,
        exam_type: examType,
        subjects,
        question_count: questionCount,
      });
      const exam = response.data;
      set({ currentExam: exam, loading: false });
      return exam;
    } catch (error) {
      console.error('Error creating exam:', error);
      set({ loading: false, error: 'Sınav oluşturulamadı' });
      throw error;
    }
  },

  loadExam: async (examId: string) => {
    try {
      set({ loading: true, error: null });
      const response = await api.get(`/exams/${examId}`);
      const { exam, questions } = response.data;
      
      const answers = new Map<string, ExamAnswer>();
      questions.forEach((q: Question) => {
        answers.set(q.id, {
          question_id: q.id,
          selected_answer: null,
          time_spent: 0,
          marked_for_review: false,
        });
      });

      set({
        currentExam: exam,
        questions,
        answers,
        currentQuestionIndex: 0,
        timeRemaining: exam.total_time * 60,
        loading: false,
      });
    } catch (error) {
      console.error('Error loading exam:', error);
      set({ loading: false, error: 'Sınav yüklenemedi' });
      throw error;
    }
  },

  startExam: async () => {
    const { currentExam } = get();
    if (!currentExam) return;

    try {
      await api.post(`/exams/${currentExam.id}/start`);
      set((state) => ({
        currentExam: state.currentExam ? { ...state.currentExam, status: 'in_progress' } : null,
      }));
    } catch (error) {
      console.error('Error starting exam:', error);
    }
  },

  setAnswer: (questionId, answer, timeSpent = 0) => {
    set((state) => {
      const newAnswers = new Map(state.answers);
      const existing = newAnswers.get(questionId);
      if (existing) {
        newAnswers.set(questionId, {
          ...existing,
          selected_answer: answer,
          time_spent: existing.time_spent + timeSpent,
        });
      }
      return { answers: newAnswers };
    });
  },

  toggleMarkForReview: (questionId) => {
    set((state) => {
      const newAnswers = new Map(state.answers);
      const existing = newAnswers.get(questionId);
      if (existing) {
        newAnswers.set(questionId, {
          ...existing,
          marked_for_review: !existing.marked_for_review,
        });
      }
      return { answers: newAnswers };
    });
  },

  goToQuestion: (index) => {
    set({ currentQuestionIndex: index });
  },

  submitExam: async (totalTime) => {
    const { currentExam, answers } = get();
    if (!currentExam) throw new Error('No exam loaded');

    try {
      set({ loading: true });
      const answersArray = Array.from(answers.values());
      
      const response = await api.post(`/exams/${currentExam.id}/submit`, {
        answers: answersArray,
        total_time_spent: totalTime,
      });

      const result = response.data;
      set({ examResult: result, loading: false });
      return result;
    } catch (error) {
      console.error('Error submitting exam:', error);
      set({ loading: false, error: 'Sınav gönderilemedi' });
      throw error;
    }
  },

  setTimeRemaining: (time) => set({ timeRemaining: time }),

  resetExam: () => set({
    currentExam: null,
    questions: [],
    answers: new Map(),
    currentQuestionIndex: 0,
    timeRemaining: 0,
    examResult: null,
    loading: false,
    error: null,
  }),
}));
