// Shapes of API responses (mirrors SPEC.md §5 and server/src/routes/*).

export type Category = 'bench' | 'squat' | 'deadlift' | 'accessory';

export type WorkoutSet = {
  id: number;
  setNo: number;
  targetReps: number | null;
  targetRpe: number | null;
  targetPct: number | null;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  completed: boolean;
};

export type DayExercise = {
  dayExerciseId: number;
  exerciseId: number;
  name: string;
  category: Category;
  position: number;
  sets: WorkoutSet[];
};

export type Day = {
  id: number;
  week: number;
  day: number;
  name: string;
  exercises: DayExercise[];
};
