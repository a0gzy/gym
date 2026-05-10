"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { enUS, ru } from "date-fns/locale"; 
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import {
  getExercises,
  getSchedule,
  getTemplates,
  getTemplate,
  saveWorkout,
  getTodayWorkout,
  getWorkoutByDate,
  getUserProfile,
  addActivityFeedItem,
  getLastSession,
  getExerciseNotes,
  saveExerciseNote,
} from "@/lib/db";
import { Exercise, WorkoutSet, ExerciseLog, WorkoutTemplate } from "@/types/db";
import ExerciseLogger from "@/components/logger/ExerciseLogger";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Check, Loader2, Plus, Search, X, Calendar as CalendarIcon } from "lucide-react";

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

  // Date selection
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // State for logging
  const [exercisesToLog, setExercisesToLog] = useState<{
    id: string;
    name: string;
    sets: WorkoutSet[];
    notes?: string;
  }[]>([]);
  
  // State for adding exercises
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [isAddingExercise, setIsAddingExercise] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Persistent per-exercise notes for current user
  // (lives in users/{uid}/settings/exerciseNotes; one note per exerciseId, regardless of session)
  const [exerciseNotes, setExerciseNotes] = useState<Record<string, string>>({});

  const [dateStr, setDateStr] = useState("");

  // --- Draft persistence (localStorage) ---
  const draftKeyFor = (uid: string, date: string) => `gym_draft_${uid}_${date}`;

  const tryRestoreDraft = (date: string, notesMap?: Record<string, string>): boolean => {
    if (!user || typeof window === "undefined") return false;
    try {
      const raw = window.localStorage.getItem(draftKeyFor(user.uid, date));
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.exercisesToLog)) return false;
      // Overlay notes from the global per-exercise store (source of truth)
      const map = notesMap ?? exerciseNotes;
      const restored = data.exercisesToLog.map((ex: { id: string; notes?: string }) => ({
        ...ex,
        notes: map[ex.id] ?? ex.notes,
      }));
      setExercisesToLog(restored);
      if (typeof data.selectedTemplateId === "string") setSelectedTemplateId(data.selectedTemplateId);
      if (typeof data.isRest === "boolean") setIsRest(data.isRest);
      setActiveTemplate(data.activeTemplate ?? null);
      setEditingWorkoutId(data.editingWorkoutId ?? null);
      return true;
    } catch (e) {
      console.error("Failed to restore draft", e);
      return false;
    }
  };

  const clearDraft = (date: string) => {
    if (!user || typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(draftKeyFor(user.uid, date));
    } catch (e) {
      console.error("Failed to clear draft", e);
    }
  };

  // Persist draft on any meaningful state change
  useEffect(() => {
    if (!user || loading || typeof window === "undefined") return;
    const key = draftKeyFor(user.uid, selectedDate);
    // Don't save empty/rest state — clear instead
    if (exercisesToLog.length === 0 && isRest) {
      window.localStorage.removeItem(key);
      return;
    }
    try {
      window.localStorage.setItem(key, JSON.stringify({
        exercisesToLog,
        selectedTemplateId,
        activeTemplate,
        isRest,
        editingWorkoutId,
        savedAt: Date.now(),
      }));
    } catch (e) {
      console.error("Failed to save draft", e);
    }
  }, [exercisesToLog, selectedTemplateId, activeTemplate, isRest, editingWorkoutId, user, selectedDate, loading]);

  const loadSession = async (templateId: string, exercisesContext?: Exercise[], notesContext?: Record<string, string>) => {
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
            
            const notesMap = notesContext ?? exerciseNotes;
            const initialLogs = await Promise.all(tmpl.exercises.map(async (e) => {
                const exDef = sourceExercises.find(ex => ex.id === e.exerciseId);
                // Default empty sets
                let sets: WorkoutSet[] = Array(e.targetSets || 3).fill({ weight: 0, reps: 0 });

                // Try to load previous data
                try {
                   const lastData = await getLastSession(user.uid, e.exerciseId);
                   if (lastData && lastData.sets && lastData.sets.length > 0) {
                      sets = lastData.sets.map(s => ({ ...s }));
                   }
                } catch (err) {
                   console.error(`Failed to load history for ${e.exerciseId}`, err);
                }

                return {
                    id: e.exerciseId,
                    name: exDef?.name || "Unknown",
                    sets,
                    notes: notesMap[e.exerciseId] || undefined,
                };
            }));
            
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

    // Load prerequisites first (we need them regardless)
    const [scheduleData, allTemplates, exercisesData, notesData] = await Promise.all([
      getSchedule(user.uid),
      getTemplates(user.uid),
      getExercises(user.uid),
      getExerciseNotes(user.uid),
    ]);

    setTemplates(allTemplates);
    setAllExercises(exercisesData);
    setExerciseNotes(notesData);

    // Try draft first — user may have unsaved progress from before refresh
    if (tryRestoreDraft(selectedDate, notesData)) {
      setLoading(false);
      return;
    }

    // Check for existing workout today
    const todayWorkout = await getTodayWorkout(user.uid);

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

        // Map logs back to UI format; prefer global per-exercise note over the session snapshot
        const logs = todayWorkout.exercises.map(ex => ({
            id: ex.exerciseId,
            name: ex.exerciseName,
            sets: ex.sets,
            notes: notesData[ex.exerciseId] ?? ex.notes,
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
        loadSession(scheduledTemplateId, exercisesData, notesData);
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

  const handleDateSelect = async (date: Date | undefined) => {
    if (!date || !user) return;
    
    const formatted = format(date, 'yyyy-MM-dd');
    setSelectedDate(formatted);
    setDateStr(format(date, "EEEE, d MMMM", { locale: ru }));
    setShowDatePicker(false);

    setLoading(true);
    try {
        // Try draft first
        if (tryRestoreDraft(formatted)) {
            setLoading(false);
            return;
        }

        const workout = await getWorkoutByDate(user.uid, date);

        if (workout) {
             // Load existing workout
             setEditingWorkoutId(workout.id);
             
             if (workout.templateId) {
                 const tmpl = templates.find(t => t.id === workout.templateId);
                 setActiveTemplate(tmpl || { id: workout.templateId, name: workout.type } as WorkoutTemplate);
                 setSelectedTemplateId(workout.templateId);
             } else {
                 setActiveTemplate({ id: "custom", name: workout.type } as WorkoutTemplate);
                 setSelectedTemplateId("Rest");
             }
             
             setIsRest(false);
             
             const logs = workout.exercises.map(ex => ({
                id: ex.exerciseId,
                name: ex.exerciseName,
                sets: ex.sets,
                // Prefer the user's persistent note over the per-session snapshot
                notes: exerciseNotes[ex.exerciseId] ?? ex.notes,
             }));
             setExercisesToLog(logs);
        } else {
            // No workout for this day - Reset to clean state
            setEditingWorkoutId(null);
            setExercisesToLog([]);
            setActiveTemplate(null);
            setSelectedTemplateId("Rest");
            setIsRest(true); 
            
            // Optional: check schedule for this specific day (day of week)
            const dayKey = format(date, "EEE", { locale: enUS });
            const schedule = await getSchedule(user.uid);
            if (schedule && schedule.schedule && schedule.schedule[dayKey]) {
                const scheduledId = schedule.schedule[dayKey];
                if (scheduledId !== "Rest") {
                    setSelectedTemplateId(scheduledId);
                    setIsRest(false);
                    // Load template but don't set activeTemplate yet until loaded?
                    // Actually loadSession will handle it
                    loadSession(scheduledId); 
                    // Note: loadSession uses current state's activeTemplate/exercises? 
                    // No, it fetches. But wait, loadSession uses `allExercises`. 
                    // If allExercises is set, we are good.
                }
            }
        }
    } catch (e) {
        console.error("Failed to load workout for date", e);
    } finally {
        setLoading(false);
    }
  };

  const handleTemplateChange = (id: string) => {
    setSelectedTemplateId(id);
    loadSession(id);
  };

  const handleSetChange = (index: number, newSets: WorkoutSet[]) => {
    const updated = [...exercisesToLog];
    updated[index].sets = newSets;
    setExercisesToLog(updated);
  };

  const handleNotesChange = (index: number, notes: string) => {
    setExercisesToLog(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], notes };
      return updated;
    });
  };

  // Persist note to Firestore — fires when textarea loses focus
  const handleNotesCommit = async (index: number, notes: string) => {
    const exId = exercisesToLog[index]?.id;
    if (!exId || !user) return;
    const trimmed = notes.trim();
    // Skip write if value didn't actually change vs last committed
    if ((exerciseNotes[exId] || "") === trimmed) return;
    setExerciseNotes(prev => ({ ...prev, [exId]: trimmed }));
    try {
      await saveExerciseNote(user.uid, exId, trimmed);
    } catch (e) {
      console.error("Failed to persist exercise note", e);
    }
  };

  const handleReplaceExercise = async (index: number, newExerciseId: string) => {
    const exDef = allExercises.find(e => e.id === newExerciseId);
    if (!exDef || !user) return;

    let newSets: WorkoutSet[] = [{ weight: 0, reps: 0 }, { weight: 0, reps: 0 }];
    try {
      const last = await getLastSession(user.uid, newExerciseId);
      if (last && last.sets && last.sets.length > 0) {
        newSets = last.sets.map(s => ({ ...s }));
      }
    } catch (e) {
      console.error("Failed to load history for replacement", e);
    }

    setExercisesToLog(prev => {
      const updated = [...prev];
      updated[index] = {
        id: newExerciseId,
        name: exDef.name,
        sets: newSets,
        // Note belongs to the exercise, not the slot — pull the new exercise's saved note
        notes: exerciseNotes[newExerciseId] || undefined,
      };
      return updated;
    });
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
        sets: initialSets,
        notes: exerciseNotes[exerciseId] || undefined,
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

    // Belt-and-suspenders: persist any pending notes that may not have committed via blur
    // (e.g. user taps "Завершить" while a textarea still has focus on iOS)
    try {
      await Promise.all(
        exercisesToLog.map(ex => {
          const trimmed = (ex.notes || "").trim();
          if ((exerciseNotes[ex.id] || "") === trimmed) return null;
          return saveExerciseNote(user.uid, ex.id, trimmed);
        }).filter(Boolean) as Promise<void>[]
      );
    } catch (e) {
      console.error("Failed to flush pending notes", e);
    }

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

    const logs: ExerciseLog[] = exercisesToLog.map(ex => {
      const log: ExerciseLog = {
        exerciseId: ex.id,
        exerciseName: ex.name,
        sets: ex.sets,
      };
      if (ex.notes && ex.notes.trim().length > 0) log.notes = ex.notes.trim();
      return log;
    });

    const workoutDate = new Date(selectedDate);
    // Preserve current time if today, otherwise set to noon to avoid timezone shifts
    const now = new Date();
    if (workoutDate.toDateString() === now.toDateString()) {
        workoutDate.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
    } else {
        workoutDate.setHours(12, 0, 0, 0);
    }
    const timestamp = workoutDate.getTime();

    const workoutId = await saveWorkout(user.uid, {
      id: editingWorkoutId || "",
      userId: user.uid,
      date: timestamp,
      type: activeTemplate.name, // Use name for display in history
      templateId: activeTemplate.id,
      exercises: logs,
      totalVolume
    }, { displayName: nickname, photoURL });

    // Add or Update Activity Feed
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
                bestSet: bestSetStr,
                setsDetail: ex.sets.map(s => ({ weight: s.weight, reps: s.reps }))
            };
        });

        const feedItem: Omit<import("@/types/db").ActivityFeedItem, 'id'> = {
            userId: user.uid,
            workoutId, // Link to workout
            nickname,
            templateName: activeTemplate.name,
            totalVolume,
            timestamp: timestamp, // Use workout time
            exercises: feedExercises,
        };
        if (photoURL) feedItem.photoURL = photoURL;
        await addActivityFeedItem(feedItem);
    } catch (error) {
        console.error("Failed to add activity feed item", error);
    }

    // Draft is no longer needed — we have the canonical version in DB
    clearDraft(selectedDate);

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
        <div className="relative">
          <Button variant="ghost" className="h-auto p-0 text-xl font-bold capitalize hover:bg-transparent" onClick={() => setShowDatePicker(!showDatePicker)}>
             {dateStr || selectedDate} <CalendarIcon className="w-5 h-5 ml-2" />
          </Button>
          {showDatePicker && (
            <div className="absolute top-full left-0 mt-2 z-50 bg-background border rounded-md shadow-lg p-2">
              <DayPicker
                mode="single"
                selected={new Date(selectedDate)}
                onSelect={handleDateSelect}
                locale={ru}
                modifiersClassNames={{
                    selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground"
                }}
              />
            </div>
          )}
        </div>
        <div className="flex gap-2">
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
                notes={ex.notes}
                onSetsChange={(newSets: WorkoutSet[]) => handleSetChange(idx, newSets)}
                onNotesChange={(n: string) => handleNotesChange(idx, n)}
                onNotesCommit={(n: string) => handleNotesCommit(idx, n)}
                onRemove={() => handleRemoveExercise(idx)}
                onReplace={(newId: string) => handleReplaceExercise(idx, newId)}
                availableExercises={allExercises.filter(e => !exercisesToLog.some((cur, i) => i !== idx && cur.id === e.id))}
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
