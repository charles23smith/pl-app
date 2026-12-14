// Shapes of API responses (mirrors SPEC.md §5 and server/src/routes/*).

export type Category = 'bench' | 'squat' | 'deadlift' | 'accessory';

export type WorkoutSet = {
  id: number;
  setNo: number;
  prescription: string | null; // as written in the coach's sheet, e.g. "1x1@+10-15kg of top"
  targetReps: number | null;
  targetRepsMax: number | null; // a rep range: targetReps–targetRepsMax
  targetRpe: number | null;
  targetRpeMax: number | null;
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
  coachNote: string | null; // from the sheet: "Belt Squat (Make it squatty)"
  notes: string | null; // the athlete's own notes, editable
  loggedText: string | null; // logged text from the sheet that wasn't numbers
  sets: WorkoutSet[];
};

export type Day = {
  id: number;
  week: number;
  day: number;
  name: string;
  note: string | null; // the coach's note on the day
  exercises: DayExercise[];
  previousDayId: number | null; // null on the program's first day
  nextDayId: number | null; // null on its last day
  todayId: number | null; // the day Today opens on; null once every set is done
};
