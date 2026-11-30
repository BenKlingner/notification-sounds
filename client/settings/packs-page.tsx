import type { PluginTheme } from "@getpaseo/plugin";
import { Modal, SettingsCard, SettingsInput, SettingsRow, SettingsSection, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SOUND_EVENTS, SOUND_EVENT_IDS } from "../../shared/events";
import {
  addPack,
  applyPack,
  currentSoundsAsPack,
  deletePack,
  duplicatePack,
  mutedAt,
  overridesAt,
  type PackTarget,
  packUses,
  type PackUses,
} from "../../shared/pack-actions";
import type { SoundPack, SoundSettings } from "../../shared/settings";
import { errorMessage, PageIntro, type SoundCatalog, type SoundSettingsPageProps, useSoundCatalog } from "./common";
import { Badge, Button, ButtonRow, ConfirmDialog, type ConfirmRequest, usePlayThrough } from "./controls";
import { type PackOption, packOptions } from "./pack-chooser";
import { SoundPicker } from "./sound-picker";
import { useTargets } from "./targets";

const UNSET = "unset";

function describeUses(uses: PackUses): string | null {
  const parts: string[] = [];
  if (uses.everywhere) parts.push("everywhere");
  const count = (n: number, noun: string) => (n ? parts.push(`${n} ${noun}${n === 1 ? "" : "s"}`) : 0);
  count(uses.projects.length, "project");
  count(uses.groups.length, "group");
  count(uses.providers.length, "provider");
  return parts.length ? `Used ${parts.join(", ")}` : null;
}

export function PacksPage(props: SoundSettingsPageProps) {
  const { values, save, player, theme, layout } = props;
  const catalog = useSoundCatalog();
  const toast = useToast();
  const playThrough = usePlayThrough(player, values.volume);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [applying, setApplying] = useState<PackOption | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const compact = layout.compact;
  const onError = (error: unknown) => toast.error(`Could not play sound: ${errorMessage(error)}`);

  const create = (pack: SoundPack) => {
    const result = addPack(values, pack);
    save(result.settings);
    setEditing(result.id);
  };

  /** Applies a pack, confirming first when it would replace sounds set at the target. */
  const apply = (pack: PackOption, target: PackTarget, label: string) => {
    const replaced = overridesAt(values, target);
    const muted = mutedAt(values, target);
    const run = () => {
      save(applyPack(values, target, pack.id));
      toast.show(`${pack.name} now plays ${label}`, { variant: "success" });
    };
    if (!replaced && !muted) return run();
    const parts = [
      replaced ? `This replaces ${replaced} custom sound${replaced === 1 ? "" : "s"} set ${label} with the pack's sounds.` : "",
      muted ? `Sounds ${label} are muted now; this unmutes them.` : "",
    ];
    setConfirm({
      title: `Use ${pack.name} ${label}?`,
      message: parts.filter(Boolean).join(" "),
      confirmLabel: `Use ${pack.name}`,
      onConfirm: run,
    });
  };

  const remove = (pack: PackOption) => {
    const uses = packUses(values, pack.id);
    const used = describeUses(uses);
    setConfirm({
      title: `Delete ${pack.name}?`,
      message: used
        ? `${used.replace("Used", "It is used")}. Those places fall back to the next layer, such as a project's group, a provider rule, or the Sounds tab; "everywhere" goes back to the Default pack.`
        : "This pack is not used anywhere.",
      confirmLabel: "Delete pack",
      danger: true,
      onConfirm: () => save(deletePack(values, pack.id)),
    });
  };

  const options = packOptions(values);
  const builtin = options.filter((pack) => pack.builtin);
  const mine = options.filter((pack) => !pack.builtin);

  const card = (pack: PackOption) => {
    const uses = packUses(values, pack.id);
    const used = describeUses(uses);
    const playing = playThrough.playing === pack.id;
    const isDefaults = values.defaultsPack === pack.id;
    return (
      <SettingsCard key={pack.id}>
        <View style={{ padding: 16, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "600" }}>{pack.name}</Text>
            {used ? <Badge label={used} theme={theme} tone="accent" /> : null}
          </View>
          {pack.description ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 18 }}>{pack.description}</Text>
          ) : null}
          <ButtonRow>
            <Button
              label={playing ? "Stop" : "Play through"}
              icon={playing ? "Square" : "Play"}
              theme={theme}
              compact={compact}
              onPress={() => (playing ? playThrough.stop() : void playThrough.play(pack.id, pack.sounds, onError))}
            />
            <Button
              label={isDefaults ? "Used everywhere" : "Use everywhere"}
              icon={isDefaults ? "Check" : "Globe"}
              variant={isDefaults ? "ghost" : "primary"}
              disabled={isDefaults}
              theme={theme}
              compact={compact}
              onPress={() => apply(pack, { kind: "everywhere" }, "everywhere")}
            />
            <Button label="Apply to…" icon="Target" theme={theme} compact={compact} onPress={() => setApplying(pack)} />
            <Button
              label="Duplicate"
              icon="Copy"
              variant="ghost"
              theme={theme}
              compact={compact}
              onPress={() => {
                const copy = duplicatePack(values, pack.id, `${pack.name.slice(0, 75)} copy`);
                if (copy) create(copy);
              }}
            />
            {pack.builtin ? null : (
              <>
                <Button
                  label={editing === pack.id ? "Done" : "Edit"}
                  icon={editing === pack.id ? "Check" : "Pencil"}
                  variant="ghost"
                  theme={theme}
                  compact={compact}
                  onPress={() => setEditing(editing === pack.id ? null : pack.id)}
                />
                <Button label="Delete" icon="Trash2" variant="ghost" theme={theme} compact={compact} onPress={() => remove(pack)} />
              </>
            )}
          </ButtonRow>
        </View>
        {editing === pack.id ? <PackEditor {...props} catalog={catalog} packId={pack.id} pack={values.packs[pack.id]!} /> : null}
      </SettingsCard>
    );
  };

  return (
    <View style={{ gap: compact ? 16 : 24 }}>
      <PageIntro theme={theme}>
        A pack sets a sound for every event. Packs stay linked: edit one and every place that uses it changes.
      </PageIntro>
      <SettingsSection
        title="Your packs"
        trailing={
          <ButtonRow>
            <Button
              label="Save current sounds"
              icon="Save"
              theme={theme}
              compact={compact}
              onPress={() => create(currentSoundsAsPack(values, "My sounds"))}
            />
            <Button label="New pack" icon="Plus" theme={theme} compact={compact} onPress={() => create({ name: "New pack", description: "", sounds: {} })} />
          </ButtonRow>
        }
      >
        {mine.length ? (
          <View style={{ gap: 12 }}>{mine.map(card)}</View>
        ) : (
          <PageIntro theme={theme}>No packs of your own yet. Save your current sounds, start a new pack, or duplicate a built-in one.</PageIntro>
        )}
      </SettingsSection>
      <SettingsSection title="Built-in packs">
        <View style={{ gap: 12 }}>{builtin.map(card)}</View>
      </SettingsSection>

      <ApplyDialog
        pack={applying}
        onClose={() => setApplying(null)}
        onApply={(target, label) => {
          const pack = applying;
          setApplying(null);
          // Let this dialog finish closing first; iOS drops a modal opened while another closes.
          if (pack) setTimeout(() => apply(pack, target, label), 350);
        }}
        values={values}
        theme={theme}
        compact={compact}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} theme={theme} compact={compact} />
    </View>
  );
}

/** Name, description, and one sound per event for a user pack. Sounds save as you pick them. */
function PackEditor({
  values,
  save,
  preview,
  player,
  theme,
  layout,
  catalog,
  packId,
  pack,
}: SoundSettingsPageProps & { catalog: SoundCatalog; packId: string; pack: SoundPack }) {
  const [name, setName] = useState(pack.name);
  const [description, setDescription] = useState(pack.description);
  const update = (patch: Partial<SoundPack>) => save({ ...values, packs: { ...values.packs, [packId]: { ...pack, ...patch } } });
  const dirty = name.trim() !== pack.name || description.trim() !== pack.description;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      <SettingsInput label="Name" initialValue={pack.name} onChangeText={setName} />
      <SettingsInput label="Description" initialValue={pack.description} placeholder="Optional" onChangeText={setDescription} />
      {dirty ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <ButtonRow>
            <Button
              label="Save name"
              variant="primary"
              disabled={!name.trim()}
              theme={theme}
              compact={layout.compact}
              onPress={() => update({ name: name.trim().slice(0, 80), description: description.trim().slice(0, 300) })}
            />
          </ButtonRow>
        </View>
      ) : null}
      {SOUND_EVENT_IDS.map((event) => {
        const value = pack.sounds[event] ?? UNSET;
        const missing = value !== UNSET && !catalog.has(value) && !catalog.custom.isPending;
        return (
          <SettingsRow key={event} label={SOUND_EVENTS[event].label} error={missing ? "This sound is no longer available." : null}>
            <SoundPicker
              title={`${pack.name}: ${SOUND_EVENTS[event].label}`}
              value={value}
              onChange={(next) => {
                const sounds = { ...pack.sounds };
                if (next === UNSET) delete sounds[event];
                else sounds[event] = next;
                update({ sounds });
              }}
              catalog={catalog}
              player={player}
              preview={preview}
              theme={theme}
              compact={layout.compact}
              choices={[{ value: UNSET, label: "Not set", hint: "Falls through to the next layer" }]}
            />
          </SettingsRow>
        );
      })}
    </View>
  );
}

/** Picks where a pack applies: everywhere, a project, a group, or a provider. */
function ApplyDialog({
  pack,
  onClose,
  onApply,
  values,
  theme,
  compact,
}: {
  pack: PackOption | null;
  onClose(): void;
  onApply(target: PackTarget, label: string): void;
  values: SoundSettings;
  theme: PluginTheme;
  compact: boolean;
}) {
  const projects = useTargets("project");
  const providers = useTargets("provider");
  const [filter, setFilter] = useState("");
  useEffect(() => {
    if (!pack) setFilter("");
  }, [pack]);
  const needle = filter.trim().toLowerCase();
  const matches = (name: string) => !needle || name.toLowerCase().includes(needle);
  const { colors } = theme;

  const row = (key: string, title: string, detail: string | undefined, current: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      onPress={onPress}
      style={{ paddingHorizontal: 14, paddingVertical: compact ? 12 : 9, borderRadius: 8, backgroundColor: colors.surface1, gap: 2 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: colors.foreground, fontSize: 14, flex: 1 }} numberOfLines={1}>
          {title}
        </Text>
        {current ? <Badge label="Using it" theme={theme} tone="accent" /> : null}
      </View>
      {detail ? (
        <Text style={{ color: colors.foregroundMuted, fontSize: 12 }} numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
  const heading = (title: string) => <Text style={{ color: colors.foregroundMuted, fontSize: 12, marginTop: 8 }}>{title.toUpperCase()}</Text>;
  const groups = Object.entries(values.projectGroups).filter(([, group]) => matches(group.name));

  return (
    <Modal title={pack ? `Apply ${pack.name} to…` : ""} open={pack !== null} onOpenChange={(open) => !open && onClose()}>
      <Modal.Content contentContainerStyle={{ padding: compact ? 12 : 16, gap: 6 }}>
        <SettingsInput key={pack?.id ?? "closed"} label="Find" placeholder="Project, group, or provider" onChangeText={setFilter} />
        {row("everywhere", "Everywhere", "The default for every event", values.defaultsPack === pack?.id, () => onApply({ kind: "everywhere" }, "everywhere"))}
        {groups.length ? heading("Groups") : null}
        {groups.map(([id, group]) =>
          row(`g:${id}`, group.name || "Unnamed group", `${group.projectIds.length} project${group.projectIds.length === 1 ? "" : "s"}`, group.pack === pack?.id, () =>
            onApply({ kind: "group", id }, `in ${group.name || "this group"}`),
          ),
        )}
        {heading("Projects")}
        {projects.isPending ? <Text style={{ color: colors.foregroundMuted }}>Loading…</Text> : null}
        {(projects.data ?? [])
          .filter((target) => matches(target.name))
          .map((target) =>
            row(`p:${target.id}`, target.name, target.detail, values.projectRules[target.id]?.pack === pack?.id, () =>
              onApply({ kind: "project", id: target.id, name: target.name }, `in ${target.name}`),
            ),
          )}
        {heading("Providers")}
        {(providers.data ?? [])
          .filter((target) => matches(target.name))
          .map((target) =>
            row(`v:${target.id}`, target.name, target.detail, values.providerRules[target.id]?.pack === pack?.id, () =>
              onApply({ kind: "provider", id: target.id, name: target.name }, `for ${target.name}`),
            ),
          )}
      </Modal.Content>
    </Modal>
  );
}
