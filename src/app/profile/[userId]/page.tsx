"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getPublicStat, getWorkoutHistory, getUserProfile, getExercises, STANDARD_EXERCISES, deleteWorkout } from "@/lib/db";
import { PublicStat, WorkoutSession, UserProfile, Exercise } from "@/types/db";
import { ArrowLeft, Calendar, Trophy, ChevronDown, ChevronUp, Trash2, BarChart2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Heatmap from "@/components/analytics/Heatmap";
import ExerciseProgressChart from "@/components/analytics/ExerciseProgressChart";
import WorkoutsFrequencyChart from "@/components/analytics/WorkoutsFrequencyChart";

export default function ProfilePage() {
  const { userId } = useParams();
  const { user } = useAuth();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stat, setStat] = useState<PublicStat | null>(null);
  const [history, setHistory] = useState<WorkoutSession[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllRecords, setShowAllRecords] = useState(false);

  useEffect(() => {
    if (userId) {
      loadData(userId as string);
    }
  }, [userId]);

  const loadData = async (uid: string) => {
    try {
      const [p, s, h, exs] = await Promise.all([
        getUserProfile(uid),
        getPublicStat(uid),
        getWorkoutHistory(uid),
        getExercises(uid)
      ]);
      setProfile(p);
      setStat(s);
      setHistory(h);
      setExercises(exs);
    } catch (error) {
      console.error("Error loading profile:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    if (!confirm("Вы уверены, что хотите удалить эту тренировку?")) return;
    
    try {
      await deleteWorkout(userId as string, workoutId);
      // Reload history
      const updatedHistory = await getWorkoutHistory(userId as string);
      setHistory(updatedHistory);
      // Also update stats if needed, but easier to just reload data or manually adjust
      // For simplicity, let's reload full data to sync stats
      loadData(userId as string);
    } catch (e) {
      console.error("Failed to delete workout", e);
      alert("Не удалось удалить тренировку");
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
  
  const isOwner = user?.uid === userId;

  return (
    <div className="container max-w-2xl mx-auto p-4 space-y-6 pb-24">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
           <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 overflow-hidden border shrink-0">
                {(stat?.photoURL || profile?.photoURL) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={stat?.photoURL || profile?.photoURL} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                    <div className="w-full h-full flex items-center justify-center font-bold text-xl text-primary">
                        {(stat?.displayName || profile?.displayName || "U").charAt(0).toUpperCase()}
                    </div>
                )}
            </div>
            <h1 className="text-2xl font-bold">{stat?.displayName || profile?.displayName || "Пользователь"}</h1>
        </div>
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
             <Calendar className="w-5 h-5 text-blue-500" />
             Активность
        </div>
        <div className="p-4">
           <Heatmap workouts={history} />
           <div className="mt-4 space-y-2 border-t pt-4">
               <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Тренировок в этом месяце:</span>
                  <span className="font-bold">{workoutsThisMonth}</span>
               </div>
               <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Тренировок в этом году:</span>
                  <span className="font-bold">{workoutsThisYear}</span>
               </div>
           </div>
        </div>
      </div>
      
      {/* Charts Section */}
      <div className="space-y-6">
        <ExerciseProgressChart workouts={history} exercises={exercises} />
        
        <WorkoutsFrequencyChart workouts={history} />
      </div>

      <div className="bg-card rounded-xl border shadow-sm">
        <div className="p-4 border-b flex items-center justify-between font-semibold">
             <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-500" />
                Рекорды
             </div>
        </div>
        <div className="divide-y">
           {stat?.exerciseStats && Object.keys(stat.exerciseStats).length > 0 ? (
               (() => {
                   const entries = Object.entries(stat.exerciseStats)
                        .sort(([, weightA], [, weightB]) => weightB - weightA);
                   
                   const visibleEntries = showAllRecords ? entries : entries.slice(0, 3);
                   const hasMore = entries.length > 5;

                   return (
                       <>
                        {visibleEntries.map(([exId, weight]) => {
                            const exName = exercises.find(e => e.id === exId)?.name 
                                || STANDARD_EXERCISES.find(e => e.id === exId)?.name
                                || "Архивное упражнение";
                            return (
                                <div key={exId} className="p-4 flex justify-between items-center">
                                    <div className="font-medium text-sm">{exName}</div>
                                    <div className="text-xl font-bold">{weight} кг</div>
                                </div>
                            );
                        })}
                        {hasMore && (
                            <Button 
                                variant="ghost" 
                                className="w-full text-muted-foreground flex items-center justify-center gap-1 py-3"
                                onClick={() => setShowAllRecords(!showAllRecords)}
                            >
                                {showAllRecords ? (
                                    <>Свернуть <ChevronUp className="w-4 h-4" /></>
                                ) : (
                                    <>Показать все ({entries.length}) <ChevronDown className="w-4 h-4" /></>
                                )}
                            </Button>
                        )}
                       </>
                   );
               })()
           ) : (
               <div className="p-4 text-muted-foreground">Нет рекордов</div>
           )}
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
               {isOwner && (
                   <div className="mt-3 flex justify-end pt-3 border-t border-border/50">
                       <Button 
                           variant="destructive" 
                           size="sm" 
                           className="h-8 text-xs"
                           onClick={() => handleDeleteWorkout(workout.id)}
                       >
                           <Trash2 className="w-3 h-3 mr-1" /> Удалить
                       </Button>
                   </div>
               )}
           </div>
        ))}
        {history.length === 0 && <div className="text-muted-foreground text-center py-4">Нет тренировок</div>}
      </div>
    </div>
  );
}
