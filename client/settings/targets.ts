import { usePaseo } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";

export interface RuleTarget {
  id: string;
  name: string;
  detail?: string;
}

const PROVIDER_LABELS: Record<string, string> = {
  claude: "Claude Code",
  codex: "Codex",
  copilot: "GitHub Copilot",
  opencode: "OpenCode",
  pi: "Pi",
  omp: "Oh My Pi",
  antigravity: "Antigravity",
  muse: "Muse Code",
  cursor: "Cursor",
  gemini: "Gemini",
};

export function providerLabel(id: string): string {
  return PROVIDER_LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

/** Projects or providers on the selected host, sorted by name. */
export function useTargets(kind: "project" | "provider") {
  const paseo = usePaseo();
  return useQuery({
    queryKey: ["notification-sounds", kind === "project" ? "projects" : "providers"],
    queryFn: async (): Promise<RuleTarget[]> => {
      if (kind === "project") {
        const result = await paseo.projects.list();
        return result.projects
          .map((project) => ({
            id: project.projectId,
            name: project.projectCustomName || project.projectDisplayName,
            detail: project.projectRootPath,
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }
      const result = await paseo.providers.listAvailable();
      return result.providers
        .map((provider) => ({
          id: provider.provider,
          name: providerLabel(provider.provider),
          detail: provider.available ? undefined : "Not installed on this host",
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}
