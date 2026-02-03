"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getExercises, getTemplates } from "@/lib/db";
import { Exercise, WorkoutTemplate } from "@/types/db";
import WeeklyPlanner from "@/components/settings/WeeklyPlanner";
import WorkoutTemplateManager from "@/components/settings/WorkoutTemplateManager";
import ProfileSettings from "@/components/settings/ProfileSettings";
import { Loader2 } from "lucide-react";
import ExerciseManager from "@/components/settings/ExerciseManager";

export default function SettingsPage() {
  const { user } = useAuth();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSharedData = async () => {
    if (!user) return;
    try {
      const [exData, tmplData] = await Promise.all([
        getExercises(user.uid),
        getTemplates(user.uid)
      ]);
      setExercises(exData);
      setTemplates(tmplData);
    } catch (e) {
      console.error("Failed to load settings data", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadSharedData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (loading) {
      return <div className="flex justify-center p-8"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="container max-w-md mx-auto p-4 space-y-8 pb-20">
      <h1 className="text-2xl font-bold">Настройки</h1>
      <ProfileSettings />
      <WeeklyPlanner templates={templates} />
      <WorkoutTemplateManager 
        templates={templates} 
        exercises={exercises} 
        onUpdate={loadSharedData} 
      />
      <ExerciseManager 
        exercises={exercises} 
        onUpdate={loadSharedData} 
      />
    </div>
  );
}
