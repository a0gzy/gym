"use client";

import { useState, useEffect } from "react";
import { getActivityFeed } from "@/lib/db";
import { ActivityFeedItem } from "@/types/db";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function FeedPage() {
  const [feed, setFeed] = useState<ActivityFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadFeed();
  }, []);

  const loadFeed = async () => {
    try {
      const data = await getActivityFeed(50);
      setFeed(data);
    } catch (error) {
      console.error("Error loading feed:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadFeed();
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen pb-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20 p-4 max-w-md mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Лента активности</h1>
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={handleRefresh}
          disabled={refreshing}
        >
          <RefreshCw className={`w-5 h-5 ${refreshing ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="space-y-4">
        {feed.length === 0 ? (
          <div className="text-center text-muted-foreground py-10">
            Пока нет активности. Будьте первым!
          </div>
        ) : (
          feed.map((item) => (
            <div 
              key={item.id} 
              className="bg-card border rounded-xl p-4 shadow-sm flex flex-col gap-2"
            >
              <Link href={`/profile/${item.userId}`} className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center overflow-hidden shrink-0 border">
                  {item.photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.photoURL} alt={item.nickname} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-lg font-bold text-primary">
                      {item.nickname.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <div className="font-semibold text-sm">
                    {item.nickname}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDistanceToNow(item.timestamp, { addSuffix: true, locale: ru })}
                  </div>
                </div>
              </Link>
              
              <div className="text-sm pl-[52px]">
                выполнил тренировку <span className="font-medium text-primary">&quot;{item.templateName}&quot;</span>
                <br />
                с общим объемом <span className="font-medium">{item.totalVolume.toLocaleString()} кг</span>
                
                {item.exercises && item.exercises.length > 0 && (
                  <div className="mt-2 space-y-1 bg-secondary/20 rounded p-2">
                    {item.exercises.map((ex, idx) => (
                      <div key={idx} className="flex justify-between text-xs">
                        <span className="truncate max-w-[150px]">{ex.name}</span>
                        <span className="text-muted-foreground">
                            {ex.sets} подх. {ex.bestSet ? `(лучший: ${ex.bestSet})` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
