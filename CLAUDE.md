# Gym Tracker

Mobile-first веб-приложение для трекинга тренировок в зале. Next.js 16 (App Router) + React 19 + Firebase (Firestore + Auth) + Tailwind 4.

## Запуск

```bash
npm run dev      # http://localhost:3000
npm run build
npm run lint
```

## Архитектура

- **Next.js App Router**, все основные страницы — client components (`"use client"`).
- **Firebase**: auth (`src/contexts/AuthContext.tsx`), Firestore (`src/lib/fire_config.ts`, `src/lib/db.ts`).
- **UI**: Tailwind + локальные обёртки `src/components/ui/{Button,Input}.tsx` (shadcn-style), иконки `lucide-react`.
- **DnD**: `@dnd-kit/*` — сортировка упражнений в редакторе шаблонов.
- **Календарь**: `react-day-picker`, `date-fns` (locale: ru).
- **Графики**: `recharts`, `react-activity-calendar`.

## Структура

```
src/
  app/
    page.tsx              # Главная: лог тренировки на дату
    feed/                 # Лента активности
    community/            # Рейтинг пользователей
    profile/[userId]/     # Профиль и аналитика
    settings/             # Профиль, расписание, шаблоны, упражнения
    admin/                # Админ-панель (захардкоженный email в AuthContext)
    login/
    layout.tsx
  components/
    BottomNav.tsx         # Нижняя навигация
    logger/ExerciseLogger.tsx       # Карточка упражнения с подходами
    settings/
      ProfileSettings.tsx
      WeeklyPlanner.tsx             # Расписание на неделю
      WorkoutTemplateManager.tsx    # CRUD шаблонов + DnD сортировка
      ExerciseManager.tsx           # CRUD упражнений
    analytics/            # Графики и хитмапа
    ui/                   # Button, Input
  contexts/AuthContext.tsx
  lib/
    db.ts                 # Все Firestore-операции
    fire_config.ts        # Инициализация Firebase
    constants.ts          # STANDARD_EXERCISES (системные)
    utils.ts              # cn()
  types/db.ts             # Все доменные типы
```

## Модель данных (Firestore)

- `users/{uid}` — профиль (`UserProfile`).
- `users/{uid}/exercises/{id}` — упражнения пользователя; системные приходят из коллекции `system_exercises`. Удаление системного = soft delete (`isDisabled: true`).
- `users/{uid}/templates/{id}` — шаблоны тренировок (`WorkoutTemplate.exercises: TemplateExerciseConfig[]`; `exerciseIds` оставлен для обратной совместимости).
- `users/{uid}/workouts/{id}` — сессии тренировок (`WorkoutSession`).
- `users/{uid}/latestLogs/{exerciseId}` — последний лог по упражнению (для предзаполнения).
- `users/{uid}/settings/schedule` — недельное расписание.
- `users/{uid}/settings/exerciseNotes` — постоянные заметки юзера к упражнениям. Документ: `{ notes: { [exerciseId]: string } }`. Источник истины для заметок — переживает смену шаблона/дня/тренировки. В `WorkoutSession.exercises[].notes` пишется снимок на момент сейва (для истории).
- `public_stats/{uid}` — публичная статистика (для рейтинга).
- `activity_feed/{auto}` — лента активности; при апдейте тренировки запись обновляется по `workoutId` (см. `addActivityFeedItem`). У записей хранится `exercises[].setsDetail: WorkoutSet[]` для разворачивания подходов в ленте (денормализация — чужие `users/{uid}/workouts/...` правилами не отдаются).
- `system_exercises/{id}` — глобальные упражнения, ред. через админку.

## Ключевые потоки

- **Главная (`src/app/page.tsx`)**: на загрузке проверяет существующую тренировку на выбранную дату; если есть — режим редактирования (`editingWorkoutId`), иначе подгружает шаблон по расписанию. Подходы предзаполняются из `latestLogs`. Завершение → `saveWorkout` (батч: workout + latestLogs + public_stats) + `addActivityFeedItem`.
- **Редактор шаблонов**: `@dnd-kit/sortable` с `PointerSensor` для drag-n-drop.
- **Админ**: проверка по email в `AuthContext.tsx` (`isAdmin`).

## Конвенции

- Язык UI — русский.
- Пути через `@/*` (см. `tsconfig.json`).
- Все обращения к БД — через функции в `src/lib/db.ts`, не дёргать Firestore напрямую из компонентов.
- Mobile-first: layout рассчитан на узкий экран, `BottomNav` фиксирован снизу.
