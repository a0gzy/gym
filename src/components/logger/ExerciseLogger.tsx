"use client";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Minus, Plus, Trash2 } from "lucide-react";
import { WorkoutSet } from "@/types/db";

interface ExerciseLoggerProps {
  name: string;
  sets: WorkoutSet[];
  onSetsChange: (sets: WorkoutSet[]) => void;
  onRemove?: () => void;
}

export default function ExerciseLogger({ name, sets, onSetsChange, onRemove }: ExerciseLoggerProps) {

  const updateSet = (index: number, field: keyof WorkoutSet, value: number) => {
    const newSets = [...sets];
    newSets[index] = { ...newSets[index], [field]: value };
    onSetsChange(newSets);
  };

  const adjustWeight = (index: number, delta: number) => {
    const currentWeight = sets[index]?.weight || 0;
    updateSet(index, 'weight', Math.max(0, currentWeight + delta));
  };

  const adjustReps = (index: number, delta: number) => {
    const currentReps = sets[index]?.reps || 0;
    updateSet(index, 'reps', Math.max(0, currentReps + delta));
  };

  const addSet = () => {
    const lastSet = sets[sets.length - 1] || { weight: 0, reps: 0 };
    onSetsChange([...sets, { ...lastSet }]);
  };

  const removeSet = (index: number) => {
    const newSets = sets.filter((_, i) => i !== index);
    onSetsChange(newSets);
  };

  return (
    <div className="bg-card border rounded-lg p-4 space-y-3">
      <div className="flex justify-between items-center">
        <h4 className="font-medium text-lg">{name}</h4>
        {onRemove && (
          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={onRemove}>
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </div>
      
      {sets.map((set, index) => (
        <div key={index} className="flex flex-col gap-2 p-3 bg-secondary/20 rounded-lg relative">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-muted-foreground">Подход {index + 1}</span>
            <Button 
                variant="ghost" 
                size="icon" 
                className="h-6 w-6 text-muted-foreground hover:text-destructive absolute top-2 right-2"
                onClick={() => removeSet(index)}
            >
                <Trash2 className="w-3 h-3" />
            </Button>
          </div>

          <div className="flex gap-3">
            {/* Weight Control */}
            <div className="flex-1 flex flex-col gap-1">
               <span className="text-xs text-muted-foreground text-center">Вес (кг)</span>
               <div className="flex items-center">
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-9 w-9 shrink-0 rounded-r-none border-r-0"
                  onClick={() => adjustWeight(index, -1)}
                >
                  <Minus className="w-4 h-4" />
                </Button>
                
                <Input
                  type="number"
                  className="h-9 text-center rounded-none px-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                  value={set.weight || ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? 0 : parseFloat(e.target.value);
                    updateSet(index, 'weight', isNaN(val) ? 0 : val);
                  }}
                />

                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-9 w-9 shrink-0 rounded-l-none border-l-0"
                  onClick={() => adjustWeight(index, 1)}
                >
                  <Plus className="w-4 h-4" />
                </Button>
               </div>
            </div>

            {/* Reps Control */}
            <div className="flex-1 flex flex-col gap-1">
               <span className="text-xs text-muted-foreground text-center">Повторения</span>
               <div className="flex items-center">
                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-9 w-9 shrink-0 rounded-r-none border-r-0"
                  onClick={() => adjustReps(index, -1)}
                >
                  <Minus className="w-4 h-4" />
                </Button>

                <Input
                  type="number"
                  className="h-9 text-center rounded-none px-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                  value={set.reps || ""}
                  onChange={(e) => {
                    const val = e.target.value === "" ? 0 : parseFloat(e.target.value);
                    updateSet(index, 'reps', isNaN(val) ? 0 : val);
                  }}
                />

                <Button 
                  variant="outline" 
                  size="icon" 
                  className="h-9 w-9 shrink-0 rounded-l-none border-l-0"
                  onClick={() => adjustReps(index, 1)}
                >
                  <Plus className="w-4 h-4" />
                </Button>
               </div>
            </div>
          </div>
        </div>
      ))}
      
      <Button variant="outline" size="sm" className="w-full border-dashed" onClick={addSet}>
        <Plus className="w-4 h-4 mr-2" /> Добавить подход
      </Button>
    </div>
  );
}
