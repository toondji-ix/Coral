import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Linking from "expo-linking";
import { Session } from "@supabase/supabase-js";
import { handleAuthCallback, isAuthCallbackUrl } from "../services/auth";
import { supabase } from "../services/supabaseClient";

interface AuthSessionState {
  session: Session | null;
  isLoading: boolean;
  error: string | null;
  clearError: () => void;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unable to restore your session.";
}

export function useAuthSession(): AuthSessionState {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let active = true;
    const client = supabase;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setIsLoading(false);
      if (nextSession) setError(null);
    });

    const consumeCallback = async (url: string) => {
      if (!isAuthCallbackUrl(url)) return;
      try {
        await handleAuthCallback(url);
        if (active) setError(null);
      } catch (callbackError) {
        if (active) setError(errorMessage(callbackError));
      }
    };

    const linkSubscription = Linking.addEventListener("url", ({ url }) => {
      void consumeCallback(url);
    });

    const refreshSubscription =
      Platform.OS === "web"
        ? null
        : AppState.addEventListener("change", (state) => {
            const refresh =
              state === "active"
                ? client.auth.startAutoRefresh()
                : client.auth.stopAutoRefresh();
            void refresh.catch((refreshError: unknown) => {
              if (active) setError(errorMessage(refreshError));
            });
          });

    if (Platform.OS !== "web" && AppState.currentState === "active") {
      void client.auth.startAutoRefresh().catch((refreshError: unknown) => {
        if (active) setError(errorMessage(refreshError));
      });
    }

    void (async () => {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) await consumeCallback(initialUrl);
        if (Platform.OS === "web" && window.location.href) {
          await consumeCallback(window.location.href);
        }
        const { data, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        if (active) {
          setSession(data.session);
          setIsLoading(false);
        }
      } catch (sessionError) {
        if (active) {
          setError(errorMessage(sessionError));
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      subscription.unsubscribe();
      linkSubscription.remove();
      if (refreshSubscription) refreshSubscription.remove();
      if (Platform.OS !== "web") {
        void client.auth.stopAutoRefresh();
      }
    };
  }, []);

  return {
    session,
    isLoading,
    error,
    clearError: () => setError(null),
  };
}
