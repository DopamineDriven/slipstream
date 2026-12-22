import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VideoGenValidation } from "@/provider-validation/index.ts";
import type {
  AIChatRequestVideoGenFields,
  ImageRefWireProps,
  KeyframeWireProps,
  VideoRefWireProps
} from "@slipstream/types";

const p = new VideoGenValidation();

describe("isVideoGenModel", () => {
  it("should return true for grok-imagine-video", {}, () => {
    assert.equal(p.isVideoGenModel("grok-imagine-video"), true);
  });
  it("should return true for grok-imagine-video-1.5", {}, () => {
    assert.equal(p.isVideoGenModel("grok-imagine-video-1.5"), true);
  });
  it("should return true for grok-imagine-video-1.5-lite", {}, () => {
    assert.equal(p.isVideoGenModel("grok-imagine-video-1.5-lite"), true);
  });
  it("should return true for gemini-omni-1.1-flash", {}, () => {
    assert.equal(p.isVideoGenModel("gemini-omni-1.1-flash"), true);
  });
  it("should return true for gemini-omni-flash-preview", {}, () => {
    assert.equal(p.isVideoGenModel("gemini-omni-flash-preview"), true);
  });
  it(
    "should return false for grok-imagine-image (image gen, not video)",
    {},
    () => {
      assert.equal(p.isVideoGenModel("grok-imagine-image"), false);
    }
  );
  it(
    "should return false for gemini-3.1-flash-image-preview (🍌, not video)",
    {},
    () => {
      assert.equal(p.isVideoGenModel("gemini-3.1-flash-image-preview"), false);
    }
  );
  it("should return false for gpt-5.4", {}, () => {
    assert.equal(p.isVideoGenModel("gpt-5.4"), false);
  });
  it("should return false for claude-opus-4-6", {}, () => {
    assert.equal(p.isVideoGenModel("claude-opus-4-6"), false);
  });
});

describe("isGrokVideoGenModel / isGeminiVideoGenModel", () => {
  it("should split the five ids by provider", {}, () => {
    assert.equal(p.isGrokVideoGenModel("grok-imagine-video-1.5-lite"), true);
    assert.equal(p.isGrokVideoGenModel("gemini-omni-1.1-flash"), false);
    assert.equal(p.isGeminiVideoGenModel("gemini-omni-flash-preview"), true);
    assert.equal(p.isGeminiVideoGenModel("grok-imagine-video"), false);
  });
});

describe("handleAspectRatio", () => {
  it("should return 21:9 for grok-imagine-video-1.5 with 21:9 set", {}, () => {
    assert.equal(p.handleAspectRatio("grok-imagine-video-1.5", "21:9"), "21:9");
  });
  it("should return 5:2 for grok-imagine-video with 5:2 set", {}, () => {
    assert.equal(p.handleAspectRatio("grok-imagine-video", "5:2"), "5:2");
  });
  it(
    "should return 16:9 for grok-imagine-video-1.5-lite with no arg",
    {},
    () => {
      assert.equal(p.handleAspectRatio("grok-imagine-video-1.5-lite"), "16:9");
    }
  );
  it("should return 9:16 for gemini-omni-1.1-flash with 9:16 set", {}, () => {
    assert.equal(p.handleAspectRatio("gemini-omni-1.1-flash", "9:16"), "9:16");
  });
  it(
    "should fall back to 16:9 for gemini-omni-flash-preview with 21:9 set (grok-only ratio)",
    {},
    () => {
      assert.equal(
        p.handleAspectRatio("gemini-omni-flash-preview", "21:9"),
        "16:9"
      );
    }
  );
  it("should fall back to 16:9 for grok-imagine-video with 7:3 set", {}, () => {
    assert.equal(p.handleAspectRatio("grok-imagine-video", "7:3"), "16:9");
  });
  it("should return undefined for gpt-5.4 (not a video gen model)", {}, () => {
    assert.equal(p.handleAspectRatio("gpt-5.4", "16:9"), undefined);
  });
});

describe("handleResolution", () => {
  it("should return 4k for gemini-omni-1.1-flash with 4k set", {}, () => {
    assert.equal(p.handleResolution("gemini-omni-1.1-flash", "4k"), "4k");
  });
  it(
    "should return 360p for gemini-omni-flash-preview with 360p set",
    {},
    () => {
      assert.equal(
        p.handleResolution("gemini-omni-flash-preview", "360p"),
        "360p"
      );
    }
  );
  it(
    "should fall back to 1080p for gemini-omni-1.1-flash with 480p set (grok-only tier)",
    {},
    () => {
      assert.equal(p.handleResolution("gemini-omni-1.1-flash", "480p"), "1080p");
    }
  );
  it(
    "should fall back to 720p for grok-imagine-video with 1080p set (classic caps at 720p)",
    {},
    () => {
      assert.equal(p.handleResolution("grok-imagine-video", "1080p"), "720p");
    }
  );
  it("should return 480p for grok-imagine-video with 480p set", {}, () => {
    assert.equal(p.handleResolution("grok-imagine-video", "480p"), "480p");
  });
  it(
    "should return 1080p for grok-imagine-video-1.5 with 1080p set",
    {},
    () => {
      assert.equal(
        p.handleResolution("grok-imagine-video-1.5", "1080p"),
        "1080p"
      );
    }
  );
  it(
    "should return 1080p for grok-imagine-video-1.5-lite with 1080p set",
    {},
    () => {
      assert.equal(
        p.handleResolution("grok-imagine-video-1.5-lite", "1080p"),
        "1080p"
      );
    }
  );
  it("should return 1080p for grok-imagine-video-1.5 with no arg", {}, () => {
    assert.equal(p.handleResolution("grok-imagine-video-1.5"), "1080p");
  });
  it("should return 720p for grok-imagine-video with no arg (classic stays 720p)", {}, () => {
    assert.equal(p.handleResolution("grok-imagine-video"), "720p");
  });
  it("should return 1080p for gemini-omni-flash-preview with no arg", {}, () => {
    assert.equal(p.handleResolution("gemini-omni-flash-preview"), "1080p");
  });
  it("should return undefined for grok-imagine-image", {}, () => {
    assert.equal(p.handleResolution("grok-imagine-image", "720p"), undefined);
  });
});

describe("handleResolutionR2V", () => {
  it(
    "should cap grok-imagine-video-1.5 at 720p when 1080p is set (reference generation)",
    {},
    () => {
      assert.equal(
        p.handleResolutionR2V("grok-imagine-video-1.5", "1080p"),
        "720p"
      );
    }
  );
  it("should return 480p for grok-imagine-video-1.5 with 480p set", {}, () => {
    assert.equal(
      p.handleResolutionR2V("grok-imagine-video-1.5", "480p"),
      "480p"
    );
  });
  it("should return 720p for grok-imagine-video with 720p set", {}, () => {
    assert.equal(p.handleResolutionR2V("grok-imagine-video", "720p"), "720p");
  });
  it(
    "should return undefined for grok-imagine-video-1.5-lite (no reference inputs)",
    {},
    () => {
      assert.equal(
        p.handleResolutionR2V("grok-imagine-video-1.5-lite", "720p"),
        undefined
      );
    }
  );
  it(
    "should return 4k for gemini-omni-1.1-flash with 4k set (no omni cap)",
    {},
    () => {
      assert.equal(p.handleResolutionR2V("gemini-omni-1.1-flash", "4k"), "4k");
    }
  );
});

describe("handleResolutionExtension", () => {
  it("should return 480p for grok-imagine-video with 480p set", {}, () => {
    assert.equal(
      p.handleResolutionExtension("grok-imagine-video", "480p"),
      "480p"
    );
  });
  it("should return 720p for grok-imagine-video with no arg", {}, () => {
    assert.equal(p.handleResolutionExtension("grok-imagine-video"), "720p");
  });
  it(
    "should return undefined for grok-imagine-video-1.5 (extensions are classic only)",
    {},
    () => {
      assert.equal(
        p.handleResolutionExtension("grok-imagine-video-1.5", "720p"),
        undefined
      );
    }
  );
  it("should return undefined for grok-imagine-video-1.5-lite", {}, () => {
    assert.equal(
      p.handleResolutionExtension("grok-imagine-video-1.5-lite", "720p"),
      undefined
    );
  });
  it(
    "should return 1080p for gemini-omni-flash-preview with 1080p set",
    {},
    () => {
      assert.equal(
        p.handleResolutionExtension("gemini-omni-flash-preview", "1080p"),
        "1080p"
      );
    }
  );
});

describe("handleDuration", () => {
  it("should return 10 for gemini-omni-1.1-flash with no arg", {}, () => {
    assert.equal(p.handleDuration("gemini-omni-1.1-flash"), 10);
  });
  it("should return 3 for gemini-omni-flash-preview with 3 set", {}, () => {
    assert.equal(p.handleDuration("gemini-omni-flash-preview", 3), 3);
  });
  it(
    "should fall back to 10 for gemini-omni-1.1-flash with 2 set (min is 3)",
    {},
    () => {
      assert.equal(p.handleDuration("gemini-omni-1.1-flash", 2), 10);
    }
  );
  it(
    "should fall back to 10 for gemini-omni-1.1-flash with 11 set (max is 10)",
    {},
    () => {
      assert.equal(p.handleDuration("gemini-omni-1.1-flash", 11), 10);
    }
  );
  it("should return 15 for grok-imagine-video with no arg", {}, () => {
    assert.equal(p.handleDuration("grok-imagine-video"), 15);
  });
  it("should return 1 for grok-imagine-video-1.5-lite with 1 set", {}, () => {
    assert.equal(p.handleDuration("grok-imagine-video-1.5-lite", 1), 1);
  });
  it("should return 15 for grok-imagine-video-1.5 with 15 set", {}, () => {
    assert.equal(p.handleDuration("grok-imagine-video-1.5", 15), 15);
  });
  it(
    "should fall back to 15 for grok-imagine-video-1.5 with 16 set",
    {},
    () => {
      assert.equal(p.handleDuration("grok-imagine-video-1.5", 16), 15);
    }
  );
  it("should fall back to 15 for grok-imagine-video with 0 set", {}, () => {
    assert.equal(p.handleDuration("grok-imagine-video", 0), 15);
  });
  it("should return undefined for gpt-5.4", {}, () => {
    assert.equal(p.handleDuration("gpt-5.4", 8), undefined);
  });
});

describe("handleDurationR2V", () => {
  it(
    "should cap grok-imagine-video at 10 when 12 is set (classic reference generation)",
    {},
    () => {
      assert.equal(p.handleDurationR2V("grok-imagine-video", 12), 10);
    }
  );
  it("should return 7 for grok-imagine-video with 7 set", {}, () => {
    assert.equal(p.handleDurationR2V("grok-imagine-video", 7), 7);
  });
  it(
    "should return 15 for grok-imagine-video-1.5 with 15 set (no 1.5 cap)",
    {},
    () => {
      assert.equal(p.handleDurationR2V("grok-imagine-video-1.5", 15), 15);
    }
  );
  it("should return 15 for grok-imagine-video-1.5 with no arg", {}, () => {
    assert.equal(p.handleDurationR2V("grok-imagine-video-1.5"), 15);
  });
  it("should return undefined for grok-imagine-video-1.5-lite", {}, () => {
    assert.equal(
      p.handleDurationR2V("grok-imagine-video-1.5-lite", 5),
      undefined
    );
  });
  it("should return 8 for gemini-omni-1.1-flash with 8 set", {}, () => {
    assert.equal(p.handleDurationR2V("gemini-omni-1.1-flash", 8), 8);
  });
});

describe("handleDurationExtension", () => {
  it("should return 6 for grok-imagine-video with 6 set", {}, () => {
    assert.equal(p.handleDurationExtension("grok-imagine-video", 6), 6);
  });
  it("should return 10 for grok-imagine-video with no arg", {}, () => {
    assert.equal(p.handleDurationExtension("grok-imagine-video"), 10);
  });
  it(
    "should fall back to 10 for grok-imagine-video with 1 set (min is 2)",
    {},
    () => {
      assert.equal(p.handleDurationExtension("grok-imagine-video", 1), 10);
    }
  );
  it(
    "should fall back to 10 for grok-imagine-video with 11 set (max is 10)",
    {},
    () => {
      assert.equal(p.handleDurationExtension("grok-imagine-video", 11), 10);
    }
  );
  it("should return undefined for grok-imagine-video-1.5", {}, () => {
    assert.equal(
      p.handleDurationExtension("grok-imagine-video-1.5", 6),
      undefined
    );
  });
  it("should return undefined for grok-imagine-video-1.5-lite", {}, () => {
    assert.equal(
      p.handleDurationExtension("grok-imagine-video-1.5-lite", 6),
      undefined
    );
  });
  it("should return 5 for gemini-omni-flash-preview with 5 set", {}, () => {
    assert.equal(p.handleDurationExtension("gemini-omni-flash-preview", 5), 5);
  });
  it("should fall back to 10 for gemini-omni-1.1-flash with 12 set", {}, () => {
    assert.equal(p.handleDurationExtension("gemini-omni-1.1-flash", 12), 10);
  });
});

describe("modelToDuration", () => {
  it(
    "should route reference_to_video to the R2V cap (grok-imagine-video, 12 → 10)",
    {},
    () => {
      assert.equal(
        p.modelToDuration("grok-imagine-video", 12, "reference_to_video"),
        10
      );
    }
  );
  it(
    "should route extend to the extension range (grok-imagine-video, 4 → 4)",
    {},
    () => {
      assert.equal(p.modelToDuration("grok-imagine-video", 4, "extend"), 4);
    }
  );
  it(
    "should route text_to_video to the generate range (grok-imagine-video, 12 → 12)",
    {},
    () => {
      assert.equal(
        p.modelToDuration("grok-imagine-video", 12, "text_to_video"),
        12
      );
    }
  );
  it(
    "should route image_to_video to the generate default (grok-imagine-video-1.5 → 15)",
    {},
    () => {
      assert.equal(
        p.modelToDuration(
          "grok-imagine-video-1.5",
          undefined,
          "image_to_video"
        ),
        15
      );
    }
  );
  it(
    "should route an omitted task to the generate default (gemini-omni-1.1-flash → 10)",
    {},
    () => {
      assert.equal(p.modelToDuration("gemini-omni-1.1-flash"), 10);
    }
  );
  it(
    "should return undefined for grok-imagine-video-1.5-lite on reference_to_video",
    {},
    () => {
      assert.equal(
        p.modelToDuration(
          "grok-imagine-video-1.5-lite",
          5,
          "reference_to_video"
        ),
        undefined
      );
    }
  );
});

describe("handleReferenceImageCount", () => {
  it("should return 14 for grok-imagine-video-1.5 with 14 set", {}, () => {
    assert.equal(p.handleReferenceImageCount("grok-imagine-video-1.5", 14), 14);
  });
  it(
    "should return undefined for grok-imagine-video-1.5 with 15 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceImageCount("grok-imagine-video-1.5", 15),
        undefined
      );
    }
  );
  it("should return 7 for grok-imagine-video with 7 set", {}, () => {
    assert.equal(p.handleReferenceImageCount("grok-imagine-video", 7), 7);
  });
  it("should return undefined for grok-imagine-video with 8 set", {}, () => {
    assert.equal(
      p.handleReferenceImageCount("grok-imagine-video", 8),
      undefined
    );
  });
  it(
    "should return undefined for grok-imagine-video-1.5-lite with 1 set (no references)",
    {},
    () => {
      assert.equal(
        p.handleReferenceImageCount("grok-imagine-video-1.5-lite", 1),
        undefined
      );
    }
  );
  it("should return 10 for gemini-omni-1.1-flash with 10 set", {}, () => {
    assert.equal(p.handleReferenceImageCount("gemini-omni-1.1-flash", 10), 10);
  });
  it(
    "should return undefined for gemini-omni-flash-preview with 11 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceImageCount("gemini-omni-flash-preview", 11),
        undefined
      );
    }
  );
  it(
    "should return undefined for grok-imagine-video-1.5 with 0 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceImageCount("grok-imagine-video-1.5", 0),
        undefined
      );
    }
  );
  it(
    "should return undefined for grok-imagine-video-1.5 with no arg",
    {},
    () => {
      assert.equal(
        p.handleReferenceImageCount("grok-imagine-video-1.5"),
        undefined
      );
    }
  );
  it("should return undefined for gpt-5.4", {}, () => {
    assert.equal(p.handleReferenceImageCount("gpt-5.4", 3), undefined);
  });
});

describe("handleReferenceVideoCount", () => {
  it(
    "should return 1 for grok-imagine-video with 1 set (the edit / extend source)",
    {},
    () => {
      assert.equal(p.handleReferenceVideoCount("grok-imagine-video", 1), 1);
    }
  );
  it("should return undefined for grok-imagine-video with 2 set", {}, () => {
    assert.equal(
      p.handleReferenceVideoCount("grok-imagine-video", 2),
      undefined
    );
  });
  it(
    "should return undefined for grok-imagine-video-1.5 with 1 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceVideoCount("grok-imagine-video-1.5", 1),
        undefined
      );
    }
  );
  it(
    "should return undefined for grok-imagine-video-1.5-lite with 1 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceVideoCount("grok-imagine-video-1.5-lite", 1),
        undefined
      );
    }
  );
  it("should return 3 for gemini-omni-1.1-flash with 3 set", {}, () => {
    assert.equal(p.handleReferenceVideoCount("gemini-omni-1.1-flash", 3), 3);
  });
  it(
    "should return undefined for gemini-omni-flash-preview with 4 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceVideoCount("gemini-omni-flash-preview", 4),
        undefined
      );
    }
  );
  it("should return undefined for gemini-omni-1.1-flash with 0 set", {}, () => {
    assert.equal(
      p.handleReferenceVideoCount("gemini-omni-1.1-flash", 0),
      undefined
    );
  });
});

describe("handleKeyframesCount", () => {
  it("should return 4 for grok-imagine-video-1.5 with 4 set", {}, () => {
    assert.equal(p.handleKeyframesCount("grok-imagine-video-1.5", 4), 4);
  });
  it(
    "should return undefined for grok-imagine-video-1.5 with 5 set",
    {},
    () => {
      assert.equal(
        p.handleKeyframesCount("grok-imagine-video-1.5", 5),
        undefined
      );
    }
  );
  it(
    "should return undefined for grok-imagine-video with 1 set (1.5 only)",
    {},
    () => {
      assert.equal(p.handleKeyframesCount("grok-imagine-video", 1), undefined);
    }
  );
  it("should return undefined for gemini-omni-1.1-flash with 1 set", {}, () => {
    assert.equal(p.handleKeyframesCount("gemini-omni-1.1-flash", 1), undefined);
  });
});

describe("handleReferenceAudiosCount", () => {
  it("should return 3 for grok-imagine-video-1.5 with 3 set", {}, () => {
    assert.equal(p.handleReferenceAudiosCount("grok-imagine-video-1.5", 3), 3);
  });
  it(
    "should return undefined for grok-imagine-video-1.5 with 4 set",
    {},
    () => {
      assert.equal(
        p.handleReferenceAudiosCount("grok-imagine-video-1.5", 4),
        undefined
      );
    }
  );
  it(
    "should return undefined for grok-imagine-video with 1 set (1.5 only)",
    {},
    () => {
      assert.equal(
        p.handleReferenceAudiosCount("grok-imagine-video", 1),
        undefined
      );
    }
  );
});

describe("isValidVoiceId", () => {
  it("should return true for ara", {}, () => {
    assert.equal(p.isValidVoiceId("ara"), true);
  });
  it("should return true for zigel", {}, () => {
    assert.equal(p.isValidVoiceId("zigel"), true);
  });
  it("should return false for bob", {}, () => {
    assert.equal(p.isValidVoiceId("bob"), false);
  });
});

describe("isValid* unions", () => {
  it(
    "isValidAspectRatio should accept 21:9 (grok) and 9:16 (both), reject 7:3",
    {},
    () => {
      assert.equal(p.isValidAspectRatio("21:9"), true);
      assert.equal(p.isValidAspectRatio("9:16"), true);
      assert.equal(p.isValidAspectRatio("7:3"), false);
    }
  );
  it("isValidResolution should accept 360p, 480p and 4k, reject 2k", {}, () => {
    assert.equal(p.isValidResolution("360p"), true);
    assert.equal(p.isValidResolution("480p"), true);
    assert.equal(p.isValidResolution("4k"), true);
    assert.equal(p.isValidResolution("2k"), false);
  });
  it("isValidDuration should accept 1 and 30 (meta runs to 30), reject 0 and 31", {}, () => {
    assert.equal(p.isValidDuration(1), true);
    assert.equal(p.isValidDuration(15), true);
    assert.equal(p.isValidDuration(30), true);
    assert.equal(p.isValidDuration(0), false);
    assert.equal(p.isValidDuration(31), false);
  });
  it(
    "isValidDurationR2V should accept 15 (1.5 keeps its range) and 30 (meta), reject 31",
    {},
    () => {
      assert.equal(p.isValidDurationR2V(15), true);
      assert.equal(p.isValidDurationR2V(30), true);
      assert.equal(p.isValidDurationR2V(31), false);
    }
  );
  it(
    "isValidDurationExtension should accept 2 (grok) and 3 (both), reject 1 and 11",
    {},
    () => {
      assert.equal(p.isValidDurationExtension(2), true);
      assert.equal(p.isValidDurationExtension(3), true);
      assert.equal(p.isValidDurationExtension(1), false);
      assert.equal(p.isValidDurationExtension(11), false);
    }
  );
});

// the inputs a request carries are wire rows cut from the ref tables, one per
// input: an image, a clip, a keyframe
const imgA = {
  ordinal: 0,
  cdnUrl: "https://cdn.test/upload/user_a/1700000000000-img_a.png",
  width: 1280,
  height: 720,
  designation: "REFERENCE",
  attachmentId: "img_a",
  sourceBatchId: null,
  name: "img_a.png",
  mime: "image/png"
} satisfies ImageRefWireProps;
const imgB = {
  ...imgA,
  ordinal: 1,
  attachmentId: "img_b",
  name: "img_b.png"
} satisfies ImageRefWireProps;
const imgC = {
  ...imgA,
  ordinal: 2,
  attachmentId: "img_c",
  name: "img_c.png"
} satisfies ImageRefWireProps;
const sourceImage = {
  ...imgA,
  designation: "SOURCE"
} satisfies ImageRefWireProps;
const firstFrame = {
  ...imgA,
  designation: "FIRST_FRAME",
  attachmentId: "img_f",
  name: "img_f.png"
} satisfies ImageRefWireProps;
const lastFrame = {
  ...imgA,
  designation: "LAST_FRAME",
  attachmentId: "img_l",
  name: "img_l.png"
} satisfies ImageRefWireProps;
const vidA = {
  ordinal: 0,
  start_offset: null,
  end_offset: null,
  cdnUrl: "https://cdn.test/upload/user_a/1700000000000-vid_a.mp4",
  width: 1280,
  height: 720,
  attachmentId: "vid_a",
  sourceBatchId: null,
  name: "vid_a.mp4",
  mime: "video/mp4",
  playbackDuration: 8000,
  designation: "SOURCE",
  fps: null
} satisfies VideoRefWireProps;
// seconds = tick / 3
const keyframeA = {
  ordinal: 0,
  tick: 4,
  cdnUrl: "https://cdn.test/upload/user_a/1700000000000-k1.png",
  width: 1280,
  height: 720,
  mime: "image/png",
  attachmentId: "k1",
  sourceBatchId: null,
  name: "k1.png"
} satisfies KeyframeWireProps;
const keyframeB = {
  ...keyframeA,
  ordinal: 1,
  tick: 8,
  attachmentId: "k2",
  name: "k2.png"
} satisfies KeyframeWireProps;

const t2v = { intent: "text_to_video", setIntent: true } satisfies AIChatRequestVideoGenFields;
const r2vOneImage = {
  intent: "reference_to_video",
  setIntent: true,
  imageRefs: [imgA]
} satisfies AIChatRequestVideoGenFields;
const extendClassic = {
  intent: "extend",
  setIntent: true,
  sourceVideo: vidA
} satisfies AIChatRequestVideoGenFields;
const editClip = {
  intent: "edit",
  setIntent: true,
  sourceVideo: vidA
} satisfies AIChatRequestVideoGenFields;

describe("arToFloat", () => {
  it("should map the nine labels to width / height", {}, () => {
    assert.equal(Object.keys(p.arToFloat).length, 9);
    assert.equal(p.arToFloat["16:9"], 1.77778);
    assert.equal(p.arToFloat["9:16"], 0.5625);
    assert.equal(p.arToFloat["1:1"], 1.0);
  });
});

describe("getVideoGenJobCounts", () => {
  it("should return all zeros when no fields are sent", {}, () => {
    assert.deepEqual(p.getVideoGenJobCounts(undefined), {
      audioRefs: 0,
      firstFrame: 0,
      imageRefs: 0,
      keyframes: 0,
      lastFrame: 0,
      sourceImage: 0,
      sourceVideo: 0,
      videoRefs: 0
    });
  });
  it("should count lists by length and singles as 0 | 1", {}, () => {
    const counts = p.getVideoGenJobCounts({
      intent: "reference_to_video",
      setIntent: true,
      imageRefs: [imgA, imgB, imgC],
      keyframes: [keyframeA, keyframeB],
      sourceVideo: vidA,
      firstFrame
    });
    assert.equal(counts.imageRefs, 3);
    assert.equal(counts.keyframes, 2);
    assert.equal(counts.sourceVideo, 1);
    assert.equal(counts.firstFrame, 1);
    assert.equal(counts.lastFrame, 0);
    assert.equal(counts.audioRefs, 0);
    assert.equal(counts.videoRefs, 0);
    assert.equal(counts.sourceImage, 0);
  });
});

describe("getRouting", () => {
  it("text_to_video with no inputs is T2V and consistent", {}, () => {
    const r = p.getRouting(p.getVideoGenJobCounts(t2v), "text_to_video");
    assert.equal(r.isT2V, true);
    assert.equal(r.isConsistent, true);
  });
  it("text_to_video with an image ref is inconsistent (every flag false)", {}, () => {
    const r = p.getRouting(
      p.getVideoGenJobCounts({ ...t2v, imageRefs: [imgA] }),
      "text_to_video"
    );
    assert.equal(r.isT2V, false);
    assert.equal(r.isR2V, false);
    assert.equal(r.isConsistent, false);
  });
  it("image_to_video needs a still (source image or first frame)", {}, () => {
    const withStill = p.getRouting(
      p.getVideoGenJobCounts({ intent: "image_to_video", setIntent: true, sourceImage }),
      "image_to_video"
    );
    const without = p.getRouting(p.getVideoGenJobCounts(t2v), "image_to_video");
    assert.equal(withStill.isI2V, true);
    assert.equal(without.isI2V, false);
    assert.equal(without.isConsistent, false);
  });
  it("reference_to_video needs at least one reference input (a last frame counts)", {}, () => {
    const lastFrameOnly = p.getRouting(
      p.getVideoGenJobCounts({ intent: "reference_to_video", setIntent: true, lastFrame }),
      "reference_to_video"
    );
    assert.equal(lastFrameOnly.isR2V, true);
    assert.equal(p.getRouting(p.getVideoGenJobCounts(t2v), "reference_to_video").isConsistent, false);
  });
  it("edit and extend both need exactly one source video", {}, () => {
    assert.equal(p.getRouting(p.getVideoGenJobCounts(editClip), "edit").isEdit, true);
    assert.equal(p.getRouting(p.getVideoGenJobCounts(extendClassic), "extend").isExtension, true);
    assert.equal(p.getRouting(p.getVideoGenJobCounts(t2v), "extend").isConsistent, false);
  });
});

describe("providerHelper / modelHelper", () => {
  it("providerHelper resolves gemini, and grok for everything else", {}, () => {
    assert.equal(p.providerHelper("gemini"), "gemini");
    assert.equal(p.providerHelper("grok"), "grok");
    assert.equal(p.providerHelper(), "grok");
    assert.equal(p.providerHelper("openai"), "grok");
  });
  it("modelHelper passes a video model through", {}, () => {
    assert.equal(
      p.modelHelper("grok", false, false, "grok-imagine-video-1.5-lite"),
      "grok-imagine-video-1.5-lite"
    );
  });
  it("modelHelper falls back per provider, classic for grok edits / extensions", {}, () => {
    assert.equal(p.modelHelper("gemini", false, false, "gpt-5.4"), "gemini-omni-1.1-flash");
    assert.equal(p.modelHelper("grok", true, false), "grok-imagine-video");
    assert.equal(p.modelHelper("grok", false, true), "grok-imagine-video");
    assert.equal(p.modelHelper("grok", false, false), "grok-imagine-video-1.5");
  });
});

describe("videoGenJobHelper", () => {
  it("should resolve provider, model, intent and routing from a request", {}, () => {
    const h = p.videoGenJobHelper("grok", "grok-imagine-video", extendClassic);
    assert.equal(h.provider, "grok");
    assert.equal(h.model, "grok-imagine-video");
    assert.equal(h.intent, "extend");
    assert.equal(h.isExtension, true);
    assert.equal(h.isConsistent, true);
    assert.equal(h.counts.sourceVideo, 1);
  });
  it("should default to a grok text_to_video turn with nothing passed", {}, () => {
    const h = p.videoGenJobHelper();
    assert.equal(h.provider, "grok");
    assert.equal(h.model, "grok-imagine-video-1.5");
    assert.equal(h.intent, "text_to_video");
    assert.equal(h.isT2V, true);
  });
});

describe("durationValidation", () => {
  it("should cap a classic reference generation at 10 when 12 is sent", {}, () => {
    assert.equal(
      p.durationValidation("grok", "grok-imagine-video", { ...r2vOneImage, durationSeconds: 12 }),
      10
    );
  });
  it("should default a 1.5 reference generation to 15", {}, () => {
    assert.equal(p.durationValidation("grok", "grok-imagine-video-1.5", r2vOneImage), 15);
  });
  it("should default a classic reference generation to 10", {}, () => {
    assert.equal(p.durationValidation("grok", "grok-imagine-video", r2vOneImage), 10);
  });
  it("should default an omni reference generation to 10", {}, () => {
    assert.equal(
      p.durationValidation("gemini", "gemini-omni-1.1-flash", { ...r2vOneImage, setIntent: false }),
      10
    );
  });
  it("should keep 4 for a classic extension and default to 10 without a value", {}, () => {
    assert.equal(
      p.durationValidation("grok", "grok-imagine-video", { ...extendClassic, durationSeconds: 4 }),
      4
    );
    assert.equal(p.durationValidation("grok", "grok-imagine-video", extendClassic), 10);
  });
  it("should return undefined for an edit with or without a value (the clip keeps its length)", {}, () => {
    assert.equal(
      p.durationValidation("grok", "grok-imagine-video", { ...editClip, durationSeconds: 8 }),
      undefined
    );
    assert.equal(p.durationValidation("gemini", "gemini-omni-1.1-flash", editClip), undefined);
  });
  it("should default text_to_video to 15 on grok and 10 on omni, keeping a valid value", {}, () => {
    assert.equal(p.durationValidation("grok", "grok-imagine-video-1.5", t2v), 15);
    assert.equal(
      p.durationValidation("gemini", "gemini-omni-flash-preview", { ...t2v, setIntent: false, durationSeconds: 7 }),
      7
    );
  });
  it("should default image_to_video on lite to 15", {}, () => {
    assert.equal(
      p.durationValidation("grok", "grok-imagine-video-1.5-lite", {
        intent: "image_to_video",
        setIntent: true,
        sourceImage
      }),
      15
    );
  });
  it("should return undefined when the intent and the inputs disagree", {}, () => {
    assert.equal(
      p.durationValidation("grok", "grok-imagine-video-1.5", { ...t2v, imageRefs: [imgA], durationSeconds: 8 }),
      undefined
    );
  });
});

describe("aspectRatioValidation", () => {
  it("should return the label's float for a grok ratio", {}, () => {
    assert.equal(
      p.aspectRatioValidation("grok", "grok-imagine-video-1.5", { ...t2v, aspectRatio: "21:9" }),
      2.33333
    );
  });
  it("should fall back to 16:9 for a grok-only ratio on omni", {}, () => {
    assert.equal(
      p.aspectRatioValidation("gemini", "gemini-omni-1.1-flash", { ...t2v, setIntent: false, aspectRatio: "21:9" }),
      1.77778
    );
  });
  it("should return 0.5625 for 9:16 on omni", {}, () => {
    assert.equal(
      p.aspectRatioValidation("gemini", "gemini-omni-1.1-flash", { ...t2v, setIntent: false, aspectRatio: "9:16" }),
      0.5625
    );
  });
  it("should default to 16:9 with no fields", {}, () => {
    assert.equal(p.aspectRatioValidation("grok", "grok-imagine-video"), 1.77778);
  });
});

describe("resolutionValidation", () => {
  it("defaults: 1080p on omni, 1.5 and lite; 720p on classic", {}, () => {
    assert.equal(p.resolutionValidation("gemini", "gemini-omni-1.1-flash", { ...t2v, setIntent: false }), "1080p");
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video-1.5", t2v), "1080p");
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video-1.5-lite", t2v), "1080p");
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video", t2v), "720p");
  });
  it("defaults a 1.5 reference generation to 720p and leaves lite undefined there", {}, () => {
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video-1.5", r2vOneImage), "720p");
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video-1.5-lite", r2vOneImage), undefined);
  });
  it("caps a 1.5 reference generation at 720p when 1080p is sent, keeps 480p on classic", {}, () => {
    assert.equal(
      p.resolutionValidation("grok", "grok-imagine-video-1.5", { ...r2vOneImage, resolution: "1080p" }),
      "720p"
    );
    assert.equal(
      p.resolutionValidation("grok", "grok-imagine-video", { ...r2vOneImage, resolution: "480p" }),
      "480p"
    );
  });
  it("passes every omni tier but 480p on a reference generation", {}, () => {
    assert.equal(
      p.resolutionValidation("gemini", "gemini-omni-1.1-flash", { ...r2vOneImage, setIntent: false, resolution: "4k" }),
      "4k"
    );
    assert.equal(
      p.resolutionValidation("gemini", "gemini-omni-1.1-flash", { ...r2vOneImage, setIntent: false, resolution: "480p" }),
      "1080p"
    );
  });
  it("text_to_video: classic caps 1080p to 720p, 1.5 keeps 1080p, grok with 4k falls to 1080p, omni keeps 360p", {}, () => {
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video", { ...t2v, resolution: "1080p" }), "720p");
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video-1.5", { ...t2v, resolution: "1080p" }), "1080p");
    assert.equal(p.resolutionValidation("grok", "grok-imagine-video-1.5", { ...t2v, resolution: "4k" }), "1080p");
    assert.equal(
      p.resolutionValidation("gemini", "gemini-omni-flash-preview", { ...t2v, setIntent: false, resolution: "360p" }),
      "360p"
    );
    assert.equal(
      p.resolutionValidation("gemini", "gemini-omni-flash-preview", { ...t2v, setIntent: false, resolution: "480p" }),
      "1080p"
    );
  });
  it("extension and edit: classic keeps 480p, 1.5 falls to 720p, omni keeps 360p", {}, () => {
    assert.equal(
      p.resolutionValidation("grok", "grok-imagine-video", { ...extendClassic, resolution: "480p" }),
      "480p"
    );
    assert.equal(
      p.resolutionValidation("grok", "grok-imagine-video-1.5", { ...extendClassic, resolution: "1080p" }),
      "720p"
    );
    assert.equal(
      p.resolutionValidation("gemini", "gemini-omni-1.1-flash", { ...editClip, setIntent: false, resolution: "360p" }),
      "360p"
    );
  });
});

const META = "muse-video-2.0";
const metaT2V = { intent: "text_to_video", setIntent: false } satisfies AIChatRequestVideoGenFields;
const metaR2V = {
  intent: "reference_to_video",
  setIntent: false,
  imageRefs: [imgA]
} satisfies AIChatRequestVideoGenFields;
const metaExtend = {
  intent: "extend",
  setIntent: false,
  sourceVideo: vidA
} satisfies AIChatRequestVideoGenFields;
const metaEdit = {
  intent: "edit",
  setIntent: false,
  sourceVideo: vidA
} satisfies AIChatRequestVideoGenFields;

describe("meta: muse-video-2.0", () => {
  it("is a video gen model, apart from grok and gemini", {}, () => {
    assert.equal(p.isVideoGenModel(META), true);
    assert.equal(p.isMetaVideoGenModel(META), true);
    assert.equal(p.isGrokVideoGenModel(META), false);
    assert.equal(p.isGeminiVideoGenModel(META), false);
  });
  it("providerHelper keeps meta; modelHelper falls back to muse-video-2.0", {}, () => {
    assert.equal(p.providerHelper("meta"), "meta");
    assert.equal(p.providerHelper("gemini"), "gemini");
    assert.equal(p.providerHelper("grok"), "grok");
    assert.equal(p.modelHelper("meta", false, false, undefined), META);
    assert.equal(p.modelHelper("meta", true, true, "gpt-5.4"), META);
  });
  it("videoGenJobHelper reports meta and leaves setIntent to the request", {}, () => {
    const asked = p.videoGenJobHelper("meta", META, metaT2V);
    assert.equal(asked.provider, "meta");
    assert.equal(asked.model, META);
    assert.equal(asked.setIntent, false);
    assert.equal(asked.isT2V, true);
    assert.equal(p.videoGenJobHelper("meta", META, { ...metaT2V, setIntent: true }).setIntent, true);
  });
  it("handleAspectRatio keeps meta's six, falls back to 16:9", {}, () => {
    for (const ar of ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"] as const) {
      assert.equal(p.handleAspectRatio(META, ar), ar);
    }
    assert.equal(p.handleAspectRatio(META, "2:3"), "16:9");
    assert.equal(p.handleAspectRatio(META, "5:2"), "16:9");
    assert.equal(p.handleAspectRatio(META), "16:9");
  });
  it("every resolution handler answers 720p whatever is asked", {}, () => {
    for (const r of [undefined, "720p", "1080p", "480p", "4k"] as const) {
      assert.equal(p.handleResolution(META, r), "720p");
      assert.equal(p.handleResolutionR2V(META, r), "720p");
      assert.equal(p.handleResolutionExtension(META, r), "720p");
    }
  });
  it("handleDuration and handleDurationR2V: 4 to 30, default 10", {}, () => {
    assert.equal(p.handleDuration(META, 4), 4);
    assert.equal(p.handleDuration(META, 30), 30);
    assert.equal(p.handleDuration(META, 3), 10);
    assert.equal(p.handleDuration(META, 31), 10);
    assert.equal(p.handleDuration(META), 10);
    assert.equal(p.handleDurationR2V(META, 20), 20);
    assert.equal(p.handleDurationR2V(META, 2), 10);
    assert.equal(p.handleDurationR2V(META), 10);
    assert.equal(p.isValidDurationR2V(30), true);
    assert.equal(p.isValidDurationR2V(31), false);
  });
  it("handleDurationExtension: 8 to 10, default 10", {}, () => {
    assert.equal(p.handleDurationExtension(META, 8), 8);
    assert.equal(p.handleDurationExtension(META, 9), 9);
    assert.equal(p.handleDurationExtension(META, 10), 10);
    assert.equal(p.handleDurationExtension(META, 7), 10);
    assert.equal(p.handleDurationExtension(META), 10);
  });
  it("reference counts: 20 images, 5 videos, 5 audios, no keyframe parameter", {}, () => {
    assert.equal(p.handleReferenceImageCount(META, 1), 1);
    assert.equal(p.handleReferenceImageCount(META, 20), 20);
    assert.equal(p.handleReferenceImageCount(META, 21), undefined);
    assert.equal(p.handleReferenceImageCount(META, 0), undefined);
    assert.equal(p.handleReferenceVideoCount(META, 5), 5);
    assert.equal(p.handleReferenceVideoCount(META, 6), undefined);
    assert.equal(p.handleReferenceAudiosCount(META, 5), 5);
    assert.equal(p.handleReferenceAudiosCount(META, 6), undefined);
    assert.equal(p.handleKeyframesCount(META, 2), undefined);
  });
  it("durationValidation: asked value inside the mode's range, else 10; an edit carries none", {}, () => {
    assert.equal(p.durationValidation("meta", META, { ...metaT2V, durationSeconds: 20 }), 20);
    assert.equal(p.durationValidation("meta", META, metaT2V), 10);
    assert.equal(p.durationValidation("meta", META, { ...metaR2V, durationSeconds: 20 }), 20);
    assert.equal(p.durationValidation("meta", META, metaR2V), 10);
    assert.equal(p.durationValidation("meta", META, { ...metaExtend, durationSeconds: 8 }), 8);
    assert.equal(p.durationValidation("meta", META, { ...metaExtend, durationSeconds: 5 }), 10);
    assert.equal(p.durationValidation("meta", META, metaExtend), 10);
    assert.equal(p.durationValidation("meta", META, { ...metaEdit, durationSeconds: 12 }), undefined);
  });
  it("aspectRatioValidation: meta's six as floats, anything else 16:9", {}, () => {
    assert.equal(p.aspectRatioValidation("meta", META, { ...metaT2V, aspectRatio: "1:1" }), 1.0);
    assert.equal(p.aspectRatioValidation("meta", META, { ...metaT2V, aspectRatio: "21:9" }), 2.33333);
    assert.equal(p.aspectRatioValidation("meta", META, { ...metaT2V, aspectRatio: "2:3" }), 1.77778);
    assert.equal(p.aspectRatioValidation("meta", META, { ...metaT2V, aspectRatio: "5:2" }), 1.77778);
    assert.equal(p.aspectRatioValidation("meta", META, metaT2V), 1.77778);
  });
  it("input mime checks: mp4 and mov video, wav and mpeg audio, meta's five image types", {}, () => {
    assert.equal(p.metaVideoMimeInputValid("video/mp4"), true);
    assert.equal(p.metaVideoMimeInputValid("video/mov"), true);
    assert.equal(p.metaVideoMimeInputValid("video/webm"), false);
    assert.equal(p.metaVideoMimeInputValid("video/mpeg"), false);
    assert.equal(p.metaAudioMimeInputValid("audio/wav"), true);
    assert.equal(p.metaAudioMimeInputValid("audio/mpeg"), true);
    assert.equal(p.metaAudioMimeInputValid("audio/ogg"), false);
    assert.equal(p.metaAudioMimeInputValid("audio/mp3"), false);
    for (const m of ["image/jpeg", "image/png", "image/webp", "image/gif", "image/x-icon"]) {
      assert.equal(p.metaImageMimeInputValid(m), true);
    }
    assert.equal(p.metaImageMimeInputValid("image/heic"), false);
    assert.equal(p.metaImageMimeInputValid("image/avif"), false);
  });
  it("resolutionValidation is 720p in every mode", {}, () => {
    assert.equal(p.resolutionValidation("meta", META, metaT2V), "720p");
    assert.equal(p.resolutionValidation("meta", META, { ...metaT2V, resolution: "1080p" }), "720p");
    assert.equal(p.resolutionValidation("meta", META, { ...metaT2V, resolution: "4k" }), "720p");
    assert.equal(p.resolutionValidation("meta", META, { ...metaR2V, resolution: "720p" }), "720p");
    assert.equal(p.resolutionValidation("meta", META, { ...metaExtend, resolution: "480p" }), "720p");
    assert.equal(p.resolutionValidation("meta", META, metaEdit), "720p");
  });
});
