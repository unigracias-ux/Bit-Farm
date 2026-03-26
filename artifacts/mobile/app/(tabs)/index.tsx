import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";

import { useGetDashboard, useStreakCheckin } from "@workspace/api-client-react";
import Colors from "@/constants/colors";

const C = Colors.dark;

function fmtKes(v: string | number | undefined) {
  if (!v) return "KES 0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  return `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function MachineCard({ machine }: { machine: any }) {
  return (
    <View style={mcStyles.card}>
      <View style={mcStyles.iconRow}>
        <View style={mcStyles.iconBg}>
          <Feather name="cpu" size={20} color={C.gold} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={mcStyles.name} numberOfLines={1}>{machine.name}</Text>
          <Text style={mcStyles.weekly}>{fmtKes(machine.weekly_amount_kes)}/week</Text>
        </View>
      </View>
      <View style={mcStyles.divider} />
      <Text style={mcStyles.paid}>Paid out: {fmtKes(machine.total_paid_out)}</Text>
    </View>
  );
}

const mcStyles = StyleSheet.create({
  card: { backgroundColor: "#111225", borderRadius: 16, padding: 16, marginRight: 12, width: 180, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  iconRow: { flexDirection: "row", gap: 10, alignItems: "center", marginBottom: 12 },
  iconBg: { width: 40, height: 40, borderRadius: 10, backgroundColor: "rgba(240,165,0,0.12)", alignItems: "center", justifyContent: "center" },
  name: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  weekly: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.gold },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.07)", marginBottom: 12 },
  paid: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
});

function TxItem({ tx }: { tx: any }) {
  const isIn = tx.direction === "in";
  return (
    <View style={txStyles.row}>
      <View style={[txStyles.iconBg, { backgroundColor: isIn ? "rgba(76,175,80,0.12)" : "rgba(244,67,54,0.12)" }]}>
        <Feather name={isIn ? "arrow-down-left" : "arrow-up-right"} size={16} color={isIn ? C.success : C.danger} />
      </View>
      <View style={txStyles.desc}>
        <Text style={txStyles.label}>{tx.description}</Text>
        <Text style={txStyles.date}>{new Date(tx.created_at).toLocaleDateString()}</Text>
      </View>
      <Text style={[txStyles.amount, { color: isIn ? C.success : C.danger }]}>
        {isIn ? "+" : "-"}{fmtKes(tx.amount_kes)}
      </Text>
    </View>
  );
}

const txStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  iconBg: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  desc: { flex: 1 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#ffffff" },
  date: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  amount: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [balanceHidden, setBalanceHidden] = useState(false);

  const { data, refetch } = useGetDashboard();
  const checkin = useStreakCheckin();

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleCheckin = async () => {
    try { await checkin.mutateAsync({}); await refetch(); } catch {}
  };

  const balance = data?.wallet?.balance_kes;
  const streak = data?.streak?.current_streak ?? 0;
  const machines = data?.machines ?? [];
  const recentTx = data?.recentTransactions ?? [];
  const unread = data?.unreadNotifications ?? 0;

  return (
    <View style={[styles.container, { paddingBottom: Platform.OS === "web" ? 80 : 0 }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 100 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={C.gold} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Balance Card */}
        <LinearGradient colors={["#1a1535", "#111225"]} style={styles.balanceCard}>
          <View style={styles.balanceHeader}>
            <Text style={styles.balanceLabel}>Total Balance</Text>
            <View style={styles.balanceActions}>
              <Pressable onPress={() => setBalanceHidden((v) => !v)} style={styles.iconBtn}>
                <Feather name={balanceHidden ? "eye-off" : "eye"} size={16} color={C.textSecondary} />
              </Pressable>
              <Pressable onPress={() => router.push("/(tabs)/profile")} style={styles.iconBtn}>
                <Feather name="bell" size={18} color={C.textSecondary} />
                {unread > 0 && <View style={styles.notifDot} />}
              </Pressable>
            </View>
          </View>

          <Text style={styles.balanceValue}>
            {balanceHidden ? "KES ••••••" : fmtKes(balance)}
          </Text>

          <View style={styles.balanceStats}>
            <View style={{ flex: 1 }}>
              <Text style={styles.statLabel}>Earned</Text>
              <Text style={styles.statValue}>{fmtKes(data?.wallet?.total_earned)}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={styles.statLabel}>Withdrawn</Text>
              <Text style={styles.statValue}>{fmtKes(data?.wallet?.total_withdrawn)}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={styles.statLabel}>Streak</Text>
              <Text style={styles.statValue}>{streak}d 🔥</Text>
            </View>
          </View>

          <View style={styles.quickActions}>
            {[
              { label: "Deposit", icon: "arrow-down-left" as const, gold: true, onPress: () => router.push("/(tabs)/wallet") },
              { label: "Withdraw", icon: "arrow-up-right" as const, gold: false, onPress: () => router.push("/(tabs)/wallet") },
              { label: "Machines", icon: "cpu" as const, gold: false, onPress: () => router.push("/(tabs)/machines") },
              { label: "Spin", icon: "loader" as const, gold: false, onPress: () => router.push("/(tabs)/spin") },
            ].map((a, i) =>
              a.gold ? (
                <Pressable key={i} onPress={a.onPress} style={styles.qa}>
                  <LinearGradient colors={[C.gold, C.orange]} style={styles.qaBtn}>
                    <Feather name={a.icon} size={16} color="#0a0a1a" />
                  </LinearGradient>
                  <Text style={styles.qaLabel}>{a.label}</Text>
                </Pressable>
              ) : (
                <Pressable key={i} onPress={a.onPress} style={styles.qa}>
                  <View style={styles.qaBtnOutline}>
                    <Feather name={a.icon} size={16} color={C.gold} />
                  </View>
                  <Text style={styles.qaLabel}>{a.label}</Text>
                </Pressable>
              )
            )}
          </View>
        </LinearGradient>

        {/* Streak Banner */}
        <Pressable onPress={handleCheckin} style={[styles.card, styles.streakBanner]}>
          <Feather name="sun" size={20} color={C.orange} />
          <View style={{ flex: 1 }}>
            <Text style={styles.streakTitle}>Daily Check-in</Text>
            <Text style={styles.streakSub}>Tap to claim your streak bonus · Day {streak}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={C.textMuted} />
        </Pressable>

        {/* Machines */}
        {machines.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>My Machines</Text>
              <Pressable onPress={() => router.push("/(tabs)/machines")}>
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
              {machines.map((m: any) => <MachineCard key={m.id} machine={m} />)}
            </ScrollView>
          </View>
        ) : (
          <Pressable onPress={() => router.push("/(tabs)/machines")} style={[styles.card, { alignItems: "center", padding: 28, marginHorizontal: 16, marginBottom: 16 }]}>
            <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: "rgba(240,165,0,0.12)", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
              <Feather name="cpu" size={28} color={C.gold} />
            </View>
            <Text style={{ fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginBottom: 6 }}>No machines yet</Text>
            <Text style={{ fontSize: 13, fontFamily: "Inter_400Regular", color: C.textSecondary, textAlign: "center", marginBottom: 16 }}>Buy your first mining machine to start earning weekly returns</Text>
            <LinearGradient colors={[C.gold, C.orange]} style={{ paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12 }}>
              <Text style={{ fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#0a0a1a" }}>Browse Machines</Text>
            </LinearGradient>
          </Pressable>
        )}

        {/* Recent Activity */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <Pressable onPress={() => router.push("/(tabs)/wallet")}>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>
          <View style={styles.card}>
            {recentTx.length === 0 ? (
              <Text style={{ fontSize: 13, fontFamily: "Inter_400Regular", color: C.textMuted, textAlign: "center", paddingVertical: 20 }}>No transactions yet</Text>
            ) : (
              recentTx.slice(0, 5).map((tx: any, i: number) => (
                <View key={tx.id}>
                  <TxItem tx={tx} />
                  {i < recentTx.slice(0, 5).length - 1 && <View style={{ height: 1, backgroundColor: C.border }} />}
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a" },
  balanceCard: { margin: 16, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "rgba(240,165,0,0.1)" },
  balanceHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  balanceLabel: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
  balanceActions: { flexDirection: "row", gap: 12 },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  notifDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#f44336", position: "absolute", top: 2, right: 2 },
  balanceValue: { fontSize: 36, fontFamily: "Inter_700Bold", color: "#f0a500", marginBottom: 16 },
  balanceStats: { flexDirection: "row", alignItems: "center", marginBottom: 20 },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)", marginBottom: 2 },
  statValue: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  statDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.07)" },
  quickActions: { flexDirection: "row", gap: 12, justifyContent: "space-between" },
  qa: { alignItems: "center", gap: 6, flex: 1 },
  qaBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  qaBtnOutline: { width: 44, height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: "rgba(240,165,0,0.3)", alignItems: "center", justifyContent: "center" },
  qaLabel: { fontSize: 10, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.6)", textAlign: "center" },
  section: { marginHorizontal: 16, marginBottom: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  seeAll: { fontSize: 13, fontFamily: "Inter_400Regular", color: "#f0a500" },
  card: { backgroundColor: "#111225", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  streakBanner: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginBottom: 16, backgroundColor: "rgba(255,107,53,0.08)", borderColor: "rgba(255,107,53,0.2)" },
  streakTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  streakSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
});
