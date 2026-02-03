"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { addExercise, deleteExercise, updateExercise } from "@/lib/db";
import { Exercise } from "@/types/db";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Trash2, Plus, Edit2, Check, X, Search } from "lucide-react";

export default function ExerciseManager({ exercises, onUpdate }: { exercises: Exercise[], onUpdate: () => void }) {
  const { user } = useAuth();
  const [newExerciseName, setNewExerciseName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const filteredExercises = exercises.filter(ex => 
    ex.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAdd = async () => {
    if (!user || !newExerciseName.trim()) return;
    const newExercise = {
      name: newExerciseName,
      defaultSets: 2, 
    };
    await addExercise(user.uid, newExercise);
    setNewExerciseName("");
    onUpdate();
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    if (confirm("Вы уверены? Это упражнение останется в истории, но исчезнет из списков.")) {
        await deleteExercise(user.uid, id);
        onUpdate();
    }
  };

  const handleStartEdit = (ex: Exercise) => {
    setEditingId(ex.id);
    setEditingName(ex.name);
  };

  const handleSaveEdit = async () => {
    if (!user || !editingId || !editingName.trim()) return;
    await updateExercise(user.uid, editingId, { name: editingName });
    setEditingId(null);
    setEditingName("");
    onUpdate();
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingName("");
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Список упражнений</h3>
      
      <div className="flex gap-2">
        <Input
          value={newExerciseName}
          onChange={(e) => setNewExerciseName(e.target.value)}
          placeholder="Название упражнения"
        />
        <Button onClick={handleAdd} size="icon">
          <Plus className="w-4 h-4" />
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Поиск..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-8"
        />
      </div>

      <div className="space-y-2 max-h-60 overflow-y-auto">
        {filteredExercises.map((ex) => (
          <div key={ex.id} className="flex items-center justify-between p-2 bg-card rounded border">
            {editingId === ex.id ? (
              <div className="flex flex-1 gap-2 items-center">
                <Input 
                  value={editingName} 
                  onChange={(e) => setEditingName(e.target.value)}
                  className="h-8"
                  autoFocus
                />
                <Button size="icon" variant="ghost" onClick={handleSaveEdit}>
                  <Check className="w-4 h-4 text-green-500" />
                </Button>
                <Button size="icon" variant="ghost" onClick={handleCancelEdit}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <>
                <span>{ex.name}</span>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => handleStartEdit(ex)}>
                    <Edit2 className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(ex.id)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </>
            )}
          </div>
        ))}
        {exercises.length === 0 && (
            <div className="text-muted-foreground text-sm">Нет упражнений</div>
        )}
      </div>
    </div>
  );
}
