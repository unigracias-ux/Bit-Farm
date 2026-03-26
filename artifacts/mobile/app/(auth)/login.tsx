import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { sendOtp } from "@workspace/api-client-react";

const C = {
  bg: "#0a0a1a",
  card: "#111225",
  gold: "#f0a500",
  orange: "#ff6b35",
  text: "#ffffff",
  textMuted: "rgba(255,255,255,0.5)",
  border: "rgba(255,255,255,0.1)",
};

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [phone, setPhone] = useState("+254");
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (phone.length < 13) {
      Alert.alert("Invalid phone", "Please enter a valid Kenyan phone number (+254XXXXXXXXX)");
      return;
    }
    setLoading(true);
    try {
      const res = await sendOtp({ phone });
      await AsyncStorage.setItem("pendingPhone", phone);
      await AsyncStorage.setItem("isNewUser", "false");
      // In dev mode, store OTP for convenience
      if (res.otp) await AsyncStorage.setItem("devOtp", res.otp);
      router.push("/(auth)/otp");
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20), paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}>
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <Feather name="arrow-left" size={22} color={C.text} />
      </Pressable>

      <View style={styles.header}>
        <LinearGradient colors={[C.gold, C.orange]} style={styles.iconBadge} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <Feather name="smartphone" size={28} color="#0a0a1a" />
        </LinearGradient>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Enter your phone to receive a verification code</Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Phone Number</Text>
        <View style={styles.inputContainer}>
          <Feather name="phone" size={18} color={C.gold} style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={(t) => {
              if (!t.startsWith("+254")) setPhone("+254");
              else setPhone(t);
            }}
            keyboardType="phone-pad"
            placeholder="+254 7XX XXX XXX"
            placeholderTextColor={C.textMuted}
            maxLength={13}
          />
        </View>

        <Pressable
          onPress={handleSend}
          disabled={loading}
          style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        >
          <LinearGradient colors={[C.gold, C.orange]} style={styles.btnGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            {loading ? (
              <ActivityIndicator color="#0a0a1a" />
            ) : (
              <>
                <Text style={styles.btnText}>Send Code</Text>
                <Feather name="send" size={16} color="#0a0a1a" />
              </>
            )}
          </LinearGradient>
        </Pressable>

        <Text style={styles.terms}>By continuing you agree to our Terms of Service</Text>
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
  subtitle: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", textAlign: "center", lineHeight: 20 },
  form: { gap: 16 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.7)", marginBottom: -8 },
  inputContainer: { flexDirection: "row", alignItems: "center", backgroundColor: "#111225", borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", paddingHorizontal: 16, height: 56 },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, fontFamily: "Inter_400Regular", color: "#ffffff" },
  btn: { borderRadius: 16, overflow: "hidden", marginTop: 8 },
  btnGradient: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 18, gap: 8 },
  btnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  terms: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", textAlign: "center" },
});
