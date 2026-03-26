import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Switch,
  Modal,
  TextInput,
  ActivityIndicator,
  Platform,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";

import {
  useGetProfile,
  useGetMyBadges,
  useGetNotifications,
  useMarkAllNotificationsRead,
  useUpdateProfile,
  useLogout,
} from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.dark;

function fmtKes(v: string | number | undefined) {
  if (!v) return "KES 0";
  const n = typeof v === "string" ? parseFloat(v) : v;
  return `KES ${n.toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

const BADGE_ICONS: Record<string, string> = {
  first_machine: "cpu",
  big_earner: "trending-up",
  streak_7: "zap",
  streak_30: "award",
  referral_1: "users",
  referral_10: "users",
  spin_winner: "loader",
  whale: "star",
};

const BADGE_NAMES: Record<string, string> = {
  first_machine: "First Machine",
  big_earner: "Big Earner",
  streak_7: "7 Day Streak",
  streak_30: "30 Day Streak",
  referral_1: "First Referral",
  referral_10: "Referral Boss",
  spin_winner: "Lucky Spinner",
  whale: "Whale",
};

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { logout } = useAuth();
  const [notifVisible, setNotifVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [newName, setNewName] = useState("");

  const { data: profile, refetch: refetchProfile } = useGetProfile();
  const { data: badges = [] } = useGetMyBadges();
  const { data: notifications = [], refetch: refetchNotif } = useGetNotifications();
  const markRead = useMarkAllNotificationsRead();
  const updateProfile = useUpdateProfile();
  const doLogout = useLogout();

  const unread = notifications.filter((n: any) => !n.read).length;

  const handleLogout = async () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          try { await doLogout.mutateAsync({}); } catch {}
          logout();
        },
      },
    ]);
  };

  const handleOpenNotif = async () => {
    setNotifVisible(true);
    if (unread > 0) {
      try {
        await markRead.mutateAsync({});
        refetchNotif();
      } catch {}
    }
  };

  const handleUpdateName = async () => {
    if (newName.trim().length < 2) return;
    try {
      await updateProfile.mutateAsync({ fullName: newName.trim() });
      setEditVisible(false);
      refetchProfile();
    } catch (err: any) {
      Alert.alert("Error", "Failed to update name");
    }
  };

  const initials = profile?.full_name?.split(" ").map((w: string) => w[0]).join("").toUpperCase().slice(0, 2) ?? "?";

  return (
    <View style={[styles.container, { paddingBottom: Platform.OS === "web" ? 80 : 0 }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* Profile Header */}
        <LinearGradient colors={["#1a1535", "#111225"]} style={styles.header}>
          <View style={styles.avatarRow}>
            <LinearGradient colors={[C.gold, C.orange]} style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{profile?.full_name ?? "Miner"}</Text>
              <Text style={styles.phone}>{profile?.phone}</Text>
              <View style={styles.refRow}>
                <Feather name="gift" size={12} color={C.gold} />
                <Text style={styles.refCode}>{profile?.referral_code}</Text>
              </View>
            </View>
            <View style={{ gap: 10 }}>
              <Pressable onPress={() => { setNewName(profile?.full_name ?? ""); setEditVisible(true); }} style={styles.editBtn}>
                <Feather name="edit-2" size={14} color={C.gold} />
              </Pressable>
              <Pressable onPress={handleOpenNotif} style={styles.editBtn}>
                <Feather name="bell" size={14} color={C.gold} />
                {unread > 0 && <View style={styles.notifDot} />}
              </Pressable>
            </View>
          </View>

          <View style={styles.profileStats}>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatValue}>{fmtKes(profile?.balance_kes)}</Text>
              <Text style={styles.profileStatLabel}>Balance</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.profileStat}>
              <Text style={styles.profileStatValue}>{fmtKes(profile?.total_earned)}</Text>
              <Text style={styles.profileStatLabel}>Total Earned</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.profileStat}>
              <Text style={styles.profileStatValue}>{profile?.current_streak ?? 0} 🔥</Text>
              <Text style={styles.profileStatLabel}>Streak</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Badges */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Badges ({badges.length})</Text>
          {badges.length === 0 ? (
            <View style={styles.emptyBadges}>
              <Feather name="award" size={32} color={C.textMuted} />
              <Text style={styles.emptyText}>Complete achievements to earn badges</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {badges.map((b: any, i: number) => (
                <View key={i} style={styles.badgeChip}>
                  <View style={styles.badgeIcon}>
                    <Feather name={(BADGE_ICONS[b.badge_key] || "award") as any} size={18} color={C.gold} />
                  </View>
                  <Text style={styles.badgeName}>{BADGE_NAMES[b.badge_key] || b.badge_name}</Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.settingsCard}>
            {[
              { icon: "bell", label: "Notifications", onPress: handleOpenNotif, badge: unread > 0 ? unread : undefined },
              { icon: "shield", label: "Privacy & Security", onPress: () => {} },
              { icon: "help-circle", label: "Help & Support", onPress: () => {} },
              { icon: "info", label: "About BitFarm", onPress: () => {} },
            ].map((item, i) => (
              <React.Fragment key={i}>
                <Pressable onPress={item.onPress} style={({ pressed }) => [styles.settingsRow, { opacity: pressed ? 0.7 : 1 }]}>
                  <View style={styles.settingsIcon}>
                    <Feather name={item.icon as any} size={18} color={C.gold} />
                  </View>
                  <Text style={styles.settingsLabel}>{item.label}</Text>
                  {item.badge && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{item.badge}</Text>
                    </View>
                  )}
                  <Feather name="chevron-right" size={16} color={C.textMuted} />
                </Pressable>
                {i < 3 && <View style={styles.settingsDivider} />}
              </React.Fragment>
            ))}
          </View>
        </View>

        {/* Logout */}
        <Pressable onPress={handleLogout} style={styles.logoutBtn}>
          <Feather name="log-out" size={18} color={C.danger} />
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>

        <Text style={styles.version}>BitFarm v1.0.0 · Digital Mining Rewards</Text>
      </ScrollView>

      {/* Notifications Modal */}
      <Modal visible={notifVisible} transparent animationType="slide" onRequestClose={() => setNotifVisible(false)}>
        <Pressable style={styles.overlay} onPress={() => setNotifVisible(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Notifications</Text>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 480 }}>
              {notifications.length === 0 ? (
                <View style={{ alignItems: "center", paddingVertical: 40 }}>
                  <Feather name="bell-off" size={40} color={C.textMuted} />
                  <Text style={{ color: C.textMuted, marginTop: 12, fontFamily: "Inter_400Regular" }}>No notifications yet</Text>
                </View>
              ) : (
                notifications.map((n: any) => (
                  <View key={n.id} style={[styles.notifItem, !n.read && styles.notifUnread]}>
                    <View style={styles.notifIcon}>
                      <Feather name="bell" size={16} color={n.read ? C.textMuted : C.gold} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.notifTitle, !n.read && { color: "#ffffff" }]}>{n.title}</Text>
                      <Text style={styles.notifBody}>{n.body}</Text>
                      <Text style={styles.notifTime}>{new Date(n.sent_at).toLocaleDateString()}</Text>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Edit Name Modal */}
      <Modal visible={editVisible} transparent animationType="slide" onRequestClose={() => setEditVisible(false)}>
        <Pressable style={styles.overlay} onPress={() => setEditVisible(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Edit Name</Text>
            <View style={styles.inputRow}>
              <Feather name="user" size={18} color={C.gold} />
              <TextInput
                style={styles.input}
                value={newName}
                onChangeText={setNewName}
                placeholder="Enter your full name"
                placeholderTextColor={C.textMuted}
                autoCapitalize="words"
              />
            </View>
            <Pressable onPress={handleUpdateName} disabled={updateProfile.isPending} style={styles.saveBtn}>
              <LinearGradient colors={[C.gold, C.orange]} style={styles.saveBtnGrad}>
                {updateProfile.isPending ? <ActivityIndicator color="#0a0a1a" /> : <Text style={styles.saveBtnText}>Save Changes</Text>}
              </LinearGradient>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a1a" },
  header: { margin: 16, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "rgba(240,165,0,0.1)" },
  avatarRow: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 20 },
  avatar: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
  name: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#ffffff" },
  phone: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)" },
  refRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  refCode: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#f0a500" },
  editBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: "rgba(240,165,0,0.3)", alignItems: "center", justifyContent: "center" },
  notifDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#f44336", position: "absolute", top: -2, right: -2 },
  profileStats: { flexDirection: "row", alignItems: "center" },
  profileStat: { flex: 1, alignItems: "center" },
  profileStatValue: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#ffffff", marginBottom: 2 },
  profileStatLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.4)" },
  statDivider: { width: 1, height: 40, backgroundColor: "rgba(255,255,255,0.07)" },
  section: { marginHorizontal: 16, marginBottom: 20 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#ffffff", marginBottom: 12 },
  emptyBadges: { alignItems: "center", gap: 8, paddingVertical: 20 },
  emptyText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", textAlign: "center" },
  badgeChip: { alignItems: "center", gap: 6, backgroundColor: "#111225", borderRadius: 14, padding: 14, borderWidth: 1, borderColor: "rgba(240,165,0,0.15)", width: 90 },
  badgeIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  badgeName: { fontSize: 11, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.7)", textAlign: "center" },
  settingsCard: { backgroundColor: "#111225", borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  settingsRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  settingsIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  settingsLabel: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium", color: "#ffffff" },
  badge: { backgroundColor: "#f44336", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { fontSize: 11, fontFamily: "Inter_700Bold", color: "#ffffff" },
  settingsDivider: { height: 1, backgroundColor: "rgba(255,255,255,0.07)", marginLeft: 66 },
  logoutBtn: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, backgroundColor: "rgba(244,67,54,0.08)", borderRadius: 14, padding: 16, borderWidth: 1, borderColor: "rgba(244,67,54,0.15)", marginBottom: 12 },
  logoutText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#f44336" },
  version: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.2)", textAlign: "center", paddingBottom: 20 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#0f0f24", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  handle: { width: 40, height: 4, backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 2, alignSelf: "center", marginBottom: 20 },
  sheetTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: "#ffffff", marginBottom: 20 },
  notifItem: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 12, marginBottom: 8, backgroundColor: "rgba(255,255,255,0.02)" },
  notifUnread: { backgroundColor: "rgba(240,165,0,0.06)", borderWidth: 1, borderColor: "rgba(240,165,0,0.12)" },
  notifIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(240,165,0,0.1)", alignItems: "center", justifyContent: "center" },
  notifTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "rgba(255,255,255,0.6)", marginBottom: 3 },
  notifBody: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.5)", lineHeight: 18 },
  notifTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.3)", marginTop: 4 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#111225", borderRadius: 14, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  input: { flex: 1, fontSize: 16, fontFamily: "Inter_400Regular", color: "#ffffff" },
  saveBtn: { borderRadius: 16, overflow: "hidden" },
  saveBtnGrad: { paddingVertical: 18, alignItems: "center" },
  saveBtnText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#0a0a1a" },
});
