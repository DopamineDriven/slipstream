import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  InlinePostImageUploadProps,
  PosterPostUploadProps,
  VideoPostUploadProps
} from "@/types/index.ts";
import { PrismaUtilsService } from "@/prisma/utils.ts";
import type { PrismaDbService } from "@slipstream/db/factory";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AudioRefCreateManyVideoGenJobInput,
  ImageGenJobUncheckedCreateWithoutRequestMessageInput,
  ImageRefCreateManyVideoGenJobInput,
  ImageRefCreateWithoutVideoGenJobInput,
  KeyframeCreateWithoutVideoGenJobInput,
  MessageBlockUncheckedCreateWithoutMessageInput,
  VideoGenJobUncheckedCreateWithoutRequestMessageInput,
  VideoRefCreateManyVideoGenJobInput
} from "@slipstream/db/node/generated/models";
import type { OutputQualityRT, OutputSizeRT } from "@slipstream/img-gen";
import type {
  AIChatRequestFlexi,
  AIChatRequestVideoGenFields,
  AIChatResponsePosterSubFields,
  AIChatResponseVideoGenSubFields,
  InlineImageGenAggProps
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export class PrismaDtoService extends PrismaUtilsService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, isProd);
  }

  public inlineImagePostUploadObj({
    cdnUrl,
    conversationId,
    facilitatingModel,
    filename,
    format,
    generatingModel,
    mime,
    kind,
    size,
    provider,
    revisedPrompt,
    s3LastModified,
    s3RTHelper,
    seriesId,
    seriesOrdinal,
    specs,
    uploadDuration,
    userId
  }: InlinePostImageUploadProps) {
    return {
      assetType: specs.type,
      batchId: null,
      bucket: s3RTHelper.bucket,
      cacheControl: s3RTHelper.cacheControl ?? null,
      cdnUrl,
      checksumAlgo: s3RTHelper.checksum?.algo ?? "CRC32",
      checksumSha256: s3RTHelper.checksum?.value ?? null,
      compatCdnUrl: cdnUrl,
      compatExt: specs.format,
      compatKey: s3RTHelper.key,
      compatMime: mime,
      generationGroupId: null,
      compatReadyAt: null,
      compatS3ObjectId: s3RTHelper.s3ObjectId,
      compatStatus: "ALIASED",
      compatVersionId: s3RTHelper.versionId,
      contentDisposition: s3RTHelper.contentDisposition ?? null,
      contentEncoding: null,
      conversationId,
      draftId: null,
      etag: s3RTHelper.etag ?? null,
      expiresAt: s3RTHelper.expires,
      ext: format,
      filename,
      key: s3RTHelper.key,
      mime,
      origin: "GENERATED",
      publicUrl: s3RTHelper.publicUrl,
      region: "us-east-1",
      s3LastModified,
      s3ObjectId: s3RTHelper.s3ObjectId,
      compatFilename: filename,
      compatSize: size,

      seriesId,
      size,
      sourceUrl: "buffer",
      sseAlgorithm: null,
      sseKmsKeyId: null,
      status: "READY",
      storageClass: s3RTHelper.storageClass ?? null,
      uploadDuration,
      thumbnailKey: null,
      uploadMethod: "SERVER",
      userId,
      versionId: s3RTHelper.versionId,
      image: {
        animated: specs.animated,
        width: specs.width,
        height: specs.height,
        aspectRatio: specs.width / specs.height,
        cameraMake: null,
        cameraModel: null,
        colorSpace: specs.colorSpace,
        colorModel:
          specs.colorModel === "grayscale-alpha"
            ? "grayscale_alpha"
            : specs.colorModel,
        dominantColorHex: null,
        exifDateTimeOriginal: specs.exifDateTimeOriginal
          ? new Date(specs.exifDateTimeOriginal)
          : null,
        format: specs.format,
        frames: specs.frames,
        gpsLat: null,
        gpsLon: null,
        hasAlpha: specs.hasAlpha,
        iccProfile: specs.iccProfile,
        lensModel: null,
        orientation: specs.orientation
      },
      originalImage: {
        animated: specs.animated,
        width: specs.width,
        height: specs.height,
        aspectRatio: specs.width / specs.height,
        cameraMake: null,
        cameraModel: null,
        colorSpace: specs.colorSpace,
        colorModel:
          specs.colorModel === "grayscale-alpha"
            ? "grayscale_alpha"
            : specs.colorModel,
        dominantColorHex: null,
        exifDateTimeOriginal: specs.exifDateTimeOriginal
          ? new Date(specs.exifDateTimeOriginal)
          : null,
        format: specs.format,
        frames: specs.frames,
        gpsLat: null,
        gpsLon: null,
        hasAlpha: specs.hasAlpha,
        iccProfile: specs.iccProfile,
        lensModel: null,
        orientation: specs.orientation
      },
      inlineImageGenOutput: {
        ext: format,
        mime,
        facilitatingModel,
        generatingModel,
        width: specs.width,
        height: specs.height,
        kind,
        provider,
        revisedPrompt,
        seriesId,
        seriesOrdinal
      }
    } satisfies InlineImageGenAggProps;
  }

  /**
   * the video twin of inlineImagePostUploadObj — s3 result + videodown
   * analysis + the provider's ids folded into the one envelope that rides
   * the PERSISTING chunk, the ai_chat_response, and handleAiChatResponse.
   * seriesId is ours (the cuid2 that is the filename stem and itemId);
   * generationGroupId is the provider's response id (omni interaction id,
   * grok request_id); jobId is the VideoGenJob row
   */
  public videoPostUploadObj({
    analysis,
    content,
    ext,
    facilitatingModel,
    filename,
    generatingModel,
    generationGroupId,
    jobId,
    mime,
    poster,
    provider,
    conversationId,
    s3RTHelper,
    seriesId,
    size,
    uploadDuration,
    userId
  }: VideoPostUploadProps) {
    const { specs, keyframes, waveform } = analysis;
    const width = specs.displayWidth ?? specs.width ?? 0;
    const height = specs.displayHeight ?? specs.height ?? 0;
    return {
      seriesId,
      draftId: null,
      batchId: null,
      s3ObjectId: s3RTHelper.s3ObjectId,
      userId,
      assetType: "VIDEO",
      uploadMethod: "GENERATED",
      compatFilename: filename,
      compatSize: size,
      conversationId,
      origin: "GENERATED",
      status: "READY",
      size,
      compatKey: s3RTHelper.key,
      compatStatus: "ALIASED",
      compatCdnUrl: s3RTHelper.cdnUrl,
      compatReadyAt: new Date(Date.now()),
      compatVersionId: s3RTHelper.versionId,
      compatS3ObjectId: s3RTHelper.s3ObjectId,
      compatMime: mime,
      compatExt: ext,
      uploadDuration,
      cdnUrl: s3RTHelper.cdnUrl,
      publicUrl: s3RTHelper.publicUrl,
      sourceUrl: "buffer",
      // the row-level hot-path copy of the poster's cdn url
      thumbnailKey: poster.cdnUrl,
      bucket: s3RTHelper.bucket,
      key: s3RTHelper.key,
      versionId: s3RTHelper.versionId,
      region: "us-east-1",
      cacheControl: s3RTHelper.cacheControl ?? null,
      contentDisposition: s3RTHelper.contentDisposition ?? null,
      contentEncoding: null,
      expiresAt: s3RTHelper.expires,
      filename,
      ext,
      mime,
      etag: s3RTHelper.etag ?? null,
      checksumAlgo: s3RTHelper.checksum?.algo ?? "CRC32",
      checksumSha256: s3RTHelper.checksum?.value ?? null,
      storageClass: s3RTHelper.storageClass ?? null,
      sseAlgorithm: null,
      sseKmsKeyId: null,
      s3LastModified: s3RTHelper.lastModified
        ? new Date(s3RTHelper.lastModified)
        : null,
      video: {
        format: specs.format,
        width,
        height,
        aspectRatio: specs.aspectRatio ?? (height > 0 ? width / height : null),
        // VideoMetadata.duration is milliseconds; the header walk wins, the
        // decoded audio track is the fallback
        duration:
          specs.durationMs ?? (waveform ? waveform.durationSec * 1000 : 0),
        frameRate: specs.frameRate,
        bitrate: specs.bitrateKbps,
        codec: specs.videoCodec,
        hasAudio: specs.hasAudio,
        resolution: specs.resolution,
        orientation: null,
        rotation: specs.rotation,
        waveformPeaks: this.extractor.waveformPeaksColumn(waveform),
        thumbnailCount: 1,
        keyframeTimes: Array.from(keyframes.timesMs)
      },
      videoGenOutput: {
        jobId,
        kind: "FINAL",
        mime,
        ext,
        content,
        provider,
        cdnUrl: s3RTHelper.cdnUrl,
        width,
        height,
        posterCdnUrl: poster.cdnUrl,
        posterWidth: poster.width,
        posterHeight: poster.height,
        generatingModel,
        facilitatingModel
      },
      generationGroupId,
      originalVideo: {
        format: specs.format,
        width,
        height,
        aspectRatio: specs.aspectRatio ?? (height > 0 ? width / height : null),
        // VideoMetadata.duration is milliseconds; the header walk wins, the
        // decoded audio track is the fallback
        duration:
          specs.durationMs ?? (waveform ? waveform.durationSec * 1000 : 0),
        frameRate: specs.frameRate,
        bitrate: specs.bitrateKbps,
        codec: specs.videoCodec,
        hasAudio: specs.hasAudio,
        resolution: specs.resolution,
        orientation: null,
        rotation: specs.rotation,
        waveformPeaks: this.extractor.waveformPeaksColumn(waveform),
        thumbnailCount: 1,
        keyframeTimes: Array.from(keyframes.timesMs)
      }
    } satisfies AIChatResponseVideoGenSubFields;
  }

  /**
   * the poster's IMAGE attachment row (origin GENERATED) with its nested
   * Poster row — always its own attachment; the video row points at it by
   * thumbnailKey and the output row by posterCdnUrl. No ids: the persist
   * mints the poster first and connects it from the video's nested create
   */
  public posterPostUploadObj({
    facilitatingModel,
    filename,
    generatingModel,
    generatingProvider,
    generationGroupId,
    mime,
    s3RTHelper,
    seriesId,
    conversationId,
    size,
    source,
    specs,
    timestampMs,
    uploadDuration,
    userId
  }: PosterPostUploadProps) {
    return {
      seriesId,
      draftId: null,
      batchId: null,
      s3ObjectId: s3RTHelper.s3ObjectId,
      userId,
      origin: "GENERATED",
      status: "READY",
      size,
      compatKey: s3RTHelper.key,
      compatStatus: "ALIASED",
      compatCdnUrl: s3RTHelper.cdnUrl,
      compatReadyAt: new Date(Date.now()),
      compatVersionId: s3RTHelper.versionId,
      compatS3ObjectId: s3RTHelper.s3ObjectId,
      compatMime: mime,
      compatExt: specs.format,
      uploadDuration,
      cdnUrl: s3RTHelper.cdnUrl,
      publicUrl: s3RTHelper.publicUrl,
      sourceUrl: "buffer",
      thumbnailKey: null,
      bucket: s3RTHelper.bucket,
      key: s3RTHelper.key,
      versionId: s3RTHelper.versionId,
      region: "us-east-1",
      cacheControl: s3RTHelper.cacheControl ?? null,
      contentDisposition: s3RTHelper.contentDisposition ?? null,
      contentEncoding: null,
      expiresAt: s3RTHelper.expires,
      filename,
      ext: specs.format,
      mime,
      etag: s3RTHelper.etag ?? null,
      checksumAlgo: s3RTHelper.checksum?.algo ?? "CRC32",
      checksumSha256: s3RTHelper.checksum?.value ?? null,
      storageClass: s3RTHelper.storageClass ?? null,
      sseAlgorithm: null,
      sseKmsKeyId: null,
      s3LastModified: s3RTHelper.lastModified
        ? new Date(s3RTHelper.lastModified)
        : null,
      image: {
        animated: specs.animated,
        width: specs.width,
        height: specs.height,
        aspectRatio: specs.width / specs.height,
        cameraMake: null,
        cameraModel: null,
        colorSpace: specs.colorSpace,
        colorModel:
          specs.colorModel === "grayscale-alpha"
            ? "grayscale_alpha"
            : specs.colorModel,
        dominantColorHex: null,
        exifDateTimeOriginal: specs.exifDateTimeOriginal
          ? new Date(specs.exifDateTimeOriginal)
          : null,
        format: specs.format,
        frames: specs.frames,
        gpsLat: null,
        gpsLon: null,
        hasAlpha: specs.hasAlpha,
        iccProfile: specs.iccProfile,
        lensModel: null,
        orientation: specs.orientation
      },
      poster: {
        purpose: "VIDEO_GEN",
        source,
        timestampMs,
        cdnUrl: s3RTHelper.cdnUrl,
        width: specs.width,
        height: specs.height,
        generatingModel,
        generatingProvider,
        facilitatingModel
      },
      originalImage: {
        animated: specs.animated,
        width: specs.width,
        height: specs.height,
        aspectRatio: specs.width / specs.height,
        cameraMake: null,
        cameraModel: null,
        colorSpace: specs.colorSpace,
        colorModel:
          specs.colorModel === "grayscale-alpha"
            ? "grayscale_alpha"
            : specs.colorModel,
        dominantColorHex: null,
        exifDateTimeOriginal: specs.exifDateTimeOriginal
          ? new Date(specs.exifDateTimeOriginal)
          : null,
        format: specs.format,
        frames: specs.frames,
        gpsLat: null,
        gpsLon: null,
        hasAlpha: specs.hasAlpha,
        iccProfile: specs.iccProfile,
        lensModel: null,
        orientation: specs.orientation
      },
      uploadMethod: "GENERATED",
      generationGroupId,
      assetType: "IMAGE",
      compatFilename: filename,
      compatSize: specs.byteSize ?? 0,
      conversationId
    } satisfies AIChatResponsePosterSubFields;
  }

  public handleImgGenWorkup({
    userId,
    batchId,
    provider,
    conversationId,
    ...data
  }: AIChatRequestFlexi<{
    userId: string;
    apiKey: string | null;
    keyId: string | null;
  }>) {
    let output_quality: OutputQualityRT;

    let output_size: OutputSizeRT;

    let output_format: "jpeg" | "png" | "webp" | undefined;

    const model =
      data?.model ??
      this.fallbackImgGenModelByProvider(provider) ??
      "gpt-6.1-sol";

    if (
      data.imgGenFields?.output_quality &&
      this.handleOutputQualityCheck(data.imgGenFields.output_quality)
    ) {
      output_quality = data.imgGenFields.output_quality;
    } else {
      output_quality = undefined;
    }

    if (
      data.imgGenFields?.output_format &&
      this.handleOutputFormatCheck(data.imgGenFields.output_format)
    ) {
      output_format = data.imgGenFields.output_format;
    } else {
      output_format = undefined;
    }

    if (
      data.imgGenFields?.output_size &&
      this.handleOutputSizeCheck(data.imgGenFields.output_size)
    ) {
      output_size = data.imgGenFields.output_size;
    } else {
      output_size = undefined;
    }

    const outputCompression = this.handleImgGenCompression(model, {
        output_compression: data.imgGenFields?.output_compression,
        output_format
      }),
      outputBackground = this.handleImgGenBg(model, {
        background: data.imgGenFields?.output_background,
        format: output_format
      }),
      moderation = this.handleModeration(model, {
        moderation: data.imgGenFields?.moderation
      }),
      negativePrompt = data?.imgGenFields?.negativePrompt ?? undefined,
      seed = data?.imgGenFields?.seed ?? undefined,
      nRequested = this.handleImgGenCount(model, {
        n: data.imgGenFields?.n
      }),
      inputFidelity = this.handleInputFidelity(provider, model, {
        input_fidelity: data.imgGenFields?.input_fidelity
      }),
      personGeneration = undefined,
      progress = 0,
      partialImagesRequested = this.handlePartialImgGen(model, {
        partialImagesRequested: data.imgGenFields?.output_partial_images
      }),
      outputFormat = provider === "grok" ? "png" : (output_format ?? "png"),
      outputSize = this.handleOutputSize(model, { output_size }),
      stage = "QUEUED",
      temperature = data.temperature,
      systemPrompt = data.systemPrompt,
      maxTokens = data.maxTokens,
      prompt = data?.prompt,
      topP = data?.topP,
      nCompleted = 0,
      outputQuality = this.handleImgGenOutputQuality(model, { output_quality }),
      apiKey = data.apiKey,
      keyId = data.keyId,
      userKeyId = keyId,
      isImageGen = true,
      imageGenJob = {
        create: {
          userKeyId,
          userId,
          inputFidelity,
          moderation,
          negativePrompt,
          nRequested,
          nCompleted,
          outputBackground,
          temperature,
          systemPrompt,
          outputCompression,
          outputFormat,
          partialImagesRequested,
          outputSize,
          progress,
          seed,
          personGeneration,
          stage,
          outputQuality,
          topP,
          model:
            model ??
            this.fallbackImgGenModelByProvider(provider) ??
            "gpt-image-2",
          prompt,
          provider: this.providerToPrismaFormat(provider)
        } as const satisfies ImageGenJobUncheckedCreateWithoutRequestMessageInput
      } as const,
      messageData = {
        content: prompt,
        provider: this.providerToPrismaFormat(provider),
        senderType: "USER",
        model: model ?? "gpt-image-2.5-sunburst",
        messageType: "IMAGE_GEN",
        userId,
        userKeyId,
        isImageGen,
        imageGenJob
      } as const;
    return {
      outputBackground,
      outputCompression,
      outputFormat,
      outputQuality,
      outputSize,
      partialImagesRequested,
      personGeneration,
      progress,
      prompt,
      provider,
      model,
      moderation,
      imageGenJob,
      nCompleted,
      nRequested,
      topP,
      negativePrompt,
      seed,
      temperature,
      stage,
      userId,
      userKeyId,
      systemPrompt,
      messageData,
      inputFidelity,
      maxTokens,
      conversationId,
      batchId,
      apiKey
    };
  }

  public handleVideoGenWorkup({
    userId,
    batchId,
    conversationId,
    ...data
  }: AIChatRequestFlexi<{
    userId: string;
    apiKey: string | null;
    keyId: string | null;
  }>) {
    const {
      model,
      vidFields,
      counts,
      intent,
      isEdit,
      isConsistent,
      isExtension,
      requestedMode,
      setIntent,
      isI2V,
      isR2V,
      isT2V,
      provider
    } = this.videoGen.videoGenJobHelper(
      data.provider,
      data.model,
      data.videoGenFields
    );
    const requestedAspectRatio = this.videoGen.aspectRatioValidation(
      provider,
      model,
      vidFields
    );

    const requestedDurationSeconds = this.videoGen.durationValidation(
      provider,
      model,
      vidFields
    );

    const requestedResolution = this.videoGen.resolutionValidation(
      provider,
      model,
      vidFields
    );

    let hasAttachments: boolean;
    let keyframes: AIChatRequestVideoGenFields["keyframes"];
    let videoRefs: AIChatRequestVideoGenFields["videoRefs"];
    let imageRefs: AIChatRequestVideoGenFields["imageRefs"];
    let audioRefs: AIChatRequestVideoGenFields["audioRefs"];
    let sourceBatchId: string | undefined;
    let sourceImageAttachmentId: string | undefined;
    let sourceVideoAttachmentId: string | undefined;
    let firstFrameAttachmentId: string | undefined;
    let lastFrameAttachmentId: string | undefined;

    const systemPrompt = data.systemPrompt,
      prompt = data.prompt,
      apiKey = data.apiKey,
      localTools = data.localTools,
      messageBlocks = {
        create: [
          {
            content: prompt,
            durationMs: 0,
            type: "TEXT",
            conversationId,
            ordinal: 0
          } satisfies MessageBlockUncheckedCreateWithoutMessageInput
        ]
      } as const,
      userKeyId = data.keyId,
      temperature = data.temperature,
      maxTokens = data.maxTokens,
      videoGenEnabled = true,
      topP = data?.topP,
      progress = 0,
      stage = "QUEUED" satisfies $Enums.VideoGenStage;

    if (vidFields?.lastFrame?.attachmentId && counts.lastFrame === 1) {
      lastFrameAttachmentId = vidFields.lastFrame.attachmentId;
    } else {
      lastFrameAttachmentId = undefined;
    }

    if (vidFields?.firstFrame?.attachmentId && counts.firstFrame === 1) {
      firstFrameAttachmentId = vidFields.firstFrame.attachmentId;
    } else {
      firstFrameAttachmentId = undefined;
    }

    if (vidFields?.sourceVideo?.attachmentId && counts.sourceVideo === 1) {
      sourceVideoAttachmentId = vidFields?.sourceVideo?.attachmentId;
    } else {
      sourceVideoAttachmentId = undefined;
    }

    if (vidFields?.sourceImage?.attachmentId && counts.sourceImage === 1) {
      sourceImageAttachmentId = vidFields?.sourceImage?.attachmentId;
    } else {
      sourceImageAttachmentId = undefined;
    }

    if (batchId) {
      sourceBatchId = batchId;
      hasAttachments = true;
    } else {
      sourceBatchId = undefined;
      hasAttachments = false;
    }

    if (vidFields?.audioRefs && counts.audioRefs > 0) {
      audioRefs = vidFields.audioRefs;
    } else {
      audioRefs = undefined;
    }

    if (vidFields?.imageRefs && counts.imageRefs > 0) {
      imageRefs = vidFields.imageRefs;
    } else {
      imageRefs = undefined;
    }

    if (vidFields?.videoRefs && counts.videoRefs > 0) {
      videoRefs = vidFields.videoRefs;
    } else {
      videoRefs = undefined;
    }
    if (vidFields?.keyframes && counts.keyframes > 0) {
      keyframes = vidFields.keyframes;
    } else {
      keyframes = undefined;
    }

    const kCreate = Array.of<KeyframeCreateWithoutVideoGenJobInput>();
    if (keyframes) {
      for (const t of keyframes) {
        if (t.attachmentId) {
          kCreate.push({
            ordinal: t.ordinal,
            width: t.width,
            compatAspectRatio: t.width / t.height,
            compatCdnUrl: t.cdnUrl,
            compatHeight: t.height,
            compatMime: t.mime,
            compatWidth: t.width,
            height: t.height,
            cdnUrl: t.cdnUrl,
            tick: t.tick,
            aspectRatio: t.width / t.height,
            attachment: { connect: { id: t.attachmentId } },
            sourceBatchId: t.sourceBatchId,
            name: t.name,
            mime: t.mime
          });
        }
      }
    }
    const vData = Array.of<VideoRefCreateManyVideoGenJobInput>();
    if (videoRefs && videoRefs.length > 0) {
      for (const v of videoRefs) {
        vData.push({
          cdnUrl: v.cdnUrl,
          height: v.height,
          width: v.width,
          generatingModel: model,
          generatingProvider: this.providerToPrismaFormat(provider),
          ordinal: v.ordinal,
          aspectRatio: v.width / v.height,
          attachmentId: v.attachmentId,
          designation: v.designation,
          fps: v.fps,
          start_offset: v.start_offset,
          end_offset: v.end_offset,
          mime: v.mime,
          name: v.name,
          sourceBatchId: v.sourceBatchId,
          playbackDuration: v.playbackDuration
        });
      }
    }

    const iData = Array.of<ImageRefCreateManyVideoGenJobInput>();
    const iCreate = Array.of<ImageRefCreateWithoutVideoGenJobInput>();
    if (imageRefs && imageRefs.length > 0) {
      for (const i of imageRefs) {
        if (i.attachmentId) {
          iCreate.push({
            aspectRatio: i.width / i.height,
            attachment: { connect: { id: i.attachmentId } },
            cdnUrl: i.cdnUrl,
            width: i.width,
            height: i.height,
            designation: i.designation,
            generatingModel: model,
            generatingProvider: this.providerToPrismaFormat(provider),
            ordinal: i.ordinal,
            sourceBatchId: i.sourceBatchId,
            name: i.name,
            mime: i.mime
          } satisfies ImageRefCreateWithoutVideoGenJobInput);
        }
        iData.push({
          cdnUrl: i.cdnUrl,
          width: i.width,
          height: i.height,
          generatingModel: model,
          generatingProvider: this.providerToPrismaFormat(provider),
          ordinal: i.ordinal,
          aspectRatio: i.width / i.height,
          attachmentId: i.attachmentId,
          designation: i.designation,
          name: i.name,
          mime: i.mime,
          sourceBatchId: i.sourceBatchId
        });
      }
    }
    const aData = Array.of<AudioRefCreateManyVideoGenJobInput>();
    if (audioRefs && audioRefs.length > 0) {
      for (const a of audioRefs) {
        aData.push({
          ordinal: a.ordinal,
          cdnUrl: a.cdnUrl,
          type: a.type,
          attachmentId: a.attachmentId,
          designation: a.designation,
          generatingModel: model,
          generatingProvider: this.providerToPrismaFormat(provider),
          name: a.name,
          mime: a.mime,
          playbackDuration: a.playbackDuration,
          voiceId: a.voiceId,
          sourceBatchId: a.sourceBatchId
        });
      }
    }

    const videoGenJob = {
      create: {
        prompt,
        provider: this.providerToPrismaFormat(provider),
        requestedModel: model,
        userId,
        sourceBatchId,
        requestedAspectRatio,
        requestedDurationSeconds,
        requestedResolution,
        requestedMode,
        setIntent,
        userKeyId,
        keyframes: { create: kCreate },
        videoRefs: { createMany: { data: vData } },
        imageRefs: { createMany: { data: iData } },
        audioRefs: { createMany: { data: aData } },
        progress,
        stage,
        systemPrompt
      } as const satisfies VideoGenJobUncheckedCreateWithoutRequestMessageInput
    } as const;

    messageBlocks.create[0].conversationId = "";

    const messageData = {
      content: prompt,
      provider: this.providerToPrismaFormat(provider),
      senderType: "USER",
      model,
      messageType: "VIDEO_GEN",
      userId,
      userKeyId,
      videoGenJob,
      isImageGen: false
    } as const;

    return {
      provider,
      requestedModel: model,
      intent,
      setIntent,
      requestedAspectRatio,
      requestedDurationSeconds,
      requestedResolution,
      sourceVideoAttachmentId,
      sourceImageAttachmentId,
      firstFrameAttachmentId,
      lastFrameAttachmentId,
      sourceBatchId,
      userKeyId,
      systemPrompt,
      temperature,
      topP,
      hasAttachments,
      isConsistent,
      isR2V,
      isEdit,
      isExtension,
      isI2V,
      isT2V,
      vidFields,
      videoGenEnabled,
      maxTokens,
      requestedMode,
      conversationId,
      userId,
      videoGenJob,
      messageBlocks,
      messageData,
      keyframes: kCreate,
      videoRefs: vData,
      imageRefs: iData,
      audioRefs: aData,
      progress,
      stage,
      localTools,
      apiKey,
      counts
    };
  }
}
