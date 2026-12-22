import type { Constructor } from "@/providers/types.ts";
import { AlibabaRoster } from "@/providers/alibaba.ts";

export function metaMixin<TBase extends Constructor>(Base: TBase) {
  return class MetaRosterMixinClass extends Base {
    public get chatWonderMeta() {
      return ["muse-wonder-1.0"] as const;
    }

    public get chatEmberMeta() {
      return ["muse-ember-1.1", "muse-ember-1.0"] as const;
    }

    public get chatSparkMeta() {
      return ["muse-spark-1.3", "muse-spark-1.2", "muse-spark-1.1"] as const;
    }
    public get videoPureMeta() {
      return ["muse-video-2.0"] as const;
    }

    public get imagePureMeta() {
      return ["muse-image-2.0", "muse-image-1.0"] as const;
    }

    public get imageMeta() {
      return [...this.imagePureMeta] as const;
    }

    public get chatMeta() {
      return [
        ...this.chatWonderMeta,
        ...this.chatEmberMeta,
        ...this.chatSparkMeta,
        ...this.imageMeta,
        ...this.videoPureMeta
      ] as const;
    }

    public META_NAME_OVERRIDES = {
      "muse-wonder-1.0": "Muse Wonder 1.0",
      "muse-ember-1.1": "Muse Ember 1.1",
      "muse-ember-1.0": "Muse Ember 1.0",
      "muse-spark-1.3": "Muse Spark 1.3",
      "muse-spark-1.2": "Muse Spark 1.2",
      "muse-spark-1.1": "Muse Spark 1.1",
      "muse-image-2.0": "Muse Image 2.0",
      "muse-image-1.0": "Muse Image 1.0",
      "muse-video-2.0": "Muse Video 2.0"
    } as const;

    public filterForMeta(id: string) {
      return (
        id === "muse-ember-1.1" ||
        id === "muse-ember-1.0" ||
        id === "muse-wonder-1.0" ||
        id === "muse-spark-1.3" ||
        id === "muse-spark-1.2" ||
        id === "muse-spark-1.1" ||
        id === "muse-image-1.0" ||
        id === "muse-image-2.0" ||
        id === "muse-video-2.0"
      );
    }
    public META_NAME_OVERRIDES_HISTORIC = {
      ...this.META_NAME_OVERRIDES,
      "Llama-4-Maverick-17B-128E-Instruct-FP8": "Llama 4 Maverick",
      "Llama-4-Scout-17B-16E-Instruct-FP8": "Llama 4 Scout",
      "Llama-3.3-70B-Instruct": "Llama 3.3 70B Instruct",
      "Llama-3.3-8B-Instruct": "Llama 3.3 8B Instruct",
      "Cerebras-Llama-4-Maverick-17B-128E-Instruct":
        "Llama 4 Maverick (Cerebras)",
      "Cerebras-Llama-4-Scout-17B-16E-Instruct": "Llama 4 Scout (Cerebras)",
      "Groq-Llama-4-Maverick-17B-128E-Instruct": "Llama 4 Maverick (Groq)"
    } as const;

    public filterForMetaHistoric(id: string) {
      return (
        this.filterForMeta(id) ||
        id === "Llama-4-Maverick-17B-128E-Instruct-FP8" ||
        id === "Llama-4-Scout-17B-16E-Instruct-FP8" ||
        id === "Llama-3.3-70B-Instruct" ||
        id === "Llama-3.3-8B-Instruct" ||
        id === "Cerebras-Llama-4-Maverick-17B-128E-Instruct" ||
        id === "Cerebras-Llama-4-Scout-17B-16E-Instruct" ||
        id === "Groq-Llama-4-Maverick-17B-128E-Instruct"
      );
    }

    public filterForMetaImgGenModel(id: string) {
      return id === "muse-image-1.0" || id === "muse-image-2.0";
    }

    public filterForMetaVideoGenModel(id: string) {
      return id === "muse-video-2.0";
    }

    public toMetaDisplayNameHistoric(id: string) {
      if (this.filterForMetaHistoric(id)) {
        return this.META_NAME_OVERRIDES_HISTORIC[id];
      } else throw new Error("error in toMetaDisplayNameHistoric");
    }
    public toMetaDisplayName(id: string) {
      if (this.filterForMeta(id)) {
        return this.META_NAME_OVERRIDES[id];
      } else throw new Error("error in toMetaDisplayName");
    }
  };
}

export class MetaRoster extends AlibabaRoster {
  public get chatWonderMeta() {
    return ["muse-wonder-1.0"] as const;
  }

  public get chatEmberMeta() {
    return ["muse-ember-1.1", "muse-ember-1.0"] as const;
  }

  public get chatSparkMeta() {
    return ["muse-spark-1.3", "muse-spark-1.2", "muse-spark-1.1"] as const;
  }
  public get videoPureMeta() {
    return ["muse-video-2.0"] as const;
  }

  public get imagePureMeta() {
    return ["muse-image-2.0", "muse-image-1.0"] as const;
  }

  public get imageMeta() {
    return [...this.imagePureMeta] as const;
  }

  public get chatMeta() {
    return [
      ...this.chatWonderMeta,
      ...this.chatEmberMeta,
      ...this.chatSparkMeta,
      ...this.imageMeta,
      ...this.videoPureMeta
    ] as const;
  }

  public META_NAME_OVERRIDES = {
    "muse-wonder-1.0": "Muse Wonder 1.0",
    "muse-ember-1.1": "Muse Ember 1.1",
    "muse-ember-1.0": "Muse Ember 1.0",
    "muse-spark-1.3": "Muse Spark 1.3",
    "muse-spark-1.2": "Muse Spark 1.2",
    "muse-spark-1.1": "Muse Spark 1.1",
    "muse-image-2.0": "Muse Image 2.0",
    "muse-image-1.0": "Muse Image 1.0",
    "muse-video-2.0": "Muse Video 2.0"
  } as const;

  public filterForMeta(id: string) {
    return (
      id === "muse-ember-1.1" ||
      id === "muse-ember-1.0" ||
      id === "muse-wonder-1.0" ||
      id === "muse-spark-1.3" ||
      id === "muse-spark-1.2" ||
      id === "muse-spark-1.1" ||
      id === "muse-image-1.0" ||
      id === "muse-image-2.0" ||
      id === "muse-video-2.0"
    );
  }
  public META_NAME_OVERRIDES_HISTORIC = {
    ...this.META_NAME_OVERRIDES,
    "Llama-4-Maverick-17B-128E-Instruct-FP8": "Llama 4 Maverick",
    "Llama-4-Scout-17B-16E-Instruct-FP8": "Llama 4 Scout",
    "Llama-3.3-70B-Instruct": "Llama 3.3 70B Instruct",
    "Llama-3.3-8B-Instruct": "Llama 3.3 8B Instruct",
    "Cerebras-Llama-4-Maverick-17B-128E-Instruct":
      "Llama 4 Maverick (Cerebras)",
    "Cerebras-Llama-4-Scout-17B-16E-Instruct": "Llama 4 Scout (Cerebras)",
    "Groq-Llama-4-Maverick-17B-128E-Instruct": "Llama 4 Maverick (Groq)"
  } as const;

  public filterForMetaHistoric(id: string) {
    return (
      this.filterForMeta(id) ||
      id === "Llama-4-Maverick-17B-128E-Instruct-FP8" ||
      id === "Llama-4-Scout-17B-16E-Instruct-FP8" ||
      id === "Llama-3.3-70B-Instruct" ||
      id === "Llama-3.3-8B-Instruct" ||
      id === "Cerebras-Llama-4-Maverick-17B-128E-Instruct" ||
      id === "Cerebras-Llama-4-Scout-17B-16E-Instruct" ||
      id === "Groq-Llama-4-Maverick-17B-128E-Instruct"
    );
  }

  public filterForMetaImgGenModel(id: string) {
    return id === "muse-image-1.0" || id === "muse-image-2.0";
  }
  public filterForMetaVideoGenModel(id: string) {
    return id === "muse-video-2.0";
  }
  public toMetaDisplayNameHistoric(id: string) {
    if (this.filterForMetaHistoric(id)) {
      return this.META_NAME_OVERRIDES_HISTORIC[id];
    } else throw new Error("error in toMetaDisplayNameHistoric");
  }
  public toMetaDisplayName(id: string) {
    if (this.filterForMeta(id)) {
      return this.META_NAME_OVERRIDES[id];
    } else throw new Error("error in toMetaDisplayName");
  }
}
