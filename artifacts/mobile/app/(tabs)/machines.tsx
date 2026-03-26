import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import {
  useGetMachineTiers,
  useGetMyMachines,
  useBuyMachine,
  useGetWalletBalance,
} from "@workspace/api-client-react";
import Colors from "@/constants/colors";

const C = Colors.dark;

function fmtKes(v: string | number | undefined) {
  if (!v) return "KES 0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  return `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

const tierColors: Record<number, [string, string]> = {
  1: ["#4a4a6a", "#2a2a4a"],
  2: ["#2a4a3a", "#1a3a2a"],
  3: ["#3a3a6a", "#2a2a5a"],
  4: ["#4a3a1a", "#3a2a0a"],
  5: ["#5a3a1a", "#4a2a0a"],
  6: ["#6a2a1a", "#4a1a0a"],
};

export default function MachinesScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"shop" | "mine">("shop");
  const [selected, setSelected] = useState<any>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const { data: tiers = [], refetch: refetchTiers } = useGetMachineTiers();
  const { data: mine = [], refetch: refetchMine } = useGetMyMachines();
  const { data: walletData } = useGetWalletBalance();
  const buyMachine = useBuyMachine();

  const balance = walletData ? parseFloat(walletData.balance_kes || "0") : 0;

  const handleBuy = async () => {
    if (!selected) return;
    try {
      await buyMachine.mutateAsync({ tierId: selected.id });
      setConfirmVisible(false);
      setSelected(null);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await refetchMine();
      await refetchTiers();
      Alert.alert("Success! 🎉", "Machine purchased! You'll earn weekly payouts automatically.");
    } catch (err: any) {
      Alert.alert("Purchase Failed", err?.message || "Insufficient balance or server error");
    }
  };

  return (
    <View style={[styles.container, { paddingBottom: Platform.OS === "web" ? 80 : 0 }]}>
      {/* Tabs */}
      <View style={styles.tabs}>
        <Pressable onPress={() => setTab("shop")} style={[styles.tab, tab === "shop" && styles.tabActive]}>
          <Text style={[styles.tabText, tab === "shop" && styles.tabTextActive]}>Shop</Text>
        </Pressable>
        <Pressable onPress={() => setTab("mine")} style={[styles.tab, tab === "mine" && styles.tabActive]}>
          <Text style={[styles.tabText, tab === "mine" && styles.tabTextActive]}>My Machines ({mine.length})</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: 100 + insets.bottom }]} showsVerticalScrollIndicator={false}>
        {tab === "shop" ? (
          <>
            <View style={styles.balanceBanner}>
              <Feather name="credit-card" size={16} color={C.gold} />
              <Text style={styles.balanceText}>Balance: {fmtKes(balance)}</Text>
            </View>
            {tiers.map((tier: any) => {
              const price = parseFloat(tier.price_kes || "0");
              const canAfford = balance >= price;
              const colors = tierColors[tier.id] || ["#3a3a5a", "#2a2a4a"];

              return (
                <Pressable
                  key={tier.id}
                  onPress={() => { setSelected(tier); setConfirmVisible(true); }}
                  style={({ pressed }) => [styles.tierCard, { opacity: pressed ? 0.9 : 1 }]}
                >
                  <LinearGradient colors={colors} style={styles.tierGradient}>
                    <View style={styles.tierHeader}>
                      <View style={styles.tierIconBg}>
                        <Text style={styles.tierIcon}>{tier.icon || "⚡"}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tierName}>{tier.name}</Text>
                        <Text style={styles.tierReturn}>{tier.weekly_return_pct}% weekly return</Text>
                      </View>
                      {!canAfford && (
                        <View style={styles.lockedBadge}>
                          <Feather name="lock" size={12} color="rgba(255,255,255,0.4)" />
                        </View>
                      )}
                    </View>

                    <View style={styles.tierStats}>
                      <View style={styles.tierStat}>
                        <Text style={styles.tierStatLabel}>Price</Text>
                        <Text style={styles.tierStatValue}>{fmtKes(tier.price_kes)}</Text>
                      </View>
                      <View style={styles.tierStat}>
                        <Text style={styles.tierStatLabel}>Weekly Payout</Text>
                        <Text style={[styles.tierStatValue, { color: C.gold }]}>{fmtKes(tier.weekly_amount_kes)}</Text>
                      </View>
                    </View>

                    <View style={[styles.buyRow, !canAfford && { opacity: 0.4 }]}>
                      <LinearGradient
                        colors={canAfford ? [C.gold, C.orange] : ["#555", "#444"]}
                        style={styles.buyBtn}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                      >
                        <Text style={styles.buyBtnText}>{canAfford ? "Buy Now" : "Insufficient Balance"}</Text>
                      </LinearGradient>
                    </View>
                  </LinearGradient>
                </Pressable>
              );
            })}
          </>
        ) : (
          <>
            {mine.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="cpu" size={48} color={C.textMuted} />
                <Text style={styles.emptyTitle}>No machines yet</Text>
                <Text style={styles.emptyText}>Purchase a machine from the Shop tab to start earning</Text>
              </View>
            ) : (
              mine.map((m: any) => (
                <View key={m.id} style={styles.myMachineCard}>
                  <View style={styles.myMachineHeader}>
                    <View style={styles.myMachineIcon}>
                      <Text style={{ fontSize: 22 }}>{m.icon || "⚡"}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.myMachineName}>{m.name}</Text>
                      <Text style={styles.myMachinePrice}>Bought for {fmtKes(m.price_kes)}</Text>
                    </View>
                    <View style={styles.activeBadge}>
                      <View style={styles.activeDot} />
                      <Text style={styles.activeText}>Active</Text>
                    </View>
                  </View>

                  <View style={styles.myMachineStats}>
                    <View style={styles.myMachineStat}>
                      <Text style={styles.myMachineStatLabel}>Weekly Payout</Text>
                      <Text style={[styles.myMachineStatValue, { color: C.gold }]}>{fmtKes(m.weekly_amount_kes)}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.myMachineStat}>
                      <Text style={styles.myMachineStatLabel}>Total Paid</Text>
                      <Text style={styles.myMachineStatValue}>{fmtKes(m.total_paid_out)}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.myMachineStat}>
                      <Text style={styles.myMachineStatLabel}>Next Payout</Text>
                      <Text style={styles.myMachineStatValue}>
                        {m.next_payout_at ? new Date(m.next_payout_at).toLocaleDateString() : "Soon"}
                      </Text>
                    </View>
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* Buy Confirmation Modal */}
      <Modal visible={confirmVisible} transparent animationType="slide" onRequestClose={() => setConfirmVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setConfirmVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Confirm Purchase</Text>

            {selected && (
              <>
                <View style={styles.modalCard}>
                  <Text style={styles.modalMachineName}>{selected.name}</Text>
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Price</Text>
                    <Text style={styles.modalValue}>{fmtKes(selected.price_kes)}</Text>
                  </View>
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Weekly Return</Text>
                    <Text style={[styles.modalValue, { color: C.gold }]}>{fmtKes(selected.weekly_amount_kes)}</Text>
                  </View>
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Return Rate</Text>
                    <Text style={[styles.modalValue, { color: C.gold }]}>{selected.weekly_return_pct}%</Text>
                  </View>
                  <View style={[styles.modalRow, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.border }]}>
                    <Text style={styles.modalLabel}>Your Balance After</Text>
                    <Text style={[styles.modalValue, { color: balance - parseFloat(selected.price_kes || "0") < 0 ? C.danger : C.success }]}>
                      {fmtKes(balance - parseFloat(selected.price_kes || "0"))}
                    </Text>
                  </View>
                </View>

                <View style={styles.modalActions}>
                  <Pressable onPress={() => setConfirmVisible(false)} style={styles.cancelBtn}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleBuy}
                    disabled={buyMachine.isPending}
                    style={({ pressed }) => [styles.confirmBtn, { opacity: pressed ? 0.9 : 1, flex: 2 }]}
                  >
                    <LinearGradient colors={[C.gold, C.orange]} style={styles.confirmGrad}>
                      {buyMachine.isPending ? <ActivityIndicator color="#0a0a1a" /> : <Text style={styles.confirmText}>Confirm Purchase</Text>}
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a" },
  tabs: { flexDirection: "row", margin: 16, backgroundColor: "#111225", borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 10 },
  tabActive: { backgroundColor: "rgba(240,165,0,0.15)" },
  tabText: { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.4)" },
  tabTextActive: { color: "#f0a500", fontFamily: "Inter_600SemiBold" },
  list: { paddingHorizontal: 16 },
  balanceBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(240,165,0,0.08)", borderRadius: 10, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: "rgba(240,165,0,0.15)" },
  balanceText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#f0a500" },
  tierCard: { borderRadius: 20, marginBottom: 16, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  tierGradient: { padding: 20 },
  tierHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  tierIconBg: { width: 48, height: 48, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  tierIcon: { fontSize: 24 },
  tierName: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#ffffff" },
  tierReturn: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.6)" },
  lockedBadge: { width: 32, height: 32, borderRadius: 8, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center" },
  tierStats: { flexDirection: "row", gap: 12, marginBottom: 16 },
  tierStat: { flex: 1, backgroundColor: "rgba(0,0,0,0.2)", borderRadius: 10, padding: 12 },
  tierStatLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", marginBottom: 4 },
  tierStatValue: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#ffffff" },
  buyRow: {},
  buyBtn: { borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  buyBtnText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  empty: { alignItems: "center", paddingTop: 80, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.4)" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", textAlign: "center" },
  myMachineCard: { backgroundColor: "#111225", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  myMachineHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  myMachineIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  myMachineName: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  myMachinePrice: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  activeBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(76,175,80,0.15)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#4caf50" },
  activeText: { fontSize: 11, fontFamily: "Inter_500Medium", color: "#4caf50" },
  myMachineStats: { flexDirection: "row", gap: 12 },
  myMachineStat: { flex: 1, alignItems: "center" },
  myMachineStatLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)", marginBottom: 4, textAlign: "center" },
  myMachineStatValue: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#ffffff", textAlign: "center" },
  statDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.07)" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: "#0f0f24", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  modalHandle: { width: 40, height: 4, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 2, alignSelf: "center", marginBottom: 20 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: "#ffffff", marginBottom: 16 },
  modalCard: { backgroundColor: "#111225", borderRadius: 16, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  modalMachineName: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#f0a500", marginBottom: 12 },
  modalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  modalLabel: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
  modalValue: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  modalActions: { flexDirection: "row", gap: 12 },
  cancelBtn: { flex: 1, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  cancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.5)" },
  confirmBtn: { borderRadius: 14, overflow: "hidden" },
  confirmGrad: { paddingVertical: 16, alignItems: "center" },
  confirmText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
});
