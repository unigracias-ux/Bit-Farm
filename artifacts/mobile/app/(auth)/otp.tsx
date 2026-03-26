import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Alert,
  Animated,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { verifyOtp } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";

export default function OtpScreen() {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [shake, setShake] = useState(false);
  const refs = useRef<(TextInput | null)[]>([]);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timer = setInterval(() => setCountdown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, []);

  // Pre-fill OTP in dev mode
  useEffect(() => {
    (async () => {
      const devOtp = await AsyncStorage.getItem("devOtp");
      if (devOtp && process.env.NODE_ENV === "development") {
        const arr = devOtp.split("");
        setDigits(arr);
      }
    })();
  }, []);

  const triggerShake = () => {
    setShake(true);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start(() => setShake(false));
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };

  const handleDigitChange = (text: string, index: number) => {
    const newDigits = [...digits];
    newDigits[index] = text.slice(-1);
    setDigits(newDigits);

    if (text && index < 5) {
      refs.current[index + 1]?.focus();
    }

    // Auto-submit when all filled
    if (text && index === 5 && newDigits.every((d) => d !== "")) {
      handleVerify(newDigits.join(""));
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === "Backspace" && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async (code?: string) => {
    const otp = code || digits.join("");
    if (otp.length !== 6) return;

    setLoading(true);
    try {
      const phone = await AsyncStorage.getItem("pendingPhone");
      const isNewUser = await AsyncStorage.getItem("isNewUser");

      if (!phone) throw new Error("Phone not found");

      const res = await verifyOtp({ phone, code: otp });

      if (res.isNewUser || isNewUser === "true") {
        await AsyncStorage.setItem("pendingToken", res.accessToken);
        await AsyncStorage.setItem("pendingUserId", res.userId || "");
        router.push("/(auth)/profile-setup");
      } else {
        await login(res.accessToken, res.userId || "");
        router.replace("/(tabs)");
      }

      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      triggerShake();
      setDigits(["", "", "", "", "", ""]);
      refs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20), paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}>
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <Feather name="arrow-left" size={22} color="#ffffff" />
      </Pressable>

      <View style={styles.header}>
        <LinearGradient colors={["#f0a500", "#ff6b35"]} style={styles.iconBadge}>
          <Feather name="lock" size={28} color="#0a0a1a" />
        </LinearGradient>
        <Text style={styles.title}>Enter code</Text>
        <Text style={styles.subtitle}>We sent a 6-digit code to your phone</Text>
      </View>

      <Animated.View style={[styles.otpRow, { transform: [{ translateX: shakeAnim }] }]}>
        {digits.map((digit, i) => (
          <TextInput
            key={i}
            ref={(r) => { refs.current[i] = r; }}
            style={[
              styles.otpBox,
              digit !== "" && styles.otpBoxFilled,
              shake && styles.otpBoxError,
            ]}
            value={digit}
            onChangeText={(t) => handleDigitChange(t, i)}
            onKeyPress={(e) => handleKeyPress(e, i)}
            keyboardType="number-pad"
            maxLength={1}
            selectTextOnFocus
            textAlign="center"
          />
        ))}
      </Animated.View>

      <Pressable
        onPress={() => handleVerify()}
        disabled={loading || digits.some((d) => d === "")}
        style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.9 : 1 }]}
      >
        <LinearGradient colors={["#f0a500", "#ff6b35"]} style={styles.btnGradient}>
          {loading ? <ActivityIndicator color="#0a0a1a" /> : <Text style={styles.btnText}>Verify</Text>}
        </LinearGradient>
      </Pressable>

      <View style={styles.resendRow}>
        {countdown > 0 ? (
          <Text style={styles.countdown}>Resend in {countdown}s</Text>
        ) : (
          <Pressable onPress={() => setCountdown(60)}>
            <Text style={styles.resend}>Resend code</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a", paddingHorizontal: 24 },
  backBtn: { marginBottom: 24, width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  header: { alignItems: "center", gap: 12, marginBottom: 40 },
  iconBadge: { width: 72, height: 72, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 28, fontFamily: "Inter_700Bold", color: "#ffffff" },
  subtitle: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", textAlign: "center" },
  otpRow: { flexDirection: "row", gap: 10, justifyContent: "center", marginBottom: 32 },
  otpBox: { width: 48, height: 60, borderRadius: 12, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.15)", backgroundColor: "#111225", color: "#ffffff", fontSize: 24, fontFamily: "Inter_700Bold", textAlign: "center" },
  otpBoxFilled: { borderColor: "#f0a500" },
  otpBoxError: { borderColor: "#f44336" },
  btn: { borderRadius: 16, overflow: "hidden", marginBottom: 20 },
  btnGradient: { paddingVertical: 18, alignItems: "center" },
  btnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  resendRow: { alignItems: "center" },
  countdown: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  resend: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#f0a500" },
});
