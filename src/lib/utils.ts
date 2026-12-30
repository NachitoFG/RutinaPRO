export function extractYouTubeId(url: unknown): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const regex =
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i;
  const match = trimmed.match(regex);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  return null;
}

export function formatTime(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
}

export function getExerciseLabel(exercises: Exercise[], index: number): string {
  const current = exercises[index];
  if (!current.supersetGroup?.trim()) {
    return String(index + 1);
  }

  const group = current.supersetGroup.trim().toUpperCase();
  const sameGroup = exercises.filter(
    (ex) => ex.supersetGroup?.trim().toUpperCase() === group
  );

  // Si hay solo 1 en el grupo, mostramos el texto tal cual o el número
  if (sameGroup.length === 1) return group;

  const posInGroup = sameGroup.findIndex((ex) => ex.id === current.id);
  const letter = String.fromCharCode(65 + posInGroup); // 0 -> A, 1 -> B, 2 -> C...
  return `${group}${letter}`;
}