import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal, SettingsCard, SettingsInput, SettingsRow, SettingsSelect, useToast } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SOUND_EVENTS, SOUND_EVENT_IDS, type SoundEventId } from "../../shared/events";
import { DEFAULT_PACK_ID, findPack, packSound } from "../../shared/packs";
import { type RuleBehavior, ruleBehavior, setRuleBehavior, setRuleEvent } from "../../shared/rule-actions";
import { defaultSoundOf } from "../../shared/rules";
import type { ProjectGroup, SoundRule, SoundSettings } from "../../shared/settings";
import { PageIntro, type SoundCatalog, type SoundSettingsPageProps, useSoundCatalog } from "./common";
import { Badge, Button, ButtonRow, ConfirmDialog, type ConfirmRequest, Segmented, ThemedSwitch } from "./controls";
import { packOptions } from "./pack-chooser";
import { SoundPicker } from "./sound-picker";
import { type RuleTarget, useTargets } from "./targets";

const INHERIT = "inherit";

type RuleTab = "projects" | "groups" | "providers";
type Behavior = RuleBehavior;

// Lets a Command Center item open a specific rules tab.
let requestedRuleTab: RuleTab | null = null;
export function requestRuleTab(tab: RuleTab) {
  requestedRuleTab = tab;
}

const BEHAVIOR_OPTIONS: { label: string; value: Behavior }[] = [
  { label: "Use a sound pack", value: "pack" },
  { label: "Pick sounds", value: "custom" },
  { label: "Mute all sounds", value: "muted" },
];


function summarize(settings: SoundSettings, rule: SoundRule | undefined): string {
  if (!rule) return "Default";
  if (rule.mode === "muted") return "Muted";
  const count = Object.keys(rule.events).length;
  const sounds = count ? `${count} custom sound${count === 1 ? "" : "s"}` : "";
  if (rule.pack) {
    const name = findPack(settings, rule.pack)?.name ?? "Missing pack";
    return sounds ? `${name} + ${sounds}` : name;
  }
  return sounds || "Nothing changed";
}

export function RulesPage(props: SoundSettingsPageProps) {
  const { theme, layout } = props;
  const [tab, setTab] = useState<RuleTab>(() => {
    const initial = requestedRuleTab ?? "projects";
    requestedRuleTab = null;
    return initial;
  });
  return (
    <View style={{ gap: layout.compact ? 12 : 16 }}>
      <PageIntro theme={theme}>
        Rules change sounds for specific work. A project rule wins over its group, and a group wins over a provider rule.
      </PageIntro>
      <Segmented<RuleTab>
        value={tab}
        onChange={setTab}
        theme={theme}
        compact={layout.compact}
        options={[
          { value: "projects", label: "Projects", icon: "FolderGit2" },
          { value: "groups", label: "Groups", icon: "Folders" },
          { value: "providers", label: "Providers", icon: "Bot" },
        ]}
      />
      {tab === "groups" ? <GroupsList {...props} /> : <RuleList {...props} kind={tab === "projects" ? "project" : "provider"} />}
    </View>
  );
}

/** Project or provider rules: the existing ones, plus a picker to add another. */
function RuleList(props: SoundSettingsPageProps & { kind: "project" | "provider" }) {
  const { values, save, theme, layout, kind } = props;
  const rulesKey = kind === "project" ? "projectRules" : "providerRules";
  const noun = kind === "project" ? "project" : "provider";
  const targets = useTargets(kind);
  const catalog = useSoundCatalog();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const rules = values[rulesKey];

  const known = useMemo(() => new Map((targets.data ?? []).map((target) => [target.id, target])), [targets.data]);
  const items: RuleTarget[] = Object.entries(rules)
    .map(([id, rule]) => known.get(id) ?? { id, name: rule.name || id, detail: "No longer on this host" })
    .sort((a, b) => a.name.localeCompare(b.name));
  const available = (targets.data ?? []).filter((target) => !rules[target.id]);

  const setRule = (id: string, rule: SoundRule | null) => {
    const next = { ...rules };
    if (rule) next[id] = rule;
    else delete next[id];
    save({ ...values, [rulesKey]: next } as SoundSettings);
  };

  return (
    <View style={{ gap: 12 }}>
      <ButtonRow>
        <Button label={`Add ${noun} rule`} icon="Plus" variant="primary" theme={theme} compact={layout.compact} onPress={() => setAdding(true)} />
      </ButtonRow>
      {targets.error ? <Text style={{ color: theme.colors.statusDanger }}>Could not load {noun}s: {String(targets.error)}</Text> : null}
      {items.length === 0 ? (
        <PageIntro theme={theme}>
          {kind === "project"
            ? "No project rules yet. Projects use their group, a provider rule, or the Sounds tab."
            : "No provider rules yet. Providers use the Sounds tab."}
        </PageIntro>
      ) : null}
      {items.map((target) => (
        <RuleCard
          key={target.id}
          {...props}
          catalog={catalog}
          title={target.name}
          detail={target.detail}
          rule={rules[target.id]!}
          open={expanded === target.id}
          onToggle={() => setExpanded(expanded === target.id ? null : target.id)}
          onChange={(rule) => setRule(target.id, { ...rule, name: target.name })}
          onRemove={() => setRule(target.id, null)}
          inheritLabel={kind === "project" ? "Group, provider, or default" : "Default"}
        />
      ))}
      <TargetPicker
        title={`Add a ${noun} rule`}
        open={adding}
        onClose={() => setAdding(false)}
        targets={available}
        loading={targets.isPending}
        theme={theme}
        compact={layout.compact}
        onPick={(target) => {
          setAdding(false);
          // A new rule starts empty and falls through, so nothing changes until the user picks.
          setRule(target.id, { name: target.name, mode: "custom", events: {} });
          setExpanded(target.id);
        }}
      />
    </View>
  );
}

function GroupsList(props: SoundSettingsPageProps) {
  const { values, save, theme, layout } = props;
  const catalog = useSoundCatalog();
  const projects = useTargets("project");
  const toast = useToast();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const groups = values.projectGroups;

  const setGroup = (id: string, group: ProjectGroup | null) => {
    const next = { ...groups };
    if (group) next[id] = group;
    else delete next[id];
    save({ ...values, projectGroups: next });
  };

  const create = () => {
    let n = Object.keys(groups).length + 1;
    while (groups[`group-${n}`]) n++;
    const id = `group-${n}`;
    setGroup(id, { name: `Group ${n}`, mode: "custom", events: {}, projectIds: [] });
    setExpanded(id);
  };

  /** Adds or removes a project; a project in another group moves here. */
  const toggleMember = (id: string, projectId: string, member: boolean) => {
    const next: Record<string, ProjectGroup> = {};
    for (const [groupId, group] of Object.entries(groups)) {
      const projectIds = group.projectIds.filter((candidate) => candidate !== projectId);
      if (groupId === id && member) projectIds.push(projectId);
      next[groupId] = { ...group, projectIds };
    }
    save({ ...values, projectGroups: next });
  };

  const entries = Object.entries(groups).sort((a, b) => a[1].name.localeCompare(b[1].name));
  // Projects removed from the host can linger in a group; count only the ones still here.
  const knownProjects = new Set((projects.data ?? []).map((project) => project.id));
  const memberCount = (group: ProjectGroup) => {
    const count = projects.data ? group.projectIds.filter((id) => knownProjects.has(id)).length : group.projectIds.length;
    return `${count} project${count === 1 ? "" : "s"}`;
  };
  return (
    <View style={{ gap: 12 }}>
      <ButtonRow>
        <Button label="New group" icon="Plus" variant="primary" theme={theme} compact={layout.compact} onPress={create} />
      </ButtonRow>
      {entries.length === 0 ? (
        <PageIntro theme={theme}>Groups give several projects the same sounds, such as all client work or all side projects.</PageIntro>
      ) : null}
      {entries.map(([id, group]) => (
        <RuleCard
          key={id}
          {...props}
          catalog={catalog}
          title={group.name || "Unnamed group"}
          detail={memberCount(group)}
          rule={group}
          open={expanded === id}
          onToggle={() => setExpanded(expanded === id ? null : id)}
          // `rule` is the whole group (it was passed as `rule`), so no old fields are spread back.
          onChange={(rule) => setGroup(id, { ...(rule as ProjectGroup), name: group.name })}
          onRemove={() =>
            setConfirm({
              title: `Delete ${group.name || "this group"}?`,
              message: "Its projects go back to their own rules, provider rules, and the defaults.",
              confirmLabel: "Delete group",
              danger: true,
              onConfirm: () => setGroup(id, null),
            })
          }
          inheritLabel="Provider rule or default"
        >
          <GroupName
            name={group.name}
            onSave={(name) => {
              setGroup(id, { ...group, name });
              toast.show("Group renamed", { variant: "success" });
            }}
            theme={theme}
            compact={layout.compact}
          />
          <SettingsRow label="Projects" hint="A project can be in one group. Adding it here moves it from another group." />
          {(projects.data ?? []).map((project) => {
            const member = group.projectIds.includes(project.id);
            const elsewhere = !member ? entries.find(([, other]) => other.projectIds.includes(project.id))?.[1] : undefined;
            return (
              <View
                key={project.id}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: layout.compact ? 10 : 6 }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.colors.foreground, fontSize: 14 }} numberOfLines={1}>
                    {project.name}
                  </Text>
                  {elsewhere ? <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>In {elsewhere.name}</Text> : null}
                </View>
                <ThemedSwitch
                  label={`${project.name} in ${group.name}`}
                  value={member}
                  theme={theme}
                  onValueChange={(on) => toggleMember(id, project.id, on)}
                />
              </View>
            );
          })}
        </RuleCard>
      ))}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} theme={theme} compact={layout.compact} />
    </View>
  );
}

function GroupName({ name, onSave, theme, compact }: { name: string; onSave(name: string): void; theme: PluginTheme; compact: boolean }) {
  const [draft, setDraft] = useState(name);
  const dirty = draft.trim() !== name && draft.trim().length > 0;
  return (
    <View>
      <SettingsInput label="Group name" initialValue={name} onChangeText={setDraft} />
      {dirty ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <Button label="Save name" variant="primary" theme={theme} compact={compact} onPress={() => onSave(draft.trim().slice(0, 80))} />
        </View>
      ) : null}
    </View>
  );
}

/** One expandable rule: what it does, and its controls when open. */
function RuleCard({
  values,
  preview,
  player,
  theme,
  layout,
  catalog,
  title,
  detail,
  rule,
  open,
  onToggle,
  onChange,
  onRemove,
  inheritLabel,
  children,
}: SoundSettingsPageProps & {
  catalog: SoundCatalog;
  title: string;
  detail?: string;
  rule: SoundRule;
  open: boolean;
  onToggle(): void;
  onChange(rule: SoundRule): void;
  onRemove(): void;
  inheritLabel: string;
  children?: ReactNode;
}) {
  const { colors } = theme;
  const behavior = ruleBehavior(rule);
  const summary = summarize(values, rule);
  const [showOverrides, setShowOverrides] = useState(Object.keys(rule.events).length > 0);

  const setBehavior = (next: Behavior) => onChange(setRuleBehavior(rule, next, values.defaultsPack));
  const setEvent = (event: SoundEventId, value: string) => onChange(setRuleEvent(rule, event, value === INHERIT ? undefined : value));

  const fallbackLabel = (event: SoundEventId) => {
    const fromPack = packSound(values, rule.pack, event);
    if (behavior === "pack" && fromPack) return `Pack: ${catalog.labelOf(fromPack)}`;
    return inheritLabel === "Default" ? `Default: ${catalog.labelOf(defaultSoundOf(values, event))}` : inheritLabel;
  };
  const fallbackSound = (event: SoundEventId) =>
    (behavior === "pack" ? packSound(values, rule.pack, event) : undefined) ??
    (inheritLabel === "Default" && values.events[event].enabled ? defaultSoundOf(values, event) : null);

  return (
    <SettingsCard>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${summary}. ${open ? "Collapse" : "Expand"}`}
        onPress={onToggle}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: layout.compact ? 14 : 12 }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: "500" }} numberOfLines={1}>
            {title}
          </Text>
          {detail ? (
            <Text style={{ color: colors.foregroundMuted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {rule.mode === "muted" ? <Icon name="VolumeX" size={14} color={colors.foregroundMuted} /> : null}
        <Badge label={summary} theme={theme} tone={rule.mode === "muted" ? "muted" : "accent"} />
        <Icon name={open ? "ChevronDown" : "ChevronRight"} size={18} color={colors.foregroundMuted} />
      </Pressable>
      {open ? (
        <>
          {children}
          <SettingsSelect label="Sounds" value={behavior} options={BEHAVIOR_OPTIONS} onValueChange={setBehavior} />
          {behavior === "pack" ? (
            <SettingsSelect
              label="Pack"
              value={rule.pack ?? DEFAULT_PACK_ID}
              options={packOptions(values).map((pack) => ({ label: pack.name, value: pack.id }))}
              onValueChange={(pack) => onChange({ ...rule, pack })}
            />
          ) : null}
          {behavior === "pack" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showOverrides }}
              onPress={() => setShowOverrides((value) => !value)}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 10 }}
            >
              <Icon name={showOverrides ? "ChevronDown" : "ChevronRight"} size={14} color={colors.foregroundMuted} />
              <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>Change single events</Text>
            </Pressable>
          ) : null}
          {behavior === "custom" || (behavior === "pack" && showOverrides)
            ? SOUND_EVENT_IDS.map((event) => {
                const value = rule.events[event] ?? INHERIT;
                const missing = value !== INHERIT && !catalog.has(value) && !catalog.custom.isPending;
                return (
                  <SettingsRow key={event} label={SOUND_EVENTS[event].label} error={missing ? "This sound is no longer available." : null}>
                    <SoundPicker
                      title={`${title}: ${SOUND_EVENTS[event].label}`}
                      value={value}
                      onChange={(next) => setEvent(event, next)}
                      catalog={catalog}
                      player={player}
                      preview={preview}
                      theme={theme}
                      compact={layout.compact}
                      choices={[{ value: INHERIT, label: fallbackLabel(event) }]}
                      previewFallback={fallbackSound(event)}
                    />
                  </SettingsRow>
                );
              })
            : null}
          <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
            <Button label="Remove rule" icon="Trash2" variant="ghost" theme={theme} compact={layout.compact} onPress={onRemove} />
          </View>
        </>
      ) : null}
    </SettingsCard>
  );
}

/** A searchable list of projects or providers to add a rule for. */
function TargetPicker({
  title,
  open,
  onClose,
  targets,
  loading,
  onPick,
  theme,
  compact,
}: {
  title: string;
  open: boolean;
  onClose(): void;
  targets: RuleTarget[];
  loading: boolean;
  onPick(target: RuleTarget): void;
  theme: PluginTheme;
  compact: boolean;
}) {
  const [filter, setFilter] = useState("");
  useEffect(() => {
    if (!open) setFilter("");
  }, [open]);
  const needle = filter.trim().toLowerCase();
  const shown = targets.filter((target) => !needle || target.name.toLowerCase().includes(needle) || target.detail?.toLowerCase().includes(needle));
  const { colors } = theme;
  return (
    <Modal title={title} open={open} onOpenChange={(next) => !next && onClose()}>
      <Modal.Content contentContainerStyle={{ padding: compact ? 12 : 16, gap: 6 }}>
        <SettingsInput key={open ? "open" : "closed"} label="Find" placeholder="Type to filter" onChangeText={setFilter} />
        {loading ? <Text style={{ color: colors.foregroundMuted }}>Loading…</Text> : null}
        {!loading && shown.length === 0 ? <Text style={{ color: colors.foregroundMuted }}>Nothing left to add.</Text> : null}
        {shown.map((target) => (
          <Pressable
            key={target.id}
            accessibilityRole="button"
            onPress={() => onPick(target)}
            style={{ paddingHorizontal: 14, paddingVertical: compact ? 12 : 9, borderRadius: 8, backgroundColor: colors.surface1 }}
          >
            <Text style={{ color: colors.foreground, fontSize: 14 }} numberOfLines={1}>
              {target.name}
            </Text>
            {target.detail ? (
              <Text style={{ color: colors.foregroundMuted, fontSize: 12 }} numberOfLines={1}>
                {target.detail}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </Modal.Content>
    </Modal>
  );
}
