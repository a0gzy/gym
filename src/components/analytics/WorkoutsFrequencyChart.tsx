import { useState, useMemo } from "react";
import { WorkoutSession } from "@/types/db";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { format, eachMonthOfInterval, isSameMonth, getYear } from "date-fns";
import { ru } from "date-fns/locale";

interface WorkoutsFrequencyChartProps {
  workouts: WorkoutSession[];
}

export default function WorkoutsFrequencyChart({ workouts }: WorkoutsFrequencyChartProps) {
  const [viewMode, setViewMode] = useState<'day' | 'month' | 'year'>('month');

  const data = useMemo(() => {
    if (viewMode === 'day') {
      // Group by day, exclude empty days, limit to current month
      const daysMap = new Map<string, { date: Date, count: number }>();
      const now = new Date();

      workouts.forEach(w => {
        const date = new Date(w.date);
        // Filter for current month
        if (!isSameMonth(date, now)) return;

        const key = format(date, 'yyyy-MM-dd');
        
        const current = daysMap.get(key) || { date, count: 0 };
        daysMap.set(key, {
            date,
            count: current.count + 1
        });
      });

      return Array.from(daysMap.values())
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .map(item => ({
            name: format(item.date, 'd MMM', { locale: ru }),
            fullName: format(item.date, 'd MMMM yyyy', { locale: ru }),
            count: item.count
        }));
    } else if (viewMode === 'month') {
      // Show stats for the current year
      const now = new Date();
      const currentYear = now.getFullYear();
      
      const months = eachMonthOfInterval({
        start: new Date(currentYear, 0, 1),
        end: new Date(currentYear, 11, 31)
      });

      return months.map(monthDate => {
        const count = workouts.filter(w => isSameMonth(new Date(w.date), monthDate)).length;
        // Format: 'янв', 'фев' etc.
        const name = format(monthDate, 'M', { locale: ru });
        // Capitalize first letter
        const formattedName = name.charAt(0).toUpperCase() + name.slice(1);
        
        return {
          name: formattedName,
          fullName: format(monthDate, 'LLLL yyyy', { locale: ru }),
          count
        };
      });
    } else {
      // Group by year
      const yearsMap = new Map<number, number>();
      workouts.forEach(w => {
        const year = getYear(new Date(w.date));
        yearsMap.set(year, (yearsMap.get(year) || 0) + 1);
      });

      // Ensure current year is visible even if empty
      const currentYear = new Date().getFullYear();
      if (!yearsMap.has(currentYear)) yearsMap.set(currentYear, 0);

      const years = Array.from(yearsMap.keys()).sort((a, b) => a - b);
      
      return years.map(year => ({
        name: year.toString(),
        fullName: year.toString(),
        count: yearsMap.get(year) || 0
      }));
    }
  }, [workouts, viewMode]);

  return (
    <div className="bg-card border rounded-lg p-4 space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="font-semibold">
          {viewMode === 'day' ? 'Тренировок по дням' : viewMode === 'month' ? 'Тренировок по месяцам' : 'Тренировок по годам'}
        </h3>
        <div className="flex bg-secondary/50 rounded-lg p-1">
          <button
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              viewMode === 'day' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setViewMode('day')}
          >
            День
          </button>
          <button
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              viewMode === 'month' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setViewMode('month')}
          >
            Месяц
          </button>
          <button
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              viewMode === 'year' ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setViewMode('year')}
          >
            Год
          </button>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} vertical={false} />
            <XAxis 
              dataKey="name" 
              tick={{ fontSize: 12 }} 
              axisLine={false}
              tickLine={false}
              interval={0} // Force show all ticks? Might be crowded. Let Recharts handle it.
            />
            <YAxis 
              allowDecimals={false}
              tick={{ fontSize: 12 }} 
              axisLine={false}
              tickLine={false}
              width={30}
            />
            <Tooltip 
              cursor={{ fill: 'hsl(var(--muted))', opacity: 0.2 }}
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const d = payload[0].payload;
                  return (
                    <div className="bg-popover border rounded p-2 text-xs shadow-md">
                      <p className="font-bold">{d.fullName}</p>
                      <p>Тренировок: {d.count}</p>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Bar 
              dataKey="count" 
              fill="hsl(var(--primary))" 
              radius={[4, 4, 0, 0]}
              maxBarSize={50}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}