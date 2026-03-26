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
import * as Haptics from "expo-haptics";
import { verifyOtp } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";

export default function ProfileSetupScreen() {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [fullName, setFullName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (fullName.trim().length < 2) {
      Alert.alert("Name required", "Please enter your full name");
      return;
    }

    setLoading(true);
    try {
      const phone = await AsyncStorage.getItem("pendingPhone");
      const devOtp = await AsyncStorage.getItem("devOtp");

      if (!phone || !devOtp) throw new Error("Session expired");

      const res = await verifyOtp({
        phone,
        code: devOtp,
        fullName: fullName.trim(),
        referralCode: referralCode.toUpperCase() || undefined,
      });

      await login(res.accessToken, res.userId || "");
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)");
    } catch (err: any) {
      // Try with stored token if OTP already used
      const pendingToken = await AsyncStorage.getItem("pendingToken");
      const pendingUserId = await AsyncStorage.getItem("pendingUserId");
      if (pendingToken && pendingUserId) {
        await login(pendingToken, pendingUserId);
        router.replace("/(tabs)");
      } else {
        Alert.alert("Error", "Please go back and try again");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20), paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}>
      <View style={styles.header}>
        <LinearGradient colors={["#f0a500", "#ff6b35"]} style={styles.iconBadge}>
          <Feather name="user" size={28} color="#0a0a1a" />
        </LinearGradient>
        <Text style={styles.title}>Set up profile</Text>
        <Text style={styles.subtitle}>Just a few details to get you started</Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Full Name</Text>
        <View style={styles.inputContainer}>
          <Feather name="user" size={18} color="#f0a500" style={styles.icon} />
          <TextInput
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Your full name"
            placeholderTextColor="rgba(255,255,255,0.3)"
            autoCapitalize="words"
          />
        </View>

        <Text style={styles.label}>Referral Code (Optional)</Text>
        <View style={styles.inputContainer}>
          <Feather name="gift" size={18} color="#f0a500" style={styles.icon} />
          <TextInput
            style={styles.input}
            value={referralCode}
            onChangeText={setReferralCode}
            placeholder="Enter referral code"
            placeholderTextColor="rgba(255,255,255,0.3)"
            autoCapitalize="characters"
          />
        </View>

        <View style={styles.bonusCard}>
          <Feather name="gift" size={16} color="#f0a500" />
          <Text style={styles.bonusText}>Use a referral code to give your friend an 8% commission bonus</Text>
        </View>

        <Pressable
          onPress={handleCreate}
          disabled={loading}
          style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.9 : 1 }]}
        >
          <LinearGradient colors={["#f0a500", "#ff6b35"]} style={styles.btnGradient}>
            {loading ? <ActivityIndicator color="#0a0a1a" /> : <><Text style={styles.btnText}>Create Account</Text><Feather name="arrow-right" size={16} color="#0a0a1a" /></>}
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a", paddingHorizontal: 24 },
  header: { alignItems: "center", gap: 12, marginBottom: 40 },
  iconBadge: { width: 72, height: 72, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 28, fontFamily: "Inter_700Bold", color: "#ffffff" },
  subtitle: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", textAlign: "center" },
  form: { gap: 16 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.7)", marginBottom: -8 },
  inputContainer: { flexDirection: "row", alignItems: "center", backgroundColor: "#111225", borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", paddingHorizontal: 16, height: 56 },
  icon: { marginRight: 12 },
  input: { flex: 1, fontSize: 16, fontFamily: "Inter_400Regular", color: "#ffffff" },
  bonusCard: { flexDirection: "row", gap: 10, backgroundColor: "rgba(240,165,0,0.08)", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "rgba(240,165,0,0.2)", alignItems: "flex-start" },
  bonusText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.6)", lineHeight: 18 },
  btn: { borderRadius: 16, overflow: "hidden", marginTop: 8 },
  btnGradient: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 18, gap: 8 },
  btnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
});
