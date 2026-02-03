"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getWorkoutHistory, getExercises, deleteWorkout } from "@/lib/db";
import { WorkoutSession, Exercise } from "@/types/db";
import Heatmap from "@/components/analytics/Heatmap";
import WorkoutsFrequencyChart from "@/components/analytics/WorkoutsFrequencyChart";
import ExerciseProgressChart from "@/components/analytics/ExerciseProgressChart";
import { format, isSameMonth } from "date-fns";
import { ru } from "date-fns/locale";
import { Button } from "@/components/ui/Button";
import { Trash2 } from "lucide-react";

export default function HistoryPage() {
  const { user } = useAuth();
  const [workouts, setWorkouts] = useState<WorkoutSession[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = async () => {
    if (!user) return;
    const [workoutsData, exercisesData] = await Promise.all([
        getWorkoutHistory(user.uid),
        getExercises(user.uid)
    ]);
    setWorkouts(workoutsData);
    setExercises(exercisesData);
    setLoading(false);
  };

  useEffect(() => {
    if (user) {
      loadHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleDelete = async (workoutId: string) => {
    if (!user) return;
    if (confirm("Вы уверены, что хотите удалить эту тренировку?")) {
        await deleteWorkout(user.uid, workoutId);
        loadHistory();
    }
  };

  if (loading) return <div className="p-4 text-center">Загрузка истории...</div>;

  const totalSessions = workouts.length;
  const workoutsThisMonth = workouts.filter(w => isSameMonth(new Date(w.date), new Date())).length;

  // Calculate best exercise (max weight lifted)
  let bestExercise = { name: "Нет данных", weight: 0, date: 0 };
  
  workouts.forEach(w => {
    w.exercises.forEach(e => {
        e.sets.forEach(s => {
            if (s.weight > bestExercise.weight) {
                bestExercise = {
                    name: e.exerciseName,
                    weight: s.weight,
                    date: w.date
                };
            }
        });
    });
  });

  return (
    <div className="container max-w-md mx-auto p-4 space-y-8 pb-20">
      <h1 className="text-2xl font-bold">История</h1>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-card border rounded-lg p-3 text-center">
          <p className="text-muted-foreground text-xs uppercase">Всего тренировок</p>
          <p className="text-2xl font-bold">{totalSessions}</p>
        </div>
        <div className="bg-card border rounded-lg p-3 text-center">
          <p className="text-muted-foreground text-xs uppercase">В этом месяце</p>
          <p className="text-2xl font-bold">{workoutsThisMonth}</p>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Активность</h3>
        <Heatmap workouts={workouts} />
      </div>

      <div className="space-y-2">
        <WorkoutsFrequencyChart workouts={workouts} />
      </div>
      
      <div className="space-y-2">
        {/* Exercise Progress Chart */}
        <ExerciseProgressChart workouts={workouts} exercises={exercises} />
      </div>

      {/* Best Exercise Block */}
      {bestExercise.weight > 0 && (
          <div className="bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 rounded-lg p-4 flex items-center justify-between">
            <div>
                <p className="text-xs text-muted-foreground uppercase font-semibold mb-1">Сильнейшее упражнение</p>
                <p className="text-lg font-bold text-primary">{bestExercise.name}</p>
                <p className="text-xs text-muted-foreground">
                    {format(new Date(bestExercise.date), "d MMMM yyyy", { locale: ru })}
                </p>
            </div>
            <div className="text-right">
                <p className="text-3xl font-black text-primary">{bestExercise.weight} <span className="text-sm font-normal text-muted-foreground">кг</span></p>
            </div>
          </div>
      )}

      <div className="space-y-2">
        <h3 className="font-semibold">Последние тренировки</h3>
        <div className="space-y-2">
          {workouts.map((w) => (
            <div key={w.id} className="bg-card border rounded-lg p-3 flex justify-between items-center">
              <div>
                <p className="font-medium">{w.type}</p>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(w.date), "d MMMM yyyy", { locale: ru })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right">
                    <p className="text-sm font-medium">{Math.round(w.totalVolume).toLocaleString()} кг</p>
                    <p className="text-xs text-muted-foreground">{w.exercises.length} упр.</p>
                </div>
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(w.id!)}
                >
                    <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
