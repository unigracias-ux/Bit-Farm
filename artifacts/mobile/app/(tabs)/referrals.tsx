import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Share,
  Platform,
  Clipboard,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import {
  useGetReferralStats,
  useGetReferralNetwork,
  useGetReferralLeaderboard,
  useGetProfile,
} from "@workspace/api-client-react";
import Colors from "@/constants/colors";

const C = Colors.dark;

function fmtKes(v: string | number | undefined) {
  if (!v) return "KES 0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  return `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function ReferralsScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"overview" | "network" | "leaderboard">("overview");

  const { data: profile } = useGetProfile();
  const { data: stats } = useGetReferralStats();
  const { data: network = [] } = useGetReferralNetwork();
  const { data: leaderboard = [] } = useGetReferralLeaderboard();

  const referralCode = profile?.referral_code ?? "";
  const referralLink = `https://bitfarm.app/join?ref=${referralCode}`;

  const handleCopy = async () => {
    if (Platform.OS === "web") {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(referralCode);
      }
    } else {
      Clipboard.setString(referralCode);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    Alert.alert("Copied!", "Referral code copied to clipboard");
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Join BitFarm and start earning with virtual mining machines! Use my referral code ${referralCode} and we both earn. 🚀\n${referralLink}`,
        title: "BitFarm Referral",
      });
    } catch {}
  };

  return (
    <View style={[styles.container, { paddingBottom: Platform.OS === "web" ? 80 : 0 }]}>
      {/* Tabs */}
      <View style={styles.tabs}>
        {(["overview", "network", "leaderboard"] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabActive]}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 100 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {tab === "overview" && (
          <>
            {/* Stats Card */}
            <LinearGradient colors={["#1a1535", "#111225"]} style={styles.statsCard}>
              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={styles.statValue}>{stats?.total_referrals ?? "0"}</Text>
                  <Text style={styles.statLabel}>Total Referrals</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={[styles.statValue, { color: C.gold }]}>{fmtKes(stats?.total_earned)}</Text>
                  <Text style={styles.statLabel}>Commission Earned</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={[styles.statValue, { color: C.success }]}>{stats?.commission_rate ?? "8"}%</Text>
                  <Text style={styles.statLabel}>Your Rate</Text>
                </View>
              </View>
            </LinearGradient>

            {/* Referral Code */}
            <View style={styles.codeCard}>
              <Text style={styles.codeLabel}>Your Referral Code</Text>
              <View style={styles.codeRow}>
                <Text style={styles.code}>{referralCode}</Text>
                <Pressable onPress={handleCopy} style={styles.copyBtn}>
                  <Feather name="copy" size={16} color={C.gold} />
                  <Text style={styles.copyText}>Copy</Text>
                </Pressable>
              </View>

              <Pressable onPress={handleShare} style={styles.shareBtn}>
                <LinearGradient colors={[C.gold, C.orange]} style={styles.shareBtnGrad}>
                  <Feather name="share-2" size={18} color="#0a0a1a" />
                  <Text style={styles.shareBtnText}>Share Invite Link</Text>
                </LinearGradient>
              </Pressable>

              <View style={styles.howItWorksCard}>
                <Text style={styles.howTitle}>How it works</Text>
                {[
                  { n: "1", t: "Share your unique code or link with friends" },
                  { n: "2", t: "Friend signs up and buys a mining machine" },
                  { n: "3", t: "You earn 8% of their weekly payouts — forever!" },
                ].map((s, i) => (
                  <View key={i} style={styles.step}>
                    <View style={styles.stepNum}>
                      <Text style={styles.stepNumText}>{s.n}</Text>
                    </View>
                    <Text style={styles.stepText}>{s.t}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        )}

        {tab === "network" && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Your Network ({network.length})</Text>
            {network.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="users" size={48} color={C.textMuted} />
                <Text style={styles.emptyTitle}>No referrals yet</Text>
                <Text style={styles.emptyText}>Share your code to start earning commissions</Text>
              </View>
            ) : (
              network.map((m: any, i: number) => (
                <View key={i} style={styles.memberCard}>
                  <View style={styles.memberAvatar}>
                    <Text style={styles.memberAvatarText}>{m.full_name?.charAt(0)?.toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName}>{m.full_name}</Text>
                    <Text style={styles.memberJoined}>Joined {new Date(m.joined_at).toLocaleDateString()}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.memberEarned, { color: C.gold }]}>{fmtKes(m.commission_amt)}</Text>
                    <Text style={styles.memberStatus}>{m.status}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {tab === "leaderboard" && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Top Referrers</Text>
            {leaderboard.map((entry: any, i: number) => (
              <View key={i} style={[styles.leaderCard, i === 0 && styles.leaderFirst]}>
                <View style={[styles.leaderRank, i === 0 && styles.leaderRankGold]}>
                  <Text style={[styles.leaderRankText, i === 0 && { color: "#0a0a1a" }]}>#{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.leaderName}>{entry.full_name}</Text>
                  <Text style={styles.leaderRef}>{entry.referral_count} referrals</Text>
                </View>
                <Text style={[styles.leaderEarned, { color: C.gold }]}>{fmtKes(entry.total_earned)}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a" },
  tabs: { flexDirection: "row", margin: 16, backgroundColor: "#111225", borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: 10 },
  tabActive: { backgroundColor: "rgba(240,165,0,0.15)" },
  tabText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.4)" },
  tabTextActive: { color: "#f0a500", fontFamily: "Inter_600SemiBold" },
  statsCard: { marginHorizontal: 16, marginBottom: 16, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "rgba(240,165,0,0.1)" },
  statsRow: { flexDirection: "row", alignItems: "center" },
  stat: { flex: 1, alignItems: "center" },
  statValue: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#ffffff", marginBottom: 4 },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)", textAlign: "center" },
  statDivider: { width: 1, height: 48, backgroundColor: "rgba(255,255,255,0.07)" },
  codeCard: { marginHorizontal: 16, backgroundColor: "#111225", borderRadius: 20, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  codeLabel: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)", marginBottom: 12 },
  codeRow: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(240,165,0,0.08)", borderRadius: 12, padding: 16, borderWidth: 1, borderColor: "rgba(240,165,0,0.2)", marginBottom: 16 },
  code: { flex: 1, fontSize: 24, fontFamily: "Inter_700Bold", color: "#f0a500", letterSpacing: 3 },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(240,165,0,0.15)", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  copyText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#f0a500" },
  shareBtn: { borderRadius: 14, overflow: "hidden", marginBottom: 20 },
  shareBtnGrad: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 16, gap: 10 },
  shareBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  howItWorksCard: { backgroundColor: "rgba(255,255,255,0.03)", borderRadius: 14, padding: 16, gap: 14 },
  howTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginBottom: 4 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(240,165,0,0.2)", alignItems: "center", justifyContent: "center" },
  stepNumText: { fontSize: 12, fontFamily: "Inter_700Bold", color: "#f0a500" },
  stepText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.6)", lineHeight: 20 },
  section: { marginHorizontal: 16 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginBottom: 16 },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.4)" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", textAlign: "center" },
  memberCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#111225", borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  memberAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(240,165,0,0.2)", alignItems: "center", justifyContent: "center" },
  memberAvatarText: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#f0a500" },
  memberName: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  memberJoined: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  memberEarned: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  memberStatus: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  leaderCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#111225", borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  leaderFirst: { borderColor: "rgba(240,165,0,0.3)", backgroundColor: "rgba(240,165,0,0.06)" },
  leaderRank: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.05)", alignItems: "center", justifyContent: "center" },
  leaderRankGold: { backgroundColor: "#f0a500" },
  leaderRankText: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#ffffff" },
  leaderName: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#ffffff" },
  leaderRef: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  leaderEarned: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
