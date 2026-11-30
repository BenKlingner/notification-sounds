import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { SOUND_EVENT_IDS, type SoundEventId } from "../../shared/events";
import type { SoundPlayer } from "../player";

type Variant = "primary" | "secondary" | "danger" | "ghost";

/** A small text button with an optional icon, sized for touch on compact layouts. */
export function Button({
  label,
  icon,
  onPress,
  theme,
  compact,
  variant = "secondary",
  disabled,
  accessibilityLabel,
}: {
  label: string;
  icon?: string;
  onPress(): void;
  theme: PluginTheme;
  compact: boolean;
  variant?: Variant;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = theme;
  const background =
    variant === "primary" ? colors.accent : variant === "danger" ? colors.statusDanger : variant === "ghost" ? "transparent" : colors.surface1;
  const foreground = variant === "primary" || variant === "danger" ? colors.accentForeground : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: compact ? 9 : 6,
        borderRadius: 8,
        borderWidth: variant === "secondary" ? 1 : 0,
        borderColor: colors.border,
        backgroundColor: background,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon ? <Icon name={icon} size={14} color={foreground} /> : null}
      <Text style={{ color: foreground, fontSize: 13, fontWeight: variant === "primary" ? "500" : "400" }}>{label}</Text>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

/** A row of mutually exclusive options, like a segmented control. */
export function Segmented<Value extends string>({
  options,
  value,
  onChange,
  theme,
  compact,
}: {
  options: readonly { value: Value; label: string; icon?: string }[];
  value: Value;
  onChange(value: Value): void;
  theme: PluginTheme;
  compact: boolean;
}) {
  const { colors } = theme;
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: "row", alignSelf: "flex-start", borderRadius: 8, borderWidth: 1, borderColor: colors.border, overflow: "hidden" }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: compact ? 9 : 6,
              backgroundColor: active ? colors.accent : colors.surface1,
            }}
          >
            {option.icon ? <Icon name={option.icon} size={14} color={active ? colors.accentForeground : colors.foregroundMuted} /> : null}
            <Text style={{ fontSize: 13, color: active ? colors.accentForeground : colors.foreground }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A themed on/off switch for custom rows. */
export function ThemedSwitch({
  value,
  onValueChange,
  theme,
  label,
  disabled,
}: {
  value: boolean;
  onValueChange(value: boolean): void;
  theme: PluginTheme;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={onValueChange}
      trackColor={{ false: theme.colors.border, true: theme.colors.accent }}
      thumbColor={value ? theme.colors.accentForeground : theme.colors.foregroundMuted}
    />
  );
}

/** A small rounded label, for example "In use" or "Built in". */
export function Badge({ label, theme, tone = "muted" }: { label: string; theme: PluginTheme; tone?: "muted" | "accent" }) {
  const color = tone === "accent" ? theme.colors.accent : theme.colors.foregroundMuted;
  return (
    <View style={{ borderRadius: 999, borderWidth: 1, borderColor: color, paddingHorizontal: 8, paddingVertical: 1 }}>
      <Text style={{ color, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm(): void;
}

/** A confirmation dialog driven by a request; null closes it. */
export function ConfirmDialog({
  request,
  onClose,
  theme,
  compact,
}: {
  request: ConfirmRequest | null;
  onClose(): void;
  theme: PluginTheme;
  compact: boolean;
}) {
  return (
    <Modal title={request?.title ?? ""} open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <Modal.Content>
        <Text style={{ color: theme.colors.foreground, fontSize: 14, lineHeight: 20 }}>{request?.message}</Text>
        <ButtonRow>
          <Button
            label={request?.confirmLabel ?? "OK"}
            variant={request?.danger ? "danger" : "primary"}
            theme={theme}
            compact={compact}
            onPress={() => {
              request?.onConfirm();
              onClose();
            }}
          />
          <Button label="Cancel" theme={theme} compact={compact} onPress={onClose} />
        </ButtonRow>
      </Modal.Content>
    </Modal>
  );
}

/** Order for "play through": what needs you first, then results, then activity. */
export const PLAY_THROUGH_ORDER: readonly SoundEventId[] = [
  "permission",
  "question",
  "plan",
  "finished",
  "error",
  ...SOUND_EVENT_IDS.filter((id) => !["permission", "question", "plan", "finished", "error"].includes(id)),
];

/**
 * Plays a set of event sounds one after another. Paseo cannot stop audio that has started, so
 * Stop ends the sequence after the current sound.
 */
export function usePlayThrough(player: SoundPlayer, volume: number) {
  const [playing, setPlaying] = useState<string | null>(null);
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );
  const stop = () => {
    run.current++;
    setPlaying(null);
  };
  const play = async (key: string, sounds: Partial<Record<SoundEventId, string>>, onError?: (error: unknown) => void) => {
    const mine = ++run.current;
    setPlaying(key);
    try {
      for (const event of PLAY_THROUGH_ORDER) {
        const ref = sounds[event];
        if (!ref || ref === "none") continue;
        if (run.current !== mine) return;
        await player.play(ref, volume, false);
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    } catch (error) {
      onError?.(error);
    } finally {
      if (run.current === mine) setPlaying(null);
    }
  };
  return { playing, play, stop };
}
