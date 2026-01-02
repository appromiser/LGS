export interface Question {
  id: string;
  subject: string;
  topic: string;
  difficulty: string;
  question_text: string;
  options: Record<string, string>;
  correct_answer: string;
  explanation?: string;
  source: string;
  created_at: string;
}

export interface User {
  id: string;
  name: string;
  school?: string;
  target_school?: string;
  target_nets: Record<string, number>;
  daily_question_goal: number;
  weekly_exam_goal: number;
  notification_settings: NotificationSettings;
  created_at: string;
  last_activity: string;
}

export interface NotificationSettings {
  enabled: boolean;
  start_hour: number;
  end_hour: number;
  frequency: number;
  weekdays_only: boolean;
}

export interface Exam {
  id: string;
  user_id: string;
  exam_type: string;
  subjects: string[];
  question_ids: string[];
  total_questions: number;
  total_time: number;
  status: string;
  created_at: string;
  started_at?: string;
  completed_at?: string;
}

export interface ExamAnswer {
  question_id: string;
  selected_answer: string | null;
  time_spent: number;
  marked_for_review: boolean;
}

export interface ExamResult {
  id: string;
  exam_id: string;
  user_id: string;
  answers: ExamAnswerDetail[];
  subject_results: Record<string, SubjectResult>;
  total_correct: number;
  total_wrong: number;
  total_empty: number;
  total_net: number;
  total_time_spent: number;
  created_at: string;
}

export interface ExamAnswerDetail {
  question_id: string;
  selected_answer: string | null;
  correct_answer: string;
  is_correct: boolean | null;
  time_spent: number;
  subject: string;
}

export interface SubjectResult {
  correct: number;
  wrong: number;
  empty: number;
  net: number;
}

export interface Subject {
  name: string;
  questions: number;
  time: number;
  type: string;
}

export type Subjects = Record<string, Subject>;
