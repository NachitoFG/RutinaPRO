export interface Exercise {
  id: string;
  name: string;
  youtubeUrl: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes: string;
}

export interface Day {
  id: string;
  name: string;
  exercises: Exercise[];
}

export interface Student {
  id: string;
  name: string;
  goal: string;
  days: Day[];
}

export interface AppProfile {
  id: string;
  email: string | null;
  role: 'admin' | 'student';
}

export interface ConfirmState {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: (() => void | Promise<void>) | null;
}

export interface ToastState {
  message: string;
  type: 'success' | 'error';
}

export interface Exercise {
  id: string;
  name: string;
  youtubeUrl: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes: string;
  supersetGroup?: string; // ej: "5" o "A"
}