import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dumbbell,
  User,
  Users,
  Plus,
  Trash2,
  Edit3,
  ChevronUp,
  ChevronDown,
  Check,
  CheckCircle2,
  Clock,
  Youtube,
  MessageSquare,
  Download,
  Upload,
  Eye,
  EyeOff,
  Save,
  X,
  Calendar,
  AlertCircle,
  Loader2,
  LogOut,
  Sparkles,
  ChevronRight
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type {
  AppProfile,
  ConfirmState,
  Day,
  Exercise,
  Student,
  ToastState
} from '@/lib/types';
import { DEMO_STUDENT } from '@/lib/demoData';
import { extractYouTubeId, uid } from '@/lib/utils';
import { RestTimer } from '@/components/RestTimer';
import { YouTubeEmbed } from '@/components/YouTubeEmbed';
import { ConfirmModal } from '@/components/ConfirmModal';
import { AuthScreen } from '@/components/AuthScreen';

type SyncStatus = 'ok' | 'guardando' | 'error';
type Mode = 'student' | 'coach';

interface ExerciseFormState {
  name: string;
  youtubeUrl: string;
  sets: string;
  reps: string;
  restSeconds: string;
  notes: string;
  supersetGroup: string;
}

const EMPTY_EXERCISE_FORM: ExerciseFormState = {
  name: '',
  youtubeUrl: '',
  sets: '3',
  reps: '10-12',
  restSeconds: '90',
  notes: '',
  supersetGroup: ''
};

function getExerciseLabel(exercises: Exercise[], index: number): string {
  const current = exercises[index];
  if (!current.supersetGroup?.trim()) {
    return String(index + 1);
  }

  const group = current.supersetGroup.trim().toUpperCase();
  const sameGroup = exercises.filter(
    (ex) => ex.supersetGroup?.trim().toUpperCase() === group
  );

  if (sameGroup.length === 1) return group;

  const posInGroup = sameGroup.findIndex((ex) => ex.id === current.id);
  const letter = String.fromCharCode(65 + posInGroup); // 0 -> A, 1 -> B, 2 -> C...
  return `${group}${letter}`;
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('ok');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [mode, setMode] = useState<Mode>('student');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);

  const [completedSets, setCompletedSets] = useState<Record<string, boolean>>({});
  const [expandedVideos, setExpandedVideos] = useState<Record<string, boolean>>({});

  const [toast, setToast] = useState<ToastState | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null
  });

  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentGoal, setNewStudentGoal] = useState('');
  const [editingStudent, setEditingStudent] = useState<
    { id: string; name: string; goal: string } | null
  >(null);
  const [newDayName, setNewDayName] = useState('');
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [editingDayName, setEditingDayName] = useState('');

  const [exerciseFormOpen, setExerciseFormOpen] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [exForm, setExForm] = useState<ExerciseFormState>(EMPTY_EXERCISE_FORM);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setStudents([]);
    setSelectedStudentId(null);
    setSelectedDayId(null);
    setMode('student');
    setLoading(true);
    setLoadError(null);
  };

  // --- SESIÓN Y PERFIL ---
  useEffect(() => {
    let cancelled = false;

    const fetchProfile = async (userId: string) => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, email, role')
          .eq('id', userId)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          console.error('Error cargando perfil:', error);
          setLoadError(`Error al leer tu perfil: ${error.message}`);
          setAuthReady(true);
          return;
        }

        if (!data) {
          console.warn('No se encontró fila en profiles para:', userId);
          setLoadError('Tu cuenta se creó, pero no se encontró tu perfil en la base de datos.');
          setAuthReady(true);
          return;
        }

        setLoadError(null);
        setProfile(data as AppProfile);
        setAuthReady(true);
      } catch (err) {
        if (cancelled) return;
        console.error('Error inesperado cargando perfil:', err);
        setLoadError('Error de conexión al verificar tu cuenta.');
        setAuthReady(true);
      }
    };

    supabase.auth.getSession().then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        console.error('Error getSession:', error);
        setAuthReady(true);
        return;
      }
      if (data.session?.user) {
        fetchProfile(data.session.user.id);
      } else {
        setAuthReady(true);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setStudents([]);
        setLoadError(null);
        setAuthReady(true);
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        setTimeout(() => {
          if (!cancelled) fetchProfile(session.user.id);
        }, 0);
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isAdmin = profile?.role === 'admin';

  // --- CARGA DE RUTINAS DESDE SUPABASE ---
  useEffect(() => {
    if (!profile) return;
    let cancelled = false;

    const load = async () => {
      const { data, error } = await supabase
        .from('students')
        .select('id, name, goal, days');

      if (cancelled) return;

      if (error) {
        console.error('Error leyendo rutinas:', error);
        setLoadError('No se pudo conectar con la base de datos.');
        setSyncStatus('error');
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as Student[];

      if (rows.length === 0 && isAdmin) {
        const { error: seedError } = await supabase
          .from('students')
          .upsert(DEMO_STUDENT);
        if (cancelled) return;
        if (seedError) {
          console.error('Error inicializando datos demo:', seedError);
          setSyncStatus('error');
        }
        setStudents([DEMO_STUDENT]);
        setLoading(false);
        setSyncStatus('ok');
        return;
      }

      rows.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setStudents(rows);
      setLoading(false);
      setSyncStatus('ok');
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [profile, isAdmin]);

  // Los alumnos no acceden al modo entrenador
  useEffect(() => {
    if (profile && profile.role !== 'admin' && mode === 'coach') {
      setMode('student');
    }
  }, [profile, mode]);

  // Mantener alumno y día seleccionados válidos
  useEffect(() => {
    if (students.length === 0) {
      setSelectedStudentId(null);
      setSelectedDayId(null);
      return;
    }
    const foundStudent = students.find((s) => s.id === selectedStudentId);
    const activeStudent = foundStudent || students[0];
    if (activeStudent.id !== selectedStudentId) {
      setSelectedStudentId(activeStudent.id);
    }

    const days = activeStudent.days || [];
    if (days.length === 0) {
      setSelectedDayId(null);
    } else if (!days.find((d) => d.id === selectedDayId)) {
      setSelectedDayId(days[0].id);
    }
  }, [students, selectedStudentId, selectedDayId]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const activeDay = useMemo<Day | null>(() => {
    if (!activeStudent || !activeStudent.days) return null;
    return activeStudent.days.find((d) => d.id === selectedDayId) || null;
  }, [activeStudent, selectedDayId]);

  const dayProgress = useMemo(() => {
    if (!activeDay || !activeDay.exercises || activeDay.exercises.length === 0) {
      return { completed: 0, total: 0, percent: 0 };
    }
    let total = 0;
    let completed = 0;
    activeDay.exercises.forEach((ex) => {
      const setsCount = Math.max(1, Number(ex.sets) || 1);
      total += setsCount;
      for (let i = 0; i < setsCount; i++) {
        if (completedSets[`${ex.id}-${i}`]) completed++;
      }
    });
    return {
      completed,
      total,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0
    };
  }, [activeDay, completedSets]);

  // --- GUARDADO Y ELIMINACIÓN EN SUPABASE ---
  const saveStudentDoc = async (studentData: Student) => {
    setSyncStatus('guardando');
    const { error } = await supabase
      .from('students')
      .upsert({
        id: studentData.id,
        name: studentData.name,
        goal: studentData.goal,
        days: studentData.days
      });

    if (error) {
      console.error('Error guardando alumno:', error);
      setSyncStatus('error');
      showToast('Error al guardar en la base de datos', 'error');
      return;
    }

    setStudents((prev) => {
      const next = prev.some((s) => s.id === studentData.id)
        ? prev.map((s) => (s.id === studentData.id ? studentData : s))
        : [...prev, studentData];
      return [...next].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    });
    setSyncStatus('ok');
  };

  const deleteStudentDoc = async (studentId: string) => {
    setSyncStatus('guardando');
    const { error } = await supabase.from('students').delete().eq('id', studentId);

    if (error) {
      console.error('Error eliminando alumno:', error);
      setSyncStatus('error');
      showToast('Error al eliminar', 'error');
      return;
    }

    setStudents((prev) => prev.filter((s) => s.id !== studentId));
    setSyncStatus('ok');
    showToast('Alumno eliminado');
  };

  // --- ACCIONES DEL ENTRENADOR ---
  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentName.trim()) return;
    const newStudent: Student = {
      id: `alumno-${uid()}`,
      name: newStudentName.trim(),
      goal: newStudentGoal.trim() || 'Entrenamiento General',
      days: [
        {
          id: `dia-${uid()}`,
          name: 'Día 1: Rutina Inicial',
          exercises: []
        }
      ]
    };
    await saveStudentDoc(newStudent);
    setSelectedStudentId(newStudent.id);
    setSelectedDayId(newStudent.days[0].id);
    setNewStudentName('');
    setNewStudentGoal('');
    showToast('Alumno creado correctamente');
  };

  const handleSaveStudentEdit = async () => {
    if (!editingStudent || !editingStudent.name.trim()) return;
    const target = students.find((s) => s.id === editingStudent.id);
    if (!target) return;
    await saveStudentDoc({
      ...target,
      name: editingStudent.name.trim(),
      goal: editingStudent.goal.trim()
    });
    setEditingStudent(null);
    showToast('Datos del alumno actualizados');
  };

  const promptDeleteStudent = (student: Student) => {
    setConfirmState({
      isOpen: true,
      title: 'Eliminar alumno',
      message: `¿Seguro que querés eliminar a "${student.name}" y toda su rutina? Esta acción no se puede deshacer.`,
      onConfirm: () => {
        deleteStudentDoc(student.id);
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleAddDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent || !newDayName.trim()) return;
    const newDay: Day = {
      id: `dia-${uid()}`,
      name: newDayName.trim(),
      exercises: []
    };
    await saveStudentDoc({
      ...activeStudent,
      days: [...(activeStudent.days || []), newDay]
    });
    setSelectedDayId(newDay.id);
    setNewDayName('');
    showToast('Día agregado a la rutina');
  };

  const handleSaveDayName = async (dayId: string) => {
    if (!activeStudent || !editingDayName.trim()) return;
    await saveStudentDoc({
      ...activeStudent,
      days: (activeStudent.days || []).map((d) =>
        d.id === dayId ? { ...d, name: editingDayName.trim() } : d
      )
    });
    setEditingDayId(null);
    showToast('Nombre del día actualizado');
  };

  const promptDeleteDay = (day: Day) => {
    if (!activeStudent) return;
    setConfirmState({
      isOpen: true,
      title: 'Eliminar día',
      message: `¿Seguro que querés eliminar "${day.name}" y todos sus ejercicios?`,
      onConfirm: async () => {
        await saveStudentDoc({
          ...activeStudent,
          days: (activeStudent.days || []).filter((d) => d.id !== day.id)
        });
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        showToast('Día eliminado');
      }
    });
  };

  const handleMoveDay = async (dayId: string, direction: 'up' | 'down') => {
  if (!activeStudent) return;
  const days = [...activeStudent.days];
  const index = days.findIndex((d) => d.id === dayId);
  if (index === -1) return;

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= days.length) return;

  // Intercambiar posiciones
  const temp = days[index];
  days[index] = days[targetIndex];
  days[targetIndex] = temp;

  const updatedStudent = { ...activeStudent, days };
  await saveStudentDoc(updatedStudent);
};

  const openNewExerciseForm = () => {
    setEditingExerciseId(null);
    setExForm(EMPTY_EXERCISE_FORM);
    setExerciseFormOpen(true);
  };

  const openEditExerciseForm = (exercise: Exercise) => {
  setEditingExerciseId(exercise.id);
  setExForm({
    name: exercise.name || '',
    youtubeUrl: exercise.youtubeUrl || '',
    sets: String(exercise.sets || 3),
    reps: exercise.reps || '10-12',
    restSeconds: String(exercise.restSeconds ?? 90),
    notes: exercise.notes || '',
    supersetGroup: exercise.supersetGroup || ''
  });
  setExerciseFormOpen(true);
};

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent || !activeDay || !exForm.name.trim()) return;

    const cleanExercise: Exercise = {
  id: editingExerciseId || `ej-${uid()}`,
  name: exForm.name.trim(),
  youtubeUrl: exForm.youtubeUrl.trim(),
  sets: Math.max(1, Number(exForm.sets) || 1),
  reps: exForm.reps.trim() || '10',
  restSeconds: Math.max(0, Number(exForm.restSeconds) || 0),
  notes: exForm.notes.trim(),
  supersetGroup: exForm.supersetGroup.trim() || undefined
};

    const updatedDays = (activeStudent.days || []).map((d) => {
      if (d.id !== activeDay.id) return d;
      const list = d.exercises || [];
      if (editingExerciseId) {
        return {
          ...d,
          exercises: list.map((ex) =>
            ex.id === editingExerciseId ? cleanExercise : ex
          )
        };
      }
      return { ...d, exercises: [...list, cleanExercise] };
    });

    await saveStudentDoc({ ...activeStudent, days: updatedDays });
    setExerciseFormOpen(false);
    showToast(editingExerciseId ? 'Ejercicio actualizado' : 'Ejercicio agregado');
  };

  const handleMoveExercise = async (index: number, direction: -1 | 1) => {
    if (!activeStudent || !activeDay) return;
    const list = [...(activeDay.exercises || [])];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const temp = list[index];
    list[index] = list[targetIdx];
    list[targetIdx] = temp;

    const updatedDays = (activeStudent.days || []).map((d) =>
      d.id === activeDay.id ? { ...d, exercises: list } : d
    );
    await saveStudentDoc({ ...activeStudent, days: updatedDays });
  };

  const promptDeleteExercise = (exercise: Exercise) => {
    if (!activeStudent || !activeDay) return;
    setConfirmState({
      isOpen: true,
      title: 'Eliminar ejercicio',
      message: `¿Seguro que querés eliminar "${exercise.name}"?`,
      onConfirm: async () => {
        const updatedDays = (activeStudent.days || []).map((d) =>
          d.id === activeDay.id
            ? {
                ...d,
                exercises: (d.exercises || []).filter(
                  (ex) => ex.id !== exercise.id
                )
              }
            : d
        );
        await saveStudentDoc({ ...activeStudent, days: updatedDays });
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        showToast('Ejercicio eliminado');
      }
    });
  };

  // --- EXPORTAR / IMPORTAR JSON ---
  const handleExportJSON = () => {
    const dataStr = JSON.stringify(students, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rutinas-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON descargado');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(String(evt.target?.result));
        const list = Array.isArray(parsed) ? parsed : [parsed];
        let count = 0;
        for (const item of list) {
          if (item && item.name) {
            await saveStudentDoc({
              id: item.id || `alumno-${uid()}`,
              name: item.name,
              goal: item.goal || '',
              days: Array.isArray(item.days) ? item.days : []
            });
            count++;
          }
        }
        showToast(`${count} alumno(s) importados correctamente`);
      } catch (err) {
        console.error('Error importando JSON:', err);
        showToast('El archivo JSON no tiene un formato válido', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // --- MARCAS DE SERIES ---
  const toggleSet = (exerciseId: string, setIndex: number) => {
    const key = `${exerciseId}-${setIndex}`;
    setCompletedSets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleVideo = (exerciseId: string) => {
    setExpandedVideos((prev) => ({
      ...prev,
      [exerciseId]: prev[exerciseId] === false ? true : false
    }));
  };

  const resetDayChecks = () => {
    if (!activeDay) return;
    const next = { ...completedSets };
    (activeDay.exercises || []).forEach((ex) => {
      const setsCount = Math.max(1, Number(ex.sets) || 1);
      for (let i = 0; i < setsCount; i++) {
        delete next[`${ex.id}-${i}`];
      }
    });
    setCompletedSets(next);
    showToast('Progreso del día reiniciado');
  };

  // --- PANTALLA DE ERROR DE CONEXIÓN ---
  if (loadError) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 mb-4">
          <AlertCircle className="w-8 h-8 text-rose-400" />
        </div>
        <h2 className="text-lg font-semibold">No se pudo conectar</h2>
        <p className="text-sm text-zinc-400 mt-1 max-w-sm">{loadError}</p>
        <div className="flex gap-2 mt-5">
          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.reload();
            }}
            className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-semibold transition-colors"
          >
            Cerrar sesión
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-bold transition-colors"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  // --- PANTALLA DE INICIO DE SESIÓN ---
  if (!profile) {
    if (authReady) return <AuthScreen />;
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-4">
          <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
        </div>
        <h2 className="text-lg font-semibold">Iniciando...</h2>
        <p className="text-sm text-zinc-500 mt-1">Verificando tu sesión</p>
      </div>
    );
  }

  // --- PANTALLA DE CARGA ---
  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-4">
          <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
        </div>
        <h2 className="text-lg font-semibold">Cargando rutinas...</h2>
        <p className="text-sm text-zinc-500 mt-1">Sincronizando datos</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans pb-16 selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* ENCABEZADO */}
      <header className="sticky top-0 z-40 bg-zinc-950/85 backdrop-blur-xl border-b border-zinc-800/80">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <Dumbbell className="w-5 h-5 text-zinc-950" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-white leading-tight">
                  Rutina<span className="text-emerald-400">Pro</span>
                </h1>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      syncStatus === 'ok'
                        ? 'bg-emerald-400'
                        : syncStatus === 'guardando'
                        ? 'bg-sky-400 animate-pulse'
                        : 'bg-rose-400'
                    }`}
                  />
                  {syncStatus === 'ok'
                    ? 'Sincronizado'
                    : syncStatus === 'guardando'
                    ? 'Guardando...'
                    : 'Sin conexión'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setMode('student')}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                    mode === 'student'
                      ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <User className="w-4 h-4" />
                  Vista Alumno
                </button>
                <button
                  type="button"
                  onClick={() => setMode('coach')}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                    mode === 'coach'
                      ? 'bg-sky-500 text-zinc-950 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Edit3 className="w-4 h-4" />
                  Modo Entrenador
                </button>
              </div>
            )}
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5">
              <span className="hidden sm:inline text-xs text-zinc-400 max-w-[140px] truncate">
                {profile?.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                title="Cerrar sesión"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* ==================== VISTA ALUMNO ==================== */}
        {mode === 'student' && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-zinc-300 font-semibold text-sm">
                  <Users className="w-4 h-4 text-emerald-400" />
                  {isAdmin ? 'Seleccionar alumno' : 'Mi rutina'}
                </div>
                {isAdmin && (
                  <select
                    value={selectedStudentId || ''}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full sm:w-72 rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.goal ? `— ${s.goal}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {activeStudent && (activeStudent.days || []).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-zinc-400 text-xs font-medium uppercase tracking-wider">
                    <Calendar className="w-3.5 h-3.5" />
                    Días de entrenamiento
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {activeStudent.days.map((day) => {
                      const isSelected = day.id === selectedDayId;
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => setSelectedDayId(day.id)}
                          className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all active:scale-95 ${
                            isSelected
                              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                          }`}
                        >
                          {day.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeDay && (activeDay.exercises || []).length > 0 && (
                <div className="pt-2 border-t border-zinc-800/80">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-medium text-zinc-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      Progreso del día: {dayProgress.completed} /{' '}
                      {dayProgress.total} series ({dayProgress.percent}%)
                    </span>
                    {dayProgress.completed > 0 && (
                      <button
                        type="button"
                        onClick={resetDayChecks}
                        className="text-zinc-500 hover:text-zinc-300 underline transition-colors"
                      >
                        Reiniciar checks
                      </button>
                    )}
                  </div>
                  <div className="h-2.5 w-full bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-500"
                      style={{ width: `${dayProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </section>

            {!activeDay || (activeDay.exercises || []).length === 0 ? (
              <div className="rounded-2xl bg-zinc-900/50 border border-dashed border-zinc-800 p-10 text-center">
                <Dumbbell className="w-10 h-10 text-zinc-700 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-zinc-300">
                  No hay ejercicios en este día
                </h3>
                <p className="text-sm text-zinc-500 mt-1">
                  {isAdmin ? (
                    <>
                      Cambiá al <strong>Modo Entrenador</strong> arriba para
                      agregar ejercicios con videos de YouTube.
                    </>
                  ) : (
                    'Tu entrenador todavía no cargó ejercicios para este día.'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeDay.exercises.map((ex, idx) => {
                  const setsCount = Math.max(1, Number(ex.sets) || 1);
                  const isVideoShown = expandedVideos[ex.id] !== false;
                  const completedCount = Array.from({
                    length: setsCount
                  }).filter((_, sIdx) => completedSets[`${ex.id}-${sIdx}`]).length;
                  const isAllDone = completedCount === setsCount;

                  return (
                    <article
                      key={ex.id}
                      className={`rounded-2xl border transition-all overflow-hidden ${
                        isAllDone
                          ? 'bg-emerald-950/20 border-emerald-500/40'
                          : 'bg-zinc-900/80 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 mt-0.5 ${
                              isAllDone
                                ? 'bg-emerald-500 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {isAllDone ? <Check className="w-4 h-4" /> : getExerciseLabel(activeDay.exercises, idx)}
                          </div>
                          <div>
                            <h3 className="text-lg font-bold text-white leading-snug">
                              {ex.name}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                {setsCount} Series
                              </span>
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                {ex.reps} Reps
                              </span>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-300 border border-zinc-700">
                                <Clock className="w-3 h-3" />
                                {ex.restSeconds}s descanso
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleVideo(ex.id)}
                          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors"
                        >
                          {isVideoShown ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Ocultar video</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5 text-emerald-400" />
                              <span className="hidden sm:inline">Ver video</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="px-4 sm:px-5 pb-5 space-y-4">
                        {isVideoShown && (
                          <YouTubeEmbed url={ex.youtubeUrl} title={ex.name} />
                        )}

                        {ex.notes && (
                          <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 flex items-start gap-2.5">
                            <MessageSquare className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            <p className="text-sm text-amber-100/90 leading-relaxed">
                              {ex.notes}
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                          <RestTimer defaultSeconds={Number(ex.restSeconds) || 0} />

                          <div className="rounded-xl bg-zinc-900/80 border border-zinc-800 p-3 flex flex-col justify-center">
                            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-400 font-medium mb-2">
                              <span>Marcar series completadas</span>
                              <span className="text-emerald-400 font-bold">
                                {completedCount}/{setsCount}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {Array.from({ length: setsCount }).map((_, sIdx) => {
                                const done = !!completedSets[`${ex.id}-${sIdx}`];
                                return (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={() => toggleSet(ex.id, sIdx)}
                                    className={`flex items-center justify-center gap-1.5 min-w-[3.5rem] h-10 px-3 rounded-lg text-xs font-bold border transition-all active:scale-95 ${
                                      done
                                        ? 'bg-emerald-500 text-zinc-950 border-emerald-400 shadow-sm shadow-emerald-500/20'
                                        : 'bg-zinc-950 text-zinc-400 border-zinc-700 hover:border-zinc-500 hover:text-zinc-200'
                                    }`}
                                  >
                                    {done && (
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    )}
                                    S{sIdx + 1}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== VISTA ENTRENADOR ==================== */}
        {mode === 'coach' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Panel de Entrenador
                  </h2>
                  <p className="text-xs text-sky-200/70">
                    Todos los cambios se guardan automáticamente.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportJSON}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Cargar JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImportJSON}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LISTA DE ALUMNOS */}
              <aside className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-4 space-y-4">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-sky-400" />
                    Alumnos ({students.length})
                  </h3>

                  <form onSubmit={handleAddStudent} className="space-y-2">
                    <input
                      type="text"
                      placeholder="Nombre del nuevo alumno..."
                      value={newStudentName}
                      onChange={(e) => setNewStudentName(e.target.value)}
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Objetivo (ej. Fuerza)"
                        value={newStudentGoal}
                        onChange={(e) => setNewStudentGoal(e.target.value)}
                        className="flex-1 rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                      />
                      <button
                        type="submit"
                        disabled={!newStudentName.trim()}
                        className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 font-semibold text-sm flex items-center gap-1 transition-all"
                      >
                        <Plus className="w-4 h-4" />
                        Crear
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {students.map((s) => {
                      const isActive = s.id === selectedStudentId;
                      const isEditing = editingStudent?.id === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-xl border p-3 transition-all ${
                            isActive
                              ? 'bg-sky-500/10 border-sky-500/50'
                              : 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-700'
                          }`}
                        >
                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={editingStudent.name}
                                onChange={(e) =>
                                  setEditingStudent({
                                    ...editingStudent,
                                    name: e.target.value
                                  })
                                }
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-sm text-white"
                              />
                              <input
                                type="text"
                                value={editingStudent.goal}
                                onChange={(e) =>
                                  setEditingStudent({
                                    ...editingStudent,
                                    goal: e.target.value
                                  })
                                }
                                placeholder="Objetivo"
                                className="w-full rounded-lg bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingStudent(null)}
                                  className="px-2.5 py-1 rounded-lg text-xs bg-zinc-800 text-zinc-300"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSaveStudentEdit}
                                  className="px-2.5 py-1 rounded-lg text-xs bg-emerald-500 text-zinc-950 font-semibold"
                                >
                                  Guardar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedStudentId(s.id)}
                                className="flex-1 text-left"
                              >
                                <div className="font-semibold text-sm text-white flex items-center gap-1">
                                  {s.name}
                                  {isActive && (
                                    <ChevronRight className="w-3.5 h-3.5 text-sky-400" />
                                  )}
                                </div>
                                <div className="text-xs text-zinc-400 mt-0.5">
                                  {s.goal || 'Sin objetivo'} •{' '}
                                  {(s.days || []).length} días
                                </div>
                              </button>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingStudent({
                                      id: s.id,
                                      name: s.name,
                                      goal: s.goal || ''
                                    })
                                  }
                                  title="Editar alumno"
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => promptDeleteStudent(s)}
                                  title="Eliminar alumno"
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </aside>

              {/* EDITOR DE DÍAS Y EJERCICIOS */}
              <section className="lg:col-span-8 space-y-4">
                {!activeStudent ? (
                  <div className="rounded-2xl bg-zinc-900/50 border border-dashed border-zinc-800 p-10 text-center text-zinc-400">
                    Seleccioná o creá un alumno a la izquierda para editar su
                    rutina.
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-sky-400" />
                          Días de rutina de {activeStudent.name}
                        </h3>
                        <form onSubmit={handleAddDay} className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Ej: Día 3: Piernas"
                            value={newDayName}
                            onChange={(e) => setNewDayName(e.target.value)}
                            className="flex-1 sm:w-48 rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-1.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                          />
                          <button
                            type="submit"
                            disabled={!newDayName.trim()}
                            className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-zinc-950 text-xs font-bold flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Día
                          </button>
                        </form>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(activeStudent.days || []).map((day, dIdx) => {
                          const isSelected = day.id === selectedDayId;
                          const isEditingThis = editingDayId === day.id;
                          return (
                            <div
                              key={day.id}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                                isSelected
                                  ? 'bg-sky-500/15 border-sky-500 text-sky-200'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                              }`}
                            >
                              {isEditingThis ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={editingDayName}
                                    onChange={(e) =>
                                      setEditingDayName(e.target.value)
                                    }
                                    className="w-36 bg-zinc-900 border border-zinc-700 rounded px-2 py-0.5 text-xs text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveDayName(day.id)}
                                    className="text-emerald-400 hover:text-emerald-300"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingDayId(null)}
                                    className="text-zinc-500 hover:text-zinc-300"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedDayId(day.id)}
                                    className="hover:text-white"
                                  >
                                    {day.name} ({(day.exercises || []).length})
                                  </button>
                                  <button
  type="button"
  disabled={dIdx === 0}
  onClick={(e) => {
    e.stopPropagation();
    handleMoveDay(day.id, 'up');
  }}
  title="Subir día"
  className="p-0.5 text-zinc-400 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed"
>
  <ChevronUp className="w-3.5 h-3.5" />
</button>
<button
  type="button"
  disabled={dIdx === activeStudent.days.length - 1}
  onClick={(e) => {
    e.stopPropagation();
    handleMoveDay(day.id, 'down');
  }}
  title="Bajar día"
  className="p-0.5 text-zinc-400 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed"
>
  <ChevronDown className="w-3.5 h-3.5" />
</button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDayId(day.id);
                                      setEditingDayName(day.name);
                                    }}
                                    className="p-0.5 hover:text-white ml-1"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => promptDeleteDay(day)}
                                    className="p-0.5 hover:text-rose-400"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {activeDay && (
                      <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-4 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <Dumbbell className="w-4 h-4 text-emerald-400" />
                            Ejercicios — {activeDay.name}
                          </h3>
                          <button
                            type="button"
                            onClick={openNewExerciseForm}
                            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95"
                          >
                            <Plus className="w-4 h-4" />
                            Agregar Ejercicio
                          </button>
                        </div>

                        {(activeDay.exercises || []).length === 0 ? (
                          <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
                            Todavía no hay ejercicios en este día. Tocá{' '}
                            <strong className="text-zinc-300">
                              Agregar Ejercicio
                            </strong>{' '}
                            para empezar.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {activeDay.exercises.map((ex, idx) => {
                              const hasValidVideo = !!extractYouTubeId(
                                ex.youtubeUrl
                              );
                              return (
                                <div
                                  key={ex.id}
                                  className="rounded-xl bg-zinc-950/80 border border-zinc-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                  <div className="flex items-start gap-3">
                                    <span className="w-6 h-6 rounded-md bg-zinc-800 text-zinc-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                                      {getExerciseLabel(activeDay.exercises, idx)}
                                    </span>
                                    <div>
                                      <div className="font-semibold text-sm text-white flex items-center gap-2 flex-wrap">
                                        {ex.name}
                                        {hasValidVideo ? (
                                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                                            <Youtube className="w-3 h-3" />
                                            Video OK
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500">
                                            Sin video
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-zinc-400 mt-1">
                                        {ex.sets} series × {ex.reps} reps •{' '}
                                        {ex.restSeconds}s descanso
                                      </div>
                                      {ex.notes && (
                                        <p className="text-xs text-amber-300/80 mt-1 line-clamp-1">
                                          “{ex.notes}”
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1 self-end sm:self-center">
                                    <button
                                      type="button"
                                      onClick={() => handleMoveExercise(idx, -1)}
                                      disabled={idx === 0}
                                      title="Subir"
                                      className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                                    >
                                      <ChevronUp className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveExercise(idx, 1)}
                                      disabled={
                                        idx === activeDay.exercises.length - 1
                                      }
                                      title="Bajar"
                                      className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                                    >
                                      <ChevronDown className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditExerciseForm(ex)}
                                      title="Editar"
                                      className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sky-400 hover:bg-sky-500/10"
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => promptDeleteExercise(ex)}
                                      title="Eliminar"
                                      className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-rose-400 hover:bg-rose-500/10"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      {/* MODAL DE EJERCICIO */}
      {exerciseFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-zinc-900 border border-zinc-700 shadow-2xl my-auto overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editingExerciseId ? 'Editar Ejercicio' : 'Nuevo Ejercicio'}
              </h3>
              <button
                type="button"
                onClick={() => setExerciseFormOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveExercise}
              className="p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Nombre del ejercicio *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Sentadilla con Barra"
                  value={exForm.name}
                  onChange={(e) =>
                    setExForm({ ...exForm, name: e.target.value })
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Link de YouTube (watch, youtu.be o Shorts)
                </label>
                <input
                  type="text"
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={exForm.youtubeUrl}
                  onChange={(e) =>
                    setExForm({ ...exForm, youtubeUrl: e.target.value })
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
                {exForm.youtubeUrl && (
                  <div className="mt-3">
                    <div className="text-[11px] text-zinc-400 mb-1.5">
                      Vista previa del video:
                    </div>
                    <YouTubeEmbed
                      url={exForm.youtubeUrl}
                      title={exForm.name || 'Vista previa'}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                    Series
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={exForm.sets}
                    onChange={(e) =>
                      setExForm({ ...exForm, sets: e.target.value })
                    }
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                    Repeticiones
                  </label>
                  <input
                    type="text"
                    placeholder="10-12"
                    value={exForm.reps}
                    onChange={(e) =>
                      setExForm({ ...exForm, reps: e.target.value })
                    }
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                    Descanso (seg)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="600"
                    value={exForm.restSeconds}
                    onChange={(e) =>
                      setExForm({ ...exForm, restSeconds: e.target.value })
                    }
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Superserie (opcional — ej: 5 para 5A / 5B)
                </label>
                <input
                  type="text"
                  placeholder="Dejá vacío si es ejercicio normal"
                  value={exForm.supersetGroup}
                  onChange={(e) =>
                    setExForm({ ...exForm, supersetGroup: e.target.value })
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                  Aclaración o comentario del entrenador
              
                </label>
                <textarea
                  rows={3}
                  placeholder="Ej: Bajar controlado en 3 segundos, sin rebotar..."
                  value={exForm.notes}
                  onChange={(e) =>
                    setExForm({ ...exForm, notes: e.target.value })
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setExerciseFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-zinc-300 bg-zinc-800 hover:bg-zinc-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-zinc-950 bg-emerald-500 hover:bg-emerald-400 flex items-center gap-1.5 transition-all"
                >
                  <Save className="w-4 h-4" />
                  Guardar Ejercicio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={() => {
          confirmState.onConfirm?.();
        }}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* NOTIFICACIÓN */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border text-sm font-semibold flex items-center gap-2 transition-all ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-zinc-900/95 border-emerald-500/50 text-emerald-300'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  );
}