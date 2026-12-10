import "react-native-url-polyfill/auto";
import "./global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Quicksand_400Regular,
  Quicksand_500Medium,
  Quicksand_600SemiBold,
  Quicksand_700Bold,
  useFonts,
} from "@expo-google-fonts/quicksand";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { BottomNav } from "./src/components/BottomNav";
import { useAuthSession } from "./src/hooks/useAuthSession";
import { AuthScreen } from "./src/screens/AuthScreen";
import { CheckInScreen } from "./src/screens/CheckInScreen";
import { ChatScreen } from "./src/screens/ChatScreen";
import { DashboardScreen } from "./src/screens/DashboardScreen";
import { GoalsScreen } from "./src/screens/GoalsScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { ProfileSetupScreen } from "./src/screens/ProfileSetupScreen";
import { useBondStore } from "./src/store/useBondStore";
import { colors, font } from "./src/theme";
import { AppScreen } from "./src/types";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

function AppShell() {
  const [fontsLoaded, fontError] = useFonts({
    Quicksand_400Regular,
    Quicksand_500Medium,
    Quicksand_600SemiBold,
    Quicksand_700Bold,
  });
  const screen = useBondStore((state) => state.screen);
  const setScreen = useBondStore((state) => state.setScreen);
  const resetDemo = useBondStore((state) => state.resetDemo);
  const auth = useAuthSession();
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    if (fontError) {
      console.warn("Quicksand could not be loaded; using the platform font.", fontError);
    }
  }, [fontError]);

  if (!fontsLoaded && !fontError) {
    return (
      <View className="flex-1 items-center justify-center bg-bond-canvas">
        <ActivityIndicator color={colors.pink} />
      </View>
    );
  }

  if (auth.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-bond-canvas">
        <ActivityIndicator color={colors.pink} />
      </View>
    );
  }

  if (auth.session && !demoMode) {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
        <StatusBar style="dark" />
        <ProfileSetupScreen
          session={auth.session}
          sessionError={auth.error}
          clearSessionError={auth.clearError}
        />
      </SafeAreaView>
    );
  }

  if (!demoMode) {
    return (
      <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
        <StatusBar style="dark" />
        <AuthScreen
          sessionError={auth.error}
          clearSessionError={auth.clearError}
          onContinueDemo={() => {
            resetDemo();
            setDemoMode(true);
          }}
        />
      </SafeAreaView>
    );
  }

  const onboarding = screen === "welcome" || screen === "quiz" || screen === "invite";
  const mainScreen = screen === "checkin" ? "checkin" : screen;
  const renderScreen = () => {
    if (onboarding) return <OnboardingScreen />;
    if (screen === "goals") return <GoalsScreen />;
    if (screen === "dashboard") return <DashboardScreen onNavigate={setScreen} />;
    if (screen === "checkin") return <CheckInScreen />;
    return <ChatScreen />;
  };

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>{renderScreen()}</View>
      {!onboarding && (
        <BottomNav
          screen={mainScreen as AppScreen}
          onNavigate={(target) => setScreen(target)}
        />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppShell />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

