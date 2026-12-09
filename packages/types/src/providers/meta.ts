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
    public get imagePureMeta() {
      return ["muse-image-1.0"] as const;
    }

    public get imageMeta() {
      return [...this.imagePureMeta] as const;
    }

    public get chatMeta() {
      return [
        ...this.chatWonderMeta,
        ...this.chatEmberMeta,
        ...this.chatSparkMeta,
        ...this.imageMeta
      ] as const;
    }

    public META_NAME_OVERRIDES = {
      "muse-wonder-1.0": "Muse Wonder 1.0",
      "muse-ember-1.1": "Muse Ember 1.1",
      "muse-ember-1.0": "Muse Ember 1.0",
      "muse-spark-1.3": "Muse Spark 1.3",
      "muse-spark-1.2": "Muse Spark 1.2",
      "muse-spark-1.1": "Muse Spark 1.1",
      "muse-image-1.0": "Muse Image 1.0"
    } as const;

    public filterForMeta(id: string) {
      return (
        id === "muse-ember-1.1" ||
        id === "muse-ember-1.0" ||
        id === "muse-wonder-1.0" ||
        id === "muse-spark-1.3" ||
        id === "muse-spark-1.2" ||
        id === "muse-spark-1.1" ||
        id === "muse-image-1.0"
      );
    }
    public filterForMetaImgGenModel(id: string) {
      return id === "muse-image-1.0";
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
  public get imagePureMeta() {
    return ["muse-image-1.0"] as const;
  }

  public get imageMeta() {
    return [...this.imagePureMeta] as const;
  }

  public get chatMeta() {
    return [
      ...this.chatWonderMeta,
      ...this.chatEmberMeta,
      ...this.chatSparkMeta,
      ...this.imageMeta
    ] as const;
  }

  public META_NAME_OVERRIDES = {
    "muse-wonder-1.0": "Muse Wonder 1.0",
    "muse-ember-1.1": "Muse Ember 1.1",
    "muse-ember-1.0": "Muse Ember 1.0",
    "muse-spark-1.3": "Muse Spark 1.3",
    "muse-spark-1.2": "Muse Spark 1.2",
    "muse-spark-1.1": "Muse Spark 1.1",
    "muse-image-1.0": "Muse Image 1.0"
  } as const;

  public filterForMeta(id: string) {
    return (
      id === "muse-ember-1.1" ||
      id === "muse-ember-1.0" ||
      id === "muse-wonder-1.0" ||
      id === "muse-spark-1.3" ||
      id === "muse-spark-1.2" ||
      id === "muse-spark-1.1" ||
      id === "muse-image-1.0"
    );
  }
  public filterForMetaImgGenModel(id: string) {
    return id === "muse-image-1.0";
  }
  public toMetaDisplayName(id: string) {
    if (this.filterForMeta(id)) {
      return this.META_NAME_OVERRIDES[id];
    } else throw new Error("error in toMetaDisplayName");
  }
}
