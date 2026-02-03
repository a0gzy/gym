"use client";

import { WorkoutSession } from "@/types/db";
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

interface VolumeChartProps {
  workouts: WorkoutSession[];
}

export default function VolumeChart({ workouts }: VolumeChartProps) {
  // Sort by date asc
  const sorted = [...workouts].sort((a, b) => a.date - b.date);
  
  // Last 30 workouts or days? Let's show last 10 workouts for mobile clarity
  const data = sorted.slice(-10).map(w => ({
    date: format(new Date(w.date), 'dd MMM', { locale: ru }),
    volume: w.totalVolume
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis dataKey="date" fontSize={10} tickMargin={10} />
          <YAxis fontSize={10} width={40} />
          <Tooltip 
            contentStyle={{ backgroundColor: 'var(--background)', borderColor: 'var(--border)' }}
            itemStyle={{ color: 'var(--foreground)' }}
          />
          <Line 
            type="monotone" 
            dataKey="volume" 
            stroke="hsl(var(--primary))" 
            strokeWidth={2}
            dot={{ r: 4, fill: "hsl(var(--primary))" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
