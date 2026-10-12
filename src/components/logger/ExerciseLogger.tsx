"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Minus, Plus, Trash2, Repeat, StickyNote, X, Search } from "lucide-react";
import { WorkoutSet, Exercise } from "@/types/db";

interface ExerciseLoggerProps {
  name: string;
  sets: WorkoutSet[];
  notes?: string;
  onSetsChange: (sets: WorkoutSet[]) => void;
  onNotesChange?: (notes: string) => void;
  onNotesCommit?: (notes: string) => void; // fires on blur — persist to DB
  onRemove?: () => void;
  onReplace?: (newExerciseId: string) => void;
  availableExercises?: Exercise[];
}

export default function ExerciseLogger({
  name,
  sets,
  notes,
  onSetsChange,
  onNotesChange,
  onNotesCommit,
  onRemove,
  onReplace,
  availableExercises,
}: ExerciseLoggerProps) {
  const hasNote = !!(notes && notes.length > 0);
  const [showNote, setShowNote] = useState(hasNote);

  // Auto-open the note panel when an external note becomes available
  // (e.g. loaded async from DB, or after exercise replacement).
  // Adjusting state during render instead of in an effect avoids an extra render pass.
  const [prevHasNote, setPrevHasNote] = useState(hasNote);
  if (hasNote !== prevHasNote) {
    setPrevHasNote(hasNote);
    if (hasNote) setShowNote(true);
  }
  const [showReplace, setShowReplace] = useState(false);
  const [replaceQuery, setReplaceQuery] = useState("");

  const updateSet = (index: number, field: keyof WorkoutSet, value: number) => {
    const newSets = [...sets];
    newSets[index] = { ...newSets[index], [field]: value };
    onSetsChange(newSets);
  };

  const adjustWeight = (index: number, delta: number) => {
    const currentWeight = sets[index]?.weight || 0;
    const next = Math.max(0, Math.round((currentWeight + delta) * 100) / 100);
    updateSet(index, 'weight', next);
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
      <div className="flex justify-between items-center gap-2">
        <h4 className="font-medium text-lg flex-1 truncate">{name}</h4>
        <div className="flex items-center gap-1 shrink-0">
          {onNotesChange && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              title="Заметка"
              onClick={() => setShowNote(v => !v)}
            >
              <StickyNote className="w-4 h-4" />
            </Button>
          )}
          {onReplace && availableExercises && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              title="Заменить упражнение"
              onClick={() => setShowReplace(v => !v)}
            >
              <Repeat className="w-4 h-4" />
            </Button>
          )}
          {onRemove && (
            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={onRemove}>
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {showReplace && onReplace && availableExercises && (
        <div className="bg-secondary/30 border rounded-lg p-3 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-medium">Заменить на:</span>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => { setShowReplace(false); setReplaceQuery(""); }}>
              <X className="w-4 h-4" />
            </Button>
          </div>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Поиск..."
              className="pl-8 h-9"
              value={replaceQuery}
              onChange={e => setReplaceQuery(e.target.value)}
              autoFocus
            />
          </div>
          <div className="max-h-48 overflow-y-auto space-y-1">
            {availableExercises
              .filter(ex => ex.name.toLowerCase().includes(replaceQuery.toLowerCase()))
              .map(ex => (
                <button
                  key={ex.id}
                  className="w-full text-left text-sm px-2 py-2 rounded hover:bg-accent"
                  onClick={() => {
                    onReplace(ex.id);
                    setShowReplace(false);
                    setReplaceQuery("");
                  }}
                >
                  {ex.name}
                </button>
              ))}
          </div>
        </div>
      )}

      {showNote && onNotesChange && (
        <div className="bg-secondary/30 border border-neutral-700 rounded-2xl px-3 py-2 shadow-inner">
          <textarea
            value={notes || ""}
            onChange={e => onNotesChange(e.target.value)}
            onBlur={e => onNotesCommit?.(e.target.value)}
            placeholder="Заметка к упражнению..."
            rows={2}
            className="w-full bg-transparent text-sm text-neutral-100 placeholder:text-neutral-500 resize-none focus:outline-none"
          />
        </div>
      )}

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
