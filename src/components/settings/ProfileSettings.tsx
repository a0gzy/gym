"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getUserProfile, saveUserProfile } from "@/lib/db";
import { UserProfile } from "@/types/db";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export default function ProfileSettings() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Partial<UserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      if (!user) return;
      const data = await getUserProfile(user.uid);
      if (data) {
        setProfile(data);
      } else {
        setProfile({
          displayName: user.displayName || "",
          email: user.email || "",
        });
      }
      setLoading(false);
    };

    if (user) loadProfile();
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    await saveUserProfile(user.uid, profile);
    setSaving(false);
  };

  if (loading) return <div>Загрузка профиля...</div>;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Профиль</h3>
      <form onSubmit={handleSave} className="space-y-3">
        <div>
          <label className="text-sm font-medium">Никнейм</label>
          <Input 
            value={profile.displayName || ""} 
            onChange={e => setProfile({...profile, displayName: e.target.value})}
            placeholder="Ваше имя"
          />
        </div>
        <div>
          <label className="text-sm font-medium">Ссылка на фото (URL)</label>
          <Input 
            value={profile.photoURL || ""} 
            onChange={e => setProfile({...profile, photoURL: e.target.value})}
            placeholder="https://imgur.com/..."
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium">Вес (кг)</label>
            <Input 
              type="number" 
              value={profile.weight || ""} 
              onChange={e => setProfile({...profile, weight: parseFloat(e.target.value)})}
              placeholder="75"
            />
          </div>
          <div>
            <label className="text-sm font-medium">Рост (см)</label>
            <Input 
              type="number" 
              value={profile.height || ""} 
              onChange={e => setProfile({...profile, height: parseFloat(e.target.value)})}
              placeholder="180"
            />
          </div>
          <div>
            <label className="text-sm font-medium">% Жира</label>
            <Input 
              type="number" 
              value={profile.bodyFat || ""} 
              onChange={e => setProfile({...profile, bodyFat: parseFloat(e.target.value)})}
              placeholder="15"
            />
          </div>
          <div>
            <label className="text-sm font-medium">кг Мышц</label>
            <Input 
              type="number" 
              value={profile.muscleMass || ""} 
              onChange={e => setProfile({...profile, muscleMass: parseFloat(e.target.value)})}
              placeholder="40"
            />
          </div>
        </div>
        <Button type="submit" disabled={saving} className="w-full">
          {saving ? "Сохранение..." : "Сохранить"}
        </Button>
      </form>
    </div>
  );
}
