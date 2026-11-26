#!/usr/bin/env bash
set -euo pipefail

if [ -z "${XAI_API_KEY:-}" ]; then
    if [ -f .env ]; then
        export $(grep -v '^#' .env | grep -v '^$' | xargs)
    else
        echo "Error: XAI_API_KEY unset and no .env file found"
        exit 1
    fi
fi

# aspect_ratio?: "1:1" | "16:9" | "9:16" | "4:3" | "3:4" | "3:2" | "2:3" | "21:9" | "5:2"

# resolution?: "480p" | "720p" | "1080p";

# duration?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12  | 13 | 14 | 15 | null (default: 8; min: 1; max: 15) --> accepts `number | `${number}` `

# output?: { upload_url: string }  --> Output destination for generated video. Signed URL to upload the generated video via HTTP PUT.

# reference_audios overview:
# - reference_audios?: { url: string | null; voice_id: string | null }[];
# - url: Base64-encoded audio data URL (e.g.data:audio/wav;base64,...) or an http(s) URL to a downloadable audio clip of at most 15 seconds. Mutually exclusive with `voice_id`
# - voice_id: "altair" | "ara" | "atlas" | "aurora" | "carina" | "castor" | "celeste" | "cosmo" | "eve" | "helios" | "helix" | "iris" | "kepler" | "leo" | "liora" | "lumen" | "luna" | "lux" | "nakash" | "orion" | "perseus" | "rex" | "sal" | "sirius" | "una" | "ursa" | "zagan" | "zenith" | "zigel"; mutually exclusive with `url`

# reference_images?: { url: string; }[] --> Public URL or base64-encoded data URL of the image (JPEG, PNG, or WebP). Also accepts `image_url` for compatability.  Optional reference images for reference-to-video (R2V) generation. When provided generates video using these images as style/content references

# image?: { url: string; };  Image input for generation and editing requests. Public URL or base64-encoded data URL of the image (JPEG, PNG, or WebP); also accepts `image_url` for compatability.

# keyframes overview:
# - keyframes?: { image: { url: string; }; timestamp_s: number; }[];
# Optional mid-video keyframe anchors, strictly between the endpoint pins (`image` as the first frame, `last_frame` as the last). Each entry pins an image to appear literally at its timestamp. 4 entries max.
# `timestamp_s` is anchor time in seconds, strictly inside the clip (0 < t < duration).
# `url` is a public URL or base64-encoded data URL of the image (JPEG, PNG, or WebP); also accepts `image_url` for compatability.

# model: "grok-imagine-video" | "grok-imagine-video-1.5" | "grok-imagine-video-1.5-lite"

# response: A unique request ID to poll for the result, eg, `{ "request_id": "41eb9a5f-cbd4-9f21-8d59-79005f1e61b7" }`

curl -s https://api.x.ai/v1/videos/generations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -d '{
    "model": "grok-imagine-video-1.5",
    "prompt": "A serene lake at sunrise with mist rolling over the water"
  }'


# Get video generation results (polling)

# curl -s "https://api.x.ai/v1/videos/$VIDEO_REQUEST_ID" \
#   -H "Authorization: Bearer $XAI_API_KEY"

# output example:
# {
#   "status": "done",
#   "video": {
#     "url": "https://vidgen.x.ai/xai-vidgen-bucket/xai-video-cb3a83ec-322f-4318-990d-166bab11d328.mp4",
#     "duration": 1,
#     "respect_moderation": true
#   },
#   "model": "grok-imagine-video",
#   "usage": {
#     "cost_in_usd_ticks": 500000000
#   },
#   "progress": 100
# }

# status: "done" | "pending" | "failed";
# Status of the video generation: "done" when the video is ready.

# error: { code: "invalid_argument" | "permission_denied" | "failed_precondition" | "service_unavailable" | "internal_error"; message: string } | null;
# Structured error returned when video generation fails.

# model: string | null;
# The model used to generate the video. Omitted when status is "failed".

# progress: number | null (min: 0; max: 100)
# Approximate completion percentage for the video generation task (0-100). if `status="pending"` progress between 0-99; if `status="done"` progress is 100; when `status="failed"` progress is omitted

# usage: { cost_in_usd_ticks: number; input_tokens: number | null; input_token_details: { cached_tokens: number; image_tokens: number; text_tokens: number; } | null; output_tokens: number | null; output_token_details: { image_tokens: number; reasoning_tokens: number; text_tokens: number; } | null; total_tokens: number | null; }
# `cost_in_usd_ticks` is the cost of this request expressed in USD ticks. One USD cent equals 100,000,000 ticks, so one US dollar equals 10,000,000,000 ticks.

# video: { duration: number; respect_moderation: boolean; url: string | null; } | null;
# duration in seconds; if respect_moderation is false url is null.
