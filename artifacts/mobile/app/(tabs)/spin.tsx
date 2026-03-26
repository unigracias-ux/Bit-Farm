import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  Modal,
  ScrollView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { useGetSpinTickets, useDoSpin, useGetSpinHistory } from "@workspace/api-client-react";
import Colors from "@/constants/colors";

const C = Colors.dark;

const PRIZES = [
  { label: "KES 50", color: "#4a9e5c", angle: 0 },
  { label: "Try Again", color: "#5a5a7a", angle: 45 },
  { label: "KES 200", color: "#d4a017", angle: 90 },
  { label: "1 Ticket", color: "#3a6ea5", angle: 135 },
  { label: "KES 500", color: "#c04a1a", angle: 180 },
  { label: "Try Again", color: "#5a5a7a", angle: 225 },
  { label: "KES 100", color: "#4a9e5c", angle: 270 },
  { label: "KES 1000", color: "#9b2226", angle: 315 },
];

const SEGMENT_ANGLE = 360 / PRIZES.length;

function SpinWheel({ spinning }: { spinning: boolean }) {
  const SIZE = 280;
  const CENTER = SIZE / 2;
  const R = CENTER - 8;
  const INNER_R = 28;

  const segments = PRIZES.map((prize, i) => {
    const startAngle = (i * SEGMENT_ANGLE - 90) * (Math.PI / 180);
    const endAngle = ((i + 1) * SEGMENT_ANGLE - 90) * (Math.PI / 180);

    const x1 = CENTER + R * Math.cos(startAngle);
    const y1 = CENTER + R * Math.sin(startAngle);
    const x2 = CENTER + R * Math.cos(endAngle);
    const y2 = CENTER + R * Math.sin(endAngle);

    const midAngle = (startAngle + endAngle) / 2;
    const textR = R * 0.65;
    const tx = CENTER + textR * Math.cos(midAngle);
    const ty = CENTER + textR * Math.sin(midAngle);

    return { prize, x1, y1, x2, y2, tx, ty, midAngle };
  });

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" }}>
      {/* SVG-like wheel via circles and segments */}
      <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: "hidden", position: "relative" }}>
        {segments.map((seg, i) => (
          <View
            key={i}
            style={{
              position: "absolute",
              width: SIZE,
              height: SIZE,
              borderRadius: SIZE / 2,
              backgroundColor: seg.prize.color,
              transform: [{ rotate: `${i * SEGMENT_ANGLE}deg` }],
              overflow: "hidden",
            }}
          >
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: SIZE / 2,
                height: SIZE / 2,
                backgroundColor: seg.prize.color,
                transformOrigin: "bottom right",
                transform: [{ rotate: `-${SEGMENT_ANGLE / 2}deg` }],
              }}
            />
          </View>
        ))}
      </View>

      {/* Center piece */}
      <View style={{
        position: "absolute",
        width: INNER_R * 2,
        height: INNER_R * 2,
        borderRadius: INNER_R,
        backgroundColor: "#0a0a1a",
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 3,
        borderColor: "#f0a500",
      }}>
        <Feather name="cpu" size={16} color="#f0a500" />
      </View>
    </View>
  );
}

// Simpler visual wheel with text labels
function WheelVisual({ spinAnim }: { spinAnim: Animated.Value }) {
  const SIZE = 300;
  const segments = PRIZES;

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      {/* Pointer */}
      <View style={[wheelStyles.pointer]} />

      <Animated.View
        style={{
          width: SIZE,
          height: SIZE,
          borderRadius: SIZE / 2,
          backgroundColor: "#1a1a35",
          borderWidth: 6,
          borderColor: "#f0a500",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          transform: [{ rotate: spinAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }],
        }}
      >
        {segments.map((seg, i) => {
          const angle = i * SEGMENT_ANGLE;
          const rad = (angle - 90 + SEGMENT_ANGLE / 2) * (Math.PI / 180);
          const r = SIZE / 2 * 0.6;
          const tx = SIZE / 2 + r * Math.cos(rad);
          const ty = SIZE / 2 + r * Math.sin(rad);

          return (
            <React.Fragment key={i}>
              <View
                style={{
                  position: "absolute",
                  width: 1.5,
                  height: SIZE / 2,
                  backgroundColor: "rgba(255,255,255,0.1)",
                  bottom: SIZE / 2,
                  left: SIZE / 2,
                  transformOrigin: "bottom",
                  transform: [{ rotate: `${angle}deg` }],
                }}
              />
              <View
                style={{
                  position: "absolute",
                  left: tx - 35,
                  top: ty - 14,
                  width: 70,
                  backgroundColor: "transparent",
                  transform: [{ rotate: `${angle + SEGMENT_ANGLE / 2}deg` }],
                }}
              >
                <Text style={{ fontSize: 10, fontFamily: "Inter_700Bold", color: "#ffffff", textAlign: "center" }} numberOfLines={1}>
                  {seg.label}
                </Text>
              </View>
            </React.Fragment>
          );
        })}

        {/* Colored segments */}
        {segments.map((seg, i) => (
          <View
            key={`seg-${i}`}
            style={{
              position: "absolute",
              width: SIZE,
              height: SIZE / 2,
              top: 0,
              left: 0,
              backgroundColor: seg.color + "44",
              transformOrigin: `${SIZE / 2}px ${SIZE / 2}px`,
              transform: [{ rotate: `${i * SEGMENT_ANGLE}deg` }],
            }}
          />
        ))}

        {/* Center */}
        <View style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: "#0a0a1a",
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 3,
          borderColor: "#f0a500",
          zIndex: 10,
        }}>
          <Feather name="star" size={18} color="#f0a500" />
        </View>
      </Animated.View>
    </View>
  );
}

const wheelStyles = StyleSheet.create({
  pointer: {
    width: 0,
    height: 0,
    borderLeftWidth: 12,
    borderRightWidth: 12,
    borderTopWidth: 0,
    borderBottomWidth: 24,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#f0a500",
    position: "absolute",
    top: -12,
    zIndex: 10,
  },
});

export default function SpinScreen() {
  const insets = useSafeAreaInsets();
  const [result, setResult] = useState<any>(null);
  const [resultVisible, setResultVisible] = useState(false);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinValue = useRef(0);

  const { data: ticketsData, refetch: refetchTickets } = useGetSpinTickets();
  const { data: history = [], refetch: refetchHistory } = useGetSpinHistory();
  const doSpin = useDoSpin();

  const tickets = ticketsData?.tickets ?? 0;

  const handleSpin = async () => {
    if (tickets <= 0) return;
    if (doSpin.isPending) return;

    // Start animation
    const rotations = 5 + Math.floor(Math.random() * 5);
    const randomDeg = Math.random() * 360;
    const totalDeg = spinValue.current + rotations * 360 + randomDeg;
    spinValue.current = totalDeg;

    Animated.timing(spinAnim, {
      toValue: totalDeg / 360,
      duration: 4000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(async () => {
      try {
        const res = await doSpin.mutateAsync({});
        setResult(res);
        setResultVisible(true);
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        refetchTickets();
        refetchHistory();
      } catch {}
    });
  };

  return (
    <View style={[styles.container, { paddingBottom: Platform.OS === "web" ? 80 : 0 }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* Ticket counter */}
        <View style={styles.ticketBanner}>
          <LinearGradient colors={["rgba(240,165,0,0.15)", "rgba(240,165,0,0.05)"]} style={styles.ticketBannerGrad}>
            <Feather name="ticket" size={24} color={C.gold} />
            <View>
              <Text style={styles.ticketCount}>{tickets} Spin Ticket{tickets !== 1 ? "s" : ""}</Text>
              <Text style={styles.ticketSub}>Buy machines or check in daily to earn tickets</Text>
            </View>
          </LinearGradient>
        </View>

        {/* Wheel */}
        <View style={styles.wheelSection}>
          <WheelVisual spinAnim={spinAnim} />

          <Pressable
            onPress={handleSpin}
            disabled={tickets <= 0 || doSpin.isPending}
            style={({ pressed }) => [styles.spinBtn, { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
          >
            <LinearGradient
              colors={tickets > 0 ? [C.gold, C.orange] : ["#333", "#222"]}
              style={styles.spinBtnGrad}
            >
              {doSpin.isPending ? (
                <ActivityIndicator color="#0a0a1a" />
              ) : (
                <>
                  <Feather name="loader" size={20} color={tickets > 0 ? "#0a0a1a" : "#555"} />
                  <Text style={[styles.spinBtnText, { color: tickets > 0 ? "#0a0a1a" : "#555" }]}>
                    {tickets > 0 ? "Spin Now!" : "No Tickets"}
                  </Text>
                </>
              )}
            </LinearGradient>
          </Pressable>
        </View>

        {/* Prizes list */}
        <View style={styles.prizeSection}>
          <Text style={styles.prizeTitle}>Possible Prizes</Text>
          <View style={styles.prizeGrid}>
            {PRIZES.map((p, i) => (
              <View key={i} style={[styles.prizeChip, { backgroundColor: p.color + "22", borderColor: p.color + "44" }]}>
                <Text style={[styles.prizeLabel, { color: p.color === "#5a5a7a" ? "rgba(255,255,255,0.3)" : "#ffffff" }]}>{p.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* History */}
        <View style={styles.historySection}>
          <Text style={styles.prizeTitle}>Recent Spins</Text>
          {history.length === 0 ? (
            <Text style={styles.emptyText}>No spins yet</Text>
          ) : (
            history.slice(0, 10).map((h: any, i: number) => (
              <View key={i} style={styles.historyRow}>
                <View style={styles.historyIconBg}>
                  <Feather name="loader" size={14} color={C.gold} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyLabel}>{h.label}</Text>
                  <Text style={styles.historyDate}>{new Date(h.created_at).toLocaleDateString()}</Text>
                </View>
                {h.cash_amount && parseFloat(h.cash_amount) > 0 && (
                  <Text style={styles.historyAmount}>+KES {parseFloat(h.cash_amount).toLocaleString()}</Text>
                )}
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Result Modal */}
      <Modal visible={resultVisible} transparent animationType="fade" onRequestClose={() => setResultVisible(false)}>
        <View style={styles.resultOverlay}>
          <View style={styles.resultCard}>
            <LinearGradient colors={["#1a1535", "#111225"]} style={styles.resultGrad}>
              <View style={styles.resultEmoji}>
                <Text style={{ fontSize: 48 }}>{result?.won ? "🎉" : "😔"}</Text>
              </View>
              <Text style={styles.resultTitle}>{result?.won ? "You Won!" : "Better luck next time!"}</Text>
              {result?.prize?.cash_amount && parseFloat(result.prize.cash_amount) > 0 && (
                <Text style={styles.resultPrize}>KES {parseFloat(result.prize.cash_amount).toLocaleString()} added to your wallet!</Text>
              )}
              {result?.prize?.prize_type === "ticket" && (
                <Text style={styles.resultPrize}>🎫 Bonus spin ticket added!</Text>
              )}
              <Text style={styles.resultLabel}>{result?.prize?.label}</Text>
              <Pressable onPress={() => setResultVisible(false)} style={styles.resultBtn}>
                <LinearGradient colors={[C.gold, C.orange]} style={styles.resultBtnGrad}>
                  <Text style={styles.resultBtnText}>Continue</Text>
                </LinearGradient>
              </Pressable>
            </LinearGradient>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a" },
  ticketBanner: { margin: 16, borderRadius: 16, overflow: "hidden" },
  ticketBannerGrad: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16, borderWidth: 1, borderColor: "rgba(240,165,0,0.2)", borderRadius: 16 },
  ticketCount: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#f0a500" },
  ticketSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  wheelSection: { alignItems: "center", gap: 24, padding: 24 },
  spinBtn: { width: 220, borderRadius: 18, overflow: "hidden" },
  spinBtnGrad: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 18, gap: 10 },
  spinBtnText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  prizeSection: { marginHorizontal: 16, marginBottom: 20 },
  prizeTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginBottom: 12 },
  prizeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  prizeChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  prizeLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  historySection: { marginHorizontal: 16, marginBottom: 20 },
  historyRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  historyIconBg: { width: 34, height: 34, borderRadius: 10, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  historyLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#ffffff" },
  historyDate: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  historyAmount: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#4caf50" },
  emptyText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", textAlign: "center", paddingVertical: 20 },
  resultOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", alignItems: "center", justifyContent: "center", padding: 24 },
  resultCard: { width: "100%", maxWidth: 360, borderRadius: 24, overflow: "hidden" },
  resultGrad: { padding: 32, alignItems: "center", gap: 12, borderWidth: 1, borderColor: "rgba(240,165,0,0.2)" },
  resultEmoji: { width: 88, height: 88, borderRadius: 44, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  resultTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#ffffff" },
  resultPrize: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#f0a500", textAlign: "center" },
  resultLabel: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
  resultBtn: { width: "100%", borderRadius: 16, overflow: "hidden", marginTop: 8 },
  resultBtnGrad: { paddingVertical: 16, alignItems: "center" },
  resultBtnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
});
