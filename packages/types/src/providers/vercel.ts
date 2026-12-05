import type { Constructor } from "@/providers/types.ts";
import { CohereRoster } from "@/providers/cohere.ts";

export function vercelMixin<TBase extends Constructor>(Base: TBase) {
  return class VercelRosterMixinClass extends Base {
    public get chatV0Vercel() {
      return ["v0-1.5-md", "v0-1.0-md"] as const;
    }

    public get chatVercel() {
      return [...this.chatV0Vercel] as const;
    }
    public VERCEL_NAME_OVERRIDES = {
      "v0-1.5-md": "v0 medium",
      "v0-1.0-md": "v0 medium (legacy)"
    } as const;

    public filterForVercel(id: string) {
      return id === "v0-1.5-md" || id === "v0-1.0-md";
    }

    public toVercelDisplayName(id: string) {
      if (this.filterForVercel(id)) {
        return this.VERCEL_NAME_OVERRIDES[id];
      } else throw new Error("error in toVercelDisplayName");
    }
  };
}
export class VercelRoster extends CohereRoster {
  public get chatV0Vercel() {
    return ["v0-1.5-md", "v0-1.0-md"] as const;
  }

  public get chatVercel() {
    return [...this.chatV0Vercel] as const;
  }
  public VERCEL_NAME_OVERRIDES = {
    "v0-1.5-md": "v0 medium",
    "v0-1.0-md": "v0 medium (legacy)"
  } as const;

  public filterForVercel(id: string) {
    return id === "v0-1.5-md" || id === "v0-1.0-md";
  }

  public toVercelDisplayName(id: string) {
    if (this.filterForVercel(id)) {
      return this.VERCEL_NAME_OVERRIDES[id];
    } else throw new Error("error in toVercelDisplayName");
  }
}
