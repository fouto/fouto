import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AppleHealthKit, {
  HealthKitPermissions,
  HealthValue,
} from "react-native-health";

// ─── Config ──────────────────────────────────────────────────────────────────
// Remplace par l'URL de ton backend (ex: https://fouto.com ou http://192.168.x.x:3000 en local)
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://your-backend.com";

const PERMISSIONS: HealthKitPermissions = {
  permissions: {
    read: [
      AppleHealthKit.Constants.Permissions.RestingHeartRate,
      AppleHealthKit.Constants.Permissions.SleepAnalysis,
    ],
    write: [],
  },
};

// ─── Types ────────────────────────────────────────────────────────────────────
type SyncStatus = "idle" | "sending" | "success" | "error";

interface HealthData {
  restingHeartRate: number | null;
  sleepHours: number | null;
  capturedAt: string | null;
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [healthData, setHealthData] = useState<HealthData>({
    restingHeartRate: null,
    sleepHours: null,
    capturedAt: null,
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [syncError, setSyncError] = useState<string | null>(null);

  // ── Step 1: Authorize ─────────────────────────────────────────────────────
  function handleAuthorize() {
    if (Platform.OS !== "ios") {
      Alert.alert("iOS uniquement", "HealthKit n'est disponible que sur iPhone.");
      return;
    }

    AppleHealthKit.initHealthKit(PERMISSIONS, (err) => {
      if (err) {
        setPermissionGranted(false);
        Alert.alert("Accès refusé", "Active l'accès dans Réglages > Santé > Fouto Health.");
        return;
      }
      setPermissionGranted(true);
    });
  }

  // ── Step 2: Read data ─────────────────────────────────────────────────────
  function handleReadData() {
    if (!permissionGranted) {
      Alert.alert("Autorise d'abord Apple Santé.");
      return;
    }

    setLoading(true);
    setSyncStatus("idle");

    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const options = { startDate: yesterday.toISOString(), endDate: now.toISOString() };

    let rhr: number | null = null;
    let sleep: number | null = null;

    // Read resting heart rate
    AppleHealthKit.getRestingHeartRateSamples(options, (err: string, results: HealthValue[]) => {
      if (!err && results.length > 0) {
        rhr = results[results.length - 1].value;
      }

      // Read sleep (read last 2 days to ensure we catch last night)
      const sleepStart = new Date(now);
      sleepStart.setDate(sleepStart.getDate() - 2);
      const sleepOptions = { startDate: sleepStart.toISOString(), endDate: now.toISOString() };

      AppleHealthKit.getSleepSamples(sleepOptions, (sleepErr: string, sleepResults: HealthValue[]) => {
        if (!sleepErr && sleepResults.length > 0) {
          // Sum asleep samples in hours (Apple returns start/end in ISO strings)
          const asleepSamples = (sleepResults as any[]).filter(
            (s) => s.value === "ASLEEP" || s.value === "ASLEEP_CORE" || s.value === "ASLEEP_DEEP" || s.value === "ASLEEP_REM" || s.value === 3 || s.value === 4 || s.value === 5 || s.value === 6
          );

          if (asleepSamples.length > 0) {
            const totalMs = asleepSamples.reduce((sum: number, s: any) => {
              const start = new Date(s.startDate).getTime();
              const end = new Date(s.endDate).getTime();
              return sum + (end - start);
            }, 0);
            sleep = Math.round((totalMs / 3_600_000) * 10) / 10;
          } else if (sleepResults.length > 0) {
            // Fallback: use raw value if it looks like hours
            const raw = sleepResults[sleepResults.length - 1].value;
            if (typeof raw === "number" && raw > 0 && raw < 24) {
              sleep = Math.round(raw * 10) / 10;
            }
          }
        }

        setHealthData({
          restingHeartRate: rhr,
          sleepHours: sleep,
          capturedAt: now.toISOString(),
        });
        setLoading(false);
      });
    });
  }

  // ── Step 3: Send to backend ───────────────────────────────────────────────
  async function handleSend() {
    if (!healthData.capturedAt) {
      Alert.alert("Lis d'abord les données.");
      return;
    }

    setSyncStatus("sending");
    setSyncError(null);

    const payload = {
      source: "apple_health",
      restingHeartRate: healthData.restingHeartRate ?? undefined,
      sleepHours: healthData.sleepHours ?? undefined,
      capturedAt: healthData.capturedAt,
    };

    try {
      const res = await fetch(`${API_URL}/api/health/apple-sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Erreur ${res.status}: ${text}`);
      }

      setSyncStatus("success");
    } catch (err: any) {
      setSyncStatus("error");
      setSyncError(err?.message ?? "Erreur inconnue");
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Fouto Health Sync</Text>

        {/* ── Section: Permissions ── */}
        <Section title="Apple Santé">
          <StatusRow
            label="Permission"
            value={
              permissionGranted === null
                ? "—"
                : permissionGranted
                ? "Accordée"
                : "Refusée"
            }
            color={
              permissionGranted === null ? "#888" : permissionGranted ? "#4ade80" : "#f87171"
            }
          />
          <Button label="Autoriser Apple Santé" onPress={handleAuthorize} />
        </Section>

        {/* ── Section: Data ── */}
        <Section title="Données">
          {loading ? (
            <ActivityIndicator color="#4ade80" style={{ marginVertical: 12 }} />
          ) : (
            <>
              <StatusRow
                label="FC au repos"
                value={healthData.restingHeartRate != null ? `${healthData.restingHeartRate} bpm` : "—"}
              />
              <StatusRow
                label="Sommeil"
                value={healthData.sleepHours != null ? `${healthData.sleepHours} h` : "—"}
              />
              <StatusRow
                label="Capturé le"
                value={
                  healthData.capturedAt
                    ? new Date(healthData.capturedAt).toLocaleString("fr-FR")
                    : "—"
                }
              />
            </>
          )}
          <Button
            label="Lire les données"
            onPress={handleReadData}
            disabled={!permissionGranted || loading}
          />
        </Section>

        {/* ── Section: Sync ── */}
        <Section title="Sync backend">
          <StatusRow
            label="Statut"
            value={
              syncStatus === "idle"
                ? "—"
                : syncStatus === "sending"
                ? "Envoi..."
                : syncStatus === "success"
                ? "Envoyé ✓"
                : `Erreur`
            }
            color={
              syncStatus === "success"
                ? "#4ade80"
                : syncStatus === "error"
                ? "#f87171"
                : "#888"
            }
          />
          {syncStatus === "error" && syncError && (
            <Text style={styles.errorDetail}>{syncError}</Text>
          )}
          <Button
            label={syncStatus === "sending" ? "Envoi en cours..." : "Envoyer à mon site"}
            onPress={handleSend}
            disabled={!healthData.capturedAt || syncStatus === "sending"}
          />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function StatusRow({
  label,
  value,
  color = "#e5e7eb",
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, { color }]}>{value}</Text>
    </View>
  );
}

function Button({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.button, disabled && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#0f0f0f",
  },
  scroll: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#f9fafb",
    marginBottom: 28,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  section: {
    backgroundColor: "#1a1a1a",
    borderRadius: 14,
    padding: 16,
    marginBottom: 18,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#9ca3af",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rowLabel: {
    fontSize: 15,
    color: "#9ca3af",
  },
  rowValue: {
    fontSize: 15,
    fontWeight: "600",
    color: "#e5e7eb",
  },
  button: {
    backgroundColor: "#2563eb",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 4,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  errorDetail: {
    color: "#f87171",
    fontSize: 12,
    marginTop: -4,
  },
});
