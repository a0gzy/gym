"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getActivityFeed, deleteActivityFeedItem, getPublicStats, deletePublicStat, updatePublicStat } from "@/lib/db";
import { ActivityFeedItem, PublicStat } from "@/types/db";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Loader2, Trash2, RefreshCw, Save } from "lucide-react";
import { useRouter } from "next/navigation";

export default function AdminPage() {
  const { user, isAdmin } = useAuth();
  const router = useRouter();
  const [feed, setFeed] = useState<ActivityFeedItem[]>([]);
  const [stats, setStats] = useState<PublicStat[]>([]);
  const [loading, setLoading] = useState(true);
  // const [isAdmin, setIsAdmin] = useState(false);
  const [activeTab, setActiveTab] = useState<"feed" | "ratings">("feed");
  const [editStatId, setEditStatId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Partial<PublicStat>>({});

  useEffect(() => {
    if (user) {
      // if (user.email === 'anisimovv.serj@gmail.com') {
      //   setIsAdmin(true);
      //   loadData();
      // } 
      if (isAdmin) {
        loadData();
      } else {
        router.push("/");
      }
    } else if (!loading) {
       // Wait for auth to load
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, router]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [feedData, statsData] = await Promise.all([
          getActivityFeed(100),
          getPublicStats()
      ]);
      setFeed(feedData);
      setStats(statsData);
    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteFeedItem = async (id: string) => {
    if (confirm("Удалить эту запись из ленты?")) {
        await deleteActivityFeedItem(id);
        setFeed(prev => prev.filter(item => item.id !== id));
    }
  };

  const handleDeleteStat = async (userId: string) => {
      if (confirm("Удалить этот рейтинг (PublicStat)? Это не удалит аккаунт пользователя, только статистику в таблице.")) {
          await deletePublicStat(userId);
          setStats(prev => prev.filter(s => s.userId !== userId));
      }
  };

  const startEditStat = (stat: PublicStat) => {
      setEditStatId(stat.userId);
      setEditValues({
          displayName: stat.displayName,
          totalVolume: stat.totalVolume,
          totalWorkouts: stat.totalWorkouts,
          maxWeight: stat.maxWeight,
          maxWeightExercise: stat.maxWeightExercise
      });
  };

  const cancelEdit = () => {
      setEditStatId(null);
      setEditValues({});
  };

  const saveStat = async (userId: string) => {
      await updatePublicStat(userId, editValues);
      setStats(prev => prev.map(s => s.userId === userId ? { ...s, ...editValues } : s));
      setEditStatId(null);
  };

  if (!user) return <div className="p-8 text-center">Checking auth...</div>;
  if (!isAdmin) return <div className="p-8 text-center text-destructive">Access Denied</div>;
  if (loading) return <div className="p-8 flex justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="container max-w-md mx-auto p-4 space-y-6 pb-20">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-destructive">Admin Panel</h1>
        <Button size="sm" variant="outline" onClick={loadData}><RefreshCw className="w-4 h-4" /></Button>
      </div>
      <p className="text-sm text-muted-foreground">Logged in as: {user.email}</p>

      <div className="flex gap-2 border-b pb-2">
          <Button 
            variant={activeTab === "feed" ? "default" : "ghost"} 
            onClick={() => setActiveTab("feed")}
            size="sm"
          >
              Activity Feed
          </Button>
          <Button 
            variant={activeTab === "ratings" ? "default" : "ghost"} 
            onClick={() => setActiveTab("ratings")}
            size="sm"
          >
              Ratings (Public Stats)
          </Button>
      </div>

      {activeTab === "feed" && (
        <div className="space-y-4">
            {feed.map((item) => (
                <div 
                key={item.id} 
                className="bg-card border rounded-xl p-4 shadow-sm flex flex-col gap-2 relative"
                >
                <div className="flex justify-between items-start">
                    <div>
                        <div className="font-semibold text-sm">
                            {item.nickname} <span className="text-xs text-muted-foreground">({item.userId})</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                            {formatDistanceToNow(item.timestamp, { addSuffix: true, locale: ru })}
                        </div>
                        <div className="text-xs">
                            {item.templateName} | {item.totalVolume} kg
                        </div>
                    </div>
                    <Button 
                        variant="destructive" 
                        size="sm" 
                        onClick={() => handleDeleteFeedItem(item.id)}
                    >
                        <Trash2 className="w-4 h-4" />
                    </Button>
                </div>
                {item.exercises && (
                    <div className="text-xs text-muted-foreground mt-2 bg-secondary/10 p-2 rounded">
                        {item.exercises.map((e, i) => (
                            <div key={i}>{e.name}: {e.sets} sets (Best: {e.bestSet})</div>
                        ))}
                    </div>
                )}
                </div>
            ))}
        </div>
      )}

      {activeTab === "ratings" && (
          <div className="space-y-4">
              {stats.map((stat) => (
                  <div key={stat.userId} className="bg-card border rounded-xl p-4 shadow-sm flex flex-col gap-2">
                      {editStatId === stat.userId ? (
                          <div className="space-y-2">
                              <div className="text-xs text-muted-foreground">User ID: {stat.userId}</div>
                              <Input 
                                placeholder="Display Name" 
                                value={editValues.displayName || ""} 
                                onChange={e => setEditValues({...editValues, displayName: e.target.value})}
                              />
                              <div className="flex gap-2">
                                  <div className="flex-1">
                                    <label className="text-xs">Vol</label>
                                    <Input 
                                        type="number"
                                        value={editValues.totalVolume} 
                                        onChange={e => setEditValues({...editValues, totalVolume: Number(e.target.value)})}
                                    />
                                  </div>
                                  <div className="flex-1">
                                    <label className="text-xs">Workouts</label>
                                    <Input 
                                        type="number"
                                        value={editValues.totalWorkouts} 
                                        onChange={e => setEditValues({...editValues, totalWorkouts: Number(e.target.value)})}
                                    />
                                  </div>
                              </div>
                              <div className="flex gap-2">
                                  <div className="flex-1">
                                    <label className="text-xs">Max Weight</label>
                                    <Input 
                                        type="number"
                                        value={editValues.maxWeight} 
                                        onChange={e => setEditValues({...editValues, maxWeight: Number(e.target.value)})}
                                    />
                                  </div>
                                  <div className="flex-1">
                                    <label className="text-xs">Max Exercise</label>
                                    <Input 
                                        value={editValues.maxWeightExercise || ""} 
                                        onChange={e => setEditValues({...editValues, maxWeightExercise: e.target.value})}
                                    />
                                  </div>
                              </div>
                              <div className="flex justify-end gap-2 mt-2">
                                  <Button variant="ghost" size="sm" onClick={cancelEdit}>Cancel</Button>
                                  <Button size="sm" onClick={() => saveStat(stat.userId)}><Save className="w-4 h-4 mr-1"/> Save</Button>
                              </div>
                          </div>
                      ) : (
                        <div className="flex justify-between items-start">
                            <div>
                                <div className="font-bold">{stat.displayName}</div>
                                <div className="text-xs text-muted-foreground">ID: {stat.userId}</div>
                                <div className="text-xs mt-1 grid grid-cols-2 gap-x-4">
                                    <span>Vol: {(stat.totalVolume/1000).toFixed(1)}t</span>
                                    <span>Workouts: {stat.totalWorkouts}</span>
                                    <span>Max: {stat.maxWeight || 0}kg</span>
                                    <span className="truncate w-24">{stat.maxWeightExercise}</span>
                                </div>
                            </div>
                            <div className="flex flex-col gap-1">
                                <Button variant="outline" size="sm" onClick={() => startEditStat(stat)}>Edit</Button>
                                <Button variant="destructive" size="sm" onClick={() => handleDeleteStat(stat.userId)}>
                                    <Trash2 className="w-4 h-4" />
                                </Button>
                            </div>
                        </div>
                      )}
                  </div>
              ))}
          </div>
      )}
    </div>
  );
}
