import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { BUILTIN_PACKS } from "../../shared/packs";
import type { SoundPack, SoundSettings } from "../../shared/settings";
import type { SoundPlayer } from "../player";
import { usePlayThrough } from "./controls";

export interface PackOption extends SoundPack {
  id: string;
  builtin: boolean;
}

/** Built-in packs first, then the host's user packs by name. */
export function packOptions(settings: SoundSettings): PackOption[] {
  const user = Object.entries(settings.packs)
    .map(([id, pack]) => ({ ...pack, id, builtin: false }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...BUILTIN_PACKS.map((pack) => ({ ...pack, builtin: true })), ...user];
}

/** A list of packs with a play-through button on each; picking one closes the dialog. */
export function PackChooser({
  title,
  open,
  onClose,
  onPick,
  current,
  values,
  player,
  theme,
  compact,
  onError,
}: {
  title: string;
  open: boolean;
  onClose(): void;
  onPick(packId: string): void;
  current?: string;
  values: SoundSettings;
  player: SoundPlayer;
  theme: PluginTheme;
  compact: boolean;
  onError(error: unknown): void;
}) {
  const playThrough = usePlayThrough(player, values.volume);
  const { colors } = theme;
  return (
    <Modal
      title={title}
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          playThrough.stop();
          onClose();
        }
      }}
    >
      <Modal.Content contentContainerStyle={{ padding: compact ? 12 : 16, gap: 8 }}>
        {packOptions(values).map((pack) => {
          const selected = pack.id === current;
          const playing = playThrough.playing === pack.id;
          return (
            <View
              key={pack.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: colors.surface1,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Use ${pack.name}`}
                onPress={() => {
                  playThrough.stop();
                  onPick(pack.id);
                }}
                style={{ flex: 1, paddingVertical: compact ? 12 : 10, paddingLeft: 14, gap: 2 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: "500" }}>{pack.name}</Text>
                  {selected ? <Icon name="Check" size={14} color={colors.accent} /> : null}
                </View>
                {pack.description ? (
                  <Text style={{ color: colors.foregroundMuted, fontSize: 12 }} numberOfLines={2}>
                    {pack.description}
                  </Text>
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={playing ? `Stop playing ${pack.name}` : `Play through ${pack.name}`}
                hitSlop={6}
                onPress={() => (playing ? playThrough.stop() : void playThrough.play(pack.id, pack.sounds, onError))}
                style={{ padding: 12 }}
              >
                <Icon name={playing ? "Square" : "Play"} size={16} color={playing ? colors.accent : colors.foregroundMuted} />
              </Pressable>
            </View>
          );
        })}
      </Modal.Content>
    </Modal>
  );
}
