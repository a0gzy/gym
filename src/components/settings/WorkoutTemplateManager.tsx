"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { saveTemplate, deleteTemplate, addExercise } from "@/lib/db";
import { Exercise, WorkoutTemplate, TemplateExerciseConfig } from "@/types/db";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Plus, Trash2, Edit2, X, GripVertical } from "lucide-react";

import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  MouseSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface WorkoutTemplateManagerProps {
  templates: WorkoutTemplate[];
  exercises: Exercise[];
  onUpdate: () => void;
}

// Sortable Item Component
function SortableExerciseItem({ 
  id, 
  config, 
  exerciseName, 
  onRemove, 
  onUpdateSets 
}: { 
  id: string; 
  config: TemplateExerciseConfig; 
  exerciseName: string;
  onRemove: (id: string) => void;
  onUpdateSets: (id: string, sets: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className="flex items-center gap-2 p-2 bg-card border rounded mb-2"
    >
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing text-muted-foreground p-2 -m-2 select-none"
        style={{ touchAction: 'none' }}
      >
        <GripVertical className="w-5 h-5" />
      </div>
      
      <div className="flex-1 font-medium truncate">
        {exerciseName}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground hidden sm:inline">Подходов:</span>
        <Input 
          type="number" 
          className="h-8 w-16 text-center" 
          value={config.targetSets || ""}
          onChange={(e) => {
            const val = e.target.value === "" ? 0 : parseInt(e.target.value);
            onUpdateSets(id, isNaN(val) ? 0 : val);
          }}
          onClick={(e) => e.stopPropagation()}
        />
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={() => onRemove(id)}
          className="text-destructive hover:text-destructive/90"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

export default function WorkoutTemplateManager({ templates, exercises, onUpdate }: WorkoutTemplateManagerProps) {
  const { user } = useAuth();
  
  // Editing state
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  // Stores ordered list of exercises
  const [editExercises, setEditExercises] = useState<TemplateExerciseConfig[]>([]);
  
  // New Exercise Creation State
  const [isCreatingExercise, setIsCreatingExercise] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState("");
  
  // Filter for adding exercises
  const [searchQuery, setSearchQuery] = useState("");

  // Exercise Renaming State
  // const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  // const [editingExerciseName, setEditingExerciseName] = useState("");

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleEdit = (template?: WorkoutTemplate) => {
    if (template) {
      setEditId(template.id);
      setEditName(template.name);
      if (template.exercises) {
        setEditExercises(template.exercises);
      } else if (template.exerciseIds) {
        setEditExercises(template.exerciseIds.map(id => ({ exerciseId: id, targetSets: 2 })));
      } else {
        setEditExercises([]);
      }
    } else {
      setEditId(null);
      setEditName("");
      setEditExercises([]);
    }
    setIsEditing(true);
    setSearchQuery("");
  };

  const handleSave = async () => {
    if (!user || !editName.trim()) return;
    
    await saveTemplate(user.uid, {
      id: editId || undefined,
      name: editName,
      exerciseIds: editExercises.map(e => e.exerciseId), // Backward compatibility
      exercises: editExercises
    });

    setIsEditing(false);
    onUpdate(); 
  };

  const handleDelete = async (id: string) => {
    if (!user || !confirm("Удалить этот шаблон?")) return;
    await deleteTemplate(user.uid, id);
    onUpdate();
  };

  const handleAddExercise = (id: string) => {
    // Check if already exists
    if (editExercises.some(e => e.exerciseId === id)) return;
    setEditExercises([...editExercises, { exerciseId: id, targetSets: 2 }]);
  };

  const handleRemoveExercise = (id: string) => {
    setEditExercises(editExercises.filter(e => e.exerciseId !== id));
  };

  const updateTargetSets = (id: string, sets: number) => {
    setEditExercises(editExercises.map(e => 
      e.exerciseId === id ? { ...e, targetSets: sets } : e
    ));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setEditExercises((items) => {
        const oldIndex = items.findIndex((item) => item.exerciseId === active.id);
        const newIndex = items.findIndex((item) => item.exerciseId === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleCreateExerciseInTemplate = async () => {
    if (!user || !newExerciseName.trim()) return;
    
    const newEx = await addExercise(user.uid, {
      name: newExerciseName,
      defaultSets: 2
    });
    
    // Refresh parent data
    await onUpdate();
    
    // Add to current selection immediately
    setEditExercises(prev => [...prev, { exerciseId: newEx.id, targetSets: 2 }]);
    setNewExerciseName("");
    setIsCreatingExercise(false);
  };

  // Filter exercises that are NOT already selected
  const availableExercises = exercises
    .filter(ex => !editExercises.some(e => e.exerciseId === ex.id))
    .filter(ex => ex.name.toLowerCase().includes(searchQuery.toLowerCase()));

  if (isEditing) {
    return (
      <div className="space-y-4 border p-4 rounded-lg bg-card">
        <div className="flex justify-between items-center">
          <h3 className="font-semibold">{editId ? "Редактировать" : "Новый шаблон"}</h3>
          <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}><X className="w-4 h-4" /></Button>
        </div>
        
        <div className="space-y-2">
          <label className="text-sm font-medium">Название шаблона</label>
          <Input 
            value={editName} 
            onChange={e => setEditName(e.target.value)} 
            placeholder="Например: День ног"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Выбранные упражнения (перетащите для сортировки)</label>
          
          <DndContext 
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext 
              items={editExercises.map(e => e.exerciseId)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1">
                {editExercises.length === 0 && (
                  <div className="text-sm text-muted-foreground p-4 text-center border border-dashed rounded">
                    Список пуст. Добавьте упражнения ниже.
                  </div>
                )}
                {editExercises.map((config) => {
                  const exDef = exercises.find(e => e.id === config.exerciseId);
                  if (!exDef) return null;
                  return (
                    <SortableExerciseItem
                      key={config.exerciseId}
                      id={config.exerciseId}
                      config={config}
                      exerciseName={exDef.name}
                      onRemove={handleRemoveExercise}
                      onUpdateSets={updateTargetSets}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        <div className="space-y-2 pt-4 border-t">
           <div className="flex justify-between items-center">
             <label className="text-sm font-medium">Добавить упражнение</label>
             <Button variant="outline" size="sm" onClick={() => setIsCreatingExercise(!isCreatingExercise)}>
                {isCreatingExercise ? "Отмена" : "Создать новое"}
             </Button>
           </div>

           {isCreatingExercise && (
             <div className="flex gap-2 p-2 border rounded bg-secondary/20 mb-2">
               <Input 
                 value={newExerciseName}
                 onChange={e => setNewExerciseName(e.target.value)}
                 placeholder="Название нового упражнения"
                 autoFocus
               />
               <Button onClick={handleCreateExerciseInTemplate} size="sm">ОК</Button>
             </div>
           )}

           <Input 
             placeholder="Поиск упражнений..." 
             value={searchQuery}
             onChange={e => setSearchQuery(e.target.value)}
             className="mb-2"
           />

           <div className="max-h-48 overflow-y-auto space-y-1 border rounded p-2">
             {availableExercises.map(ex => (
                <div 
                  key={ex.id}
                  className="p-2 rounded hover:bg-accent cursor-pointer flex justify-between items-center"
                  onClick={() => handleAddExercise(ex.id)}
                >
                  <span>{ex.name}</span>
                  <Plus className="w-4 h-4 text-muted-foreground" />
                </div>
             ))}
             {availableExercises.length === 0 && (
               <div className="text-sm text-muted-foreground p-2">
                 {searchQuery ? "Ничего не найдено" : "Все упражнения добавлены"}
               </div>
             )}
           </div>
        </div>

        <div className="flex gap-2 pt-2">
          <Button onClick={handleSave} className="flex-1">Сохранить шаблон</Button>
          <Button variant="outline" onClick={() => setIsEditing(false)}>Отмена</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Шаблоны</h3>
        <Button size="sm" onClick={() => handleEdit()}><Plus className="w-4 h-4 mr-1" /> Создать</Button>
      </div>

      <div className="space-y-2">
        {templates.length === 0 ? (
          <div className="text-muted-foreground text-sm">Нет шаблонов. Создайте первый!</div>
        ) : (
          templates.map(tmpl => (
            <div key={tmpl.id} className="flex items-center justify-between p-3 bg-card border rounded-lg">
              <div>
                <div className="font-medium">{tmpl.name}</div>
                <div className="text-xs text-muted-foreground">
                    {tmpl.exercises?.length || tmpl.exerciseIds?.length || 0} упражнений
                </div>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => handleEdit(tmpl)}>
                  <Edit2 className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(tmpl.id)}>
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
