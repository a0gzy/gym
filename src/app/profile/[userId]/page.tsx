"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getPublicStat, getWorkoutHistory, getUserProfile } from "@/lib/db";
import { PublicStat, WorkoutSession, UserProfile } from "@/types/db";
import { ArrowLeft, Calendar, Trophy } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function ProfilePage() {
  const { userId } = useParams();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stat, setStat] = useState<PublicStat | null>(null);
  const [history, setHistory] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (userId) {
      loadData(userId as string);
    }
  }, [userId]);

  const loadData = async (uid: string) => {
    try {
      const [p, s, h] = await Promise.all([
        getUserProfile(uid),
        getPublicStat(uid),
        getWorkoutHistory(uid)
      ]);
      setProfile(p);
      setStat(s);
      setHistory(h);
    } catch (error) {
      console.error("Error loading profile:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-4 text-center">Загрузка профиля...</div>;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const workoutsThisYear = history.filter(w => new Date(w.date).getFullYear() === currentYear).length;
  const workoutsThisMonth = history.filter(w => {
    const d = new Date(w.date);
    return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
  }).length;

  return (
    <div className="container max-w-2xl mx-auto p-4 space-y-6 pb-24">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
           <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-bold">{stat?.displayName || profile?.displayName || "Пользователь"}</h1>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-card rounded-xl border p-6 text-center shadow-sm">
             <div className="text-3xl font-bold text-primary">{stat?.totalWorkouts || 0}</div>
             <div className="text-xs text-muted-foreground uppercase mt-1">Всего тренировок</div>
        </div>
        <div className="bg-card rounded-xl border p-6 text-center shadow-sm">
             <div className="text-3xl font-bold text-primary">{((stat?.totalVolume || 0) / 1000).toFixed(1)}t</div>
             <div className="text-xs text-muted-foreground uppercase mt-1">Общий тоннаж</div>
        </div>
      </div>

      <div className="bg-card rounded-xl border shadow-sm">
        <div className="p-4 border-b flex items-center gap-2 font-semibold">
             <Trophy className="w-5 h-5 text-yellow-500" />
             Рекорды
        </div>
        <div className="p-4">
           {stat?.maxWeight ? (
               <div>
                   <div className="text-2xl font-bold">{stat.maxWeight} кг</div>
                   <div className="text-sm text-muted-foreground">{stat.maxWeightExercise}</div>
               </div>
           ) : (
               <div className="text-muted-foreground">Нет рекордов</div>
           )}
        </div>
      </div>

      <div className="bg-card rounded-xl border shadow-sm">
        <div className="p-4 border-b flex items-center gap-2 font-semibold">
             <Calendar className="w-5 h-5 text-blue-500" />
             Активность
        </div>
        <div className="p-4 space-y-2">
           <div className="flex justify-between">
              <span>Тренировок в этом месяце:</span>
              <span className="font-bold">{workoutsThisMonth}</span>
           </div>
           <div className="flex justify-between">
              <span>Тренировок в этом году:</span>
              <span className="font-bold">{workoutsThisYear}</span>
           </div>
        </div>
      </div>

      <h3 className="text-lg font-bold mt-8">Последние тренировки</h3>
      <div className="space-y-4">
        {history.slice(0, 5).map(workout => (
           <div key={workout.id} className="bg-card rounded-xl border p-4 shadow-sm">
               <div className="flex justify-between items-start">
                 <div>
                    <div className="font-semibold">{new Date(workout.date).toLocaleDateString()}</div>
                    <div className="text-sm text-muted-foreground">{workout.exercises.length} упражнений</div>
                 </div>
                 <div className="text-right">
                    <div className="font-bold">{workout.totalVolume} кг</div>
                    <div className="text-xs text-muted-foreground">Объем</div>
                 </div>
               </div>
           </div>
        ))}
        {history.length === 0 && <div className="text-muted-foreground text-center py-4">Нет тренировок</div>}
      </div>
    </div>
  );
}
