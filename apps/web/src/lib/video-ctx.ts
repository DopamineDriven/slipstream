import { VideoGenValidation } from "@slipstream/video-gen";

export const videoCtx = new VideoGenValidation();

export function videoGenCapableModel(s: string) {
  return videoCtx.isVideoGenModel(s);
}
