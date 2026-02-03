"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getSchedule, saveSchedule } from "@/lib/db";
import { WorkoutTemplate } from "@/types/db";

const DAYS = [
  { key: "Mon", label: "Пн" },
  { key: "Tue", label: "Вт" },
  { key: "Wed", label: "Ср" },
  { key: "Thu", label: "Чт" },
  { key: "Fri", label: "Пт" },
  { key: "Sat", label: "Сб" },
  { key: "Sun", label: "Вс" },
];

export default function WeeklyPlanner({ templates }: { templates: WorkoutTemplate[] }) {
  const { user } = useAuth();
  const [schedule, setSchedule] = useState<Record<string, string>>({});
  // const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      if (!user) return;
      const schedData = await getSchedule(user.uid);

      if (schedData && schedData.schedule) {
        setSchedule(schedData.schedule);
      } else {
          // Initialize with Rest
          const initial: Record<string, string> = {};
          DAYS.forEach(d => initial[d.key] = "Rest");
          setSchedule(initial);
      }
      setLoading(false);
    };

    if (user) {
      loadData();
    }
  }, [user]);

  const handleUpdate = async (day: string, templateId: string) => {
    if (!user) return;
    const newSchedule = { ...schedule, [day]: templateId };
    setSchedule(newSchedule);
    await saveSchedule(user.uid, { userId: user.uid, schedule: newSchedule });
  };

  if (loading) return <div>Загрузка расписания...</div>;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Недельное расписание</h3>
      <div className="grid grid-cols-1 gap-3">
        {DAYS.map((day) => (
          <div key={day.key} className="flex items-center justify-between p-3 bg-card rounded border">
            <span className="w-8 font-bold text-lg">{day.label}</span>
            <select
              className="bg-background border rounded px-3 py-2 text-sm w-48"
              value={schedule[day.key] || "Rest"}
              onChange={(e) => handleUpdate(day.key, e.target.value)}
            >
              <option value="Rest">Отдых</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {templates.length === 0 && (
        <div className="text-sm text-yellow-500 p-2 border border-yellow-500/50 rounded bg-yellow-500/10">
          Сначала создайте шаблоны тренировок, чтобы назначить их на дни недели.
        </div>
      )}
    </div>
  );
}
