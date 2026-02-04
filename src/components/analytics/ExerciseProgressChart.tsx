import { useMemo, useState } from "react";
import { WorkoutSession, Exercise } from "@/types/db";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { format } from "date-fns";
import { ru } from "date-fns/locale";

interface ExerciseProgressChartProps {
  workouts: WorkoutSession[];
  exercises: Exercise[];
}

export default function ExerciseProgressChart({ workouts, exercises }: ExerciseProgressChartProps) {
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(exercises[0]?.id || "");
  const [viewMode, setViewMode] = useState<'day' | 'month' | 'year'>('day');

  // Update selected if exercises change and current selection is invalid
  if (exercises.length > 0 && !exercises.find(e => e.id === selectedExerciseId)) {
      setSelectedExerciseId(exercises[0].id);
  }

  const data = useMemo(() => {
    if (!selectedExerciseId) return [];

    // Filter workouts containing this exercise
    const relevantWorkouts = workouts
      .filter((w) => w.exercises.some((e) => e.exerciseId === selectedExerciseId))
      .sort((a, b) => a.date - b.date);

    if (viewMode === 'day') {
      return relevantWorkouts.map((w) => {
        const exerciseLog = w.exercises.find((e) => e.exerciseId === selectedExerciseId);
        if (!exerciseLog) return null;

        let maxScore = 0;
        let bestSet = { weight: 0, reps: 0 };

        exerciseLog.sets.forEach((s) => {
            // Formula: weight + (reps / 10)
            const score = s.weight + (s.reps / 10);
            if (score > maxScore) {
                maxScore = score;
                bestSet = s;
            }
        });

        return {
          date: w.date,
          dateStr: format(new Date(w.date), "d MMM", { locale: ru }),
          weight: Number(maxScore.toFixed(1)),
          reps: bestSet.reps,
          details: `${bestSet.weight} кг × ${bestSet.reps}`
        };
      }).filter((item): item is NonNullable<typeof item> => item !== null);
    } else if (viewMode === 'month') {
        // Group by month and calculate MAX score (best performance of the month)
        
        const monthlyData = new Map<string, { maxScore: number, date: number }>();

        relevantWorkouts.forEach(w => {
            const date = new Date(w.date);
            const key = format(date, 'yyyy-MM');
            
            const exerciseLog = w.exercises.find((e) => e.exerciseId === selectedExerciseId);
            if (!exerciseLog) return;

            let maxScore = 0;
            exerciseLog.sets.forEach(s => {
                const score = s.weight + (s.reps / 10);
                if (score > maxScore) maxScore = score;
            });

            const current = monthlyData.get(key);
            if (!current || maxScore > current.maxScore) {
                monthlyData.set(key, {
                    maxScore: maxScore,
                    date: w.date
                });
            }
        });

        return Array.from(monthlyData.entries()).map(([key, val]) => {
            const bestScore = Number(val.maxScore.toFixed(1));
            const dateObj = new Date(key + "-01");
            return {
                date: dateObj.getTime(),
                dateStr: format(dateObj, "MMM yyyy", { locale: ru }),
                weight: bestScore,
                reps: 0, 
                details: `Лучший: ${bestScore}`
            };
        }).sort((a, b) => a.date - b.date);

    } else {
        // Year view - MAX score
        const yearlyData = new Map<string, { maxScore: number, date: number }>();

        relevantWorkouts.forEach(w => {
            const date = new Date(w.date);
            const key = format(date, 'yyyy');
            
            const exerciseLog = w.exercises.find((e) => e.exerciseId === selectedExerciseId);
            if (!exerciseLog) return;

            let maxScore = 0;
            exerciseLog.sets.forEach(s => {
                const score = s.weight + (s.reps / 10);
                if (score > maxScore) maxScore = score;
            });

            const current = yearlyData.get(key);
            if (!current || maxScore > current.maxScore) {
                yearlyData.set(key, {
                    maxScore: maxScore,
                    date: w.date
                });
            }
        });

        return Array.from(yearlyData.entries()).map(([key, val]) => {
            const bestScore = Number(val.maxScore.toFixed(1));
            return {
                date: val.date,
                dateStr: key,
                weight: bestScore,
                reps: 0,
                details: `Лучший: ${bestScore}`
            };
        }).sort((a, b) => a.date - b.date);
    }
  }, [workouts, selectedExerciseId, viewMode]);

  if (exercises.length === 0) return null;

  return (
    <div className="bg-card border rounded-lg p-4 space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="font-semibold">Прогресс в упражнении</h3>
        <div className="flex bg-secondary/50 rounded-lg p-1">
          <button
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              viewMode === 'day' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setViewMode('day')}
          >
            День
          </button>
          <button
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              viewMode === 'month' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setViewMode('month')}
          >
            Месяц
          </button>
          <button
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              viewMode === 'year' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setViewMode('year')}
          >
            Год
          </button>
        </div>
      </div>
      
      <select 
        className="w-full p-2 rounded-md border bg-background text-sm"
        value={selectedExerciseId}
        onChange={(e) => setSelectedExerciseId(e.target.value)}
      >
        {exercises.map(ex => (
            <option key={ex.id} value={ex.id}>{ex.name}</option>
        ))}
      </select>

      <div className="h-64 w-full">
        {data.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis 
                    dataKey="dateStr" 
                    tick={{ fontSize: 12 }} 
                    interval="preserveStartEnd"
                />
                <YAxis width={30} tick={{ fontSize: 12 }} />
                <Tooltip 
                    content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                            const d = payload[0].payload;
                            return (
                                <div className="bg-popover border rounded p-2 text-xs shadow-md">
                                    <p className="font-bold">{label}</p>
                                    <p>{d.details}</p>
                                </div>
                            );
                        }
                        return null;
                    }}
                />
                <Line 
                    type="monotone" 
                    dataKey="weight" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={2} 
                    dot={{ r: 4, fill: "hsl(var(--primary))" }}
                />
            </LineChart>
            </ResponsiveContainer>
        ) : (
            <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                Нет данных для этого упражнения
            </div>
        )}
      </div>
    </div>
  );
}