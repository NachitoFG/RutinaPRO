import type { Student } from './types';

export const DEMO_STUDENT: Student = {
  id: 'alumno-demo',
  name: 'Alumno Demo',
  goal: 'Hipertrofia y Fuerza',
  days: [
    {
      id: 'dia-1',
      name: 'Día 1: Empuje (Pecho / Hombro / Tríceps)',
      exercises: [
        {
          id: 'ej-1',
          name: 'Press de Banca con Barra',
          youtubeUrl: 'https://www.youtube.com/watch?v=rT7DgCr-3pg',
          sets: 4,
          reps: '8-10',
          restSeconds: 120,
          notes:
            'Bajar controlado en 3 segundos hasta rozar el pecho, mantener escápulas retraídas y no rebotar.'
        },
        {
          id: 'ej-2',
          name: 'Press Inclinado con Mancuernas',
          youtubeUrl: 'https://www.youtube.com/watch?v=8iPEnn-ltC8',
          sets: 3,
          reps: '10-12',
          restSeconds: 90,
          notes:
            'Banco a 30° de inclinación. Codos ligeramente metidos hacia adentro para proteger el hombro.'
        },
        {
          id: 'ej-3',
          name: 'Elevaciones Laterales con Mancuernas',
          youtubeUrl: 'https://www.youtube.com/watch?v=3VcKaXpzqRo',
          sets: 4,
          reps: '12-15',
          restSeconds: 60,
          notes:
            'Subir hasta la altura de los hombros sin balancear el torso. Controlar la bajada.'
        },
        {
          id: 'ej-4',
          name: 'Extensión de Tríceps en Polea con Cuerda',
          youtubeUrl: 'https://www.youtube.com/watch?v=vB5OHsJ3EME',
          sets: 3,
          reps: '12-15',
          restSeconds: 60,
          notes:
            'Mantener los codos pegados al cuerpo y abrir la cuerda al final del movimiento.'
        }
      ]
    },
    {
      id: 'dia-2',
      name: 'Día 2: Tirón (Espalda / Bíceps)',
      exercises: [
        {
          id: 'ej-5',
          name: 'Jalón al Pecho en Polea',
          youtubeUrl: 'https://www.youtube.com/watch?v=CAwf7n6Luuc',
          sets: 4,
          reps: '10-12',
          restSeconds: 90,
          notes:
            'Sacar pecho y llevar la barra hacia la parte superior del esternón. Evitar tirar con la zona lumbar.'
        },
        {
          id: 'ej-6',
          name: 'Remo con Barra (Pendlay / Inclinado)',
          youtubeUrl: 'https://www.youtube.com/watch?v=FWJR5Ve8bnQ',
          sets: 4,
          reps: '8-10',
          restSeconds: 120,
          notes:
            'Espalda neutra y abdomen firme. Llevar la barra hacia el ombligo apretando escápulas.'
        },
        {
          id: 'ej-7',
          name: 'Curl de Bíceps con Mancuernas Alterno',
          youtubeUrl: 'https://www.youtube.com/watch?v=ykJmrZ5v0Oo',
          sets: 3,
          reps: '10-12 c/u',
          restSeconds: 60,
          notes: 'Supinar bien la muñeca al subir. Sin impulso de los hombros.'
        }
      ]
    }
  ]
};
