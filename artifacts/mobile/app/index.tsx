import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Platform,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";

import { useAuth } from "@/context/AuthContext";

const C = {
  bg: "#0a0a1a",
  gold: "#f0a500",
  orange: "#ff6b35",
  textMuted: "rgba(255,255,255,0.5)",
  border: "rgba(255,255,255,0.1)",
};

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { token, isLoading } = useAuth();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    if (!isLoading && token) {
      router.replace("/(tabs)");
      return;
    }

    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, tension: 50, friction: 8, useNativeDriver: true }),
      ]),
    ]).start();
  }, [isLoading, token]);

  if (isLoading) {
    return <View style={styles.container} />;
  }

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 16);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 24);

  return (
    <View style={styles.container}>
      <LinearGradient colors={["#0a0a1a", "#0d0d2e", "#0a0a1a"]} style={StyleSheet.absoluteFill} />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: topPad, paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Animated.View style={[styles.hero, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          {/* Logo */}
          <LinearGradient colors={[C.gold, C.orange]} style={styles.logo} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <Feather name="cpu" size={52} color="#0a0a1a" />
          </LinearGradient>

          <Text style={styles.title}>BitFarm</Text>
          <Text style={styles.subtitle}>DIGITAL MINING REWARDS</Text>
          <Text style={styles.tagline}>Mine. Earn. Win.</Text>

          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>10K+</Text>
              <Text style={styles.statLabel}>Miners</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>KES 2M+</Text>
              <Text style={styles.statLabel}>Paid Out</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>20%</Text>
              <Text style={styles.statLabel}>Weekly</Text>
            </View>
          </View>

          {/* Features */}
          <View style={styles.features}>
            {[
              { icon: "cpu" as const, text: "Virtual mining machines with real payouts" },
              { icon: "users" as const, text: "Earn 8% commission on every referral" },
              { icon: "loader" as const, text: "Daily spin wheel with cash prizes" },
            ].map((f, i) => (
              <View key={i} style={styles.featureRow}>
                <View style={styles.featureIcon}>
                  <Feather name={f.icon} size={15} color={C.gold} />
                </View>
                <Text style={styles.featureText}>{f.text}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        {/* Buttons */}
        <Animated.View style={[styles.buttons, { opacity: fadeAnim }]}>
          <Pressable
            onPress={() => router.push("/(auth)/register")}
            style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
          >
            <LinearGradient colors={[C.gold, C.orange]} style={styles.primaryBtn} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={styles.primaryBtnText}>Get Started</Text>
              <Feather name="arrow-right" size={18} color="#0a0a1a" />
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => router.push("/(auth)/login")}
            style={({ pressed }) => [styles.secondaryBtn, { opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={styles.secondaryBtnText}>I already have an account</Text>
          </Pressable>

          <Text style={styles.terms}>By continuing you agree to our Terms of Service</Text>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a" },
  scroll: { flexGrow: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  hero: { alignItems: "center", gap: 10 },
  logo: { width: 88, height: 88, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  title: { fontSize: 44, fontFamily: "Inter_700Bold", color: "#f0a500", letterSpacing: -1 },
  subtitle: { fontSize: 12, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.4)", letterSpacing: 3 },
  tagline: { fontSize: 20, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginTop: 4, letterSpacing: 1 },
  statsRow: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(255,255,255,0.05)", borderRadius: 16, padding: 16, marginTop: 16, width: "100%", gap: 8 },
  statItem: { alignItems: "center", flex: 1 },
  statValue: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#f0a500" },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)", marginTop: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: "rgba(255,255,255,0.1)" },
  features: { width: "100%", backgroundColor: "rgba(255,255,255,0.03)", borderRadius: 14, padding: 16, gap: 12, marginTop: 8 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  featureIcon: { width: 30, height: 30, borderRadius: 8, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  featureText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.6)" },
  buttons: { gap: 12, paddingTop: 24 },
  primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 16, paddingVertical: 18, gap: 8 },
  primaryBtnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  secondaryBtn: { borderWidth: 1.5, borderColor: "rgba(240,165,0,0.35)", borderRadius: 16, paddingVertical: 17, alignItems: "center" },
  secondaryBtnText: { fontSize: 15, fontFamily: "Inter_500Medium", color: "#f0a500" },
  terms: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.25)", textAlign: "center" },
});
