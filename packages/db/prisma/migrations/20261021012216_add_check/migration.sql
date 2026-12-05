-- This is an empty migration.
ALTER TABLE "AudioRef"
  ADD CONSTRAINT "AudioRef_type_arm_check" CHECK (
    ("type" = 'VOICE_ID'   AND "voiceId" IS NOT NULL AND "attachmentId" IS NULL AND "cdnUrl" IS NULL)
    OR
    ("type" = 'ATTACHMENT' AND "attachmentId" IS NOT NULL AND "cdnUrl" IS NOT NULL AND "voiceId" IS NULL)
  );
