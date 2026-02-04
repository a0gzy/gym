"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getPublicStats, getSystemExercises } from "@/lib/db";
import { PublicStat, Exercise } from "@/types/db";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";

export default function CommunityPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<PublicStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<"volume" | "workouts" | "strength">("workouts");
  const [systemExercises, setSystemExercises] = useState<Exercise[]>([]);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");

  const loadData = async () => {
    try {
      const [statsData, exercisesData] = await Promise.all([
        getPublicStats(),
        getSystemExercises()
      ]);
      setStats(statsData);
      setSystemExercises(exercisesData);
      
      if (exercisesData.length > 0) {
        setSelectedExerciseId(exercisesData[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const sortedStats = [...stats].sort((a, b) => {
    if (sortBy === "volume") return b.totalVolume - a.totalVolume;
    if (sortBy === "strength") {
      const weightA = a.exerciseStats?.[selectedExerciseId] || 0;
      const weightB = b.exerciseStats?.[selectedExerciseId] || 0;
      return weightB - weightA;
    }
    return b.totalWorkouts - a.totalWorkouts;
  });

  if (loading) return <div className="p-4 text-center">Загрузка рейтинга...</div>;

  return (
    <div className="container max-w-md mx-auto p-4 space-y-6 pb-20">
      <h1 className="text-2xl font-bold">Рейтинг</h1>

      <div className="flex p-1 bg-secondary rounded-lg">
        <button
          className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
            sortBy === "workouts" ? "bg-background shadow" : "text-muted-foreground"
          }`}
          onClick={() => setSortBy("workouts")}
        >
          По тренировкам
        </button>
        <button
          className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
            sortBy === "volume" ? "bg-background shadow" : "text-muted-foreground"
          }`}
          onClick={() => setSortBy("volume")}
        >
          По объему
        </button>
        <button
          className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
            sortBy === "strength" ? "bg-background shadow" : "text-muted-foreground"
          }`}
          onClick={() => setSortBy("strength")}
        >
          По силе
        </button>
      </div>

      {sortBy === "strength" && (
        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          className="w-full p-2 border rounded-md bg-background text-foreground text-sm"
        >
          {systemExercises.length > 0 ? (
            systemExercises.map(ex => (
              <option key={ex.id} value={ex.id}>{ex.name}</option>
            ))
          ) : (
            <option disabled>Нет системных упражнений</option>
          )}
        </select>
      )}

      <div className="space-y-3">
        {sortedStats.map((stat, index) => (
          <Link 
            href={`/profile/${stat.userId}`}
            key={stat.userId} 
            className={`flex items-center p-3 rounded-lg border hover:opacity-80 transition-opacity ${
              user?.uid === stat.userId ? "bg-primary/10 border-primary" : "bg-card"
            }`}
          >
            <div className="w-8 font-bold text-lg text-muted-foreground text-center">
              {index + 1}
            </div>
            <div className="flex-1 ml-3">
              <div className="font-semibold truncate max-w-[150px]">
                {stat.displayName || "Аноним"}
              </div>
              <div className="text-xs text-muted-foreground">
                Был {formatDistanceToNow(stat.lastActivity, { addSuffix: true, locale: ru })}
              </div>
            </div>
            <div className="text-right">
              {sortBy === "volume" && (
                <>
                  <div className="font-bold text-lg">
                    {(stat.totalVolume / 1000).toFixed(1)}т
                  </div>
                  <div className="text-xs text-muted-foreground">Объем</div>
                </>
              )}
              {sortBy === "workouts" && (
                <>
                  <div className="font-bold text-lg">{stat.totalWorkouts}</div>
                  <div className="text-xs text-muted-foreground">Тренировок</div>
                </>
              )}
              {sortBy === "strength" && (
                <>
                  <div className="font-bold text-lg">
                    {stat.exerciseStats?.[selectedExerciseId] || 0} кг
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-[100px]">
                     {systemExercises.find(e => e.id === selectedExerciseId)?.name || "Упражнение"}
                  </div>
                </>
              )}
            </div>
          </Link>
        ))}
        {stats.length === 0 && (
          <div className="text-center text-muted-foreground py-8">
            Пока никто не тренировался. Будьте первым!
          </div>
        )}
      </div>
    </div>
  );
}
