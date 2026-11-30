import { Icon, SettingsCard, SettingsSection, useToast } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SOUND_EVENTS, type SoundEventId } from "../../shared/events";
import { applyPack, isUntouched, overridesAt } from "../../shared/pack-actions";
import { setEventEnabled, setEventSound } from "../../shared/rule-actions";
import { BUILTIN_PACKS, DEFAULT_PACK_ID, findPack, packSound } from "../../shared/packs";
import type { SoundSettings } from "../../shared/settings";
import { errorMessage, PageIntro, type SoundSettingsPageProps, useSoundCatalog } from "./common";
import { Button, ButtonRow, ConfirmDialog, type ConfirmRequest, ThemedSwitch, usePlayThrough } from "./controls";
import { PackChooser } from "./pack-chooser";
import { SoundPicker } from "./sound-picker";

const FROM_PACK = "pack";

const GROUPS: { title: string; events: SoundEventId[]; collapsible?: boolean }[] = [
  { title: "Needs you", events: ["permission", "question", "plan"] },
  { title: "Done", events: ["finished", "error"] },
  { title: "More events", events: ["turnStarted", "agentCreated", "agentArchived"], collapsible: true },
];

export function SoundsPage({ values, save, preview, player, theme, layout }: SoundSettingsPageProps) {
  const catalog = useSoundCatalog();
  const toast = useToast();
  const [choosing, setChoosing] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [showMore, setShowMore] = useState(() =>
    GROUPS[2].events.some((id) => values.events[id].enabled),
  );
  const playThrough = usePlayThrough(player, values.volume);
  const onError = (error: unknown) => toast.error(`Could not play sound: ${errorMessage(error)}`);
  const compact = layout.compact;
  const { colors } = theme;

  const pack = findPack(values, values.defaultsPack) ?? BUILTIN_PACKS[0];
  const custom = overridesAt(values, { kind: "everywhere" });
  /** The pack's sound for an event, falling back to the Default pack like the resolver does. */
  const packSoundOf = (event: SoundEventId) =>
    packSound(values, values.defaultsPack, event) ?? packSound(values, DEFAULT_PACK_ID, event) ?? SOUND_EVENTS[event].defaultSound;
  const currentSounds = useMemo(
    () =>
      Object.fromEntries(
        (Object.keys(values.events) as SoundEventId[]).map((event) => [
          event,
          values.events[event].enabled ? (values.events[event].sound ?? packSoundOf(event)) : "none",
        ]),
      ),
    [values],
  );


  const applyEverywhere = (packId: string, extra: Partial<SoundSettings> = {}) => {
    const apply = () => save({ ...applyPack(values, { kind: "everywhere" }, packId), ...extra });
    if (custom === 0) return apply();
    const name = findPack(values, packId)?.name ?? "this pack";
    setConfirm({
      title: `Use ${name} everywhere?`,
      message: `${custom} event${custom === 1 ? " has its" : "s have their"} own sound. Using ${name} replaces ${custom === 1 ? "it" : "them"} with the pack's sounds. Project, group, and provider rules stay as they are.`,
      confirmLabel: `Use ${name}`,
      onConfirm: apply,
    });
  };

  const showWelcome = !values.onboardingDismissed && isUntouched(values);

  const styles = {
    packName: { color: colors.foreground, fontSize: 16, fontWeight: "600" as const },
    packDetail: { color: colors.foregroundMuted, fontSize: 13, lineHeight: 18 },
    row: {
      flexDirection: compact ? ("column" as const) : ("row" as const),
      alignItems: compact ? ("stretch" as const) : ("center" as const),
      gap: compact ? 8 : 12,
      paddingHorizontal: 16,
      paddingVertical: compact ? 12 : 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    label: { color: colors.foreground, fontSize: 14 },
    origin: { color: colors.foregroundMuted, fontSize: 12, marginTop: 1 },
  };

  const eventRow = (id: SoundEventId, first: boolean) => {
    const info = SOUND_EVENTS[id];
    const config = values.events[id];
    const fromPack = packSoundOf(id);
    const own = config.sound !== undefined && config.sound !== fromPack;
    const value = own ? config.sound! : FROM_PACK;
    const origin = !config.enabled ? "Off" : own ? "Custom sound" : `From ${pack.name}`;
    const missing = own && !catalog.has(config.sound!) && !catalog.custom.isPending;
    return (
      <View key={id} style={[styles.row, first && { borderTopWidth: 0 }]}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{info.label}</Text>
            <Text style={[styles.origin, missing && { color: colors.statusDanger }]}>
              {missing ? "This sound is no longer available" : origin}
            </Text>
          </View>
          {compact ? (
            <ThemedSwitch label={info.label} value={config.enabled} theme={theme} onValueChange={(enabled) => save(setEventEnabled(values, id, enabled))} />
          ) : null}
        </View>
        <SoundPicker
          title={`Sound for ${info.label}`}
          value={value}
          onChange={(next) => save(setEventSound(values, id, next === FROM_PACK ? undefined : next))}
          catalog={catalog}
          player={player}
          preview={preview}
          theme={theme}
          compact={compact}
          disabled={!config.enabled}
          choices={[{ value: FROM_PACK, label: `${pack.name}: ${catalog.labelOf(fromPack)}`, hint: "Follow the pack" }]}
          previewFallback={fromPack}
        />
        {compact ? null : (
          <ThemedSwitch label={info.label} value={config.enabled} theme={theme} onValueChange={(enabled) => save(setEventEnabled(values, id, enabled))} />
        )}
      </View>
    );
  };

  return (
    <View style={{ gap: compact ? 16 : 24 }}>
      {showWelcome ? (
        <SettingsCard>
          <View style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="Sparkles" size={16} color={colors.accent} />
              <Text style={styles.packName}>Pick a sound pack</Text>
            </View>
            <Text style={styles.packDetail}>
              A pack sets the sound for every event at once. Listen to a few, then fine-tune single events below.
            </Text>
            <ButtonRow>
              <Button label="Browse packs" icon="Library" variant="primary" theme={theme} compact={compact} onPress={() => setChoosing(true)} />
              <Button label="Keep Default" theme={theme} compact={compact} onPress={() => save({ ...values, onboardingDismissed: true })} />
            </ButtonRow>
          </View>
        </SettingsCard>
      ) : null}

      <SettingsSection title="Sound pack">
        <SettingsCard>
          <View style={{ padding: 16, gap: 10 }}>
            <Text style={styles.packName}>{pack.name}</Text>
            {pack.description ? <Text style={styles.packDetail}>{pack.description}</Text> : null}
            {custom ? (
              <Text style={styles.packDetail}>
                {custom} event{custom === 1 ? " uses its" : "s use their"} own sound.
              </Text>
            ) : null}
            <ButtonRow>
              <Button label="Change pack" icon="Library" theme={theme} compact={compact} onPress={() => setChoosing(true)} />
              <Button
                label={playThrough.playing ? "Stop" : "Play through"}
                icon={playThrough.playing ? "Square" : "Play"}
                theme={theme}
                compact={compact}
                onPress={() => (playThrough.playing ? playThrough.stop() : void playThrough.play("current", currentSounds, onError))}
              />
              {custom ? (
                <Button label="Use pack sounds" icon="RotateCcw" variant="ghost" theme={theme} compact={compact} onPress={() => applyEverywhere(values.defaultsPack)} />
              ) : null}
            </ButtonRow>
          </View>
        </SettingsCard>
      </SettingsSection>

      <PageIntro theme={theme}>Project, group, and provider rules can change these on the Rules tab.</PageIntro>

      {GROUPS.map((group) => {
        const open = !group.collapsible || showMore;
        return (
          <SettingsSection
            key={group.title}
            title={group.title}
            trailing={
              group.collapsible ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${open ? "Hide" : "Show"} more events`}
                  onPress={() => setShowMore((value) => !value)}
                  hitSlop={6}
                  style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
                >
                  <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>{open ? "Hide" : "Show"}</Text>
                  <Icon name={open ? "ChevronUp" : "ChevronDown"} size={14} color={colors.foregroundMuted} />
                </Pressable>
              ) : undefined
            }
          >
            {open ? <SettingsCard>{group.events.map((id, index) => eventRow(id, index === 0))}</SettingsCard> : null}
          </SettingsSection>
        );
      })}

      <PackChooser
        title="Choose a sound pack"
        open={choosing}
        onClose={() => setChoosing(false)}
        onPick={(packId) => {
          setChoosing(false);
          // Let the chooser finish closing first; iOS drops a modal opened while another closes.
          setTimeout(() => applyEverywhere(packId, { onboardingDismissed: true }), 350);
        }}
        current={values.defaultsPack}
        values={values}
        player={player}
        theme={theme}
        compact={compact}
        onError={onError}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} theme={theme} compact={compact} />
    </View>
  );
}
