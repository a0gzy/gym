"use client";

import { ActivityCalendar } from 'react-activity-calendar';
import { WorkoutSession } from "@/types/db";
import { format } from 'date-fns';

interface HeatmapProps {
  workouts: WorkoutSession[];
}

export default function Heatmap({ workouts }: HeatmapProps) {
  // Transform workouts to { date: 'YYYY-MM-DD', count: number, level: number }
  const dataMap = new Map<string, number>();

  workouts.forEach(w => {
    const dateStr = format(new Date(w.date), 'yyyy-MM-dd');
    const current = dataMap.get(dateStr) || 0;
    dataMap.set(dateStr, current + 1);
  });

  // Generate last 365 days (or just this year)
  // react-activity-calendar handles missing dates if we just provide the activity
  const data = Array.from(dataMap.entries()).map(([date, count]) => ({
    date,
    count,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    level: Math.min(count, 4) as any // 0-4
  }));

  if (data.length === 0) {
    return <div className="text-center text-muted-foreground p-4">Нет данных за этот период</div>;
  }

  return (
    <div className="w-full overflow-x-auto">
      <ActivityCalendar
        data={data}
        theme={{
          light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
          dark: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
        }}
        labels={{
            months: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
            weekdays: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
            totalCount: '{{count}} тренировок за год',
            legend: {
                less: 'Меньше',
                more: 'Больше',
            },
        }}
        blockSize={12}
        blockMargin={4}
      />
    </div>
  );
}
