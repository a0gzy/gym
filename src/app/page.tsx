"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { enUS, ru } from "date-fns/locale"; 
import { 
  getSchedule, 
  getTemplate, 
  getTemplates,
  getExercises, 
  getLastSession, 
  saveWorkout,
  addActivityFeedItem,
  getUserProfile,
  getTodayWorkout
} from "@/lib/db";
import { Exercise, WorkoutSet, ExerciseLog, WorkoutTemplate } from "@/types/db";
import ExerciseLogger from "@/components/logger/ExerciseLogger";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Check, Loader2, Plus, Search, X } from "lucide-react";

export default function WorkoutPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // State for selection
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("Rest");
  const [isRest, setIsRest] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<WorkoutTemplate | null>(null);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);

  // State for logging
  const [exercisesToLog, setExercisesToLog] = useState<{
    id: string;
    name: string;
    sets: WorkoutSet[];
  }[]>([]);
  
  // State for adding exercises
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [isAddingExercise, setIsAddingExercise] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [dateStr, setDateStr] = useState("");

  const loadSession = async (templateId: string, exercisesContext?: Exercise[]) => {
    if (!user) return;
    setLoading(true);
    
    // Check for Rest
    if (templateId === "Rest") {
        setIsRest(true);
        setExercisesToLog([]);
        setLoading(false);
        return;
    }

    setIsRest(false);
    
    // Fetch full template details
    // If it's "custom", we start empty
    if (templateId === "custom") {
        setExercisesToLog([]);
        setLoading(false);
        return;
    }

    try {
        const tmpl = await getTemplate(user.uid, templateId);
        if (tmpl) {
            setActiveTemplate(tmpl);
            // Convert template exercises to log format
            const sourceExercises = exercisesContext || allExercises;
            const initialLogs = tmpl.exercises.map(e => {
                const exDef = sourceExercises.find(ex => ex.id === e.exerciseId);
                return {
                    id: e.exerciseId,
                    name: exDef?.name || "Unknown",
                    sets: Array(e.targetSets || 3).fill({ weight: 0, reps: 0 })
                };
            });
            setExercisesToLog(initialLogs);
        }
    } catch (e) {
        console.error("Failed to load session", e);
    } finally {
        setLoading(false);
    }
  };

  const initialize = async (dayKey: string) => {
    if (!user) return;
    
    // Check for existing workout today FIRST
    const todayWorkout = await getTodayWorkout(user.uid);
    
    // Load prerequisites
    const [scheduleData, allTemplates, exercisesData] = await Promise.all([
      getSchedule(user.uid),
      getTemplates(user.uid),
      getExercises(user.uid)
    ]);
    
    setTemplates(allTemplates);
    setAllExercises(exercisesData);

    if (todayWorkout) {
        // RESUME MODE
        setEditingWorkoutId(todayWorkout.id);
        
        // Find template used if any
        if (todayWorkout.templateId) {
            const tmpl = allTemplates.find(t => t.id === todayWorkout.templateId);
            setActiveTemplate(tmpl || { id: todayWorkout.templateId, name: todayWorkout.type } as WorkoutTemplate);
            setSelectedTemplateId(todayWorkout.templateId);
        } else {
             // Maybe ad-hoc workout
             setActiveTemplate({ id: "custom", name: todayWorkout.type } as WorkoutTemplate);
             setSelectedTemplateId("Rest"); // Or custom?
        }
        
        setIsRest(false);

        // Map logs back to UI format
        const logs = todayWorkout.exercises.map(ex => ({
            id: ex.exerciseId,
            name: ex.exerciseName,
            sets: ex.sets
        }));
        setExercisesToLog(logs);
    } else {
      // NEW SESSION MODE
      // Check schedule
      let scheduledTemplateId = "Rest";
      if (scheduleData && scheduleData.schedule && scheduleData.schedule[dayKey]) {
          scheduledTemplateId = scheduleData.schedule[dayKey];
      }
      
      if (!scheduledTemplateId || scheduledTemplateId === "Rest") {
        setIsRest(true);
        setSelectedTemplateId("Rest");
      } else {
        setSelectedTemplateId(scheduledTemplateId);
        setIsRest(false);
        // Pre-load template data
        loadSession(scheduledTemplateId, exercisesData);
      }
    }
    
    setLoading(false);
  };

  useEffect(() => {
    if (user) {
      const today = new Date();
      setDateStr(format(today, "EEEE, d MMMM", { locale: ru }));
      const dayKey = format(today, "EEE", { locale: enUS }); // Mon, Tue...
      initialize(dayKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleTemplateChange = (id: string) => {
    setSelectedTemplateId(id);
    loadSession(id);
  };

  const handleSetChange = (index: number, newSets: WorkoutSet[]) => {
    const updated = [...exercisesToLog];
    updated[index].sets = newSets;
    setExercisesToLog(updated);
  };

  const handleAddExercise = async (exerciseId: string) => {
    const exDef = allExercises.find(e => e.id === exerciseId);
    if (!exDef) return;

    // Check if already in list? Maybe allow duplicates, user asked for "any other". 
    // Usually duplicates are fine if they want to do it again? 
    // But let's check smart defaults for this exercise if possible.
    
    // We can try to load last session for this exercise to pre-fill weights
    // If not, default 2 sets 0/0
    let initialSets = [{ weight: 0, reps: 0 }, { weight: 0, reps: 0 }];

    if (user) {
        const lastSession = await getLastSession(user.uid, exerciseId);
        if (lastSession && lastSession.sets.length > 0) {
             initialSets = lastSession.sets.map(s => ({ ...s })); // clone
        }
    }

    setExercisesToLog(prev => [...prev, {
        id: exerciseId,
        name: exDef.name,
        sets: initialSets
    }]);
    
    setIsAddingExercise(false);
    setSearchQuery("");
  };

  const handleRemoveExercise = (index: number) => {
    if (confirm("Убрать это упражнение из текущей тренировки?")) {
        setExercisesToLog(prev => prev.filter((_, i) => i !== index));
    }
  };

  const handleFinish = async () => {
    if (!user || !activeTemplate) return;
    setSaving(true);

    // Fetch profile first to update stats with correct name
    let nickname = "User";
    let photoURL = undefined;
    try {
        const profile = await getUserProfile(user.uid);
        nickname = profile?.displayName || user.email?.split('@')[0] || "User";
        photoURL = profile?.photoURL;
    } catch (e) {
        console.error("Failed to fetch profile for saving workout", e);
    }

    const totalVolume = exercisesToLog.reduce((acc, ex) => {
      return acc + ex.sets.reduce((sAcc, s) => sAcc + (s.weight * s.reps), 0);
    }, 0);

    const logs: ExerciseLog[] = exercisesToLog.map(ex => ({
      exerciseId: ex.id,
      exerciseName: ex.name,
      sets: ex.sets
    }));

    await saveWorkout(user.uid, {
      id: editingWorkoutId || "",
      userId: user.uid,
      date: Date.now(),
      type: activeTemplate.name, // Use name for display in history
      templateId: activeTemplate.id,
      exercises: logs,
      totalVolume
    }, { displayName: nickname, photoURL });

    // Add to Activity Feed ONLY if new workout (optional, but avoids spam)
    // Or maybe update feed item? Updating feed is hard without ID.
    // For now, let's just add feed item only if it's a NEW workout to avoid duplicates.
    if (!editingWorkoutId) {
        try {
        const feedExercises = exercisesToLog.map(ex => {
            let bestSetStr = "";
            let maxW = 0;
            ex.sets.forEach(s => {
                if (s.weight > maxW) {
                    maxW = s.weight;
                    bestSetStr = `${s.weight}кг x ${s.reps}`;
                }
            });
            // If only bodyweight or 0 weight
            if (maxW === 0 && ex.sets.length > 0) {
                 const s = ex.sets[0];
                 if (s.reps > 0) bestSetStr = `${s.reps} раз`;
            }

            return {
                name: ex.name,
                sets: ex.sets.length,
                bestSet: bestSetStr
            };
        });

        await addActivityFeedItem({
            userId: user.uid,
            nickname,
            templateName: activeTemplate.name,
            totalVolume,
            timestamp: Date.now(),
            exercises: feedExercises
        });
        } catch (error) {
        console.error("Failed to add activity feed item", error);
        }
    }

    setSaving(false);
    // Maybe redirect or show success?
    alert("Тренировка сохранена!");
    // Reset or go to history?
    // If we just saved, we are now "editing" this saved workout effectively.
    // So we should reload to get the ID if it was new? 
    // Actually, saveWorkout returns the ID, we could use that.
    // But page reload is simple. Or just stay here.
    // Let's reload to ensure consistent state.
    window.location.reload();
  };

  if (loading) return <div className="flex justify-center p-8"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="container max-w-md mx-auto p-4 space-y-6 pb-20">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold capitalize">{dateStr}</h1>
        <select 
          className="bg-card border rounded px-2 py-1 text-sm max-w-[150px]"
          value={selectedTemplateId}
          onChange={(e) => handleTemplateChange(e.target.value)}
        >
          <option value="Rest">Отдых</option>
          {templates.map(t => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>

      {isRest ? (
        <div className="flex flex-col items-center justify-center h-64 space-y-4 text-center">
          <p className="text-muted-foreground">На сегодня запланирован отдых.</p>
          <p className="text-sm text-muted-foreground">Выберите тренировку сверху, если хотите позаниматься.</p>
        </div>
      ) : (
        <>
          <div className="space-y-6">
            {exercisesToLog.map((ex, idx) => (
              <ExerciseLogger
                key={ex.id + idx}
                name={ex.name}
                sets={ex.sets}
                onSetsChange={(newSets: WorkoutSet[]) => handleSetChange(idx, newSets)}
                onRemove={() => handleRemoveExercise(idx)}
              />
            ))}
            
            {/* Add Exercise Button */}
            {!isAddingExercise ? (
              <Button 
                variant="outline" 
                className="w-full border-dashed" 
                onClick={() => setIsAddingExercise(true)}
              >
                <Plus className="mr-2 h-4 w-4" /> Добавить упражнение
              </Button>
            ) : (
              <div className="bg-card border rounded-lg p-4 space-y-4">
                 <div className="flex justify-between items-center">
                    <h4 className="font-medium">Добавить упражнение</h4>
                    <Button variant="ghost" size="sm" onClick={() => setIsAddingExercise(false)}>
                        <X className="w-4 h-4" />
                    </Button>
                 </div>
                 <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input 
                      placeholder="Поиск..." 
                      className="pl-8"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      autoFocus
                    />
                 </div>
                 <div className="max-h-60 overflow-y-auto space-y-1">
                    {allExercises
                        .filter(ex => ex.name.toLowerCase().includes(searchQuery.toLowerCase()))
                        .map(ex => (
                            <Button 
                                key={ex.id} 
                                variant="ghost" 
                                className="w-full justify-start font-normal"
                                onClick={() => handleAddExercise(ex.id)}
                            >
                                <Plus className="mr-2 h-4 w-4 text-muted-foreground" />
                                {ex.name}
                            </Button>
                        ))}
                    {allExercises.length === 0 && <div className="text-sm text-muted-foreground text-center py-4">Нет доступных упражнений</div>}
                 </div>
              </div>
            )}
          </div>

          <Button 
            className="w-full h-14 text-lg font-bold sticky bottom-20 shadow-lg"  
            onClick={handleFinish}
            disabled={saving}
          >
            {saving ? <Loader2 className="animate-spin mr-2" /> : <Check className="mr-2" />}
            {editingWorkoutId ? "Обновить тренировку" : "Завершить тренировку"}
          </Button>
        </>
      )}
    </div>
  );
}
