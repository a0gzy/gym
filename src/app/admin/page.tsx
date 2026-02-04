"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { 
    getActivityFeed, 
    deleteActivityFeedItem, 
    getPublicStats, 
    deletePublicStat, 
    updatePublicStat,
    getSystemExercises,
    saveSystemExercise,
    deleteSystemExercise,
    STANDARD_EXERCISES
} from "@/lib/db";
import { ActivityFeedItem, PublicStat, Exercise } from "@/types/db";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Loader2, Trash2, RefreshCw, Save, Plus, X, Edit2 } from "lucide-react";
import { useRouter } from "next/navigation";

export default function AdminPage() {
  const { user, isAdmin } = useAuth();
  const router = useRouter();
  
  // Data State
  const [feed, setFeed] = useState<ActivityFeedItem[]>([]);
  const [stats, setStats] = useState<PublicStat[]>([]);
  const [systemExercises, setSystemExercises] = useState<Exercise[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"feed" | "users" | "exercises">("feed");

  // Editing Stats State
  const [editStatId, setEditStatId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Partial<PublicStat>>({});

  // Exercise Form State
  const [isEditingExercise, setIsEditingExercise] = useState(false);
  const [exerciseForm, setExerciseForm] = useState<Partial<Exercise>>({
      name: "",
      defaultSets: 3,
      isSystem: true
  });

  useEffect(() => {
    if (user) {
      if (isAdmin) {
        loadData();
      } else {
        router.push("/");
      }
    } else if (!loading) {
       // Wait for auth to load
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, router]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [feedData, statsData, exercisesData] = await Promise.all([
          getActivityFeed(100),
          getPublicStats(),
          getSystemExercises()
      ]);
      setFeed(feedData);
      setStats(statsData);
      setSystemExercises(exercisesData);
    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  };

  // --- Feed Handlers ---
  const handleDeleteFeedItem = async (id: string) => {
    if (confirm("Удалить эту запись из ленты?")) {
        await deleteActivityFeedItem(id);
        setFeed(prev => prev.filter(item => item.id !== id));
    }
  };

  // --- Stats/Users Handlers ---
  const handleDeleteStat = async (userId: string) => {
      if (confirm("Удалить пользователя? Это удалит его статистику (PublicStat).")) {
          await deletePublicStat(userId);
          setStats(prev => prev.filter(s => s.userId !== userId));
      }
  };

  const startEditStat = (stat: PublicStat) => {
      setEditStatId(stat.userId);
      setEditValues({
          displayName: stat.displayName,
          totalVolume: stat.totalVolume,
          totalWorkouts: stat.totalWorkouts,
          maxWeight: stat.maxWeight,
          maxWeightExercise: stat.maxWeightExercise
      });
  };

  const cancelEdit = () => {
      setEditStatId(null);
      setEditValues({});
  };

  const saveStat = async (userId: string) => {
      await updatePublicStat(userId, editValues);
      setStats(prev => prev.map(s => s.userId === userId ? { ...s, ...editValues } : s));
      setEditStatId(null);
  };

  // --- Exercises Handlers ---
  const handleEditExercise = (ex: Exercise) => {
      setExerciseForm(ex);
      setIsEditingExercise(true);
  };

  const handleDeleteExercise = async (id: string) => {
      if (confirm("Удалить стандартное упражнение? Оно пропадет у всех новых пользователей.")) {
          await deleteSystemExercise(id);
          setSystemExercises(prev => prev.filter(e => e.id !== id));
      }
  };

  const handleSaveExercise = async () => {
      if (!exerciseForm.name) return alert("Введите название");
      
      const id = exerciseForm.id || exerciseForm.name.toLowerCase().replace(/\s+/g, '_');
      const newExercise: Exercise = {
          id,
          name: exerciseForm.name,
          defaultSets: exerciseForm.defaultSets || 3,
          isSystem: true,
          ...exerciseForm
      } as Exercise;

      try {
          await saveSystemExercise(newExercise);
          setSystemExercises(prev => {
              const exists = prev.some(e => e.id === newExercise.id);
              if (exists) {
                  return prev.map(e => e.id === newExercise.id ? newExercise : e);
              }
              return [...prev, newExercise];
          });
          setIsEditingExercise(false);
          setExerciseForm({ name: "", defaultSets: 3, isSystem: true });
      } catch (e) {
          console.error(e);
          alert("Ошибка при сохранении");
      }
  };

  const handleImportDefaults = async () => {
      if (!confirm("Импортировать стандартные упражнения в базу данных? Это позволит редактировать и удалять их.")) return;
      
      setLoading(true);
      try {
          await Promise.all(STANDARD_EXERCISES.map(ex => saveSystemExercise(ex)));
          const fresh = await getSystemExercises();
          setSystemExercises(fresh);
      } catch (e) {
          console.error(e);
          alert("Ошибка импорта");
      } finally {
          setLoading(false);
      }
  };

  if (!user) return <div className="p-8 text-center">Checking auth...</div>;
  if (!isAdmin) return <div className="p-8 text-center text-destructive">Access Denied</div>;
  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="container max-w-4xl mx-auto p-4 space-y-6 pb-20">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Admin Panel</h1>
        <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      <div className="flex space-x-2 border-b">
          <Button 
            variant={activeTab === "feed" ? "default" : "ghost"} 
            onClick={() => setActiveTab("feed")}
          >
            Feed
          </Button>
          <Button 
            variant={activeTab === "users" ? "default" : "ghost"} 
            onClick={() => setActiveTab("users")}
          >
            Users
          </Button>
          <Button 
            variant={activeTab === "exercises" ? "default" : "ghost"} 
            onClick={() => setActiveTab("exercises")}
          >
            Standard Exercises
          </Button>
      </div>

      {/* FEED TAB */}
      {activeTab === "feed" && (
          <div className="space-y-4">
            {feed.map(item => (
                <div key={item.id} className="border rounded p-3 flex justify-between items-start">
                    <div>
                        <p className="font-bold">{item.nickname}</p>
                        <p className="text-sm text-muted-foreground">
                            {item.templateName} • {formatDistanceToNow(item.timestamp, { addSuffix: true, locale: ru })}
                        </p>
                        <div className="text-xs mt-1">
                            {item.exercises && item.exercises.map((e, i) => (
                                <span key={i} className="mr-2">{e.name} ({e.bestSet})</span>
                            ))}
                        </div>
                    </div>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDeleteFeedItem(item.id)}>
                        <Trash2 className="w-4 h-4" />
                    </Button>
                </div>
            ))}
          </div>
      )}

      {/* USERS TAB */}
      {activeTab === "users" && (
          <div className="space-y-4">
              <div className="text-sm text-muted-foreground mb-4">
                  Note: Creating users here only adds them to the public stats list. Use Firebase Console for Auth management.
              </div>
              <div className="grid gap-4">
                {stats.map(stat => (
                    <div key={stat.userId} className="border rounded p-4">
                        {editStatId === stat.userId ? (
                            <div className="space-y-3">
                                <div className="grid grid-cols-2 gap-2">
                                    <Input 
                                        placeholder="Name" 
                                        value={editValues.displayName || ""} 
                                        onChange={e => setEditValues({...editValues, displayName: e.target.value})}
                                    />
                                    <Input 
                                        type="number" 
                                        placeholder="Volume" 
                                        value={editValues.totalVolume || 0} 
                                        onChange={e => setEditValues({...editValues, totalVolume: Number(e.target.value)})}
                                    />
                                    <Input 
                                        type="number" 
                                        placeholder="Workouts" 
                                        value={editValues.totalWorkouts || 0} 
                                        onChange={e => setEditValues({...editValues, totalWorkouts: Number(e.target.value)})}
                                    />
                                    <Input 
                                        type="number" 
                                        placeholder="Max Weight" 
                                        value={editValues.maxWeight || 0} 
                                        onChange={e => setEditValues({...editValues, maxWeight: Number(e.target.value)})}
                                    />
                                </div>
                                <div className="flex justify-end gap-2">
                                    <Button size="sm" variant="ghost" onClick={cancelEdit}>Cancel</Button>
                                    <Button size="sm" onClick={() => saveStat(stat.userId)}>Save</Button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex justify-between items-center">
                                <div>
                                    <p className="font-bold">{stat.displayName}</p>
                                    <p className="text-sm text-muted-foreground">ID: {stat.userId}</p>
                                    <div className="text-sm mt-1 space-x-3">
                                        <span>Workouts: {stat.totalWorkouts}</span>
                                        <span>Vol: {stat.totalVolume}kg</span>
                                        <span>Max: {stat.maxWeight}kg ({stat.maxWeightExercise})</span>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <Button variant="ghost" size="sm" onClick={() => startEditStat(stat)}>
                                        <Edit2 className="w-4 h-4" />
                                    </Button>
                                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDeleteStat(stat.userId)}>
                                        <Trash2 className="w-4 h-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
              </div>
          </div>
      )}

      {/* EXERCISES TAB */}
      {activeTab === "exercises" && (
          <div className="space-y-6">
              {!isEditingExercise ? (
                  <Button onClick={() => {
                      setExerciseForm({ name: "", defaultSets: 3, isSystem: true });
                      setIsEditingExercise(true);
                  }}>
                      <Plus className="mr-2 h-4 w-4" /> Add Standard Exercise
                  </Button>
              ) : (
                  <div className="border rounded p-4 bg-muted/20 space-y-4">
                      <h3 className="font-bold">Edit Exercise</h3>
                      <div className="grid gap-4">
                          <Input 
                              placeholder="Exercise Name" 
                              value={exerciseForm.name} 
                              onChange={e => setExerciseForm({...exerciseForm, name: e.target.value})}
                          />
                          <Input 
                              placeholder="ID (optional, auto-generated)" 
                              value={exerciseForm.id || ""} 
                              onChange={e => setExerciseForm({...exerciseForm, id: e.target.value})}
                          />
                          <div className="flex items-center gap-2">
                              <label>Default Sets:</label>
                              <Input 
                                  type="number" 
                                  className="w-20"
                                  value={exerciseForm.defaultSets} 
                                  onChange={e => setExerciseForm({...exerciseForm, defaultSets: Number(e.target.value)})}
                              />
                          </div>
                      </div>
                      <div className="flex justify-end gap-2">
                          <Button variant="ghost" onClick={() => setIsEditingExercise(false)}>Cancel</Button>
                          <Button onClick={handleSaveExercise}>Save</Button>
                      </div>
                  </div>
              )}

              <div className="grid gap-2">
                  {systemExercises.length === 0 && (
                      <div className="text-center p-8 border border-dashed rounded bg-muted/20">
                          <p className="text-muted-foreground mb-4">В базе данных нет стандартных упражнений.</p>
                          <Button variant="outline" onClick={handleImportDefaults}>
                              <Save className="mr-2 h-4 w-4" /> Импортировать базовые упражнения
                          </Button>
                      </div>
                  )}

                  {systemExercises.map(ex => (
                      <div key={ex.id} className="border rounded p-3 flex justify-between items-center bg-card">
                          <div>
                              <p className="font-medium">{ex.name}</p>
                              <p className="text-xs text-muted-foreground">ID: {ex.id} • Sets: {ex.defaultSets}</p>
                          </div>
                          <div className="flex gap-2">
                              <Button variant="ghost" size="sm" onClick={() => handleEditExercise(ex)}>
                                  <Edit2 className="w-4 h-4" />
                              </Button>
                              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDeleteExercise(ex.id)}>
                                  <Trash2 className="w-4 h-4" />
                              </Button>
                          </div>
                      </div>
                  ))}
                  {systemExercises.length === 0 && <div className="text-muted-foreground text-center">No system exercises found in DB.</div>}
              </div>
          </div>
      )}
    </div>
  );
}
