"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { format, parseISO } from "date-fns";
import { enUS, ru } from "date-fns/locale";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import {
  getExercises,
  getSchedule,
  getTemplates,
  saveWorkout,
  getWorkoutByDate,
  getUserProfile,
  addActivityFeedItem,
  getLatestLogs,
  getExerciseNotes,
  saveExerciseNote,
} from "@/lib/db";
import { Exercise, WorkoutSet, ExerciseLog, WorkoutTemplate, WorkoutSession, WeeklySchedule } from "@/types/db";
import ExerciseLogger from "@/components/logger/ExerciseLogger";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Check, Loader2, Plus, Search, X, Calendar as CalendarIcon } from "lucide-react";

export default function WorkoutPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // State for selection
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("Rest");
  const [isRest, setIsRest] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<WorkoutTemplate | null>(null);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);

  // Date selection
  // Local date: toISOString() gives the UTC date, which is wrong around midnight
  const [selectedDate, setSelectedDate] = useState<string>(() => format(new Date(), "yyyy-MM-dd"));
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

  const [schedule, setSchedule] = useState<WeeklySchedule | null>(null);

  // Last logged sets per exercise (users/{uid}/latestLogs), used to prefill new sessions
  const [latestLogs, setLatestLogs] = useState<Record<string, WorkoutSet[]>>({});

  const prefillSets = (exerciseId: string, defaultCount: number, logsMap: Record<string, WorkoutSet[]> = latestLogs): WorkoutSet[] => {
    const last = logsMap[exerciseId];
    if (last && last.length > 0) return last.map(s => ({ ...s }));
    return Array.from({ length: defaultCount }, () => ({ weight: 0, reps: 0 }));
  };

  // Short weekday keeps the header on one line on narrow screens: "Пн, 12 октября"
  const dateLabel = (() => {
    const label = format(parseISO(selectedDate), "EEEEEE, d MMMM", { locale: ru });
    return label.charAt(0).toUpperCase() + label.slice(1);
  })();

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

  // Fill the exercise list from a template using in-memory data (no extra DB round trips)
  const loadSession = (
    templateId: string,
    ctx?: {
      templates?: WorkoutTemplate[];
      exercises?: Exercise[];
      notes?: Record<string, string>;
      logs?: Record<string, WorkoutSet[]>;
    },
  ) => {
    if (templateId === "Rest") {
      setIsRest(true);
      setExercisesToLog([]);
      return;
    }

    setIsRest(false);

    // "custom" starts empty
    if (templateId === "custom") {
      setExercisesToLog([]);
      return;
    }

    const tmpl = (ctx?.templates ?? templates).find(t => t.id === templateId);
    if (!tmpl) return;

    setActiveTemplate(tmpl);
    const sourceExercises = ctx?.exercises ?? allExercises;
    const notesMap = ctx?.notes ?? exerciseNotes;
    const logsMap = ctx?.logs ?? latestLogs;

    setExercisesToLog((tmpl.exercises || []).map(e => {
      const exDef = sourceExercises.find(ex => ex.id === e.exerciseId);
      return {
        id: e.exerciseId,
        name: exDef?.name || "Unknown",
        sets: prefillSets(e.exerciseId, e.targetSets || 3, logsMap),
        notes: notesMap[e.exerciseId] || undefined,
      };
    }));
  };

  // Show an already saved workout in edit mode
  const applyWorkout = (workout: WorkoutSession, notesMap: Record<string, string>, templatesList: WorkoutTemplate[]) => {
    setEditingWorkoutId(workout.id);

    if (workout.templateId) {
      const tmpl = templatesList.find(t => t.id === workout.templateId);
      setActiveTemplate(tmpl || { id: workout.templateId, name: workout.type } as WorkoutTemplate);
      setSelectedTemplateId(workout.templateId);
    } else {
      // Ad-hoc workout
      setActiveTemplate({ id: "custom", name: workout.type } as WorkoutTemplate);
      setSelectedTemplateId("Rest");
    }

    setIsRest(false);

    // Prefer the user's persistent note over the per-session snapshot
    setExercisesToLog(workout.exercises.map(ex => ({
      id: ex.exerciseId,
      name: ex.exerciseName,
      sets: ex.sets,
      notes: notesMap[ex.exerciseId] ?? ex.notes,
    })));
  };

  const scheduledTemplateFor = (date: Date, scheduleData: WeeklySchedule | null): string => {
    const dayKey = format(date, "EEE", { locale: enUS }); // Mon, Tue...
    return scheduleData?.schedule?.[dayKey] || "Rest";
  };

  const initialize = async () => {
    if (!user) return;

    try {
      // Everything the page needs, fetched in a single parallel round
      const [scheduleData, allTemplates, exercisesData, notesData, logsData, existingWorkout] = await Promise.all([
        getSchedule(user.uid),
        getTemplates(user.uid),
        getExercises(user.uid),
        getExerciseNotes(user.uid),
        getLatestLogs(user.uid),
        getWorkoutByDate(user.uid, parseISO(selectedDate)),
      ]);

      setSchedule(scheduleData);
      setTemplates(allTemplates);
      setAllExercises(exercisesData);
      setExerciseNotes(notesData);
      setLatestLogs(logsData);

      // Draft first — user may have unsaved progress from before refresh
      if (tryRestoreDraft(selectedDate, notesData)) return;

      if (existingWorkout) {
        applyWorkout(existingWorkout, notesData, allTemplates);
        return;
      }

      const scheduledTemplateId = scheduledTemplateFor(parseISO(selectedDate), scheduleData);
      setSelectedTemplateId(scheduledTemplateId);
      loadSession(scheduledTemplateId, {
        templates: allTemplates,
        exercises: exercisesData,
        notes: notesData,
        logs: logsData,
      });
    } catch (e) {
      console.error("Failed to initialize workout page", e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) initialize();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleDateSelect = async (date: Date | undefined) => {
    if (!date || !user) return;

    const formatted = format(date, "yyyy-MM-dd");
    setSelectedDate(formatted);
    setShowDatePicker(false);

    setLoading(true);
    try {
      if (tryRestoreDraft(formatted)) return;

      const workout = await getWorkoutByDate(user.uid, date);
      if (workout) {
        applyWorkout(workout, exerciseNotes, templates);
        return;
      }

      // No workout for this day — start clean, then apply schedule for this weekday
      setEditingWorkoutId(null);
      setExercisesToLog([]);
      setActiveTemplate(null);
      const scheduledId = scheduledTemplateFor(date, schedule);
      setSelectedTemplateId(scheduledId);
      loadSession(scheduledId);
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
    setExercisesToLog(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], sets: newSets };
      return updated;
    });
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

  const handleReplaceExercise = (index: number, newExerciseId: string) => {
    const exDef = allExercises.find(e => e.id === newExerciseId);
    if (!exDef) return;

    const newSets = prefillSets(newExerciseId, 2);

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

  const handleAddExercise = (exerciseId: string) => {
    const exDef = allExercises.find(e => e.id === exerciseId);
    if (!exDef) return;

    // Prefill from the last session of this exercise, otherwise 2 empty sets
    setExercisesToLog(prev => [...prev, {
        id: exerciseId,
        name: exDef.name,
        sets: prefillSets(exerciseId, 2),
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

    try {
      // Belt-and-suspenders: persist any pending notes that may not have committed via blur
      // (e.g. user taps "Завершить" while a textarea still has focus on iOS).
      // Runs in parallel with the profile fetch (needed for the stats name).
      const flushNotes = Promise.all(
        exercisesToLog.map(ex => {
          const trimmed = (ex.notes || "").trim();
          if ((exerciseNotes[ex.id] || "") === trimmed) return null;
          return saveExerciseNote(user.uid, ex.id, trimmed);
        }).filter(Boolean) as Promise<void>[]
      ).catch(e => console.error("Failed to flush pending notes", e));

      const fetchProfile = getUserProfile(user.uid).catch(e => {
        console.error("Failed to fetch profile for saving workout", e);
        return null;
      });

      const [, profile] = await Promise.all([flushNotes, fetchProfile]);
      const nickname = profile?.displayName || user.email?.split('@')[0] || "User";
      const photoURL = profile?.photoURL;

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

      // parseISO treats "yyyy-MM-dd" as local midnight (new Date() would use UTC)
      const workoutDate = parseISO(selectedDate);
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

      // Draft is no longer needed — we have the canonical version in DB
      clearDraft(selectedDate);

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

      alert("Тренировка сохранена!");
      // Reload to pick up the saved workout id and fresh latestLogs
      window.location.reload();
    } catch (e) {
      console.error("Failed to save workout", e);
      alert("Не удалось сохранить тренировку. Черновик сохранён, попробуйте ещё раз.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex justify-center p-8"><Loader2 className="animate-spin" /></div>;

  if (loadError) {
    return (
      <div className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-muted-foreground">Не удалось загрузить данные. Проверьте соединение.</p>
        <Button variant="outline" onClick={() => window.location.reload()}>Повторить</Button>
      </div>
    );
  }

  return (
    <div className="container max-w-md mx-auto p-4 space-y-6 pb-20">
      <div className="flex items-center justify-between gap-2">
        <div className="relative shrink-0">
          <Button variant="ghost" className="h-auto p-0 text-xl font-bold whitespace-nowrap hover:bg-transparent" onClick={() => setShowDatePicker(!showDatePicker)}>
             {dateLabel} <CalendarIcon className="w-5 h-5 ml-2" />
          </Button>
          {showDatePicker && (
            <div className="absolute top-full left-0 mt-2 z-50 bg-background border rounded-md shadow-lg p-2">
              <DayPicker
                mode="single"
                selected={parseISO(selectedDate)}
                onSelect={handleDateSelect}
                locale={ru}
                modifiersClassNames={{
                    selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground"
                }}
              />
            </div>
          )}
        </div>
        <select
          className="min-w-0 max-w-[160px] truncate bg-card border rounded px-2 py-1 text-sm"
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
          <p className="text-muted-foreground">На этот день запланирован отдых.</p>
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
