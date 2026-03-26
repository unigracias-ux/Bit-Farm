import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform,
  Alert,
  FlatList,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";

import {
  useGetWalletBalance,
  useGetTransactions,
  useDepositMpesa,
  useRequestWithdrawal,
} from "@workspace/api-client-react";
import Colors from "@/constants/colors";

const C = Colors.dark;

function fmtKes(v: string | number | undefined) {
  if (!v) return "KES 0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  return `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

const TX_TYPE_ICONS: Record<string, { icon: any; color: string; bg: string }> = {
  deposit: { icon: "arrow-down-left", color: "#4caf50", bg: "rgba(76,175,80,0.12)" },
  withdrawal: { icon: "arrow-up-right", color: "#f44336", bg: "rgba(244,67,54,0.12)" },
  payout: { icon: "zap", color: "#f0a500", bg: "rgba(240,165,0,0.12)" },
  referral: { icon: "users", color: "#2196f3", bg: "rgba(33,150,243,0.12)" },
  spin: { icon: "loader", color: "#9c27b0", bg: "rgba(156,39,176,0.12)" },
};

function TxRow({ item }: { item: any }) {
  const typeInfo = TX_TYPE_ICONS[item.type] || { icon: "activity", color: C.gold, bg: "rgba(240,165,0,0.12)" };
  const isIn = item.direction === "in";
  return (
    <View style={txStyles.row}>
      <View style={[txStyles.iconBg, { backgroundColor: typeInfo.bg }]}>
        <Feather name={typeInfo.icon} size={16} color={typeInfo.color} />
      </View>
      <View style={txStyles.info}>
        <Text style={txStyles.desc}>{item.description}</Text>
        <Text style={txStyles.date}>{new Date(item.created_at).toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" })}</Text>
      </View>
      <View style={txStyles.right}>
        <Text style={[txStyles.amount, { color: isIn ? C.success : C.danger }]}>
          {isIn ? "+" : "-"}{fmtKes(item.amount_kes)}
        </Text>
        <View style={[txStyles.status, { backgroundColor: item.status === "completed" ? "rgba(76,175,80,0.12)" : "rgba(255,165,0,0.12)" }]}>
          <Text style={[txStyles.statusText, { color: item.status === "completed" ? C.success : C.orange }]}>{item.status}</Text>
        </View>
      </View>
    </View>
  );
}

const txStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  iconBg: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  info: { flex: 1 },
  desc: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#ffffff", marginBottom: 3 },
  date: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  right: { alignItems: "flex-end", gap: 4 },
  amount: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  status: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  statusText: { fontSize: 10, fontFamily: "Inter_500Medium" },
});

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"deposit" | "withdraw" | null>(null);
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("+254");
  const [method, setMethod] = useState<"mpesa" | "usdt">("mpesa");
  const [destination, setDestination] = useState("");
  const [txFilter, setTxFilter] = useState<string | undefined>(undefined);

  const { data: wallet, refetch: refetchWallet } = useGetWalletBalance();
  const { data: txData, refetch: refetchTx } = useGetTransactions({ type: txFilter, page: 1 });
  const depositMpesa = useDepositMpesa();
  const withdraw = useRequestWithdrawal();

  const balance = wallet ? parseFloat(wallet.balance_kes || "0") : 0;
  const transactions = txData?.transactions ?? [];

  const handleDeposit = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt < 10) { Alert.alert("Invalid amount", "Minimum deposit is KES 10"); return; }
    if (phone.length < 13) { Alert.alert("Invalid phone"); return; }
    try {
      await depositMpesa.mutateAsync({ phone, amount: amt });
      setMode(null); setAmount(""); setPhone("+254");
      Alert.alert("M-Pesa Prompt Sent", "Check your phone and enter your M-Pesa PIN to complete the deposit.");
      setTimeout(() => { refetchWallet(); refetchTx(); }, 5000);
    } catch (err: any) {
      Alert.alert("Deposit Failed", err?.message || "Please try again");
    }
  };

  const handleWithdraw = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt < 200) { Alert.alert("Invalid amount", "Minimum withdrawal is KES 200"); return; }
    if (!destination) { Alert.alert("Required", "Enter your withdrawal destination"); return; }
    if (amt > balance) { Alert.alert("Insufficient balance"); return; }
    try {
      const res = await withdraw.mutateAsync({ method, amount: amt, destination });
      setMode(null); setAmount(""); setDestination("");
      Alert.alert("Withdrawal Submitted", `Your withdrawal of ${fmtKes(res.netAmount)} (fee: ${fmtKes(res.fee)}) will be processed shortly.`);
      refetchWallet(); refetchTx();
    } catch (err: any) {
      Alert.alert("Withdrawal Failed", err?.message || "Please try again");
    }
  };

  return (
    <View style={[styles.container, { paddingBottom: Platform.OS === "web" ? 80 : 0 }]}>
      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <View>
            <TxRow item={item} />
            {index < transactions.length - 1 && <View style={{ height: 1, backgroundColor: C.border }} />}
          </View>
        )}
        inverted={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 + insets.bottom }}
        ListHeaderComponent={() => (
          <>
            {/* Balance Card */}
            <LinearGradient colors={["#1a1535", "#111225"]} style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Available Balance</Text>
              <Text style={styles.balanceValue}>{fmtKes(wallet?.balance_kes)}</Text>
              <View style={styles.stats}>
                <View>
                  <Text style={styles.statLabel}>Total Earned</Text>
                  <Text style={styles.statValue}>{fmtKes(wallet?.total_earned)}</Text>
                </View>
                <View style={styles.statDivider} />
                <View>
                  <Text style={styles.statLabel}>Withdrawn</Text>
                  <Text style={styles.statValue}>{fmtKes(wallet?.total_withdrawn)}</Text>
                </View>
                <View style={styles.statDivider} />
                <View>
                  <Text style={styles.statLabel}>USDT</Text>
                  <Text style={styles.statValue}>{wallet?.balance_usdt ?? "0"}</Text>
                </View>
              </View>

              <View style={styles.actions}>
                <Pressable onPress={() => setMode("deposit")} style={styles.actionBtn}>
                  <LinearGradient colors={[C.gold, C.orange]} style={styles.actionGrad}>
                    <Feather name="arrow-down-left" size={18} color="#0a0a1a" />
                    <Text style={styles.actionText}>Deposit</Text>
                  </LinearGradient>
                </Pressable>
                <Pressable onPress={() => setMode("withdraw")} style={styles.actionBtn}>
                  <View style={styles.actionOutline}>
                    <Feather name="arrow-up-right" size={18} color={C.gold} />
                    <Text style={[styles.actionText, { color: C.gold }]}>Withdraw</Text>
                  </View>
                </Pressable>
              </View>
            </LinearGradient>

            {/* Filters */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {[undefined, "deposit", "withdrawal", "payout", "referral", "spin"].map((f) => (
                <Pressable key={f ?? "all"} onPress={() => setTxFilter(f)} style={[styles.filterChip, txFilter === f && styles.filterChipActive]}>
                  <Text style={[styles.filterText, txFilter === f && styles.filterTextActive]}>{f ? f.charAt(0).toUpperCase() + f.slice(1) : "All"}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.txTitle}>Transactions</Text>
            {transactions.length === 0 && (
              <Text style={styles.emptyText}>No transactions found</Text>
            )}
          </>
        )}
      />

      {/* Deposit / Withdraw Modal */}
      <Modal visible={mode !== null} transparent animationType="slide" onRequestClose={() => setMode(null)}>
        <Pressable style={styles.overlay} onPress={() => setMode(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>{mode === "deposit" ? "Deposit via M-Pesa" : "Withdraw Funds"}</Text>

            {mode === "deposit" ? (
              <>
                <Text style={styles.inputLabel}>Amount (KES)</Text>
                <View style={styles.inputRow}>
                  <Feather name="dollar-sign" size={18} color={C.gold} />
                  <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="Enter amount" placeholderTextColor="rgba(255,255,255,0.3)" />
                </View>

                <Text style={styles.inputLabel}>M-Pesa Phone</Text>
                <View style={styles.inputRow}>
                  <Feather name="phone" size={18} color={C.gold} />
                  <TextInput style={styles.input} value={phone} onChangeText={(t) => { if (!t.startsWith("+254")) setPhone("+254"); else setPhone(t); }} keyboardType="phone-pad" maxLength={13} />
                </View>

                <View style={styles.infoBox}>
                  <Feather name="info" size={14} color={C.gold} />
                  <Text style={styles.infoText}>An M-Pesa prompt will be sent to your phone. Minimum deposit: KES 10</Text>
                </View>

                <Pressable onPress={handleDeposit} disabled={depositMpesa.isPending} style={styles.submitBtn}>
                  <LinearGradient colors={[C.gold, C.orange]} style={styles.submitGrad}>
                    {depositMpesa.isPending ? <ActivityIndicator color="#0a0a1a" /> : <Text style={styles.submitText}>Send M-Pesa Prompt</Text>}
                  </LinearGradient>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.methodRow}>
                  {(["mpesa", "usdt"] as const).map((m) => (
                    <Pressable key={m} onPress={() => setMethod(m)} style={[styles.methodBtn, method === m && styles.methodBtnActive]}>
                      <Text style={[styles.methodText, method === m && styles.methodTextActive]}>{m === "mpesa" ? "M-Pesa" : "USDT (TRC-20)"}</Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.inputLabel}>Amount (KES)</Text>
                <View style={styles.inputRow}>
                  <Feather name="dollar-sign" size={18} color={C.gold} />
                  <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="Min KES 200" placeholderTextColor="rgba(255,255,255,0.3)" />
                </View>

                <Text style={styles.inputLabel}>{method === "mpesa" ? "M-Pesa Phone" : "USDT Address (TRC-20)"}</Text>
                <View style={styles.inputRow}>
                  <Feather name={method === "mpesa" ? "phone" : "link"} size={18} color={C.gold} />
                  <TextInput style={styles.input} value={destination} onChangeText={setDestination} keyboardType={method === "mpesa" ? "phone-pad" : "default"} placeholder={method === "mpesa" ? "+254XXXXXXXXX" : "TRC-20 address"} placeholderTextColor="rgba(255,255,255,0.3)" maxLength={method === "mpesa" ? 13 : 100} />
                </View>

                <View style={styles.infoBox}>
                  <Feather name="info" size={14} color={C.gold} />
                  <Text style={styles.infoText}>Min withdrawal: KES 200 · Fee: 2% (min KES 10)</Text>
                </View>

                <Pressable onPress={handleWithdraw} disabled={withdraw.isPending} style={styles.submitBtn}>
                  <LinearGradient colors={[C.gold, C.orange]} style={styles.submitGrad}>
                    {withdraw.isPending ? <ActivityIndicator color="#0a0a1a" /> : <Text style={styles.submitText}>Request Withdrawal</Text>}
                  </LinearGradient>
                </Pressable>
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
  balanceCard: { margin: 16, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "rgba(240,165,0,0.1)" },
  balanceLabel: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", marginBottom: 8 },
  balanceValue: { fontSize: 36, fontFamily: "Inter_700Bold", color: "#f0a500", marginBottom: 16 },
  stats: { flexDirection: "row", gap: 12, marginBottom: 20 },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)", marginBottom: 2 },
  statValue: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  statDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.07)" },
  actions: { flexDirection: "row", gap: 12 },
  actionBtn: { flex: 1, borderRadius: 14, overflow: "hidden" },
  actionGrad: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 14, gap: 8 },
  actionText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  actionOutline: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 14, gap: 8, borderWidth: 1.5, borderColor: "rgba(240,165,0,0.3)", borderRadius: 14 },
  filters: { marginBottom: 4 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: "#111225", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  filterChipActive: { backgroundColor: "rgba(240,165,0,0.15)", borderColor: "rgba(240,165,0,0.4)" },
  filterText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  filterTextActive: { color: "#f0a500", fontFamily: "Inter_600SemiBold" },
  txTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginHorizontal: 16, marginTop: 16, marginBottom: 4 },
  emptyText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", textAlign: "center", paddingVertical: 32 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#0f0f24", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  handle: { width: 40, height: 4, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 2, alignSelf: "center", marginBottom: 20 },
  sheetTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: "#ffffff", marginBottom: 20 },
  methodRow: { flexDirection: "row", gap: 10, marginBottom: 20 },
  methodBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", alignItems: "center" },
  methodBtnActive: { borderColor: "rgba(240,165,0,0.4)", backgroundColor: "rgba(240,165,0,0.1)" },
  methodText: { fontSize: 14, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.4)" },
  methodTextActive: { color: "#f0a500", fontFamily: "Inter_600SemiBold" },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.6)", marginBottom: 8 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#111225", borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  input: { flex: 1, fontSize: 16, fontFamily: "Inter_400Regular", color: "#ffffff" },
  infoBox: { flexDirection: "row", gap: 8, backgroundColor: "rgba(240,165,0,0.06)", borderRadius: 10, padding: 12, marginBottom: 20, alignItems: "flex-start" },
  infoText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", lineHeight: 18 },
  submitBtn: { borderRadius: 16, overflow: "hidden" },
  submitGrad: { paddingVertical: 18, alignItems: "center" },
  submitText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
});
