import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  AppScreen,
  BondMessage,
  CheckInAnswers,
  Couple,
  DuoGoal,
  LoveLanguage,
  Streak,
  UserProfile,
  WeeklyCheckIn,
} from "../types";
import { mockIds } from "../services/mockApi";

interface BondState {
  screen: AppScreen;
  profile: UserProfile | null;
  partnerProfile: UserProfile | null;
  couple: Couple | null;
  messages: BondMessage[];
  goals: DuoGoal[];
  streak: Streak;
  xp: number;
  checkIn: WeeklyCheckIn | null;
  setScreen: (screen: AppScreen) => void;
  createProfile: (name: string, email: string) => void;
  setLoveLanguages: (
    primary: LoveLanguage,
    secondary: LoveLanguage,
  ) => void;
  acceptInvitation: (partnerName: string, partnerEmail: string) => void;
  addMessage: (message: BondMessage) => void;
  updateMessage: (messageId: string, message: BondMessage) => void;
  toggleReaction: (messageId: string) => void;
  addGoal: (goal: DuoGoal) => void;
  updateGoal: (goalId: string, updates: Partial<DuoGoal>) => void;
  awardXp: (amount: number) => void;
  recordActivity: () => void;
  completeCheckIn: (yourAnswers: CheckInAnswers) => void;
  resetDemo: () => void;
}

const initialStreak: Streak = {
  id: "streak-demo",
  couple_id: mockIds.couple,
  current_streak: 12,
  best_streak: 21,
  last_activity: new Date().toISOString(),
};

const initialGoals: DuoGoal[] = [
  {
    id: "goal-date-night",
    couple_id: mockIds.couple,
    title: "Make time for date night",
    description: "One phone-free date every week",
    progress: 65,
    status: "Active",
    target_date: "2026-12-20",
    created_at: new Date().toISOString(),
  },
  {
    id: "goal-savings",
    couple_id: mockIds.couple,
    title: "Our weekend-away fund",
    description: "Save together for a little escape",
    progress: 40,
    status: "Active",
    target_date: "2027-02-01",
    created_at: new Date().toISOString(),
  },
  {
    id: "goal-cook",
    couple_id: mockIds.couple,
    title: "Cook a new recipe together",
    description: "A new recipe, made as a team",
    progress: 100,
    status: "Completed",
    target_date: "2026-11-20",
    created_at: new Date().toISOString(),
  },
];

const freshState = () => ({
  screen: "welcome" as AppScreen,
  profile: null,
  partnerProfile: null,
  couple: null,
  messages: [],
  goals: initialGoals,
  streak: initialStreak,
  xp: 265,
  checkIn: null,
});

export const useBondStore = create<BondState>()(
  persist(
    (set, get) => ({
      ...freshState(),
      setScreen: (screen) => set({ screen }),
      createProfile: (name, email) =>
        set({
          profile: {
            id: mockIds.user,
            email,
            name,
            avatar_url: null,
            love_language: null,
            secondary_love_language: null,
            relationship_status: "dating",
            created_at: new Date().toISOString(),
          },
          screen: "quiz",
        }),
      setLoveLanguages: (primary, secondary) =>
        set((state) => ({
          profile: state.profile
            ? {
                ...state.profile,
                love_language: primary,
                secondary_love_language: secondary,
              }
            : null,
          screen: "invite",
        })),
      acceptInvitation: (partnerName, partnerEmail) => {
        const { profile } = get();
        if (!profile) return;
        const partnerId = `partner-${partnerEmail.toLowerCase()}`;
        set({
          couple: {
            id: mockIds.couple,
            partner_a: profile.id,
            partner_b: partnerId,
            created_at: new Date().toISOString(),
          },
          partnerProfile: {
            id: partnerId,
            email: partnerEmail.trim(),
            name: partnerName.trim(),
            avatar_url: null,
            love_language: null,
            secondary_love_language: null,
            relationship_status: "dating",
            created_at: new Date().toISOString(),
          },
          screen: "chat",
        });
      },
      addMessage: (message) =>
        set((state) => ({
          messages: [...state.messages, message],
          streak: { ...state.streak, last_activity: message.created_at },
        })),
      updateMessage: (messageId, message) =>
        set((state) => ({
          messages: state.messages.map((item) =>
            item.id === messageId ? message : item,
          ),
        })),
      toggleReaction: (messageId) =>
        set((state) => ({
          messages: state.messages.map((item) =>
            item.id === messageId
              ? { ...item, reaction: item.reaction ? null : "heart" }
              : item,
          ),
        })),
      addGoal: (goal) => set((state) => ({ goals: [goal, ...state.goals] })),
      updateGoal: (goalId, updates) =>
        set((state) => ({
          goals: state.goals.map((goal) =>
            goal.id === goalId ? { ...goal, ...updates } : goal,
          ),
        })),
      awardXp: (amount) => set((state) => ({ xp: state.xp + amount })),
      recordActivity: () =>
        set((state) => ({
          streak: { ...state.streak, last_activity: new Date().toISOString() },
        })),
      completeCheckIn: (yourAnswers) => {
        const partnerAnswers: CheckInAnswers = {
          connection: 4,
          wentWell: "Our little walks and checking in during busy days.",
          improve: "Let's protect one evening this week just for us.",
        };
        set({
          checkIn: {
            yourAnswers,
            partnerAnswers,
            completed_at: new Date().toISOString(),
          },
        });
      },
      resetDemo: () => set(freshState()),
    }),
    {
      name: "bond-prototype-v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        screen: state.screen,
        profile: state.profile,
        partnerProfile: state.partnerProfile,
        couple: state.couple,
        messages: state.messages,
        goals: state.goals,
        streak: state.streak,
        xp: state.xp,
        checkIn: state.checkIn,
      }),
    },
  ),
);
